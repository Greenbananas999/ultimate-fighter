/** Clothes and belts of the gunpowder ages: regimental coats, sack coats, field jackets, a pirate's shirt, and what hangs off them. */
import * as THREE from "three";
import { flintlockPistol } from "../duelGuns";
import { shoe, trousers, wobble } from "./clothes";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import { eachSide, type Cut, type ShellOptions } from "./tailor";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** A point on the trunk at a height and compass angle (0 = front, + = his left), `off` metres off the skin. */
export function onTrunk(k: Kit, h: number, a: number, off: number) {
  const g = k.t.girth(h), at = (((a / (PI * 2)) % 1) + 1) % 1 * 72, m = Math.floor(at), u = at - m, r = g.r[m % 72] * (1 - u) + g.r[(m + 1) % 72] * u + off;
  return new THREE.Vector3(Math.sin(a) * r, h, g.cz + Math.cos(a) * r);
}
export function button(k: Kit, m: Stuff, h: number, a: number, off: number, r = 0.0078) {
  const p = onTrunk(k, h, a, off);
  k.stud(h < k.t.y.belt ? "hips" : h < k.t.y.chest ? "spine" : "chest", new THREE.SphereGeometry(r, 12, 8).scale(1, 1, 0.5), m, p.x, p.y, p.z, [0, a, 0]);
}
/** A box (pouch, cartridge box) sitting against the hips. */
export function pouch(k: Kit, stuff: Stuff, h: number, a: number, off: number, [w, tall, deep]: [number, number, number], flap?: Stuff) {
  const p = onTrunk(k, h, a, off + deep / 2);
  k.stud("hips", new THREE.BoxGeometry(w, tall, deep, 3, 3, 2), stuff, p.x, p.y, p.z, [0, a, 0]);
  if (!flap) return;
  const q = onTrunk(k, h + tall * 0.12, a, off + deep + 0.002);
  k.stud("hips", new THREE.BoxGeometry(w * 1.05, tall * 0.8, 0.005), flap, q.x, q.y, q.z, [0, a, 0]);
}
/**
 * A clean-edged piece cut out of a layer over the trunk. Each edge is a distance (above zero = keep) that changes
 * steadily across the cloth, so narrow straps come out whole instead of vanishing between the body's points.
 */
export function cutOut(k: Kit, name: string, cut: Cut, stuff: Stuff, off: ShellOptions["off"], edges: ((x: number, h: number, z: number) => number)[], hem = 0.004, smooth = 16) {
  const s = k.t.shellOf(k.t.pattern(cut), { off, smooth, tile: stuff.size });
  for (const e of edges) s.clip(Array.from({ length: s.count }, (_, i) => e(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2])));
  k.add(name, s.hem(hem), stuff);
}
/** Where slung belts cross, below the breastbone. */
export const crossing = (k: Kit) => k.t.y.neck - 0.25;
/** A strap from one shoulder to the opposite hip, front and back. `s` 1 = over his left shoulder. */
export function sling(k: Kit, stuff: Stuff, s: number, width: number, off: number) {
  const mid = crossing(k), across = (x: number, h: number) => (h - mid) * 0.58 - s * x * 0.81;
  cutOut(k, "sling", { neck: -0.012, armhole: -0.012, bottom: k.t.y.belt - 0.03 }, stuff, off, [(x, h) => width / 2 - across(x, h), (x, h) => width / 2 + across(x, h)]);
}

interface CoatShape {
  color: string;
  off: number;
  loose: number;
  /** Half the width of the gap down the front at a height (0 = buttoned shut). */
  gap?: (h: number) => number;
  bottom: number;
  kind?: "wool" | "linen";
  /** The cloth itself, if it is not plain. */
  stuff?: Stuff;
  /** How far muscles are smoothed away underneath (tailored cloth hangs straighter). */
  smooth?: number;
}
/** Body and sleeves of a coat. Returns how far it stands off, so trimmings can sit on top. */
export function shell(k: Kit, o: CoatShape) {
  const L = k.t.length, arm = k.t.along.arm, front = k.body.at("chest").z;
  const off = (i: number, x: number, h: number) => {
    const t = k.t.arm.R[i] > 0.4 ? arm.R[i] : k.t.arm.L[i] > 0.4 ? arm.L[i] : -1;
    if (t >= 0) return o.off + (o.loose * smooth(t, 0.02, 0.2) + wobble(t * 3 + x, 2) * o.loose * 0.2) * (o.gap ? 1 : 1 - 1.1 * smooth(t, L.arm - 0.085, L.arm - 0.02)); // buttoned at the wrist, unless it has deep cuffs
    return o.off + Math.max(0, wobble(x * 2.2 + h * 1.3, 5)) * o.loose * 0.25;
  };
  const gap = o.gap, open = gap ? (_i: number, x: number, h: number, z: number) => (z < front ? 0.3 : Math.abs(x) - gap(h)) : undefined;
  k.wear("coat", { neck: 0.016, sleeve: L.arm - 0.012, bottom: o.bottom, also: open }, o.stuff ?? M.cloth(o.color, o.kind ?? "wool"), { off, smooth: o.smooth ?? 16, hem: 0.006, folds: k.t.creases(0.002 + o.loose * 0.12), see: !!gap });
  return off;
}
/** A turned-down or standing collar. */
export function collar(k: Kit, stuff: Stuff, off: number, o: { stand?: number; fall?: number; open?: number } = {}) {
  const y = k.t.y, front = k.body.at("neck").z;
  k.wear("collar", { neck: o.stand ?? 0.045, bottom: y.neck - (o.fall ?? 0.03), armhole: -0.075, also: (_i, x, h, z) => (o.open && z > front ? Math.abs(x) - o.open * (1 + (y.neck + 0.04 - h) * 6) : 0.3) }, stuff, { off, smooth: 12, hem: 0.006, see: true });
}

/** The red (or blue) coat of the 1770s: worn open over a white waistcoat, with coloured lapels, collar and cuffs. */
export function regimentalCoat(k: Kit, color: string, facing: string, metal: string, small: string) {
  const y = k.t.y, L = k.t.length, front = k.body.at("chest").z, face = M.cloth(facing, "wool"), tin = M.metal(metal, 0.75), white = M.cloth(small, "wool"), kneeDrop = y.belt - y.knee;
  k.wear("waistcoat", { neck: 0, armhole: -0.01, bottom: y.belt - 0.09 }, white, { off: 0.011, smooth: 14, hem: 0.005 });
  k.hang("waistcoat-skirt", M.cloth(small, "wool", true), { top: y.belt, bottom: y.belt - 0.13, from: -1.3, to: 1.3, cols: 30, rows: 6, off: 0.017, flare: 0.02, hem: 0.004 });
  for (let i = 0; i < 9; i++) button(k, tin, y.neck - 0.1 - i * 0.045, 0, 0.0145, 0.006);
  k.wear("neck-stock", { neck: 0.06, bottom: y.neck - 0.012, armhole: -0.09 }, M.leather("#17120f"), { off: 0.006, smooth: 6, hem: 0.004, see: true });
  const gap = (h: number) => 0.03 + 0.055 * smooth(y.neck - 0.04 - h, 0, y.neck - y.belt);
  const off = shell(k, { color, off: 0.021, loose: 0.013, gap, bottom: y.belt - 0.05 });
  // Lapels buttoned back across the chest, as wide as a hand at the top.
  const wide = (h: number) => 0.045 + 0.028 * smooth(h, y.belt, y.neck - 0.05), low = y.belt + 0.07;
  k.wear("lapels", { neck: -0.008, armhole: -0.02, bottom: low, also: (_i, x, h, z) => (z < front ? -1 : Math.min(Math.abs(x) - gap(h) + 0.002, gap(h) + wide(h) - Math.abs(x))) }, face, { off: (i, x, h) => off(i, x, h) + 0.005, smooth: 16, hem: 0.005, see: true });
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
    const h = y.neck - 0.085 - i * ((y.neck - 0.1 - low) / 6.5), g = k.t.girth(h), x = gap(h) + wide(h) - 0.013;
    button(k, tin, h, s * Math.asin(Math.min(0.9, x / (g.r[6] + 0.03))), 0.031);
  }
  collar(k, face, 0.0275, { stand: 0.034, fall: 0.022, open: 0.028 });
  k.wear("cuffs", { parts: ["arms"], sleeveFrom: L.arm - 0.115, sleeve: L.arm - 0.02 }, face, { off: (i, x, h) => off(i, x, h) + 0.008, smooth: 14, hem: 0.006, see: true });
  // Skirts: open in front, corners hooked back to show the white lining.
  const cloth = M.cloth(color, "wool", true), hang = { top: y.belt + 0.03, bottom: y.belt - kneeDrop * 0.92, off: 0.036, flare: 0.065, pleats: 9, depth: 0.011, hem: 0.005, rows: 14 };
  k.hang("coat-skirt", cloth, { ...hang, from: 0.72, to: PI * 2 - 0.72, cols: 80 });
  for (const s of [-1, 1]) {
    // The same skirt again, a hair further out, cut to a triangle.
    const cols = 14, from = s > 0 ? 0.715 : PI * 2 - 1.2, back = k.t.skirt({ ...hang, hem: undefined, from, to: from + 0.485, cols, off: 0.04 });
    back.clip(Array.from({ length: back.count }, (_, i) => {
      const u = (i % (cols + 1)) / cols, v = Math.floor(i / (cols + 1)) / hang.rows;
      return (v - 0.22) * 0.95 - (s > 0 ? u : 1 - u);
    }));
    k.add("turnback", back.hem(0.004), M.cloth(small, "wool", true));
  }
}

/** The plain four- or five-button wool coat of the 1860s. */
export function sackCoat(k: Kit, color: string, trim: string, metal: string) {
  const y = k.t.y, tin = M.metal(metal, 0.75), wool = M.cloth(color, "wool", true);
  shell(k, { color, off: 0.017, loose: 0.02, bottom: y.belt - 0.05 });
  k.hang("coat-skirt", wool, { top: y.belt + 0.02, bottom: y.belt - 0.24, off: 0.024, flare: 0.035, pleats: 7, depth: 0.007, rows: 10, cols: 90, hem: 0.005 });
  collar(k, M.cloth(trim, "wool"), 0.026, { stand: 0.03, fall: 0.034, open: 0.012 });
  cutOut(k, "front-edge", { neck: 0, armhole: -0.05, bottom: y.belt - 0.03 }, M.cloth("#15140f", "wool"), 0.0188, [(_x, _h, z) => z - k.body.at("chest").z, (x) => x + 0.0205, (x) => -0.0185 - x], 0.001);
  for (let i = 0; i < 5; i++) button(k, tin, y.neck - 0.065 - i * 0.082, 0, 0.021, 0.0095);
}

/**
 * Field jacket of 1944. `long` gives the German pattern: a belted tunic with four pleated pockets and a dark collar;
 * otherwise the short American jacket with a buttoned fly and slanting pockets.
 */
export function fieldJacket(k: Kit, color: string, trim: string, long: boolean) {
  const y = k.t.y, wool = M.cloth(color, long ? "wool" : "linen", true), dull = M.metal(long ? "#8a8d86" : "#4a4030", 0.35);
  shell(k, { color, off: 0.017, loose: long ? 0.017 : 0.024, bottom: y.belt - 0.05, kind: long ? "wool" : "linen" });
  k.hang("coat-skirt", wool, { top: y.belt + 0.02, bottom: y.belt - (long ? 0.23 : 0.085), off: long ? 0.022 : 0.026, flare: long ? 0.03 : 0.004, pleats: 7, depth: long ? 0.005 : 0.003, rows: long ? 10 : 5, cols: 90, hem: 0.005 });
  collar(k, M.cloth(long ? trim : color, "wool"), 0.026, { stand: 0.034, fall: 0.036, open: 0.012 });
  for (let i = 0; i < (long ? 5 : 6); i++) button(k, dull, y.neck - 0.06 - i * (long ? 0.082 : 0.07), 0, 0.0205, 0.0082);
  // Patch pockets: laid on the cloth, with a flap.
  const patch = (x0: number, x1: number, top: number, bottom: number) => {
    const front = k.body.at("chest").z, cut = { neck: 0, armhole: -0.012, bottom: y.belt - 0.04 };
    for (const s of [-1, 1]) for (const [name, grow, low, off] of [["pocket", 0, bottom, 0.0215], ["pocket-flap", 0.004, top - 0.038, 0.0255]] as const)
      cutOut(k, name, cut, wool, off, [(_x, _h, z) => z - front, (x) => x * s - x0 + grow, (x) => x1 + grow - x * s, (_x, h) => top + grow - h, (_x, h) => h - low]);
    for (const s of [-1, 1]) button(k, dull, top - 0.026, s * Math.asin((x0 + x1) / 2 / (k.t.girth(top).r[8] + 0.02)), 0.0245, 0.007);
  };
  if (long) patch(0.045, 0.135, y.neck - 0.15, y.neck - 0.27);
}

/** Loose linen shirt open at the throat, under a sleeveless waistcoat. */
export function sailorShirt(k: Kit, color: string, vest: string, metal: string) {
  const y = k.t.y, L = k.t.length, front = k.body.at("chest").z, arm = k.t.along.arm;
  const off = (i: number, x: number, h: number) => {
    const t = k.t.arm.R[i] > 0.4 ? arm.R[i] : k.t.arm.L[i] > 0.4 ? arm.L[i] : -1;
    return t >= 0 ? 0.009 + 0.034 * smooth(t, 0.04, 0.3) * (1 - smooth(t, L.arm - 0.09, L.arm - 0.045)) + wobble(t * 3 + x, 2) * 0.007 : 0.011 + Math.max(0, wobble(x * 2.2 + h * 1.3, 5)) * 0.006;
  };
  const throat = (_i: number, x: number, h: number, z: number) => (z < front ? 0.3 : Math.max(Math.abs(x) - 0.055 * smooth(h, y.neck - 0.19, y.neck - 0.02), y.neck - 0.19 - h));
  k.wear("shirt", { neck: 0.012, sleeve: L.arm - 0.035, bottom: y.belt - 0.07, also: throat }, M.cloth(color, "linen", true), { off, smooth: 14, hem: 0.004, folds: k.t.creases(0.0065), see: true });
  k.covers.push(k.t.pattern({ neck: -0.02, sleeve: L.arm - 0.06, bottom: y.belt - 0.05, also: (_i, x, h, z) => (z < front ? 0.3 : Math.max(Math.abs(x) - 0.075, y.neck - 0.21 - h)) }));
  const gap = (h: number) => 0.05 + 0.03 * smooth(y.neck - h, 0.1, 0.5);
  k.wear("vest", { neck: -0.012, armhole: -0.004, bottom: y.belt - 0.06, also: (_i, x, h, z) => (z < front ? 0.3 : Math.abs(x) - gap(h)) }, M.cloth(vest, "wool", true), { off: 0.025, smooth: 16, hem: 0.006, see: true });
  k.hang("vest-skirt", M.cloth(vest, "wool", true), { top: y.belt + 0.02, bottom: y.belt - 0.13, from: 0.62, to: PI * 2 - 0.62, cols: 60, rows: 6, off: 0.031, flare: 0.03, hem: 0.004 });
  const tin = M.metal(metal, 0.7);
  for (let i = 0; i < 7; i++) {
    const h = y.neck - 0.12 - i * 0.05;
    button(k, tin, h, Math.asin((gap(h) + 0.013) / (k.t.girth(h).r[5] + 0.02)), 0.029, 0.007);
  }
}

/** Knee breeches with stockings, or trousers tucked into gaiters. `tight` = the 1700s cut. */
export function lowerLegs(k: Kit, color: string, gaiter: string | null, tight: boolean) {
  const L = k.t.length;
  if (tight) {
    trousers(k, M.cloth(color, "wool"), { loose: 0.008, end: L.thigh + 0.07 });
    k.wear("stockings", { parts: ["legs"], legFrom: L.thigh + 0.05, leg: L.leg - 0.01 }, M.cloth("#d9d2bf", "linen"), { off: 0.004, smooth: 6, hem: 0.002 });
    const band = M.cloth(color, "wool");
    eachSide((s) => k.onLimb("knee-band", "shin", s, band, { from: 0.052, to: 0.075, a0: -PI, a1: PI, cols: 40, rows: 2, off: () => 0.012, hold: k.bone(`shin.${s}`), hem: 0.004 }));
  } else trousers(k, M.cloth(color, "wool"), { loose: 0.024, gather: L.leg - 0.2, end: L.leg - 0.12 });
  if (!gaiter) return;
  const stuff = M.cloth(gaiter, "linen");
  k.wear("gaiters", { parts: ["legs"], legFrom: L.leg - (tight ? 0.2 : 0.24), leg: L.leg + (tight ? 0.03 : 0.004) }, stuff, { off: tight ? 0.013 : 0.0165, smooth: 14, hem: 0.005 });
  const tin = M.metal(tight ? "#3a3733" : "#8a8468", 0.5);
  eachSide((s) => {
    for (let i = 0; i < 6; i++) k.onLimb("gaiter-button", "shin", s, tin, { from: L.leg - L.thigh - 0.18 + i * 0.03, to: L.leg - L.thigh - 0.172 + i * 0.03, a0: 1.5, a1: 1.68, cols: 3, rows: 2, off: () => (tight ? 0.0185 : 0.022), hold: k.bone(`shin.${s}`), hem: 0.003 });
  });
}

/** White leather belts crossed on the chest: cartridge box on one, bayonet on the other. */
export function crossbelts(k: Kit) {
  const y = k.t.y, white = M.leather("#ddd6c4"), black = M.leather("#1a1512"), brass = M.metal("#c9a24a", 0.8);
  sling(k, white, 1, 0.05, 0.034);
  sling(k, white, -1, 0.05, 0.037);
  const p = onTrunk(k, crossing(k), 0, 0.047);
  k.stud("chest", new THREE.CylinderGeometry(0.024, 0.024, 0.005, 24).rotateX(PI / 2).scale(0.8, 1.15, 1), brass, p.x, p.y, p.z);
  pouch(k, black, y.belt - 0.13, -1.95, 0.05, [0.2, 0.13, 0.06], black);
}
/** Waist belt with an oval plate, cap pouch, and a cartridge box on a black sling. */
export function cartridgeBox(k: Kit, metal: string) {
  const y = k.t.y, black = M.leather("#1d1713"), brass = M.metal(metal, 0.8);
  sling(k, black, 1, 0.052, 0.031);
  k.band("belt", black, { bottom: y.belt - 0.03, top: y.belt + 0.016, off: 0.036, hem: 0.006, hold: k.bone("hips"), rows: 2 });
  const p = onTrunk(k, y.belt - 0.007, 0, 0.04);
  k.stud("hips", new THREE.SphereGeometry(0.034, 20, 12).scale(1.05, 0.68, 0.16), brass, p.x, p.y, p.z);
  pouch(k, black, y.belt - 0.03, -0.7, 0.04, [0.066, 0.075, 0.032], black); // percussion caps
  pouch(k, black, y.belt - 0.12, -1.9, 0.05, [0.18, 0.14, 0.055], black);
  // Canteen on the left hip.
  const c = onTrunk(k, y.belt - 0.14, 1.75, 0.075);
  k.stud("hips", new THREE.SphereGeometry(0.088, 24, 14).scale(1, 1, 0.38), M.cloth("#6d6650", "wool"), c.x, c.y, c.z, [0, 1.75, 0]);
}
/** Canvas belt, pouches and braces (American), or black leather with triple pouches (German). */
export function webbing(k: Kit, german: boolean) {
  const y = k.t.y, stuff = german ? M.leather("#1d1a18") : M.cloth("#8f8661", "linen"), front = k.body.at("chest").z, off = 0.037;
  k.band("belt", stuff, { bottom: y.belt - 0.034, top: y.belt + 0.016, off, hem: 0.006, hold: k.bone("hips"), rows: 2 });
  const line = (h: number, z: number) => (z > front ? 0.092 : 0.035 + 0.055 * smooth(h, y.belt + 0.1, y.neck));
  for (const s of [-1, 1]) cutOut(k, "braces", { neck: -0.01, armhole: -0.008, bottom: y.belt - 0.01 }, stuff, 0.0315, [(x, h, z) => x * s - line(h, z) + 0.016, (x, h, z) => line(h, z) + 0.016 - x * s]);
  if (german) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) pouch(k, stuff, y.belt - 0.03, s * (0.42 + i * 0.27), off + 0.002, [0.055, 0.082, 0.038], stuff);
  else for (const s of [-1, 1]) for (let i = 0; i < 5; i++) pouch(k, stuff, y.belt - 0.012, s * (0.24 + i * 0.235), off + 0.001, [0.046, 0.082, 0.024], stuff);
  const metal = M.metal(german ? "#7d8078" : "#5a5038", 0.45), p = onTrunk(k, y.belt - 0.009, 0, off + 0.006);
  k.stud("hips", new THREE.BoxGeometry(0.052, 0.042, 0.006), metal, p.x, p.y, p.z);
  // Canteen or bread bag behind.
  const c = onTrunk(k, y.belt - 0.12, german ? -2.4 : 2.3, off + 0.045);
  k.stud("hips", new THREE.CapsuleGeometry(0.05, 0.08, 6, 16).scale(1, 1, 0.62), M.cloth(german ? "#57523f" : "#7d7650", "wool"), c.x, c.y, c.z, [0, german ? -2.4 : 2.3, 0]);
}
/** A broad strap across the chest with two more pistols hooked on it. */
export function pistolSling(k: Kit, metal: string) {
  const hide = M.leather("#3d2616");
  sling(k, hide, 1, 0.062, 0.036);
  for (const [h, x] of [[crossing(k) + 0.075, 0.03], [crossing(k) - 0.06, -0.05]]) {
    const gun = flintlockPistol().object, a = Math.asin(x / 0.14), p = onTrunk(k, h, a, 0.062);
    gun.position.copy(p);
    gun.rotation.set(0, a + PI / 2, 0);
    // Muzzle down along the strap, butt towards his right hand.
    gun.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), PI + 0.75));
    k.fix("chest", gun);
  }
  const b = onTrunk(k, crossing(k) + 0.15, 0.62, 0.043);
  k.stud("chest", new THREE.TorusGeometry(0.03, 0.0045, 6, 4).rotateZ(0.1), M.metal(metal, 0.7), b.x, b.y, b.z, [0, 0.62, 0]);
}
/** Black shoes with a buckle. */
export function buckleShoes(k: Kit, buckle: string | null) {
  const stuff = M.leather("#1b1613");
  eachSide((s) => {
    shoe(k, s, stuff);
    if (!buckle) return;
    const f = k.body.at(`foot.${s}`), t = k.body.at(`toe.${s}`), p = f.clone().lerp(t, 0.42);
    k.stud(`foot.${s}`, new THREE.TorusGeometry(0.018, 0.003, 6, 4).rotateZ(PI / 4), M.metal(buckle, 0.8), p.x, 0.082, p.z, [-1.0, 0, 0]);
  });
}
