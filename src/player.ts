/** How a body moves. No drawing and no input devices, so a server could run exactly the same rules. */
import { clamp, ease, wrap } from './util';
import { EDGE, SEA, type World } from './world';

export const WALK = 2.3, RUN = 6, SPRINT = 10, SWIM = 3.8, JUMP = 7.4, GRAVITY = 19, RADIUS = 0.34;
/** Ground steeper than this (rise over run) cannot be stood on. */
export const STEEP = 1.15;
/** Feet sit this far under the surface while swimming. */
export const FLOAT = 1.28;

export interface Move { /** World direction, length 0 to 1. */ x: number; z: number; jump: boolean; sprint: boolean }
export interface Body {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number;
  grounded: boolean; swimming: boolean; late: number; wish: number; /** Speed of the last landing, for the pose and sound. */ landed: number;
}
export const newBody = (x: number, z: number, yaw: number, w: World): Body =>
  ({ x, y: Math.max(w.floor(x, z, 999), SEA - FLOAT), z, vx: 0, vy: 0, vz: 0, yaw, grounded: true, swimming: false, late: 0, wish: 0, landed: 0 });

export function step(b: Body, m: Move, w: World, dt: number) {
  b.landed = 0;
  const push = Math.min(1, Math.hypot(m.x, m.z)), going = push > 0.05;
  const bed = w.floor(b.x, b.z, b.y);
  b.swimming = bed < SEA - FLOAT && b.y < SEA - FLOAT + 0.25;
  const pace = b.swimming ? SWIM * (m.sprint ? 1.35 : 1) : m.sprint && push > 0.5 ? SPRINT : push < 0.6 ? WALK * push / 0.6 : WALK + (RUN - WALK) * (push - 0.6) / 0.4;
  const tx = going ? m.x / push * pace : 0, tz = going ? m.z / push * pace : 0, grip = ease(b.swimming ? 4 : b.grounded ? 11 : 2.6, dt);
  b.vx += (tx - b.vx) * grip; b.vz += (tz - b.vz) * grip;
  if (going) b.yaw = wrap(b.yaw + wrap(Math.atan2(m.x, m.z) - b.yaw) * ease(b.swimming ? 5 : 11, dt));

  // Too steep to stand: slide down the hill instead of climbing it.
  let sliding = false;
  if (b.grounded && Math.abs(w.ground(b.x, b.z) - b.y) < 0.12) {
    const [sx, sz] = w.slope(b.x, b.z), g = Math.hypot(sx, sz);
    if (g > STEEP) { sliding = true; const f = 26 * dt / g; b.vx -= sx * f; b.vz -= sz * f; const up = (b.vx * sx + b.vz * sz) / g; if (up > 0) { b.vx -= sx / g * up; b.vz -= sz / g * up; } }
  }

  b.late = b.grounded && !sliding ? 0.1 : b.late - dt; b.wish = m.jump ? 0.13 : b.wish - dt;
  if (b.wish > 0 && b.late > 0 && !b.swimming) { b.vy = JUMP; b.grounded = false; b.late = b.wish = 0; }

  const ox = b.x, oz = b.z;
  let [x, z] = w.push(b.x + b.vx * dt, b.z + b.vz * dt, b.y, RADIUS);
  const out = Math.hypot(x, z); if (out > EDGE) { x *= EDGE / out; z *= EDGE / out; }
  b.x = x; b.z = z;
  // Running into something solid costs the speed that went into it.
  if (dt > 0 && going) { const k = clamp(Math.hypot(x - ox, z - oz) / (Math.hypot(b.vx, b.vz) * dt + 1e-6)); if (k < 0.7) { b.vx *= 0.6 + k * 0.4; b.vz *= 0.6 + k * 0.4; } }

  if (b.swimming) {
    b.vy += ((SEA - FLOAT - b.y) * 14 - b.vy * 5) * dt; b.y += b.vy * dt; b.grounded = false;
    const f = w.floor(b.x, b.z, b.y); if (b.y < f) { b.y = f; b.vy = 0; b.grounded = true; }
    return;
  }
  b.vy -= GRAVITY * dt;
  const f = w.floor(b.x, b.z, b.y), next = b.y + b.vy * dt;
  // Stay glued to the ground when running downhill.
  if (next <= f || (b.grounded && b.vy <= 0 && b.y - f < 0.45)) {
    if (!b.grounded) b.landed = -b.vy;
    b.y = f; b.vy = 0; b.grounded = true;
  } else { b.y = next; b.grounded = false; }
}
