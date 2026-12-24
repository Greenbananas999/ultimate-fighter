/** Soft things: tunics, robes, trousers, belts, boots, sandals, leg wraps, strips of leather, cloaks and pelts. */
import * as THREE from "three";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import { eachSide } from "./tailor";

const smooth = THREE.MathUtils.smoothstep;
/** Deterministic wobble for ragged edges and uneven folds. */
export const wobble = (x: number, seed = 0) => Math.sin(x * 12.9 + seed * 4.1) * 0.5 + Math.sin(x * 31.7 + seed * 2.3) * 0.3 + Math.sin(x * 71.3 + seed) * 0.2;

export interface TunicOptions {
  color: string;
  trim?: string | null;
  /** Sleeve length from the shoulder joint (0 = sleeveless). */
  sleeve: number;
  /** How far below the belt the hem hangs. */
  drop: number;
  kind?: "wool" | "linen" | "silk";
  loose?: number;
  pleats?: number;
  scoop?: number;
  off?: number;
  /** Leave out the skirt (when something else hangs there). */
  top?: boolean;
  stuff?: Stuff;
}
/** A shirt or tunic, belted at the waist. */
export function tunic(k: Kit, o: TunicOptions) {
  const y = k.t.y, stuff = o.stuff ?? M.cloth(o.color, o.kind ?? "wool"), loose = o.loose ?? 0.012, off = o.off ?? 0.008;
  const arm = k.t.along.arm;
  const cut = { neck: 0.012, scoop: o.scoop ?? 0.015, bottom: y.belt - 0.05, ...(o.sleeve > 0 ? { sleeve: o.sleeve } : { armhole: -0.012 }) };
  // Loose over the belt and at the cuffs, closer at the shoulders.
  const fall = (i: number, x: number, h: number) => {
    const t = k.t.arm.R[i] > 0.4 ? arm.R[i] : k.t.arm.L[i] > 0.4 ? arm.L[i] : -1;
    if (t >= 0) return off + loose * smooth(t, 0.02, 0.2) + wobble(t * 3 + x, 2) * loose * 0.22;
    return off + loose * 0.9 * Math.exp(-(((h - y.belt - 0.06) / 0.05) ** 2)) + Math.max(0, wobble(x * 2.2 + h * 1.3, 5)) * loose * 0.35;
  };
  const field = k.t.pattern(cut), collar = o.trim ? k.t.shellOf(field, { off: fall, smooth: 5 }) : null;
  k.wear("tunic", cut, stuff, { off: fall, smooth: 5, hem: 0.006 });
  if (o.trim && collar) {
    const edge = M.cloth(o.trim, "silk");
    if (o.sleeve > 0) k.wear("cuffs", { parts: ["arms"], sleeve: o.sleeve + 0.002, sleeveFrom: o.sleeve - 0.022 }, edge, { off: (i, x, h) => fall(i, x, h) + 0.0025, smooth: 5, hem: 0.004, see: true });
    k.add("collar", collar.piping(0.0045, (_x, h) => h > y.neck - 0.06), edge);
  }
  if (!o.top) {
    hem(k, stuff, y.belt, y.belt - o.drop, { off: off + 0.006, pleats: o.pleats ?? 13, depth: 0.014, flare: 0.05 }, o.trim);
  }
}
/** The skirt of a tunic, with an optional coloured border. */
export function hem(k: Kit, stuff: Stuff, top: number, bottom: number, o: { off: number; pleats?: number; depth?: number; flare?: number; from?: number; to?: number; rows?: number }, trim?: string | null) {
  stuff.mat.side = THREE.DoubleSide;
  k.hang("skirt", stuff, { top, bottom, rows: 12, cols: 96, hem: 0.005, ...o });
  if (!trim) return;
  // The border repeats the last stretch of the same skirt, a hair further out.
  const full = k.t.skirt({ top, bottom, rows: 12, cols: 96, tile: 0.32, ...o, off: o.off + 0.0025 }), y = Array.from({ length: full.count }, (_, i) => bottom + 0.035 - full.pos[i * 3 + 1]);
  k.add("skirt-border", full.clip(y), M.cloth(trim, "silk", true));
}

/** Trousers. `loose` puffs them out; `end` is how far down the leg they go (default: the ankle). */
export function trousers(k: Kit, stuff: Stuff, o: { loose?: number; end?: number; off?: number; gather?: number } = {}) {
  const { leg, thigh } = k.t.length, loose = o.loose ?? 0.012, end = o.end ?? leg + 0.02, L = k.t.along.leg;
  k.wear("trousers", { parts: ["torso", "legs"], top: k.t.y.belt + 0.04, leg: end }, stuff, {
    smooth: loose > 0.03 ? 14 : 7,
    hem: 0.005,
    off: (i, x, h) => {
      const t = k.t.leg.R[i] > 0.4 ? L.R[i] : k.t.leg.L[i] > 0.4 ? L.L[i] : 0;
      const puff = smooth(t, 0.02, 0.2) * (o.gather ? 1 - smooth(t, o.gather - 0.1, o.gather) : 1);
      return (o.off ?? 0.008) + loose * puff + (wobble(h * 3 + x * 2, 3) * 0.2 + 0.1 * Math.sin((t - thigh) * 70) * Math.exp(-(((t - thigh) / 0.09) ** 2))) * loose;
    },
  });
}

/** Strips of cloth wound round the lower leg (or forearm). */
export function wraps(k: Kit, color: string, where: "legs" | "arms", from: number, to: number) {
  const along = where === "legs" ? k.t.along.leg : k.t.along.arm, stuff = M.cloth(color, "linen");
  const cut = where === "legs" ? { parts: ["legs" as const], legFrom: from, leg: to } : { parts: ["arms" as const], sleeveFrom: from, sleeve: to };
  k.wear("wraps", cut, stuff, {
    smooth: 3,
    hem: 0.004,
    off: (i, x, _h, z) => {
      const s = x > 0 ? "L" : "R", t = along[s][i], turn = Math.atan2(z, x) / (Math.PI * 2);
      const w = (t / 0.052 + turn + 4) % 1; // each turn overlaps the last like roof tiles
      return 0.009 + w * 0.006;
    },
  });
  if (where === "legs") {
    const cord = M.leather("#4a3320");
    for (const at of [from + 0.02, to - 0.03]) k.wear("garter", { parts: ["legs"], legFrom: at, leg: at + 0.018 }, cord, { off: 0.017, smooth: 3, hem: 0.006, see: true });
  }
}

/** A belt with a buckle. Heights are relative to the waist line. */
export function belt(k: Kit, color: string, o: { width?: number; off?: number; at?: number; buckle?: string | null } = {}) {
  const w = o.width ?? 0.045, y = k.t.y.belt + (o.at ?? 0), off = o.off ?? 0.024;
  k.wear("belt", { parts: ["torso", "legs"], bottom: y - w / 2, top: y + w / 2 }, M.leather(color), { off, smooth: 9, hem: 0.006, hold: k.bone("hips"), see: true });
  if (o.buckle) {
    const g = k.t.girth(y), z = g.cz + g.r[0] + off + 0.003, m = M.metal(o.buckle, 0.7);
    k.stud("hips", new THREE.TorusGeometry(w * 0.52, 0.0045, 6, 4, Math.PI * 2).rotateZ(Math.PI / 4).scale(1.15, 0.95, 1), m, 0, y, z);
    k.stud("hips", new THREE.BoxGeometry(w * 0.9, 0.005, 0.006), m, 0.004, y, z + 0.002);
  }
}

/** A cloth sash in the fighter's side colour, knotted at the hip, so you can always tell the two men apart. */
export function sash(k: Kit, off = 0.028, at = 0.03) {
  const c = new THREE.Color(k.sideColor).lerp(new THREE.Color("#5a4a30"), 0.3), stuff = M.cloth(`#${c.getHexString()}`, "silk", true);
  stuff.mat.emissive.copy(c).multiplyScalar(0.1);
  const y = k.t.y.belt + at, hold = k.bone("hips");
  k.wear("sash", { parts: ["torso", "legs"], bottom: y - 0.021, top: y + 0.021 }, stuff, { off: (_i, x, h, z) => off + Math.sin(h * 260 + Math.atan2(x, z) * 2) * 0.0025, smooth: 9, hem: 0.006, hold, see: true });
  const g = k.t.girth(y), a = 0.62, r = g.r[Math.round((a / (Math.PI * 2)) * 72)] + off;
  k.stud("hips", new THREE.SphereGeometry(0.021, 10, 8).scale(1.15, 1, 0.75), stuff, Math.sin(a) * r, y, g.cz + Math.cos(a) * r, [0, a, 0.3]);
  for (const [d, len] of [[-0.05, 0.27], [0.07, 0.2]]) k.hang("sash-tail", stuff, { top: y - 0.005, bottom: y - len, from: a + d - 0.09, to: a + d + 0.09, cols: 4, rows: 8, off: off + 0.012, flare: 0.02, hem: 0.002, tile: 0.3 });
}

/** Leather strips hanging from the waist (or the shoulders) with metal ends. */
export function strips(k: Kit, color: string, tip: string | null, o: { length: number; count?: number; off?: number; layers?: number; top?: number; from?: number; to?: number; gap?: number; round?: boolean }) {
  const n = o.count ?? 22, stuff = M.leather(color, true), metal = tip ? M.metal(tip, 0.7) : null, top = k.t.y.belt + (o.top ?? 0);
  const from = o.from ?? 0, to = o.to ?? Math.PI * 2, w = ((to - from) / n) * (1 - (o.gap ?? 0.12));
  for (let layer = 0; layer < (o.layers ?? 1); layer++) for (let i = 0; i < n; i++) {
    const a = from + ((i + (layer ? 0 : 0.5)) / n) * (to - from), len = o.length * (layer ? 0.62 : 1), off = (o.off ?? 0.02) + layer * 0.008 + (i % 2) * 0.002;
    const s = k.t.skirt({ top, bottom: top - len, from: a - w / 2, to: a + w / 2, cols: 3, rows: 7, off, flare: 0.045, tile: 0.22, hem: 0.004 });
    k.add("strips", s, stuff);
    if (metal) k.add("strip-ends", k.t.skirt({ top: top - len + 0.028, bottom: top - len - 0.004, from: a - w * 0.46, to: a + w * 0.46, cols: 2, rows: 1, off: off + 0.003 + 0.045 * (1 - 0.03 / len), tile: 0.35, hem: 0.006 }), metal);
  }
}
/** Short strips over the top of each arm, below a cuirass. */
export function shoulderStrips(k: Kit, color: string, tip: string | null) {
  const stuff = M.leather(color, true), metal = tip ? M.metal(tip, 0.7) : null;
  eachSide((s) => {
    const o = k.body.at(`upper.${s}`), axis = k.body.at(`fore.${s}`).clone().sub(o).normalize(), front = new THREE.Vector3(0, 0, 1).addScaledVector(axis, -axis.z).normalize(), up = new THREE.Vector3().crossVectors(axis, front);
    const angle = (i: number) => {
      const p = new THREE.Vector3().fromArray(k.body.pos, i * 3).sub(o);
      return Math.atan2(p.dot(up), p.dot(front));
    };
    const n = 13;
    for (let layer = 0; layer < 1; layer++) for (const [from, to, stuffy, off] of [[-0.03, 0.135, stuff, 0.02], [0.118, 0.137, metal, 0.0235]] as const) {
      if (!stuffy) continue;
      const parts = [s === "R" ? "armR" : "armL", "torso"] as ("armR" | "armL" | "torso")[];
      k.wear("shoulder-strips", { parts, sleeve: to, armhole: 9, also: (i, x, y) => (Math.sign(x) !== (s === "R" ? -1 : 1) ? -1 : Math.min(k.t.along.arm[s][i] - from, y - o.y + 0.13, 0.4 - Math.abs((((angle(i) / (Math.PI * 2)) * n + n) % 1) - 0.5)) * 0.06) }, stuffy, { off: (i) => off + 0.02 * smooth(k.t.along.arm[s][i], 0, 0.13), smooth: 5, hem: 0.004, see: true });
    }
  });
}

/** Leather soles and straps. `high` winds the straps up the shin. */
export function sandals(k: Kit, color = "#5a3d24", high = 0) {
  const L = M.leather(color), y = k.t.y;
  const foot = { parts: ["legs" as const] };
  k.wear("soles", { ...foot, also: (_i, _x, h) => 0.016 - h }, M.leather("#2f2116"), { off: 0.007, smooth: 5, hem: 0.004, see: true });
  const ankleZ = k.body.at("foot.L").z, toeZ = k.body.at("toe.L").z;
  const bands: ((h: number, z: number) => number)[] = [
    (h, z) => 0.0085 - Math.abs(z - (toeZ - 0.012) + (h - 0.03) * 0.4),
    (h, z) => 0.0075 - Math.abs(z - (toeZ * 0.55 + ankleZ * 0.45) + (h - 0.03) * 0.55),
    (h, z) => 0.0075 - Math.abs(z - (toeZ * 0.3 + ankleZ * 0.7) - 0.01 + (h - 0.05) * 0.7),
    (h) => 0.009 - Math.abs(h - y.ankle - 0.022),
    (h, z) => (z > ankleZ ? -1 : 0.007 - Math.abs(z - ankleZ + 0.012 + (h - 0.03) * 0.2)),
  ];
  for (let q = 0; q < high; q++) bands.push((h) => 0.007 - Math.abs(h - y.ankle - 0.07 - q * 0.05));
  for (const b of bands) k.wear("straps", { ...foot, also: (_i, _x, h, z) => (h > 0.012 ? b(h, z) : -1) }, L, { off: 0.004, smooth: 2, hem: 0.003, see: true });
  if (high) k.wear("strap-lattice", { ...foot, also: (_i, x, h, z) => {
    const s = x > 0 ? "L" : "R", c = k.body.at(`shin.${s}`), a = Math.atan2(x - c.x, z - c.z + 0.03);
    return h < y.ankle + 0.03 || h > y.ankle + 0.04 + high * 0.05 ? -1 : 0.0055 - 0.03 * Math.abs(Math.sin((h - y.ankle) * 31 + a)) * 1.2;
  } }, L, { off: 0.0035, smooth: 2, hem: 0.003, see: true });
}

/** Shoes or boots; `height` is how far up the shin from the ankle. */
export function boots(k: Kit, color: string, height: number, o: { cuff?: string | null; loose?: number; toe?: number } = {}) {
  const len = k.t.length.leg, L = k.t.along.leg, toeZ = k.body.at("toe.L").z;
  const shape = (i: number, x: number, _h: number, z: number) => {
    const t = (x > 0 ? L.L : L.R)[i];
    return 0.009 + (o.loose ?? 0.006) * (1 - smooth(t, len - 0.02, len + 0.04)) + (o.toe ?? 0) * smooth(z, toeZ, toeZ + 0.06);
  };
  k.wear("boots", { parts: ["legs"], legFrom: len - height }, M.leather(color), { off: shape, smooth: 12, hem: 0.005 });
  k.wear("soles", { parts: ["legs"], legFrom: len - 0.1, also: (_i, _x, h) => 0.013 - h }, M.leather("#1f1610"), { off: 0.013, smooth: 12, hem: 0.004, see: true });
  if (o.cuff) k.wear("boot-cuff", { parts: ["legs"], legFrom: len - height - 0.004, leg: len - height + 0.045 }, M.leather(o.cuff), { off: (i, x, h, z) => shape(i, x, h, z) + 0.007, smooth: 12, hem: 0.006, see: true });
}

/** A leather or cloth forearm guard. */
export function bracers(k: Kit, color: string, o: { metal?: boolean; from?: number; studs?: string } = {}) {
  const { upper, arm } = k.t.length, from = o.from ?? upper + 0.07, stuff = o.metal ? M.metal(color, 0.65) : M.leather(color);
  k.wear("bracers", { parts: ["arms"], sleeveFrom: from, sleeve: arm - 0.012 }, stuff, { off: 0.008, smooth: 5, hem: 0.004 });
  const lace = M.leather("#22170f");
  for (const at of [from + 0.02, arm - 0.035]) k.wear("bracer-strap", { parts: ["arms"], sleeveFrom: at, sleeve: at + 0.012 }, o.metal ? M.metal(color, 0.8) : lace, { off: 0.0115, smooth: 5, hem: 0.003, see: true });
}

/** A cloak from the shoulders. Returns the function that makes it stream and ripple. */
export function cloak(k: Kit, color: string, trim: string | null, o: { length?: number } = {}) {
  const COLS = 26, ROWS = 20, y = k.t.y, len = o.length ?? y.neck - 0.28, stuff = M.cloth(color, "wool", true);
  const chest = k.bone("chest"), half = Math.abs(k.body.at("upper.L").x) + 0.035, backZ = k.body.at("neck").z;
  // Rest shape: gathered round the neck and over the shoulders, then falling in folds down the back.
  const p = k.body.pos, n = k.t.n;
  const backAt = (x: number, h: number) => {
    let z = 0;
    for (let i = 0; i < n; i++) if (Math.abs(p[i * 3] - x) < 0.035 && Math.abs(p[i * 3 + 1] - h) < 0.035 && k.t.arm.R[i] + k.t.arm.L[i] < 0.6) z = Math.min(z, p[i * 3 + 2]);
    return z;
  };
  const topOf: number[][] = [];
  for (let c = 0; c <= COLS; c++) {
    const u = (c / COLS) * 2 - 1, x = u * half * 0.98, h = y.neck + 0.005 - Math.abs(u) ** 1.6 * 0.055;
    topOf.push([x, h, Math.min(backZ - 0.03, backAt(x, h - 0.05)) - 0.035 + Math.abs(u) ** 3 * 0.045]);
  }
  const at = (u: number, v: number): [number, number, number] => {
    const c = Math.round(u * COLS), t = topOf[c];
    return [t[0] * (1 + v * 0.35), t[1] - v * len, t[2] - 0.02 * v];
  };
  const s = k.sheet(COLS, ROWS, at, chest, len, stuff.size);
  const g = s.geometry(), pos = g.attributes.position as THREE.BufferAttribute;
  k.pieces.push({ name: "cloak", geometry: g, material: stuff.mat });
  // Where the cloak goes over the shoulders it is a fitted yoke.
  k.wear("cloak-yoke", { neck: 0.03, scoop: 0.05, sleeve: 0.045, also: (_i, _x, h, z) => Math.min(h - (y.shoulder - 0.05) - Math.max(0, z - backZ) * 0.9, 0.2) }, stuff, { off: 0.034, smooth: 9, hem: 0.008, see: true });
  const pin = M.metal(trim ?? "#c9a24a", 0.8);
  eachSide((_s, sign) => k.stud("chest", new THREE.CylinderGeometry(0.021, 0.024, 0.009, 18).rotateX(Math.PI / 2), pin, sign * 0.115, y.neck - 0.062, k.body.at("clavicle.L").z + 0.062, [-0.5, 0, 0]));
  return (swing: number, time: number) => {
    for (let c = 0; c <= COLS; c++) {
      const u = (c / COLS) * 2 - 1, [x0, y0, z0] = topOf[c];
      let py = y0, pz = z0;
      for (let r = 0; r <= ROWS; r++) {
        const v = r / ROWS, fold = Math.sin(u * 13 + Math.sin(u * 5) * 1.3) * 0.026 * smooth(v, 0, 0.45) * (1 + v * 0.5);
        const ripple = Math.sin(v * 7 - time * 5 + u * 2.2) * 0.02 * v * Math.min(1, swing * 2.2);
        pos.setXYZ(r * (COLS + 1) + c, x0 * (1 + v * 0.38 + swing * 0.12 * v), py, pz - fold - ripple - Math.cos(u * 1.5) * 0.02 * v);
        const a = Math.max(-0.1, swing * (0.35 + 0.9 * v));
        py -= (len / ROWS) * Math.cos(a);
        pz -= (len / ROWS) * Math.sin(a);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
  };
}
