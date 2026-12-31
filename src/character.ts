/** The hero: a smooth jointed figure posed entirely by code, with feet that find the real ground. */
import * as THREE from 'three';
import { Shapes, paint, type P3 } from './shapes';
import { clamp, ease, lerp, random, smooth, wrap } from './util';
import type { Body } from './player';
import { RUN, SPRINT, WALK } from './player';
import type { Rgb, World } from './world';

const SKIN = paint('skin', 0.86, 0.53, 0.36), LIP = paint('skin', 0.66, 0.25, 0.19), HAIR = paint('hair', 0.3, 0.125, 0.05), HAIR2 = paint('hair', 0.42, 0.19, 0.075), TUNIC = paint('cloth', 0.04, 0.27, 0.3), TUNIC2 = paint('cloth', 0.025, 0.17, 0.21), GOLD = paint('metal', 0.86, 0.56, 0.17), SHIRT = paint('cloth', 0.86, 0.8, 0.68), LEATHER = paint('leather', 0.3, 0.145, 0.06), DARKER = paint('leather', 0.17, 0.08, 0.04), TROUSER = paint('cloth', 0.24, 0.185, 0.15), CLOAK = paint('cloth', 0.62, 0.075, 0.05), LINING = paint('cloth', 0.34, 0.035, 0.04), WHITE = paint('eye', 0.92, 0.92, 0.9), IRIS = paint('eye', 0.13, 0.36, 0.3), INK = paint('eye', 0.02, 0.015, 0.02), GEM = paint('eye', 0.15, 0.75, 0.8), FLAME: Rgb = [1, 0.5, 0.13], SHINE: Rgb = [1, 1, 1];
const THIGH = 0.43, SHIN = 0.42, ANKLE = 0.09, HIP = THIGH + SHIN + ANKLE - 0.015, UPPER = 0.265, FORE = 0.245;
const DOWN = new THREE.Vector3(0, -1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), k3 = new THREE.Vector3(), q = new THREE.Quaternion(), qi = new THREE.Quaternion();
const ROWS = 13, COLS = 13, SKIRT_R = 6, SKIRT_C = 28, SKIRT_L = 0.29;
const bell = (t: number, from: number, to: number, soft: number) => smooth(from, from + soft, t) * (1 - smooth(to - soft, to, t));

/** A limb section that hangs down from its joint. */
const limb = (s: Shapes, c: Rgb, r0: number, r1: number, l: number, belly = 1.05) => s.lathe(c, 0, 0, 0, [[0, -l - r1], [r1 * 0.72, -l - r1 * 0.7], [r1, -l], [(r0 + r1) / 2 * belly, -l * 0.38], [r0, 0], [r0 * 0.72, r0 * 0.7], [0, r0]], 18);
/** A sheet of cloth whose points are moved by hand every frame. */
function sheet(cols: number, rows: number, tint: (u: number, t: number) => Rgb) {
  const g = new THREE.PlaneGeometry(1, 1, cols - 1, rows - 1), n = cols * rows, col = new Float32Array(n * 3), fx = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col.set(tint((i % cols) / (cols - 1), Math.floor(i / cols) / (rows - 1)), i * 3); fx[i * 3 + 2] = 5; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(fx, 3)); return g;
}

export class Character {
  readonly root = new THREE.Group(); private readonly body = new THREE.Group();
  private readonly pelvis = new THREE.Group(); private readonly chest = new THREE.Group(); private readonly head = new THREE.Group(); private readonly hair = new THREE.Group(); private readonly lids = new THREE.Group(); private readonly eyes = new THREE.Group(); private readonly lamp = new THREE.Group();
  private readonly legs: { thigh: THREE.Mesh; shin: THREE.Mesh; foot: THREE.Mesh; drop: number; knee: THREE.Vector3 }[] = []; private readonly arms: { upper: THREE.Group; fore: THREE.Group; hand: THREE.Group }[] = [];
  private readonly cloak: THREE.BufferGeometry; private readonly skirt: THREE.BufferGeometry;
  private phase = 0; private speed = 0; private lean = 0; private push = 0; private swim = 0; private air = 0; private squash = 0; private flow = 0.1; private last = 0; private sink = 0; private time = 0; private blink = 3; private idle = 0; private sit = 0; private flip = 0; private rise = 0; private bounce = 0; private bounceV = 0;
  /** True for one frame when a foot lands. */
  stepped = false; /** Where that foot is. */ readonly footAt = new THREE.Vector3(); /** Where the belt lantern hangs. */ readonly lampAt = new THREE.Vector3();

  constructor(mat: THREE.Material, clothMat: THREE.Material) {
    const mesh = (s: Shapes) => { const m = new THREE.Mesh(s.geometry(), mat); m.castShadow = m.receiveShadow = true; return m; }, ring = (r: number, y: number, h: number): [number, number][] => [[r - 0.006, y], [r + 0.006, y + h * 0.15], [r + 0.006, y + h * 0.85], [r - 0.006, y + h]];
    this.root.add(this.body); this.body.add(this.pelvis); this.pelvis.rotation.order = this.chest.rotation.order = this.head.rotation.order = 'YXZ'; this.pelvis.add(this.chest);
    // Belt, buckle, pouches and a small lantern.
    const oval = (s: Shapes, c: Rgb, pts: [number, number][], y = 0, z = 0.82) => s.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 28).scale(1, 1, z), c, 0, y, 0, { wrap: 0.17 });
    const hips = new Shapes(); oval(hips, TUNIC2, [[0.12, -0.12], [0.165, -0.06], [0.165, 0.09], [0.15, 0.13]]); oval(hips, LEATHER, [[0.166, 0.022], [0.18, 0.03], [0.18, 0.09], [0.166, 0.098]]); oval(hips, GOLD, ring(0.176, 0.026, 0.008)); oval(hips, GOLD, ring(0.176, 0.086, 0.008));
    hips.add(new THREE.TorusGeometry(0.036, 0.009, 8, 20).scale(1.1, 1, 1), GOLD, 0, 0.06, 0.153).box(GOLD, 0, 0.06, 0.156, 0.012, 0.06, 0.012, { r: 0.004 }).tube(LEATHER, [[0.045, 0.06, 0.15], [0.085, 0.045, 0.148], [0.1, -0.02, 0.146], [0.103, -0.085, 0.15]], [0.013, 0.014, 0.014, 0.008], 6, { flat: 0.5 });
    for (const [x, z, r] of [[-0.168, 0.05, 0.9], [-0.15, -0.075, 0.75]]) hips.box(LEATHER, x * 1.12, -0.02, z, 0.07 * r + 0.012, 0.13 * r, 0.105 * r, { r: 0.022, ry: 0.2 }).box(DARKER, x * 1.15, 0.018 * r, z, 0.075 * r + 0.012, 0.07 * r, 0.112 * r, { r: 0.022, ry: 0.2 }).ball(GOLD, x * 1.4, -0.012, z, 0.009);
    this.pelvis.add(mesh(hips)); this.lamp.position.set(0.19, 0.02, 0.02); this.lamp.add(mesh(new Shapes().add(new THREE.TorusGeometry(0.018, 0.004, 6, 14), GOLD, 0, -0.015, 0).lathe(GOLD, 0, 0, 0, [[0.034, -0.055], [0.03, -0.045], [0.01, -0.03], [0, -0.028]], 10).lathe(GOLD, 0, 0, 0, [[0, -0.142], [0.034, -0.14], [0.036, -0.125], [0.03, -0.12]], 10).ball(FLAME, 0, -0.087, 0, 0.024, 0.033, 0.024, 10, { glow: 1.1 }))); for (let i = 0; i < 4; i++) { const w = i * Math.PI / 2; (this.lamp.children[0] as THREE.Mesh).add(mesh(new Shapes().rod(GOLD, Math.cos(w) * 0.029, -0.088, Math.sin(w) * 0.029, 0.0028, 0.0028, 0.07, 5))); } this.pelvis.add(this.lamp);

    // Chest: tunic with a laced front, a shoulder strap and a draped mantle.
    this.chest.position.y = 0.1; const t = new Shapes(); oval(t, TUNIC, [[0.148, -0.01], [0.156, 0.06], [0.18, 0.17], [0.193, 0.26], [0.182, 0.34], [0.12, 0.41], [0.055, 0.44], [0, 0.44]], 0, 0.76);
    t.tube(TUNIC2, [[0, 0.05, 0.113], [0, 0.16, 0.139], [0, 0.27, 0.15], [0, 0.35, 0.13]], [0.022, 0.03, 0.036, 0.03], 8, { flat: 0.32 }); for (const s of [-1, 1]) t.tube(GOLD, [[s * 0.024, 0.045, 0.115], [s * 0.032, 0.16, 0.14], [s * 0.038, 0.27, 0.15], [s * 0.032, 0.35, 0.128]], [0.0045, 0.0045, 0.0045, 0.0045], 6); for (let i = 0; i < 4; i++) { const y = 0.105 + i * 0.05, z = 0.139 + i * 0.006; for (const s of [-1, 1]) t.tube(SHIRT, [[-s * 0.026, y, z], [0, y + 0.012, z + 0.007], [s * 0.026, y + 0.026, z + 0.002]], [0.0035, 0.0035, 0.0035], 5); }
    t.tube(LEATHER, [[0.13, 0.4, 0.03], [0.1, 0.34, 0.125], [0.02, 0.22, 0.158], [-0.08, 0.1, 0.13], [-0.15, 0.01, 0.06]], [0.019, 0.021, 0.021, 0.021, 0.02], 8, { flat: 0.45 }).box(GOLD, 0.052, 0.27, 0.157, 0.036, 0.036, 0.012, { rz: 0.75, r: 0.005 });
    t.rod(SKIN, 0, 0.475, 0.004, 0.05, 0.06, 0.14, 16); t.add(new THREE.LatheGeometry([[0.088, 0.4], [0.075, 0.45], [0.079, 0.485], [0.07, 0.487], [0.064, 0.45]].map(p => new THREE.Vector2(p[0], p[1])), 24), SHIRT, 0, 0, 0.004); this.chest.add(mesh(t));
    const cape = new Shapes(), g = new THREE.LatheGeometry([[0.243, 0.262], [0.25, 0.268], [0.247, 0.3], [0.222, 0.36], [0.16, 0.412], [0.1, 0.44], [0.088, 0.46], [0.08, 0.45]].map(p => new THREE.Vector2(p[0], p[1])), 48), gp = g.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), y = gp.getY(i), z = gp.getZ(i), w = Math.atan2(x, z), d = clamp((0.42 - y) / 0.16), f = 1 + 0.028 * Math.sin(w * 11) * d; gp.setXYZ(i, x * f * 1.03, y - d * 0.045 * Math.abs(Math.cos(w)) ** 3 * (Math.cos(w) > 0 ? 1.3 : 0.8), z * f * 0.79); } g.computeVertexNormals(); cape.add(g, CLOAK, 0, 0, 0, { wrap: 0.24 });
    const hem: P3[] = []; for (let i = 0; i <= 24; i++) { const w = i / 24 * 6.283, c = Math.cos(w), f = 1 + 0.028 * Math.sin(w * 11); hem.push([Math.sin(w) * 0.252 * f * 1.03, 0.266 - 0.043 * Math.abs(c) ** 3 * (c > 0 ? 1.3 : 0.8), c * 0.252 * f * 0.79]); } cape.tube(GOLD, hem, [0.0065, 0.0065], 6);
    // The hood lies folded behind the neck.
    cape.tube(CLOAK, [[-0.1, 0.44, 0.055], [-0.125, 0.455, -0.02], [-0.085, 0.45, -0.105], [0, 0.435, -0.135], [0.085, 0.45, -0.105], [0.125, 0.455, -0.02], [0.1, 0.44, 0.055]], [0.012, 0.03, 0.043, 0.05, 0.043, 0.03, 0.012], 12).ball(LINING, 0, 0.45, -0.075, 0.085, 0.03, 0.05, 16).ball(CLOAK, 0, 0.38, -0.15, 0.085, 0.085, 0.035, 16);
    cape.lathe(GOLD, 0, 0, 0, [[0, -0.008], [0.027, -0.004], [0.03, 0.002], [0.02, 0.009], [0, 0.01]], 20, { rx: Math.PI / 2 - 0.5 }); this.chest.add(mesh(cape)); const clasp = mesh(new Shapes().add(new THREE.TorusGeometry(0.024, 0.006, 8, 22), GOLD, 0, 0, 0).ball(GEM, 0, 0, 0.002, 0.019, 0.019, 0.011, 16, { glow: 0.35 })); clasp.position.set(0, 0.385, 0.158); clasp.rotation.x = -0.55; this.chest.add(clasp);

    this.sculptHead(mesh); this.head.position.set(0, 0.505, 0.004); this.chest.add(this.head);
    for (const s of [-1, 1]) {
      const thigh = mesh(limb(new Shapes(), TROUSER, 0.088, 0.062, THIGH, 1.08)), bs = limb(new Shapes(), LEATHER, 0.061, 0.045, SHIN, 1.16); bs.lathe(TROUSER, 0, 0, 0, [[0.064, -0.07], [0.068, -0.03], [0.062, 0.02]], 18).lathe(LEATHER, 0, 0, 0, [[0.066, -0.155], [0.08, -0.145], [0.087, -0.085], [0.083, -0.07], [0.066, -0.075]], 20).lathe(DARKER, 0, 0, 0, [[0.085, -0.082], [0.09, -0.078], [0.086, -0.068]], 20); for (const y of [-0.22, -0.32]) bs.lathe(DARKER, 0, 0, 0, [[0.06, y - 0.013], [0.0685 + (y + 0.32) * 0.02, y - 0.008], [0.0685 + (y + 0.32) * 0.02, y + 0.008], [0.06, y + 0.013]], 18).box(GOLD, s * -0.066, y, 0.012, 0.01, 0.022, 0.022, { r: 0.004 });
      const shin = mesh(bs), fs = new Shapes(), fg = new THREE.SphereGeometry(1, 20, 14), fp = fg.attributes.position; for (let i = 0; i < fp.count; i++) { const z = fp.getZ(i), y = fp.getY(i); fp.setXYZ(i, fp.getX(i) * (0.05 + 0.007 * z) , y < 0 ? y * 0.045 : y * lerp(0.062, 0.034, smooth(-0.4, 0.8, z)), z * 0.128); } fg.computeVertexNormals();
      fs.add(fg, LEATHER, 0, -0.03, 0.052).ball(LEATHER, 0, -0.002, -0.014, 0.05, 0.06, 0.056, 16).tube(DARKER, [[0, -0.077, -0.075], [0, -0.079, 0.02], [0, -0.079, 0.11], [0, -0.074, 0.172]], [0.036, 0.047, 0.053, 0.03], 12, {}).ball(DARKER, 0, -0.038, 0.142, 0.043, 0.027, 0.038, 14); const foot = mesh(fs); this.body.add(thigh, shin, foot); this.legs.push({ thigh, shin, foot, drop: 0, knee: new THREE.Vector3() });
      const upper = new THREE.Group(), fore = new THREE.Group(), hand = new THREE.Group(); upper.rotation.order = 'YXZ'; upper.position.set(-s * 0.186, 0.335, 0);
      upper.add(mesh(limb(new Shapes(), SHIRT, 0.06, 0.05, UPPER, 1.03).lathe(TUNIC, 0, 0, 0, [[0.05, -0.2], [0.063, -0.198], [0.067, -0.1], [0.071, 0], [0.052, 0.05], [0, 0.071]], 18).lathe(GOLD, 0, 0, 0, ring(0.06, -0.2, 0.014), 18).lathe(SHIRT, 0, 0, 0, [[0.05, -0.285], [0.061, -0.27], [0.066, -0.24], [0.058, -0.2]], 18)), fore); fore.position.y = -UPPER;
      fore.add(mesh(limb(new Shapes(), SHIRT, 0.048, 0.033, FORE * 0.85, 1.06).lathe(LEATHER, 0, 0, 0, [[0.034, -0.222], [0.043, -0.216], [0.05, -0.15], [0.056, -0.085], [0.05, -0.078]], 18).lathe(GOLD, 0, 0, 0, ring(0.0545, -0.094, 0.009), 18).lathe(GOLD, 0, 0, 0, ring(0.0435, -0.214, 0.009), 18).lathe(DARKER, 0, 0, 0, ring(0.0505, -0.158, 0.016), 18)), hand); hand.position.y = -FORE + 0.012;
      const h = new Shapes().ball(SKIN, 0, -0.036, 0.002, 0.02, 0.042, 0.034, 14).rod(SKIN, 0, 0, 0, 0.023, 0.025, 0.04, 12); for (let f = 0; f < 4; f++) { const z = 0.025 - f * 0.0165, l = [0.05, 0.057, 0.053, 0.042][f], cx = s * 0.016; h.tube(SKIN, [[0, -0.06, z], [cx * 0.25, -0.06 - l * 0.55, z * 1.05], [cx * 1.1, -0.06 - l, z]], [0.0098, 0.0092, 0.007], 8).ball(SKIN, cx * 1.1, -0.06 - l, z, 0.0072); } h.tube(SKIN, [[0, -0.018, 0.024], [s * 0.012, -0.046, 0.045], [s * 0.02, -0.07, 0.043]], [0.013, 0.0112, 0.008], 8).ball(SKIN, s * 0.02, -0.07, 0.043, 0.0082); hand.add(mesh(h)); this.chest.add(upper); this.arms.push({ upper, fore, hand });
    }
    const add = (geo: THREE.BufferGeometry, to: THREE.Object3D) => { const m = new THREE.Mesh(geo, clothMat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; to.add(m); return geo; };
    this.cloak = add(sheet(COLS, ROWS, (u, t) => { const e = Math.min(u, 1 - u) < 0.05 || t > 0.95 ? GOLD : t > 0.84 && t < 0.9 ? [0.8, 0.42, 0.12] as Rgb : CLOAK, k = 0.8 + 0.28 * t; return [e[0] * k, e[1] * k, e[2] * k]; }), this.chest);
    this.skirt = add(sheet(SKIRT_C + 1, SKIRT_R, (u, t) => t > 0.95 ? GOLD : t > 0.7 && t < 0.85 ? TUNIC2 : Math.abs(u - 0.5) < 0.02 ? TUNIC2 : TUNIC), this.pelvis);
  }

  private sculptHead(mesh: (s: Shapes) => THREE.Mesh) {
    const s = new Shapes(), g = new THREE.SphereGeometry(1, 44, 34), p = g.attributes.position, blush: number[] = []; g.rotateY(-Math.PI / 2);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const low = smooth(0.1, -1, y), front = smooth(-0.1, 0.8, z);
      x *= 1 - low * 0.36; z *= 1 - low * 0.12; z += front * low * 0.1; if (z > 0) z *= 1 - 0.07 * smooth(0.5, 0, Math.abs(y - 0.02)) * front; y = y < 0 ? y * 1.02 : y;
      const cheek = Math.exp(-(((Math.abs(x) - 0.52) / 0.2) ** 2 + ((y + 0.26) / 0.2) ** 2)) * front; x *= 1 + cheek * 0.05; z += cheek * 0.045;
      const socket = Math.exp(-(((Math.abs(x) - 0.38) / 0.2) ** 2 + ((y - 0.02) / 0.17) ** 2)) * front; z -= socket * 0.05; p.setXYZ(i, x * 0.113, y * 0.138 + 0.128, z * 0.119 + 0.004); blush.push(Math.exp(-(((Math.abs(x) - 0.55) / 0.2) ** 2 + ((y + 0.27) / 0.15) ** 2)) * front);
    }
    g.computeVertexNormals(); const flush = new Float32Array(blush); g.setAttribute('uv2', new THREE.BufferAttribute(flush, 1)); s.add(g, SKIN, 0, 0, 0);
    s.tube(SKIN, [[0, 0.142, 0.113], [0, 0.122, 0.125], [0, 0.103, 0.1355], [0, 0.093, 0.122]], [0.007, 0.0095, 0.0145, 0.008], 12); for (const k of [-1, 1]) {
      s.ball(SKIN, k * 0.0115, 0.097, 0.121, 0.0085, 0.0075, 0.01, 10);
      s.tube(SKIN, [[k * 0.107, 0.152, -0.005], [k * 0.126, 0.158, -0.02], [k * 0.13, 0.13, -0.022], [k * 0.113, 0.098, -0.002]], [0.009, 0.011, 0.0105, 0.009], 8).ball([0.72, 0.38, 0.26], k * 0.117, 0.128, -0.006, 0.009, 0.02, 0.011, 10);
      s.tube(HAIR, [[k * 0.02, 0.176, 0.1195], [k * 0.044, 0.1845, 0.115], [k * 0.07, 0.1765, 0.0985]], [0.0045, 0.0062, 0.0024], 6);
    }
    s.tube(LIP, [[-0.027, 0.067, 0.1125], [-0.012, 0.0615, 0.1205], [0, 0.0605, 0.1225], [0.012, 0.0615, 0.1205], [0.027, 0.067, 0.1125]], [0.0015, 0.0038, 0.0042, 0.0038, 0.0015], 6).ball(LIP, 0, 0.0555, 0.1185, 0.0135, 0.0045, 0.0055, 10); this.head.add(mesh(s));
    // Eyes sit in their sockets; the lids close over them.
    const e = new Shapes(), l = new Shapes(); for (const k of [-1, 1]) {
      const x = k * 0.0425, y = 0.132, z = 0.0935, tilt = k * 0.24; e.ball(WHITE, x, y, z, 0.021, 0.0225, 0.0155, 18, { ry: tilt }); const f = (d: number, ox = 0, oy = 0): P3 => [x + Math.sin(tilt) * d + ox, y + oy - 0.001, z + Math.cos(tilt) * d]; const at = (c: Rgb, d: number, r: number, h: number, th: number, ox = 0, oy = 0, glow = 0) => { const w = f(d, ox, oy); e.ball(c, w[0], w[1], w[2], r, h, th, 16, { ry: tilt, glow }); };
      at(INK, 0.0085, 0.0142, 0.0172, 0.0077, -k * 0.0025); at(IRIS, 0.0098, 0.0126, 0.0155, 0.0072, -k * 0.0025); at(INK, 0.0128, 0.0066, 0.0084, 0.0051, -k * 0.0025); at(SHINE, 0.0168, 0.0036, 0.0042, 0.002, 0.0022, 0.0062, 0.25); at(SHINE, 0.0166, 0.0017, 0.0019, 0.0015, -0.0055, -0.0055, 0.2);
      e.tube(INK, [[x - k * 0.0215, y + 0.0055, z + 0.0065], [x - k * 0.008, y + 0.0215, z + 0.0165 + 0.001], [x + k * 0.01, y + 0.0205, z + 0.011], [x + k * 0.0255, y + 0.0055, z - 0.0035]], [0.0014, 0.0034, 0.0036, 0.0016], 6);
      l.ball(SKIN, x, y, z + 0.0005, 0.0228, 0.0242, 0.0178, 16, { ry: tilt }).tube(INK, [[x - k * 0.02, y - 0.006, z + 0.009], [x, y - 0.0125, z + 0.0165], [x + k * 0.021, y - 0.007, z + 0.003]], [0.0015, 0.0026, 0.0015], 6);
    }
    this.eyes.add(mesh(e)); this.lids.add(mesh(l)); this.lids.visible = false; this.head.add(this.eyes, this.lids);
    // Hair: a cap under many separate locks, swept to one side.
    const h = new Shapes(), r = random(41); h.ball(HAIR, 0, 0.178, -0.018, 0.121, 0.111, 0.122, 26).ball(HAIR, 0, 0.105, -0.052, 0.102, 0.105, 0.075, 20);
    const lock = (w: number, drop: number, size: number, c: Rgb, sweep: number, lift = 0) => { const sx = Math.sin(w), cz = Math.cos(w), o = 0.128 + lift; h.tube(c, [[sx * 0.03 + 0.018, 0.288 + lift, cz * 0.03 - 0.02], [sx * o * 0.78 + sweep * 0.25, 0.268 + lift, cz * o * 0.8 - 0.015], [sx * o + sweep * 0.7, 0.268 - drop * 0.45, cz * o - 0.012], [sx * (o - 0.002) + sweep, 0.268 - drop, cz * (o + 0.002) - 0.014]], [size * 0.55, size, size * 0.86, 0.003], 8); };
    for (let i = 0; i < 26; i++) { const w = i / 26 * 6.283, f = Math.cos(w), side = Math.abs(Math.sin(w)); lock(w, f > 0.55 ? 0.066 + r() * 0.018 : f > -0.1 ? lerp(0.085, 0.13, side) + r() * 0.02 : 0.19 + r() * 0.035, 0.027 + r() * 0.007, i % 3 ? HAIR : HAIR2, f > 0.4 ? 0.035 : (r() - 0.5) * 0.02); }
    for (let i = 0; i < 13; i++) { const w = i / 13 * 6.283 + 0.2; lock(w, 0.045 + r() * 0.05 + (Math.cos(w) < 0 ? 0.05 : 0), 0.03 + r() * 0.006, i % 2 ? HAIR2 : HAIR, 0.02, 0.012 + r() * 0.008); }
    h.tube(HAIR2, [[0.02, 0.29, 0.01], [0.075, 0.292, 0.075], [0.09, 0.235, 0.118], [0.072, 0.193, 0.127]], [0.02, 0.03, 0.021, 0.003], 8).tube(HAIR, [[0.03, 0.293, 0.02], [-0.03, 0.3, 0.085], [-0.066, 0.24, 0.122], [-0.052, 0.205, 0.13]], [0.02, 0.029, 0.02, 0.003], 8).tube(HAIR2, [[0, 0.3, -0.02], [0.02, 0.325, -0.05], [0.03, 0.325, -0.085]], [0.016, 0.013, 0.002], 7);
    this.hair.add(mesh(h)); this.head.add(this.hair);
  }

  update(p: Body, w: World, dt: number) {
    this.time += dt; const T = this.time, pace = Math.hypot(p.vx, p.vz), was = this.speed; this.speed += (pace - was) * ease(12, dt); const v = this.speed;
    this.push += (clamp((v - was) / Math.max(dt, 1e-3) * 0.014, -0.3, 0.22) - this.push) * ease(9, dt); const wasAir = this.air;
    this.swim += ((p.swimming ? 1 : 0) - this.swim) * ease(6, dt); this.air += ((p.grounded || p.swimming ? 0 : 1) - this.air) * ease(p.grounded ? 16 : 10, dt); if (p.landed > 2) this.squash = clamp(p.landed / 12, 0.15, 0.85); this.squash -= this.squash * ease(7, dt);
    // A jump at full sprint turns into a somersault.
    if (!p.grounded && wasAir < 0.3 && this.flip === 0 && p.vy > 5 && v > 8.5) this.flip = 0.001; if (this.flip > 0) { this.flip += dt / 0.6; if (this.flip >= 1 || p.swimming || (p.grounded && this.flip > 0.3)) this.flip = 0; }
    const turn = wrap(p.yaw - this.last) / Math.max(dt, 1e-3); this.last = p.yaw; this.lean += (clamp(turn * v * 0.0065, -0.28, 0.28) - this.lean) * ease(7, dt);
    // Left alone, the hero looks about, stretches, and in the end sits down.
    this.idle = p.grounded && pace < 0.1 && Math.abs(turn) < 0.5 ? this.idle + dt : 0; const rest = this.idle > 24; this.sit += ((rest ? 1 : 0) - this.sit) * ease(rest ? 3 : 9, dt); if (this.sit < 0.002) this.sit = 0; const sit = this.sit, cyc = this.idle % 13, stretch = rest ? 0 : bell(cyc, 6, 9.2, 0.7), hipHand = rest ? 0 : bell(cyc, 10, 12.8, 0.5);
    const run = smooth(WALK, RUN, v), sprint = smooth(RUN, SPRINT, v), move = smooth(0.15, 1, v), swim = this.swim, air = this.air, still = (1 - move) * (1 - swim) * (1 - air), stride = lerp(1.45, 2.75, run) + sprint * 1.1, duty = lerp(0.6, 0.36, run);
    const before = this.phase; this.phase = (this.phase + (swim > 0.5 ? 0.75 + v * 0.1 : v / stride) * dt) % 1; const ph = this.phase; this.stepped = p.grounded && move > 0.4 && Math.floor(before * 2) !== Math.floor(ph * 2);
    const breath = Math.sin(T * 1.7), sway = Math.sin(T * 0.62) * still * (1 - sit), sin = Math.sin(ph * 6.28318), cos2 = Math.cos(ph * 12.56637), s0 = Math.sin(p.yaw), c0 = Math.cos(p.yaw);
    this.root.position.set(p.x, p.y, p.z); this.root.rotation.y = p.yaw; const f0 = this.flip, spin = f0 * f0 * (3 - 2 * f0) * 6.28318, tuck = Math.sin(Math.PI * clamp(f0)); this.body.rotation.x = spin; this.body.position.set(0, 0.95 - Math.cos(spin) * 0.95, -Math.sin(spin) * 0.95);

    // The lower foot decides how far the hips sink on uneven ground.
    let low = 0; const goals: [number, number, number, number][] = [];
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, t = (ph + i * 0.5) % 1, half = stride * duty / 2; let z: number, y = 0, pitch = 0;
      if (t < duty) { const k = t / duty; z = lerp(half, -half, k); pitch = k < 0.18 ? lerp(-0.42, 0, k / 0.18) : smooth(0.62, 1, k) * 0.8; y = smooth(0.62, 1, k) * 0.07; } else { const k = (t - duty) / (1 - duty), e = k * k * (3 - 2 * k); z = lerp(-half, half, e); y = Math.sin(Math.PI * Math.pow(k, 0.8)) * lerp(0.1, 0.38, run) + (1 - k) * 0.07; pitch = lerp(1.05, -0.42, e); }
      z = lerp(side * 0.045, z, move); y *= move; pitch *= move; let x = side * lerp(0.112, 0.07, run * move); x = lerp(x, side * 0.13, sit); z = lerp(z, 0.44 + side * 0.03, sit); const wx = p.x + x * c0 + z * s0, wz = p.z - x * s0 + z * c0;
      const want = p.grounded ? clamp(w.floor(wx, wz, p.y, 0.5, 0.05) - p.y, -0.38, 0.45) : 0, leg = this.legs[i]; leg.drop += (want - leg.drop) * ease(18, dt); low = Math.min(low, leg.drop); goals.push([x, y + leg.drop, z, pitch]); if (this.stepped && (Math.floor(ph * 2) === 0) === (i === 0)) this.footAt.set(wx, p.y + leg.drop, wz);
    }
    this.sink += (low - this.sink) * ease(12, dt); this.rise += ((p.grounded ? 0 : clamp(p.vy / 7, -1, 1)) - this.rise) * ease(12, dt);
    const crouch = this.squash * 0.36 + run * 0.06 + move * 0.02 + 0.014 + Math.abs(this.push) * 0.15, hipY = HIP + this.sink - crouch + cos2 * lerp(0.016, 0.042, run) * move + breath * 0.004 * still + stretch * 0.012;
    this.pelvis.position.set(sway * 0.028 + sin * 0.02 * move * (1 - run), lerp(lerp(hipY, 0.17, sit), lerp(0.95, 1.2, smooth(0.3, 2.5, v)) + breath * 0.03, swim), lerp(0, -0.1, sit));
    this.pelvis.rotation.set(lerp(0.02 + run * 0.12 + sprint * 0.14 + this.push + this.squash * 0.4 - air * this.rise * 0.1 - sit * 0.12 + tuck * 0.55, 1.12 * smooth(0.3, 2.5, v) + 0.25, swim), sin * 0.16 * move * (1 - swim), -this.lean + sin * 0.045 * move * (1 - swim) + sway * 0.035);
    this.chest.rotation.set(0.02 + breath * 0.013 * (1 + still) + run * 0.05 - swim * 0.25 - stretch * 0.17 + sit * 0.22 + tuck * 0.5, -sin * 0.32 * move * (1 - swim * 0.5), this.lean * 0.3 - sin * 0.05 * move * (1 - swim) - sway * 0.05);
    const look = Math.sin(T * 0.43) * Math.sin(T * 0.17 + 1) * 0.75 * still; this.head.rotation.set(-this.pelvis.rotation.x * 0.8 - this.chest.rotation.x * 0.75 - stretch * 0.25 + tuck * 0.5 - cos2 * 0.02 * run, sin * 0.16 * move * (1 - swim) + look + clamp(turn * 0.035, -0.4, 0.4), this.lean * 0.6 - look * 0.12);
    const jolt = (cos2 * move * run * 0.6 - this.rise) * 0.16; this.bounceV += ((jolt - this.bounce) * 190 - this.bounceV * 13) * Math.min(dt, 0.03); this.bounce += this.bounceV * Math.min(dt, 0.03); this.hair.rotation.x = this.bounce * 0.55; this.hair.position.y = -this.bounce * 0.02;
    this.blink -= dt; if (this.blink < 0) this.blink = 1.8 + Math.abs(Math.sin(T * 7)) * 3.6; const shut = this.blink < 0.12 || stretch > 0.8; this.lids.visible = shut; this.eyes.position.set(clamp(look * 0.004, -0.003, 0.003), 0, shut ? -0.006 : 0);
    this.lamp.rotation.set(-this.pelvis.rotation.x + sin * 0.35 * move, 0, -this.pelvis.rotation.z + cos2 * 0.12 * move);

    this.pelvis.updateMatrix(); qi.copy(this.pelvis.quaternion).invert(); const spread: [number, number][][] = [];
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, [x, y, z, pt] = goals[i], leg = this.legs[i]; a.set(side * 0.088, -0.03, 0).applyMatrix4(this.pelvis.matrix);
      b.set(x, y + ANKLE + Math.max(0, pt) * 0.1, z); let foot = pt;
      if (air > 0.01) { const up = this.rise, lead = side > 0; k3.set(side * 0.1, HIP - lerp(lead ? 0.6 : 0.76, 0.8, clamp(-up)) + clamp(up) * (lead ? 0.16 : 0), (lead ? 0.3 : -0.3) * (1 - clamp(-up) * 0.45)); k3.lerp(new THREE.Vector3(side * 0.1, 0.62, 0.3), tuck); b.lerp(k3, air); foot = lerp(foot, lerp(lead ? 0.3 : 0.95, 0.1, clamp(-up)), air); }
      if (swim > 0.01) { const kick = Math.sin(T * (5 + v) + i * Math.PI); k3.set(side * 0.1, -0.79, kick * 0.17).applyMatrix4(this.pelvis.matrix); b.lerp(k3, swim); foot = lerp(foot, this.pelvis.rotation.x + 0.9, swim); }
      k3.subVectors(b, a); let d = k3.length(); const most = THIGH + SHIN - 0.004; if (d > most) { b.copy(a).addScaledVector(k3, most / d); d = most; k3.subVectors(b, a); }
      const along = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d), out = Math.sqrt(Math.max(0, THIGH * THIGH - along * along)); k3.divideScalar(d);
      // Point the knee forward and a little out, or up when sitting.
      const knee = leg.knee.set(side * 0.12, sit * 1.4, 1 - sit * 0.3); knee.addScaledVector(k3, -knee.dot(k3)).normalize().multiplyScalar(out).add(a).addScaledVector(k3, along);
      leg.thigh.position.copy(a); leg.thigh.quaternion.setFromUnitVectors(DOWN, k3.subVectors(knee, a).normalize()); const T0 = k3.clone().applyQuaternion(qi), pts: [number, number][] = []; for (let r = 0; r < SKIRT_R; r++) { const l = r / (SKIRT_R - 1) * SKIRT_L / Math.max(0.35, -T0.y); pts.push([side * 0.088 + T0.x * Math.min(l, THIGH), T0.z * Math.min(l, THIGH)]); } spread.push(pts);
      leg.shin.position.copy(knee); leg.shin.quaternion.setFromUnitVectors(DOWN, k3.subVectors(b, knee).normalize()); leg.foot.position.copy(b); leg.foot.quaternion.setFromAxisAngle(k3.set(1, 0, 0), foot).premultiply(q.setFromAxisAngle(k3.set(0, 1, 0), side * 0.14));
      // The arms swing against the legs.
      const arm = this.arms[1 - i], as = -side, swing = Math.sin((ph + i * 0.5) * 6.28318 + Math.PI / 2) * lerp(0.45, 0.95, run) * move; let ax = -swing + 0.05 + run * 0.12, az = as * (0.15 + run * 0.07 + breath * 0.008), ay = 0, fx = -(0.2 + run * 1.2 + sprint * 0.2 + Math.max(0, swing) * 0.4 * move) - breath * 0.02, hz = 0;
      if (stretch > 0) { ax = lerp(ax, -2.85, stretch); az = lerp(az, -as * 0.12, stretch); fx = lerp(fx, -0.35, stretch); } if (hipHand > 0 && as > 0) { ax = lerp(ax, 0.42, hipHand); az = lerp(az, 0.72, hipHand); fx = lerp(fx, -1.5, hipHand); ay = -hipHand * 0.9; }
      if (sit > 0) { ax = lerp(ax, -0.95, sit); az = lerp(az, -as * 0.05, sit); fx = lerp(fx, -0.75, sit); hz = sit * 0.4; }
      const spreadUp = clamp(-this.rise); ax = lerp(ax, lerp(-0.7 + side * 0.5, -0.4, spreadUp), air); az = lerp(az, as * lerp(0.55, 1.25, spreadUp), air); fx = lerp(fx, lerp(-0.8, -0.45, spreadUp), air); ax = lerp(ax, -1.2, tuck); az = lerp(az, as * 0.1, tuck); fx = lerp(fx, -1.6, tuck);
      if (swim > 0.01) { const c = ph * 6.28318, reach = Math.max(0, Math.cos(c)), go = smooth(0.3, 2, v); ax = lerp(ax, lerp(-0.9, lerp(-2.75, -1.3, 0.5 - 0.5 * Math.cos(c)), go), swim); az = lerp(az, as * lerp(0.9 + Math.sin(T * 2.2) * 0.35, lerp(1.15, 0.12, reach), go), swim); fx = lerp(fx, lerp(-0.5, -0.9 * (1 - reach), go), swim); }
      arm.upper.rotation.set(ax, ay, az); arm.fore.rotation.x = fx; arm.hand.rotation.set(clamp(swing * 0.35, -0.3, 0.3) + run * 0.1, 0, -as * hz + as * 0.06);
    }
    this.dress(spread, sit); this.drape(v, p.vy, air, swim, sit, dt); this.root.updateMatrixWorld(); this.lamp.getWorldPosition(this.lampAt);
  }

  /** The skirt wraps round wherever the thighs are, so they never poke through. */
  private dress(legs: [number, number][][], sit: number) {
    const p = this.skirt.attributes.position as THREE.BufferAttribute; for (let r = 0; r < SKIRT_R; r++) { const t = r / (SKIRT_R - 1), base = lerp(0.168, 0.212, t); for (let c = 0; c <= SKIRT_C; c++) { const w = (c / SKIRT_C - 0.5) * 6.28318, dx = Math.sin(w), dz = Math.cos(w); let k = base * Math.hypot(dx, dz * 0.82); for (const l of legs) k = Math.max(k, dx * l[r][0] + dz * l[r][1] + lerp(0.085, 0.108, t)); k += Math.cos(w * 9) * 0.007 * t; p.setXYZ(r * (SKIRT_C + 1) + c, dx * k, 0.03 - t * SKIRT_L * (1 - sit * 0.45), dz * k); } }
    p.needsUpdate = true; this.skirt.computeVertexNormals(); const n = this.skirt.attributes.normal as THREE.BufferAttribute; for (let r = 0; r < SKIRT_R; r++) { const i = r * (SKIRT_C + 1), j = i + SKIRT_C, x = n.getX(i) + n.getX(j), y = n.getY(i) + n.getY(j), z = n.getZ(i) + n.getZ(j), l = Math.hypot(x, y, z) || 1; for (const q0 of [i, j]) n.setXYZ(q0, x / l, y / l, z / l); }
  }

  private drape(v: number, vy: number, air: number, swim: number, sit: number, dt: number) {
    const goal = lerp(0.07 + clamp(v / SPRINT) * 1.05 + air * clamp(-vy / 9, -0.15, 1.1), 0.25, swim); this.flow += (goal - this.flow) * ease(5, dt); const T = this.time, p = this.cloak.attributes.position as THREE.BufferAttribute, lean = this.pelvis.rotation.x + this.chest.rotation.x, l = 0.9 / (ROWS - 1), floor = 0.035 - this.pelvis.position.y - 0.1;
    let y = 0.335, z = -0.15; for (let r = 0; r < ROWS; r++) {
      const t = r / (ROWS - 1), flap = (Math.sin(T * (3.4 + v * 1.05) - t * 6.6) * 0.75 + Math.sin(T * (5.3 + v * 1.4) - t * 10) * 0.25) * (0.03 + this.flow * 0.2) * t; if (r) { const ang = this.flow * (0.5 + t * 0.6) + flap + 0.04 - lean * (1 - swim); y -= Math.cos(ang) * l; z -= Math.sin(ang) * l; const back = -0.17 - smooth(0.25, 0.7, t) * 0.115 * (1 - swim); if (z > back) z = back; if (sit > 0.3 && y < floor) { y = floor; z -= l * 0.7; } }
      for (let c = 0; c < COLS; c++) { const u = c / (COLS - 1) * 2 - 1, wide = lerp(0.205, 0.34, Math.pow(t, 0.75)), fold = Math.cos(u * 11.5) * 0.024 * smooth(0.05, 0.7, t); p.setXYZ(r * COLS + c, u * wide, y - (1 - t) * u * u * 0.045 - Math.abs(u) ** 3 * 0.02 * t, z + u * u * lerp(0.135, 0.1, t) + fold + Math.sin(T * (2.6 + v * 0.8) + u * 2.6 - t * 5) * 0.02 * t * (0.6 + v * 0.3)); }
    }
    p.needsUpdate = true; this.cloak.computeVertexNormals();
  }
}
