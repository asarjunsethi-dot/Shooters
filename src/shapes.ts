/** Collects simple coloured shapes into one mesh. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TILE } from './shaders';
import { random } from './util';
import type { Rgb } from './world';

/** What a surface is made of. The numbers are read by the shader in materials.ts. */
export const STUFF = { plain: 0, wood: 1, tile: 2, brick: 3, plaster: 4, cloth: 5, metal: 6, rock: 7, foliage: 8, skin: 9, hair: 10, leather: 11, eye: 12, bark: 13, card: 20 } as const;
export type Stuff = keyof typeof STUFF;
const made = new Map<Rgb, Stuff>();
/** Remembers what a named colour is made of. */
export const paint = (stuff: Stuff, r: number, g: number, b: number): Rgb => { const c: Rgb = [r, g, b]; made.set(c, stuff); return c; };

export interface Look { glow?: number; /** How far it moves in the wind, most at the bottom. */ sway?: number; /** Moves as one piece in the wind. */ swing?: number; rx?: number; ry?: number; rz?: number; /** Colour multiplier at the bottom of the shape. */ low?: number; /** Radius of a round shape, so patterns wrap round it. */ wrap?: number; stuff?: Stuff }
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), n0 = new THREE.Vector3();
export type P3 = [number, number, number];

export class Shapes {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private uv: number[] = []; private fx: number[] = []; private readonly rnd = random(17);
  /** Everything added is placed inside this frame. */
  frame = new THREE.Matrix4();
  add(g: THREE.BufferGeometry, c: Rgb, x: number, y: number, z: number, o: Look = {}) {
    /* `uv2`, when present, is a blush of red. */ const s = g.index ? g.toNonIndexed() : g, p = s.attributes.position, n = s.attributes.normal, u = s.attributes.uv; if (!n) s.computeVertexNormals();
    m.compose(at.set(x, y, z), q.setFromEuler(e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), one).premultiply(this.frame); nm.getNormalMatrix(m);
    s.computeBoundingBox(); const b = s.boundingBox!, y0 = b.min.y, h = b.max.y - y0 || 1, low = o.low ?? 1, stuff = o.stuff ?? made.get(c) ?? 'plain', kind = STUFF[stuff], sx = b.max.x - b.min.x, sz = b.max.z - b.min.z, off = this.rnd() * 7;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) - y0) / h, k = low + (1 - low) * t, X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); let a: number, d: number;
      if (o.wrap && u) { a = u.getX(i) * 6.283 * o.wrap; d = Y; } else {
        const f = i - i % 3; n0.fromBufferAttribute(s.attributes.normal, f); const ax = Math.abs(n0.x), ay = Math.abs(n0.y), az = Math.abs(n0.z);
        if (ax >= ay && ax >= az) { a = Z; d = Y; if (stuff === 'wood' && sz > h) { a = Y; d = Z; } } else if (ay >= az) { a = Z; d = X; if (stuff === 'wood' && sz > sx) { a = X; d = Z; } } else { a = X; d = Y; if (stuff === 'wood' && sx > h) { a = Y; d = X; } }
      }
      v.set(X, Y, Z).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); v.fromBufferAttribute(s.attributes.normal, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      { const f = s.attributes.uv2?.getX(i) ?? 0; this.col.push(c[0] * k * (1 + f * 0.06), c[1] * k * (1 - f * 0.3), c[2] * k * (1 - f * 0.28)); } this.uv.push(a + (stuff === 'wood' ? off : 0), d); this.fx.push(o.glow ?? 0, o.swing ?? (o.sway ?? 0) * (1 - t), kind);
    }
    return this;
  }
  box(c: Rgb, x: number, y: number, z: number, w: number, h: number, d: number, o: Look & { r?: number } = {}) {
    const r = Math.min(o.r ?? 0.06, w / 2.01, h / 2.01, d / 2.01); return this.add(new RoundedBoxGeometry(w, h, d, 1, r), c, x, y, z, o);
  }
  rod(c: Rgb, x: number, y: number, z: number, top: number, bottom: number, h: number, sides = 12, o: Look = {}) { return this.add(new THREE.CylinderGeometry(top, bottom, h, sides), c, x, y, z, { wrap: Math.max(top, bottom), ...o }); }
  /** A turned shape: pairs of radius and height, bottom to top. */
  lathe(c: Rgb, x: number, y: number, z: number, pts: [number, number][], sides = 14, o: Look = {}) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), sides), c, x, y, z, { wrap: Math.max(...pts.map(p => p[0])), ...o }); }
  ball(c: Rgb, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, detail = 14, o: Look = {}) {
    return this.add(new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(rx, ry, rz), c, x, y, z, o);
  }
  /** A bent tube through points, with a thickness at each. Good for hair, fingers, straps and roots. */
  tube(c: Rgb, pts: P3[], radii: number[], sides = 8, o: Look & { /** Squeezes the tube flat along z. */ flat?: number } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n = (pts.length - 1) * 4, f = curve.computeFrenetFrames(n), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], len = curve.getLength(), flat = o.flat ?? 1;
    for (let i = 0; i <= n; i++) {
      const t = i / n, c0 = curve.getPoint(t), k = t * (radii.length - 1), a = Math.min(radii.length - 2, Math.floor(k)), r = radii[a] + (radii[a + 1] - radii[a]) * (k - a);
      for (let j = 0; j <= sides; j++) { const w = j / sides * 6.28318; v.set(0, 0, 0).addScaledVector(f.normals[i], Math.cos(w)).addScaledVector(f.binormals[i], Math.sin(w)); pos.push(c0.x + v.x * r, c0.y + v.y * r, c0.z + v.z * r * flat); nor.push(v.x, v.y, v.z / flat); uv.push(j / sides, t * len); if (i && j) { const q0 = (i - 1) * (sides + 1) + j - 1; idx.push(q0, q0 + sides + 1, q0 + 1, q0 + 1, q0 + sides + 1, q0 + sides + 2); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    // Turn the faces outward whichever way the frames ran.
    const A = new THREE.Vector3(...pos.slice(0, 3)), B = new THREE.Vector3().fromArray(pos, (sides + 1) * 3), C = new THREE.Vector3().fromArray(pos, 3); if (B.sub(A).cross(C.sub(A)).dot(v.fromArray(nor, 0)) < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } g.setIndex(idx);
    return this.add(g, c, 0, 0, 0, { wrap: Math.max(...radii), ...o });
  }
  /** A flat painted leaf cluster facing along a direction, lit as part of a bigger round shape. */
  card(tile: keyof typeof TILE, c: Rgb, p: P3, face: P3, up: P3, w: number, h: number, normal: P3, shade = 1) {
    const F = new THREE.Vector3(...face).normalize(), U = new THREE.Vector3(...up), R = U.clone().cross(F).normalize(); U.crossVectors(F, R).normalize(); const [tu, tv] = TILE[tile], N = new THREE.Vector3(...normal).normalize().transformDirection(this.frame);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(...p).addScaledVector(R, a * w / 2).addScaledVector(U, b * h / 2).applyMatrix4(this.frame); this.pos.push(v.x, v.y, v.z); this.nor.push(N.x, N.y, N.z); const k = shade * (b < 0 ? 0.86 : 1.08); this.col.push(c[0] * k, c[1] * k, c[2] * k); this.uv.push(tu + (a + 1) * 0.249 + 0.001, tv + (b + 1) * 0.249 + 0.001); this.fx.push(0, 1, STUFF.card); }
    return this;
  }
  /** Two painted triangles of a bent palm leaf. `u` runs out from the middle, `t` along it. */
  leafQuad(pts: P3[], uv: number[][], c: Rgb, normal: P3, shade: number) {
    const [tu, tv] = TILE.frond, N = new THREE.Vector3(...normal).normalize(); pts.forEach((p, i) => { this.pos.push(...p); this.nor.push(N.x, N.y, N.z); this.col.push(c[0] * shade, c[1] * shade, c[2] * shade); this.uv.push(tu + 0.25 + uv[i][0] * 0.245, tv + 0.49 - uv[i][1] * 0.47); this.fx.push(0, 1, STUFF.card); }); return this;
  }
  /** A soft mass of leaves: a dark heart with painted leaves standing out of it. */
  crown(c: Rgb, x: number, y: number, z: number, r: number, centre: P3, detail: number, cards: number, tile: 'leaf' | 'bloom' = 'leaf', low = 0.5) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = g.attributes.normal, core = cards ? 0.84 : 1, lit = (vx: number, vy: number, vz: number): P3 => [vx + (x + vx * r - centre[0]) / (r * 2), vy + (y + vy * r - centre[1]) / (r * 2) + 0.3, vz + (z + vz * r - centre[2]) / (r * 2)];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = core * (1 + 0.12 * Math.sin(v.x * 4.1 + x * 3) * Math.sin(v.y * 4.7 + y) * Math.sin(v.z * 4.3 + z * 2) * 1.6); p.setXYZ(i, v.x * r * k, v.y * r * k * 0.86, v.z * r * k); const l = lit(v.x, v.y, v.z), s = Math.hypot(...l) || 1; n.setXYZ(i, l[0] / s, l[1] / s, l[2] / s); }
    this.add(g, cards ? [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72] : c, x, y, z, { swing: 1, low, stuff: 'foliage' });
    for (let i = 0; i < cards; i++) { const t = (i + 0.5) / cards, ny = 1 - t * 1.75, s = Math.sqrt(Math.max(0, 1 - ny * ny)), a = i * 2.39996 + x * 5, d: P3 = [Math.cos(a) * s, ny, Math.sin(a) * s], j = () => (this.rnd() - 0.5) * 1.5, w = r * (0.85 + this.rnd() * 0.4) * Math.min(1.25, 5.2 / Math.sqrt(cards)), k = r * (0.84 + this.rnd() * 0.14); this.card(tile, c, [x + d[0] * k, y + d[1] * k * 0.86, z + d[2] * k], [d[0] + j(), d[1] + j(), d[2] + j()], [j(), 1, j()], w, w, lit(...d), (low + (1 - low) * (ny * 0.5 + 0.5)) * (0.92 + this.rnd() * 0.3)); }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('aFx', f(this.fx, 3));
    g.computeBoundingSphere(); return g;
  }
}
