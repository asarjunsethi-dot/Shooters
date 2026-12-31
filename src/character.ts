/** The hero: a smooth jointed figure posed entirely by code, with feet that find the real ground. */
import * as THREE from 'three';
import { Shapes } from './shapes';
import { clamp, ease, lerp, smooth, wrap } from './util';
import type { Body } from './player';
import { RUN, SPRINT, WALK } from './player';
import type { Rgb, World } from './world';

const SKIN: Rgb = [0.78, 0.46, 0.3], HAIR: Rgb = [0.16, 0.07, 0.035], TUNIC: Rgb = [0.045, 0.25, 0.27], TRIM: Rgb = [0.8, 0.55, 0.2], SHIRT: Rgb = [0.8, 0.74, 0.62], LEATHER: Rgb = [0.26, 0.125, 0.055], TROUSER: Rgb = [0.21, 0.16, 0.13], CLOAK: Rgb = [0.55, 0.075, 0.05], DARK: Rgb = [0.03, 0.025, 0.03];
const THIGH = 0.43, SHIN = 0.42, ANKLE = 0.09, HIP = THIGH + SHIN + ANKLE - 0.015, UPPER = 0.27, FORE = 0.25;
const DOWN = new THREE.Vector3(0, -1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), k3 = new THREE.Vector3(), q = new THREE.Quaternion();
const ROWS = 9, COLS = 7;

/** A limb section that hangs down from its joint. */
const limb = (s: Shapes, c: Rgb, r0: number, r1: number, l: number) => s.add(new THREE.LatheGeometry([[0, -l - r1], [r1 * 0.72, -l - r1 * 0.7], [r1, -l], [(r0 + r1) / 2 * 1.04, -l * 0.45], [r0, 0], [r0 * 0.72, r0 * 0.7], [0, r0]].map(p => new THREE.Vector2(p[0], p[1])), 14), c, 0, 0, 0);

export class Character {
  readonly root = new THREE.Group();
  private readonly pelvis = new THREE.Group(); private readonly chest = new THREE.Group(); private readonly head = new THREE.Group();
  private readonly legs: { thigh: THREE.Mesh; shin: THREE.Mesh; foot: THREE.Mesh; drop: number }[] = []; private readonly arms: { upper: THREE.Group; fore: THREE.Group }[] = [];
  private readonly cloak: THREE.BufferGeometry; private phase = 0; private speed = 0; private lean = 0; private swim = 0; private air = 0; private squash = 0; private flow = 0.1; private last = 0; private sink = 0; private time = 0; private blink = 3;
  private readonly eyes: THREE.Mesh;
  /** Set for one frame when a foot lands: 0 none, 1 left or right. */
  stepped = false;

  constructor(mat: THREE.Material, cloakMat: THREE.Material) {
    const mesh = (s: Shapes) => { const m = new THREE.Mesh(s.geometry(), mat); m.castShadow = m.receiveShadow = true; return m; };
    this.pelvis.rotation.order = this.chest.rotation.order = 'YXZ'; this.root.add(this.pelvis); this.pelvis.add(this.chest);
    // tunic skirt, belt and satchel
    this.pelvis.add(mesh(new Shapes().lathe(TUNIC, 0, 0, 0, [[0.235, -0.27], [0.24, -0.24], [0.185, -0.05], [0.158, 0.12]], 20, { low: 0.8 }).lathe(TRIM, 0, 0, 0, [[0.238, -0.275], [0.246, -0.262], [0.238, -0.235]], 20).lathe(LEATHER, 0, 0, 0, [[0.172, 0.035], [0.184, 0.045], [0.18, 0.105], [0.165, 0.115]], 20).box(TRIM, 0, 0.075, 0.178, 0.075, 0.07, 0.03, { r: 0.012 }).box(LEATHER, 0.235, -0.06, 0.02, 0.09, 0.17, 0.2, { r: 0.035 }).box([0.35, 0.18, 0.08], 0.248, -0.01, 0.02, 0.09, 0.09, 0.21, { r: 0.035 })));
    this.pelvis.scale.z = 1; this.chest.position.y = 0.1;
    const torso = new Shapes(); torso.add(new THREE.LatheGeometry([[0.15, 0], [0.165, 0.08], [0.2, 0.24], [0.2, 0.33], [0.15, 0.405], [0.07, 0.44], [0, 0.445]].map(p => new THREE.Vector2(p[0], p[1])), 20).scale(1, 1, 0.78), TUNIC, 0, 0, 0, { low: 0.85 });
    torso.add(new THREE.LatheGeometry([[0.078, 0.38], [0.1, 0.43], [0.085, 0.47], [0.06, 0.47]].map(p => new THREE.Vector2(p[0], p[1])), 16), SHIRT, 0, 0, 0.005).rod(SKIN, 0, 0.48, 0, 0.055, 0.062, 0.13, 12);
    torso.box(TRIM, 0, 0.2, 0.152, 0.02, 0.3, 0.02, { r: 0.008, rx: -0.12 }).ball(TRIM, 0, 0.415, 0.115, 0.032, 0.032, 0.016, 12); this.chest.add(mesh(torso));
    this.chest.children[0].name = 'torso';
    // head: face, ears, layered hair
    const h = new Shapes(); h.ball(SKIN, 0, 0.135, 0.005, 0.118, 0.142, 0.125, 22).ball(SKIN, 0, 0.06, 0.03, 0.078, 0.06, 0.08, 14).ball([0.74, 0.4, 0.26], 0, 0.108, 0.13, 0.018, 0.022, 0.02, 10); for (const s of [-1, 1]) h.ball(SKIN, s * 0.117, 0.115, -0.005, 0.02, 0.035, 0.025, 10).box(HAIR, s * 0.045, 0.187, 0.117, 0.05, 0.013, 0.02, { r: 0.006, rz: -s * 0.03, ry: s * 0.3 }); h.box([0.5, 0.19, 0.14], 0, 0.055, 0.108, 0.042, 0.009, 0.012, { r: 0.004 });
    h.ball(HAIR, 0, 0.18, -0.025, 0.136, 0.128, 0.135, 20); for (const [x, y, z, r, sx, rz] of [[-0.07, 0.262, 0.062, 0.062, 1.2, 0.5], [0.03, 0.275, 0.074, 0.066, 1.35, -0.35], [0.095, 0.235, 0.05, 0.05, 1, -0.9], [-0.112, 0.21, 0.03, 0.045, 1, 1], [0, 0.29, -0.03, 0.09, 1.2, 0], [0.07, 0.24, -0.09, 0.08, 1, -0.4], [-0.07, 0.24, -0.09, 0.08, 1, 0.4], [0, 0.11, -0.105, 0.085, 1.2, 0], [0.09, 0.13, -0.06, 0.05, 0.8, 0], [-0.09, 0.13, -0.06, 0.05, 0.8, 0]]) h.ball(HAIR, x, y, z, r * sx, r * 0.8, r, 12, { rz });
    const hm = mesh(h); this.head.add(hm); this.eyes = mesh(new Shapes().ball(DARK, -0.043, 0.14, 0.117, 0.0165, 0.025, 0.012, 12).ball(DARK, 0.043, 0.14, 0.117, 0.0165, 0.025, 0.012, 12).ball([1, 1, 1], -0.037, 0.15, 0.128, 0.0055, 0.0055, 0.004, 8).ball([1, 1, 1], 0.049, 0.15, 0.128, 0.0055, 0.0055, 0.004, 8)); this.eyes.geometry.translate(0, -0.14, 0); this.eyes.position.y = 0.14; this.head.add(this.eyes); this.head.position.y = 0.5; this.chest.add(this.head);
    for (const s of [-1, 1]) {
      const thigh = mesh(limb(new Shapes(), TROUSER, 0.092, 0.066, THIGH)), bs = limb(new Shapes(), LEATHER, 0.068, 0.05, SHIN).lathe([0.36, 0.19, 0.09], 0, 0, 0, [[0.07, -0.1], [0.083, -0.09], [0.083, -0.05], [0.07, -0.035]], 14), shin = mesh(bs);
      const foot = mesh(new Shapes().add(new THREE.SphereGeometry(1, 14, 10).scale(0.056, 0.055, 0.125), LEATHER, 0, -0.028, 0.055).ball(LEATHER, 0, -0.005, -0.012, 0.055, 0.062, 0.062, 12).box(DARK, 0, -0.076, 0.045, 0.1, 0.026, 0.24, { r: 0.012 })); this.root.add(thigh, shin, foot); this.legs.push({ thigh, shin, foot, drop: 0 });
      const upper = new THREE.Group(), fore = new THREE.Group(); upper.rotation.order = 'YXZ'; upper.position.set(-s * 0.205, 0.345, 0); upper.add(mesh(limb(new Shapes(), TUNIC, 0.074, 0.058, UPPER).lathe(TRIM, 0, 0, 0, [[0.06, -0.225], [0.066, -0.215], [0.066, -0.195], [0.06, -0.185]], 14)), fore); fore.position.y = -UPPER;
      fore.add(mesh(limb(new Shapes(), SHIRT, 0.047, 0.036, FORE * 0.8).lathe(LEATHER, 0, 0, 0, [[0.04, -0.215], [0.05, -0.21], [0.055, -0.1], [0.046, -0.09]], 14).ball(SKIN, 0, -FORE - 0.025, 0.004, 0.034, 0.05, 0.043, 12).ball(SKIN, s * 0.012, -FORE - 0.01, 0.038, 0.014, 0.03, 0.016, 8))); this.chest.add(upper); this.arms.push({ upper, fore });
    }
    this.cloak = new THREE.PlaneGeometry(1, 1, COLS - 1, ROWS - 1); const n = this.cloak.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const r = Math.floor(i / COLS), c = r === ROWS - 1 ? TRIM : CLOAK, t = 0.75 + 0.25 * r / ROWS; col.set([c[0] * t, c[1] * t, c[2] * t], i * 3); }
    this.cloak.setAttribute('color', new THREE.BufferAttribute(col, 3)); this.cloak.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n), 1)); this.cloak.setAttribute('aLeaf', new THREE.BufferAttribute(new Float32Array(n), 1)); const cm = new THREE.Mesh(this.cloak, cloakMat); cm.castShadow = cm.receiveShadow = true; cm.frustumCulled = false; this.chest.add(cm);
    this.chest.add(mesh(new Shapes().add(new THREE.TorusGeometry(0.115, 0.035, 8, 24).scale(1.25, 1, 1), CLOAK, 0, 0.405, -0.012, { rx: Math.PI / 2 - 0.18 })));
  }

  update(p: Body, w: World, dt: number) {
    this.time += dt; const pace = Math.hypot(p.vx, p.vz); this.speed += (pace - this.speed) * ease(12, dt); const v = this.speed;
    this.swim += ((p.swimming ? 1 : 0) - this.swim) * ease(6, dt); this.air += ((p.grounded || p.swimming ? 0 : 1) - this.air) * ease(p.grounded ? 16 : 9, dt); if (p.landed > 2) this.squash = clamp(p.landed / 14, 0.15, 0.75); this.squash -= this.squash * ease(8, dt);
    const turn = wrap(p.yaw - this.last) / Math.max(dt, 1e-3); this.last = p.yaw; this.lean += (clamp(turn * v * 0.006, -0.22, 0.22) - this.lean) * ease(7, dt);
    const run = smooth(WALK, RUN, v), sprint = smooth(RUN, SPRINT, v), move = smooth(0.15, 1, v), swim = this.swim, air = this.air, stride = lerp(1.45, 2.75, run) + sprint * 1.1, duty = lerp(0.6, 0.36, run);
    const before = this.phase; this.phase = (this.phase + (swim > 0.5 ? 0.9 + v * 0.12 : v / stride) * dt) % 1; const ph = this.phase;
    this.stepped = p.grounded && move > 0.4 && (Math.floor(before * 2) !== Math.floor(ph * 2));
    const wave = Math.sin(this.time * 1.7), sin = Math.sin(ph * Math.PI * 2), cos2 = Math.cos(ph * Math.PI * 4);
    this.root.position.set(p.x, p.y, p.z); this.root.rotation.y = p.yaw;
    // The lower foot decides how far the hips sink on uneven ground.
    let low = 0; const s0 = Math.sin(p.yaw), c0 = Math.cos(p.yaw), goals: [number, number, number, number][] = [];
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, t = (ph + i * 0.5) % 1, half = stride * duty / 2; let z: number, y = 0, pitch = 0;
      if (t < duty) { const k = t / duty; z = lerp(half, -half, k); pitch = k < 0.18 ? lerp(-0.42, 0, k / 0.18) : smooth(0.62, 1, k) * 0.75; y = smooth(0.62, 1, k) * 0.07; } else { const k = (t - duty) / (1 - duty), e = k * k * (3 - 2 * k); z = lerp(-half, half, e); y = Math.sin(Math.PI * Math.pow(k, 0.8)) * lerp(0.1, 0.36, run) + (1 - k) * 0.07; pitch = lerp(0.95, -0.42, e); }
      z = lerp(side * 0.05, z, move); y *= move; pitch *= move; const x = side * lerp(0.115, 0.075, run * move), wx = p.x + x * c0 + z * s0, wz = p.z - x * s0 + z * c0;
      const want = p.grounded ? clamp(w.floor(wx, wz, p.y, 0.5, 0.05) - p.y, -0.38, 0.45) : 0; const leg = this.legs[i]; leg.drop += (want - leg.drop) * ease(18, dt); low = Math.min(low, leg.drop); goals.push([x, y + leg.drop, z, pitch]);
    }
    this.sink += (low - this.sink) * ease(12, dt);
    const crouch = this.squash * 0.34 + run * 0.055 + move * 0.02 + 0.012, hipY = HIP + this.sink - crouch + cos2 * lerp(0.014, 0.036, run) * move + wave * 0.004 * (1 - move);
    this.pelvis.position.set(0, lerp(hipY, lerp(0.95, 1.2, smooth(0.3, 2.5, v)) + wave * 0.03, swim), 0); this.pelvis.rotation.set(lerp(0.03 + run * 0.13 + sprint * 0.13 + this.squash * 0.35 - air * 0.05, 1.15 * smooth(0.3, 2.5, v) + 0.25, swim), sin * 0.13 * move * (1 - swim), -this.lean + sin * 0.03 * move);
    this.chest.rotation.set(0.02 + wave * 0.012 + run * 0.05 - swim * 0.25, -sin * 0.26 * move * (1 - swim * 0.5), this.lean * 0.3 - sin * 0.03 * move); this.head.rotation.set(-this.pelvis.rotation.x * 0.8 - this.chest.rotation.x * 0.8, sin * 0.12 * move + (1 - move) * Math.sin(this.time * 0.43) * Math.sin(this.time * 0.17) * 0.5, this.lean * 0.6);
    this.blink -= dt; if (this.blink < 0) this.blink = 2 + Math.abs(Math.sin(this.time * 7)) * 3.5; this.eyes.scale.y = this.blink < 0.12 ? 0.12 : 1;

    this.pelvis.updateMatrix();
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, [x, y, z, pt] = goals[i], leg = this.legs[i]; a.set(side * 0.095, -0.03, 0).applyMatrix4(this.pelvis.matrix);
      b.set(x, y + ANKLE + Math.max(0, pt) * 0.1, z); let foot = pt;
      if (air > 0.01) { const up = clamp(p.vy / 7, -1, 1); k3.set(side * 0.1, HIP - lerp(0.74, 0.6, side > 0 ? 1 : 0) + (up > 0 ? up * 0.1 : up * -0.02), side > 0 ? 0.24 : -0.26); b.lerp(k3, air); foot = lerp(foot, side > 0 ? 0.25 : 0.85, air); }
      if (swim > 0.01) { const kick = Math.sin(this.time * (5 + v) + i * Math.PI); k3.set(side * 0.1, -0.79, kick * 0.17).applyMatrix4(this.pelvis.matrix); b.lerp(k3, swim); foot = lerp(foot, this.pelvis.rotation.x + 0.9, swim); }
      k3.subVectors(b, a); let d = k3.length(); const most = THIGH + SHIN - 0.004; if (d > most) { b.copy(a).addScaledVector(k3, most / d); d = most; k3.subVectors(b, a); }
      const along = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d), out = Math.sqrt(Math.max(0, THIGH * THIGH - along * along)); k3.divideScalar(d); const bx = side * 0.12, by = -(k3.z + bx * k3.x) / (Math.abs(k3.y) > 0.2 ? k3.y : -0.2), len = Math.hypot(bx, by, 1), knee = new THREE.Vector3(a.x + k3.x * along + bx / len * out, a.y + k3.y * along + by / len * out, a.z + k3.z * along + out / len);
      leg.thigh.position.copy(a); leg.thigh.quaternion.setFromUnitVectors(DOWN, k3.subVectors(knee, a).normalize()); leg.shin.position.copy(knee); leg.shin.quaternion.setFromUnitVectors(DOWN, k3.subVectors(b, knee).normalize()); leg.foot.position.copy(b); leg.foot.quaternion.setFromAxisAngle(k3.set(1, 0, 0), foot).premultiply(q.setFromAxisAngle(k3.set(0, 1, 0), side * 0.12));
      // arms swing against the legs
      const arm = this.arms[1 - i], as = -side, swing = Math.sin((ph + i * 0.5) * Math.PI * 2 + Math.PI / 2) * lerp(0.42, 0.85, run) * move; let ax = -swing + 0.06, az = as * (0.13 + run * 0.06), fx = -(0.16 + run * 1.15 + sprint * 0.2 + Math.max(0, swing) * 0.35 * move) - wave * 0.02;
      ax = lerp(ax, -0.35 - clamp(p.vy / 9, -0.6, 0.5), air); az = lerp(az, as * (0.95 - clamp(p.vy / 12, -0.4, 0.5)), air); fx = lerp(fx, -0.55, air); if (swim > 0.01) { const c = ph * Math.PI * 2, reach = Math.max(0, Math.cos(c)); ax = lerp(ax, lerp(-2.75, -1.3, 0.5 - 0.5 * Math.cos(c)), swim); az = lerp(az, as * lerp(1.15, 0.12, reach), swim); fx = lerp(fx, -0.9 * (1 - reach), swim); }
      arm.upper.rotation.set(ax, 0, az); arm.fore.rotation.x = fx;
    }
    this.drape(v, p.vy, air, swim, dt);
  }

  private drape(v: number, vy: number, air: number, swim: number, dt: number) {
    const goal = lerp(0.1 + clamp(v / SPRINT) * 1.02 + air * clamp(-vy / 9, -0.15, 1.1), 0.25, swim); this.flow += (goal - this.flow) * ease(5, dt); const p = this.cloak.attributes.position as THREE.BufferAttribute, lean = this.pelvis.rotation.x + this.chest.rotation.x, l = 0.115;
    let y = 0.4, z = -0.115; for (let r = 0; r < ROWS; r++) {
      const t = r / (ROWS - 1), flap = Math.sin(this.time * (4 + v * 1.1) - r * 0.85) * (0.03 + this.flow * 0.13) * t; if (r) { const ang = this.flow * (0.55 + t * 0.55) + flap + 0.05 - lean * (1 - swim); y -= Math.cos(ang) * l; z -= Math.sin(ang) * l; z = Math.min(z, -0.168 - clamp((r - 2) / 5) * 0.125 * (1 - swim)); }
      for (let c = 0; c < COLS; c++) { const u = c / (COLS - 1) * 2 - 1, wide = lerp(0.17, 0.3, Math.pow(t, 0.7)), fold = Math.cos(c * 2.1 + 0.5) * 0.022 * t; p.setXYZ(r * COLS + c, u * wide, y + (r === 0 ? -u * u * 0.035 : 0), z + u * u * lerp(0.1, 0.075, t) + fold + Math.sin(this.time * 3.1 + u * 2 + r * 0.6) * 0.012 * t * (1 + v * 0.35)); }
    }
    p.needsUpdate = true; this.cloak.computeVertexNormals();
  }
}
