/** Clothes of the later soldiers: cotton fatigues, a hooded parka or snow smock, and the French greatcoat with its skirts buttoned back. */
import * as THREE from "three";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import { eachSide } from "./tailor";
import { button, collar, cutOut, onTrunk, shell } from "./uniforms";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** Loose combat jacket with four pockets, worn outside the trousers. */
export function fatigues(k: Kit, stuff: Stuff) {
  const y = k.t.y, front = k.body.at("chest").z, dull = M.plainStuff("#2f3024", 0.6), cut = { neck: 0, armhole: -0.012, bottom: y.belt - 0.04 };
  shell(k, { color: "#000", stuff, off: 0.013, loose: 0.025, bottom: y.belt - 0.06 });
  collar(k, stuff, 0.02, { stand: 0.03, fall: 0.034, open: 0.016 });
  k.hang("jacket-skirt", stuff, { top: y.belt + 0.02, bottom: y.belt - 0.2, off: 0.021, flare: 0.026, pleats: 7, depth: 0.005, rows: 9, cols: 90, hem: 0.004 });
  cutOut(k, "placket", { neck: 0.01, armhole: -0.05, bottom: y.belt - 0.03 }, stuff, 0.0165, [(x, _h, z) => Math.min(z - front, 0.018 - Math.abs(x))], 0.002);
  const top = y.neck - 0.13, low = top - 0.125;
  for (const s of [-1, 1]) {
    for (const [name, grow, bottom, off] of [["pocket", 0, low, 0.0185], ["pocket-flap", 0.004, top - 0.042, 0.0225]] as const)
      cutOut(k, name, cut, stuff, off, [(_x, _h, z) => z - front, (x) => x * s - 0.042 + grow, (x) => 0.138 + grow - x * s, (_x, h) => top + grow - h, (_x, h) => h - bottom]);
    k.hang("skirt-pocket", stuff, { top: y.belt - 0.055, bottom: y.belt - 0.175, from: s * 0.72 - 0.42, to: s * 0.72 + 0.42, cols: 12, rows: 5, off: 0.035, flare: 0.018, hem: 0.004 });
  }
  eachSide((s) => k.onLimb("cargo-pocket", "thigh", s, stuff, { from: 0.17, to: 0.34, a0: 1.0, a1: 2.3, cols: 12, rows: 6, off: () => 0.036, hold: k.bone(`thigh.${s}`), hem: 0.008 }));
  for (let i = 0; i < 4; i++) button(k, dull, y.neck - 0.075 - i * 0.08, 0, 0.019, 0.0062);
  return 0.034;
}

/** Hooded cotton jacket to the thigh, closed with a zip and a drawcord. `down` = the hood hangs on his back. */
export function parka(k: Kit, color: string, trim: string, down: boolean) {
  const y = k.t.y, front = k.body.at("chest").z, stuff = M.cloth(color, "linen", true), dark = M.cloth(trim, "linen", true), bottom = y.belt - (y.belt - y.knee) * 0.6;
  shell(k, { color, stuff, off: 0.018, loose: 0.034, bottom: y.belt - 0.05 });
  k.hang("parka-skirt", stuff, { top: y.belt + 0.02, bottom, off: 0.026, flare: 0.026, pleats: 9, depth: 0.007, rows: 12, cols: 96, hem: 0.005 });
  collar(k, stuff, 0.023, { stand: 0.036, fall: 0.022, open: 0.012 });
  cutOut(k, "placket", { neck: 0.02, armhole: -0.05, bottom: y.belt - 0.03 }, stuff, 0.0225, [(x, _h, z) => Math.min(z - front, 0.021 - Math.abs(x - 0.006))], 0.003);
  for (let i = 0; i < 5; i++) button(k, M.plainStuff(trim, 0.5), y.neck - 0.06 - i * 0.085, 0.05, 0.0275, 0.0065);
  for (const s of [-1, 1]) {
    k.hang("pocket", stuff, { top: y.belt - 0.06, bottom: y.belt - 0.2, from: s * 0.7 - 0.4, to: s * 0.7 + 0.4, cols: 12, rows: 5, off: 0.038, flare: 0.012, hem: 0.004 });
    k.hang("pocket-flap", stuff, { top: y.belt - 0.052, bottom: y.belt - 0.1, from: s * 0.7 - 0.43, to: s * 0.7 + 0.43, cols: 12, rows: 3, off: 0.044, flare: 0.004, hem: 0.004 });
    const p = onTrunk(k, y.neck - 0.05, s * 0.28, 0.032);
    k.stud("chest", new THREE.CylinderGeometry(0.0022, 0.0022, 0.11, 6), dark, p.x, p.y - 0.045, p.z + 0.004, [-0.16, 0, s * 0.05]);
  }
  if (down) {
    // The empty hood: a soft roll of cloth from collarbone to collarbone, deepest between the shoulders.
    const neck = k.body.at("neck");
    k.add("hood-down", k.sheet(48, 16, (u, v) => {
      const a = 0.75 + (PI * 2 - 1.5) * u, back = smooth(-Math.cos(a), -0.6, 0.9), f = v * PI * 2, r = 0.015 + 0.022 * back, ripple = 1 + 0.12 * Math.sin(a * 6 + f * 2);
      const mid = 0.083 + 0.022 * back, out = mid + Math.cos(f) * r * ripple;
      return [Math.sin(a) * out * 1.12, y.neck + 0.022 - 0.045 * back + Math.sin(f) * r * (1 + 0.9 * back) * ripple, neck.z - 0.004 + Math.cos(a) * out];
    }, k.bone("chest"), 0.6), stuff);
  }
  return 0.041;
}

/** The capote: a blue-grey greatcoat with two rows of buttons, its front corners hooked back for marching. */
export function capote(k: Kit, color: string, metal: string) {
  const y = k.t.y, L = k.t.length, wool = M.cloth(color, "wool", true), tin = M.metal(metal, 0.75), drop = y.belt - y.knee;
  const off = shell(k, { color, off: 0.019, loose: 0.019, bottom: y.belt - 0.05 });
  collar(k, wool, 0.027, { stand: 0.044, fall: 0.012, open: 0.008 });
  cutOut(k, "front-edge", { neck: 0, armhole: -0.03, bottom: y.belt - 0.03 }, wool, 0.0215, [(_x, _h, z) => z - k.body.at("chest").z, (x) => 0.09 - x, (x) => x - 0.083], 0.004);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) button(k, tin, y.neck - 0.07 - i * 0.075, s * (0.52 - 0.03 * i), 0.0255, 0.0088);
  k.wear("cuffs", { parts: ["arms"], sleeveFrom: L.arm - 0.09, sleeve: L.arm - 0.014 }, wool, { off: (i, x, h) => off(i, x, h) + 0.005, smooth: 14, hem: 0.005, see: true });
  const hang = { top: y.belt + 0.03, bottom: y.belt - drop * 0.98, off: 0.037, flare: 0.085, pleats: 9, depth: 0.011, hem: 0.005, rows: 14 };
  // Close cloth over hips and seat, so a raised thigh pushes against blue and not through it.
  k.wear("coat-seat", { parts: ["torso", "legs"], top: y.belt + 0.01, bottom: y.hip - 0.13, also: (_i, x, _h, z) => (z < k.body.at("chest").z ? 0.3 : Math.abs(x) - 0.095) }, wool, { off: 0.037, smooth: 20, hem: 0.004, see: true });
  k.hang("coat-skirt", wool, { ...hang, from: 0.6, to: PI * 2 - 0.6, cols: 84 });
  for (const s of [-1, 1]) {
    // The same skirt again, a hair further out, cut to a triangle: the corner folded over.
    const cols = 16, from = s > 0 ? 0.595 : PI * 2 - 1.2, back = k.t.skirt({ ...hang, hem: undefined, from, to: from + 0.605, cols, off: 0.0415 });
    back.clip(Array.from({ length: back.count }, (_, i) => {
      const u = (i % (cols + 1)) / cols, v = Math.floor(i / (cols + 1)) / hang.rows;
      return (v - 0.12) * 0.95 - (s > 0 ? u : 1 - u);
    }));
    k.add("turnback", back.hem(0.004), wool);
  }
  return 0.04;
}
