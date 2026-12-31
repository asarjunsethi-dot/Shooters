/** Shapes for trees, rocks and bushes: a full one for close by and a light one for far away. */
import * as THREE from 'three';
import { Shapes } from './shapes';
import type { PlantKind, Rgb } from './world';

const BARK: Rgb = [0.2, 0.12, 0.07], LEAF: Rgb = [0.17, 0.35, 0.07], PINE: Rgb = [0.075, 0.23, 0.11];
function oak(near: boolean) {
  const s = new Shapes(), c: [number, number, number] = [0, 5, 0];
  if (!near) { s.rod(BARK, 0, 1.6, 0, 0.2, 0.34, 3.6, 5); s.crown(LEAF, 0.2, 5.1, 0, 2.7, c, 1, 0.16); s.crown(LEAF, -0.8, 4.2, 0.6, 1.9, c, 1, 0.16); return s; }
  s.lathe(BARK, 0, 0, 0, [[0.72, -0.5], [0.45, 0.25], [0.32, 1.2], [0.26, 3], [0.14, 4.6]], 9).rod(BARK, 0.62, 3.2, 0, 0.09, 0.16, 1.9, 6, { rz: -0.75 }).rod(BARK, -0.55, 3, 0.25, 0.08, 0.15, 1.8, 6, { rz: 0.7 });
  for (const [x, y, z, r] of [[0, 5.9, 0, 1.75], [1.4, 4.9, 0.3, 1.45], [-1.35, 4.7, 0.6, 1.5], [0.2, 4.6, 1.45, 1.4], [-0.3, 4.8, -1.45, 1.45], [1, 4.15, -1.1, 1.05], [-1.1, 5.7, -0.5, 1.2]]) s.crown(LEAF, x, y, z, r, c, 3, 0.11, 0.55);
  return s;
}
function pine(near: boolean) {
  const s = new Shapes(), n = near ? 13 : 6; s.rod(BARK, 0, 1, 0, 0.16, 0.34, 3, near ? 8 : 4);
  const tiers = near ? [[1.4, 2.3, 2.9], [3, 1.95, 2.7], [4.6, 1.5, 2.4], [6.1, 1.0, 2.2]] : [[1.4, 2.3, 4.2], [4.2, 1.6, 4]];
  for (const [y, r, h] of tiers) { const g = new THREE.LatheGeometry([[r * 0.25, 0.35], [r, 0], [r * 0.86, 0.22], [r * 0.42, h * 0.5], [0, h]].map(p => new THREE.Vector2(p[0], p[1])), n); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = Math.hypot(p.getX(i), p.getZ(i)) / r; p.setY(i, p.getY(i) - (near ? Math.abs(Math.sin(a * 3.5 + y)) * 0.34 * k * k : 0)); } g.computeVertexNormals(); s.add(g, PINE, 0, y, 0, { leaf: 1, low: 0.5, ry: y }); }
  return s;
}
function palm(near: boolean) {
  const s = new Shapes(), bark: Rgb = [0.38, 0.26, 0.15], n = near ? 7 : 3; let x = 0, y = -0.3;
  for (let i = 0; i < n; i++) { const a = 0.05 + i / n * 0.32, l = 6.4 / n; x += Math.sin(a) * l / 2; y += Math.cos(a) * l / 2; s.rod(bark, x, y, 0, 0.17 - i / n * 0.05, 0.25 - i / n * 0.08, l * 1.06, near ? 9 : 5, { rz: -a }); x += Math.sin(a) * l / 2; y += Math.cos(a) * l / 2; }
  const fronds = near ? 11 : 6, seg = near ? 6 : 3; for (let f = 0; f < fronds; f++) {
    const g = new THREE.PlaneGeometry(1, 1, 2, seg), p = g.attributes.position, up = f % 2 ? 0.55 : 0.15; for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i), u = p.getX(i) * 2, w = 0.42 * Math.sin(Math.PI * Math.min(1, t * 0.88 + 0.12)); p.setXYZ(i, u * w, up * t * 2.6 - t * t * (2.6 + up) - Math.abs(u) * w * 0.55, t * 3.1); }
    g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) if (nn.getY(i) < 0) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i)); s.add(g, [0.24, 0.42, 0.09], x, y, 0, { leaf: 1, ry: f / fronds * 6.283 });
  }
  if (near) for (let i = 0; i < 3; i++) s.ball([0.26, 0.15, 0.07], x + Math.sin(i * 2.1) * 0.24, y - 0.2, Math.cos(i * 2.1) * 0.24, 0.16, 0.18, 0.16, 8); return s;
}
function rock(near: boolean) {
  const s = new Shapes(), g = new THREE.IcosahedronGeometry(1, near ? 4 : 1), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.86 + 0.16 * Math.sin(v.x * 3.1 + 1) * Math.sin(v.y * 2.7) + 0.1 * Math.sin(v.z * 5.3 + v.x * 4) + 0.04 * Math.sin(v.y * 11 + v.z * 9); p.setXYZ(i, v.x * k * 1.15, Math.max(-0.35, v.y * k * 0.82) + 0.12, v.z * k); }
  const flat = new Map<string, THREE.Vector3>(); g.computeVertexNormals(); const n = g.attributes.normal, key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const k = key(i), a = flat.get(k); v.fromBufferAttribute(n, i); if (a) a.add(v); else flat.set(k, v.clone()); } for (let i = 0; i < p.count; i++) { v.copy(flat.get(key(i))!).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return s.add(g, [0.36, 0.34, 0.33], 0, 0, 0, { low: 0.6 });
}
function bush(near: boolean) { const s = new Shapes(), c: [number, number, number] = [0, 0.3, 0]; for (const [x, y, z, r] of near ? [[0, 0.5, 0, 0.72], [0.55, 0.36, 0.2, 0.5], [-0.5, 0.38, 0.25, 0.52], [0.05, 0.35, -0.55, 0.5]] : [[0, 0.45, 0, 0.85]]) s.crown(LEAF, x, y, z, r, c, near ? 2 : 1); return s; }
const MAKE: Record<PlantKind, (near: boolean) => Shapes> = { oak, pine, palm, rock, bush };
export const plantShape = (kind: PlantKind, near: boolean) => MAKE[kind](near).geometry();
