/** Guns from the matchlock to the cowboy's Winchester: tanegashima, arquebus, long rifle, trapdoor carbine, lever-actions and revolvers. */
import * as THREE from "three";
import { add, blued, box, brass, bright, guard, lockwork, loft, matchwork, mouth, plate, shared, tube, V, walnut } from "./duelGunParts";
import type { WeaponModel } from "./duelWeapons";
import * as M from "./human/materials";

const PI = Math.PI;
const maple = () => shared("maple", () => M.wood("#8a4a22"));
const redOak = () => shared("redoak", () => M.wood("#6b2f1a"));
const browned = () => shared("browned", () => M.metal("#5a4a3e", 0.45));

/** A ramrod in its groove, and its twin for the loader's hand. */
function ramrod(g: THREE.Object3D, from: number, muzzle: number, barrel: number, z: number, mat: THREE.Material) {
  const stowed = add(g, tube(from, muzzle - 0.03, 0.0042, 0.0042, 8), mat, 0, 0, z), rod = add(g, tube(-(muzzle - 0.06), 0, 0.0042, 0.0042, 8), mat, 0, 0, barrel);
  rod.visible = false;
  return { rod, stowed };
}
const eight = (from: number, to: number, r0: number, r1: number) => {
  const geo = new THREE.CylinderGeometry(r1, r0, to - from, 8, 1).rotateY(PI / 8).toNonIndexed();
  geo.computeVertexNormals();
  return geo.translate(0, (from + to) / 2, 0);
};

/** The Japanese matchlock: a heavy eight-sided barrel and a stock that stops at the cheek. */
function tanegashima(): WeaponModel {
  const g = new THREE.Group(), z = -0.034, muzzle = 0.95, iron = browned();
  add(g, loft([[-0.16, 0.05, 0.026, 0.0165], [-0.13, 0.045, 0.031, 0.0185], [-0.07, 0.018, 0.026, 0.0175], [0, -0.002, 0.0225, 0.0175], [0.07, -0.008, 0.026, 0.021], [0.2, -0.012, 0.0245, 0.0215], [0.5, -0.017, 0.019, 0.0185], [muzzle - 0.05, -0.02, 0.0165, 0.0165]]), redOak());
  add(g, eight(0.05, muzzle, 0.0175, 0.0145), iron, 0, 0, z);
  add(g, eight(muzzle - 0.03, muzzle + 0.004, 0.0165, 0.0185), iron, 0, 0, z);
  mouth(g, muzzle + 0.004, z, 0.008);
  for (const y of [0.3, 0.52, 0.74]) add(g, loft([[y, -0.018, 0.0235, 0.0215], [y + 0.012, -0.018, 0.0235, 0.0215]]), brass());
  add(g, box(0.008, 0.02, 0.009), iron, 0, 0.17, z - 0.019);
  add(g, box(0.005, 0.014, 0.009), iron, 0, muzzle - 0.03, z - 0.019);
  // Inlaid brass clouds on the stock.
  for (const [y, r] of [[0.24, 0.011], [0.42, 0.009], [0.6, 0.008]]) for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(r, 0.0016, 5, 20, PI * 1.6).rotateY(PI / 2), brass(), s * 0.0205, y, -0.008);
  const cock = matchwork(g, 0.115, -0.014, 0.0225, brass());
  guard(g, brass(), 0.02, 0.016, 0.028);
  const { rod, stowed } = ramrod(g, 0.35, muzzle, z, 0.0, redOak());
  return { object: g, edge: [muzzle - 0.2, muzzle], offhand: 0.4, handle: V(0, 0.75, -0.66), gun: { muzzle: V(0, muzzle, z), lock: V(-0.035, 0.15, -0.032), butt: V(0, -0.29, 0.045), load: "ram", pan: true, smoke: 1, rod, stowed, cock } };
}

/** The arquebus of the Italian wars: a short, drooping butt, a plain round barrel and a long trigger bar. */
function arquebus(): WeaponModel {
  const g = new THREE.Group(), z = -0.034, muzzle = 0.86;
  add(g, loft([[-0.32, 0.098, 0.042, 0.02], [-0.29, 0.09, 0.047, 0.023], [-0.17, 0.045, 0.034, 0.0215], [-0.06, 0.008, 0.024, 0.0195], [0.04, -0.005, 0.0245, 0.021], [0.15, -0.011, 0.0265, 0.0235], [0.4, -0.016, 0.021, 0.02], [muzzle - 0.1, -0.02, 0.0165, 0.0165]]), walnut());
  add(g, eight(0.06, 0.34, 0.0185, 0.0165), browned(), 0, 0, z);
  add(g, tube(0.33, muzzle, 0.0155, 0.0125), browned(), 0, 0, z);
  for (const y of [0.34, muzzle - 0.02]) add(g, new THREE.TorusGeometry(y < 0.5 ? 0.0158 : 0.0135, 0.0028, 7, 24).rotateX(PI / 2), browned(), 0, y, z);
  mouth(g, muzzle, z, 0.0085);
  add(g, box(0.004, 0.012, 0.008), brass(), 0, muzzle - 0.05, z - 0.014);
  const cock = matchwork(g, 0.115, -0.012, 0.0235, browned());
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.1, 0.015), V(0, 0.05, 0.03), V(0, -0.03, 0.044), V(0, -0.08, 0.058)]), 16, 0.0035, 7), browned()); // trigger bar
  const { rod, stowed } = ramrod(g, 0.35, muzzle, z, 0.0, walnut());
  return { object: g, edge: [muzzle - 0.2, muzzle], offhand: 0.38, handle: V(0, 0.82, -0.57), gun: { muzzle: V(0, muzzle, z), lock: V(-0.036, 0.15, -0.03), butt: V(0, -0.325, 0.095), load: "ram", pan: true, smoke: 1, rod, stowed, cock } };
}

/** The Kentucky rifle: slim curly maple, a barrel over a metre long, brass patch box and a crescent butt. */
function longRifle(): WeaponModel {
  const g = new THREE.Group(), z = -0.032, muzzle = 1.13;
  add(g, loft([[-0.36, 0.094, 0.058, 0.0185], [-0.3, 0.082, 0.052, 0.0205], [-0.17, 0.044, 0.034, 0.0195], [-0.05, 0.007, 0.0215, 0.0165], [0.04, -0.003, 0.022, 0.0185], [0.12, -0.009, 0.0255, 0.0215], [0.26, -0.013, 0.021, 0.018], [0.6, -0.018, 0.0165, 0.0155], [muzzle - 0.03, -0.02, 0.0145, 0.0145]]), maple());
  add(g, loft([[-0.369, 0.094, 0.06, 0.0195], [-0.357, 0.094, 0.06, 0.0195]]), brass());
  add(g, plate([[-0.066, -0.3], [-0.096, -0.3], [-0.078, -0.19], [-0.048, -0.2]], 0.004), brass(), -0.0205); // patch box
  add(g, eight(0.08, muzzle, 0.0138, 0.0128), browned(), 0, 0, z);
  mouth(g, muzzle, z, 0.0058);
  for (const y of [0.45, 0.68, 0.9]) add(g, loft([[y, -0.018, 0.0178, 0.0168], [y + 0.025, -0.018, 0.0178, 0.0168]]), brass());
  add(g, loft([[muzzle - 0.055, -0.02, 0.0155, 0.0155], [muzzle - 0.028, -0.02, 0.0155, 0.0155]]), bright());
  add(g, box(0.012, 0.016, 0.006), browned(), 0, 0.3, z - 0.015);
  add(g, box(0.003, 0.014, 0.007), bright(), 0, muzzle - 0.05, z - 0.015);
  const cock = lockwork(g, 0.115, -0.012, 0.0205, true, browned(), 0.92);
  guard(g, brass(), 0.03, 0.016, 0.034);
  const { rod, stowed } = ramrod(g, 0.35, muzzle, z, -0.001, shared("hickory", () => M.wood("#a77a45")));
  return { object: g, edge: [muzzle - 0.2, muzzle], offhand: 0.4, handle: V(0, 0.86, -0.5), gun: { muzzle: V(0, muzzle, z), lock: V(-0.033, 0.15, -0.03), butt: V(0, -0.366, 0.075), load: "ram", pan: true, smoke: 0.8, rod, stowed, cock } };
}

/** The single-shot cavalry carbine of 1873: a hinged breech that flips up like a trapdoor. */
function trapdoor(): WeaponModel {
  const g = new THREE.Group(), z = -0.032, muzzle = 0.72, steel = blued();
  add(g, loft([[-0.345, 0.058, 0.06, 0.0225], [-0.28, 0.051, 0.056, 0.0245], [-0.15, 0.024, 0.035, 0.0215], [-0.04, 0.003, 0.023, 0.018], [0.05, -0.004, 0.024, 0.0205], [0.13, -0.009, 0.027, 0.023], [0.28, -0.012, 0.0235, 0.021], [0.45, -0.018, 0.0165, 0.017]]), walnut());
  add(g, loft([[-0.354, 0.058, 0.061, 0.0235], [-0.342, 0.058, 0.061, 0.0235]]), steel);
  add(g, tube(0.17, muzzle, 0.0142, 0.0105), steel, 0, 0, z);
  add(g, loft([[0.06, z, 0.012, 0.0145], [0.08, z, 0.016, 0.017], [0.185, z, 0.016, 0.017]]), steel);
  mouth(g, muzzle, z, 0.0062);
  add(g, loft([[0.4, -0.018, 0.021, 0.0185], [0.42, -0.018, 0.0205, 0.018]]), steel);
  const breech = new THREE.Group();
  breech.position.set(0, 0.168, z - 0.014);
  g.add(breech);
  add(breech, box(0.022, 0.07, 0.012), steel, 0, -0.038, 0.002);
  add(breech, new THREE.CapsuleGeometry(0.004, 0.016, 4, 8).rotateZ(PI / 2), steel, -0.02, -0.073, 0.002);
  add(g, box(0.016, 0.045, 0.01), steel, 0, 0.24, z - 0.017);
  add(g, box(0.003, 0.016, 0.011), steel, 0, muzzle - 0.025, z - 0.015);
  const cock = lockwork(g, 0.1, -0.012, 0.022, false, steel);
  guard(g, steel, 0.03, 0.018);
  // The ring on the left for the trooper's sling.
  add(g, tube(0, 0.1, 0.003), steel, 0.0225, 0.04, -0.01);
  add(g, new THREE.TorusGeometry(0.014, 0.0022, 6, 20).rotateY(PI / 2), steel, 0.028, 0.06, 0.004);
  return { object: g, edge: [muzzle - 0.1, muzzle], offhand: 0.3, handle: V(0, 0.84, -0.54), gun: { muzzle: V(0, muzzle, z), lock: V(-0.01, 0.14, z - 0.018), butt: V(0, -0.35, 0.046), load: "clip", pan: false, smoke: 0.7, breech, cock } };
}

/** A Winchester: brass or steel frame, a tube of cartridges under the barrel, and a lever that throws open. */
function leverGun(short: boolean): WeaponModel {
  const g = new THREE.Group(), z = -0.036, muzzle = short ? 0.66 : 0.76, steel = blued(), frame = steel;
  add(g, loft([[-0.33, 0.066, 0.056, 0.0185], [-0.28, 0.059, 0.053, 0.0205], [-0.14, 0.024, 0.031, 0.019], [-0.02, -0.008, 0.021, 0.016]]), walnut());
  add(g, loft([[-0.338, 0.066, 0.058, 0.0195], [-0.327, 0.066, 0.058, 0.0195]]), steel);
  add(g, plate(short ? [[-0.004, -0.03], [0.036, -0.03], [0.056, 0.03], [0.056, 0.2], [-0.012, 0.2], [-0.012, 0.03]] : [[-0.004, -0.03], [0.03, -0.035], [0.05, 0.0], [0.056, 0.05], [0.056, 0.2], [-0.018, 0.2], [-0.018, 0.04]], 0.031), frame);
  add(g, plate([[0.002, 0.06], [0.04, 0.06], [0.04, 0.17], [0.002, 0.17]], 0.034), frame);
  add(g, plate([[0.006, 0.135], [0.024, 0.135], [0.024, 0.165], [0.006, 0.165]], 0.0355), brass()); // loading gate
  add(g, short ? tube(0.2, muzzle, 0.0115, 0.0088) : eight(0.2, muzzle, 0.0135, 0.012), steel, 0, 0, z);
  add(g, tube(0.2, muzzle - 0.02, 0.0088), steel, 0, 0, z + 0.025);
  add(g, loft([[0.2, z + 0.023, 0.0215, 0.0195], [0.22, z + 0.023, 0.0215, 0.02], [0.41, z + 0.023, 0.0175, 0.0175]]), walnut());
  for (const y of [0.405, muzzle - 0.05]) add(g, loft([[y, z + 0.014, 0.027, 0.0165], [y + 0.014, z + 0.014, 0.027, 0.0165]]), steel);
  mouth(g, muzzle, z, 0.0058);
  add(g, box(0.012, 0.03, 0.007), steel, 0, 0.24, z - 0.016);
  add(g, box(0.003, 0.014, 0.012), steel, 0, muzzle - 0.025, z - 0.014);
  add(g, plate([[0.05, -0.02], [0.068, -0.03], [0.072, -0.022], [0.058, 0.0]], 0.009), steel); // hammer
  // The lever: a loop the fingers sit in, hinged in front of the trigger.
  const lever = new THREE.Group();
  lever.position.set(0, 0.075, 0.018);
  g.add(lever);
  add(lever, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, -0.02, 0.022), V(0, -0.05, 0.02), V(0, -0.062, 0.004), V(0, -0.075, 0.022), V(0, -0.11, 0.036), V(0, -0.15, 0.034), V(0, -0.165, 0.018), V(0, -0.14, 0.008), V(0, -0.09, -0.004), V(0, -0.06, 0.002)]), 60, 0.0042, 8).scale(1.5, 1, 1), steel);
  add(g, box(0.004, 0.006, 0.022), steel, 0, 0.042, 0.022);
  return { object: g, edge: [muzzle - 0.1, muzzle], offhand: 0.31, handle: V(0, 0.8, -0.6), gun: { muzzle: V(0, muzzle, z), lock: V(-0.016, 0.12, z), butt: V(0, -0.335, 0.058), load: "shells", pan: false, smoke: short ? 0 : 0.5, lever, feed: V(-0.03, 0.15, -0.014) } };
}

/** A revolver. Colt's Peacemaker, the cap-and-ball Navy, or the big top-break Webley. */
function revolver(kind: "peacemaker" | "navy" | "webley", nickel = false): WeaponModel {
  const g = new THREE.Group(), z = -0.058, muzzle = kind === "webley" ? 0.215 : kind === "navy" ? 0.255 : 0.235, steel = nickel ? shared("nickel", () => M.metal("#d6d3cb", 0.95)) : blued(), start = 0.095;
  // Plough-handle grip that rolls back in the hand (the Webley's is a bird's head).
  add(g, loft(kind === "webley" ? [[-0.066, 0.052, 0.018, 0.0145], [-0.05, 0.035, 0.022, 0.0165], [-0.018, 0.0, 0.021, 0.015], [0.012, -0.034, 0.02, 0.0125]] : [[-0.058, 0.066, 0.017, 0.0165], [-0.044, 0.046, 0.021, 0.0165], [-0.02, 0.008, 0.019, 0.014], [0.006, -0.028, 0.018, 0.0125]]), kind === "webley" ? shared("vulcanite", () => M.plain("#201a17", 0.5)) : walnut());
  if (kind === "navy") guard(g, brass(), 0.05, -0.024, 0.03);
  else guard(g, steel, 0.05, -0.024, 0.03);
  // Frame: over the cylinder, except on the open-topped Navy.
  add(g, plate([[0.018, -0.008], [0.062, -0.012], [0.08, 0.008], [0.08, 0.032], [0.022, 0.032]], 0.021), steel);
  add(g, plate([[0.018, 0.02], [0.028, 0.02], [0.028, start + 0.02], [0.018, start + 0.02]], 0.02), steel);
  if (kind !== "navy") add(g, plate([[0.08, 0.02], [0.087, 0.03], [0.087, start], [0.08, start]], 0.014), steel);
  add(g, plate([[0.024, start - 0.012], [0.078, start - 0.012], [0.078, start + 0.012], [0.03, start + 0.03]], 0.02), steel);
  // Six chambers.
  const drum = new THREE.Group();
  drum.position.set(0, 0, z + 0.004);
  g.add(drum);
  add(drum, tube(0.036, start - 0.014, 0.0212, 0.0212, 24), kind === "navy" ? bright() : steel);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * PI * 2;
    add(drum, new THREE.CapsuleGeometry(0.0042, 0.026, 4, 8), shared("bore", () => M.plain("#060606", 0.9)), Math.sin(a) * 0.0205, start - 0.03, Math.cos(a) * 0.0205);
  }
  add(g, kind === "navy" ? eight(start, muzzle, 0.0098, 0.0092) : tube(start, muzzle, 0.0092, 0.0082), steel, 0, 0, z - 0.012);
  mouth(g, muzzle, z - 0.012, 0.0055);
  if (kind === "webley") add(g, plate([[0.082, start], [0.086, start], [0.084, muzzle - 0.01], [0.08, muzzle - 0.01]], 0.006), steel);
  else add(g, tube(start, muzzle - 0.05, 0.005), steel, kind === "navy" ? 0 : -0.008, 0, z + 0.004); // ejector or loading lever
  add(g, plate([[0, 0], [0.012, -0.004], [0.012, -0.014], [0, -0.02]], 0.003), steel, 0, muzzle - 0.004, z - 0.019);
  const cock = new THREE.Group();
  cock.position.set(0, 0.0, z - 0.004);
  g.add(cock);
  add(cock, plate([[-0.012, 0.008], [0.014, 0.006], [0.026, -0.012], [0.032, -0.024], [0.026, -0.026], [0.012, -0.008], [-0.012, -0.004]], 0.008), steel);
  return { object: g, edge: [muzzle - 0.08, muzzle], offhand: 0, handle: V(0, 0.4, -0.92), gun: { muzzle: V(0, muzzle, z - 0.012), lock: V(0, 0.03, z - 0.02), butt: null, load: "shells", pan: false, smoke: kind === "webley" ? 0 : 0.45, cock, feed: V(-0.03, 0.04, z) } };
}

/** Every gun in this file, by name. Null = not one of these. */
export function oldGun(n: string): WeaponModel | null {
  if (/revolver|peacemaker|six-?shooter/.test(n)) return revolver(/webley|enfield/.test(n) ? "webley" : /navy|brace|cap/.test(n) ? "navy" : "peacemaker", /nickel/.test(n));
  if (/tanegashima|teppo/.test(n)) return tanegashima();
  if (/arquebus|hackbut|caliver/.test(n)) return arquebus();
  if (/long rifle|kentucky|pennsylvania/.test(n)) return longRifle();
  if (/winchester|lever|henry/.test(n) && !/shotgun|trench/.test(n)) return leverGun(/30|94|carbine/.test(n));
  if (/springfield c|trapdoor/.test(n)) return trapdoor();
  return null;
}
