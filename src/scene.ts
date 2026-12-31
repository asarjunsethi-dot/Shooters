/** Everything you see: land, grass, plants, sea, sky and the light of the passing day. */
import * as THREE from 'three';
import { Character } from './character';
import { plantShape } from './plants';
import type { Body } from './player';
import { buildStructures } from './structures';
import { clamp, lerp, smooth } from './util';
import { CELL, HALF, N, type Plant, type PlantKind, type World } from './world';

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.07+13.7;a*=.5;}return s;}`;
const CHUNKS = 20, SPAN = 32;
type Uni = Record<string, THREE.IUniform>;

export class Scene {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(58, 1, 0.3, 4200); readonly gl: THREE.WebGLRenderer; readonly hero: Character;
  /** 0 and 1 are midnight, 0.5 is noon. */
  day = 0.345; /** 0 by day, 1 at night. */ night = 0;
  private readonly u: Uni = { uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uNight: { value: 0 }, uEye: { value: new THREE.Vector3() }, uHero: { value: new THREE.Vector3() }, uLand: { value: null }, uTone: { value: null }, uGlow: { value: 0 } };
  private readonly sun = new THREE.DirectionalLight(0xffffff, 3); private readonly sky = new THREE.HemisphereLight(0xffffff, 0x445533, 1);
  private readonly glow = new THREE.PointLight(0xffc896, 0, 13, 1.4); private readonly dome: THREE.Mesh; private readonly motes: THREE.Points; private readonly sails: THREE.Mesh; private readonly beam: THREE.Mesh;
  private readonly chunks: { mesh: THREE.Mesh; x: number; z: number; lod: number; made: THREE.BufferGeometry[] }[] = [];
  private readonly sectors: { x: number; z: number; list: Plant[] }[] = []; private readonly stands = new Map<PlantKind, { near: Stand; far: Stand }>(); private tick = 0;
  private readonly frustum = new THREE.Frustum(); private readonly m4 = new THREE.Matrix4(); private readonly ball = new THREE.Sphere();

  constructor(canvas: HTMLCanvasElement, readonly world: World, readonly phone: boolean) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.FogExp2(0xffffff, 0.00105);
    const s = this.sun.shadow; s.mapSize.setScalar(phone ? 1536 : 2048); const e = 46; Object.assign(s.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 260 }); s.bias = -0.0004; s.normalBias = 0.06; this.sun.castShadow = true; this.scene.add(this.sun, this.sun.target, this.sky, this.glow);
    this.maps(); this.terrain();
    const solid = this.surface(), cloth = this.surface(); cloth.side = THREE.DoubleSide;
    const built = buildStructures(world); for (const g of built.meshes) { const m = new THREE.Mesh(g.geometry, solid); m.castShadow = m.receiveShadow = true; this.scene.add(m); }
    this.sails = new THREE.Mesh(built.sails.geometry, cloth); this.sails.position.set(built.sails.x, built.sails.y, built.sails.z); this.sails.rotation.order = 'YXZ'; this.sails.rotation.y = built.sails.turn; this.sails.castShadow = true; this.scene.add(this.sails);
    const cone = new THREE.CylinderGeometry(0.5, 13, 170, 20, 1, true).translate(0, -85, 0).rotateX(-Math.PI / 2 + 0.03); this.beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float d;void main(){d=length(position)/170.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float uNight;varying float d;void main(){gl_FragColor=vec4(vec3(1.,.8,.5)*.16*uNight*pow(max(1.-d,0.),1.6),1.);}' })); this.beam.position.set(built.lamp.x, built.lamp.y, built.lamp.z); this.scene.add(this.beam);
    this.hero = new Character(solid, cloth); this.scene.add(this.hero.root);
    this.plants(); this.grass(false); this.grass(true); this.dome = this.makeSky(); this.makeSea(); this.motes = this.makeMotes();
  }

  /** Height, grass, path and shade in one texture, ground colour in another, shared by grass and sea. */
  private maps() {
    const w = this.world, a = new Uint16Array(N * N * 4), b = new Uint8Array(N * N * 4), hf = THREE.DataUtils.toHalfFloat; for (let i = 0; i < N * N; i++) { a.set([hf(w.height[i]), hf(w.grass[i]), hf(w.path[i]), hf(w.shade[i])], i * 4); for (let q = 0; q < 3; q++) b[i * 4 + q] = 255 * Math.sqrt(clamp(w.color[i * 3 + q])); b[i * 4 + 3] = 255; }
    const land = new THREE.DataTexture(a, N, N, THREE.RGBAFormat, THREE.HalfFloatType), tone = new THREE.DataTexture(b, N, N); for (const t of [land, tone]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; } this.u.uLand.value = land; this.u.uTone.value = tone;
  }
  private patch(m: THREE.Material, vert: [string, string][], frag: [string, string][], head: string, fhead = head) {
    m.onBeforeCompile = s => { Object.assign(s.uniforms, this.u); s.vertexShader = `${head}\n${s.vertexShader}`; s.fragmentShader = `${fhead}\n${s.fragmentShader}`; for (const [a, b] of vert) s.vertexShader = s.vertexShader.replace(a, b); for (const [a, b] of frag) s.fragmentShader = s.fragmentShader.replace(a, b); }; m.customProgramCacheKey = () => head + fhead + JSON.stringify([vert, frag]); return m;
  }
  /** Painted solid things. `aGlow` parts light up at dusk. */
  private surface() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true }); this.patch(m, [['#include <color_vertex>', '#include <color_vertex>\nvG=aGlow;']], [['#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*vG*uGlow;']], 'attribute float aGlow;varying float vG;\n', 'varying float vG;uniform float uGlow;\n'); return m;
  }

  private terrain() {
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); this.patch(mat, [['#include <color_vertex>', '#include <color_vertex>\nvP=position;vPath=aPath;vWN=normal;']], [['#include <color_fragment>', `
      vec2 p=vP.xz;float n1=vn(p*.9),n2=vn(p*4.3),n3=vn(p*.17),near=smoothstep(130.,20.,distance(vP,uEye));vec3 c=vColor.rgb;c*=.8+.24*n1+.18*n3+(n2-.5)*.22*near;
      float steep=1.-vWN.y,strata=vn(vec2(vP.y*.9+n1*1.4,n3*3.))*.5+vn(p*1.7+vP.y)*.5,rk=smoothstep(.2,.33,steep+(n1-.5)*.12);c=mix(c,mix(vec3(.25,.235,.235),vec3(.44,.41,.385),strata),rk*step(-.5,vP.y));
      float pa=smoothstep(.38,.62,vPath+(n1-.5)*.42+(n2-.5)*.2);vec3 dirt=mix(vec3(.33,.225,.13),vec3(.46,.335,.2),n1);dirt*=.93+.13*smoothstep(.3,.9,n2);c=mix(c,dirt,pa*.92);
      float wet=smoothstep(.7,.05,vP.y+(n1-.5)*.25)*step(-3.,vP.y);c*=1.-.38*wet;diffuseColor.rgb*=c;`]], 'attribute float aPath;varying float vPath;varying vec3 vP,vWN;\n', `varying float vPath;varying vec3 vP,vWN;uniform vec3 uEye;\n${NOISE}`);
    for (let j = 0; j < CHUNKS; j++) for (let i = 0; i < CHUNKS; i++) { const mesh = new THREE.Mesh(undefined, mat); mesh.receiveShadow = true; mesh.frustumCulled = true; this.scene.add(mesh); this.chunks.push({ mesh, x: (i + 0.5) * SPAN * CELL - HALF, z: (j + 0.5) * SPAN * CELL - HALF, lod: -1, made: [] }); }
  }
  /** One square of land. Coarser copies are used further away, with skirts hiding the seams. */
  private chunk(c: Scene['chunks'][0], lod: number) {
    const skip = 1 << lod, n = SPAN / skip + 1, w = this.world, i0 = Math.round((c.x + HALF) / CELL - SPAN / 2), j0 = Math.round((c.z + HALF) / CELL - SPAN / 2), pos: number[] = [], nor: number[] = [], col: number[] = [], path: number[] = [], idx: number[] = [];
    const H = (i: number, j: number) => w.height[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)], put = (i: number, j: number, drop: number) => { const k = j * N + i, sx = (H(i - 1, j) - H(i + 1, j)) / (2 * CELL), sz = (H(i, j - 1) - H(i, j + 1)) / (2 * CELL), l = Math.hypot(sx, 1, sz), s = w.shade[k]; pos.push(i * CELL - HALF, w.height[k] - drop, j * CELL - HALF); nor.push(sx / l, 1 / l, sz / l); col.push(w.color[k * 3] * s, w.color[k * 3 + 1] * s, w.color[k * 3 + 2] * s); path.push(w.path[k]); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(i0 + i * skip, j0 + j * skip, 0);
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    const edge = (f: (t: number) => [number, number], flip: boolean) => { const base = pos.length / 3; for (let t = 0; t < n; t++) { const [i, j] = f(t); put(i0 + i * skip, j0 + j * skip, 1.5 * skip); } for (let t = 0; t < n - 1; t++) { const [i, j] = f(t), [i2, j2] = f(t + 1), a = j * n + i, b = j2 * n + i2, d = base + t; if (flip) idx.push(a, b, d, b, d + 1, d); else idx.push(a, d, b, b, d, d + 1); } };
    edge(t => [t, 0], true); edge(t => [t, n - 1], false); edge(t => [0, t], false); edge(t => [n - 1, t], true);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aPath', new THREE.Float32BufferAttribute(path, 1)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  }

  private plants() {
    const leaf = (near: boolean) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); this.patch(m, [['#include <color_vertex>', '#include <color_vertex>\nvColor.rgb*=mix(vec3(1.),iTint,aLeaf);'], ['#include <begin_vertex>', `#include <begin_vertex>\n${near ? 'vec3 ip=instanceMatrix[3].xyz;float sw=sin(uTime*1.3+ip.x*.3+position.y*.5)+.5*sin(uTime*2.9+ip.z*.4+position.x*2.);transformed.xz+=aLeaf*sw*vec2(.022,.016)*max(position.y,.0);transformed.y+=aLeaf*sin(uTime*3.7+position.x*3.+position.z*2.+ip.x)*.015;' : ''}`]], [], 'attribute vec3 iTint;attribute float aLeaf;uniform float uTime;\n', ''); return m; }, a = leaf(true), b = leaf(false);
    const size = 96, map = new Map<string, Scene['sectors'][0]>(); for (const p of this.world.plants) { const i = Math.floor(p.x / size), j = Math.floor(p.z / size), k = `${i},${j}`; let s = map.get(k); if (!s) map.set(k, s = { x: (i + 0.5) * size, z: (j + 0.5) * size, list: [] }); s.list.push(p); } this.sectors.push(...map.values());
    for (const kind of ['oak', 'pine', 'palm', 'rock', 'bush'] as PlantKind[]) { const total = this.world.plants.filter(p => p.kind === kind).length; this.stands.set(kind, { near: new Stand(plantShape(kind, true), a, Math.min(total, 420), true, this.scene), far: new Stand(plantShape(kind, false), b, total, false, this.scene) }); }
  }
  /** Chooses which plants to draw: full shapes close by, light ones further out, none behind you. */
  private pick(near: number, far: number) {
    const e = this.camera.position; this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)); for (const s of this.stands.values()) { s.near.count = 0; s.far.count = 0; }
    for (const s of this.sectors) {
      const d = Math.hypot(s.x - e.x, s.z - e.z); if (d > far + 70) continue; this.ball.center.set(s.x, 40, s.z); this.ball.radius = 115; const seen = this.frustum.intersectsSphere(this.ball); if (!seen && d > near + 70) continue;
      for (const p of s.list) { const pd = Math.hypot(p.x - e.x, p.z - e.z), small = p.kind === 'rock' || p.kind === 'bush'; if (pd > (small ? 230 : far)) continue; const st = this.stands.get(p.kind)!; if (pd < near && st.near.room) st.near.put(p); else if (seen) st.far.put(p); }
    }
    for (const s of this.stands.values()) { s.near.flush(); s.far.flush(); }
  }

  /** Grass that lives only around the hero: the same tufts wrap round as you walk. */
  private grass(flowers: boolean) {
    const side = flowers ? 72 : 60, count = (flowers ? 700 : 11500) * (this.phone ? 1 : 1.7) | 0, g = new THREE.InstancedBufferGeometry(), pos: number[] = [], nor: number[] = [], tip: number[] = [];
    const blade = (a: number, r: number, h: number, w: number, lean: number) => { const c = Math.cos(a), s = Math.sin(a), at = (u: number, t: number) => { const o = r + lean * t * t; pos.push(c * o - s * u * w, h * t, s * o + c * u * w); nor.push(c * 0.25, 1, s * 0.25); tip.push(t); }; at(-1, 0); at(1, 0); at(-0.7, 0.55); at(1, 0); at(0.7, 0.55); at(-0.7, 0.55); at(-0.7, 0.55); at(0.7, 0.55); at(0, 1); };
    if (flowers) { blade(0, 0, 0.34, 0.012, 0.02); for (let i = 0; i < 6; i++) { const a = i * 1.047, p = (r: number, b: number, y: number) => { pos.push(Math.cos(a + b) * r, y, Math.sin(a + b) * r); nor.push(0, 1, 0); tip.push(2); }; p(0, 0, 0.345); p(0.075, -0.42, 0.375); p(0.075, 0.42, 0.375); } } else for (let i = 0; i < 6; i++) blade(i * 2.4, 0.04 + (i % 3) * 0.055, 0.32 + (i * 7 % 5) * 0.06, 0.017, 0.1 + (i % 2) * 0.08);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1)); const spot = new Float32Array(count * 4), n = Math.ceil(Math.sqrt(count)); for (let i = 0; i < count; i++) spot.set([((i % n) + Math.random()) / n * side, (Math.floor(i / n) + Math.random()) / n * side, Math.random(), Math.random()], i * 4); g.setAttribute('iSpot', new THREE.InstancedBufferAttribute(spot, 4)); g.instanceCount = count;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), S = side.toFixed(1);
    this.patch(m, [['#include <begin_vertex>', `
      vec2 at=uHero.xz+mod(iSpot.xy-uHero.xz+${S}*.5,${S})-${S}*.5;vec2 uv2=((at+${HALF.toFixed(1)})/${CELL.toFixed(1)}+.5)/${N.toFixed(1)};vec4 L=texture2D(uLand,uv2);vec3 tone=texture2D(uTone,uv2).rgb;tone*=tone;
      float d=distance(at,uHero.xz),e1=texture2D(uLand,uv2+vec2(.0013,0.)).r-L.r;float keep=smoothstep(${(side / 2).toFixed(1)},${(side * 0.33).toFixed(1)},d)*smoothstep(${flowers ? '.62,.8' : '.12,.62'},L.g-iSpot.z*${flowers ? '.05' : '.3'})*step(abs(e1),2.6);${flowers ? 'keep*=step(.5,fract(sin(dot(floor(at/9.),vec2(12.9,78.2)))*43758.5));' : ''}
      float an=iSpot.w*6.283,ca=cos(an),sa=sin(an),sc=keep*(.7+iSpot.z*.65);vec3 q=position*sc;q.xz=mat2(ca,-sa,sa,ca)*q.xz;float gust=sin(uTime*1.5+at.x*.22+at.y*.13)*.5+sin(uTime*3.1+at.x*.7)*.22,t=min(aTip,1.);q.xz+=vec2(.8,.5)*(gust*.11+.05)*t*t*sc;
      vec2 aw=at-uHero.xz;float pd=length(aw);float squash=smoothstep(.75,.2,pd)*step(abs(L.r-uHero.y),1.);q.xz+=normalize(aw+.001)*squash*.24*t;q.y*=1.-squash*.6;
      vec3 transformed=vec3(at.x+q.x,L.r+q.y-.02,at.y+q.z);
      vec3 col=tone*L.a;${flowers ? 'float f=fract(iSpot.z*7.);vec3 pet=f<.34?vec3(.95,.9,.82):f<.62?vec3(.9,.42,.08):f<.82?vec3(.45,.22,.72):vec3(.86,.2,.26);col=aTip>1.5?pet:col*1.2;' : 'col*=mix(.72,1.75,t)*(.86+iSpot.w*.3);col.r*=1.+t*.16;'}vC=col;`], ['#include <defaultnormal_vertex>', 'vec3 transformedNormal=normalize(normalMatrix*vec3(0.,1.,0.));']], [['#include <color_fragment>', 'diffuseColor.rgb=vC;'], ['#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;']], 'attribute vec4 iSpot;attribute float aTip;uniform sampler2D uLand,uTone;uniform vec3 uHero;uniform float uTime;varying vec3 vC;\n', 'varying vec3 vC;\n');
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; this.scene.add(mesh);
  }

  private makeSky() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.);gl_Position=p.xyww;}',
      fragmentShader: `uniform vec3 uSun,uSunCol,uTop,uHor;uniform float uNight,uTime;varying vec3 d;${NOISE}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(uHor,uTop,pow(smoothstep(0.,.62,y),.62));float s=max(dot(v,uSun),0.);c+=uSunCol*(pow(s,6.)*.1+pow(s,48.)*.24)*(1.-uNight*.85);
      vec2 cell=floor(v.xz/(v.y+1.)*150.);float st=h21(cell);c+=vec3(.8,.88,1.)*step(.988,st)*smoothstep(.45,0.,length(fract(v.xz/(v.y+1.)*150.)-.5))*uNight*smoothstep(.02,.25,v.y)*(.6+.4*sin(uTime*2.+st*900.));
      c+=mix(vec3(9.,7.6,5.4)*uSunCol,vec3(1.5,1.6,1.8),uNight)*smoothstep(mix(.99925,.9992,uNight),mix(.9996,.99935,uNight),s);
      if(v.y>.015){vec2 p=v.xz/(v.y+.16)*1.25+uTime*.0045;float k=fb(p*1.1),k2=fb(p*1.1+uSun.xz*.16);float den=smoothstep(.47,.74,k)*smoothstep(.015,.16,v.y);vec3 lit=mix(uHor*1.05,vec3(1.)*(uSunCol*.62+uTop*.5),.75);vec3 cl=mix(lit,uHor*.72+uTop*.12,clamp((k2-k)*3.+.38+k*.25,0.,1.));cl+=uSunCol*pow(s,8.)*.35*(1.-den)*(1.-uNight);c=mix(c,cl,den*mix(.88,.5,uNight));}
      gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); m.frustumCulled = false; m.renderOrder = -10; this.scene.add(m); return m;
  }
  private makeSea() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...this.u, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) }, fog: true, transparent: true, depthWrite: false, vertexShader: 'varying vec3 w;\n#include <fog_pars_vertex>\nvoid main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 mvPosition=viewMatrix*q;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `uniform vec3 uSun,uSunCol,uTop,uHor,uEye,uHero;uniform float uNight,uTime;uniform sampler2D uLand;varying vec3 w;\n#include <fog_pars_fragment>\n${NOISE}
      float wv(vec2 p){return vn(p*.32+uTime*vec2(.22,.15))*.62+vn(p*.9-uTime*vec2(.3,.42))*.27+vn(p*2.6+uTime*vec2(.5,-.4))*.11;}
      void main(){vec2 p=w.xz;float dist=distance(w,uEye);vec2 uv=((p+${HALF.toFixed(1)})/${CELL.toFixed(1)}+.5)/${N.toFixed(1)};float in_=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);float depth=mix(16.,max(-texture2D(uLand,uv).r,0.),in_);
      float e=.35,h=wv(p),k=1.35*smoothstep(330.,12.,dist)*smoothstep(0.,1.4,depth)+.12;vec3 n=normalize(vec3((h-wv(p+vec2(e,0.)))*k,e*1.6,(h-wv(p+vec2(0.,e)))*k));vec3 v=normalize(uEye-w);float fr=.03+.97*pow(1.-max(dot(n,v),0.),4.2);
      float light=mix(1.,.16,uNight);vec3 shallow=vec3(.09,.42,.4),deep=vec3(.012,.09,.15),body=mix(shallow,deep,smoothstep(0.,7.5,depth))*(.32+.68*uSunCol)*light;vec3 r=reflect(-v,n);vec3 sky=mix(uHor,uTop,pow(clamp(r.y,0.,1.),.55));
      vec3 c=mix(body,sky,clamp(fr,0.,1.)*.86);float g=pow(max(dot(r,uSun),0.),mix(420.,160.,uNight));c+=uSunCol*g*mix(5.,1.2,uNight);
      float edge=depth+(vn(p*1.7+uTime*.35)-.5)*.32,wash=sin(uTime*.9+depth*5.5+vn(p*.2)*6.)*.5+.5;float foam=smoothstep(.42,.05,edge)*.75+smoothstep(.72,1.,wash)*smoothstep(1.35,.2,edge)*.5*smoothstep(.45,.6,vn(p*2.3));float rd=distance(p,uHero.xz);foam+=step(uHero.y,-.35)*smoothstep(1.9,.7,rd)*smoothstep(.25,.6,rd)*smoothstep(.6,1.,sin(rd*8.-uTime*4.+vn(p*1.6)*3.)*.5+.5)*smoothstep(.3,.7,vn(p*2.4+uTime*.5))*.4;c=mix(c,(uSunCol*.65+uTop*.3+.1)*mix(1.,.5,uNight),clamp(foam,0.,.85));
      float a=clamp(smoothstep(-.02,2.6,depth)*.62+.3+fr*.6+foam,0.,.985)*smoothstep(0.,.07,depth);gl_FragColor=vec4(c,mix(a,1.,1.-in_));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` }));
    // share the live uniforms, not copies
    const mat = m.material as THREE.ShaderMaterial; for (const k in this.u) mat.uniforms[k] = this.u[k]; mat.fragmentShader = mat.fragmentShader.replace('#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>', '#include <fog_fragment>\n#include <tonemapping_fragment>\n#include <colorspace_fragment>'); m.frustumCulled = false; m.position.y = 0; this.scene.add(m);
  }
  private makeMotes() {
    const n = 90, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = Math.random() * 30; g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform vec3 uHero;uniform float uTime,uNight;varying float f;void main(){vec3 p=position+vec3(sin(uTime*.4+position.z)*1.4,sin(uTime*.7+position.x)*.6,cos(uTime*.3+position.x)*1.4);p=uHero+mod(p-uHero,30.)-15.;p.y=uHero.y+.4+mod(position.y,5.)*.75+sin(uTime*.6+position.x)*.4;f=mix(.07,(.5+.5*sin(uTime*2.+position.x*7.))*1.6,uNight)*smoothstep(15.,9.,distance(p.xz,uHero.xz))*step(.6,p.y);vec4 q=viewMatrix*vec4(p,1.);gl_PointSize=mix(16.,62.,uNight)/-q.z;gl_Position=projectionMatrix*q;}',
      fragmentShader: 'uniform float uNight;varying float f;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(1.,.93,.7),vec3(.75,1.,.3),uNight)*pow(max(1.-d,0.),2.)*f,1.);}' })); m.frustumCulled = false; this.scene.add(m); return m;
  }

  /** Sets sun, moon, sky and fog for the time of day. */
  private light(at: THREE.Vector3) {
    const a = (this.day - 0.25) * Math.PI * 2, h = Math.sin(a), sun = new THREE.Vector3(Math.cos(a) * 0.86, h, 0.32 + Math.cos(a) * 0.2).normalize(), C = THREE.Color, night = this.night = smooth(0.04, -0.2, h), low = smooth(0.42, 0.02, Math.abs(h)) * (1 - night * 0.75);
    const dir = night > 0.5 ? sun.clone().negate().setY(Math.max(0.25, -sun.y)).normalize() : sun, strong = night > 0.5 ? smooth(-0.1, -0.3, h) : smooth(-0.03, 0.16, h);
    const col = new C(1, 0.94, 0.84).lerp(new C(1, 0.5, 0.2), low).lerp(new C(0.42, 0.56, 0.9), night > 0.5 ? 1 : 0), top = new C(0.09, 0.27, 0.62).lerp(new C(0.13, 0.2, 0.42), low).lerp(new C(0.006, 0.013, 0.04), night), hor = new C(0.5, 0.68, 0.85).lerp(new C(0.88, 0.47, 0.27), low * 0.85).lerp(new C(0.022, 0.042, 0.095), night);
    this.u.uSun.value.copy(dir); this.u.uSunCol.value.copy(col).multiplyScalar(lerp(0.12, 1, strong)); this.u.uTop.value.copy(top); this.u.uHor.value.copy(hor); this.u.uNight.value = night; this.u.uGlow.value = lerp(0.1, 1.15, smooth(0.16, -0.05, h));
    (this.scene.fog as THREE.FogExp2).color.copy(hor); this.sun.color.copy(col); this.sun.intensity = strong * (night > 0.5 ? 0.75 : lerp(3.7, 2.9, low)); this.sky.color.copy(top).lerp(hor, 0.55).lerp(new C(1, 1, 1), 0.25 * (1 - night)); this.sky.groundColor.set(0.27, 0.24, 0.16).multiplyScalar(lerp(1.5, 0.2, night)); this.sky.intensity = lerp(1.85, 5, night);
    // Move the shadow window in whole texels so edges do not crawl.
    const t = this.sun.target.position, texel = 92 / this.sun.shadow.mapSize.x * 4; t.set(Math.round(at.x / texel) * texel, Math.round(at.y / texel) * texel, Math.round(at.z / texel) * texel); this.sun.position.copy(t).addScaledVector(dir, 120);
  }

  update(b: Body, dt: number, time: number) {
    this.day = (this.day + dt / 960) % 1; this.u.uTime.value = time; this.hero.update(b, this.world, dt); this.camera.updateMatrixWorld(); const e = this.camera.position; this.u.uEye.value.copy(e); this.u.uHero.value.set(b.x, b.y, b.z); this.light(this.hero.root.position);
    this.sails.rotation.z = time * 0.35; this.beam.rotation.y = time * 0.45; this.beam.visible = this.night > 0.02; this.glow.position.set(b.x - Math.sin(b.yaw) * 1.2, b.y + 2.6, b.z - Math.cos(b.yaw) * 1.2); this.glow.intensity = this.night * 3.2; this.dome.position.copy(e); this.motes.visible = b.y > 0;
    let budget = this.tick ? 2 : 1e9; for (const c of this.chunks) { const d = Math.hypot(c.x - e.x, c.z - e.z), k = this.phone ? 0.8 : 1; let want = d < 125 * k ? 0 : d < 260 * k ? 1 : d < 560 * k ? 2 : 3; if (c.lod >= 0 && want > c.lod && d < [150, 290, 600][c.lod] * k) want = c.lod; if (want === c.lod) continue; if (!c.made[want]) { if (budget-- <= 0) continue; c.made[want] = this.chunk(c, want); } c.mesh.geometry = c.made[want]; c.lod = want; }
    if (this.tick++ % 6 === 0) this.pick(this.phone ? 62 : 85, this.phone ? 620 : 900);
    this.gl.render(this.scene, this.camera);
  }
  resize(w: number, h: number, ratio: number) { this.gl.setPixelRatio(ratio); this.gl.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w > h ? 55 : 66; this.camera.updateProjectionMatrix(); }
  /** Lets the first picture after a jump in position pick its plants at once. */
  refresh() { this.tick = 0; }
}

/** One kind of plant drawn many times in a single call. */
class Stand {
  count = 0; private readonly mesh: THREE.InstancedMesh; private readonly tint: THREE.InstancedBufferAttribute;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, private readonly max: number, shadow: boolean, scene: THREE.Scene) {
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, max) * 3), 3); this.tint.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iTint', this.tint); this.mesh = new THREE.InstancedMesh(g, m, Math.max(1, max)); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = shadow; scene.add(this.mesh);
  }
  get room() { return this.count < this.max; }
  put(p: Plant) {
    if (!this.room) return; const a = this.mesh.instanceMatrix.array, i = this.count++, o = i * 16, c = Math.cos(p.turn) * p.size, s = Math.sin(p.turn) * p.size; a[o] = c; a[o + 1] = 0; a[o + 2] = -s; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = p.size; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = s; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0; a[o + 12] = p.x; a[o + 13] = p.y; a[o + 14] = p.z; a[o + 15] = 1; (this.tint.array as Float32Array).set(p.tint, i * 3);
  }
  flush() { this.mesh.count = this.count; this.mesh.visible = this.count > 0; for (const a of [this.mesh.instanceMatrix, this.tint]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * a.itemSize); a.needsUpdate = true; } }
}
