import test from 'node:test';
import assert from 'node:assert/strict';
import { World, PLACES, place, EDGE, HALF } from '../src/world';
import { newBody, step, STEEP, JUMP, GRAVITY, RADIUS } from '../src/player';
import { buildStructures } from '../src/structures';
import { random } from '../src/util';

const t0 = performance.now(), w = new World(); buildStructures(w); console.log('world ms', Math.round(performance.now() - t0), 'plants', w.plants.length);
const DT = 1 / 60, still = { x: 0, z: 0, jump: false, sprint: false };

test('every place is on dry land and named', () => { for (const p of PLACES) if (p.flat) assert.ok(w.ground(p.x, p.z) > 2, p.name); });
test('a jump rises about as high as the numbers say, then lands', () => {
  const b = newBody(place('village').x + 3, place('village').z + 14, 0, w), y = b.y; let top = 0;
  step(b, { ...still, jump: true }, w, DT); for (let i = 0; i < 90; i++) { step(b, still, w, DT); top = Math.max(top, b.y - y); }
  assert.ok(Math.abs(top - JUMP ** 2 / (2 * GRAVITY)) < 0.2, String(top)); assert.ok(b.grounded);
});
test('every place can be walked to from the start', () => {
  // Flood fill over ground a body can cross: not too steep, or water it can swim.
  const S = 4, M = Math.floor(2 * HALF / S), seen = new Uint8Array(M * M), id = (x: number, z: number) => Math.floor((z + HALF) / S) * M + Math.floor((x + HALF) / S);
  const s = place('village'), q = [id(s.x, s.z + 14)]; seen[q[0]] = 1;
  while (q.length) {
    const k = q.pop()!, x = (k % M) * S - HALF + S / 2, z = Math.floor(k / M) * S - HALF + S / 2;
    for (const [dx, dz] of [[S, 0], [-S, 0], [0, S], [0, -S]]) {
      const nx = x + dx, nz = z + dz; if (Math.hypot(nx, nz) > EDGE) continue; const n = id(nx, nz); if (seen[n]) continue;
      const rise = Math.max(w.ground(nx, nz), -1) - Math.max(w.ground(x, z), -1); if (rise / S > STEEP * 0.7) continue;
      seen[n] = 1; q.push(n);
    }
  }
  for (const p of PLACES) { let ok = false; for (let a = 0; a < 40; a++) if (seen[id(p.x + Math.cos(a) * p.r * 0.5, p.z + Math.sin(a) * p.r * 0.5)]) ok = true; assert.ok(ok, p.name); }
});
test('random wandering never sinks, sticks inside a wall, leaves the map or breaks', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const r = random(seed), p = PLACES[seed % PLACES.length], b = newBody(p.x + (r() - 0.5) * p.r, p.z + (r() - 0.5) * p.r, 0, w); let a = r() * 6.28;
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 50 === 0) a += (r() - 0.5) * 3;
      step(b, { x: Math.sin(a), z: Math.cos(a), jump: r() < 0.03, sprint: r() < 0.7 }, w, r() < 0.1 ? 0.05 : DT);
      assert.ok(Number.isFinite(b.x + b.y + b.z + b.yaw)); assert.ok(b.y > w.ground(b.x, b.z) - 0.02, `sank at ${b.x},${b.z}`); assert.ok(Math.hypot(b.x, b.z) <= EDGE + 0.01);
      for (const s of w.near(b.x, b.z)) if (s.kind === 'post' && b.y < s.y1 - 0.6 && b.y + 1.7 > s.y0) assert.ok(Math.hypot(b.x - s.x, b.z - s.z) > s.r + RADIUS - 0.35, `seed ${seed} step ${i} at ${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)} post ${JSON.stringify(s)}`);
    }
  }
});
test('the old bridge can be crossed on foot without touching the water', () => {
  const p = place('bridge'), b = newBody(p.x - 26, p.z, Math.PI / 2, w); let low = 99;
  for (let i = 0; i < 60 * 14 && b.x < p.x + 24; i++) { step(b, { x: 1, z: (p.z - b.z) * 0.2, jump: false, sprint: false }, w, DT); low = Math.min(low, b.y); }
  assert.ok(b.x >= p.x + 24, `stopped at ${b.x - p.x}, ${b.y}`); assert.ok(low > 0.3, `low ${low}`);
});
test('deep water is swum, not walked on', () => {
  const b = newBody(130, -90, 0, w); for (let i = 0; i < 200; i++) step(b, { x: 0, z: 1, jump: false, sprint: false }, w, DT);
  assert.ok(b.swimming); assert.ok(b.y < -1 && b.y > -1.6, String(b.y));
});
