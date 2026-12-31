/** The last touch on every picture: soft glow, light shafts from the sun and gentle grading. */
import * as THREE from 'three';
const V = 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  readonly target: THREE.WebGLRenderTarget; private readonly a: THREE.WebGLRenderTarget; private readonly b: THREE.WebGLRenderTarget; private readonly c: THREE.WebGLRenderTarget; private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private readonly tri: THREE.Mesh; private readonly scene = new THREE.Scene();
  private readonly pick: THREE.ShaderMaterial; private readonly blur: THREE.ShaderMaterial; private readonly rays: THREE.ShaderMaterial; private readonly mix: THREE.ShaderMaterial;
  constructor(private readonly gl: THREE.WebGLRenderer, samples: number) {
    const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }); this.a = new THREE.WebGLRenderTarget(1, 1, o); this.b = new THREE.WebGLRenderTarget(1, 1, o); this.c = new THREE.WebGLRenderTarget(1, 1, o);
    const mat = (u: string[], f: string) => new THREE.ShaderMaterial({ uniforms: Object.fromEntries(u.map(k => [k, { value: null }])), vertexShader: V, fragmentShader: f, depthTest: false, depthWrite: false });
    this.pick = mat(['t', 'px'], 'uniform sampler2D t;uniform vec2 px;varying vec2 v;vec3 g(vec2 o){vec3 c=min(texture2D(t,v+o*px).rgb,vec3(14.));float l=max(c.r,max(c.g,c.b));return c*max(l-.82,0.)/max(l,.001)/(1.+l*.12);}void main(){gl_FragColor=vec4((g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.25,1.);}');
    this.blur = mat(['t', 'px'], 'uniform sampler2D t;uniform vec2 px;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+px*1.385).rgb+texture2D(t,v-px*1.385).rgb)*.316;c+=(texture2D(t,v+px*3.23).rgb+texture2D(t,v-px*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}');
    this.rays = mat(['t', 'sun', 'k'], 'uniform sampler2D t;uniform vec2 sun;uniform float k;varying vec2 v;void main(){vec2 d=(sun-v)/18.*.92,p=v+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5);vec3 c=vec3(0.);float w=1.;for(int i=0;i<18;i++){c+=min(texture2D(t,p).rgb,vec3(2.5))*w;p+=d;w*=.94;}gl_FragColor=vec4(c/18.*k,1.);}');
    this.mix = mat(['t', 'glow', 'shafts', 'night'], `uniform sampler2D t,glow,shafts;uniform float night;varying vec2 v;void main(){vec3 c=texture2D(t,v).rgb;c+=texture2D(glow,v).rgb*.6+texture2D(shafts,v).rgb;float l=dot(c,vec3(.25,.65,.1));c=mix(vec3(l),c,1.07);c*=mix(vec3(.93,.98,1.09),vec3(1.05,1.01,.94),smoothstep(.05,.7,l+night*.2));vec2 q=v-.5;c*=1.-dot(q,q)*.42;gl_FragColor=vec4(max(c,0.),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5)-.5)/255.;}`);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.scene.add(this.tri);
  }
  resize(w: number, h: number) { this.target.setSize(w, h); for (const t of [this.a, this.b, this.c]) t.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); }
  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, u: Record<string, unknown>) { for (const k in u) m.uniforms[k].value = u[k]; this.tri.material = m; this.gl.setRenderTarget(to); this.gl.render(this.scene, this.cam); }
  /** `sun` is its place on the screen and `k` how strongly it shines through. */
  finish(sun: THREE.Vector2, k: number, night: number) {
    const w = this.a.width, h = this.a.height, px = (x: number, y: number) => new THREE.Vector2(x / w, y / h); this.pass(this.pick, this.a, { t: this.target.texture, px: px(0.25, 0.25) });
    if (k > 0.01) this.pass(this.rays, this.c, { t: this.a.texture, sun, k }); else { this.gl.setRenderTarget(this.c); this.gl.clear(); }
    for (const s of [1, 2.2, 4.4]) { this.pass(this.blur, this.b, { t: this.a.texture, px: px(s, 0) }); this.pass(this.blur, this.a, { t: this.b.texture, px: px(0, s) }); }
    this.pass(this.mix, null, { t: this.target.texture, glow: this.a.texture, shafts: this.c.texture, night });
  }
}
