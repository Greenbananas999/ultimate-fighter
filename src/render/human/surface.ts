/**
 * A small workshop for skin-tight and draped surfaces: cut a mesh cleanly along any line,
 * give its edges thickness, and turn it into something Three.js can hang on the skeleton.
 */
import * as THREE from "three";

/** Which bones move a point, and how much each one counts (adds up to 1). */
export type Hold = [bone: number, share: number][];

export class Surface {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  /** Four bones and four shares per point. */
  bone: number[] = [];
  share: number[] = [];
  tri: number[] = [];
  /** Brightness at each point (soft shadow in creases and under edges) and, for hair only, thickness. */
  tint: number[] = [];

  get count() {
    return this.pos.length / 3;
  }

  point(p: ArrayLike<number>, n: ArrayLike<number>, u: number, v: number, hold: Hold, shade = 1, thick = 1): number {
    this.tint.push(shade, thick);
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(u, v);
    const top = hold.length > 4 ? [...hold].sort((a, b) => b[1] - a[1]).slice(0, 4) : hold;
    let sum = 0;
    for (const h of top) sum += h[1];
    for (let k = 0; k < 4; k++) {
      this.bone.push(top[k]?.[0] ?? 0);
      this.share.push((top[k]?.[1] ?? 0) / (sum || 1));
    }
    return this.count - 1;
  }

  holdOf(i: number): Hold {
    const h: Hold = [];
    for (let k = 0; k < 4; k++) if (this.share[i * 4 + k] > 0) h.push([this.bone[i * 4 + k], this.share[i * 4 + k]]);
    return h;
  }

  /** A new point part-way between two others. */
  private between(a: number, b: number, u: number): number {
    const m = (arr: number[], size: number) => Array.from({ length: size }, (_, k) => arr[a * size + k] + (arr[b * size + k] - arr[a * size + k]) * u);
    const mix = new Map<number, number>();
    for (const [bone, s] of this.holdOf(a)) mix.set(bone, (mix.get(bone) ?? 0) + s * (1 - u));
    for (const [bone, s] of this.holdOf(b)) mix.set(bone, (mix.get(bone) ?? 0) + s * u);
    const n = m(this.nor, 3), len = Math.hypot(n[0], n[1], n[2]) || 1, uv = m(this.uv, 2);
    return this.point(m(this.pos, 3), n.map((x) => x / len), uv[0], uv[1], [...mix], ...(m(this.tint, 2) as [number, number]));
  }

  /** Keep only the part where `field` (one number per point) is above zero, cutting triangles cleanly along the line. */
  clip(field: ArrayLike<number>): this {
    const f = Array.from(field), cut = new Map<number, number>(), out: number[] = [], base = this.count;
    const edge = (a: number, b: number) => {
      const key = Math.min(a, b) * base + Math.max(a, b);
      let v = cut.get(key);
      if (v === undefined) {
        v = this.between(a, b, f[a] / (f[a] - f[b]));
        cut.set(key, v);
      }
      return v;
    };
    for (let t = 0; t < this.tri.length; t += 3) {
      const c = [this.tri[t], this.tri[t + 1], this.tri[t + 2]];
      const inside = c.map((i) => f[i] > 0), n = +inside[0] + +inside[1] + +inside[2];
      if (n === 3) out.push(...c);
      if (n === 0 || n === 3) continue;
      // Turn the triangle so the odd one out comes first.
      const odd = inside.indexOf(n === 1);
      const [a, b, d] = [c[odd], c[(odd + 1) % 3], c[(odd + 2) % 3]], ab = edge(a, b), ad = edge(a, d);
      if (n === 1) out.push(a, ab, ad);
      else out.push(ab, b, d, ab, d, ad);
    }
    this.tri = out;
    return this;
  }

  /** Split every triangle into four, then push each point in or out by `depth(x, y, z)`: folds and creases in cloth. */
  fold(depth: (x: number, y: number, z: number) => number): this {
    const mid = new Map<number, number>(), out: number[] = [], base = this.count;
    const half = (a: number, b: number) => {
      const key = Math.min(a, b) * base + Math.max(a, b);
      let v = mid.get(key);
      if (v === undefined) mid.set(key, (v = this.between(a, b, 0.5)));
      return v;
    };
    for (let t = 0; t < this.tri.length; t += 3) {
      const [a, b, c] = [this.tri[t], this.tri[t + 1], this.tri[t + 2]], ab = half(a, b), bc = half(b, c), ca = half(c, a);
      out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    this.tri = out;
    for (let i = 0; i < this.count; i++) {
      const [x, y, z] = [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]], d = depth(x, y, z);
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.nor[i * 3 + k] * d;
      this.tint[i * 2] *= Math.min(1.08, Math.max(0.5, 1 + d * 45)); // the bottom of a crease is darker
    }
    return this.smoothNormals();
  }

  /** Edges that belong to only one triangle once points in the same place are treated as one. */
  private rims(): [number, number][] {
    const weld = new Map<string, number>(), id: number[] = [];
    for (let i = 0; i < this.count; i++) {
      const key = `${Math.round(this.pos[i * 3] * 5e4)},${Math.round(this.pos[i * 3 + 1] * 5e4)},${Math.round(this.pos[i * 3 + 2] * 5e4)}`;
      let w = weld.get(key);
      if (w === undefined) weld.set(key, (w = i));
      id.push(w);
    }
    const seen = new Map<string, [number, number] | null>();
    for (let t = 0; t < this.tri.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const a = this.tri[t + k], b = this.tri[t + ((k + 1) % 3)], wa = id[a], wb = id[b];
        if (wa === wb) continue;
        const key = wa < wb ? `${wa}_${wb}` : `${wb}_${wa}`;
        seen.set(key, seen.has(key) ? null : [a, b]);
      }
    }
    return [...seen.values()].filter((e): e is [number, number] => e !== null);
  }

  /** Give open edges some thickness: a narrow band turned in towards the body. */
  hem(thick: number): this {
    const inner = new Map<number, [number, number]>();
    const turn = (i: number) => {
      let v = inner.get(i);
      if (!v) {
        const p = this.pos.slice(i * 3, i * 3 + 3), n = this.nor.slice(i * 3, i * 3 + 3), h = this.holdOf(i), u = this.uv[i * 2], w = this.uv[i * 2 + 1];
        v = [this.point(p, n, u, w, h), this.point(p.map((x, k) => x - n[k] * thick), n.map((x) => -x * 0.3), u, w + thick, h, 0.35)];
        inner.set(i, v);
      }
      return v;
    };
    for (const [a, b] of this.rims()) {
      const [a0, a1] = turn(a), [b0, b1] = turn(b);
      this.tri.push(b0, a0, a1, b0, a1, b1);
    }
    return this;
  }

  /** A raised round border (piping, a metal rim, a stitched edge) along open edges for which `where` is true. */
  piping(radius: number, where: (x: number, y: number, z: number) => boolean = () => true): Surface {
    const out = new Surface();
    const ring = 6, at = (i: number) => new THREE.Vector3().fromArray(this.pos, i * 3), nr = (i: number) => new THREE.Vector3().fromArray(this.nor, i * 3);
    for (const [a, b] of this.rims()) {
      const pa = at(a), pb = at(b);
      if (!where((pa.x + pb.x) / 2, (pa.y + pb.y) / 2, (pa.z + pb.z) / 2)) continue;
      const dir = pb.clone().sub(pa).normalize();
      const rows = [a, b].map((i, e) => {
        const n = nr(i), side = new THREE.Vector3().crossVectors(dir, n).normalize(), up = new THREE.Vector3().crossVectors(side, dir);
        const c = (e ? pb : pa).clone().addScaledVector(dir, (e ? 1 : -1) * radius * 0.25);
        return Array.from({ length: ring + 1 }, (_, k) => {
          const t = (k / ring) * Math.PI * 2, d = side.clone().multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t));
          return out.point(c.clone().addScaledVector(d, radius).toArray(), d.toArray(), e * pa.distanceTo(pb) * 10, k / ring, this.holdOf(i));
        });
      });
      for (let k = 0; k < ring; k++) out.tri.push(rows[0][k], rows[0][k + 1], rows[1][k + 1], rows[0][k], rows[1][k + 1], rows[1][k]);
    }
    return out;
  }

  append(other: Surface): this {
    const base = this.count;
    const push = (to: number[], from: number[]) => {
      for (const x of from) to.push(x);
    };
    push(this.pos, other.pos);
    push(this.nor, other.nor);
    push(this.uv, other.uv);
    push(this.tint, other.tint);
    push(this.bone, other.bone);
    push(this.share, other.share);
    for (const t of other.tri) this.tri.push(t + base);
    return this;
  }

  /** Every point carried by the same bones (for stiff armour). */
  stiffen(hold: Hold): this {
    for (let i = 0; i < this.count; i++) for (let k = 0; k < 4; k++) {
      this.bone[i * 4 + k] = hold[k]?.[0] ?? 0;
      this.share[i * 4 + k] = hold[k]?.[1] ?? 0;
    }
    return this;
  }

  geometry(): THREE.BufferGeometry {
    // Drop points no triangle uses any more.
    const slot = new Int32Array(this.count).fill(-1);
    let n = 0;
    const index = this.tri.map((i) => (slot[i] < 0 ? (slot[i] = n++) : slot[i]));
    const pack = (from: number[], size: number, out: Float32Array | Uint16Array) => {
      for (let i = 0; i < slot.length; i++) if (slot[i] >= 0) for (let k = 0; k < size; k++) out[slot[i] * size + k] = from[i * size + k];
      return new THREE.BufferAttribute(out, size);
    };
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", pack(this.pos, 3, new Float32Array(n * 3)));
    g.setAttribute("normal", pack(this.nor, 3, new Float32Array(n * 3)));
    g.setAttribute("uv", pack(this.uv, 2, new Float32Array(n * 2)));
    g.setAttribute("skinIndex", pack(this.bone, 4, new Uint16Array(n * 4)));
    g.setAttribute("skinWeight", pack(this.share, 4, new Float32Array(n * 4)));
    const c = new Float32Array(n * 4), t = this.tint;
    for (let i = 0; i < slot.length; i++) if (slot[i] >= 0) c.set([t[i * 2], t[i * 2], t[i * 2], t[i * 2 + 1]], slot[i] * 4);
    g.setAttribute("color", new THREE.BufferAttribute(c, 4));
    g.setIndex(index);
    return g;
  }

  /** Work out fresh surface directions from the triangles (points in the same place share one). */
  smoothNormals(): this {
    const weld = new Map<string, number>(), id: number[] = [], sum: number[] = [];
    for (let i = 0; i < this.count; i++) {
      const key = `${Math.round(this.pos[i * 3] * 5e4)},${Math.round(this.pos[i * 3 + 1] * 5e4)},${Math.round(this.pos[i * 3 + 2] * 5e4)}`;
      let w = weld.get(key);
      if (w === undefined) {
        weld.set(key, (w = sum.length / 3));
        sum.push(0, 0, 0);
      }
      id.push(w);
    }
    const p = this.pos;
    for (let t = 0; t < this.tri.length; t += 3) {
      const [a, b, c] = [this.tri[t] * 3, this.tri[t + 1] * 3, this.tri[t + 2] * 3];
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) sum[id[this.tri[t + k]] * 3 + d] += n[d];
    }
    for (let i = 0; i < this.count; i++) {
      const s = id[i] * 3, len = Math.hypot(sum[s], sum[s + 1], sum[s + 2]);
      if (len > 0) for (let d = 0; d < 3; d++) this.nor[i * 3 + d] = sum[s + d] / len;
    }
    return this;
  }
}
