/** Buildings and landmarks. Each one adds its shapes and its solid parts together, so they always match. */
import * as THREE from 'three';
import { Shapes, paint } from './shapes';
import { random } from './util';
import { place, type Rgb, type World } from './world';

const WALL = paint('plaster', 0.86, 0.76, 0.58), BEAM = paint('wood', 0.23, 0.125, 0.07), ROOF = paint('tile', 0.62, 0.17, 0.09), SLATE = paint('tile', 0.16, 0.3, 0.39), STONE = paint('brick', 0.5, 0.475, 0.45), PALE = paint('brick', 0.74, 0.7, 0.62), CUT = paint('plaster', 0.72, 0.68, 0.6);
const WOOD = paint('wood', 0.42, 0.25, 0.13), PLANK = paint('wood', 0.52, 0.35, 0.2), GOLD = paint('metal', 0.85, 0.52, 0.12), WARM: Rgb = [1, 0.5, 0.13], RUNE: Rgb = [0.25, 0.9, 0.85], MOSS = paint('foliage', 0.19, 0.31, 0.08), MENHIR = paint('rock', 0.5, 0.48, 0.46), CLOTH = [paint('cloth', 0.7, 0.13, 0.1), paint('cloth', 0.1, 0.38, 0.48), paint('cloth', 0.86, 0.56, 0.13)], BLOOMS: Rgb[] = [[0.9, 0.2, 0.28], [0.98, 0.72, 0.2], [0.95, 0.92, 0.88], [0.62, 0.32, 0.85]], LEAF: Rgb = [0.2, 0.4, 0.08], LACQUER = paint('wood', 0.75, 0.17, 0.09), PALE_CLOTH = paint('cloth', 0.88, 0.82, 0.68);

export interface Structures { meshes: { id: string; geometry: THREE.BufferGeometry }[]; /** Parts made of leaves. */ leafy: THREE.BufferGeometry[]; /** Boats, which ride the water. */ boats: { geometry: THREE.BufferGeometry; x: number; z: number; turn: number }[]; /** Tops of the chimneys. */ smoke: [number, number, number][]; /** Parts that turn, placed by the scene. */ sails: { geometry: THREE.BufferGeometry; x: number; y: number; z: number; turn: number }; lamp: { x: number; y: number; z: number } }

/** Adds shapes and solids in a local frame turned around the vertical. */
class Site {
  readonly s = new Shapes(); /** Leaves, drawn with their own material. */ readonly g = new Shapes(); readonly smoke: [number, number, number][] = []; private ox = 0; private oy = 0; private oz = 0; private t = 0;
  constructor(readonly w: World) {}
  move(x: number, y: number, z: number, turn = 0) { this.ox = x; this.oy = y; this.oz = z; this.t = turn; this.s.frame.makeRotationY(turn).setPosition(x, y, z); this.g.frame.copy(this.s.frame); return this; }
  get level() { return this.oy; }
  world(x: number, z: number): [number, number] { const c = Math.cos(this.t), s = Math.sin(this.t); return [this.ox + x * c + z * s, this.oz - x * s + z * c]; }
  ground(x: number, z: number) { const [a, b] = this.world(x, z); return this.w.ground(a, b) - this.oy; }
  solid(x: number, z: number, hx: number, hz: number, y0: number, y1: number, turn = 0) { const [a, b] = this.world(x, z); this.w.box(a, b, hx, hz, this.t + turn, this.oy + y0, this.oy + y1); }
  post(x: number, z: number, r: number, y0: number, y1: number) { const [a, b] = this.world(x, z); this.w.post(a, b, r, this.oy + y0, this.oy + y1); }
  /** A low bank of leaves and flowers. */
  bed(x: number, z: number, w: number, r: () => number, y = 0) { const n = Math.ceil(w / 0.42); for (let i = 0; i < n; i++) { const px = x + (i / Math.max(1, n - 1) - 0.5) * w, s = 0.24 + r() * 0.12; this.g.crown(LEAF, px, y + s * 0.7, z + (r() - 0.5) * 0.12, s, [px, y, z], 1, 7, r() > 0.45 ? 'bloom' : 'leaf', 0.6); const c = BLOOMS[Math.floor(r() * 4)]; for (let k = 0; k < 4; k++) this.s.ball(c, px + (r() - 0.5) * 0.42, y + s * 1.25 + r() * 0.16, z + (r() - 0.35) * 0.34, 0.042, 0.034, 0.042, 6); } }
  /** A solid block you can see. */
  block(c: Rgb, x: number, y: number, z: number, w: number, h: number, d: number, turn = 0, r = 0.08) { this.s.box(c, x, y, z, w, h, d, { ry: turn, r, low: 0.8 }); this.solid(x, z, w / 2, d / 2, y - h / 2, y + h / 2, turn); }
}

function roof(s: Shapes, c: Rgb, y: number, w: number, d: number, h: number) {
  const a = Math.atan2(h, w / 2), l = Math.hypot(h, w / 2) + 0.55;
  for (const k of [-1, 1]) s.box(c, k * (w / 4 + 0.12), y + h / 2 - 0.1, 0, l, 0.2, d + 0.9, { rz: -k * a, r: 0.07 });
  s.box(BEAM, 0, y + h + 0.06, 0, 0.26, 0.24, d + 1.1);
  const g = new THREE.BufferGeometry(), hw = w / 2, z = d / 2; // the two gable ends
  g.setAttribute('position', new THREE.Float32BufferAttribute([-hw, y, z, hw, y, z, 0, y + h, z, hw, y, -z, -hw, y, -z, 0, y + h, -z], 3)); g.computeVertexNormals(); s.add(g, WALL, 0, 0, 0);
}
function lantern(t: Site, x: number, z: number, y = t.ground(x, z)) {
  t.s.rod(BEAM, x, y + 1.3, z, 0.05, 0.08, 2.6, 8).box(BEAM, x, y + 2.62, z, 0.36, 0.08, 0.36).box(WARM, x, y + 2.42, z, 0.22, 0.32, 0.22, { glow: 0.95 }).box(BEAM, x, y + 2.22, z, 0.3, 0.07, 0.3); t.post(x, z, 0.1, y - 1, y + 2.6);
}
function house(t: Site, w: number, d: number, h: number, c: Rgb) {
  const s = t.s; s.box(STONE, 0, 0.1, 0, w + 0.3, 0.9, d + 0.3, { r: 0.1 }).box(WALL, 0, h / 2 + 0.2, 0, w, h, d, { low: 0.75, r: 0.04 }); t.solid(0, 0, w / 2 + 0.15, d / 2 + 0.15, -1, h + 3);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(BEAM, x * w / 2, h / 2 + 0.2, z * d / 2, 0.24, h, 0.24, { r: 0.03 });
  for (const z of [-1, 1]) s.box(BEAM, 0, h * 0.98 + 0.12, z * d / 2, w + 0.2, 0.22, 0.24, { r: 0.03 }).box(BEAM, 0, h * 0.56 + 0.2, z * (d / 2 + 0.01), w, 0.14, 0.16, { r: 0.02 }).box(BEAM, 0, h + 0.9, z * (d / 2 + 0.02), 0.16, 1.9, 0.12, { r: 0.02 });
  roof(s, c, h + 0.2, w + 0.5, d, w * 0.5);
  s.box(WOOD, 0, 1.25, d / 2 + 0.04, 1.1, 2, 0.12).box(BEAM, 0, 2.32, d / 2 + 0.06, 1.4, 0.16, 0.18).ball(GOLD, 0.36, 1.2, d / 2 + 0.14, 0.05).box(STONE, 0, 0.12, d / 2 + 0.6, 1.5, 0.3, 0.8);
  t.solid(0, d / 2 + 0.6, 0.75, 0.4, -1, 0.27);
  const pane = (x: number, y: number, z: number, side: boolean) => { const a = side ? 0.1 : 0.72, b = side ? 0.72 : 0.1; s.box(BEAM, x, y, z, a + 0.16, 0.96, b + 0.16, { r: 0.02 }).box(WARM, x, y, z, a + 0.18, 0.74, b * (side ? 1 : 1.9), { glow: 0.9, r: 0.02 }).box(BEAM, x, y, z, a + (side ? 0.2 : -0.64), 0.76, b + (side ? -0.64 : 0.2), { r: 0.01 }); };
  for (const x of [-1, 1]) { pane(x * w * 0.32, 1.65, d / 2, false); pane(x * w / 2, 1.65, -d * 0.2, true); if (d > 7) pane(x * w / 2, 1.65, d * 0.24, true); }
  { const r = random(Math.round(w * 10 + d * 7)); for (const k of [-1, 1]) { t.bed(k * w * 0.32, d / 2 + 0.55, w * 0.3, r, 0.05); s.box(WOOD, k * w * 0.32, 1.1, d / 2 + 0.2, 0.95, 0.17, 0.24); t.bed(k * w * 0.32, d / 2 + 0.22, 0.75, r, 1.12); } const vx = -w / 2 + 0.25; for (let i = 0; i < 9; i++) { const vy = 0.4 + i * 0.36; t.g.crown(LEAF, vx + r() * 0.5 * (1 - i / 14), vy, d / 2 + 0.12, 0.24 + r() * 0.1, [vx, vy, d / 2 - 1], 1, 6, i % 3 ? 'leaf' : 'bloom', 0.75); } const [cx, cz] = t.world(w * 0.28, -d * 0.24); t.smoke.push([cx, t.level + h + w * 0.42 + 1.6, cz]); }
  s.box(STONE, w * 0.28, h + w * 0.42, -d * 0.24, 0.8, 2.6, 0.8).box(PALE, w * 0.28, h + w * 0.42 + 1.35, -d * 0.24, 0.98, 0.2, 0.98);
}

export function buildStructures(w: World): Structures {
  const out: Structures['meshes'] = [], leafy: THREE.BufferGeometry[] = [], boats: Structures['boats'] = [], smoke: Structures['smoke'] = [], done = (id: string, t: Site) => { out.push({ id, geometry: t.s.geometry() }); const g = t.g.geometry(); if (g.attributes.position.count) leafy.push(g); smoke.push(...t.smoke); };

  { // Hearthby: homes around a square with a well
    const p = place('village'), t = new Site(w), y = w.ground(p.x, p.z), r = random(5);
    const homes: [number, number, number, number, number][] = [[-22, -14, 7, 8, 3], [-27, 7, 6, 7, 2.8], [22, -17, 6.5, 9, 3.2], [28, 5, 6, 6.5, 2.8], [-8, -29, 9, 7, 3.6], [12, -31, 6, 7, 2.9], [22, 26, 6, 7, 2.8], [-20, 27, 6.5, 7, 3]];
    homes.forEach(([x, z, a, b, h], i) => { t.move(p.x + x, y, p.z + z, Math.atan2(-x, -z) + (r() - 0.5) * 0.25); house(t, a, b, h, i % 3 === 1 ? SLATE : ROOF); });
    t.move(p.x, y, p.z);
    t.s.lathe(STONE, 0, 0, 0, [[1.5, -0.4], [1.5, 0.85], [1.35, 0.95], [1.1, 0.95], [1.05, 0.1], [0, 0.1]], 18); t.post(0, 0, 1.5, -1, 1); { const r = random(6); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; t.move(p.x + Math.sin(a) * 2.05, y, p.z + Math.cos(a) * 2.05, a); if (i % 3) t.bed(0, 0, 1.1, r, 0); } t.move(p.x, y, p.z); } for (const x of [-1, 1]) t.s.box(WOOD, x * 1.2, 1.6, 0, 0.18, 2.4, 0.18);
    t.s.rod(WOOD, 0, 2.2, 0, 0.09, 0.09, 2.5, 8, { rz: Math.PI / 2 }).box(PLANK, 0, 1.75, 0, 0.3, 0.36, 0.3); roof(t.s, ROOF, 2.7, 2.6, 1.5, 0.8);
    const posts = [[-9, 9], [10, 8], [9, -11], [-10, -8]]; posts.forEach(([x, z]) => lantern(t, x, z));
    posts.forEach(([x, z], i) => { const [x2, z2] = posts[(i + 1) % 4], n = 17, ry = Math.atan2(x2 - x, z2 - z) + Math.PI / 2, y1 = t.ground(x, z) + 3.4, y2 = t.ground(x2, z2) + 3.4, P = (k: number): [number, number, number] => [x + (x2 - x) * k, y1 + (y2 - y1) * k - Math.sin(Math.PI * k) * 0.75, z + (z2 - z) * k]; t.s.rod(BEAM, x, y1 - 0.4, z, 0.04, 0.05, 0.9, 6).tube(BEAM, [P(0), P(0.25), P(0.5), P(0.75), P(1)], [0.012, 0.012], 5); for (let q = 1; q < n; q++) { const p = P(q / n), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.2, 0, 0, 0, -0.46, 0, 0.2, 0, 0, 0.2, 0, -0.004, 0, -0.46, -0.004, -0.2, 0, -0.004], 3)); g.computeVertexNormals(); t.s.add(g, q % 4 === 3 ? PALE_CLOTH : CLOTH[q % 4], p[0], p[1], p[2], { ry, sway: 1 }); } });
    [[-6, 14, 0.5], [7, 15, -0.4], [14, -3, -1.5]].forEach(([x, z, a], i) => {
      t.move(p.x + x, y, p.z + z, a + Math.PI); const s = t.s; s.box(PLANK, 0, 0.85, 0, 2.6, 0.12, 1.1).box(WOOD, 0, 0.45, 0.45, 2.4, 0.7, 0.1); t.solid(0, 0, 1.3, 0.55, 0, 0.95);
      for (const k of [-1, 1]) { s.rod(WOOD, k * 1.25, 1.25, 0.55, 0.05, 0.06, 2.5, 8).rod(WOOD, k * 1.25, 1.45, -0.5, 0.05, 0.06, 2.9, 8); } for (let q = 0; q < 6; q++) s.box(q % 2 ? PALE_CLOTH : CLOTH[i], -1.15 + q * 0.46, 2.72, 0.05, 0.46, 0.06, 1.7, { rx: 0.22, r: 0.02 }).box(q % 2 ? PALE_CLOTH : CLOTH[i], -1.15 + q * 0.46, 2.4, -0.8, 0.45, 0.3, 0.02, { r: 0.008, sway: 0.5 });
      const g = random(i + 3); for (let q = 0; q < 9; q++) s.ball(([[0.8, 0.12, 0.08], [0.85, 0.45, 0.08], [0.35, 0.5, 0.12]] as Rgb[])[q % 3], -1 + g() * 2, 1, -0.3 + g() * 0.6, 0.11);
    });
    t.move(p.x, y, p.z); for (let a = 0; a < 40; a++) { const k = a / 40 * Math.PI * 2, x = Math.sin(k) * 42, z = Math.cos(k) * 42, [wx, wz] = t.world(x, z); if (w.path[Math.round((wz + 960) / 3) * 641 + Math.round((wx + 960) / 3)] > 0.05 || Math.abs(Math.sin(k * 2.5)) < 0.3) continue; const g = t.ground(x, z); for (const q of [0.45, 0.85]) t.s.box(PLANK, x, g + q, z, 6.4, 0.13, 0.1, { ry: k }); t.s.box(WOOD, x, g + 0.5, z, 0.18, 1.3, 0.18, { ry: k }); t.solid(x, z, 3.2, 0.12, g - 1, g + 1.05, k); }
    done('village', t);
  }
  let sails: Structures['sails'];
  { // Miller's Rise
    const p = place('mill'), t = new Site(w).move(p.x, w.ground(p.x, p.z), p.z, 0.5);
    t.s.lathe(STONE, 0, 0, 0, [[3.7, -0.6], [3.6, 1.1], [3.35, 1.2]], 20).lathe(WALL, 0, 0, 0, [[3.3, 1.1], [2.9, 5], [2.35, 9.4]], 20, { low: 0.8 }).lathe(ROOF, 0, 0, 0, [[2.9, 9.2], [2.7, 9.5], [1.5, 11.4], [0, 12.4]], 20).box(WOOD, 0, 1.2, 3.35, 1.3, 2.4, 0.3).rod(BEAM, 0, 9.6, 2.6, 0.2, 0.2, 1.8, 10, { rx: Math.PI / 2 });
    for (const [a, y] of [[1.6, 4], [-1.6, 4], [0, 6.6], [3.1, 5]]) t.s.box(BEAM, Math.sin(a) * (3.3 - y * 0.1), y, Math.cos(a) * (3.3 - y * 0.1), 0.95, 1.15, 0.24, { ry: a }).box(WARM, Math.sin(a) * (3.36 - y * 0.1), y, Math.cos(a) * (3.36 - y * 0.1), 0.7, 0.9, 0.22, { ry: a, glow: 0.9 });
    t.post(0, 0, 3.6, -2, 12); lantern(t, 5, 6); for (let i = 0; i < 5; i++) t.s.ball([0.68, 0.5, 0.25], -5.5 + (i % 3) * 1.1, 0.45, 2 + Math.floor(i / 3), 0.55, 0.62, 0.45); t.solid(-4.4, 2.5, 1.7, 1, -1, 0.9);
    const v = new Shapes(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); v.box(WOOD, -s * 3.6, c * 3.6, 0, 0.18, 7.2, 0.14, { rz: a }); v.box([0.85, 0.78, 0.62], -s * 4.2 + c * 0.62, c * 4.2 + s * 0.62, 0.02, 1.15, 5.4, 0.05, { rz: a }); for (let q = 0; q < 6; q++) { const d = 1.7 + q; v.box(WOOD, -s * d + c * 0.55, c * d + s * 0.55, 0.05, 1.3, 0.08, 0.07, { rz: a }); } } v.ball(BEAM, 0, 0, 0.1, 0.36);
    const [sx, sz] = t.world(0, 3.6); sails = { geometry: v.geometry(), x: sx, y: w.ground(p.x, p.z) + 9.6, z: sz, turn: 0.5 }; done('mill', t);
  }
  { // Old Bridge
    const p = place('bridge'), t = new Site(w).move(p.x, 0, p.z), top = (i: number) => 2.7 + 2 * (1 - (i / 9) ** 2), slab = (i: number, y: number) => {
      const x = i * 2; if (Math.abs(i) > 9) t.s.box(STONE, x, y - 1.6, 0, 2, 2.4, 4.3); t.block(i % 2 ? STONE : PALE, x, y - 0.35, 0, 2.04, 0.7, 4.4, 0, 0.05); for (const k of [-1, 1]) t.block(STONE, x, y + 0.42, k * 2.2, 2.02, 0.9, 0.4, 0, 0.07); };
    for (let i = -9; i <= 9; i++) { slab(i, top(i)); const u = Math.abs(i * 2) < 7 ? i * 2 / 7 : (Math.abs(i * 2) - 13) / 7, deep = 0.25 + u * u * 2; t.s.box(STONE, i * 2, top(i) - 0.65 - deep / 2, 0, 2.02, deep, 4.2, { r: 0.04, low: 0.7 }); }
    for (const k of [-1, 1]) for (let i = 10, y = top(9); i < 24; i++) { y -= 0.42; slab(k * i, y); if (y < t.ground(k * i * 2, 0) + 0.25) break; }
    for (const x of [-7, 7]) { t.s.box(STONE, x, -1.2, 0, 2.6, 10.2, 4.8, { r: 0.2 }); t.solid(x, 0, 1.3, 2.5, -9, 2.4); }
    for (const x of [-13, 13]) for (const z of [-1, 1]) { const y = top(6.5) + 0.8; t.s.box(PALE, x, y, z * 2.2, 0.8, 1.3, 0.8).box(WARM, x, y + 0.95, z * 2.2, 0.3, 0.42, 0.3, { glow: 0.95 }).box(BEAM, x, y + 1.22, z * 2.2, 0.46, 0.1, 0.46); } done('bridge', t);
  }
  { // The Listening Stones
    const p = place('stones'), t = new Site(w).move(p.x, w.ground(p.x, p.z), p.z), r = random(12);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, x = Math.sin(a) * 13, z = Math.cos(a) * 13, h = 4.2 + r() * 2.2, g = t.ground(x, z), tilt = (r() - 0.5) * 0.16; t.s.box(MENHIR, x, g + h / 2 - 0.4, z, 1.9, h, 1, { ry: a, rz: tilt, r: 0.32, low: 0.62 }).box(MOSS, x, g + h - 0.42, z, 1.7, 0.2, 0.86, { ry: a, rz: tilt, r: 0.1 }).box(RUNE, x - Math.sin(a) * 0.5, g + h * 0.55, z - Math.cos(a) * 0.5, 0.16, 1.2, 0.06, { ry: a, rz: tilt, glow: 0.55 }).box(RUNE, x - Math.sin(a) * 0.5, g + h * 0.62, z - Math.cos(a) * 0.5, 0.62, 0.14, 0.06, { ry: a, rz: tilt + 0.5, glow: 0.55 }); t.solid(x, z, 0.95, 0.5, -1, h + g, a); }
    t.s.lathe(PALE, 0, 0, 0, [[3.2, -0.5], [3.2, 0.3], [2.9, 0.42], [0, 0.42]], 24).lathe(RUNE, 0, 0, 0, [[2.2, 0.43], [2.05, 0.45], [1.9, 0.43]], 32, { glow: 0.55 }); t.solid(0, 0, 2.3, 2.3, -1, 0.42); t.solid(0, 0, 2.3, 2.3, -1, 0.42, Math.PI / 4); done('stones', t);
  }
  { // Fallen Abbey
    const p = place('abbey'), t = new Site(w).move(p.x, w.ground(p.x, p.z), p.z, 0.35), r = random(31);
    for (let i = 0; i < 7; i++) for (const k of [-1, 1]) { const z = -18 + i * 6; if ((i + k) % 3 === 0) for (let q = 0; q < 8; q++) { const a = q * 1.9 + i; t.g.crown(LEAF, k * 5 + Math.sin(a) * 0.55, 0.3 + q * 0.42, z + Math.cos(a) * 0.55, 0.32 - q * 0.015, [k * 5, 0.3 + q * 0.42, z], 1, 6, 'leaf', 0.7); } const h = [9, 9, 6.5, 9, 3.2, 7, 2][(i * 2 + k + 7) % 7]; t.s.lathe(CUT, k * 5, 0, z, [[0.95, -0.4], [0.95, 0.4], [0.62, 0.6], [0.56, h - 0.4], [h > 8 ? 0.95 : 0.5, h], [0, h + 0.05]], 14, { low: 0.72 }); t.post(k * 5, z, 0.7, -1, h); }
    for (const z of [-18, -12, 0]) for (let q = 0; q <= 10; q++) { const a = q / 10 * Math.PI; if (z === 0 && q > 6) continue; t.s.box(CUT, Math.cos(a) * 5, 9 + Math.sin(a) * 4.4, z, 1.1, 1.75, 1, { rz: a, r: 0.08 }); }
    for (const k of [-1, 1]) for (let i = 0; i < 9; i++) { const h = 1 + Math.abs(Math.sin(i * 1.9 + k)) * 6; t.block(STONE, k * 10, h / 2 - 0.4, -20 + i * 4.4, 1.1, h, 4.42); if (h > 3.4) t.s.box(MOSS, k * 10, h - 0.38, -20 + i * 4.4, 1.0, 0.14, 4.2); }
    for (const x of [-7.7, 7.7]) t.block(STONE, x, 3.2, -22.6, 5.6, 7.4, 1.1); t.block(STONE, 0, 9.4, -22.6, 20.4, 5, 1.1); for (const x of [-7.4, 7.4]) t.s.box(CLOTH[1], x, 6, -21.95, 1.7, 5, 0.04, { sway: 0.9, r: 0.01 }).box(GOLD, x, 6.4, -21.92, 0.7, 0.7, 0.03, { rz: 0.785, r: 0.01, sway: 0.4 }); t.s.add(new THREE.RingGeometry(1.9, 2.5, 28), PALE, 0, 9.4, -22, {}); t.s.add(new THREE.CircleGeometry(1.9, 28), [0.2, 0.42, 0.75], 0, 9.4, -22.02, { glow: 0.7 }); for (let i = 0; i < 4; i++) t.s.box(PALE, 0, 9.4, -21.98, 0.13, 3.8, 0.1, { rz: i * Math.PI / 4 });
    t.block(PALE, 0, 0.1, -17, 7, 0.6, 5); t.block(PALE, 0, 0.6, -18, 3, 0.9, 1.3); for (let i = 0; i < 16; i++) { const x = (r() - 0.5) * 17, z = (r() - 0.3) * 32; if (Math.abs(x) < 2.4) continue; t.s.box(i % 3 ? PALE : STONE, x, 0.15, z, 0.7 + r(), 0.6 + r() * 0.5, 0.7 + r() * 0.7, { ry: r() * 3, rz: r() * 0.5, r: 0.12 }); t.post(x, z, 0.55, -1, 0.6); } done('abbey', t);
  }
  let lamp: Structures['lamp'];
  { // Gull Light
    const p = place('light'), y = w.ground(p.x, p.z), t = new Site(w).move(p.x, y, p.z, 1.2), white: Rgb = [0.86, 0.84, 0.8], red: Rgb = [0.6, 0.09, 0.07], rad = (h: number) => 3.6 - h * 0.075;
    t.s.lathe(STONE, 0, 0, 0, [[4.6, -0.8], [4.5, 0.6], [4.2, 0.75], [0, 0.75]], 24); for (let i = 0; i < 6; i++) t.s.lathe(i % 2 ? red : white, 0, 0, 0, [[rad(0.7 + i * 3.6), 0.7 + i * 3.6], [rad(4.3 + i * 3.6), 4.3 + i * 3.6]], 24);
    t.s.lathe(STONE, 0, 0, 0, [[2, 22.2], [2.9, 22.7], [2.9, 23], [0, 23]], 24).lathe(WARM, 0, 0, 0, [[1.3, 23], [1.3, 25.3]], 14, { glow: 2.4 }).lathe(red, 0, 0, 0, [[2, 25.2], [1.9, 25.5], [0.9, 26.7], [0, 27.2]], 20).ball(GOLD, 0, 27.4, 0, 0.24); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; t.s.rod(BEAM, Math.sin(a) * 2.7, 23.5, Math.cos(a) * 2.7, 0.04, 0.04, 1.1, 6); } t.s.add(new THREE.TorusGeometry(2.7, 0.05, 6, 28), BEAM, 0, 24, 0, { rx: Math.PI / 2 });
    t.s.box(WOOD, 0, 1.9, 3.5, 1.3, 2.4, 0.4); t.post(0, 0, 4.4, -3, 26); t.move(p.x + 11, w.ground(p.x + 11, p.z + 7), p.z + 7, -1.9); house(t, 6, 7, 2.8, SLATE); lamp = { x: p.x, y: y + 24.2, z: p.z }; done('light', t);
  }
  { // The Elder Tree
    const p = place('elder'), t = new Site(w).move(p.x, w.ground(p.x, p.z), p.z), bark = paint('bark', 0.34, 0.2, 0.125), r = random(8);
    t.s.lathe(bark, 0, 0, 0, [[5.4, -1], [4, 0.8], [3, 3.4], [2.5, 8], [2.4, 13], [3, 17], [1, 20]], 20, { low: 0.7 }); t.post(0, 0, 3.6, -2, 20);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + r() * 0.4; t.s.rod(bark, Math.sin(a) * 5, 0.25, Math.cos(a) * 5, 0.25, 1, 6.5, 9, { ry: a, rx: Math.PI / 2 - 0.16, low: 0.8 }); if (i % 2) { t.s.rod(bark, Math.sin(a) * 4.6, 16.2, Math.cos(a) * 4.6, 0.35, 0.95, 9, 9, { ry: a, rx: 0.95 }); } }
    const reds: Rgb[] = [[0.62, 0.13, 0.04], [0.74, 0.25, 0.045], [0.78, 0.38, 0.06]]; for (let i = 0; i < 20; i++) { const a = i * 2.4, d = i < 3 ? 2 : 6 + (i % 4) * 2.1; t.g.crown(reds[i % 3], Math.sin(a) * d, 21 + (i % 5) * 1.5 - d * 0.22, Math.cos(a) * d, 4.6 + r() * 1.7, [0, 18, 0], 4, 95, 'leaf', 0.55); }
    for (let i = 0; i < 12; i++) { const a = i * 2.4 + 0.7, d = 5.5 + (i % 3) * 2.4, y = 9 + (i % 4) * 1.5; t.s.rod(BEAM, Math.sin(a) * d, y + 3.4, Math.cos(a) * d, 0.02, 0.02, 6.4, 5, { sway: 0.8 }).ball(WARM, Math.sin(a) * d, y, Math.cos(a) * d, 0.3, 0.38, 0.3, 10, { glow: 1, swing: 0.8 }); }
    for (const a of [0.6, 2.7, 4.8]) t.block(PLANK, Math.sin(a) * 11, 0.35, Math.cos(a) * 11, 2.6, 0.24, 0.8, a); done('elder', t);
  }
  { // Bell Summit
    const p = place('summit'), t = new Site(w).move(p.x, w.ground(p.x, p.z), p.z), s = t.s; t.block(STONE, 0, 0, 0, 8.4, 0.7, 8.4); t.block(PALE, 0, 0.45, 0, 7, 0.5, 7);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { s.rod(LACQUER, x * 2.6, 2.7, z * 2.6, 0.24, 0.28, 4.2, 12); t.post(x * 2.6, z * 2.6, 0.3, 0, 5); }
    for (const k of [-1, 1]) s.box(LACQUER, 0, 4.7, k * 2.6, 6.2, 0.3, 0.3).box(LACQUER, k * 2.6, 4.7, 0, 0.3, 0.3, 6.2); const tier = (y: number, r: number, h: number) => s.lathe(SLATE, 0, 0, 0, [[r, y], [r * 0.98, y + 0.2], [r * 0.62, y + h * 0.42], [r * 0.24, y + h], [0, y + h + 0.1]], 4, { ry: Math.PI / 4 }); tier(4.8, 5.6, 2.4); tier(6.7, 3.2, 1.9); s.ball(GOLD, 0, 9, 0, 0.32).rod(GOLD, 0, 9.5, 0, 0.02, 0.1, 1, 8);
    s.lathe(GOLD, 0, 2.6, 0, [[0.95, 0], [0.9, 0.12], [0.68, 0.5], [0.58, 1.2], [0.3, 1.55], [0, 1.6]], 20).rod(BEAM, 0, 4.4, 0, 0.05, 0.05, 0.6, 6).ball(BEAM, 0, 2.55, 0, 0.16); t.post(0, 0, 0.8, 2, 5);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; for (let q = 0; q < 9; q++) { const d = 4 + q * 0.9; s.box(CLOTH[(q + i) % 3], Math.sin(a) * d, 4.5 - q * 0.36, Math.cos(a) * d, 0.42, 0.42, 0.03, { ry: a + Math.PI / 2, r: 0.01, sway: 0.9 }); } } done('summit', t);
  }
  { // Lantern Dock: built out from the shore toward the nearest deep water
    const p = place('dock'); let best = 1e9, turn = 0; for (let a = 0; a < 6.28; a += 0.1) for (let d = 4; d < 160; d += 2) if (w.ground(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d) < -1.6) { if (d < best) { best = d; turn = a; } break; }
    let from = best; while (from > 0 && w.ground(p.x + Math.sin(turn) * from, p.z + Math.cos(turn) * from) < 1.05) from -= 0.5; p.x += Math.sin(turn) * from; p.z += Math.cos(turn) * from;
    const t = new Site(w).move(p.x, 0, p.z, turn), y = 1.35; for (let i = 0; i < 34; i++) t.s.box(i % 3 ? PLANK : WOOD, 0, y - 0.08, i * 0.9, 3, 0.15, 0.84, { r: 0.03 }); t.solid(0, 14.9, 1.5, 15.4, y - 0.4, y); for (let i = 0; i < 12; i++) t.s.box(i % 3 ? PLANK : WOOD, -4.95 + i * 0.9, y - 0.08, 31.4, 0.84, 0.15, 4, { r: 0.03 }); t.solid(0, 31.4, 5.4, 2, y - 0.4, y);
    for (let i = 0; i < 6; i++) for (const k of [-1, 1]) { t.s.rod(BEAM, k * 1.5, -0.6, 2 + i * 5.4, 0.15, 0.17, 5, 9); t.post(k * 1.5, 2 + i * 5.4, 0.16, -4, 1.9); } for (const [x, z] of [[-1.4, 9], [1.4, 20], [-5, 33], [5, 33]]) lantern(t, x, z, y);
    for (const [x, z, a, c] of [[4.2, 14, 0.1, 0], [-4.4, 22, -0.15, 1]]) { const g = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.05, 0.95, 2.9), b = g.clone().scale(0.88, 0.8, 0.92); b.index!.array.reverse(); b.computeVertexNormals(); const hull = new Shapes().add(g, CLOTH[c], 0, 0.5, 0).add(b, PLANK, 0, 0.5, 0).box(WOOD, 0, 0.35, 0, 1.7, 0.09, 0.4).box(WOOD, 0, 0.35, 1.2, 1.5, 0.09, 0.4).rod(WOOD, 0, 1.5, -0.5, 0.035, 0.05, 2.6, 8).box(CLOTH[c], 0.28, 2.45, -0.5, 0.52, 0.34, 0.02, { sway: 0.5, r: 0.008 }).ball(WARM, 0, 2.9, -0.5, 0.1, 0.13, 0.1, 10, { glow: 1 }), [bx, bz] = t.world(x, z); boats.push({ geometry: hull.geometry(), x: bx, z: bz, turn: turn + a }); t.solid(x, z, 0.9, 2.4, -1, 0.5, a); } done('dock', t);
  }
  return { meshes: out, leafy, boats, smoke, sails, lamp };
}
