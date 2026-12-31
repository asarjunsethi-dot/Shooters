/** Everything you see: land, grass, plants, sea, sky and the light of the passing day. */
import * as THREE from 'three';
import { Character } from './character';
import { Life } from './life';
import { leafShadow, leaves, patch, surface, type Uni } from './materials';
import { plantShape } from './plants';
import type { Body } from './player';
import { Post } from './post';
import { BUMP, CLOUDS, leafTexture, NOISE, warmFog, waveTexture } from './shaders';
import { buildStructures, type Structures } from './structures';
import { clamp, lerp, smooth } from './util';
import { CELL, HALF, N, type Plant, type PlantKind, type World } from './world';

const CHUNKS = 20, SPAN = 32;

export class Scene {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(58, 1, 0.2, 4200); readonly gl: THREE.WebGLRenderer; readonly hero: Character; readonly life: Life;
  /** 0 and 1 are midnight, 0.5 is noon. */
  day = 0.322; /** 0 by day, 1 at night. */ night = 0; /** Whether the water mirrors the world. Weak devices lose this first. */ mirrors = true;
  private readonly u: Uni = { uTime: { value: 0 }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uNight: { value: 0 }, uEye: { value: new THREE.Vector3() }, uHero: { value: new THREE.Vector3() }, uLand: { value: null }, uTone: { value: null }, uGlow: { value: 0 }, uWave: { value: waveTexture() }, uLeaf: { value: leafTexture() }, uFogSun: { value: new THREE.Vector3() }, uFogGlow: { value: new THREE.Color() }, uMirror: { value: null }, uMirrorAt: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uSea: { value: 0 }, uPix: { value: 500 } };
  private readonly sun = new THREE.DirectionalLight(0xffffff, 3); private readonly sky = new THREE.HemisphereLight(0xffffff, 0x445533, 1); private readonly glow = new THREE.PointLight(0xffb070, 0, 12, 1.5); private readonly post: Post;
  private readonly dome: THREE.Mesh; private readonly sea: THREE.Mesh; private readonly motes: THREE.Points; private readonly sails: THREE.Mesh; private readonly beam: THREE.Mesh; private readonly boats: { mesh: THREE.Mesh; at: Structures['boats'][0] }[] = [];
  /** Things the water does not need to reflect. */ private readonly unseen: THREE.Object3D[] = []; private readonly mirror: THREE.WebGLRenderTarget; private readonly mirrorCam = new THREE.PerspectiveCamera(); private frame = 0;
  private readonly chunks: { mesh: THREE.Mesh; x: number; z: number; lod: number; wet: boolean; made: THREE.BufferGeometry[] }[] = [];
  private readonly sectors: { x: number; z: number; list: Plant[] }[] = []; private readonly stands = new Map<PlantKind, { near: Stand; far: Stand }>(); private tick = 0;
  private readonly frustum = new THREE.Frustum(); private readonly m4 = new THREE.Matrix4(); private readonly ball = new THREE.Sphere();

  constructor(canvas: HTMLCanvasElement, readonly world: World, readonly phone: boolean) {
    warmFog(); this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); this.gl.toneMapping = THREE.ACESFilmicToneMapping; this.gl.toneMappingExposure = 1.06; this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFSoftShadowMap; this.gl.info.autoReset = false;
    this.post = new Post(this.gl, phone ? 2 : 4); this.mirror = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.u.uMirror.value = this.mirror.texture;
    this.scene.fog = new THREE.FogExp2(0xffffff, 0.00112);
    const s = this.sun.shadow; s.mapSize.setScalar(phone ? 1536 : 2048); const e = 42; Object.assign(s.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 260 }); s.bias = -0.0004; s.normalBias = 0.05; this.sun.castShadow = true; this.scene.add(this.sun, this.sun.target, this.sky, this.glow);
    this.maps(); this.terrain();
    const solid = surface(this.u, 0.3), cloth = surface(this.u, 0.3, THREE.DoubleSide), leafy = leaves(this.u, false, true), leafDepth = leafShadow(this.u);
    const built = buildStructures(world), put = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; this.scene.add(o); return o; };
    for (const g of built.meshes) put(g.geometry, solid); for (const g of built.leafy) put(g, leafy).customDepthMaterial = leafDepth;
    for (const at of built.boats) { const mesh = put(at.geometry, cloth); mesh.rotation.order = 'YXZ'; this.boats.push({ mesh, at }); }
    this.sails = put(built.sails.geometry, cloth); this.sails.position.set(built.sails.x, built.sails.y, built.sails.z); this.sails.rotation.order = 'YXZ'; this.sails.rotation.y = built.sails.turn;
    const cone = new THREE.CylinderGeometry(0.5, 13, 170, 20, 1, true).translate(0, -85, 0).rotateX(-Math.PI / 2 + 0.03); this.beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float d;void main(){d=length(position)/170.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float uNight;varying float d;void main(){gl_FragColor=vec4(vec3(1.,.8,.5)*.2*uNight*pow(max(1.-d,0.),1.6),1.);}' })); this.beam.position.set(built.lamp.x, built.lamp.y, built.lamp.z); this.scene.add(this.beam);
    this.hero = new Character(surface(this.u, 0.7), surface(this.u, 0.6, THREE.DoubleSide)); this.scene.add(this.hero.root); this.life = new Life(this.u, world, solid, built.smoke, phone); this.scene.add(this.life.group); this.unseen.push(this.life.group);
    this.plants(leafDepth); this.grass(false); this.grass(true); this.dome = this.makeSky(); this.sea = this.makeSea(); this.motes = this.makeMotes(); this.unseen.push(this.sea, this.motes);
  }

  /** Height, grass, path and shade in one texture, ground colour in another, shared by grass and sea. */
  private maps() {
    const w = this.world, a = new Uint16Array(N * N * 4), b = new Uint8Array(N * N * 4), hf = THREE.DataUtils.toHalfFloat; for (let i = 0; i < N * N; i++) { a.set([hf(w.height[i]), hf(w.grass[i]), hf(w.path[i]), hf(w.shade[i])], i * 4); for (let q = 0; q < 3; q++) b[i * 4 + q] = 255 * Math.sqrt(clamp(w.color[i * 3 + q])); b[i * 4 + 3] = 255; }
    const land = new THREE.DataTexture(a, N, N, THREE.RGBAFormat, THREE.HalfFloatType), tone = new THREE.DataTexture(b, N, N); for (const t of [land, tone]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; } this.u.uLand.value = land; this.u.uTone.value = tone;
  }
  private terrain() {
    const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), this.u, [['#include <color_vertex>', '#include <color_vertex>\nvP=position;vPath=aPath;vWN=normal;']], [['#include <color_fragment>', `
      vec2 p=vP.xz;float far=distance(vP,uEye),near=smoothstep(130.,20.,far),n1=vn(p*.9),n2=clamp((texture2D(uWave,mat2(.17,.13,-.13,.17)*p).b-.45)*1.7+.5,0.,1.),n3=vn(p*.17),n4=clamp((texture2D(uWave,mat2(.5,.72,-.72,.5)*p).b-.45)*1.7+.5,0.,1.);vec3 c=vColor.rgb;c*=.74+.26*n1+.26*n3+(n2-.5)*.24*near+(n4-.5)*.25;c=mix(c,c*vec3(1.22,1.02,.6),smoothstep(.55,.85,vn(p*.045+3.))*.5);
      float up=vWN.y,strata=vn(vec2(vP.y*.9+n1*1.4,n3*3.))*.5+vn(p*1.7+vP.y)*.5,crack=vn(vec2(p.x*.6+p.y*.35,vP.y*2.6)),rk=smoothstep(.2,.33,1.-up+(n1-.5)*.12)*step(-.5,vP.y);vec3 rock=mix(vec3(.2,.19,.2),vec3(.5,.45,.4),strata);rock*=.72+.5*crack;rock=mix(rock,vec3(.2,.27,.09),smoothstep(.62,.8,n3*.6+n2*.4)*.4*smoothstep(95.,60.,vP.y));c=mix(c,rock,rk);
      float pa=smoothstep(.38,.62,vPath+(n1-.5)*.42+(n2-.5)*.2);vec2 pc=p*4.6+(vec2(n1,n2)-.5)*.9,pi=floor(pc),pf=fract(pc)-.5;float id=h21(pi),peb=smoothstep(.1+id*.2,.04+id*.16,length((pf-(vec2(h21(pi+7.),h21(pi+3.))-.5)*.5)*vec2(1.,.75+id*.5)))*step(.66,id)*smoothstep(45.,8.,far);vec3 dirt=mix(vec3(.36,.24,.14),vec3(.52,.38,.235),n1);dirt*=.88+.2*n2+.12*n4;dirt=mix(dirt,vec3(.43,.37,.3)*(.75+.4*id),peb*.65);c=mix(c,dirt,pa*.94);
      float sand=smoothstep(.25,.5,vColor.r-vColor.b*1.05)*(1.-rk)*(1.-pa)*smoothstep(7.,2.,vP.y),rip=sin(p.x*5.+p.y*2.4+n1*7.+n3*9.);c*=1.+rip*.045*sand*near;
      float snow=smoothstep(.42,.6,min(vColor.r,vColor.b))*(1.-rk)*step(60.,vP.y);c=mix(c,vec3(.83,.88,.97)*(.9+.12*n1),snow*.8);
      float wet=smoothstep(.75,.05,vP.y-uSea*1.6+(n1-.5)*.3)*step(-3.,vP.y);c*=1.-.42*wet;c*=clouds(uWave,p,uTime);
      float dp=uSea-vP.y;if(dp>0.){vec2 cu=p*.16;float ca=min(texture2D(uWave,cu+uTime*vec2(.021,.013)).b,texture2D(uWave,cu.yx*1.27-uTime*vec2(.017,.023)).b);ca=pow(smoothstep(.3,.62,ca),3.);c*=1.+ca*2.6*smoothstep(0.,.35,dp)*exp(-dp*.32)*(1.-uNight*.7);c*=exp(-dp*vec3(.34,.09,.07));}
      float hh=(n2*.026+n4*.004+peb*pa*.007)*mix(.3,1.,max(pa,rk))*(1.-snow*.7)+rk*(crack*.16+strata*.1)+sand*rip*.012;diffuseColor.rgb=c;`], ['#include <normal_fragment_maps>', 'normal=bump(normal,-vViewPosition,hh*smoothstep(90.,15.,far));'],
      ['#include <emissivemap_fragment>', '{vec3 V=normalize(uEye-vP);vec2 g=p*9.;float tw=h21(floor(g)),sp=step(.985,tw)*smoothstep(.45,.1,length(fract(g)-.5))*pow(.5+.5*sin(tw*900.+dot(V,vec3(70.,50.,60.))),6.);totalEmissiveRadiance+=uSunCol*snow*sp*3.*near*(1.-uNight*.8);totalEmissiveRadiance+=uSunCol*wet*.22*pow(max(dot(reflect(-V,normalize(vWN)),uSun),0.),18.);}']], 'attribute float aPath;varying float vPath;varying vec3 vP,vWN;', `varying float vPath;varying vec3 vP,vWN;uniform vec3 uEye,uSun,uSunCol;uniform float uTime,uSea,uNight;uniform sampler2D uWave;${NOISE}${BUMP}${CLOUDS}`);
    for (let j = 0; j < CHUNKS; j++) for (let i = 0; i < CHUNKS; i++) { const mesh = new THREE.Mesh(undefined, mat); mesh.receiveShadow = true; this.scene.add(mesh); let low = 99; for (let b = 0; b <= SPAN; b += 2) for (let a = 0; a <= SPAN; a += 2) low = Math.min(low, this.world.height[(j * SPAN + b) * N + i * SPAN + a]); this.chunks.push({ mesh, x: (i + 0.5) * SPAN * CELL - HALF, z: (j + 0.5) * SPAN * CELL - HALF, lod: -1, wet: low < 0, made: [] }); }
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

  private plants(shadow: THREE.Material) {
    const a = leaves(this.u, true, true), b = leaves(this.u, true, false);
    const size = 96, map = new Map<string, Scene['sectors'][0]>(); for (const p of this.world.plants) { const i = Math.floor(p.x / size), j = Math.floor(p.z / size), k = `${i},${j}`; let s = map.get(k); if (!s) map.set(k, s = { x: (i + 0.5) * size, z: (j + 0.5) * size, list: [] }); s.list.push(p); } this.sectors.push(...map.values());
    for (const kind of ['oak', 'pine', 'palm', 'rock', 'bush'] as PlantKind[]) { const total = this.world.plants.filter(p => p.kind === kind).length; this.stands.set(kind, { near: new Stand(plantShape(kind, true), a, Math.min(total, 420), shadow, this.scene), far: new Stand(plantShape(kind, false), b, total, null, this.scene) }); }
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
    const side = flowers ? 72 : 60, count = (flowers ? 900 : 14500) * (this.phone ? 1 : 1.9) | 0, g = new THREE.InstancedBufferGeometry(), pos: number[] = [], nor: number[] = [], tip: number[] = [];
    const blade = (a: number, r: number, h: number, w: number, lean: number) => { const c = Math.cos(a), s = Math.sin(a), at = (u: number, t: number) => { const o = r + lean * t * t; pos.push(c * o - s * u * w, h * t, s * o + c * u * w); nor.push(c * 0.25, 1, s * 0.25); tip.push(t); }; at(-1, 0); at(1, 0); at(-0.7, 0.55); at(1, 0); at(0.7, 0.55); at(-0.7, 0.55); at(-0.7, 0.55); at(0.7, 0.55); at(0, 1); };
    if (flowers) { blade(0, 0, 0.34, 0.012, 0.02); for (let i = 0; i < 6; i++) { const a = i * 1.047, p = (r: number, b: number, y: number) => { pos.push(Math.cos(a + b) * r, y, Math.sin(a + b) * r); nor.push(0, 1, 0); tip.push(2); }; p(0, 0, 0.345); p(0.075, -0.42, 0.375); p(0.075, 0.42, 0.375); } } else for (let i = 0; i < 6; i++) blade(i * 2.4, 0.04 + (i % 3) * 0.055, 0.32 + (i * 7 % 5) * 0.06, 0.017, 0.1 + (i % 2) * 0.08);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1)); const spot = new Float32Array(count * 4), n = Math.ceil(Math.sqrt(count)); for (let i = 0; i < count; i++) spot.set([((i % n) + Math.random()) / n * side, (Math.floor(i / n) + Math.random()) / n * side, Math.random(), Math.random()], i * 4); g.setAttribute('iSpot', new THREE.InstancedBufferAttribute(spot, 4)); g.instanceCount = count;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), S = side.toFixed(1);
    patch(m, this.u, [['#include <begin_vertex>', `
      vec2 at=uHero.xz+mod(iSpot.xy-uHero.xz+${S}*.5,${S})-${S}*.5;vec2 uv2=((at+${HALF.toFixed(1)})/${CELL.toFixed(1)}+.5)/${N.toFixed(1)};vec4 L=texture2D(uLand,uv2);vec3 tone=texture2D(uTone,uv2).rgb;tone*=tone;
      float d=distance(at,uHero.xz),e1=texture2D(uLand,uv2+vec2(.0013,0.)).r-L.r;float keep=smoothstep(${(side / 2).toFixed(1)},${(side * 0.33).toFixed(1)},d)*smoothstep(${flowers ? '.62,.8' : '.12,.62'},L.g-iSpot.z*${flowers ? '.05' : '.3'})*step(abs(e1),2.6);${flowers ? 'keep*=step(.5,fract(sin(dot(floor(at/9.),vec2(12.9,78.2)))*43758.5));' : ''}
      float an=iSpot.w*6.283,ca=cos(an),sa=sin(an),sc=keep*(.7+iSpot.z*.65);sc*=smoothstep(.7,2.4,distance(vec3(at.x,L.r+.2,at.y),uEye));vec3 q=position*sc;q.xz=mat2(ca,-sa,sa,ca)*q.xz;float gust=sin(uTime*1.5+at.x*.22+at.y*.13)*.5+sin(uTime*3.1+at.x*.7)*.22,t=min(aTip,1.);float band=texture2D(uWave,at*.006-uTime*vec2(.016,.009)).b;gust+=smoothstep(.45,.75,band)*2.2;q.xz+=vec2(.8,.5)*(gust*.1+.05)*t*t*sc;q.y-=max(gust,0.)*.025*t*sc;
      vec2 aw=at-uHero.xz;float pd=length(aw);float squash=smoothstep(.75,.2,pd)*step(abs(L.r-uHero.y),1.);q.xz+=normalize(aw+.001)*squash*.24*t;q.y*=1.-squash*.6;
      vec3 transformed=vec3(at.x+q.x,L.r+q.y-.02,at.y+q.z);
      vec3 col=tone*L.a;${flowers ? 'float f=fract(iSpot.z*7.);vec3 pet=f<.34?vec3(.95,.9,.82):f<.62?vec3(.9,.42,.08):f<.82?vec3(.45,.22,.72):vec3(.86,.2,.26);col=aTip>1.5?pet:col*1.2;' : 'col*=mix(.72,1.75,t)*(.86+iSpot.w*.3);col.r*=1.+t*.16;'}col*=1.+smoothstep(.45,.75,band)*.42*t;vC=col*clouds(uWave,at,uTime);vT=t;vWp=transformed;`], ['#include <defaultnormal_vertex>', 'vec3 transformedNormal=normalize(normalMatrix*vec3(0.,1.,0.));']], [['#include <color_fragment>', 'diffuseColor.rgb=vC;'], ['#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vC*vT*uSunCol*(1.-uNight)*(.1+1.3*pow(max(dot(normalize(vWp-uEye),uSun),0.),4.));'], ['#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;']], 'attribute vec4 iSpot;attribute float aTip;uniform sampler2D uLand,uTone;uniform vec3 uHero;uniform float uTime;varying vec3 vC,vWp;varying float vT;uniform sampler2D uWave;uniform vec3 uEye;'+CLOUDS, 'varying vec3 vC,vWp;varying float vT;uniform vec3 uSun,uSunCol,uEye;uniform float uNight;');
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; this.scene.add(mesh); this.unseen.push(mesh);
  }

  private makeSky() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.);gl_Position=p.xyww;}',
      fragmentShader: `uniform vec3 uSun,uSunCol,uTop,uHor;uniform float uNight,uTime;varying vec3 d;${this.phone ? NOISE.replace('i<5', 'i<3') : NOISE}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(uHor,uTop,pow(smoothstep(0.,.62,y),.58));float s=max(dot(v,uSun),0.);c+=uSunCol*(pow(s,6.)*.07+pow(s,24.)*.13+pow(s,160.)*.5)*(1.-uNight*.85);
      vec2 g=v.xz/(v.y+1.)*150.,cell=floor(g);float st=h21(cell);c+=mix(vec3(1.,.8,.6),vec3(.7,.85,1.),fract(st*77.))*step(.986,st)*(1.+3.*step(.998,st))*smoothstep(.4,0.,length(fract(g)-.5))*uNight*smoothstep(.02,.25,v.y)*(.6+.4*sin(uTime*2.+st*900.));
      float band=exp(-pow(dot(v,normalize(vec3(.5,.35,-.7)))*3.2,2.));c+=vec3(.1,.11,.2)*uNight*band*fb(v.xz*5.+v.y*3.)*1.3*smoothstep(0.,.3,v.y);
      float disc=smoothstep(mix(.99935,.9991,uNight),mix(.9996,.9993,uNight),s);vec3 moon=vec3(1.7,1.75,1.9)*(.72+.4*vn(v.xy*130.));c+=mix(vec3(16.,13.,9.)*uSunCol,moon,uNight)*disc;
      if(v.y>.012){vec2 p=v.xz/(v.y+.2)*1.15+uTime*.0042;vec2 q=p+vec2(fb(p*1.7+uTime*.003),fb(p*1.7+5.))*.5;float k=fb(q),k2=fb(q+uSun.xz*.13+vec2(0.,.02)),den=smoothstep(.47,.68,k)*smoothstep(.012,.17,v.y);float sh=clamp((k2-k)*3.4+.3+(k-.5)*1.1,0.,1.);vec3 lit=uSunCol*.86+uTop*.34+.05*(1.-uNight),dark=mix(uHor,uTop,.45)*.82+uSunCol*.06;vec3 cl=mix(lit,dark,sh);cl+=uSunCol*(pow(s,7.)*.65*(1.-den*.75)+pow(s,40.)*1.4*(1.-den))*(1.-uNight*.7);c=mix(c,cl,den*mix(.93,.55,uNight));
      float hi=smoothstep(.45,.8,fb(vec2(v.x,v.z*2.6)/(v.y+.12)*.8+uTime*.002+9.))*smoothstep(.05,.4,v.y)*.3*(1.-den);c=mix(c,uSunCol*.8+uTop*.35,hi*(1.-uNight*.8));}
      gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); m.frustumCulled = false; m.renderOrder = 2; this.scene.add(m); return m;
  }
  /** Water: a mirror of the world bent by moving waves, with depth, foam and glitter. */
  private makeSea() {
    const mat = new THREE.ShaderMaterial({ uniforms: { ...this.u, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, fogNear: { value: 0 }, fogFar: { value: 0 } }, fog: true, transparent: true, depthWrite: false, vertexShader: 'varying vec3 w;varying vec4 m;uniform mat4 uMirrorAt;\n#include <fog_pars_vertex>\nvoid main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;m=uMirrorAt*q;vec4 mvPosition=viewMatrix*q;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `uniform vec3 uSun,uSunCol,uTop,uHor,uEye,uHero;uniform float uNight,uTime,uSea,uMirrorOn;uniform sampler2D uLand,uWave,uMirror;varying vec3 w;varying vec4 m;\n#include <fog_pars_fragment>\n${NOISE}
      vec3 W(vec2 q){return texture2D(uWave,q).rgb*2.-1.;}
      void main(){vec2 p=w.xz;float t=uTime,dist=distance(w,uEye);vec2 uv=((p+${HALF.toFixed(1)})/${CELL.toFixed(1)}+.5)/${N.toFixed(1)};float in_=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);float depth=mix(16.,uSea-texture2D(uLand,uv).r,in_);if(depth<-.25)discard;depth=max(depth,0.);
      vec3 a=W(p*.013+t*vec2(.0052,.0036)),b=W(p.yx*.037+t*vec2(-.0085,.0068)),c1=W(p*.11+t*vec2(.021,-.017)),d1=W(p.yx*.34+t*vec2(-.047,.039)),f1=W(p*1.05+t*vec2(.09,.07));
      float calm=mix(.35,1.,smoothstep(0.,3.,depth)),nr=smoothstep(60.,4.,dist);vec2 s=(a.xy*.55+b.yx*.75+c1.xy*.7+d1.yx*.5+f1.xy*.3*nr)*.15*calm;float crest=(a.b+b.b+c1.b)*.33;
      float rd=distance(p,uHero.xz),swim=step(uHero.y,uSea-.35)*smoothstep(3.4,.3,rd);float rp=rd*7.-t*6.5+vn(p*1.3)*2.;s+=normalize(p-uHero.xz+.001)*cos(rp)*.1*swim;
      vec3 v=(uEye-w)/dist,n=normalize(vec3(s.x,1.,s.y)),nf=normalize(vec3(s.x*.6,1.,s.y*.6));float fr=.025+.975*pow(1.-max(dot(nf,v),0.),5.);fr=min(fr,.92);vec3 r=reflect(-v,n);r.y=abs(r.y);
      float light=mix(1.,.13,uNight);vec3 lum=(.3+.72*uSunCol)*light;float path=depth/max(v.y,.28);vec3 body=mix(vec3(.045,.42,.4),vec3(.006,.075,.15),1.-exp(-depth*.26));body+=vec3(.02,.2,.17)*smoothstep(.1,.55,crest)*(.4+.6*pow(max(dot(-v,uSun),0.),2.))*1.6;body*=lum;
      vec3 sky=mix(uHor,uTop,pow(clamp(r.y,0.,1.),.5))+uSunCol*(pow(max(dot(r,uSun),0.),6.)*.16)*(1.-uNight*.8);vec2 ms=(a.xy*.55+b.yx*.75+c1.xy*.45+d1.yx*.16*nr)*.15*calm;vec2 mu=m.xy/m.w+ms*vec2(.55,.5)*mix(1.,.35,smoothstep(20.,260.,dist));vec3 rf=mix(sky,min(texture2D(uMirror,clamp(mu,.002,.998),.9).rgb,vec3(3.5)),uMirrorOn);
      vec3 c=mix(body,rf,fr);
      vec2 ds=s*1.35+(d1.xy*.5+f1.yx*.55)*.17;vec3 rs=reflect(-v,normalize(vec3(ds.x,1.,ds.y)));float sd=max(dot(rs,uSun),0.);vec3 r0=reflect(-v,vec3(0.,1.,0.));float lane=pow(max(dot(normalize(vec3(r0.x,max(r0.y,.02),r0.z)),uSun),0.),7.);
      float glit=pow(sd,mix(520.,240.,uNight))*mix(9.,2.4,uNight);vec2 gp=p*mat2(9.,2.,-3.,13.);vec2 gi=floor(gp);float gh=h21(gi),tw=pow(.5+.5*sin(t*(2.5+gh*5.)+gh*400.),14.)*step(.72,gh)*smoothstep(.26,.0,length(fract(gp)-.5+(vec2(gh,fract(gh*37.))-.5)*.4));
      glit+=tw*(lane*3.6+.045*smoothstep(.1,.5,c1.b+d1.b*.6))*smoothstep(55.,9.,dist)*mix(1.,.5,uNight);c+=uSunCol*glit;
      float fo=texture2D(uWave,p*.21+t*vec2(.012,-.009)).b,fo2=texture2D(uWave,p.yx*.57-t*vec2(.02,.013)).b,lace=smoothstep(.42,.6,fo*.55+fo2*.45);float wash=fract(depth*.62+t*.105+vn(p*.07)*1.4),roll=smoothstep(.0,.12,wash)*smoothstep(.55,.12,wash)*smoothstep(1.15,.2,depth);
      float foam=smoothstep(.2,.0,depth+(fo-.5)*.22)*.85+roll*lace*.45+smoothstep(.62,.9,crest)*lace*.35*smoothstep(3.,8.,depth);foam+=swim*smoothstep(.8,1.,sin(rp)*.5+.5)*lace*.22*smoothstep(.3,.7,rd)*smoothstep(2.6,.9,rd);foam=clamp(foam,0.,.92);c=mix(c,(uSunCol*.78+uTop*.28+.08)*mix(1.,.4,uNight),foam);
      float al=1.-exp(-path*.42);al=clamp(max(al,fr)+foam+min(glit,1.),0.,1.)*smoothstep(0.,.05,depth);gl_FragColor=vec4(c,mix(1.,al,in_));
      #include <fog_fragment>
      }` });
    // Share the live values, not copies of them.
    for (const k in this.u) mat.uniforms[k] = this.u[k]; const m = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), mat); m.frustumCulled = false; m.renderOrder = 1; this.scene.add(m); return m;
  }
  private makeMotes() {
    const n = 110, g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = Math.random() * 30; g.setAttribute('position', new THREE.BufferAttribute(a, 3)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform vec3 uHero;uniform float uTime,uNight;varying float f;void main(){vec3 p=position+vec3(sin(uTime*.4+position.z)*1.4,sin(uTime*.7+position.x)*.6,cos(uTime*.3+position.x)*1.4);p=uHero+mod(p-uHero,30.)-15.;p.y=uHero.y+.4+mod(position.y,5.)*.6+sin(uTime*.6+position.x)*.4;f=mix(.06,pow(.5+.5*sin(uTime*1.6+position.x*7.),2.)*3.2,uNight)*smoothstep(15.,9.,distance(p.xz,uHero.xz));vec4 q=viewMatrix*vec4(p,1.);gl_PointSize=min(mix(16.,58.,uNight)/-q.z,40.);gl_Position=projectionMatrix*q;}',
      fragmentShader: 'uniform float uNight;varying float f;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(vec3(1.,.93,.7),vec3(.75,1.,.25),uNight)*pow(max(1.-d,0.),2.)*f,1.);}' })); m.frustumCulled = false; m.renderOrder = 4; this.scene.add(m); return m;
  }

  /** Sets sun, moon, sky and fog for the time of day. */
  private light(at: THREE.Vector3) {
    const a = (this.day - 0.25) * Math.PI * 2, h = Math.sin(a), sun = new THREE.Vector3(Math.cos(a) * 0.86, h, 0.32 + Math.cos(a) * 0.2).normalize(), C = THREE.Color, night = this.night = smooth(0.04, -0.2, h), low = smooth(0.62, 0.02, Math.abs(h)) * (1 - night * 0.75);
    const dir = night > 0.5 ? sun.clone().negate().setY(Math.max(0.25, -sun.y)).normalize() : sun, strong = night > 0.5 ? smooth(-0.1, -0.3, h) : smooth(-0.03, 0.16, h);
    const col = new C(1, 0.93, 0.8).lerp(new C(1, 0.46, 0.17), low * low).lerp(new C(0.45, 0.6, 0.98), night > 0.5 ? 1 : 0), top = new C(0.055, 0.225, 0.62).lerp(new C(0.11, 0.17, 0.44), low * low).lerp(new C(0.007, 0.016, 0.052), night), hor = new C(0.47, 0.69, 0.9).lerp(new C(0.93, 0.48, 0.3), low * low * 0.9).lerp(new C(0.026, 0.05, 0.12), night);
    const u = this.u; u.uSun.value.copy(dir); u.uSunCol.value.copy(col).multiplyScalar(lerp(0.12, 1, strong)); u.uTop.value.copy(top); u.uHor.value.copy(hor); u.uNight.value = night; u.uGlow.value = lerp(0.1, 1.9, smooth(0.16, -0.05, h)); u.uFogSun.value.copy(dir); u.uFogGlow.value.copy(u.uSunCol.value).multiplyScalar(1 - night * 0.8);
    (this.scene.fog as THREE.FogExp2).color.copy(hor); this.sun.color.copy(col); this.sun.intensity = strong * (night > 0.5 ? 0.85 : lerp(4, 3.3, low)); this.sky.color.copy(top).lerp(hor, 0.5).lerp(new C(1, 1, 1), 0.2 * (1 - night)); this.sky.groundColor.set(0.3, 0.26, 0.17).multiplyScalar(lerp(1.4, 0.24, night)); this.sky.intensity = lerp(1.9, 5.2, night);
    // Move the shadow window in whole texels so edges do not crawl.
    const t = this.sun.target.position, texel = 84 / this.sun.shadow.mapSize.x * 4; t.set(Math.round(at.x / texel) * texel, Math.round(at.y / texel) * texel, Math.round(at.z / texel) * texel); this.sun.position.copy(t).addScaledVector(dir, 120);
  }

  /** Draws the world upside down for the water to show, only when water is in view. */
  private reflect(sea: number) {
    const e = this.camera.position; let wet = false; this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)); if (this.mirrors && e.y > sea + 0.05) for (const c of this.chunks) if (c.wet && Math.hypot(c.x - e.x, c.z - e.z) < (this.phone ? 240 : 360)) { this.ball.center.set(c.x, 0, c.z); this.ball.radius = 72; if (this.frustum.intersectsSphere(this.ball)) { wet = true; break; } }
    this.u.uMirrorOn.value = wet ? 1 : 0; if (!wet || (this.phone && this.frame % 2 && this.frame > 2)) return;
    const c = this.mirrorCam, f = this.camera.getWorldDirection(new THREE.Vector3()), p = c.projectionMatrix; c.position.set(e.x, 2 * sea - e.y, e.z); c.up.set(0, 1, 0); c.lookAt(e.x + f.x, c.position.y - f.y, e.z + f.z); c.updateMatrixWorld(); p.copy(this.camera.projectionMatrix); c.projectionMatrixInverse.copy(this.camera.projectionMatrixInverse);
    // Seen from below, the picture is upside down, so the lookup turns it over.
    this.u.uMirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(p).multiply(c.matrixWorldInverse);
    // Cut away everything under the surface.
    const n = new THREE.Plane(new THREE.Vector3(0, 1, 0), -sea + 0.06).applyMatrix4(c.matrixWorldInverse), k = new THREE.Vector4(n.normal.x, n.normal.y, n.normal.z, n.constant), m = p.elements, q = new THREE.Vector4((Math.sign(k.x) + m[8]) / m[0], (Math.sign(k.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); k.multiplyScalar(2 / k.dot(q)); m[2] = k.x; m[6] = k.y; m[10] = k.z + 1; m[14] = k.w;
    for (const o of this.unseen) o.visible = false; this.gl.shadowMap.autoUpdate = false; this.gl.setRenderTarget(this.mirror); this.gl.clear(); this.gl.render(this.scene, c); this.gl.shadowMap.autoUpdate = true; for (const o of this.unseen) o.visible = true;
  }

  update(b: Body, dt: number, time: number) {
    this.gl.info.reset(); this.frame++; this.day = (this.day + dt / 960) % 1; const u = this.u; u.uTime.value = time; this.hero.update(b, this.world, dt); this.camera.updateMatrixWorld(); const e = this.camera.position; u.uEye.value.copy(e); u.uHero.value.set(b.x, b.y, b.z); this.light(this.hero.root.position);
    const sea = Math.sin(time * 0.55) * 0.055 + Math.sin(time * 0.23) * 0.03; u.uSea.value = sea; this.sea.position.y = sea; this.sails.rotation.z = time * 0.35; this.beam.rotation.y = time * 0.45; this.beam.visible = this.night > 0.02; this.dome.position.copy(e); this.glow.position.copy(this.hero.lampAt).add(new THREE.Vector3(Math.cos(b.yaw) * 0.45, 0.35, -Math.sin(b.yaw) * 0.45)); this.glow.intensity = this.night * 3.4 * (0.93 + 0.07 * Math.sin(time * 9) * Math.sin(time * 5.3));
    for (const [i, o] of this.boats.entries()) { o.mesh.position.set(o.at.x, sea + Math.sin(time * 0.9 + i * 2) * 0.07, o.at.z); o.mesh.rotation.set(Math.sin(time * 0.8 + i) * 0.045, o.at.turn + Math.sin(time * 0.31 + i) * 0.05, Math.sin(time * 1.1 + i * 3) * 0.075); }
    this.life.update(dt, b, e);
    let budget = this.tick ? 2 : 1e9; for (const c of this.chunks) { const d = Math.hypot(c.x - e.x, c.z - e.z), k = this.phone ? 0.8 : 1; let want = d < 125 * k ? 0 : d < 260 * k ? 1 : d < 560 * k ? 2 : 3; if (c.lod >= 0 && want > c.lod && d < [150, 290, 600][c.lod] * k) want = c.lod; if (want === c.lod) continue; if (!c.made[want]) { if (budget-- <= 0) continue; c.made[want] = this.chunk(c, want); } c.mesh.geometry = c.made[want]; c.lod = want; }
    if (this.tick++ % 6 === 0) this.pick(this.phone ? 48 : 75, this.phone ? 620 : 900);
    this.reflect(sea); this.gl.setRenderTarget(this.post.target); this.gl.clear(); this.gl.render(this.scene, this.camera);
    const s = new THREE.Vector3().copy(u.uSun.value).multiplyScalar(1000).add(e).project(this.camera), ahead = Math.max(0, this.camera.getWorldDirection(new THREE.Vector3()).dot(u.uSun.value)); this.post.finish(new THREE.Vector2(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5), ahead > 0.15 ? smooth(0.15, 0.75, ahead) * lerp(0.6, 0.2, this.night) : 0, this.night);
  }
  resize(w: number, h: number, ratio: number) {
    this.gl.setPixelRatio(ratio); this.gl.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w > h ? 52 : 64; this.camera.updateProjectionMatrix(); const s = this.gl.getDrawingBufferSize(new THREE.Vector2()), k = this.phone ? 0.36 : 0.55; this.post.resize(s.x, s.y); this.mirror.setSize(Math.max(1, Math.round(s.x * k)), Math.max(1, Math.round(s.y * k))); this.u.uPix.value = s.y / (2 * Math.tan(this.camera.fov * Math.PI / 360));
  }
  /** Lets the first picture after a jump in position pick its plants at once. */
  refresh() { this.tick = 0; }
}

/** One kind of plant drawn many times in a single call. */
class Stand {
  count = 0; private readonly mesh: THREE.InstancedMesh; private readonly tint: THREE.InstancedBufferAttribute;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, private readonly max: number, shadow: THREE.Material | null, scene: THREE.Scene) {
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, max) * 3), 3); this.tint.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iTint', this.tint); this.mesh = new THREE.InstancedMesh(g, m, Math.max(1, max)); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = !!shadow; if (shadow) this.mesh.customDepthMaterial = shadow; scene.add(this.mesh);
  }
  get room() { return this.count < this.max; }
  put(p: Plant) {
    if (!this.room) return; const a = this.mesh.instanceMatrix.array, i = this.count++, o = i * 16, c = Math.cos(p.turn) * p.size, s = Math.sin(p.turn) * p.size; a[o] = c; a[o + 1] = 0; a[o + 2] = -s; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = p.size; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = s; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0; a[o + 12] = p.x; a[o + 13] = p.y; a[o + 14] = p.z; a[o + 15] = 1; (this.tint.array as Float32Array).set(p.tint, i * 3);
  }
  flush() { this.mesh.count = this.count; this.mesh.visible = this.count > 0; for (const a of [this.mesh.instanceMatrix, this.tint]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * a.itemSize); a.needsUpdate = true; } }
}
