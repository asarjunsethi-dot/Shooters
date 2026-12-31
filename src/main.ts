/** Ties it together: camera, map, saved progress and the frame loop. */
import { Input } from './input';
import { newBody, step } from './player';
import { Scene } from './scene';
import { Sound } from './sound';
import { clamp, ease, lerp, wrap } from './util';
import { HALF, N, PLACES, SEA, SIZE, World, place } from './world';

const $ = (id: string) => document.getElementById(id)!;
interface Save { x?: number; z?: number; yaw?: number; day?: number; found: string[]; sound: boolean }
const KEY = 'wildmere', load = (): Save => { try { return { found: [], sound: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { found: [], sound: true }; } };

function start() {
  const cv = $('c') as HTMLCanvasElement, save = load(), phone = matchMedia('(pointer:coarse)').matches, world = new World(), view = new Scene(cv, world, phone), sound = new Sound(), input = new Input(cv); sound.on = save.sound;
  const home = place('village'), fresh = save.x === undefined, body = newBody(save.x ?? home.x + 4, save.z ?? home.z + 33, save.yaw ?? Math.PI, world); if (save.day !== undefined) view.day = save.day;
  let yaw = fresh ? Math.PI + 0.1 : body.yaw, pitch = 0.16, want = 5, dist = 5, intro = fresh ? 1 : 0, eyeY = body.y, scale = 1, hintGone = !fresh, paused = false, time = 0, prev = 0, sum = 0, frames = 0, stored = 0, here = '', wet = false;

  // ----- map -----
  const chart = document.createElement('canvas'), S = 640; chart.width = chart.height = S; { const g = chart.getContext('2d')!, im = g.createImageData(S, S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * N + i, h = world.height[k], q = (j * S + i) * 4; let r: number, gg: number, b: number; if (h < SEA) { const d = clamp(-h / 9); r = lerp(150, 62, d); gg = lerp(196, 118, d); b = lerp(190, 138, d); } else { const l = clamp(1 + (world.height[k] - world.height[Math.min(N * N - 1, k + N + 1)]) * -0.16, 0.6, 1.35), p = world.path[k]; const c = [0, 1, 2].map(z => Math.sqrt(world.color[k * 3 + z]) * 255 * world.shade[k] ** 0.7); r = lerp(lerp(c[0], 226, 0.24) * l, 236, p * 0.8); gg = lerp(lerp(c[1], 212, 0.24) * l, 214, p * 0.8); b = lerp(lerp(c[2], 170, 0.24) * l, 160, p * 0.8); } if (h > -0.5 && h < 0.5) { r *= 0.6; gg *= 0.6; b *= 0.6; } im.data.set([r, gg, b, 255], q); } g.putImageData(im, 0, 0); }
  const arrow = (g: CanvasRenderingContext2D, x: number, y: number, a: number, s: number) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.8); g.lineTo(0, s * 0.42); g.lineTo(-s * 0.72, s * 0.8); g.closePath(); g.fillStyle = '#fffaf0'; g.strokeStyle = '#7c1d12'; g.lineWidth = s * 0.3; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); };
  const pin = (g: CanvasRenderingContext2D, x: number, y: number, on: boolean, s: number) => { g.beginPath(); g.arc(x, y, s, 0, 7); g.fillStyle = on ? '#b3261a' : '#2b3a3fb0'; g.strokeStyle = '#fff6e2'; g.lineWidth = s * 0.4; g.stroke(); g.fill(); };
  const mini = $('mini') as HTMLCanvasElement, big = $('big') as HTMLCanvasElement, heading = () => Math.PI - body.yaw;
  const drawMini = () => { const g = mini.getContext('2d')!, W = mini.width, span = 330, k = W / span; g.save(); g.clearRect(0, 0, W, W); g.beginPath(); g.arc(W / 2, W / 2, W / 2, 0, 7); g.clip(); g.fillStyle = '#3e768a'; g.fillRect(0, 0, W, W); g.translate(W / 2, W / 2); g.scale(k, k); g.drawImage(chart, -HALF - body.x, -HALF - body.z, SIZE, SIZE); for (const p of PLACES) { const dx = p.x - body.x, dz = p.z - body.z, d = Math.hypot(dx, dz), m = Math.min(1, span * 0.44 / d); if (d < span || save.found.includes(p.id)) { if (m < 1 && d > span) continue; pin(g, dx * m, dz * m, save.found.includes(p.id), 9); } } arrow(g, 0, 0, heading(), 17); g.restore(); };
  const drawBig = () => { const css = big.clientWidth, W = big.width = big.height = Math.round(css * Math.min(devicePixelRatio, 2)), g = big.getContext('2d')!, k = W / SIZE, u = W / css; g.drawImage(chart, 0, 0, W, W); g.textAlign = 'center'; g.font = `700 ${15 * u}px "Alegreya Sans", sans-serif`; for (const p of PLACES) { const x = (p.x + HALF) * k, y = (p.z + HALF) * k, on = save.found.includes(p.id); pin(g, x, y, on, 5.5 * u); const t = on ? p.name : '?', half = g.measureText(t).width / 2, tx = clamp(x, half + 6 * u, W - half - 6 * u); g.lineWidth = 4 * u; g.strokeStyle = '#fff6e2e8'; g.lineJoin = 'round'; g.strokeText(t, tx, y - 11 * u); g.fillStyle = '#2a211a'; g.fillText(t, tx, y - 11 * u); } arrow(g, (body.x + HALF) * k, (body.z + HALF) * k, heading(), 10 * u); $('count').textContent = `${save.found.length} of ${PLACES.length} places found`; };
  const open = (on: boolean) => { paused = on; input.active = !on; input.clear(); $('map').hidden = !on; $('hud').hidden = on; if (on) { document.exitPointerLock?.(); drawBig(); $('close').focus({ preventScroll: true }); } else (document.activeElement as HTMLElement | null)?.blur?.(); };
  $('mapbtn').addEventListener('click', () => { sound.start(); open(true); }); $('close').addEventListener('click', () => open(false)); const snd = $('sound') as HTMLInputElement; snd.checked = save.sound; snd.addEventListener('change', () => { save.sound = snd.checked; sound.start(); sound.set(snd.checked); store(); }); $('home').addEventListener('click', () => { Object.assign(body, newBody(home.x + 4, home.z + 33, Math.PI, world)); yaw = Math.PI; view.refresh(); eyeY = body.y; open(false); });
  input.onKey = c => { if (c === 'KeyM' || (c === 'Escape' && paused)) open(!paused); }; input.onTouch = () => sound.start(); addEventListener('keydown', () => sound.start(), { once: true });
  const store = () => { Object.assign(save, { x: body.x, z: body.z, yaw: body.yaw, day: view.day }); try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private window: play on without saving */ } };

  const resize = () => view.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, phone ? 1.75 : 2) * scale); addEventListener('resize', () => { resize(); if (paused) drawBig(); }); resize(); addEventListener('pagehide', store); document.addEventListener('visibilitychange', () => { if (document.hidden) { store(); input.clear(); } sound.hush(document.hidden); prev = 0; });
  let bannerT = 0; const banner = (name: string, sub: string) => { $('bname').textContent = name; $('bsub').textContent = sub; $('banner').classList.add('on'); bannerT = 4.5; };

  const follow = (dt: number, snap = false) => {
    want = clamp(want + input.zoom, 1.7, 11); input.zoom = 0; yaw = wrap(yaw + input.turn); pitch = clamp(pitch + input.tilt, -0.55, 1.25); input.turn = input.tilt = 0; eyeY += (body.y - eyeY) * (snap ? 1 : ease(body.grounded ? 13 : 20, dt)); const wide = innerWidth > innerHeight ? 0.42 : 0.12, seen = yaw + intro * intro * (3 - 2 * intro) * 2.7, fx = Math.sin(seen), fz = Math.cos(seen), cp = Math.cos(pitch), sp = Math.sin(pitch), hx = body.x - fz * wide, hy = Math.max(eyeY, -1.25) + (body.swimming ? 1.75 : 1.5), hz = body.z + fx * wide;
    // Pull in when land, a wall or the sea comes between the camera and the hero.
    let free = want; const reach = want * (1 - intro * 0.42); free = reach; for (let d = 0.4; d <= reach; d += 0.3) { const x = hx - fx * cp * d, y = hy + sp * d, z = hz - fz * cp * d; if (y < Math.max(world.ground(x, z), SEA) + 0.28 || (d > 0.8 && world.near(x, z).some(s => { if (y > s.y1 + 0.15 || y < s.y0) return false; const dx = x - s.x, dz = z - s.z; return s.kind === 'post' ? s.r > 0.9 && Math.hypot(dx, dz) < s.r + 0.2 : Math.abs(dx * s.cos - dz * s.sin) < s.hx + 0.2 && Math.abs(dx * s.sin + dz * s.cos) < s.hz + 0.2; }))) { free = Math.max(0.9, d - 0.35); break; } }
    dist += (free - dist) * (snap || free < dist ? ease(snap ? 1e3 : 26, dt) : ease(3.5, dt)); const c = view.camera; c.position.set(hx - fx * cp * dist, hy + sp * dist, hz - fz * cp * dist); c.lookAt(hx + fx * cp * 6, hy - sp * 6, hz + fz * cp * 6); view.hero.root.visible = dist > 1;
  };
  const tickOnce = (dt: number) => {
    const [r, f, fast] = input.walk(), s = Math.sin(yaw), c = Math.cos(yaw), vy = body.vy; step(body, { x: s * f - c * r, z: c * f + s * r, jump: input.jump, sprint: fast }, world, dt); input.jump = false;
    // The view drifts round behind you when you walk to one side on a phone.
    if (document.body.classList.contains('touch') && Math.abs(r) > 0.2) yaw = wrap(yaw - r * 0.55 * dt); if (body.swimming && !wet) { sound.splash(-vy); view.life.splash(body.x, body.z, clamp(-vy * 5, 8, 46), clamp(-vy / 6, 0.7, 2)); } wet = body.swimming; if (body.landed > 3 && !body.swimming) { sound.land(body.landed); if (body.y < 0.15) view.life.splash(body.x, body.z, 18, 1); else view.life.dust(body.x, body.y, body.z, clamp(body.landed * 1.4, 5, 16), 1.5); }
  };
  const discover = () => { let now = ''; for (const p of PLACES) if (Math.hypot(body.x - p.x, body.z - p.z) < p.r) now = p.id; if (now && now !== here) { const p = place(now), first = !save.found.includes(now); if (first) { save.found.push(now); sound.found(); store(); } banner(p.name, first ? `${save.found.length} of ${PLACES.length} places found` : ''); } here = now; };

  const frame = (ms: number) => {
    requestAnimationFrame(frame); const raw = prev ? (ms - prev) / 1000 : 1 / 60; prev = ms; if (paused || document.hidden) return; const dt = Math.min(raw, 0.1); time += dt; for (let left = dt; left > 1e-5;) { const d = Math.min(left, 1 / 50); tickOnce(d); left -= d; } if (intro > 0) intro = Math.max(0, intro - dt * (input.moved || input.turn || input.tilt ? 2.6 : 0.24)); follow(dt); view.update(body, dt, time);
    if (view.hero.stepped) { const f = view.hero.footAt, v = Math.hypot(body.vx, body.vz); if (world.ground(f.x, f.z) < 0.03 && f.y < 0.2) view.life.splash(f.x, f.z, 7, 0.5 + v * 0.05); else if (v > 4.5) view.life.dust(f.x, f.y, f.z, v > 8 ? 4 : 2, 0.7); } if (body.swimming && Math.hypot(body.vx, body.vz) > 2 && Math.random() < dt * 9) view.life.splash(body.x + Math.sin(body.yaw) * 0.5, body.z + Math.cos(body.yaw) * 0.5, 4, 0.55);
    if (view.hero.stepped) sound.foot(body.y > world.ground(body.x, body.z) + 0.05, clamp(Math.hypot(body.vx, body.vz) / 10)); if (frames % 5 === 0) { drawMini(); discover(); } sound.update(dt, body.y, clamp(1.15 - Math.abs(world.ground(body.x, body.z) - 0.5) / 7), view.night); if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').classList.remove('on'); if (!hintGone && input.moved && time > 2.5) { hintGone = true; $('hint').classList.add('off'); } if ((stored += dt) > 5) { stored = 0; store(); }
    // Weak phones get a softer picture before they get a slow one.
    sum += Math.min(raw, 0.1); if (++frames % 50 === 0) { const a = sum / 50; sum = 0; if (frames > 100 && a > 0.0225 && view.mirrors && scale < 0.8) view.mirrors = false; else if (frames > 100 && a > 0.0225 && scale > 0.5) { scale = Math.max(0.5, scale * 0.86); resize(); } }
  };
  // The map is drawn by hand, so its lettering has to be fetched first.
  void document.fonts?.load('700 15px "Alegreya Sans"').then(() => { if (paused) drawBig(); }).catch(() => {});
  if (hintGone) $('hint').classList.add('off'); follow(1, true); view.update(body, 1 / 60, 0); $('load').remove(); $('hud').hidden = false; requestAnimationFrame(frame);
  Object.assign(window, { wild: { body, view, world, input, save, set: (o: { yaw?: number; pitch?: number; want?: number }) => { yaw = o.yaw ?? yaw; pitch = o.pitch ?? pitch; want = o.want ?? want; intro = 0; eyeY = body.y; view.refresh(); follow(1, true); } } });
}
const fail = (e: unknown) => { console.error(e); const l = document.getElementById('load') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'load' })); l.textContent = 'This device could not start the 3D world. Try an up to date browser, or another device.'; };
// Let the loading text paint before the land is shaped.
requestAnimationFrame(() => setTimeout(() => { try { start(); } catch (e) { fail(e); } }, 30));
