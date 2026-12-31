/** Shared shader pieces and the small textures they read, all made on the spot. */
import * as THREE from 'three';
import { random } from './util';

export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+13.7;a*=.5;}return s;}
`;
/** Tilts a normal by a height, using neighbouring pixels. */
export const BUMP = `
vec3 bump(vec3 n,vec3 p,float h){vec3 a=dFdx(p),b=dFdy(p),r1=cross(b,n),r2=cross(n,a);float d=dot(a,r1);return normalize(abs(d)*n-sign(d)*(dFdx(h)*r1+dFdy(h)*r2)+1e-7);}
`;
/** Slow shadows of clouds crossing the land. */
export const CLOUDS = `
float clouds(sampler2D w,vec2 p,float t){float k=texture2D(w,p*.0011+t*vec2(.0011,.0006)).b*.65+texture2D(w,p*.0031-t*vec2(.0007,.0004)).b*.35;return mix(.62,1.06,smoothstep(.4,.58,k));}
`;

/** Haze takes on the colour of the sun when you look toward it. */
export function warmFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogV;\n#endif'; C.fog_vertex = '#ifdef USE_FOG\nvFogV=mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor;varying vec3 vFogV;uniform float fogDensity;uniform vec3 uFogSun,uFogGlow;\n#endif';
  C.fog_fragment = '#ifdef USE_FOG\n{float fd=length(vFogV),ff=1.-exp(-fogDensity*fogDensity*fd*fd);vec3 fr=(vec4(vFogV/fd,0.)*viewMatrix).xyz;float fs=max(dot(fr,uFogSun),0.);gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor+uFogGlow*(pow(fs,6.)*.14+pow(fs,24.)*.2),ff);}\n#endif';
}

/** Slopes in red and green, height in blue. Repeats without a seam. */
export function waveTexture() {
  const n = 256, r = random(9), waves = Array.from({ length: 42 }, (_, i) => { const m = 1 + Math.pow(i / 41, 1.4) * 17, a = r() * 6.283; const x = Math.round(Math.cos(a) * m), y = Math.round(Math.sin(a) * m) || 1; return { x, y, p: r() * 6.283, a: 1 / Math.pow(Math.hypot(x, y), 1.15) }; });
  const h = new Float32Array(n * n); let lo = 9, hi = -9; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0; for (const w of waves) { const v = Math.sin((w.x * i + w.y * j) / n * 6.28318 + w.p); s += w.a * (v * 0.6 + (1 - Math.abs(v)) * 0.7); } h[j * n + i] = s; lo = Math.min(lo, s); hi = Math.max(hi, s); }
  const d = new Uint16Array(n * n * 4), half = THREE.DataUtils.toHalfFloat, H = (i: number, j: number) => h[((j + n) % n) * n + (i + n) % n]; let sum = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sum += (H(i + 1, j) - H(i - 1, j)) ** 2; const k = 0.3 / Math.sqrt(sum / (n * n));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d.set([(H(i - 1, j) - H(i + 1, j)) * k * 0.5 + 0.5, (H(i, j - 1) - H(i, j + 1)) * k * 0.5 + 0.5, (H(i, j) - lo) / (hi - lo), 1].map(half), (j * n + i) * 4);
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Four painted tiles: broad leaves, needles, a palm frond and blossom. */
export function leafTexture() {
  const S = 512, H = S / 2, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, r = random(4);
  const leaf = (x: number, y: number, a: number, l: number, w: number, v: number) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fillStyle = `rgb(${v},${v},${v})`; g.fill(); g.strokeStyle = `rgba(255,255,255,.35)`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(l * 0.1, 0); g.lineTo(l * 0.85, 0); g.stroke(); g.restore(); };
  for (let i = 0; i < 74; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 84 * (1 - i / 160); leaf(H / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d, a + (r() - 0.5) * 1.5, 30 + r() * 14, 10 + r() * 4, 135 + i * 1.3 + r() * 24); }
  for (let i = 0; i < 9; i++) { const a = Math.PI / 2 + (i - 4) * 0.27, x = H + H / 2, y = 14; for (let q = 0; q < 24; q++) { const t = q / 24, px = x + Math.cos(a) * t * 205, py = y + Math.sin(a) * t * 205; for (const s of [-1, 1]) leaf(px, py, a + s * 0.75, 36 * (1 - t * 0.55), 4.2, 135 + r() * 60 + t * 55); } }
  for (let q = 0; q < 34; q++) { const t = q / 34, y = H + 8 + t * (H - 24); for (const s of [-1, 1]) leaf(H / 2, y, Math.PI / 2 - s * (1.15 - t * 0.7), 112 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.2)) + 8, 7, 165 + r() * 60); }
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 92, x = H * 1.5 + Math.cos(a) * d, y = H * 1.5 + Math.sin(a) * d; if (i % 3) leaf(x, y, a, 26, 8, 120 + r() * 50); else for (let p = 0; p < 5; p++) leaf(x, y, p * 1.257 + a, 15, 7, 240); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = false; return t;
}
/** The corner of a tile in the texture above, with y measured from the bottom. */
export const TILE: Record<'leaf' | 'needle' | 'frond' | 'bloom', [number, number]> = { leaf: [0, 0.5], needle: [0.5, 0.5], frond: [0, 0], bloom: [0.5, 0] };
