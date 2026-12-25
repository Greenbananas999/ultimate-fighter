/** What a gunman hangs on himself: holster and cartridge belts, bandoliers, a plate carrier, magazine pouches, powder bottles, a neckerchief. */
import * as THREE from "three";
import { buildGun } from "../duelGuns";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import { button, crossing, cutOut, onTrunk, pouch, sling } from "./uniforms";
import { cluster } from "./worldwear";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** Spots along a strap that runs over one shoulder (see `sling`): place, compass angle, and how far it leans. */
function along(k: Kit, s: number, angles: number[], off: number) {
  return angles.map((a) => {
    let h = crossing(k);
    for (let i = 0; i < 12; i++) h += (crossing(k) + s * onTrunk(k, h, a, off).x * 1.397 - h) * 0.4;
    return { at: onTrunk(k, h, a, off), a, lean: s * 0.95 };
  });
}
const steps = (from: number, to: number, n: number) => Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));
/** A box whose cloth keeps its real weave instead of being stretched over each face. */
const block = (w: number, h: number, d: number) => {
  const g = new THREE.BoxGeometry(w, h, d, 3, 4, 2), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (Math.abs(n.getX(i)) > 0.5 ? d : w)) / 0.3, (uv.getY(i) * (Math.abs(n.getY(i)) > 0.5 ? d : h)) / 0.3);
  return g;
};
const cartridge = (long: number, r = 0.0052) => new THREE.CapsuleGeometry(r, long, 3, 8);

/** A gun belt slung low, with loops of cartridges, and a holster on the right hip with the butt of a revolver in it. */
export function holster(k: Kit, metal: string, color: string) {
  const y = k.t.y, hide = M.leather(color, true), brass = M.metal("#c49a48", 0.8), low = y.belt - 0.035;
  k.band("gunbelt", hide, { bottom: low - 0.03, top: low + 0.026, off: 0.043, hem: 0.006, hold: k.bone("hips"), rows: 2, wave: (a) => 0.002 * Math.sin(a * 5) });
  const p = onTrunk(k, low - 0.002, 0.06, 0.05), rounds = cluster(k, "hips", brass);
  k.stud("hips", new THREE.TorusGeometry(0.031, 0.005, 6, 4).rotateZ(PI / 4).scale(0.85, 0.95, 1), M.metal(metal, 0.7), p.x, p.y, p.z, [0, 0.06, 0]);
  for (const a of steps(1.7, 4.0, 20)) {
    const q = onTrunk(k, low, a, 0.051);
    rounds.put(cartridge(0.034), q.x, q.y, q.z);
  }
  rounds.done();
  const h = onTrunk(k, low - 0.085, -1.45, 0.068), pocket = new THREE.Shape([[-0.034, 0.075], [0.04, 0.095], [0.038, 0.0], [0.014, -0.115], [-0.012, -0.12], [-0.03, -0.02]].map(([x, v]) => new THREE.Vector2(x, v)));
  k.stud("hips", new THREE.ExtrudeGeometry(pocket, { depth: 0.024, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.007, bevelSegments: 2 }).translate(0, 0, -0.012).rotateY(-PI / 2), hide, h.x, h.y, h.z, [0, 0, -0.07]);
  const gun = buildGun("pistol", "Colt revolver").object;
  gun.position.set(h.x, h.y + 0.095, h.z - 0.005);
  gun.rotation.set(PI + 0.12, 0, 0.07);
  k.fix("hips", gun);
}

/** A leather bandolier of closed pouches over the left shoulder, as mounted riflemen wore. */
export function pouchBandolier(k: Kit, color: string) {
  const hide = M.leather(color, true), brass = M.metal("#a88a4a", 0.6);
  sling(k, hide, 1, 0.055, 0.037);
  for (const q of along(k, 1, [-0.78, -0.42, -0.08, 0.26, 0.6], 0.05)) {
    const m = k.stud("chest", block(0.066, 0.062, 0.026), hide, q.at.x, q.at.y, q.at.z);
    m.quaternion.setFromEuler(new THREE.Euler(0, q.a, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), q.lean));
    const flap = k.stud("chest", block(0.07, 0.04, 0.03), hide, 0, 0, 0);
    flap.quaternion.copy(m.quaternion);
    flap.position.copy(m.position).add(new THREE.Vector3(0, 0.014, 0.0025).applyQuaternion(m.quaternion));
    const stud = new THREE.Vector3(0, -0.002, 0.018).applyQuaternion(m.quaternion).add(m.position);
    k.stud("chest", new THREE.SphereGeometry(0.0045, 8, 6), brass, stud.x, stud.y, stud.z);
  }
}
/** Two belts of loose cartridges crossed on the chest. */
export function crossedCartridges(k: Kit, color: string) {
  const hide = M.leather(color, true), brass = M.metal("#c79c49", 0.82), rounds = cluster(k, "chest", brass);
  for (const [s, off] of [[1, 0.036], [-1, 0.043]]) {
    sling(k, hide, s, 0.05, off);
    for (const q of along(k, s, steps(-0.95, 0.95, 21), off + 0.008)) {
      if (s === 1 && Math.abs(q.at.x) < 0.028) continue; // (hidden where the other belt crosses)
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, q.a, 0)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), q.lean)));
      rounds.put(cartridge(0.042, 0.0056), q.at.x, q.at.y, q.at.z, [e.x, e.y, e.z]);
    }
  }
  rounds.done();
}

/** Three upright magazine pouches in a row, with their flaps. `h` is the height of their middle. */
function magazines(k: Kit, stuff: Stuff, h: number, off: number, angles: number[], size: [number, number, number], bone: string, flap = true) {
  const dark = M.plain("#141414", 0.7);
  for (const a of angles) {
    const p = onTrunk(k, h, a, off + size[2] / 2), q = onTrunk(k, h + size[1] * 0.3, a, off + size[2] + 0.002);
    k.stud(bone, block(...size), stuff, p.x, p.y, p.z, [0, a, 0]);
    if (flap) k.stud(bone, block(size[0] * 1.05, size[1] * 0.45, 0.005), stuff, q.x, q.y, q.z, [0, a, 0]);
    else k.stud(bone, new THREE.BoxGeometry(size[0] * 0.8, 0.05, size[2] * 0.7), dark, p.x, p.y + size[1] / 2 + 0.012, p.z, [0, a, 0]);
  }
}

/** A modern plate carrier: armour plates front and back, straps, magazines, a radio, and a pistol belt. */
export function plateCarrier(k: Kit, color: string, dark: string) {
  const y = k.t.y, front = k.body.at("chest").z, stuff = M.cloth(color, "linen", true), web = M.cloth(dark, "linen", true), black = M.plain("#17181a", 0.6), top = y.neck - 0.085, low = y.belt + 0.115;
  const cut = { neck: -0.03, armhole: -0.03, bottom: low - 0.03 }, plate = (wide: number) => (x: number, h: number) => Math.min(wide - Math.abs(x), h - low, top - h, (top - h + wide - Math.abs(x) - 0.045) * 0.7);
  for (const s of [1, -1]) cutOut(k, "plate", cut, stuff, 0.05, [(x, h, z) => Math.min((z - front) * s, plate(0.145)(x, h))], 0.014);
  cutOut(k, "cummerbund", { ...cut, armhole: 0.02 }, web, 0.04, [(_x, h) => Math.min(h - low - 0.012, low + 0.135 - h)], 0.007, 40);
  for (const s of [-1, 1]) cutOut(k, "shoulder-strap", { neck: 0.0, armhole: 0.0, bottom: top - 0.05 }, web, 0.045, [(x) => 0.027 - Math.abs(x * s - 0.098)], 0.009);
  // Rows of webbing on the plate.
  for (let i = 0; i < 3; i++) for (const s of [1, -1]) cutOut(k, "webbing", cut, web, 0.0525, [(x, h, z) => Math.min((z - front) * s, 0.128 - Math.abs(x), 0.0115 - Math.abs(h - top + 0.055 + i * 0.036))], 0.002);
  magazines(k, stuff, low + 0.065, 0.054, [-0.46, 0, 0.46], [0.07, 0.125, 0.03], "spine", false);
  const r = onTrunk(k, low + 0.09, 1.25, 0.062);
  k.stud("spine", block(0.05, 0.13, 0.038), stuff, r.x, r.y, r.z, [0, 1.25, 0]);
  k.stud("spine", new THREE.CylinderGeometry(0.0045, 0.006, 0.17, 8), black, r.x, r.y + 0.14, r.z);
  // Duty belt, and a pistol on the thigh.
  k.band("belt", web, { bottom: y.belt - 0.032, top: y.belt + 0.014, off: 0.036, hem: 0.007, hold: k.bone("hips"), rows: 2 });
  for (const a of [0.75, 1.2]) pouch(k, stuff, y.belt - 0.03, a, 0.043, [0.045, 0.1, 0.028], stuff);
  pouch(k, stuff, y.belt - 0.05, 2.5, 0.043, [0.14, 0.13, 0.06], stuff); // first aid
  const h = k.t.limb("thigh", "R").point(0.09, 1.5, 0.05);
  k.stud("thigh.R", new THREE.BoxGeometry(0.034, 0.16, 0.075, 2, 3, 2), black, h[0], h[1], h[2]);
  k.stud("thigh.R", new THREE.BoxGeometry(0.026, 0.06, 0.036), black, h[0], h[1] + 0.105, h[2] - 0.014, [0.3, 0, 0]);
  for (const at of [0.1, 0.17]) k.onLimb("thigh-strap", "thigh", "R", web, { from: at - 0.012, to: at + 0.012, a0: -PI, a1: PI, cols: 32, rows: 2, off: () => 0.0385, hold: k.bone("thigh.R"), hem: 0.003 });
}

/** The canvas chest rig made for Kalashnikov magazines: three long pouches, small ones beside them, straps crossed behind. */
export function chestRig(k: Kit, color: string) {
  const y = k.t.y, stuff = M.cloth(color, "linen", true), front = k.body.at("chest").z, h = y.belt + 0.155;
  cutOut(k, "rig", { neck: -0.03, armhole: 0.02, bottom: h - 0.13 }, stuff, 0.043, [(_x, hh) => Math.min(hh - h + 0.085, h + 0.075 - hh)], 0.005, 40);
  magazines(k, stuff, h, 0.046, [-0.58, 0, 0.58], [0.082, 0.18, 0.03], "spine");
  magazines(k, stuff, h - 0.03, 0.046, [-1.12, 1.12], [0.055, 0.1, 0.03], "spine");
  const line = (hh: number, z: number) => (z > front ? 0.088 : 0.088 * smooth(hh, y.belt + 0.2, y.neck));
  for (const s of [-1, 1]) cutOut(k, "rig-strap", { neck: -0.004, armhole: -0.004, bottom: h + 0.05 }, stuff, 0.045, [(x, hh, z) => x * s - line(hh, z) + 0.016, (x, hh, z) => line(hh, z) + 0.016 - x * s], 0.004);
}

/** Wooden powder bottles hanging on cords from a strap: one charge in each. */
export function powderBottles(k: Kit, color: string) {
  const hide = M.leather(color), wood = M.wood("#6e4526"), cord = M.plain("#b9a77c", 0.9), bottles = cluster(k, "chest", wood), cords = cluster(k, "chest", cord);
  sling(k, hide, 1, 0.036, 0.047);
  for (const q of along(k, 1, [-0.86, -0.62, -0.38, -0.14, 0.1, 0.34, 0.58, 0.82], 0.064)) {
    bottles.put(new THREE.LatheGeometry([[0.002, -0.038], [0.0125, -0.034], [0.0145, 0.0], [0.013, 0.022], [0.0145, 0.026], [0.0145, 0.036], [0.006, 0.04], [0.001, 0.041]].map(([r, v]) => new THREE.Vector2(r, v)), 14), q.at.x, q.at.y - 0.055, q.at.z + 0.004);
    for (const w of [-1, 1]) cords.put(new THREE.CylinderGeometry(0.0016, 0.0016, 0.052, 5), q.at.x + w * 0.008, q.at.y - 0.014, q.at.z - 0.002, [0, 0, w * 0.28]);
  }
  bottles.done();
  cords.done();
  // Bullet bag and coil of match on the belt.
  pouch(k, hide, k.t.y.belt - 0.07, -1.35, 0.055, [0.085, 0.1, 0.04], hide);
  const p = onTrunk(k, k.t.y.belt - 0.09, 1.5, 0.075);
  for (let i = 0; i < 4; i++) k.stud("hips", new THREE.TorusGeometry(0.05 - i * 0.003, 0.0042, 6, 26).rotateY(PI / 2), cord, p.x + i * 0.005 - 0.008, p.y, p.z, [0, 0.05 * i, 0.08 * (i - 1.5)]);
}

/** Leather belt with a round pouch for a spare drum, and a flask behind. */
export function drumPouch(k: Kit, color: string) {
  const y = k.t.y, hide = M.leather("#3a2a1c", true), canvas = M.cloth(color, "linen", true);
  k.band("belt", hide, { bottom: y.belt - 0.03, top: y.belt + 0.014, off: 0.044, hem: 0.006, hold: k.bone("hips"), rows: 2 });
  const b = onTrunk(k, y.belt - 0.008, 0, 0.051), p = onTrunk(k, y.belt - 0.105, 1.35, 0.085);
  k.stud("hips", new THREE.TorusGeometry(0.029, 0.0045, 6, 4).rotateZ(PI / 4), M.metal("#8f8a78", 0.5), b.x, b.y, b.z);
  k.stud("hips", new THREE.CylinderGeometry(0.086, 0.086, 0.062, 30).rotateX(PI / 2), canvas, p.x, p.y, p.z, [0, 1.35, 0]);
  k.stud("hips", new THREE.CylinderGeometry(0.089, 0.089, 0.068, 30, 1, true, PI * 0.55, PI * 0.9).rotateX(PI / 2), canvas, p.x, p.y, p.z, [0, 1.35, 0]);
  for (const w of [-0.03, 0.03]) k.stud("hips", new THREE.BoxGeometry(0.018, 0.1, 0.008), hide, p.x - 0.03, p.y + 0.08, p.z + w, [0, 1.35, 0]);
  button(k, M.leather("#1d1713"), y.belt - 0.115, 1.35, 0.12, 0.009);
  const c = onTrunk(k, y.belt - 0.11, -2.3, 0.09);
  k.stud("hips", new THREE.CapsuleGeometry(0.048, 0.075, 6, 16).scale(1, 1, 0.62), canvas, c.x, c.y, c.z, [0, -2.3, 0]);
}

/** A cow's horn full of powder and a buckskin bag on thin straps, hanging at the right side. */
export function powderHorn(k: Kit, color: string) {
  const y = k.t.y, hide = M.leather(color, true), horn = M.plain("#c9b48a", 0.4), tip = M.plain("#2a211a", 0.4);
  sling(k, hide, 1, 0.024, 0.053);
  pouch(k, hide, y.belt - 0.11, -1.35, 0.06, [0.15, 0.14, 0.035], hide);
  const p = onTrunk(k, y.belt - 0.02, -1.2, 0.105), path = new THREE.CatmullRomCurve3([[-0.11, -0.045], [-0.03, -0.055], [0.05, -0.03], [0.12, 0.035]].map(([z, h]) => new THREE.Vector3(0, h, z))), geo = new THREE.TubeGeometry(path, 40, 0.032, 16), pos = geo.attributes.position;
  // Thick at the plug, thin at the spout.
  for (let i = 0; i < pos.count; i++) {
    const v = Math.floor(i / 17) / 40, c = path.getPointAt(v), r = 1 - 0.78 * v ** 0.85;
    pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * r, c.y + (pos.getY(i) - c.y) * r, c.z + (pos.getZ(i) - c.z) * r);
  }
  geo.computeVertexNormals();
  k.stud("hips", geo, horn, p.x, p.y, p.z);
  k.stud("hips", new THREE.SphereGeometry(0.0315, 16, 10).scale(1, 1, 0.45), M.wood("#6a4527"), p.x, p.y - 0.045, p.z - 0.11);
  k.stud("hips", new THREE.CylinderGeometry(0.007, 0.0095, 0.035, 10).rotateX(PI / 2 - 0.75), tip, p.x, p.y + 0.042, p.z + 0.128);
}

/** A neckerchief: a roll of cloth round the neck, knotted in front with two short ends. */
export function scarf(k: Kit, color: string, off: number) {
  const y = k.t.y, stuff = M.cloth(color, "linen", true), front = k.body.at("neck").z;
  k.wear("scarf", { neck: 0.046, bottom: y.neck - 0.05, armhole: -0.085 }, stuff, { off: (_i, x, h) => off + 0.014 + 0.007 * Math.sin(h * 170 + x * 40), smooth: 9, hem: 0.006, see: true });
  const p = onTrunk(k, y.neck - 0.028, 0, off + 0.026);
  k.stud("chest", new THREE.SphereGeometry(0.018, 12, 8).scale(1.1, 0.85, 0.8), stuff, p.x, p.y, Math.max(p.z, front + 0.06));
  for (const [s, long] of [[-1, 0.12], [1, 0.1]]) k.add("scarf-end", k.sheet(5, 8, (u, v) => {
    const h = p.y - 0.006 - v * long, x = s * (0.006 + v * 0.03) + (u - 0.5) * (0.018 + 0.045 * Math.sin(Math.min(1, v * 1.3) * PI * 0.62)), q = onTrunk(k, h, Math.asin(Math.max(-0.9, Math.min(0.9, x / 0.13))), off + 0.022);
    return [x, h, q.z + 0.004 * Math.sin(u * 9 + v * 4)];
  }, k.bone("chest"), 0.15), stuff);
}
