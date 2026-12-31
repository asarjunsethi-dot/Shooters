export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Share of the remaining distance to cover this frame, the same at any frame rate. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function random(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const P = new Uint8Array(512), G = new Float32Array(512);
{
  const r = random(20270), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { G[i * 2] = Math.cos(i * 2.399); G[i * 2 + 1] = Math.sin(i * 2.399); }
}
/** Smooth gradient noise, roughly -1 to 1. */
export function noise(x: number, y: number) {
  const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = X & 255, b = Y & 255;
  const g = (i: number, j: number, dx: number, dy: number) => { const h = P[P[a + i & 255] + (b + j & 255)] * 2; return G[h] * dx + G[h + 1] * dy; };
  const s = u * u * u * (u * (u * 6 - 15) + 10), t = v * v * v * (v * (v * 6 - 15) + 10);
  return lerp(lerp(g(0, 0, u, v), g(1, 0, u - 1, v), s), lerp(g(0, 1, u, v - 1), g(1, 1, u - 1, v - 1), s), t) * 1.5;
}
export function fbm(x: number, y: number, octaves: number) {
  let sum = 0, amp = 0.5;
  for (let i = 0; i < octaves; i++) { sum += noise(x, y) * amp; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; amp *= 0.5; }
  return sum;
}
