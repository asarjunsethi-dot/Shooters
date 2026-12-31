/** Collects simple coloured shapes into one mesh. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Rgb } from './world';

export interface Look { glow?: number; leaf?: number; rx?: number; ry?: number; rz?: number; /** Colour multiplier at the bottom of the shape. */ low?: number }
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), nm = new THREE.Matrix3(), v = new THREE.Vector3();

export class Shapes {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private glow: number[] = []; private leaf: number[] = [];
  /** Everything added is placed inside this frame. */
  frame = new THREE.Matrix4();
  add(g: THREE.BufferGeometry, c: Rgb, x: number, y: number, z: number, o: Look = {}) {
    const s = g.index ? g.toNonIndexed() : g, p = s.attributes.position, n = s.attributes.normal;
    m.compose(at.set(x, y, z), q.setFromEuler(e.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), one).premultiply(this.frame); nm.getNormalMatrix(m);
    s.computeBoundingBox(); const y0 = s.boundingBox!.min.y, h = s.boundingBox!.max.y - y0 || 1, low = o.low ?? 1;
    for (let i = 0; i < p.count; i++) {
      const k = low + (1 - low) * (p.getY(i) - y0) / h;
      v.fromBufferAttribute(p, i).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.col.push(c[0] * k, c[1] * k, c[2] * k); this.glow.push(o.glow ?? 0); this.leaf.push(o.leaf ?? 0);
    }
    return this;
  }
  box(c: Rgb, x: number, y: number, z: number, w: number, h: number, d: number, o: Look & { r?: number } = {}) {
    const r = Math.min(o.r ?? 0.06, w / 2.01, h / 2.01, d / 2.01); return this.add(new RoundedBoxGeometry(w, h, d, 1, r), c, x, y, z, o);
  }
  rod(c: Rgb, x: number, y: number, z: number, top: number, bottom: number, h: number, sides = 12, o: Look = {}) { return this.add(new THREE.CylinderGeometry(top, bottom, h, sides), c, x, y, z, o); }
  /** A turned shape: pairs of radius and height, bottom to top. */
  lathe(c: Rgb, x: number, y: number, z: number, pts: [number, number][], sides = 14, o: Look = {}) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), sides), c, x, y, z, o); }
  ball(c: Rgb, x: number, y: number, z: number, rx: number, ry = rx, rz = rx, detail = 14, o: Look = {}) {
    return this.add(new THREE.SphereGeometry(1, detail, Math.ceil(detail * 0.7)).scale(rx, ry, rz), c, x, y, z, o);
  }
  /** A soft lump of leaves whose light falls as if the whole crown were one ball. */
  crown(c: Rgb, x: number, y: number, z: number, r: number, centre: [number, number, number], detail: number, lump = 0.13, low = 0.42) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); const k = 1 + lump * Math.sin(v.x * 4.1 + x * 3) * Math.sin(v.y * 4.7 + y) * Math.sin(v.z * 4.3 + z * 2) * 1.6;
      p.setXYZ(i, v.x * r * k, v.y * r * k * 0.86, v.z * r * k);
      const nx = v.x + (x + v.x * r - centre[0]) / (r * 2.2), ny = v.y + (y + v.y * r - centre[1]) / (r * 2.2) + 0.25, nz = v.z + (z + v.z * r - centre[2]) / (r * 2.2), l = Math.hypot(nx, ny, nz) || 1; n.setXYZ(i, nx / l, ny / l, nz / l);
    }
    return this.add(g, c, x, y, z, { leaf: 1, low });
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3)); g.setAttribute('aGlow', f(this.glow, 1)); g.setAttribute('aLeaf', f(this.leaf, 1));
    g.computeBoundingSphere(); return g;
  }
}
