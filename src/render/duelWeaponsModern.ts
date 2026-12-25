/** Hand weapons of the gunmen: knives, a trench club, sabres, a kukri, a machete, a sharpened spade and a baseball bat. Returns null for anything it doesn't know. */
import * as THREE from "three";
import { add, ash, ball, blade, bone, brass, darkwood, hide, point, rod, shared, steel, turned, wound, type WeaponModel } from "./duelWeapons";
import { grip, plank } from "./duelWeaponsWorld";
import * as M from "./human/materials";

const PI = Math.PI;
const rubber = () => shared("blackrubber", () => M.plain("#1b1c1d", 0.75));
const blackened = () => shared("blackened", () => M.metal("#4a4d50", 0.55));
const painted = () => shared("spadepaint", () => M.metal("#4c5038", 0.2));

/** A straight guard across the blade (along Z), with little knobs. */
const bar = (g: THREE.Object3D, mat: THREE.Material, y: number, half: number, r = 0.0055) => {
  add(g, new THREE.CapsuleGeometry(r, half * 2, 5, 12).rotateX(PI / 2), mat, 0, y, 0);
};
/** The bow of a sabre hilt: from the guard round the knuckles to the pommel. */
const knuckleBow = (g: THREE.Object3D, mat: THREE.Material, low: number, out: number) =>
  add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.055, 0.02), new THREE.Vector3(0, 0.048, out * 0.85), new THREE.Vector3(0, 0, out), new THREE.Vector3(0, low * 0.7, out * 0.75), new THREE.Vector3(0, low, 0.012)]), 40, 0.0045, 8).scale(1.6, 1, 1), mat);

export function modernWeapon(name: string): WeaponModel | null {
  const n = name.toLowerCase(), g = new THREE.Group();

  if (/spade|shovel/.test(n)) {
    // Fifty centimetres long, the edges of the blade ground sharp.
    add(g, rod(-0.13, 0.27, 0.0165, 0.0155), ash());
    add(g, ball(0.021, 1, 0.8, 1), ash(), 0, -0.135, 0);
    add(g, turned([[0.0165, 0.2], [0.0195, 0.21], [0.0185, 0.27], [0.006, 0.31]], 16), painted());
    add(g, plank([[-0.074, 0.27], [0.074, 0.27], [0.076, 0.4], [0.05, 0.445], [0, 0.47], [-0.05, 0.445], [-0.076, 0.4]], 0.003, 0.001), painted());
    for (const s of [-1, 1]) add(g, plank([[s * 0.066, 0.29], [s * 0.076, 0.29], [s * 0.078, 0.4], [s * 0.068, 0.396]], 0.0045, 0.0005), steel());
    add(g, plank([[-0.05, 0.436], [0, 0.46], [0.05, 0.436], [0.05, 0.447], [0, 0.472], [-0.05, 0.447]], 0.0045, 0.0005), steel());
    add(g, new THREE.CapsuleGeometry(0.0055, 0.12, 4, 8), painted(), 0.002, 0.34, 0);
    return { object: g, edge: [0.28, 0.47], offhand: -0.1 };
  }
  if (/\bbat\b/.test(n)) {
    const wood = shared("batwood", () => {
      const m = M.wood("#b98a52");
      m.mat.roughness = 0.38;
      return m;
    });
    add(g, turned([[0.002, -0.105], [0.022, -0.1], [0.0235, -0.09], [0.0135, -0.078], [0.0125, 0.0], [0.0138, 0.18], [0.0205, 0.36], [0.03, 0.53], [0.033, 0.64], [0.033, 0.71], [0.027, 0.735], [0.002, 0.742]], 28), wood);
    wound(g, -0.07, 0.16, 0.0145, shared("battape", () => M.cloth("#1e1d1c", "linen")), 16);
    return { object: g, edge: [0.42, 0.74], offhand: 0.09 };
  }
  if (/machete/.test(n)) {
    for (const s of [-1, 1]) add(g, plank([[-0.015, -0.085], [0.02, -0.09], [0.017, -0.03], [0.02, 0.05], [-0.014, 0.05], [-0.012, -0.03]], 0.009, 0.0025), darkwood(), s * 0.006, 0, 0);
    for (const y of [-0.06, -0.01, 0.035]) add(g, new THREE.CylinderGeometry(0.0038, 0.0038, 0.027, 10).rotateZ(PI / 2), brass(), 0, y, 0.002);
    add(g, blade({ from: 0.045, to: 0.56, width: (v) => (0.04 + 0.026 * v ** 1.4) * point(v, 0.86, 0.55), thick: () => 0.0032, bend: (v) => 0.02 * Math.max(0, v - 0.7), single: true }, 36), steel());
    return { object: g, edge: [0.12, 0.56], offhand: -0.09 };
  }
  if (/kukri/.test(n)) {
    // Belly forward and heavy near the tip; a notch at the root of the edge.
    add(g, turned([[0.004, -0.09], [0.021, -0.086], [0.018, -0.07], [0.0125, -0.05], [0.0145, -0.015], [0.0125, 0.02], [0.016, 0.044]]).scale(0.85, 1, 1.2), darkwood());
    add(g, turned([[0.0125, -0.0145], [0.0158, -0.012], [0.0158, -0.008], [0.0125, -0.005]]).scale(0.85, 1, 1.2), brass());
    add(g, new THREE.CylinderGeometry(0.0165, 0.0175, 0.014, 20).scale(0.85, 1, 1.2), brass(), 0, 0.05, 0);
    add(g, blade({ from: 0.055, to: 0.345, width: (v) => (0.029 + 0.032 * Math.exp(-(((v - 0.62) / 0.24) ** 2))) * point(v, 0.68, 0.72), thick: (v) => 0.009 - 0.004 * v, bend: (v) => -0.062 * v ** 1.5 + 0.012 * Math.sin(v * PI), single: true }, 40), steel());
    return { object: g, edge: [0.12, 0.345], offhand: -0.09 };
  }
  if (/khyber/.test(n)) {
    add(g, plank([[-0.012, 0.05], [0.014, 0.05], [0.012, -0.05], [0.03, -0.085], [-0.004, -0.095], [-0.013, -0.05]], 0.02, 0.004), bone());
    add(g, new THREE.BoxGeometry(0.024, 0.012, 0.034), brass(), 0, 0.053, 0.001);
    // T-shaped back, edge tapering straight to the point.
    add(g, blade({ from: 0.055, to: 0.58, width: (v) => 0.05 * (1 - v) + 0.004, thick: (v) => 0.0075 - 0.003 * v, bend: (v) => 0.021 * (1 - v), single: true }), steel());
    return { object: g, edge: [0.12, 0.58], offhand: -0.09 };
  }
  if (/trench knife/.test(n)) {
    // The bronze grip of 1918: a ring for every finger, a spike on each.
    grip(g, -0.05, 0.05, 0.011, brass());
    for (let i = 0; i < 4; i++) {
      add(g, new THREE.TorusGeometry(0.0135, 0.0042, 8, 22).rotateY(PI / 2), brass(), 0, -0.034 + i * 0.0235, 0.021);
      add(g, new THREE.ConeGeometry(0.005, 0.012, 4).rotateX(PI / 2), brass(), 0, -0.034 + i * 0.0235, 0.043);
    }
    add(g, new THREE.ConeGeometry(0.0085, 0.022, 6).rotateX(PI), brass(), 0, -0.062, 0);
    add(g, blade({ from: 0.048, to: 0.22, width: (v) => 0.025 * point(v, 0.55, 0.85), thick: (v) => 0.0065 - 0.002 * v }, 24), blackened());
    return { object: g, edge: [0.08, 0.22], offhand: -0.09 };
  }
  if (/trench club/.test(n)) {
    // Turned ash like a tent mallet, an iron collar at each end of the head, and rows of boot nails.
    add(g, turned([[0.002, -0.125], [0.0185, -0.12], [0.0165, -0.1], [0.0135, -0.08], [0.0135, 0.06], [0.0155, 0.2], [0.021, 0.27], [0.0285, 0.3], [0.0305, 0.34], [0.0305, 0.42], [0.026, 0.445], [0.002, 0.452]], 24), ash());
    wound(g, -0.075, 0.05, 0.0148, hide(), 12);
    for (const y of [0.302, 0.425]) add(g, new THREE.CylinderGeometry(0.0318, 0.0318, 0.013, 24), blackened(), 0, y, 0);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) {
      const a = ((i + (r % 2) / 2) / 9) * PI * 2;
      add(g, new THREE.ConeGeometry(0.0062, 0.016, 4).rotateX(PI / 2), blackened(), Math.sin(a) * 0.036, 0.323 + r * 0.0265, Math.cos(a) * 0.036).rotation.y = a;
    }
    return { object: g, edge: [0.28, 0.45], offhand: -0.09 };
  }
  if (/puukko/.test(n)) {
    // The Finnish belt knife: curly birch, no guard, a short straight blade.
    add(g, turned([[0.003, -0.066], [0.0155, -0.062], [0.013, -0.045], [0.0145, -0.01], [0.0125, 0.034], [0.0115, 0.042]]).scale(0.78, 1, 1.12), shared("birch", () => M.wood("#b98d55")));
    for (const y of [-0.064, 0.042]) add(g, new THREE.CylinderGeometry(0.0125, 0.0125, 0.006, 20).scale(0.78, 1, 1.12), brass(), 0, y, 0);
    add(g, blade({ from: 0.044, to: 0.16, width: (v) => 0.021 * point(v, 0.68, 0.7), thick: () => 0.0042, single: true }, 24), steel());
    return { object: g, edge: [0.06, 0.16], offhand: -0.08 };
  }
  if (/commando dagger/.test(n)) {
    add(g, turned([[0.004, -0.07], [0.008, -0.067], [0.0085, -0.055], [0.0125, -0.02], [0.0108, 0.03], [0.0085, 0.044]], 20), blackened());
    for (let i = 0; i < 14; i++) add(g, new THREE.TorusGeometry(0.0112 + 0.0014 * Math.sin(((i + 2) / 16) * PI), 0.0011, 5, 20).rotateX(PI / 2), blackened(), 0, -0.05 + i * 0.0068, 0);
    add(g, plank([[-0.026, 0.044], [0.026, 0.044], [0.024, 0.05], [-0.024, 0.05]], 0.011, 0.002), blackened());
    add(g, blade({ from: 0.049, to: 0.225, width: (v) => (0.021 - 0.004 * v) * point(v, 0.45, 0.95), thick: (v) => 0.0068 - 0.003 * v }, 26), steel());
    return { object: g, edge: [0.08, 0.225], offhand: -0.08 };
  }
  if (/combat knife/.test(n)) {
    add(g, turned([[0.003, -0.075], [0.014, -0.07], [0.0125, -0.05], [0.0145, -0.02], [0.012, 0.01], [0.0135, 0.04]]).scale(0.8, 1, 1.15), rubber());
    for (let i = 0; i < 6; i++) add(g, new THREE.TorusGeometry(0.0128, 0.0014, 5, 20).rotateX(PI / 2).scale(0.8, 1, 1.15), rubber(), 0, -0.05 + i * 0.015, 0);
    add(g, plank([[-0.02, 0.041], [0.028, 0.041], [0.025, 0.047], [-0.018, 0.047]], 0.009, 0.0015), blackened());
    add(g, blade({ from: 0.046, to: 0.225, width: (v) => 0.029 * point(v, 0.66, 0.7), thick: () => 0.0048, bend: (v) => 0.006 * v * v, single: true, groove: 0.35, grooveTo: 0.6 }, 26), blackened());
    return { object: g, edge: [0.08, 0.225], offhand: -0.08 };
  }
  if (/long bowie|sheath knife|hunting knife/.test(n)) {
    const long = /bowie/.test(n) ? 0.3 : 0.23;
    for (const s of [-1, 1]) add(g, plank([[-0.012, -0.075], [0.016, -0.078], [0.0135, -0.03], [0.015, 0.04], [-0.013, 0.04], [-0.011, -0.03]], 0.008, 0.003), /hunting/.test(n) ? bone() : darkwood(), s * 0.0055, 0, 0);
    for (const y of [-0.05, 0, 0.026]) add(g, new THREE.CylinderGeometry(0.003, 0.003, 0.024, 10).rotateZ(PI / 2), brass(), 0, y, 0.001);
    if (long > 0.25) bar(g, brass(), 0.047, 0.03);
    // Clipped point: the back dips to meet the edge.
    add(g, blade({ from: 0.045, to: long, width: (v) => (0.036 - (v > 0.62 ? 0.03 * ((v - 0.62) / 0.38) ** 1.2 : 0)) * (long > 0.25 ? 1 : 0.8) * point(v, 0.93, 0.6), thick: (v) => 0.0058 - 0.002 * v, bend: (v) => -0.012 * Math.max(0, (v - 0.62) / 0.38), single: true }, 34), steel());
    return { object: g, edge: [0.08, long], offhand: -0.08 };
  }
  if (/toledo/.test(n)) {
    // Straight cut-and-thrust sword: swept bars round the hand.
    grip(g, -0.07, 0.045, 0.0118, hide());
    wound(g, -0.065, 0.04, 0.0128, brass(), 11);
    add(g, ball(0.021, 0.9, 1.1, 0.9), steel(), 0, -0.092, 0);
    bar(g, steel(), 0.055, 0.1, 0.0052);
    knuckleBow(g, steel(), -0.08, 0.055);
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.034, 0.0038, 8, 28).rotateX(PI / 2 - s * 0.55), steel(), s * 0.026, 0.07, 0);
    add(g, blade({ from: 0.06, to: 1.0, width: (v) => (0.029 - 0.012 * v) * point(v, 0.95, 0.8), thick: (v) => 0.0078 - 0.0035 * v, groove: 0.45, grooveTo: 0.3 }, 44), steel());
    return { object: g, edge: [0.15, 1.0], offhand: -0.1 };
  }
  if (/parrying dagger|main.gauche/.test(n)) {
    grip(g, -0.055, 0.04, 0.0112, hide());
    add(g, ball(0.016, 1, 1.05, 1), steel(), 0, -0.07, 0);
    bar(g, steel(), 0.049, 0.07, 0.0048);
    add(g, new THREE.TorusGeometry(0.02, 0.0036, 8, 24).rotateX(PI / 2), steel(), 0.022, 0.05, 0);
    add(g, blade({ from: 0.05, to: 0.37, width: (v) => 0.022 * (1 - v * 0.5) * point(v, 0.86, 0.8), thick: (v) => 0.0085 - 0.004 * v }, 30), steel());
    return { object: g, edge: [0.1, 0.37], offhand: -0.08 };
  }
  const short = /briquet/.test(n);
  if (short || /cavalry sabre/.test(n)) {
    // The infantry's short brass-hilted hanger, or the trooper's long curved sabre with a three-barred guard.
    grip(g, -0.085, 0.045, 0.0128, short ? brass() : hide());
    wound(g, -0.075, 0.04, 0.0138, short ? brass() : shared("sabrewire", () => M.metal("#b9a06a", 0.8)), short ? 18 : 12);
    add(g, turned([[0.002, -0.108], [0.016, -0.1], [0.0165, -0.086], [0.0125, -0.08]]).scale(0.85, 1, 1.15), brass());
    knuckleBow(g, brass(), -0.095, 0.06);
    add(g, plank([[-0.034, 0.05], [0.028, 0.05], [0.028, 0.057], [-0.04, 0.06]], short ? 0.018 : 0.05, 0.003), brass());
    if (!short) for (const y of [0.02, -0.03]) add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.026, 0.053, 0.0), new THREE.Vector3(-0.036, 0.04, 0.036), new THREE.Vector3(-0.018, y, 0.056), new THREE.Vector3(0, y - 0.022, 0.056)]), 24, 0.0035, 7), brass());
    const long = short ? 0.62 : 0.92, curve = short ? 0.045 : 0.085;
    add(g, blade({ from: 0.055, to: long, width: (v) => (0.034 - 0.006 * v) * point(v, 0.9, 0.7), thick: (v) => 0.0075 - 0.004 * v, bend: (v) => curve * v * v, single: true, groove: short ? 0 : 0.4, grooveTo: 0.7 }, 44), steel());
    return { object: g, edge: [0.15, long], offhand: -0.1 };
  }
  return null;
}
