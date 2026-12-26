/** Soft things: tunics, robes, trousers, belts, boots, sandals, leg wraps, strips of leather, cloaks and pelts. */
import * as THREE from "three";
import type { Side } from "./body";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import type { Hold } from "./surface";
import { eachSide, type Cut } from "./tailor";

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
  /** How far the hem stands out. */
  flare?: number;
  pleats?: number;
  /** How deep the pleats are. */
  depth?: number;
  scoop?: number;
  off?: number;
  /** Leave out the skirt (when something else hangs there). */
  top?: boolean;
  /** Where stiff armour covers it: the cloth stops just inside the edge, so it can't push through. */
  under?: Cut;
  stuff?: Stuff;
}
/** A shirt or tunic, belted at the waist. */
export function tunic(k: Kit, o: TunicOptions) {
  const y = k.t.y, stuff = o.stuff ?? M.cloth(o.color, o.kind ?? "wool"), loose = o.loose ?? 0.012, off = o.off ?? 0.008;
  const arm = k.t.along.arm;
  const plate = o.under ? k.t.pattern(o.under) : null;
  const cut: Cut = { neck: 0.012, scoop: o.scoop ?? 0.015, bottom: y.belt - 0.05, ...(plate ? { also: (i) => 0.012 - plate[i] } : {}), ...(o.sleeve > 0 ? { sleeve: o.sleeve } : { armhole: -0.012 }) };
  // Loose over the belt and at the cuffs, closer at the shoulders.
  const fall = (i: number, x: number, h: number) => {
    const t = k.t.arm.R[i] > 0.4 ? arm.R[i] : k.t.arm.L[i] > 0.4 ? arm.L[i] : -1;
    if (t >= 0) return off + loose * smooth(t, 0.02, 0.2) + wobble(t * 3 + x, 2) * loose * 0.22;
    return off + loose * 0.9 * Math.exp(-(((h - y.belt - 0.06) / 0.05) ** 2)) + Math.max(0, wobble(x * 2.2 + h * 1.3, 5)) * loose * 0.35;
  };
  if (plate) k.covers.push(k.t.pattern({ ...cut, also: undefined }));
  const field = k.t.pattern(cut), collar = o.trim ? k.t.shellOf(field, { off: fall, smooth: 9 }) : null;
  k.wear("tunic", cut, stuff, { off: fall, smooth: 9, hem: 0.006, folds: k.t.creases(0.0022 + loose * 0.14) });
  if (o.trim && collar) {
    const edge = M.cloth(o.trim, "silk");
    if (o.sleeve > 0) k.wear("cuffs", { parts: ["arms"], sleeve: o.sleeve + 0.002, sleeveFrom: o.sleeve - 0.022 }, edge, { off: (i, x, h) => fall(i, x, h) + 0.0035, smooth: 9, hem: 0.004, folds: k.t.creases(0.0022 + loose * 0.14), see: true });
    k.add("collar", collar.piping(0.0045, (_x, h) => h > y.neck - 0.06), edge);
  }
  if (!o.top) {
    hem(k, stuff, y.belt, y.belt - o.drop, { off: off + 0.006, pleats: o.pleats ?? 13, depth: o.depth ?? 0.014, flare: o.flare ?? 0.05 }, o.trim);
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
  const { leg, thigh } = k.t.length, loose = o.loose ?? 0.02, end = o.end ?? leg + 0.02, L = k.t.along.leg;
  // A close layer beneath closes the gap that shows at the crotch when he strides.
  if (k.under < k.t.y.belt) k.wear("trousers", { parts: ["torso", "legs"], top: Math.min(k.t.y.belt - 0.1, k.under + 0.17), leg: 0.32, also: (_i, x) => 0.065 - Math.abs(x) }, stuff, { off: 0.0035, smooth: 4, see: true });
  // Under a tunic only the part that shows is made.
  k.wear("trousers", { parts: ["torso", "legs"], top: Math.min(k.t.y.belt + 0.04, k.under + (loose > 0.03 ? 0.07 : 0.09)), leg: end }, stuff, {
    smooth: 22,
    hem: 0.005,
    folds: loose > 0.005 ? k.t.creases(0.002 + loose * 0.13) : undefined,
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
    const cord = M.leather("#4a3320", true), knee = k.t.length.thigh;
    eachSide((s) => k.onLimb("garter", "shin", s, cord, { from: from - knee - 0.004, to: from - knee + 0.016, a0: -Math.PI, a1: Math.PI, cols: 40, rows: 2, off: () => 0.0205, hold: k.bone(`shin.${s}`), hem: 0.006 }));
  }
}

/** A belt with a buckle. Heights are relative to the waist line. */
export function belt(k: Kit, color: string, o: { width?: number; off?: number; at?: number; buckle?: string | null; lip?: number } = {}) {
  const w = o.width ?? 0.045, y = k.t.y.belt + (o.at ?? 0), off = o.off ?? 0.024;
  k.band("belt", M.leather(color), { bottom: y - w / 2, top: y + w / 2, off, lip: o.lip, hem: 0.006, hold: k.bone("hips"), rows: 2 });
  if (o.buckle) {
    const g = k.t.girth(y), z = g.cz + g.r[0] + off + 0.003, m = M.metal(o.buckle, 0.7);
    k.stud("hips", new THREE.TorusGeometry(w * 0.52, 0.0045, 6, 4, Math.PI * 2).rotateZ(Math.PI / 4).scale(1.15, 0.95, 1), m, 0, y, z);
    k.stud("hips", new THREE.BoxGeometry(w * 0.9, 0.005, 0.006), m, 0.004, y, z + 0.002);
  }
}

/** The same hue as his health bar, but dyed cloth rather than neon. */
export function sashCloth(k: Kit): Stuff {
  const hue = { h: 0, s: 0, l: 0 };
  new THREE.Color(k.sideColor).getHSL(hue, THREE.SRGBColorSpace);
  return M.cloth(`#${new THREE.Color().setHSL(hue.h, 0.55, 0.33, THREE.SRGBColorSpace).getHexString()}`, "silk", true);
}
/** A cloth sash in the fighter's side colour, knotted at the hip, so you can always tell the two men apart. */
export function sash(k: Kit, off = 0.028, at = 0.03, tails = true) {
  const side = k.look.shield === "none" ? 1 : -1; // knotted on the side away from the shield
  const stuff = sashCloth(k);
  const y = k.t.y.belt + at, hold = k.bone("hips");
  k.band("sash", stuff, { bottom: y - 0.021, top: y + 0.021, off, hem: 0.006, hold, rows: 10, wave: (a, v) => 0.004 * Math.sin(v * Math.PI) + 0.0022 * Math.sin(v * 17 + Math.sin(a * 2 + 0.6) * 2.4) });
  const g = k.t.girth(y), a = side * 0.62, r = g.r[Math.round((((a / (Math.PI * 2)) + 1) % 1) * 72) % 72] + off;
  k.stud("hips", new THREE.SphereGeometry(0.021, 10, 8).scale(1.15, 1, 0.75), stuff, Math.sin(a) * r, y, g.cz + Math.cos(a) * r, [0, a, 0.3]);
  if (tails) for (const [d, len] of [[-0.05, 0.27], [0.07, 0.2]]) k.hang("sash-tail", stuff, { top: y - 0.005, bottom: y - len, from: a + d - 0.09, to: a + d + 0.09, cols: 4, rows: 8, off: off + 0.022, flare: 0.075, hem: 0.002, tile: 0.3 });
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
export function shoulderStrips(k: Kit, color: string, tip: string | null, o: { length?: number } = {}) {
  const stuff = M.leather(color, true), metal = tip ? M.metal(tip, 0.7, true) : null, n = 11, len = o.length ?? 0.125, w = 3.5 / n;
  eachSide((s) => {
    const hold: Hold = [[k.t.bone(`shoulder.${s}`), 0.45], [k.t.bone(`upper.${s}`), 0.55]];
    for (let layer = 0; layer < 2; layer++) for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2 + (layer ? 0.5 : 0)) * w, to = 0.02 + len * (layer ? 0.62 : 1), off = (v: number) => 0.013 + layer * 0.005 + (i % 2) * 0.0015 + 0.026 * v;
      k.onLimb("shoulder-strips", "shoulder", s, stuff, { from: -0.04, to, a0: a - w * 0.45, a1: a + w * 0.45, off, cols: 3, rows: 6, hold, hem: 0.004 });
      if (metal) k.onLimb("strip-ends", "shoulder", s, metal, { from: to - 0.02, to: to + 0.003, a0: a - w * 0.47, a1: a + w * 0.47, off: () => off(0.95) + 0.0025, cols: 2, rows: 1, hold, hem: 0.005 });
    }
  });
}

/** Leather soles and straps. `high` winds the straps up the shin. */
export function sandals(k: Kit, color = "#5a3d24", high = 0) {
  const L = M.leather(color, true), y = k.t.y;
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
  // Laces crossing up the shin.
  if (high) eachSide((side) => {
    const long = k.t.length.leg - k.t.length.thigh, up = 0.05 * high + 0.05;
    for (const way of [-1, 1]) for (const start of [0, Math.PI]) k.onLimb("laces", "shin", side, L, { from: long - 0.012, to: long - up, a0: -0.1, a1: 0.1, cols: 2, rows: 24, turn: (v) => start + way * v * Math.PI * 1.5, off: () => 0.0075 + (way + 1) * 0.0008, hold: k.bone(`shin.${side}`), hem: 0.003 });
    k.onLimb("laces", "shin", side, L, { from: long - up - 0.012, to: long - up + 0.002, a0: -Math.PI, a1: Math.PI, cols: 36, rows: 1, off: () => 0.0085, hold: k.bone(`shin.${side}`), hem: 0.004 });
  });
}

/**
 * A shoe built round the foot from heel to toe, so no toes show through. `long` adds length at the toe, `point` (0 to 1)
 * narrows it, `rise` curls it up, `lames` cuts it into overlapping steel plates.
 */
export function shoe(k: Kit, s: Side, stuff: Stuff, o: { pad?: number; long?: number; point?: number; rise?: number; lames?: number; sole?: boolean } = {}) {
  const ankle = k.body.at(`foot.${s}`), F = k.body.at(`toe.${s}`).clone().sub(ankle).setY(0).normalize(), S = new THREE.Vector3(F.z, 0, -F.x), p = new THREE.Vector3(), pad = o.pad ?? 0.006;
  // Measure the foot in slices one centimetre thick.
  const N = 34, u0 = -0.09, lo = new Array<number>(N).fill(9), hi = new Array<number>(N).fill(-9), top = new Array<number>(N).fill(0);
  let heel = 9, toe = -9;
  for (let i = 0; i < k.t.n; i++) {
    if (k.t.leg[s][i] < 0.5 || k.body.pos[i * 3 + 1] > ankle.y + 0.012) continue;
    p.fromArray(k.body.pos, i * 3).sub(ankle);
    const u = p.dot(F), w = p.dot(S), q = Math.max(0, Math.min(N - 1, Math.round((u - u0) / 0.01)));
    heel = Math.min(heel, u);
    toe = Math.max(toe, u);
    lo[q] = Math.min(lo[q], w);
    hi[q] = Math.max(hi[q], w);
    top[q] = Math.max(top[q], k.body.pos[i * 3 + 1]);
  }
  const at = (list: number[], u: number, pick: (a: number, b: number) => number) => {
    // The widest of the slices nearby, so the shoe bridges every dip.
    const q = Math.max(0, Math.min(N - 1, (Math.min(u, toe - 0.012) - u0) / 0.01));
    let best = list[Math.round(q)];
    for (const d of [-2, -1, 1, 2]) {
      const v = list[Math.max(0, Math.min(N - 1, Math.round(q + d)))];
      if (Math.abs(v) < 5 && v !== 0) best = pick(best, v * (list === top ? 0.985 : 1));
    }
    return best;
  };
  const a = heel - pad, b = toe + pad + (o.long ?? 0.006), rows = o.lames ? o.lames * 6 : 40, cols = 28;
  const loft = (extra: number, cap: number) => k.sheet(cols, rows, (c, r) => {
    const u = a + (b - a) * r, l = at(lo, u, Math.min), h = at(hi, u, Math.max), ball = smooth(u, toe - 0.085, b), squeeze = 1 - (o.point ?? 0) * ball ** 1.3;
    const end = Math.min(1, Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - (u - a) / 0.03) ** 2)), Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - (b - u) / 0.035) ** 2)));
    const lame = o.lames && u > 0.02 ? 0.0045 * (1 - ((r * o.lames) % 1)) : 0;
    const half = ((h - l) / 2 + pad + extra + lame) * squeeze * (0.02 + 0.98 * end), mid = (h + l) / 2, tall = Math.min(cap, (Math.max(0.03, at(top, u, Math.max)) + pad + extra + lame) * (0.12 + 0.88 * end ** 0.6));
    const f = -c * Math.PI * 2, x = Math.cos(f), y = Math.sin(f), w = mid + half * Math.sign(x) * Math.abs(x) ** 0.75, lift = (o.rise ?? 0) * ball ** 2;
    const q = ankle.clone().addScaledVector(F, u).addScaledVector(S, w);
    return [q.x, lift + (y > 0 ? Math.max(0.004, tall * y ** 0.8) : 0.001), q.z];
  }, k.bone(`foot.${s}`), 0.25, stuff.size);
  const skin = loft(0, 9);
  if (o.lames) for (let i = 0; i < skin.count; i++) {
    const r = ((Math.floor(i / (cols + 1)) / rows) * o.lames) % 1;
    skin.tint[i * 2] = 0.45 + 0.55 * smooth(r, 0, 0.35);
  }
  k.covers.push(Float32Array.from({ length: k.t.n }, (_, i) => (k.t.leg[s][i] > 0.5 ? Math.min(0.05, k.t.along.leg[s][i] - k.t.length.leg + 0.012) : -1)));
  k.add("shoe", skin, stuff);
  if (o.sole !== false && !o.lames) k.add("sole", loft(0.003, 0.013), M.leather("#1f1610"));
}

/** Shoes or boots; `height` is how far up the shin from the ankle. */
export function boots(k: Kit, color: string, height: number, o: { cuff?: string | null; loose?: number; long?: number; point?: number; rise?: number } = {}) {
  const len = k.t.length.leg, L = k.t.along.leg, stuff = M.leather(color);
  const shape = (i: number, x: number) => 0.0095 + (o.loose ?? 0.004) * (1 - smooth((x > 0 ? L.L : L.R)[i], len - 0.03, len + 0.02)) + 0.0022 * wobble((x > 0 ? L.L : L.R)[i] * 5, 3) * (1 - smooth((x > 0 ? L.L : L.R)[i], len - 0.12, len - 0.2));
  eachSide((s) => shoe(k, s, stuff, o));
  k.wear("boots", { parts: ["legs"], legFrom: len - height, leg: len + 0.03 }, stuff, { off: shape, smooth: 12, hem: 0.005 });
  const top = len - height - k.t.length.thigh, cuff = o.cuff ? M.leather(o.cuff, true) : null;
  if (cuff) eachSide((s) => k.onLimb("boot-cuff", "shin", s, cuff, { from: top - 0.004, to: top + 0.042, a0: -Math.PI, a1: Math.PI, off: (v) => 0.017 + (o.loose ?? 0.004) + 0.003 * Math.sin(v * Math.PI), cols: 32, rows: 4, hold: k.bone(`shin.${s}`), hem: 0.008 }));
}

/** A leather or cloth forearm guard. */
export function bracers(k: Kit, color: string, o: { metal?: boolean; from?: number; studs?: string } = {}) {
  const { upper, arm } = k.t.length, from = o.from ?? upper + 0.07, stuff = o.metal ? M.metal(color, 0.65) : M.leather(color);
  k.wear("bracers", { parts: ["arms"], sleeveFrom: from, sleeve: arm - 0.012 }, stuff, { off: 0.008, smooth: 5, hem: 0.004 });
  const lace = M.leather("#22170f");
  const strap = o.metal ? M.metal(color, 0.8) : lace;
  eachSide((s) => [from + 0.02, arm - 0.035].forEach((at) => k.onLimb("bracer-strap", "forearm", s, strap, { from: at - upper, to: at - upper + 0.012, a0: -Math.PI, a1: Math.PI, off: () => 0.0112, cols: 28, rows: 2, hold: k.bone(`twist.${s}`), hem: 0.003 })));
}

/** A cloak from the shoulders. Returns the function that makes it stream and ripple. */
export function cloak(k: Kit, color: string, trim: string | null, o: { length?: number; stuff?: Stuff; yoke?: number } = {}) {
  const COLS = 26, ROWS = 20, y = k.t.y, len = o.length ?? y.neck - 0.28, stuff = o.stuff ?? M.cloth(color, "wool", true);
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
  // How far back each part of the cloth must hang to clear the shoulder blades, belt and hips.
  const wall = Array.from({ length: (ROWS + 1) * (COLS + 1) }, (_, i) => {
    const t = topOf[i % (COLS + 1)], h = t[1] - (Math.floor(i / (COLS + 1)) / ROWS) * len;
    return h > y.belt - 0.25 ? backAt(t[0], h) - (h > y.belt + 0.05 ? 0.05 : 0.075) : 0;
  });
  for (let r = 1; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) wall[r * (COLS + 1) + c] = Math.min(wall[r * (COLS + 1) + c], wall[(r - 1) * (COLS + 1) + c] + 0.004, ...(c ? [wall[r * (COLS + 1) + c - 1] + 0.02] : []));
  const at = (u: number, v: number): [number, number, number] => {
    const c = Math.round(u * COLS), t = topOf[c];
    return [t[0] * (1 + v * 0.35), t[1] - v * len, t[2] - 0.02 * v];
  };
  const s = k.sheet(COLS, ROWS, at, chest, len, stuff.size);
  const g = s.geometry(), pos = g.attributes.position as THREE.BufferAttribute;
  k.pieces.push({ name: "cloak", geometry: g, material: stuff.mat });
  // Where the cloak goes over the shoulders it is a fitted yoke.
  k.wear("cloak-yoke", { neck: 0.03, scoop: 0.05, sleeve: 0.045, also: (_i, _x, h, z) => Math.min(h - (y.shoulder - 0.05) - Math.max(0, z - backZ) * 0.9, 0.2) }, stuff, { off: o.yoke ?? 0.034, smooth: 9, hem: 0.008, see: true });
  const pin = M.metal(trim ?? "#c9a24a", 0.8);
  eachSide((_s, sign) => k.stud("chest", new THREE.CylinderGeometry(0.021, 0.024, 0.009, 18).rotateX(Math.PI / 2), pin, sign * 0.115, y.neck - 0.062, k.body.at("clavicle.L").z + 0.062, [-0.5, 0, 0]));
  return (swing: number, time: number) => {
    for (let c = 0; c <= COLS; c++) {
      const u = (c / COLS) * 2 - 1, [x0, y0, z0] = topOf[c];
      let py = y0, pz = z0;
      for (let r = 0; r <= ROWS; r++) {
        const v = r / ROWS, fold = Math.sin(u * 13 + Math.sin(u * 5) * 1.3) * 0.026 * smooth(v, 0, 0.45) * (1 + v * 0.5);
        const ripple = Math.sin(v * 7 - time * 5 + u * 2.2) * 0.02 * v * Math.min(1, swing * 2.2);
        pos.setXYZ(r * (COLS + 1) + c, x0 * (1 + v * 0.38 + swing * 0.12 * v), py, Math.min(pz, wall[r * (COLS + 1) + c]) - Math.abs(fold) - ripple - Math.cos(u * 1.5) * 0.02 * v);
        const a = Math.max(-0.1, swing * (0.35 + 0.9 * v));
        py -= (len / ROWS) * Math.cos(a);
        pz -= (len / ROWS) * Math.sin(a);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
  };
}
