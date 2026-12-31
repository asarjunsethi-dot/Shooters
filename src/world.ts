/** The land itself: heights, biomes, places, plants and everything solid. Draws nothing. */
import { clamp, fbm, lerp, noise, random, smooth } from './util';

export const SIZE = 1920, HALF = SIZE / 2, CELL = 3, N = SIZE / CELL + 1;
export const SEA = 0;
/** Nobody can swim further out than this. */
export const EDGE = 930;

export interface Place { id: string; name: string; x: number; z: number; r: number; flat: number; min: number }
export const PLACES: Place[] = [
  { id: 'village', name: 'Hearthby', x: 40, z: 330, r: 62, flat: 46, min: 7 },
  { id: 'mill', name: 'Miller’s Rise', x: -130, z: 420, r: 34, flat: 14, min: 16 },
  { id: 'bridge', name: 'Old Bridge', x: 254, z: 160, r: 34, flat: 0, min: 0 },
  { id: 'stones', name: 'The Listening Stones', x: -470, z: 60, r: 38, flat: 22, min: 9 },
  { id: 'abbey', name: 'Fallen Abbey', x: -205, z: -115, r: 44, flat: 30, min: 14 },
  { id: 'light', name: 'Gull Light', x: -700, z: 330, r: 46, flat: 24, min: 13 },
  { id: 'elder', name: 'The Elder Tree', x: 520, z: -160, r: 50, flat: 26, min: 24 },
  { id: 'summit', name: 'Bell Summit', x: -120, z: -500, r: 26, flat: 13, min: 150 },
  { id: 'dock', name: 'Lantern Dock', x: 452, z: 560, r: 44, flat: 0, min: 0 },
];
export const place = (id: string) => PLACES.find(p => p.id === id)!;

type Line = [number, number][];
const RIVER: Line = [[150, -70], [205, 30], [250, 110], [258, 210], [330, 330], [440, 430], [560, 640], [640, 960]];
const LAKE = { x: 130, z: -90, r: 105 };
const ROADS: Line[] = [
  [[40, 330], [110, 270], [190, 190], [238, 160], [272, 160], [340, 90], [430, -20], [495, -120], [520, -160]],
  [[40, 330], [-40, 380], [-95, 425], [-130, 420]],
  [[40, 330], [-40, 240], [-130, 90], [-175, -40], [-205, -115]],
  [[-130, 90], [-260, 110], [-370, 60], [-470, 60]],
  [[-470, 60], [-560, 190], [-630, 290], [-700, 330]],
  [[40, 330], [120, 420], [270, 480], [380, 540], [452, 560]],
];
/** The climb to the summit. Each point carries its own height, so the way up is always walkable. */
const TRAIL: [number, number, number][] = [
  [-205, -115, 16], [-235, -190, 28], [-190, -250, 42], [-60, -285, 60], [30, -340, 80], [20, -400, 95], [-90, -400, 113],
  [-205, -415, 131], [-225, -480, 146], [-185, -545, 160], [-110, -555, 172], [-80, -520, 179], [-112, -503, 183],
];

function nearLine(line: readonly (readonly number[])[], x: number, z: number): [number, number] {
  let best = 1e9, at = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; at = i + t; }
  }
  return [best, at];
}
const box = (line: readonly (readonly number[])[], pad: number) => {
  const xs = line.map(p => p[0]), zs = line.map(p => p[1]);
  return [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...zs) - pad, Math.max(...zs) + pad];
};
const inside = (b: number[], x: number, z: number) => x > b[0] && x < b[1] && z > b[2] && z < b[3];
const RIVER_BOX = box(RIVER, 60), TRAIL_BOX = box(TRAIL, 30), ROAD_BOX = ROADS.map(r => box(r, 12));

const FOREST = { x: -470, z: 80 }, AUTUMN = { x: 500, z: -150 };
/** How strongly each biome is felt at a point, 0 to 1. */
export function biome(x: number, z: number) {
  const w = fbm(x / 150 + 40, z / 150, 2) * 110;
  return {
    forest: smooth(330, 170, Math.hypot(x - FOREST.x, (z - FOREST.z) * 0.85) + w),
    autumn: smooth(330, 190, Math.hypot(x - AUTUMN.x, (z - AUTUMN.z) * 0.9) + w),
    south: smooth(360, 560, z * 0.8 + x * 0.55 + w * 0.6),
  };
}

function rawHeight(x: number, z: number) {
  const far = Math.hypot(x, z) / 830 + fbm(x / 260, z / 260, 3) * 0.3;
  const land = smooth(1.04, 0.76, far);
  let h = 8 + fbm(x / 230 + 5, z / 230, 3) * 22 + fbm(x / 62, z / 62, 2) * 4;
  const md = Math.hypot((x + 120) * 0.72, z + 480) + noise(x / 120, z / 120) * 50, m = smooth(400, 20, md);
  if (m > 0) {
    let ridge = 0, amp = 0.55, fx = x / 210, fz = z / 210;
    for (let i = 0; i < 4; i++) { const r = 1 - Math.abs(noise(fx, fz)); ridge += r * r * amp; fx = fx * 2.1 + 7; fz = fz * 2.1 + 3; amp *= 0.48; }
    h += Math.pow(m, 1.35) * (85 + ridge * 118);
  }
  h += smooth(300, 60, Math.hypot(x - AUTUMN.x, z - AUTUMN.z)) * 20;
  h = lerp(h, -7, smooth(LAKE.r + 24, LAKE.r - 42, Math.hypot(x - LAKE.x, z - LAKE.z) + noise(x / 40, z / 40) * 16));
  return lerp(-16, Math.max(h, 1.6 + (h - 1.6) * (h < 1.6 && far < 0.8 && Math.hypot(x - LAKE.x, z - LAKE.z) > 160 ? 0.15 : 1)), land);
}
for (const p of PLACES) if (p.flat) p.min = Math.max(p.min, Math.min(rawHeight(p.x, p.z), p.min * 1.6));
place('summit').min = 183;

function shapeHeight(x: number, z: number) {
  let h = rawHeight(x, z);
  if (inside(TRAIL_BOX, x, z)) {
    const [d, at] = nearLine(TRAIL, x, z), i = Math.min(TRAIL.length - 2, Math.floor(at));
    h = lerp(h, lerp(TRAIL[i][2], TRAIL[i + 1][2], at - i), smooth(24, 4.5, d));
  }
  if (inside(RIVER_BOX, x, z)) {
    const d = nearLine(RIVER, x, z)[0] + noise(x / 18, z / 18) * 2.5;
    h = lerp(h, Math.min(h, 3), smooth(58, 26, d)); h = lerp(h, Math.min(h, -3.2), smooth(17, 6, d));
  }
  for (const p of PLACES) if (p.flat) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.flat * 2.4) h = lerp(h, p.min, smooth(p.flat * 2.3, p.flat, d)); }
  return h;
}

/** Something solid. Boxes can be stood on, posts cannot. */
export type Solid =
  | { kind: 'post'; x: number; z: number; r: number; y0: number; y1: number }
  | { kind: 'box'; x: number; z: number; hx: number; hz: number; cos: number; sin: number; y0: number; y1: number; r: number };

export type PlantKind = 'oak' | 'pine' | 'palm' | 'rock' | 'bush';
export interface Plant { kind: PlantKind; x: number; y: number; z: number; size: number; turn: number; tint: [number, number, number] }
export type Rgb = [number, number, number];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const GRID = 12;
export class World {
  readonly height = new Float32Array(N * N);
  readonly path = new Float32Array(N * N);
  readonly grass = new Float32Array(N * N);
  readonly shade = new Float32Array(N * N).fill(1);
  /** Linear light colours, three per grid point. */
  readonly color = new Float32Array(N * N * 3);
  readonly plants: Plant[] = [];
  private readonly cells = new Map<number, Solid[]>();

  constructor() {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.height[j * N + i] = shapeHeight(i * CELL - HALF, j * CELL - HALF);
    this.paint(); this.scatter();
  }

  private at(i: number, j: number) { return this.height[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)]; }
  /** Exact height of the drawn ground, triangle by triangle, so feet never float or sink. */
  ground(x: number, z: number) {
    const u = clamp((x + HALF) / CELL, 0, N - 1.001), v = clamp((z + HALF) / CELL, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const h10 = this.at(i + 1, j), h01 = this.at(i, j + 1);
    return a + b < 1 ? this.at(i, j) * (1 - a - b) + h10 * a + h01 * b : this.at(i + 1, j + 1) * (a + b - 1) + h01 * (1 - a) + h10 * (1 - b);
  }
  slope(x: number, z: number): [number, number] {
    const e = 1.6; return [(this.ground(x + e, z) - this.ground(x - e, z)) / (2 * e), (this.ground(x, z + e) - this.ground(x, z - e)) / (2 * e)];
  }

  add(s: Solid) {
    const r = s.r;
    for (let i = Math.floor((s.x - r) / GRID); i <= Math.floor((s.x + r) / GRID); i++) for (let j = Math.floor((s.z - r) / GRID); j <= Math.floor((s.z + r) / GRID); j++) {
      const k = (i + 512) * 1024 + j + 512, c = this.cells.get(k); if (c) c.push(s); else this.cells.set(k, [s]);
    }
  }
  post(x: number, z: number, r: number, y0: number, y1: number) { this.add({ kind: 'post', x, z, r, y0, y1 }); }
  box(x: number, z: number, hx: number, hz: number, turn: number, y0: number, y1: number) {
    this.add({ kind: 'box', x, z, hx, hz, cos: Math.cos(turn), sin: Math.sin(turn), y0, y1, r: Math.hypot(hx, hz) + 1 });
  }
  near(x: number, z: number): readonly Solid[] { return this.cells.get((Math.floor(x / GRID) + 512) * 1024 + Math.floor(z / GRID) + 512) ?? []; }

  /** What someone whose feet are at height `y` would stand on here. */
  floor(x: number, z: number, y: number, step = 0.55, r = 0.2) {
    let best = this.ground(x, z);
    for (const s of this.near(x, z)) if (s.kind === 'box' && s.y1 <= y + step && s.y1 > best) {
      const dx = x - s.x, dz = z - s.z; if (Math.abs(dx * s.cos - dz * s.sin) < s.hx + r && Math.abs(dx * s.sin + dz * s.cos) < s.hz + r) best = s.y1;
    }
    return best;
  }
  /** Moves a standing body out of everything solid around it. */
  push(x: number, z: number, y: number, r: number): [number, number] {
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const s of this.near(x, z)) {
        if (y + 1.7 < s.y0 || y > s.y1 - (s.kind === 'box' ? 0.55 : 0)) continue;
        const dx = x - s.x, dz = z - s.z;
        if (s.kind === 'post') {
          const d = Math.hypot(dx, dz), m = s.r + r; if (d >= m) continue;
          // Landing on top of a post slides you off it rather than snapping you clear.
          const go = y > s.y1 - 0.5 ? Math.min(m, d + 0.05) : m;
          if (d < 1e-4) x += go; else { x = s.x + dx / d * go; z = s.z + dz / d * go; } moved = true; continue;
        }
        let u = dx * s.cos - dz * s.sin, v = dx * s.sin + dz * s.cos;
        const cu = clamp(u, -s.hx, s.hx), cv = clamp(v, -s.hz, s.hz), eu = u - cu, ev = v - cv, d = Math.hypot(eu, ev);
        if (d >= r) continue;
        if (d > 1e-5) { u = cu + eu / d * r; v = cv + ev / d * r; }
        else if (s.hx - Math.abs(u) < s.hz - Math.abs(v)) u = (u < 0 ? -1 : 1) * (s.hx + r); else v = (v < 0 ? -1 : 1) * (s.hz + r);
        x = s.x + u * s.cos + v * s.sin; z = s.z - u * s.sin + v * s.cos; moved = true;
      }
      if (!moved) break;
    }
    return [x, z];
  }

  private paint() {
    const meadow: Rgb = [0.21, 0.4, 0.075], lush: Rgb = [0.1, 0.27, 0.06], gold: Rgb = [0.46, 0.33, 0.07], dry: Rgb = [0.4, 0.4, 0.12];
    const sand: Rgb = [0.78, 0.62, 0.38], rock: Rgb = [0.34, 0.32, 0.32], snow: Rgb = [0.86, 0.9, 0.97], high: Rgb = [0.26, 0.33, 0.14], bed: Rgb = [0.3, 0.33, 0.22];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = i * CELL - HALF, z = j * CELL - HALF, h = this.height[k], b = biome(x, z), n = noise(x / 34, z / 34), n2 = noise(x / 9, z / 9);
      const steep = Math.hypot(this.at(i + 1, j) - this.at(i - 1, j), this.at(i, j + 1) - this.at(i, j - 1)) / (2 * CELL);
      let c = mix(meadow, lush, clamp(b.forest * 0.9 + n * 0.25)); c = mix(c, gold, b.autumn * 0.8 * clamp(0.75 + n * 0.6)); c = mix(c, dry, b.south * 0.8);
      c = mix(c, high, smooth(38, 85, h + n * 14));
      const beach = smooth(3.4, 1.5, h + n2 * 0.8 - b.south * 2.2), rocky = Math.max(smooth(0.62, 0.95, steep + n2 * 0.12), smooth(92, 124, h + n * 18) * 0.75), cold = smooth(118, 142, h + n * 12) * smooth(1.15, 0.75, steep);
      c = mix(c, sand, beach); c = mix(c, bed, smooth(-0.6, -4, h)); c = mix(c, rock, rocky); c = mix(c, snow, cold);
      let road = 1e9;
      for (let r = 0; r < ROADS.length; r++) if (inside(ROAD_BOX[r], x, z)) road = Math.min(road, nearLine(ROADS[r], x, z)[0]);
      if (inside(TRAIL_BOX, x, z)) road = Math.min(road, nearLine(TRAIL, x, z)[0] + 0.6);
      let p = smooth(5.6, 1.2, road + n2 * 0.9);
      const v = PLACES[0]; p = Math.max(p, smooth(21, 13, Math.hypot(x - v.x, z - v.z) + n2 * 3));
      this.path[k] = p * smooth(0.2, 1, h);
      this.grass[k] = clamp((1 - beach * 1.3) * (1 - rocky * 1.4) * (1 - cold) * (1 - p * 1.6) * smooth(1, 2.6, h) * (0.72 + n * 0.5));
      const tone = 1 + n2 * 0.1; for (let q = 0; q < 3; q++) this.color[k * 3 + q] = c[q] * tone;
    }
  }

  private scatter() {
    const r = random(77), step = 8;
    for (let gz = -HALF + 20; gz < HALF - 20; gz += step) for (let gx = -HALF + 20; gx < HALF - 20; gx += step) {
      const x = gx + r() * step, z = gz + r() * step, roll = r(), s = r(), t = r(), h = this.ground(x, z);
      if (h < 1.3 || h > 172) continue;
      const k = Math.round((z + HALF) / CELL) * N + Math.round((x + HALF) / CELL); if (this.path[k] > 0.04) continue;
      if (PLACES.some(p => Math.hypot(x - p.x, z - p.z) < (p.flat ? p.flat * 1.12 : 20))) continue;
      const [sx, sz] = this.slope(x, z), steep = Math.hypot(sx, sz), b = biome(x, z), clump = noise(x / 70 + 9, z / 70), turn = t * 6.283;
      const put = (kind: PlantKind, size: number, tint: Rgb, solid = 0) => {
        this.plants.push({ kind, x, y: h, z, size, turn, tint });
        if (solid) this.post(x, z, solid, h - 1, h + (kind === 'rock' ? size * 0.8 : 6));
        if (kind === 'rock' || kind === 'bush') return;
        const reach = Math.ceil(size * 3.4 / CELL), ci = Math.round((x + HALF) / CELL), cj = Math.round((z + HALF) / CELL);
        for (let dj = -reach; dj <= reach; dj++) for (let di = -reach; di <= reach; di++) {
          const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= N || j >= N) continue;
          const d = Math.hypot(i * CELL - HALF - x, j * CELL - HALF - z) / (size * 3.8); if (d < 1) this.shade[j * N + i] = Math.min(this.shade[j * N + i], 0.56 + 0.44 * d * d);
        }
      };
      const v = 0.85 + s * 0.3, coast = h < 5.5 && b.south > 0.35;
      if (steep > 0.75) { if (roll < 0.05) put('rock', 1 + s * 2.4, [v, v, v], 0.8 + s * 1.7); continue; }
      if (coast) { if (roll < 0.09) put('palm', 0.85 + s * 0.45, [v, v, v * 0.8], 0.3); else if (roll < 0.11) put('rock', 0.5 + s * 0.8, [1.3, 1.15, 0.9], 0.4 + s * 0.6); continue; }
      const pine = smooth(26, 62, h + clump * 16), woods = clamp(b.forest * 0.78 + b.autumn * 0.42 + pine * 0.4 * smooth(150, 118, h) + smooth(0.2, 0.55, clump) * 0.4 * (1 - b.south));
      if (roll < woods * 0.62 + 0.012) {
        if (t < pine * 0.95 || (b.forest > 0.4 && t < 0.34)) put('pine', 0.8 + s * 0.75, [v * 0.8, v, v * 0.88], 0.4);
        else if (b.autumn > 0.3 && t > 0.08) put('oak', 0.8 + s * 0.6, t > 0.7 ? [3.4, 0.95, 0.35] : t > 0.36 ? [3.7, 1.55, 0.3] : [3.4, 2.2, 0.4], 0.45);
        else put('oak', 0.75 + s * 0.6, [v * (0.85 + t * 0.6), v, v * 0.8], 0.45);
      } else if (roll > 0.985) put('rock', 0.5 + s * 1.3, [v, v, v], 0.4 + s);
      else if (roll > 0.94 && h < 90) put('bush', 0.6 + s * 0.6, b.autumn > 0.4 ? [2.8, 1.3, 0.4] : [v, v, v]);
    }
  }
}
