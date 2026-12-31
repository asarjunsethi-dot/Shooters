/** Shapes for trees, rocks and bushes: a full one for close by and a light one for far away. */
import * as THREE from 'three';
import { Shapes, paint, type P3 } from './shapes';
import type { PlantKind, Rgb } from './world';

const BARK = paint('bark', 0.25, 0.155, 0.095), LEAF: Rgb = [0.2, 0.4, 0.075], PINE: Rgb = [0.085, 0.25, 0.115], ROCK = paint('rock', 0.4, 0.385, 0.375);
function oak(near: boolean) {
  const s = new Shapes(), c: P3 = [0, 5, 0];
  if (!near) { s.rod(BARK, 0, 1.6, 0, 0.2, 0.36, 3.6, 5); for (const [x, y, z, r, k] of [[0.25, 5.3, 0, 2.15, 11], [-1, 4.5, 0.6, 1.7, 7], [0.7, 4.4, -1, 1.6, 6]]) s.crown(LEAF, x, y, z, r, c, 1, k); return s; }
  s.lathe(BARK, 0, 0, 0, [[0.85, -0.5], [0.5, 0.2], [0.36, 0.9], [0.31, 2], [0.27, 3.1], [0.13, 4.8]], 11);
  for (const [a, y] of [[0.3, 2.5], [2.3, 2.8], [4.3, 2.3], [5.4, 3.2]]) s.tube(BARK, [[0, y - 0.5, 0], [Math.cos(a) * 0.6, y + 0.35, Math.sin(a) * 0.6], [Math.cos(a) * 1.4, y + 1.7, Math.sin(a) * 1.4]], [0.2, 0.13, 0.04], 6);
  for (const a of [0.9, 3, 5.1]) s.tube(BARK, [[0, 0.7, 0], [Math.cos(a) * 0.5, 0.18, Math.sin(a) * 0.5], [Math.cos(a) * 1.15, -0.15, Math.sin(a) * 1.15]], [0.24, 0.15, 0.05], 6);
  for (const [x, y, z, r] of [[0, 6, 0, 1.75], [1.45, 5, 0.3, 1.45], [-1.4, 4.8, 0.6, 1.5], [0.2, 4.7, 1.5, 1.4], [-0.3, 4.9, -1.5, 1.45], [1.05, 4.2, -1.1, 1.05], [-1.1, 5.8, -0.5, 1.2]]) s.crown(LEAF, x, y, z, r, c, 2, 24);
  return s;
}
function pine(near: boolean) {
  const s = new Shapes(); s.lathe(BARK, 0, 0, 0, near ? [[0.5, -0.5], [0.3, 0.3], [0.2, 2.5], [0.05, 7.6]] : [[0.32, -0.5], [0.05, 7.4]], near ? 9 : 4);
  const rows = near ? 10 : 5; for (let i = 0; i < rows; i++) {
    const t = i / (rows - 1), y = 1.75 + t * 6.1, r = 2.35 * Math.pow(1 - t, 0.85) + 0.32, n = Math.max(3, Math.round((near ? 10 : 6) * (1 - t * 0.6)));
    if (near || i < 4) s.add(new THREE.ConeGeometry(r * 0.62, 6.1 / rows * 1.7, near ? 10 : 5, 1, true).translate(0, 6.1 / rows * 0.5, 0), [PINE[0] * 0.55, PINE[1] * 0.55, PINE[2] * 0.55], 0, y, 0, { swing: 1, stuff: 'foliage', low: 0.6 });
    for (let k = 0; k < n; k++) { const a = k / n * 6.283 + i * 1.3, c = Math.cos(a), z = Math.sin(a), l = r * 1.12; s.card('needle', PINE, [c * l * 0.52, y - l * 0.1, z * l * 0.52], [c * 0.42, 1, z * 0.42], [-c, 0.42, -z], l * 1.15, l * 1.1, [c, 0.75, z], 0.62 + 0.5 * t + (k % 3) * 0.1); }
  }
  return s;
}
function palm(near: boolean) {
  const s = new Shapes(), bark = paint('bark', 0.46, 0.33, 0.2); s.tube(bark, [[0, -0.4, 0], [0.25, 2, 0], [0.85, 4.3, 0], [1.75, 6.3, 0]], [0.3, 0.2, 0.16, 0.13], near ? 10 : 5); const x = 1.75, y = 6.3, fronds = near ? 15 : 8, seg = near ? 7 : 3;
  for (let f = 0; f < fronds; f++) {
    const a = f / fronds * 6.283 + (f % 2) * 0.2, up = [0.95, 0.5, 0.15][f % 3], ca = Math.cos(a), sa = Math.sin(a), at = (t: number): P3 => { const d = t * 3.3; return [x + ca * d, y + up * t * 2.7 - t * t * (2.5 + up), sa * d]; };
    for (let i = 0; i < seg; i++) for (const side of [-1, 1]) { const A = at(i / seg), B = at((i + 1) / seg), w = 0.62, dip = 0.2, P = (p: P3, k: number): P3 => [p[0] - sa * k * w, p[1] - Math.abs(k) * dip, p[2] + ca * k * w], q = [P(A, 0), P(B, 0), P(B, side), P(A, 0), P(B, side), P(A, side)]; s.leafQuad(q, [[0, i / seg], [0, (i + 1) / seg], [side, (i + 1) / seg], [0, i / seg], [side, (i + 1) / seg], [side, i / seg]], [0.27, 0.46, 0.09], [ca * 0.5, 1, sa * 0.5], 0.8 + (f % 3) * 0.13); }
  }
  if (near) for (let i = 0; i < 4; i++) s.ball([0.26, 0.15, 0.07], x + Math.sin(i * 1.6) * 0.23, y - 0.22, Math.cos(i * 1.6) * 0.23, 0.16, 0.18, 0.16, 9); return s;
}
function rock(near: boolean) {
  const s = new Shapes(), g = new THREE.IcosahedronGeometry(1, near ? 7 : 1), p = g.attributes.position, v = new THREE.Vector3(), cuts = [[0.8, 0.5, 0.3, 0.8], [-0.6, 0.6, 0.55, 0.78], [0.1, 0.95, -0.3, 0.74], [-0.7, 0.1, -0.7, 0.82], [0.5, 0.2, -0.85, 0.8], [0.2, 0.3, 0.93, 0.83]].map(c => new THREE.Vector4(...c as [number, number, number, number]));
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const c of cuts) { const d = v.x * c.x + v.y * c.y + v.z * c.z - c.w; if (d > 0) { v.x -= c.x * d * 0.85; v.y -= c.y * d * 0.85; v.z -= c.z * d * 0.85; } } const k = 1.02 + 0.05 * Math.sin(v.x * 5.3 + 1) * Math.sin(v.y * 4.7) + 0.03 * Math.sin(v.z * 9.3 + v.x * 7); p.setXYZ(i, v.x * k * 1.2, Math.max(-0.35, v.y * k * 0.9) + 0.1, v.z * k * 1.05); }
  g.computeVertexNormals(); const sum = new Map<string, THREE.Vector3>(), n = g.attributes.normal, key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const k = key(i), a = sum.get(k); v.fromBufferAttribute(n, i); if (a) a.add(v); else sum.set(k, v.clone()); } for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))!).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return s.add(g, ROCK, 0, 0, 0, { low: 0.6 });
}
function bush(near: boolean) { const s = new Shapes(), c: P3 = [0, 0.3, 0]; for (const [x, y, z, r] of near ? [[0, 0.5, 0, 0.72], [0.55, 0.36, 0.2, 0.5], [-0.5, 0.38, 0.25, 0.52], [0.05, 0.35, -0.55, 0.5]] : [[0, 0.45, 0, 0.85]]) s.crown(LEAF, x, y, z, r, c, 1, near ? 14 : 7, x === 0 ? 'bloom' : 'leaf'); return s; }
const MAKE: Record<PlantKind, (near: boolean) => Shapes> = { oak, pine, palm, rock, bush };
export const plantShape = (kind: PlantKind, near: boolean) => MAKE[kind](near).geometry();
