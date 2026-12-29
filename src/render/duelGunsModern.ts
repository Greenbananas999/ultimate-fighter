/** Guns with magazines: submachine guns, assault rifles, a semi-automatic carbine, a pump shotgun, the Lee-Enfield and automatic pistols. */
import * as THREE from "three";
import { add, beech, blued, box, brass, bright, guard, knifeBayonet, loft, mouth, parkerized, pistolGrip, plate, polymer, shared, sights, tan, trigger, tube, V, walnut } from "./duelGunParts";
import type { WeaponModel } from "./duelWeapons";
import * as M from "./human/materials";

const PI = Math.PI;
export const grip = V(0, 0.28, -0.96);
export const redwood = () => shared("redwood", () => M.wood("#7d3f1e"));
const glass = () => shared("lens", () => M.plain("#30161c", 0.08));

/** A curved magazine: `bend` metres forward at the bottom, hanging `long` below. */
export function curvedMag(mat: THREE.Material, wide: number, deep: number, long: number, bend: number) {
  const front: [number, number][] = [], back: [number, number][] = [], n = 10;
  for (let i = 0; i <= n; i++) {
    const v = i / n, f = bend * v * v;
    front.push([-long * v + f * 0.12, wide / 2 + f]);
    back.push([-long * v - f * 0.12, -wide / 2 + f]);
  }
  const g = new THREE.Group();
  add(g, plate([...front, ...back.reverse()], deep), mat);
  for (const s of [-1, 1]) for (const o of [-0.28, 0.02, 0.3]) {
    // Pressed ribs down the sides.
    const line = new THREE.CatmullRomCurve3(Array.from({ length: 6 }, (_, i) => V(s * (deep / 2 + 0.0008), wide * o + bend * (i / 5 * 0.85 + 0.08) ** 2, long * (i / 5 * 0.85 + 0.08))));
    add(g, new THREE.TubeGeometry(line, 14, 0.0022, 5), mat);
  }
  return g;
}

/** The Kalashnikov: wooden furniture for the old one, black plastic for the AK-74M. `blade` = metres of knife bayonet past the muzzle. */
export function kalashnikov(black: boolean, blade = 0): WeaponModel {
  const g = new THREE.Group(), z = -0.082, muzzle = black ? 0.63 : 0.575, steel = blued(), wood = black ? polymer() : redwood();
  add(g, plate([[0.05, -0.045], [0.096, -0.045], [0.096, 0.235], [0.05, 0.235], [0.045, 0.1], [0.045, 0.0]], 0.031), steel);
  add(g, loft([[-0.046, z - 0.012, 0.012, 0.014], [-0.03, z - 0.016, 0.0165, 0.0155], [0.17, z - 0.016, 0.0165, 0.0155], [0.185, z - 0.013, 0.013, 0.014]]), steel); // dust cover
  for (let i = 0; i < 6; i++) add(g, box(0.0325, 0.004, 0.004), steel, 0, -0.02 + i * 0.032, z - 0.031);
  add(g, loft(black ? [[-0.29, -0.035, 0.062, 0.0165], [-0.27, -0.036, 0.062, 0.018], [-0.12, -0.058, 0.03, 0.016], [-0.04, -0.066, 0.02, 0.0155]] : [[-0.295, -0.032, 0.058, 0.019], [-0.27, -0.034, 0.056, 0.021], [-0.14, -0.054, 0.03, 0.019], [-0.04, -0.064, 0.021, 0.0165]]), wood);
  add(g, loft([[-0.3, -0.032, 0.059, 0.0195], [-0.292, -0.032, 0.059, 0.0195]]), steel);
  pistolGrip(g, wood, 0.05);
  trigger(g, steel, 0.045, -0.04);
  const mag = curvedMag(black ? polymer() : steel, 0.062, 0.024, 0.2, black ? 0.035 : 0.075);
  mag.position.set(0, 0.125, -0.05);
  g.add(mag);
  add(g, loft([[0.235, -0.07, 0.026, 0.023], [0.26, -0.07, 0.028, 0.0255], [0.4, -0.072, 0.0235, 0.0215]]), wood);
  add(g, loft([[0.24, z - 0.027, 0.013, 0.0155], [0.37, z - 0.027, 0.012, 0.0145]]), wood); // upper handguard
  add(g, tube(0.23, 0.47, 0.0078), steel, 0, 0, z - 0.027);
  add(g, tube(0.23, muzzle, 0.0088, 0.0078), steel, 0, 0, z);
  add(g, box(0.02, 0.028, 0.045), steel, 0, 0.445, z - 0.014);
  add(g, box(0.017, 0.022, 0.05), steel, 0, 0.52, z - 0.018);
  for (const s of [-1, 1]) add(g, box(0.003, 0.012, 0.02), steel, s * 0.008, 0.52, z - 0.048);
  add(g, box(0.003, 0.005, 0.018), steel, 0, 0.52, z - 0.047);
  add(g, box(0.022, 0.055, 0.012), steel, 0, 0.215, z - 0.036).rotation.x = -0.1;
  if (black) {
    add(g, tube(0.575, muzzle, 0.0125), steel, 0, 0, z);
    for (const y of [0.592, 0.612]) for (const s of [-1, 1]) add(g, box(0.004, 0.011, 0.012), shared("bore", () => M.plain("#060606", 0.9)), s * 0.0115, y, z);
  } else add(g, plate([[-0.011, 0], [0.011, 0], [0.011, 0.012], [-0.011, 0.024]], 0.02), steel, 0, muzzle - 0.018, z);
  add(g, tube(0.41, muzzle - 0.03, 0.0026), steel, 0, 0, z + 0.017); // cleaning rod
  const bolt = new THREE.Group();
  g.add(bolt);
  add(bolt, new THREE.CapsuleGeometry(0.0046, 0.018, 4, 8).rotateZ(PI / 2), bright(), -0.026, 0.13, z - 0.006);
  add(bolt, box(0.004, 0.07, 0.012), bright(), -0.0155, 0.1, z - 0.004);
  if (blade) knifeBayonet(g, muzzle, z, muzzle + blade, polymer());
  mouth(g, muzzle, z, 0.005);
  return { object: g, edge: blade ? [muzzle + 0.03, muzzle + blade] : [muzzle - 0.1, muzzle], offhand: 0.32, handle: grip, gun: { muzzle: V(0, muzzle, z), lock: V(-0.02, 0.13, z - 0.01), butt: V(0, -0.3, -0.03), load: "mag", pan: false, smoke: 0, bolt, mag, feed: V(0, 0.15, 0.06), fore: -0.066, sight: 0.05 } };
}

/** A short-barrelled M4 with a red-dot sight and a rail round the barrel. */
function shortM4(): WeaponModel {
  const g = new THREE.Group(), z = -0.078, muzzle = 0.5, black = polymer(), dark = parkerized();
  add(g, plate([[0.048, -0.04], [0.105, -0.045], [0.107, 0.165], [0.088, 0.17], [0.06, 0.165], [0.035, 0.15], [0.035, 0.085], [0.05, 0.075], [0.05, -0.02]], 0.028), dark);
  add(g, tube(-0.2, -0.04, 0.0145), dark, 0, 0, z); // stock tube
  add(g, plate([[0.095, -0.29], [0.095, -0.11], [0.062, -0.12], [0.025, -0.245], [-0.025, -0.28], [-0.028, -0.3], [0.09, -0.3]], 0.034), tan());
  pistolGrip(g, black, 0.05, 0.026);
  trigger(g, dark, 0.045, -0.044);
  const mag = curvedMag(tan(), 0.06, 0.022, 0.165, 0.03);
  mag.position.set(0, 0.118, -0.045);
  g.add(mag);
  // Rail: a ribbed square tube.
  add(g, loft([[0.165, z, 0.0265, 0.0265], [0.39, z, 0.0255, 0.0255]], 0.45), tan());
  for (let i = 0; i < 26; i++) add(g, box(0.02, 0.005, 0.006), i > 15 ? tan() : dark, 0, -0.035 + i * 0.0165, z - 0.0305);
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) add(g, box(0.006, 0.005, 0.018), tan(), s * 0.0285, 0.18 + i * 0.0165, z);
  add(g, tube(0.38, muzzle, 0.0085), dark, 0, 0, z);
  add(g, tube(0.455, muzzle, 0.0115, 0.0115, 10), dark, 0, 0, z);
  // Red-dot sight on its mount, and a lamp on the side.
  add(g, box(0.024, 0.04, 0.016), black, 0, 0.09, z - 0.039);
  add(g, new THREE.CylinderGeometry(0.0185, 0.0185, 0.07, 20, 1, true), shared("sighttube", () => new THREE.MeshStandardMaterial({ color: "#1a1b1d", roughness: 0.6, side: THREE.DoubleSide })), 0, 0.09, z - 0.066);
  for (const y of [0.057, 0.123]) add(g, new THREE.TorusGeometry(0.0182, 0.002, 6, 22).rotateX(PI / 2), black, 0, y, z - 0.066);
  add(g, new THREE.CylinderGeometry(0.0165, 0.0165, 0.002, 20), glass(), 0, 0.12, z - 0.066);
  add(g, tube(0.33, 0.43, 0.012, 0.0145), black, 0.036, 0, z + 0.004);
  add(g, box(0.012, 0.03, 0.014), dark, 0, 0.35, z - 0.038); // folded sight
  const bolt = new THREE.Group();
  g.add(bolt);
  add(bolt, box(0.05, 0.012, 0.008), dark, 0, -0.045, z - 0.023);
  mouth(g, muzzle, z, 0.005);
  return { object: g, edge: [muzzle - 0.1, muzzle], offhand: 0.29, handle: grip, gun: { muzzle: V(0, muzzle, z), lock: V(-0.016, 0.1, z), butt: V(0, -0.3, -0.035), load: "mag", pan: false, smoke: 0, bolt, mag, feed: V(0, 0.13, 0.055), fore: -0.07, sight: 0.066 } };
}

/** A round drum magazine lying across under the gun, seen as a disc from the front. */
export function drum(r: number, deep: number, mat: THREE.Material) {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(r, r, deep, 40), mat);
  for (const s of [-1, 1]) {
    add(g, new THREE.TorusGeometry(r - 0.004, 0.004, 6, 40).rotateX(PI / 2), mat, 0, (s * deep) / 2, 0);
    for (let i = 0; i < 6; i++) add(g, new THREE.CapsuleGeometry(0.0028, r * 0.42, 3, 6).rotateX(PI / 2), mat, Math.sin(i * PI / 3) * r * 0.6, s * (deep / 2 + 0.0005), Math.cos(i * PI / 3) * r * 0.6).rotation.y = i * PI / 3;
    add(g, new THREE.CylinderGeometry(0.014, 0.014, 0.006, 18), mat, 0, s * (deep / 2 + 0.002), 0);
  }
  return g;
}

/** The 1921 Thompson: finned barrel, upright foregrip, drum of fifty. */
function thompson(): WeaponModel {
  const g = new THREE.Group(), z = -0.076, muzzle = 0.475, steel = blued(), wood = walnut();
  add(g, plate([[0.04, -0.06], [0.1, -0.06], [0.1, 0.205], [0.058, 0.205], [0.045, 0.16], [0.042, 0.06]], 0.036), steel);
  add(g, loft([[-0.345, -0.012, 0.058, 0.021], [-0.32, -0.014, 0.057, 0.0225], [-0.17, -0.036, 0.034, 0.0195], [-0.06, -0.052, 0.024, 0.0165]]), wood);
  add(g, loft([[-0.352, -0.012, 0.059, 0.0215], [-0.343, -0.012, 0.059, 0.0215]]), steel);
  pistolGrip(g, wood, 0.045, 0.03);
  trigger(g, steel, 0.045, -0.036);
  add(g, tube(0.2, muzzle, 0.0115, 0.0088), steel, 0, 0, z);
  for (let i = 0; i < 17; i++) add(g, new THREE.CylinderGeometry(0.0175 - i * 0.0002, 0.0175 - i * 0.0002, 0.0032, 20), steel, 0, 0.215 + i * 0.0068, z);
  add(g, tube(muzzle - 0.05, muzzle, 0.0135), steel, 0, 0, z); // compensator
  for (let i = 0; i < 4; i++) add(g, box(0.02, 0.004, 0.008), shared("bore", () => M.plain("#060606", 0.9)), 0, muzzle - 0.042 + i * 0.01, z - 0.0115);
  // Foregrip, notched for the fingers.
  add(g, box(0.02, 0.09, 0.012), steel, 0, 0.245, z + 0.024);
  add(g, plate([[0.056, 0.245], [0.056, 0.297], [0.036, 0.294], [0.026, 0.3], [0.012, 0.292], [0, 0.297], [-0.014, 0.287], [-0.028, 0.291], [-0.052, 0.274], [-0.056, 0.246], [-0.02, 0.247]], 0.027), wood);
  const mag = new THREE.Group(), round = drum(0.077, 0.052, steel);
  mag.position.set(0, 0.125, 0.022);
  mag.add(round);
  g.add(mag);
  sights(g, steel, -0.03, 0.4, z - 0.012, 0.02);
  const bolt = new THREE.Group();
  g.add(bolt);
  add(bolt, new THREE.SphereGeometry(0.0085, 14, 10), bright(), 0, 0.11, z - 0.034);
  add(bolt, tube(0, 0.012, 0.004), bright(), 0, 0.11, z - 0.024).rotation.x = -PI / 2;
  mouth(g, muzzle, z, 0.0062);
  return { object: g, edge: [muzzle - 0.1, muzzle], offhand: 0.272, handle: grip, gun: { muzzle: V(0, muzzle, z), lock: V(-0.018, 0.11, z), butt: V(0, -0.35, -0.012), load: "mag", pan: false, smoke: 0, bolt, mag, feed: V(0.06, 0.125, 0.06), foregrip: true, sight: 0.035 } };
}

/** The Soviet PPSh-41: a plain wooden stock, a barrel jacket full of slots and a drum of seventy-one. */
function ppsh(): WeaponModel {
  const g = new THREE.Group(), z = -0.04, muzzle = 0.47, steel = blued();
  add(g, loft([[-0.33, 0.052, 0.06, 0.021], [-0.29, 0.048, 0.057, 0.023], [-0.15, 0.024, 0.036, 0.0215], [-0.04, 0.002, 0.024, 0.0195], [0.04, -0.004, 0.024, 0.022], [0.12, -0.008, 0.022, 0.0225]]), beech());
  add(g, loft([[-0.338, 0.052, 0.061, 0.022], [-0.327, 0.052, 0.061, 0.022]]), steel);
  add(g, loft([[-0.055, z, 0.012, 0.014], [-0.03, z - 0.002, 0.0195, 0.0185], [0.18, z - 0.002, 0.0195, 0.0185], [0.45, z - 0.002, 0.0195, 0.0185], [muzzle, z + 0.002, 0.014, 0.0165]]), steel);
  const slot = shared("bore", () => M.plain("#060606", 0.9));
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) for (const up of [0.008, -0.008]) add(g, new THREE.CapsuleGeometry(0.0042, 0.034, 4, 8).scale(0.3, 1, 1), slot, s * 0.0182, 0.23 + i * 0.058, z - up);
  add(g, tube(0.42, muzzle + 0.004, 0.0075), steel, 0, 0, z);
  const mag = new THREE.Group();
  mag.add(drum(0.076, 0.056, steel));
  add(mag, box(0.03, 0.045, 0.05), steel, 0, 0, -0.075);
  mag.position.set(0, 0.15, 0.078);
  g.add(mag);
  guard(g, steel, 0.03, 0.02, 0.04);
  sights(g, steel, 0.14, 0.43, z - 0.02, 0.016);
  const bolt = new THREE.Group();
  g.add(bolt);
  add(bolt, new THREE.CapsuleGeometry(0.005, 0.022, 4, 8).rotateZ(PI / 2), bright(), -0.029, 0.12, z - 0.004);
  mouth(g, muzzle + 0.004, z, 0.0052);
  return { object: g, edge: [muzzle - 0.1, muzzle], offhand: 0.25, handle: V(0, 0.8, -0.6), gun: { muzzle: V(0, muzzle, z), lock: V(-0.02, 0.12, z), butt: V(0, -0.335, 0.045), load: "mag", pan: false, smoke: 0, bolt, mag, feed: V(0.055, 0.15, 0.1), fore: -0.02, sight: 0.034 } };
}

/** The Simonov carbine, with its blade folded out. */
function simonov(): WeaponModel {
  const g = new THREE.Group(), z = -0.032, muzzle = 0.66, tip = 0.93, steel = blued();
  add(g, loft([[-0.32, 0.055, 0.06, 0.0205], [-0.27, 0.05, 0.057, 0.0225], [-0.13, 0.022, 0.034, 0.021], [-0.03, 0.004, 0.025, 0.0195], [0.06, 0, 0.029, 0.0235], [0.22, -0.001, 0.028, 0.0245], [0.42, -0.008, 0.019, 0.0195]]), redwood());
  add(g, loft([[-0.328, 0.055, 0.061, 0.0215], [-0.317, 0.055, 0.061, 0.0215]]), steel);
  add(g, loft([[-0.01, z - 0.004, 0.012, 0.0145], [0.02, z - 0.006, 0.0185, 0.0175], [0.2, z - 0.006, 0.0185, 0.0175], [0.215, z - 0.004, 0.014, 0.015]]), steel);
  add(g, loft([[0.25, z - 0.022, 0.0115, 0.015], [0.42, z - 0.021, 0.0105, 0.0135]]), redwood());
  add(g, tube(0.2, muzzle, 0.0098, 0.0076), steel, 0, 0, z);
  add(g, tube(0.41, 0.49, 0.0088), steel, 0, 0, z - 0.02);
  add(g, box(0.018, 0.02, 0.034), steel, 0, 0.485, z - 0.01);
  add(g, box(0.014, 0.018, 0.03), steel, 0, muzzle - 0.035, z - 0.014);
  add(g, new THREE.TorusGeometry(0.0095, 0.002, 6, 20).rotateX(PI / 2), steel, 0, muzzle - 0.035, z - 0.036);
  add(g, box(0.02, 0.05, 0.01), steel, 0, 0.235, z - 0.024).rotation.x = -0.1;
  add(g, plate([[-0.025, 0.06], [-0.025, 0.185], [-0.058, 0.17], [-0.05, 0.08]], 0.028), steel); // ten-round magazine
  guard(g, steel, 0.015, 0.026, 0.038);
  // Folding blade under the barrel.
  add(g, box(0.014, 0.05, 0.022), steel, 0, muzzle - 0.05, z + 0.02);
  add(g, plate([[-0.009, 0], [0.009, 0], [0.008, tip - muzzle - 0.05], [0, tip - muzzle]], 0.004), bright(), 0, muzzle, z + 0.02);
  const bolt = new THREE.Group();
  g.add(bolt);
  add(bolt, new THREE.CapsuleGeometry(0.0046, 0.02, 4, 8).rotateZ(PI / 2), bright(), -0.028, 0.16, z - 0.004);
  add(bolt, box(0.026, 0.08, 0.02), bright(), 0, 0.13, z - 0.017);
  mouth(g, muzzle, z, 0.005);
  return { object: g, edge: [muzzle + 0.04, tip], offhand: 0.32, handle: V(0, 0.82, -0.57), gun: { muzzle: V(0, muzzle, z), lock: V(-0.012, 0.13, z - 0.022), butt: V(0, -0.325, 0.045), load: "clip", pan: false, smoke: 0, bolt, sight: 0.036 } };
}

/** A pump-action shotgun. `trench`: the 1897 with its pierced heat shield and long bayonet; otherwise a modern black one. */
function pumpGun(trench: boolean): WeaponModel {
  const g = new THREE.Group(), z = -0.034, muzzle = trench ? 0.66 : 0.6, tip = trench ? 1.08 : muzzle, steel = trench ? parkerized() : polymer(), wood = trench ? walnut() : polymer();
  add(g, loft([[-0.335, 0.056, 0.06, 0.02], [-0.29, 0.051, 0.057, 0.0225], [-0.14, 0.022, 0.032, 0.02], [-0.03, -0.004, 0.0225, 0.018], [0.01, -0.012, 0.022, 0.0175]]), wood);
  add(g, loft([[-0.35, 0.056, 0.061, 0.021], [-0.333, 0.056, 0.061, 0.021]]), trench ? steel : shared("rubber", () => M.plain("#35302c", 0.95)));
  add(g, plate([[-0.012, -0.005], [0.03, -0.02], [0.056, 0.01], [0.056, 0.21], [-0.012, 0.21]], 0.034), steel);
  add(g, box(0.003, 0.06, 0.018), bright(), -0.0175, 0.13, z - 0.004); // ejection port
  add(g, tube(0.2, muzzle, 0.0128, 0.0118), steel, 0, 0, z);
  add(g, tube(0.2, muzzle - (trench ? 0.12 : 0.05), 0.0118), steel, 0, 0, z + 0.029);
  const pump = new THREE.Group();
  g.add(pump);
  add(pump, tube(0.28, 0.42, 0.0205, 0.0205, 22), wood, 0, 0, z + 0.029);
  for (let i = 0; i < 9; i++) add(pump, new THREE.TorusGeometry(0.0205, 0.0018, 5, 22).rotateX(PI / 2), wood, 0, 0.29 + i * 0.015, z + 0.029);
  if (trench) {
    // Pierced steel cover over the barrel, and the adaptor for a long sword bayonet.
    add(g, new THREE.CylinderGeometry(0.0205, 0.0205, 0.3, 24, 1, true, PI * 0.42, PI * 1.16), shared("shield", () => new THREE.MeshStandardMaterial({ color: "#4b4d4a", roughness: 0.75, metalness: 0.5, side: THREE.DoubleSide })), 0, 0.42, z);
    const hole = shared("bore", () => M.plain("#060606", 0.9));
    for (let r = 0; r < 8; r++) for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) add(g, new THREE.CylinderGeometry(0.0042, 0.0042, 0.002, 10).rotateX(PI / 2), hole, Math.sin(a) * 0.0206, 0.3 + r * 0.034, z - Math.cos(a) * 0.0206).rotation.y = -a;
    add(g, box(0.03, 0.05, 0.05), steel, 0, muzzle - 0.09, z + 0.022);
    add(g, box(0.021, 0.115, 0.026), walnut(), 0, muzzle - 0.03, z + 0.032);
    add(g, box(0.014, 0.008, 0.066), steel, 0, muzzle + 0.028, z + 0.015);
    add(g, plate([[-0.011, 0], [0.011, 0], [0.011, tip - muzzle - 0.09], [-0.011, tip - muzzle - 0.035]], 0.0045), bright(), 0, muzzle + 0.03, z + 0.032);
  }
  add(g, new THREE.SphereGeometry(0.003, 10, 8), brass(), 0, muzzle - 0.02, z - 0.0145);
  guard(g, steel, 0.055, 0.008, 0.036);
  mouth(g, muzzle, z, 0.0095);
  return { object: g, edge: trench ? [muzzle + 0.06, tip] : [muzzle - 0.1, muzzle], offhand: 0.35, handle: V(0, 0.8, -0.6), gun: { muzzle: V(0, muzzle, z), lock: V(-0.018, 0.13, z), butt: V(0, -0.345, 0.045), load: "shells", pan: false, smoke: 0.12, pump, feed: V(0, 0.13, 0.03) } };
}

/** The Lee-Enfield: the snub-nosed First World War pattern, or the No. 4 with its bare muzzle and spike. */
function leeEnfield(no4: boolean): WeaponModel {
  const g = new THREE.Group(), z = -0.032, muzzle = 0.75, tip = no4 ? muzzle + 0.2 : muzzle, steel = no4 ? parkerized() : blued(), wood = no4 ? beech() : walnut();
  add(g, loft([[-0.335, 0.057, 0.061, 0.021], [-0.27, 0.051, 0.057, 0.023], [-0.13, 0.024, 0.034, 0.021], [-0.03, 0.004, 0.0245, 0.0185], [0.02, 0, 0.028, 0.022], [0.22, -0.002, 0.0265, 0.0235], [0.4, -0.008, 0.0225, 0.021], [no4 ? 0.655 : 0.715, -0.014, 0.0195, 0.018]]), wood);
  add(g, loft([[-0.344, 0.057, 0.062, 0.022], [-0.332, 0.057, 0.062, 0.022]]), no4 ? steel : brass());
  add(g, loft([[0.25, z - 0.004, 0.015, 0.0185], [no4 ? 0.65 : 0.7, z - 0.003, 0.0135, 0.0165]]), wood);
  for (const y of no4 ? [0.41, 0.63] : [0.42]) add(g, loft([[y, -0.016, 0.025, 0.0205], [y + 0.016, -0.016, 0.0245, 0.02]]), steel);
  if (!no4) {
    // The blunt nose cap with its boss and sight wings.
    add(g, loft([[0.69, -0.018, 0.026, 0.0205], [0.735, -0.018, 0.026, 0.0205], [0.742, -0.018, 0.022, 0.018]]), steel);
    for (const s of [-1, 1]) add(g, plate([[0.034, 0.7], [0.064, 0.706], [0.064, 0.726], [0.034, 0.738]], 0.003), steel, s * 0.013, 0, 0);
    add(g, tube(0.74, 0.755, 0.007), steel, 0, 0, 0.002);
  }
  add(g, loft([[-0.02, z, 0.014, 0.015], [0.02, z, 0.0175, 0.0185], [0.23, z, 0.0165, 0.018], [0.25, z, 0.013, 0.0145]]), steel);
  add(g, tube(0.24, muzzle, 0.0115, 0.0082), steel, 0, 0, z);
  add(g, plate([[-0.024, 0.055], [-0.024, 0.165], [-0.07, 0.155], [-0.062, 0.06]], 0.024), steel); // ten-round box
  add(g, box(0.018, 0.05, 0.014), steel, 0, no4 ? 0.0 : 0.27, z - 0.02).rotation.x = no4 ? 0 : -0.14;
  add(g, box(0.004, 0.012, 0.016), steel, 0, muzzle - 0.035, z - 0.014);
  const bolt = new THREE.Group();
  bolt.position.set(0, 0, z);
  g.add(bolt);
  add(bolt, tube(-0.05, 0.16, 0.0085), bright(), 0, 0, -0.003);
  add(bolt, tube(-0.065, -0.035, 0.0098), steel, 0, 0, -0.003);
  add(bolt, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.006, 0.02, 0), V(-0.026, 0.018, 0.004), V(-0.036, 0.008, 0.02), V(-0.038, 0.002, 0.036)]), 12, 0.0038, 8), bright());
  add(bolt, new THREE.SphereGeometry(0.0095, 14, 10), bright(), -0.039, 0, 0.041);
  guard(g, steel, 0.012, 0.026, 0.04);
  if (no4) {
    add(g, tube(muzzle - 0.055, muzzle - 0.005, 0.0125), steel, 0, 0, z);
    add(g, tube(muzzle - 0.01, tip, 0.0062, 0.0022, 10), steel, 0, 0, z + 0.017);
    add(g, box(0.012, 0.024, 0.026), steel, 0, muzzle - 0.018, z + 0.01);
  }
  mouth(g, muzzle, z, 0.0052);
  return { object: g, edge: no4 ? [muzzle + 0.02, tip] : [muzzle - 0.15, muzzle], offhand: 0.34, handle: V(0, 0.82, -0.57), gun: { muzzle: V(0, muzzle, z), lock: V(-0.012, 0.13, z - 0.018), butt: V(0, -0.342, 0.046), load: "clip", pan: false, smoke: 0, bolt } };
}

interface PistolShape {
  /** Length of the slide in front of the hand, its height and width. */
  long: number;
  tall: number;
  wide: number;
  grips: () => THREE.Material;
  metal: () => THREE.Material;
  spur: boolean;
  /** Length of a silencer. */
  silencer?: number;
}
const PISTOLS: Record<"colt" | "browning" | "sig" | "plastic" | "standard", PistolShape> = {
  colt: { long: 0.155, tall: 0.03, wide: 0.024, grips: walnut, metal: blued, spur: true },
  browning: { long: 0.14, tall: 0.028, wide: 0.024, grips: walnut, metal: blued, spur: true },
  sig: { long: 0.135, tall: 0.032, wide: 0.027, grips: polymer, metal: parkerized, spur: true },
  plastic: { long: 0.13, tall: 0.031, wide: 0.027, grips: polymer, metal: polymer, spur: false },
  standard: { long: 0.075, tall: 0.026, wide: 0.022, grips: walnut, metal: parkerized, spur: false, silencer: 0.19 },
};
/** A pistol that loads from a magazine in its grip. */
function autoPistol(kind: keyof typeof PISTOLS): WeaponModel {
  const o = PISTOLS[kind], g = new THREE.Group(), metal = o.metal(), low = 0.04, top = low + o.tall, z = -(low + o.tall * 0.58), muzzle = o.long + (o.silencer ?? 0);
  // Frame and grip in one, leaning back.
  add(g, plate([[low, -0.05], [low, o.long - 0.012], [low - 0.012, o.long - 0.014], [low - 0.014, 0.05], [low - 0.02, 0.03], [0, 0.018], [-0.062, -0.008], [-0.066, -0.048], [-0.01, -0.034], [0.018, -0.032], [0.03, -0.052]], o.wide * 0.84), metal);
  for (const s of [-1, 1]) add(g, plate([[0.022, -0.024], [0.02, 0.014], [-0.055, -0.012], [-0.058, -0.042]], 0.006), o.grips(), s * o.wide * 0.5);
  const slide = new THREE.Group();
  g.add(slide);
  add(slide, loft([[-0.058, -(low + o.tall / 2), o.tall / 2, o.wide / 2], [o.long, -(low + o.tall / 2), o.tall / 2, o.wide / 2]], 0.5), metal);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) add(slide, box(0.001, 0.0018, o.tall * 0.75), polymer(), s * o.wide * 0.505, -0.05 + i * 0.0046, -(low + o.tall / 2));
  add(slide, box(0.0015, 0.024, 0.012), bright(), -o.wide * 0.5, 0.045, -(top - 0.008));
  if (o.silencer) {
    add(g, tube(o.long - 0.004, muzzle, 0.0165, 0.0165, 28), metal, 0, 0, z);
    for (const y of [o.long + 0.004, muzzle - 0.004]) add(g, new THREE.TorusGeometry(0.0162, 0.0015, 6, 28).rotateX(PI / 2), metal, 0, y, z);
    sights(g, metal, -0.045, muzzle - 0.012, z - 0.014, 0.007);
  } else {
    add(g, tube(0.02, o.long + 0.003, 0.0074), bright(), 0, 0, z);
    sights(slide, metal, -0.05, o.long - 0.01, -top, 0.0055);
  }
  mouth(g, muzzle + (o.silencer ? 0 : 0.003), z, 0.0052);
  trigger(g, metal, 0.04, -low + 0.012);
  if (o.spur) add(g, plate([[0.052, -0.07], [0.06, -0.066], [0.052, -0.054], [0.04, -0.05], [0.04, -0.058]], 0.007), metal);
  const mag = new THREE.Group();
  g.add(mag);
  add(mag, plate([[-0.02, -0.03], [-0.02, 0.004], [-0.07, -0.014], [-0.071, -0.046]], o.wide * 0.5), bright());
  add(mag, box(o.wide * 0.9, 0.04, 0.006), metal, 0, -0.029, 0.069).rotation.x = -0.05;
  return { object: g, edge: [o.long - 0.05, muzzle], offhand: 0, handle: V(0, 0.32, -0.95), gun: { muzzle: V(0, muzzle, z), lock: V(0, 0.04, z), butt: null, load: "mag", pan: false, smoke: 0, slide, mag, feed: V(0, -0.04, 0.085), quiet: !!o.silencer } };
}

/** A coach gun: two short barrels side by side, two hammers, two triggers. It breaks open at the breech. */
function coachGun(): WeaponModel {
  const g = new THREE.Group(), z = -0.046, from = 0.1, muzzle = 0.6, steel = blued(), hard = shared("casehardened", () => M.metal("#8d8478", 0.55));
  add(g, loft([[-0.33, 0.062, 0.06, 0.019], [-0.27, 0.056, 0.056, 0.0215], [-0.14, 0.028, 0.034, 0.02], [-0.03, -0.006, 0.0215, 0.0165], [0.03, -0.014, 0.024, 0.02]]), walnut());
  add(g, loft([[-0.337, 0.062, 0.061, 0.02], [-0.328, 0.062, 0.061, 0.02]]), steel);
  add(g, plate([[0.01, -0.034], [0.05, -0.05], [from, -0.058], [from, 0.0], [0.02, 0.004]], 0.036), hard);
  for (const s of [-1, 1]) {
    const x = s * 0.0118;
    add(g, tube(from, muzzle, 0.0125, 0.0106, 24), steel, x, 0, z);
    mouth(g, muzzle, z, 0.0088);
    const bore = g.children[g.children.length - 1];
    bore.position.x += x;
    // The hammers stand up outside the breech, each with its spur.
    add(g, plate([[0.03, -0.028], [0.052, -0.05], [0.066, -0.074], [0.056, -0.082], [0.046, -0.066], [0.02, -0.036]], 0.006), hard, s * 0.02);
    add(g, box(0.004, 0.04, 0.026), hard, s * 0.0195, 0.055, -0.024);
  }
  add(g, box(0.006, muzzle - from - 0.01, 0.004), steel, 0, (from + muzzle) / 2, z - 0.011); // the rib between them
  add(g, new THREE.SphereGeometry(0.0028, 10, 8), brass(), 0, muzzle - 0.012, z - 0.015);
  add(g, loft([[0.11, z + 0.024, 0.017, 0.022], [0.14, z + 0.026, 0.0175, 0.0225], [0.29, z + 0.02, 0.012, 0.017], [0.31, z + 0.016, 0.007, 0.012]]), walnut());
  trigger(g, steel, 0.048, -0.004);
  return { object: g, edge: [muzzle - 0.1, muzzle], offhand: 0.22, handle: V(0, 0.8, -0.6), gun: { muzzle: V(0, muzzle, z), lock: V(-0.016, 0.1, z), butt: V(0, -0.337, 0.062), load: "shells", pan: false, smoke: 0.5, feed: V(0, 0.1, -0.06) } };
}

/** Every gun in this file, by name. Null = not one of these. */
export function modernGun(n: string): WeaponModel | null {
  if (/pistol/.test(n) && !/flintlock|steel|wheel/.test(n)) return autoPistol(/silenc|suppress|high standard/.test(n) ? "standard" : /1911|\.45|colt/.test(n) ? "colt" : /browning|hi-power|tokarev|luger|makarov|tariq/.test(n) ? "browning" : /sig|p226|beretta/.test(n) ? "sig" : "plastic");
  if (/thompson|tommy/.test(n)) return thompson();
  if (/ppsh|submachine|\bsmg\b/.test(n)) return ppsh();
  if (/\bak\b|ak-?\d|kalash|\bakm\b/.test(n)) return kalashnikov(/74|10\d|12/.test(n));
  if (/mk ?18|\bm4|\bhk ?416/.test(n)) return shortM4();
  if (/\bsks\b|simonov/.test(n)) return simonov();
  if (/coach|double-barrel/.test(n)) return coachGun();
  if (/shotgun|trench gun/.test(n)) return pumpGun(/trench|1897/.test(n));
  if (/lee-enfield/.test(n)) return leeEnfield(/no\.? ?4/.test(n));
  return null;
}
