/** Guns of the soldiers added later: the M16 family, the MP5 and MP 18 submachine guns, and long bolt-action rifles (Arisaka, Boer Mauser, Lebel, Finnish M/28-30). */
import * as THREE from "three";
import { add, beech, blued, bore, box, bright, guard, knifeBayonet, loft, mouth, parkerized, pistolGrip, plate, polymer, shared, sights, trigger, tube, V, walnut } from "./duelGunParts";
import { curvedMag, drum, grip, kalashnikov } from "./duelGunsModern";
import type { WeaponModel } from "./duelWeapons";
import * as M from "./human/materials";

const PI = Math.PI;
const alloy = () => shared("alloy", () => M.metal("#3a3c3e", 0.2));

/** The three-sided handguard of the early M16: a soft triangle, flat side down. */
function triangleGuard(from: number, to: number, r: number) {
  const s = new THREE.Shape(), corner = (a: number): [number, number] => [Math.sin(a) * r, Math.cos(a) * r], c = [0, (PI * 2) / 3, (PI * 4) / 3].map(corner);
  c.forEach((p, i) => {
    const q = c[(i + 1) % 3], o = c[(i + 2) % 3], near = (a: [number, number], b: [number, number], u: number): [number, number] => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    if (!i) s.moveTo(...near(p, o, 0.3));
    s.quadraticCurveTo(...p, ...near(p, q, 0.3));
    s.lineTo(...near(q, p, 0.3));
  });
  const g = new THREE.ExtrudeGeometry(s, { depth: to - from, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, steps: 8, curveSegments: 8 }), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 - 0.16 * (p.getZ(i) / (to - from));
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  g.computeVertexNormals();
  return g.rotateX(-PI / 2).translate(0, from, 0);
}

/** The M16. `a2` = the Marines' heavier 1980s rifle with a round handguard and a thirty-round magazine; otherwise the slim early one with twenty. */
function m16(a2: boolean, bayonet: boolean): WeaponModel {
  const g = new THREE.Group(), z = -0.078, muzzle = a2 ? 0.7 : 0.685, tip = bayonet ? muzzle + 0.18 : muzzle, black = polymer(), dark = alloy();
  add(g, plate([[0.048, -0.045], [0.105, -0.05], [0.107, 0.165], [0.088, 0.172], [0.06, 0.165], [0.035, 0.15], [0.035, 0.085], [0.05, 0.075], [0.05, -0.02]], 0.028), dark);
  add(g, loft([[-0.3, -0.03, 0.06, 0.017], [-0.285, -0.031, 0.061, 0.0185], [-0.16, -0.055, 0.036, 0.0175], [-0.06, -0.071, 0.0225, 0.016], [-0.04, -0.073, 0.02, 0.0155]]), black);
  add(g, box(0.034, 0.005, 0.118), dark, 0, -0.302, -0.031);
  pistolGrip(g, black, 0.05, 0.026);
  trigger(g, dark, 0.045, -0.044);
  // Carrying handle, with the back sight in it.
  add(g, plate([[0.102, -0.03], [0.14, -0.034], [0.15, -0.02], [0.15, 0.085], [0.138, 0.115], [0.102, 0.15], [0.102, 0.118], [0.128, 0.09], [0.133, 0.075], [0.133, 0.006], [0.102, 0.0]], 0.014), dark);
  add(g, box(0.02, 0.026, 0.012), dark, 0, -0.016, -0.149);
  add(g, new THREE.CylinderGeometry(0.0075, 0.0075, 0.008, 14).rotateZ(PI / 2), dark, -0.014, -0.016, -0.143);
  add(g, box(0.003, 0.055, 0.014), blued(), -0.0145, 0.1, z - 0.005); // ejection port
  if (a2) add(g, tube(0, 0.024, 0.0075), dark, -0.018, -0.012, z + 0.002).rotation.z = 0.5; // forward assist
  const mag = curvedMag(shared("magalloy", () => M.metal("#55585a", 0.3)), 0.06, 0.022, a2 ? 0.175 : 0.115, a2 ? 0.03 : 0.003);
  mag.position.set(0, 0.118, -0.045);
  g.add(mag);
  if (a2) {
    add(g, tube(0.178, 0.452, 0.0285, 0.0245, 28), black, 0, 0, z);
    for (let i = 0; i < 17; i++) add(g, new THREE.TorusGeometry(0.0282 - i * 0.00023, 0.0019, 5, 28).rotateX(PI / 2), black, 0, 0.192 + i * 0.0152, z);
  } else {
    add(g, triangleGuard(0.178, 0.45, 0.0375), black, 0, 0, z + 0.003);
    for (let i = 0; i < 7; i++) add(g, box(0.004, 0.018, 0.004), bore(), 0, 0.21 + i * 0.034, z - 0.0325 + i * 0.0006);
  }
  add(g, tube(0.166, 0.182, 0.031, 0.029, 28), dark, 0, 0, z);
  add(g, tube(0.44, muzzle, a2 ? 0.0095 : 0.0078), dark, 0, 0, z);
  // Foresight tower, sling loop, and a slotted flash hider.
  add(g, plate([[0.07, 0.452], [0.095, 0.452], [0.143, 0.486], [0.143, 0.497], [0.095, 0.505], [0.07, 0.507]], 0.013), dark);
  add(g, new THREE.TorusGeometry(0.0095, 0.0018, 5, 16).rotateY(PI / 2), dark, 0, 0.475, z + 0.018);
  add(g, tube(muzzle - 0.043, muzzle, 0.0112), dark, 0, 0, z);
  for (let i = 0; i < 6; i++) add(g, box(0.0026, 0.026, 0.002), bore(), Math.sin((i * PI) / 3) * 0.0108, muzzle - 0.019, z + Math.cos((i * PI) / 3) * 0.0108).rotation.y = (i * PI) / 3;
  const bolt = new THREE.Group();
  g.add(bolt);
  add(bolt, box(0.046, 0.011, 0.008), dark, 0, -0.05, z - 0.02);
  if (bayonet) knifeBayonet(g, muzzle, z, tip, black);
  mouth(g, muzzle, z, 0.005);
  return { object: g, edge: bayonet ? [muzzle + 0.03, tip] : [muzzle - 0.1, muzzle], offhand: 0.3, handle: grip, gun: { muzzle: V(0, muzzle, z), lock: V(-0.016, 0.1, z), butt: V(0, -0.304, -0.03), load: "mag", pan: false, smoke: 0, bolt, mag, feed: V(0, 0.13, a2 ? 0.055 : 0.03), fore: -0.066, sight: 0.066 } };
}

/** The Heckler & Koch MP5 with its sliding stock pulled out. */
function mp5(): WeaponModel {
  const g = new THREE.Group(), z = -0.074, muzzle = 0.415, steel = parkerized(), black = polymer();
  add(g, loft([[-0.045, z - 0.002, 0.019, 0.0165], [-0.03, z - 0.002, 0.0205, 0.0175], [0.19, z - 0.002, 0.0205, 0.0175], [0.2, z - 0.002, 0.019, 0.0165]], 0.6), steel);
  for (const s of [-1, 1]) add(g, box(0.003, 0.19, 0.006), steel, s * 0.0178, 0.075, z - 0.002); // pressed rib
  add(g, plate([[0.028, -0.035], [0.062, -0.045], [0.062, 0.1], [0.04, 0.1], [0.036, 0.02], [0.028, 0.01]], 0.029), black);
  pistolGrip(g, black, 0.045, 0.028);
  trigger(g, black, 0.045, -0.034);
  add(g, box(0.026, 0.042, 0.036), steel, 0, 0.128, z + 0.03); // magazine well
  const mag = curvedMag(steel, 0.034, 0.019, 0.195, 0.05);
  mag.position.set(0, 0.126, -0.036);
  g.add(mag);
  add(g, loft([[0.196, z + 0.006, 0.026, 0.021], [0.215, z + 0.008, 0.0305, 0.0245], [0.33, z + 0.008, 0.0305, 0.0245], [0.352, z + 0.004, 0.025, 0.0205]], 0.62), black);
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) add(g, box(0.003, 0.004, 0.034), black, s * 0.0243, 0.225 + i * 0.0135, z + 0.008);
  add(g, tube(0.19, 0.385, 0.0098), steel, 0, 0, z - 0.024); // cocking tube
  add(g, tube(0.34, muzzle, 0.0078), steel, 0, 0, z);
  for (let i = 0; i < 3; i++) add(g, box(0.005, 0.012, 0.004), steel, Math.sin((i * PI * 2) / 3) * 0.0095, muzzle - 0.012, z + Math.cos((i * PI * 2) / 3) * 0.0095).rotation.y = (i * PI * 2) / 3;
  // Ring round the foresight, drum for the back sight.
  add(g, box(0.014, 0.018, 0.03), steel, 0, 0.372, z - 0.018);
  add(g, new THREE.TorusGeometry(0.0125, 0.0022, 7, 24).rotateX(PI / 2), steel, 0, 0.372, z - 0.047);
  add(g, box(0.0022, 0.004, 0.016), steel, 0, 0.372, z - 0.042);
  add(g, new THREE.CylinderGeometry(0.0115, 0.0115, 0.017, 18).rotateX(PI / 2 - 0.3), steel, 0, -0.012, z - 0.033);
  // Stock: two rods and a curved butt plate.
  for (const s of [-1, 1]) add(g, tube(-0.262, 0.02, 0.0046), steel, s * 0.0185, 0, z + 0.002);
  add(g, box(0.044, 0.036, 0.034), black, 0, -0.056, z);
  add(g, plate([[0.092, -0.262], [0.092, -0.25], [0.06, -0.248], [0.0, -0.256], [-0.024, -0.264], [-0.026, -0.277], [0.02, -0.27], [0.07, -0.27]], 0.032), black);
  const bolt = new THREE.Group();
  g.add(bolt);
  add(bolt, new THREE.CapsuleGeometry(0.0055, 0.022, 4, 10).rotateZ(PI / 2 - 0.35), black, 0.02, 0.33, z - 0.03);
  mouth(g, muzzle, z, 0.0052);
  return { object: g, edge: [muzzle - 0.08, muzzle], offhand: 0.27, handle: grip, gun: { muzzle: V(0, muzzle, z), lock: V(-0.018, 0.1, z), butt: V(0, -0.27, -0.035), load: "mag", pan: false, smoke: 0, bolt, mag, feed: V(0, 0.145, 0.06), fore: -0.04, sight: 0.046 } };
}

/** The Bergmann MP 18 of 1918: rifle stock, pierced jacket, and a snail-shell drum sticking out on the left. */
function mp18(): WeaponModel {
  const g = new THREE.Group(), z = -0.042, muzzle = 0.49, steel = blued();
  add(g, loft([[-0.33, 0.054, 0.06, 0.0205], [-0.28, 0.049, 0.057, 0.0225], [-0.14, 0.022, 0.034, 0.021], [-0.03, 0.002, 0.024, 0.019], [0.05, -0.002, 0.025, 0.022], [0.2, -0.008, 0.0205, 0.021], [0.215, -0.01, 0.017, 0.018]]), walnut());
  add(g, loft([[-0.338, 0.054, 0.061, 0.0215], [-0.327, 0.054, 0.061, 0.0215]]), steel);
  add(g, tube(-0.075, 0.235, 0.0178, 0.0178, 24), steel, 0, 0, z);
  add(g, tube(-0.09, -0.072, 0.0192, 0.0192, 24), steel, 0, 0, z);
  add(g, tube(0.23, muzzle, 0.0192, 0.0192, 26), steel, 0, 0, z);
  add(g, tube(muzzle - 0.012, muzzle + 0.006, 0.0165, 0.0135, 26), steel, 0, 0, z);
  for (let r = 0; r < 8; r++) for (let i = 0; i < 6; i++) {
    const a = ((i + (r % 2) / 2) * PI) / 3;
    add(g, new THREE.CylinderGeometry(0.0062, 0.0062, 0.0016, 12).rotateX(PI / 2), bore(), Math.sin(a) * 0.0191, 0.258 + r * 0.0275, z + Math.cos(a) * 0.0191).rotation.y = a;
  }
  sights(g, steel, 0.21, muzzle - 0.02, z - 0.018, 0.014);
  guard(g, steel, 0.02, 0.022, 0.04);
  add(g, box(0.044, 0.05, 0.03), steel, 0.034, 0.13, z);
  const mag = new THREE.Group();
  add(mag, box(0.075, 0.034, 0.02), steel, -0.055, 0, 0);
  mag.add(drum(0.05, 0.036, steel));
  mag.position.set(0.14, 0.13, z + 0.012);
  g.add(mag);
  const bolt = new THREE.Group();
  g.add(bolt);
  add(bolt, new THREE.CapsuleGeometry(0.0048, 0.022, 4, 8).rotateZ(PI / 2), bright(), -0.028, 0.08, z);
  mouth(g, muzzle + 0.006, z, 0.0055);
  return { object: g, edge: [muzzle - 0.1, muzzle], offhand: 0.24, handle: V(0, 0.82, -0.57), gun: { muzzle: V(0, muzzle, z), lock: V(-0.02, 0.1, z), butt: V(0, -0.335, 0.046), load: "mag", pan: false, smoke: 0, bolt, mag, feed: V(0.15, 0.13, 0.02), sight: 0.032 } };
}

interface BoltRifle {
  muzzle: number;
  /** Where the wood stops, and where the bands sit. */
  wood: number;
  bands: number[];
  stock: () => THREE.Material;
  /** Wooden cover on top of the barrel, up to here. */
  cover?: number;
  /** Bolt handle: turned down, or straight out to the side. */
  bent: boolean;
  /** Magazine: inside the stock, a box in front of the trigger, or a tube under the barrel. */
  mag: "inside" | "box" | "tube";
  bayonet?: { kind: "sword" | "needle"; long: number };
  /** Tall guards on each side of the foresight. */
  ears?: boolean;
  dustCover?: boolean;
}
/** Any long bolt-action rifle of 1886 to 1945. */
function boltRifle(o: BoltRifle): WeaponModel {
  const g = new THREE.Group(), z = -0.031, { muzzle } = o, steel = blued(), wood = o.stock(), tip = muzzle + (o.bayonet?.long ?? 0), split = o.mag === "tube";
  const butt: [number, number, number, number][] = [[-0.325, 0.058, 0.061, 0.0205], [-0.26, 0.052, 0.057, 0.0225], [-0.12, 0.024, 0.034, 0.0205], [-0.02, 0.004, 0.0245, 0.0185]], fore: [number, number, number, number][] = [[0.24, -0.004, 0.027, 0.0225], [0.38, -0.01, 0.0215, 0.0195], [o.wood, -0.016, 0.0175, 0.0165]];
  if (split) {
    // The Lebel has a steel box between two pieces of wood.
    add(g, loft([...butt, [0.02, -0.002, 0.024, 0.0185]]), wood);
    add(g, loft([[0.165, -0.004, 0.027, 0.0215], ...fore]), wood);
    add(g, loft([[0.0, -0.008, 0.028, 0.0185], [0.02, -0.008, 0.031, 0.0195], [0.15, -0.008, 0.031, 0.0195], [0.17, -0.008, 0.028, 0.0185]], 0.45), steel);
  } else add(g, loft([...butt, [0.06, -0.001, 0.028, 0.0225], ...fore]), wood);
  add(g, loft([[-0.334, 0.058, 0.062, 0.0215], [-0.322, 0.058, 0.062, 0.0215]]), steel);
  if (o.cover) add(g, loft([[0.33, z - 0.003, 0.014, 0.0175], [o.cover, z - 0.002, 0.012, 0.0155]]), wood);
  for (const y of o.bands) add(g, loft([[y, -0.018, 0.0225, 0.0195], [y + 0.014, -0.018, 0.022, 0.019]]), steel);
  add(g, loft([[o.wood - 0.02, -0.018, 0.021, 0.0185], [o.wood + 0.004, -0.018, 0.02, 0.0175]]), steel); // nose cap
  add(g, loft([[0.02, z, 0.013, 0.0145], [0.05, z, 0.0165, 0.018], [0.22, z, 0.0165, 0.018], [0.245, z, 0.013, 0.0145]]), steel);
  if (o.dustCover) add(g, new THREE.CylinderGeometry(0.0212, 0.0212, 0.17, 24, 1, true, PI * 0.55, PI * 0.9), shared("dustcover", () => new THREE.MeshStandardMaterial({ color: "#50545a", roughness: 0.5, metalness: 0.7, side: THREE.DoubleSide })), 0, 0.125, z);
  add(g, tube(0.24, muzzle, 0.0115, 0.0078), steel, 0, 0, z);
  add(g, box(0.017, 0.06, 0.011), steel, 0, 0.285, z - 0.015).rotation.x = -0.1; // ladder sight, folded
  add(g, box(0.003, 0.012, 0.014), steel, 0, muzzle - 0.028, z - 0.014);
  if (o.ears) for (const s of [-1, 1]) add(g, plate([[0.038, muzzle - 0.05], [0.066, muzzle - 0.036], [0.066, muzzle - 0.024], [0.038, muzzle - 0.012]], 0.0028), steel, s * 0.0095, 0, 0);
  if (o.mag === "box") add(g, plate([[-0.022, 0.055], [-0.022, 0.15], [-0.05, 0.135], [-0.064, 0.075], [-0.056, 0.058]], 0.021), steel);
  if (o.mag === "inside") add(g, box(0.026, 0.1, 0.012), steel, 0, 0.11, 0.028);
  if (split) add(g, tube(o.wood - 0.01, o.wood + 0.03, 0.0072), steel, 0, 0, z + 0.022);
  const bolt = new THREE.Group();
  bolt.position.set(0, 0, z);
  g.add(bolt);
  add(bolt, tube(-0.045, 0.16, 0.0085), bright(), 0, 0, -0.002);
  add(bolt, tube(-0.065, -0.03, 0.0102), steel, 0, 0, -0.002);
  const arm = o.bent ? [V(-0.006, 0.05, 0), V(-0.026, 0.05, 0.004), V(-0.037, 0.047, 0.02), V(-0.041, 0.043, 0.036)] : [V(-0.006, 0.05, 0), V(-0.024, 0.05, 0.001), V(-0.042, 0.05, 0.003), V(-0.056, 0.05, 0.005)], end = arm[3];
  add(bolt, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arm), 12, 0.0038, 8), bright());
  add(bolt, new THREE.SphereGeometry(0.0095, 14, 10), bright(), end.x, end.y, end.z);
  guard(g, steel, 0.02, 0.026, 0.042);
  if (o.bayonet?.kind === "sword") {
    // A long straight sword blade, with a hook on the guard to catch the other man's.
    const at = z + 0.028;
    add(g, box(0.02, 0.112, 0.027), walnut(), 0, muzzle - 0.045, at);
    add(g, box(0.014, 0.009, 0.064), steel, 0, muzzle + 0.016, at - 0.011);
    add(g, new THREE.TorusGeometry(0.0112, 0.003, 6, 18).rotateX(PI / 2), steel, 0, muzzle + 0.016, z);
    add(g, new THREE.TorusGeometry(0.012, 0.0036, 7, 18, PI * 1.05).rotateY(PI / 2), steel, 0, muzzle + 0.022, at + 0.032);
    add(g, plate([[-0.0135, 0], [0.0115, 0], [0.0115, o.bayonet.long - 0.05], [0.002, o.bayonet.long - 0.02], [-0.0135, o.bayonet.long - 0.075]], 0.0045), bright(), 0, muzzle + 0.02, at);
    for (const s of [-1, 1]) add(g, box(0.001, o.bayonet.long - 0.16, 0.005), steel, s * 0.0035, muzzle + 0.02 + (o.bayonet.long - 0.12) / 2, at - 0.004);
  } else if (o.bayonet) {
    // The needle: a cross-shaped spike as long as a forearm and a hand.
    const at = z + 0.026, long = o.bayonet.long - 0.02;
    add(g, tube(muzzle - 0.105, muzzle + 0.012, 0.0115, 0.0105, 20), shared("whitemetal", () => M.metal("#b8b3a4", 0.6)), 0, 0, at);
    add(g, box(0.012, 0.009, 0.056), bright(), 0, muzzle + 0.014, at - 0.013);
    add(g, new THREE.TorusGeometry(0.0108, 0.003, 6, 18).rotateX(PI / 2), bright(), 0, muzzle + 0.014, z);
    for (const a of [0, PI / 2]) add(g, plate([[-0.0085, 0], [0.0085, 0], [0.0062, long * 0.7], [0, long], [-0.0062, long * 0.7]], 0.0028), bright(), 0, muzzle + 0.018, at).rotation.y = a + PI / 4;
  }
  mouth(g, muzzle, z, 0.0048);
  return { object: g, edge: o.bayonet ? [muzzle + 0.04, tip] : [muzzle - 0.15, muzzle], offhand: 0.34, handle: V(0, 0.82, -0.57), gun: { muzzle: V(0, muzzle, z), lock: V(-0.012, 0.13, z - 0.018), butt: V(0, -0.332, 0.046), load: split ? "shells" : "clip", pan: false, smoke: 0, bolt, ...(split ? { feed: V(0, 0.12, -0.05) } : {}) } };
}

/** Every gun in this file, by name. Null = not one of these. */
export function armyGun(n: string): WeaponModel | null {
  if (/\bm16/.test(n)) return m16(/a2|a4/.test(n), true);
  if (/\bar-?1[58]\b|armalite/.test(n)) return m16(false, false);
  if (/\bmp-?5/.test(n)) return mp5();
  if (/\bmp ?18/.test(n)) return mp18();
  if (/type 88/.test(n)) return kalashnikov(true, 0.17);
  if (/arisaka|type (38|99)/.test(n)) return boltRifle({ muzzle: 0.94, wood: 0.81, bands: [0.5], stock: beech, cover: 0.5, bent: false, mag: "inside", bayonet: { kind: "sword", long: 0.41 }, dustCover: true });
  if (/boer|mauser model 1895/.test(n)) return boltRifle({ muzzle: 0.9, wood: 0.79, bands: [0.5], stock: walnut, cover: 0.34, bent: false, mag: "inside" });
  if (/lebel/.test(n)) return boltRifle({ muzzle: 0.965, wood: 0.86, bands: [0.55], stock: walnut, bent: false, mag: "tube", bayonet: { kind: "needle", long: 0.53 } });
  if (/m\/28|pystykorva/.test(n)) return boltRifle({ muzzle: 0.85, wood: 0.74, bands: [0.5], stock: beech, cover: 0.69, bent: false, mag: "box", ears: true });
  return null;
}
