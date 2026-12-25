/** Clothes of the last two centuries that aren't uniforms of the line: suits, trench coats, combat dress, work shirts, buckskins and Ned Kelly's armour. */
import * as THREE from "three";
import { sashCloth, trousers, wobble } from "./clothes";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import type { Hold, Surface } from "./surface";
import { eachSide } from "./tailor";
import { button, collar, cutOut, onTrunk, shell } from "./uniforms";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** The front of a jacket folded back in two lapels, from the collar down to where it buttons. */
function lapels(k: Kit, stuff: Stuff, off: number, gap: (h: number) => number, o: { low: number; wide: number; smooth?: number }) {
  const y = k.t.y, front = k.body.at("chest").z, top = y.neck - 0.012;
  const wide = (h: number) => o.wide * smooth(h, o.low, y.neck - 0.14) + 0.004;
  for (const s of [-1, 1]) cutOut(k, "lapel", { neck: 0.004, armhole: -0.03, bottom: o.low - 0.03 }, stuff, off, [
    (_x, _h, z) => z - front,
    (x, h) => x * s - gap(h) + 0.007,
    // Slanting cut below the collar makes the notch.
    (x, h) => gap(h) + wide(h) - x * s,
    (x, h) => (top - 0.05 + x * s * 0.35 - h) * 0.9,
    (_x, h) => h - o.low,
  ], 0.0075, o.smooth);
}

/** A two-piece suit: white shirt, tie, and a jacket buttoned at the waist. */
export function suit(k: Kit, stuff: Stuff, tie: string) {
  const y = k.t.y, L = k.t.length, front = k.body.at("chest").z, white = M.cloth("#e4e0d6", "linen"), silk = M.cloth(tie, "silk"), low = y.belt + 0.085;
  k.wear("shirt", { neck: 0.03, armhole: -0.03, bottom: y.belt - 0.03 }, white, { off: 0.009, smooth: 12, hem: 0.003 });
  k.wear("shirt-collar", { neck: 0.05, bottom: y.neck - 0.022, armhole: -0.085, also: (_i, x, h, z) => (z > front ? Math.abs(x) - 0.002 - Math.max(0, y.neck + 0.03 - h) * 0.4 : 0.3) }, white, { off: 0.0145, smooth: 9, hem: 0.005, see: true });
  k.wear("shirt-cuffs", { parts: ["arms"], sleeveFrom: L.arm - 0.045, sleeve: L.arm + 0.002 }, white, { off: 0.0075, smooth: 8, hem: 0.003 });
  cutOut(k, "tie", { neck: 0.02, armhole: -0.08, bottom: y.belt - 0.02 }, silk, 0.0165, [(_x, _h, z) => z - front, (x, h) => 0.0135 + 0.02 * smooth(y.neck - h, 0.03, 0.34) - Math.abs(x), (_x, h) => y.neck + 0.006 - h], 0.004);
  cutOut(k, "tie-knot", { neck: 0.03, armhole: -0.08, bottom: y.belt }, silk, 0.0225, [(_x, _h, z) => z - front, (x, h) => 0.0125 + 0.25 * (h - y.neck + 0.022) - Math.abs(x), (_x, h) => h - y.neck + 0.024, (_x, h) => y.neck + 0.012 - h], 0.009);
  const gap = (h: number) => 0.002 + 0.06 * smooth(h, low, y.neck - 0.08) - 0.012 * smooth(h, y.neck - 0.06, y.neck);
  const off = shell(k, { color: "#000000", stuff, off: 0.022, loose: 0.018, smooth: 40, gap, bottom: y.belt - 0.05 });
  lapels(k, stuff, 0.0315, gap, { low, wide: 0.058, smooth: 40 });
  collar(k, stuff, 0.031, { stand: 0.03, fall: 0.055, open: 0.03 });
  stuff.mat.side = THREE.DoubleSide;
  k.hang("jacket-skirt", stuff, { top: y.belt + 0.03, bottom: y.belt - 0.2, from: 0.05, to: PI * 2 - 0.05, off: 0.024, flare: 0.028, pleats: 5, depth: 0.004, rows: 10, cols: 96, hem: 0.005 });
  const horn = M.plain("#17130f", 0.35);
  for (const h of [low - 0.005, low - 0.095]) {
    const p = onTrunk(k, h, 0.1, h < y.belt + 0.02 ? 0.032 : 0.027);
    k.stud("spine", new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 16).rotateX(PI / 2), horn, p.x, p.y, p.z, [0, 0.1, 0]);
  }
  // Breast pocket with a folded handkerchief, and flaps on the hips.
  cutOut(k, "handkerchief", { neck: 0, armhole: -0.012, bottom: y.belt }, white, 0.0265, [(x, h, z) => Math.min(z - front, 0.022 - Math.abs(x - 0.1), h - y.neck + 0.178, y.neck - 0.152 + 0.007 * Math.sin(x * 260) - h)], 0.003, 40);
  cutOut(k, "breast-pocket", { neck: 0, armhole: -0.012, bottom: y.belt }, stuff, 0.0285, [(x, h, z) => Math.min(z - front, 0.036 - Math.abs(x - 0.1), h - y.neck + 0.192, y.neck - 0.17 - h)], 0.003, 40);
  for (const a of [0.85, -0.85]) k.hang("pocket-flap", stuff, { top: y.belt - 0.055, bottom: y.belt - 0.1, from: a - 0.3, to: a + 0.3, cols: 12, rows: 3, off: 0.042, flare: 0.006, hem: 0.004 });
  k.wear("sleeve-buttons", { parts: ["arms"], sleeveFrom: L.arm - 0.05, sleeve: L.arm - 0.012 }, stuff, { off: (i, x, h) => off(i, x, h) + 0.002, smooth: 14, hem: 0.004, see: true });
  return 0.03;
}

/** A belted trench coat to below the knee: two rows of buttons, broad lapels, shoulder straps. */
export function trenchCoat(k: Kit, color: string, dark: string) {
  const y = k.t.y, L = k.t.length, front = k.body.at("chest").z, cloth = M.cloth(color, "linen", true), horn = M.plain("#2c2017", 0.4), knee = y.belt - y.knee, low = y.neck - 0.25;
  // Shirt and tie underneath, showing at the throat.
  k.wear("shirt", { neck: 0.045, armhole: -0.05, bottom: y.neck - 0.3 }, M.cloth("#cfc8b6", "linen"), { off: 0.01, smooth: 10, hem: 0.004 });
  cutOut(k, "tie", { neck: 0.03, armhole: -0.08, bottom: y.neck - 0.3 }, M.cloth("#2f3a30", "wool"), 0.0145, [(_x, _h, z) => z - front, (x) => 0.018 - Math.abs(x)], 0.004);
  const gap = (h: number) => 0.055 * smooth(h, low, y.neck - 0.02);
  const off = shell(k, { color, stuff: cloth, off: 0.02, loose: 0.03, gap, bottom: y.belt - 0.05 });
  lapels(k, cloth, 0.031, gap, { low, wide: 0.075 });
  collar(k, cloth, 0.03, { stand: 0.042, fall: 0.05, open: 0.055 });
  k.hang("coat-skirt", cloth, { top: y.belt + 0.03, bottom: y.belt - knee * 1.28, off: 0.032, flare: 0.075, pleats: 9, depth: 0.012, rows: 18, cols: 110, hem: 0.006 });
  // Overlapping edge and its two rows of buttons.
  cutOut(k, "front-edge", { neck: 0, armhole: -0.03, bottom: y.belt - 0.03 }, cloth, 0.0225, [(_x, _h, z) => z - front, (x) => 0.088 - x, (x) => x - 0.082, (_x, h) => low - h], 0.004);
  for (const h of [low - 0.045, y.belt + 0.075]) for (const s of [-1, 1]) button(k, { mat: horn, size: 0.3 }, h, s * 0.5, 0.026, 0.0125);
  for (const s of [-1, 1]) {
    const p = k.t.limb("shoulder", s > 0 ? "L" : "R").point(-0.035, 0, 0.034);
    k.stud("chest", new THREE.BoxGeometry(0.1, 0.005, 0.04), cloth, p[0] - s * 0.01, p[1] - 0.004, p[2], [0, 0, -s * 0.42]);
  }
  k.wear("cuff-strap", { parts: ["arms"], sleeveFrom: L.arm - 0.085, sleeve: L.arm - 0.02 }, cloth, { off: (i, x, h) => off(i, x, h) + 0.005, smooth: 14, hem: 0.005, see: true });
  k.band("coat-belt", cloth, { bottom: y.belt - 0.026, top: y.belt + 0.022, off: 0.037, hem: 0.006, hold: k.bone("hips"), rows: 2 });
  const p = onTrunk(k, y.belt - 0.002, 0.12, 0.045);
  k.stud("hips", new THREE.TorusGeometry(0.031, 0.005, 6, 4).rotateZ(PI / 4).scale(0.8, 1.1, 1), M.leather(dark), p.x, p.y, p.z, [0, 0.12, 0]);
  return 0.043;
}

/** Modern combat dress: a close jacket with a stand-up collar, sleeve pockets, gloves and padded knees. */
export function combatDress(k: Kit, stuff: Stuff, trim: string) {
  const y = k.t.y, L = k.t.length, front = k.body.at("chest").z, dark = M.cloth(trim, "linen");
  shell(k, { color: "#000", stuff, off: 0.013, loose: 0.02, bottom: y.belt - 0.06 });
  collar(k, stuff, 0.018, { stand: 0.036, fall: 0.012, open: 0.006 });
  k.hang("jacket-hem", stuff, { top: y.belt + 0.01, bottom: y.belt - 0.13, off: 0.019, flare: 0.014, pleats: 7, depth: 0.004, rows: 6, cols: 90, hem: 0.004 });
  cutOut(k, "zip", { neck: 0.03, armhole: -0.05, bottom: y.belt - 0.03 }, dark, 0.0165, [(x, _h, z) => Math.min(z - front, 0.009 - Math.abs(x))], 0.002);
  eachSide((s) => {
    k.onLimb("sleeve-pocket", "shoulder", s, stuff, { from: 0.085, to: 0.2, a0: -0.5, a1: 0.5, cols: 12, rows: 6, off: () => 0.034, hold: k.bone(`upper.${s}`), hem: 0.006 });
    // Knee pads.
    k.onLimb("knee-pad", "shin", s, M.plainStuff("#2a2b28", 0.75), { from: -0.065, to: 0.075, a0: -1.0, a1: 1.0, cols: 16, rows: 10, off: (v, a) => 0.034 + 0.014 * Math.sin(v * PI) * Math.cos(a), hold: [[k.t.bone(`shin.${s}`), 0.7], [k.t.bone(`thigh.${s}`), 0.3]], hem: 0.006 });
    for (const at of [-0.045, 0.05]) k.onLimb("knee-strap", "shin", s, dark, { from: at - 0.011, to: at + 0.011, a0: -PI, a1: PI, cols: 32, rows: 2, off: () => 0.0315, hold: [[k.t.bone(`shin.${s}`), 0.7], [k.t.bone(`thigh.${s}`), 0.3]], hem: 0.003 });
    // Cargo pocket on the thigh.
    k.onLimb("cargo-pocket", "thigh", s, stuff, { from: 0.17, to: 0.33, a0: 1.0, a1: 2.3, cols: 12, rows: 6, off: () => 0.036, hold: k.bone(`thigh.${s}`), hem: 0.008 });
  });
  k.wear("gloves", { parts: ["arms"], sleeveFrom: L.arm - 0.03, sleeve: 9 }, M.cloth(trim, "linen"), { off: 0.0022, smooth: 0, hem: 0.002 });
  return 0.03;
}

/** A washed-out sleeveless vest, and the paunch it hangs over. */
export function tankTop(k: Kit, color: string, trim: string) {
  const y = k.t.y, cut = { neck: -0.055, scoop: 0.075, armhole: -0.045, bottom: y.belt - 0.085 }, stuff = M.cloth(color, "linen", true);
  const off = (_i: number, x: number, h: number) => 0.009 + 0.012 * smooth(y.chest - h, -0.05, 0.15) + Math.max(0, wobble(x * 2.2 + h * 1.3, 5)) * 0.005;
  k.wear("vest", cut, stuff, { off, smooth: 9, hem: 0.004, folds: k.t.creases(0.0045), see: true });
  k.covers.push(k.t.pattern({ ...cut, neck: -0.075, armhole: -0.065, bottom: y.belt - 0.06 }));
  k.add("vest-edge", k.t.shell(cut, { off, smooth: 9 }).piping(0.0035), M.cloth(trim, "linen"));
  k.hang("vest-hem", stuff, { top: y.belt + 0.0, bottom: y.belt - 0.1, off: 0.024, flare: 0.012, pleats: 8, depth: 0.005, rows: 5, cols: 90, hem: 0.004 });
  return 0.03;
}
/** Baggy shorts to the knee, with a flower print hinted at by blotches. */
export function shorts(k: Kit, color: string, trim: string) {
  const L = k.t.length;
  trousers(k, M.camo(color, trim, true), { loose: 0.034, end: L.thigh - 0.05 });
}
/** Rubber sandals: a sole and a strap that forks between the toes. */
export function flipflops(k: Kit, color: string) {
  const ankleZ = k.body.at("foot.L").z, toeZ = k.body.at("toe.L").z, rubber = M.leather("#20262a"), strap = M.leather(color, true);
  k.wear("soles", { parts: ["legs"], also: (_i, _x, h) => 0.018 - h }, rubber, { off: 0.008, smooth: 5, hem: 0.004, see: true });
  eachSide((s) => {
    const toe = k.body.at(`toe.${s}`), out = s === "L" ? 1 : -1, tip = new THREE.Vector3(toe.x - out * 0.012, 0.03, toe.z + 0.012);
    for (const w of [-1, 1]) {
      const foot = k.body.at(`foot.${s}`), end = new THREE.Vector3(foot.x + (toe.x - foot.x) * 0.35 + w * 0.045, 0.02, ankleZ + (toeZ - ankleZ) * 0.36), mid = tip.clone().lerp(end, 0.5).setY(0.074);
      k.stud(`foot.${s}`, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(tip, mid, end), 18, 0.0062, 8), strap, 0, 0, 0);
    }
  });
}

/** Long shirt slit at the sides and worn to the knee, with a dark waistcoat over it. */
export function kameez(k: Kit, color: string, vest: string) {
  const y = k.t.y, front = k.body.at("chest").z, stuff = M.cloth(color, "linen", true), knee = y.belt - y.knee, dark = M.cloth(vest, "wool", true);
  shell(k, { color, stuff, off: 0.012, loose: 0.032, bottom: y.belt - 0.05 });
  k.wear("band-collar", { neck: 0.034, bottom: y.neck - 0.014, armhole: -0.085, also: (_i, x, _h, z) => (z > front ? Math.abs(x) - 0.008 : 0.3) }, stuff, { off: 0.0165, smooth: 10, hem: 0.004, see: true });
  k.hang("shirt-skirt", stuff, { top: y.belt + 0.02, bottom: y.belt - knee * 1.0, off: 0.02, flare: 0.065, pleats: 9, depth: 0.012, rows: 14, cols: 100, hem: 0.004 });
  const gap = (h: number) => 0.035 + 0.03 * smooth(y.neck - h, 0.05, 0.4);
  k.wear("waistcoat", { neck: -0.012, armhole: -0.006, bottom: y.belt - 0.06, also: (_i, x, h, z) => (z < front ? 0.3 : Math.abs(x) - gap(h)) }, dark, { off: 0.0285, smooth: 16, hem: 0.006, see: true });
  k.hang("waistcoat-skirt", dark, { top: y.belt + 0.02, bottom: y.belt - 0.11, from: 0.55, to: PI * 2 - 0.55, cols: 60, rows: 6, off: 0.036, flare: 0.02, hem: 0.004 });
  return 0.042;
}

/** A plain buttoned shirt worn outside the trousers: the black cotton of a Delta farmer. */
export function workShirt(k: Kit, color: string) {
  const y = k.t.y, stuff = M.cloth(color, "linen", true), front = k.body.at("chest").z;
  shell(k, { color, stuff, off: 0.012, loose: 0.03, bottom: y.belt - 0.05 });
  collar(k, stuff, 0.0185, { stand: 0.03, fall: 0.026, open: 0.014 });
  k.hang("shirt-skirt", stuff, { top: y.belt + 0.02, bottom: y.belt - 0.2, off: 0.019, flare: 0.035, pleats: 9, depth: 0.008, rows: 9, cols: 90, hem: 0.004 });
  cutOut(k, "placket", { neck: 0.01, armhole: -0.05, bottom: y.belt - 0.03 }, stuff, 0.0155, [(x, _h, z) => Math.min(z - front, 0.015 - Math.abs(x))], 0.002);
  for (let i = 0; i < 6; i++) button(k, M.leather("#0f0e0d"), y.neck - 0.05 - i * 0.075, 0, 0.0185, 0.0065);
  return 0.036;
}

/** Strands hanging in a row along a curve, sewn in at the top. */
function fringe(k: Kit, stuff: Stuff, n: number, at: (u: number) => { top: THREE.Vector3; out: THREE.Vector3 }, long: number, hold: Hold) {
  let all: Surface | null = null;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, { top, out } = at(u), side = new THREE.Vector3(0, 1, 0).cross(out).normalize(), len = long * (0.85 + 0.25 * Math.abs(Math.sin(i * 5.7)));
    const one = k.sheet(1, 3, (a, v) => {
      const p = top.clone().addScaledVector(side, (a - 0.5) * 0.0062 + Math.sin(i * 3.1) * 0.004 * v).addScaledVector(out, 0.006 * v);
      return [p.x, p.y - len * v, p.z];
    }, hold, 0.1, 0.22);
    if (all) all.append(one);
    else all = one;
  }
  if (all) k.add("fringe", all, stuff);
}
/** The frontiersman's hunting shirt: homespun, wrapped over in front, with a fringed cape on the shoulders. */
export function huntingShirt(k: Kit, color: string, trim: string) {
  const y = k.t.y, L = k.t.length, front = k.body.at("chest").z, stuff = M.cloth(color, "linen", true), edge = M.cloth(trim, "linen", true), knee = y.belt - y.knee, bottom = y.belt - knee * 0.62;
  k.wear("shirt", { neck: 0.03, armhole: -0.05, bottom: y.neck - 0.25 }, M.cloth("#cfc5ad", "linen"), { off: 0.008, smooth: 9, hem: 0.004 });
  const gap = (h: number) => 0.045 * smooth(h, y.neck - 0.16, y.neck);
  shell(k, { color, stuff, off: 0.016, loose: 0.026, gap, bottom: y.belt - 0.05 });
  k.hang("shirt-skirt", stuff, { top: y.belt + 0.02, bottom, off: 0.034, flare: 0.06, pleats: 9, depth: 0.012, rows: 12, cols: 100, hem: 0.004 });
  // Cape over the shoulders, wider than the shirt.
  const low = (z: number) => y.neck - 0.2 + 0.03 * smooth(z, front - 0.1, front + 0.05);
  k.wear("cape", { neck: 0.012, sleeve: 0.13, bottom: y.neck - 0.24, also: (_i, x, h, z) => Math.min(h - low(z) + Math.abs(x) * 0.2, z > front ? Math.abs(x) - gap(h) - 0.004 : 0.3) }, stuff, { off: (_i, _x, h) => 0.03 + 0.016 * smooth(y.neck - h, 0.02, 0.2), smooth: 18, hem: 0.005, see: true, folds: k.t.creases(0.003) });
  collar(k, stuff, 0.032, { stand: 0.03, fall: 0.02, open: 0.03 });
  // Fringes: hem, cape and cuffs.
  const edgeOf = (u: number) => {
    const a = (u * 0.86 + 0.07) * PI * 2, out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    let p = onTrunk(k, y.neck - 0.2, a, 0.05);
    for (let i = 0; i < 4; i++) p = onTrunk(k, low(p.z) - Math.abs(p.x) * 0.2 + 0.008, a, 0.05);
    return { top: p, out };
  };
  k.hang("hem-fringe", edge, { top: bottom + 0.012, bottom: bottom - 0.004, off: 0.096, flare: 0, pleats: 9, depth: 0.012, cols: 100, rows: 1, hem: 0.003 });
  // (The bottom row hangs from the skirt, so it follows the legs as the skirt does.)
  const n = 130, strands = k.t.skirt({ top: bottom + 0.004, bottom: bottom - 0.05, off: 0.094, flare: 0.004, pleats: 9, depth: 0.012, cols: n * 2, rows: 3, tile: 0.3 });
  strands.tri = strands.tri.filter((_, i) => Math.floor(Math.floor(i / 6) % (n * 2)) % 2 === 0);
  k.add("fringe", strands, edge);
  eachSide((s) => {
    const g = k.t.limb("forearm", s), at = L.arm - L.upper - 0.055;
    fringe(k, edge, 26, (u) => {
      const p = new THREE.Vector3(...g.point(at, u * PI * 2, 0.03)), q = new THREE.Vector3(...g.point(at, u * PI * 2, 0.04));
      return { top: p, out: q.sub(p).setY(0.0001).normalize() };
    }, 0.03, k.bone(`twist.${s}`));
  });
  fringe(k, edge, 70, (u) => edgeOf(u), 0.035, k.bone("chest"));
  return 0.04;
}

/** Quilted cotton jacket, sewn in vertical channels, with a stand-up collar. */
export function telogreika(k: Kit, color: string) {
  const y = k.t.y, L = k.t.length, front = k.body.at("chest").z, stuff = M.quilted(color, true), plain = M.cloth(color, "linen");
  const off = shell(k, { color, stuff, off: 0.022, loose: 0.02, bottom: y.belt - 0.05 });
  k.wear("stand-collar", { neck: 0.05, bottom: y.neck - 0.012, armhole: -0.08, also: (_i, x, _h, z) => (z > front ? Math.abs(x) - 0.007 : 0.3) }, stuff, { off: 0.025, smooth: 10, hem: 0.009, see: true });
  k.hang("jacket-skirt", stuff, { top: y.belt + 0.02, bottom: y.belt - 0.2, off: 0.03, flare: 0.03, pleats: 6, depth: 0.006, rows: 9, cols: 96, hem: 0.009 });
  cutOut(k, "front-edge", { neck: 0.01, armhole: -0.05, bottom: y.belt - 0.03 }, plain, 0.0262, [(x, _h, z) => Math.min(z - front, 0.021 - Math.abs(x))], 0.004);
  for (let i = 0; i < 5; i++) button(k, M.leather("#2c2a20"), y.neck - 0.05 - i * 0.088, 0, 0.0305, 0.0095);
  k.wear("cuffs", { parts: ["arms"], sleeveFrom: L.arm - 0.06, sleeve: L.arm - 0.012 }, plain, { off: (i, x, h) => off(i, x, h) + 0.003, smooth: 14, hem: 0.005, see: true });
  return 0.044;
}

/**
 * Ned Kelly's armour: plough iron a quarter of an inch thick, beaten roughly to shape and bolted. A breastplate, a backplate,
 * an apron hung in front and small plates on the shoulders, over a long oilskin coat.
 */
export function kellyArmour(k: Kit, iron: string, coat: string, shirt: string) {
  const y = k.t.y, knee = y.belt - y.knee, plate = M.metal(iron, 0.25, true), oilskin = M.cloth(coat, "linen", true), dark = M.metal("#4a4642", 0.35), hold = k.bone("chest"), hips = k.bone("hips");
  shell(k, { color: coat, stuff: oilskin, off: 0.016, loose: 0.024, bottom: y.belt - 0.05 });
  collar(k, M.cloth(shirt, "wool"), 0.018, { stand: 0.03, fall: 0.02 });
  k.hang("coat-skirt", oilskin, { top: y.belt + 0.02, bottom: y.belt - knee * 1.12, from: 0.5, to: PI * 2 - 0.5, off: 0.022, flare: 0.07, pleats: 9, depth: 0.012, rows: 16, cols: 90, hem: 0.005 });
  // Plates bend round him in one simple curve; no chest is beaten into them.
  const size = (h: number) => {
    const g = k.t.girth(h);
    return { wide: Math.max(...[14, 18, 22].map((m) => g.r[m])), front: g.cz + g.r[0], back: -(g.cz - g.r[36]), cz: g.cz };
  };
  const at = [y.belt + 0.02, y.chest, y.armpit - 0.01].map(size), W = Math.max(...at.map((q) => q.wide)) + 0.03, F = Math.max(...at.map((q) => q.front)) + 0.052, B = Math.max(...at.map((q) => q.back)) + 0.05;
  const slab = (name: string, sign: number, top: (x: number) => number, low: number, reach: number) => k.add(name, k.sheet(34, 16, (u, v) => {
    const a = (u * 2 - 1) * reach * sign, x = Math.sin(a) * W, z = sign * (Math.cos(a) * 0.075 + (sign > 0 ? F : B) - 0.075), t = top(x), dent = 0.0025 * wobble(u * 0.7 + v * 0.45, 3);
    return [x * sign, t + (low - t) * v, z + sign * dent];
  }, hold, 0.55, 0.45).hem(0.007), plate);
  const neckline = (x: number) => y.neck - 0.03 - 0.055 * (1 - smooth(Math.abs(x), 0.05, 0.1)) - 0.09 * smooth(Math.abs(x), 0.11, 0.17);
  slab("breastplate", 1, neckline, y.belt - 0.03, 1.32);
  slab("backplate", -1, (x) => neckline(x) + 0.03, y.belt - 0.03, 1.28);
  // The apron in front, hung on a bolt and strap.
  k.add("apron", k.sheet(20, 12, (u, v) => {
    const x = (u * 2 - 1) * (0.135 + 0.018 * v), h = y.belt - 0.012 - v * 0.31 + 0.03 * v * (u * 2 - 1) ** 2;
    return [x, h, F + 0.016 + 0.03 * v - x * x * 1.5];
  }, hips, 0.3, 0.45).hem(0.007), plate);
  eachSide((s, sign) => {
    k.onLimb("shoulder-plate", "shoulder", s, plate, { from: 0.015, to: 0.17, a0: -0.62, a1: 0.62, cols: 14, rows: 6, off: () => 0.047, hold: [[k.t.bone(`shoulder.${s}`), 0.6], [k.t.bone(`upper.${s}`), 0.4]], hem: 0.006 });
    // Leather over the shoulders carries the weight, with a bolt at each end.
    const strap = new THREE.CatmullRomCurve3([[0.09, y.neck - 0.075, F - 0.0], [0.092, y.neck - 0.02, F - 0.055], [0.094, y.neck + 0.004, 0.0], [0.092, y.neck - 0.045, -B + 0.02]].map(([x, h, z]) => new THREE.Vector3(x * sign, h, z)));
    k.add("strap", k.sheet(3, 24, (u, v) => {
      const p = strap.getPoint(v), q = strap.getTangent(v);
      return [p.x + sign * (u - 0.5) * 0.034, p.y + 0.006 * Math.abs(q.z) + 0.012, p.z + 0.006 * (v < 0.5 ? 1 : -1)];
    }, hold, 0.3).hem(0.004), M.leather("#3b2616", true));
    for (const [x, h, z] of [[0.09, y.neck - 0.085, F + 0.002], [0.15, y.chest - 0.02, F - 0.02], [0.14, y.belt + 0.03, F - 0.014]]) k.stud("chest", new THREE.CylinderGeometry(0.0085, 0.0095, 0.012, 6).rotateX(PI / 2), dark, x * sign, h, z + 0.004, [0, sign * 0.35, 0]);
    k.stud("hips", new THREE.CylinderGeometry(0.0085, 0.0095, 0.012, 6).rotateX(PI / 2), dark, 0.1 * sign, y.belt - 0.045, F + 0.012);
  });
  // His sash goes round plates and all.
  const silk = sashCloth(k), mid = (F - B) / 2, around = (a: number, out: number): [number, number] => {
    const c = Math.cos(a), s = Math.sin(a);
    return [Math.sign(s) * Math.abs(s) ** 0.72 * (W + 0.014 + out), mid + Math.sign(c) * Math.abs(c) ** 0.6 * ((F + B) / 2 + 0.03 + out)];
  };
  k.add("sash", k.sheet(96, 8, (u, v) => {
    const a = (u * 2 - 1) * PI, [x, z] = around(a, 0.004 * Math.sin(v * PI) + 0.002 * Math.sin(v * 17 + a));
    return [x, y.belt + 0.078 - v * 0.044, z];
  }, hips, 0.9, 0.3).hem(0.004), silk);
  const [kx, kz] = around(0.62, 0.008);
  k.stud("hips", new THREE.SphereGeometry(0.022, 10, 8).scale(1.15, 1, 0.75), silk, kx, y.belt + 0.056, kz, [0, 0.4, 0.3]);
  for (const [d, long] of [[-0.02, 0.25], [0.03, 0.18]]) k.add("sash-tail", k.sheet(4, 8, (u, v) => [kx + d * (0.4 + v) + (u - 0.5) * 0.045, y.belt + 0.05 - v * long, kz + 0.008 + 0.02 * v + 0.006 * Math.sin(v * 5 + d * 40)], hips, 0.2), silk);
  return 0.03;
}
