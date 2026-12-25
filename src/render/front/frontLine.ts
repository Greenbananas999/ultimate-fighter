/** Who holds what, drawn as two tints and a smooth line between them, from the ownership of the hidden cells. */
import type { World } from "../../sim/front/world";

/** The cells plus one ring outside the map, so the tint runs to the edge of the paper. */
export class FrontLine {
  private x: Float32Array; private y: Float32Array; private from: Int32Array; private tri: Int32Array; private v: Float32Array; private raw: Float32Array;
  constructor(private w: World) {
    const C = w.cols + 2, R = w.rows + 2, hex = w.front.hexKm, tall = hex * Math.sqrt(0.75), tri: number[] = [];
    this.x = new Float32Array(C * R);
    this.y = new Float32Array(C * R);
    this.from = new Int32Array(C * R);
    this.v = new Float32Array(C * R);
    this.raw = new Float32Array(w.n);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
      const k = r * C + c, row = r - 1, odd = Math.abs(row) & 1;
      this.x[k] = w.x[0] + (c - 1 + odd / 2) * hex;
      this.y[k] = w.y[0] + row * tall;
      this.from[k] = Math.max(0, Math.min(w.rows - 1, row)) * w.cols + Math.max(0, Math.min(w.cols - 1, c - 1));
      if (r + 1 < R && c + 1 < C) odd ? tri.push(k, k + 1, k + C + 1, k, k + C + 1, k + C) : tri.push(k, k + 1, k + C, k + 1, k + C + 1, k + C);
    }
    this.tri = Int32Array.from(tri);
  }
  /** Ownership somewhere between two hours. */
  set(a: Int8Array, b: Int8Array, t: number) {
    const { w, raw } = this;
    for (let h = 0; h < w.n; h++) raw[h] = (a[h] * (1 - t) + b[h] * t) * 2 - 1;
    for (let k = 0; k < this.v.length; k++) {
      const h = this.from[k];
      let s = raw[h] * 2.6, n = 2.6;
      for (let d = 0; d < 6; d++) { const o = w.near[h * 6 + d]; if (o >= 0) (s += raw[o]), n++; }
      this.v[k] = s / n;
    }
  }
  /** The ground of one side. */
  area(side: 0 | 1): Path2D {
    const p = new Path2D(), { x, y, v, tri } = this, sign = side ? 1 : -1;
    for (let i = 0; i < tri.length; i += 3) {
      const pts: number[] = [];
      for (let e = 0; e < 3; e++) {
        const a = tri[i + e], b = tri[i + ((e + 1) % 3)], va = v[a] * sign, vb = v[b] * sign;
        if (va >= 0) pts.push(x[a], y[a]);
        if (va >= 0 !== vb >= 0) { const t = va / (va - vb); pts.push(x[a] + (x[b] - x[a]) * t, y[a] + (y[b] - y[a]) * t); }
      }
      if (pts.length < 6) continue;
      p.moveTo(pts[0], pts[1]);
      for (let q = 2; q < pts.length; q += 2) p.lineTo(pts[q], pts[q + 1]);
      p.closePath();
    }
    return p;
  }
  /** The line itself, a little to one side's side of the middle. */
  edge(level: number): Path2D {
    const p = new Path2D(), { x, y, v, tri } = this;
    for (let i = 0; i < tri.length; i += 3) {
      const cut: number[] = [];
      for (let e = 0; e < 3; e++) {
        const a = tri[i + e], b = tri[i + ((e + 1) % 3)], va = v[a] - level, vb = v[b] - level;
        if (va >= 0 !== vb >= 0) { const t = va / (va - vb); cut.push(x[a] + (x[b] - x[a]) * t, y[a] + (y[b] - y[a]) * t); }
      }
      if (cut.length === 4) p.moveTo(cut[0], cut[1]), p.lineTo(cut[2], cut[3]);
    }
    return p;
  }
}
