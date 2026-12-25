/** What the later soldiers hang on themselves: nylon field belts, a flak vest, leather cartridge boxes and sacks of stick grenades. */
import * as THREE from "three";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import { collar, cutOut, onTrunk, pouch } from "./uniforms";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** Two straps from the belt over the shoulders, joined at the back. */
function braces(k: Kit, stuff: Stuff, off: number, half: number) {
  const y = k.t.y, front = k.body.at("chest").z, line = (h: number, z: number) => (z > front ? 0.092 : 0.02 + 0.07 * smooth(h, y.belt + 0.12, y.neck));
  for (const s of [-1, 1]) cutOut(k, "braces", { neck: -0.01, armhole: -0.008, bottom: y.belt - 0.01 }, stuff, off, [(x, h, z) => x * s - line(h, z) + half, (x, h, z) => line(h, z) + half - x * s]);
}

/** American belt and straps: two ammunition pouches in front, two water bottles behind, a dressing packet on the strap. `off` = how far his clothes stand out. */
export function fieldBelt(k: Kit, color: string, off: number) {
  const y = k.t.y, web = M.cloth(color, "linen", true), black = M.plain("#1b1c1b", 0.55), o = off + 0.004;
  k.band("belt", web, { bottom: y.belt - 0.036, top: y.belt + 0.016, off: o, hem: 0.006, hold: k.bone("hips"), rows: 2 });
  braces(k, web, o - 0.004, 0.02);
  const b = onTrunk(k, y.belt - 0.01, 0, o + 0.006);
  k.stud("hips", new THREE.BoxGeometry(0.05, 0.044, 0.006), black, b.x, b.y, b.z);
  for (const s of [-1, 1]) {
    pouch(k, web, y.belt - 0.035, s * 0.62, o + 0.002, [0.092, 0.145, 0.044], web);
    const c = onTrunk(k, y.belt - 0.1, s * 2.25, o + 0.027);
    k.stud("hips", new THREE.CapsuleGeometry(0.052, 0.075, 6, 18).scale(1, 1, 0.66), web, c.x, c.y, c.z, [0, s * 2.25, 0]);
    k.stud("hips", new THREE.CylinderGeometry(0.0175, 0.0175, 0.022, 16), black, c.x, c.y + 0.097, c.z);
  }
  const p = onTrunk(k, y.neck - 0.13, 0.62, o + 0.016);
  k.stud("chest", new THREE.BoxGeometry(0.052, 0.075, 0.026, 2, 2, 2), web, p.x, p.y, p.z, [0, 0.62, 0]);
}

/** The bulky fragment vest: thick, sleeveless, high in the neck, closed down the front. Returns how far a belt over it stands off. */
export function flakVest(k: Kit, stuff: Stuff) {
  const y = k.t.y, front = k.body.at("chest").z, cut = { neck: 0.006, armhole: 0.012, bottom: y.belt - 0.055 };
  k.wear("flak-vest", cut, stuff, { off: (_i, _x, h) => 0.036 + 0.006 * Math.sin((h - y.belt) * 38), smooth: 30, hem: 0.013, see: true });
  collar(k, stuff, 0.032, { stand: 0.045, fall: 0.012, open: 0.035 });
  cutOut(k, "vest-flap", cut, stuff, 0.0445, [(_x, _h, z) => z - front, (x) => 0.034 - Math.abs(x - 0.012)], 0.006, 30);
  for (const s of [-1, 1]) {
    // Cargo pockets low on the front, with flaps.
    for (const [name, top, low, off] of [["vest-pocket", y.belt + 0.155, y.belt + 0.035, 0.046], ["vest-pocket-flap", y.belt + 0.16, y.belt + 0.115, 0.054]] as const)
      cutOut(k, name, cut, stuff, off, [(_x, _h, z) => z - front, (x) => x * s - 0.054, (x) => 0.148 - x * s, (_x, h) => top - h, (_x, h) => h - low], 0.006, 30);
  }
  return 0.049;
}

/** Leather waist belt with two cartridge boxes in front and a bigger one behind, and a scabbard on the left. */
export function cartridgeBoxes(k: Kit, color: string, straps: boolean) {
  const y = k.t.y, hide = M.leather(color, true), brass = M.metal("#a58a4a", 0.6), off = 0.044;
  k.band("belt", hide, { bottom: y.belt - 0.034, top: y.belt + 0.014, off, hem: 0.006, hold: k.bone("hips"), rows: 2 });
  if (straps) braces(k, hide, 0.036, 0.0145);
  const b = onTrunk(k, y.belt - 0.01, 0, off + 0.006);
  k.stud("hips", new THREE.TorusGeometry(0.03, 0.0045, 6, 4).rotateZ(PI / 4).scale(1, 0.85, 1), brass, b.x, b.y, b.z);
  for (const [a, w, tall, deep] of [[0.55, 0.105, 0.078, 0.046], [-0.55, 0.105, 0.078, 0.046], [PI, 0.15, 0.09, 0.055]]) {
    pouch(k, hide, y.belt - 0.018, a, off + 0.002, [w, tall, deep], hide);
    const q = onTrunk(k, y.belt - 0.032, a, off + deep + 0.008);
    k.stud("hips", new THREE.SphereGeometry(0.0048, 10, 8), brass, q.x, q.y, q.z);
  }
  const f = onTrunk(k, y.belt - 0.03, 1.75, off + 0.014);
  k.stud("hips", new THREE.BoxGeometry(0.034, 0.1, 0.012), hide, f.x, f.y - 0.02, f.z, [0, 1.75, 0]);
  k.stud("hips", new THREE.CylinderGeometry(0.0125, 0.008, 0.4, 14).scale(0.65, 1, 1), M.metal("#33363a", 0.4), f.x + 0.012, f.y - 0.24, f.z - 0.012, [0.05, 0, 0.035]);
}

/** A sack of stick grenades under each arm, on a strap round the neck, over a leather belt. */
export function grenadeBags(k: Kit, color: string) {
  const y = k.t.y, hide = M.leather("#2b211a", true), sack = M.cloth(color, "linen", true), wood = M.wood("#a88455"), iron = M.metal("#4b4f48", 0.2), off = 0.044;
  k.band("belt", hide, { bottom: y.belt - 0.034, top: y.belt + 0.014, off, hem: 0.006, hold: k.bone("hips"), rows: 2 });
  const b = onTrunk(k, y.belt - 0.01, 0, off + 0.006);
  k.stud("hips", new THREE.BoxGeometry(0.052, 0.042, 0.006), M.metal("#7d8078", 0.45), b.x, b.y, b.z);
  braces(k, sack, 0.033, 0.017);
  for (const s of [-1, 1]) {
    const a = s * 0.82, p = onTrunk(k, y.belt + 0.075, a, 0.078), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0));
    // Bulging cloth: a rounded box, pinched at the neck.
    const bag = new THREE.SphereGeometry(0.08, 26, 20), q = bag.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const [u, v, w] = [q.getX(i) / 0.08, q.getY(i) / 0.08, q.getZ(i) / 0.08], pinch = 1 - 0.32 * smooth(v, 0.45, 1), lump = 1 + 0.05 * Math.sin(u * 7 + v * 5) * Math.cos(w * 6);
      q.setXYZ(i, Math.sign(u) * Math.abs(u) ** 0.7 * 0.066 * pinch * lump, Math.sign(v) * Math.abs(v) ** 0.75 * 0.095, Math.sign(w) * Math.abs(w) ** 0.8 * 0.043 * pinch * lump);
    }
    bag.computeVertexNormals();
    k.stud("spine", bag, sack, p.x, p.y, p.z, [0, a, 0]);
    for (const [x, tilt, up] of [[-0.03, 0.1, 0], [0.002, -0.05, 0.016], [0.03, -0.16, 0.004]]) {
      const at = new THREE.Vector3(x, 0.125 + up, 0).applyQuaternion(turn).add(p);
      k.stud("spine", new THREE.CylinderGeometry(0.0105, 0.0125, 0.12, 12), wood, at.x, at.y, at.z, [0, a, tilt]);
      k.stud("spine", new THREE.CylinderGeometry(0.0128, 0.0128, 0.012, 12), iron, at.x - Math.sin(tilt) * 0.058 * Math.cos(a), at.y + 0.058, at.z + Math.sin(tilt) * 0.058 * Math.sin(a), [0, a, tilt]);
    }
  }
}
