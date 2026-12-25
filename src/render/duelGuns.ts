/**
 * Gun models for the duel: muskets, rifle muskets, two WWII rifles and flintlock pistols.
 * Like every weapon they point UP from the hand (muzzle towards +Y). The top of the gun faces -Z and the
 * lock is on the right (-X), so when a fighter levels it the sights are uppermost.
 */
import * as THREE from "three";
import type { WeaponKind } from "./duelLook";
import type { WeaponModel } from "./duelWeapons";
import * as M from "./human/materials";

const PI = Math.PI;
const made = new Map<string, THREE.Material>();
const shared = (name: string, make: () => M.Stuff | THREE.Material) => {
  let m = made.get(name);
  if (!m) {
    const s = make();
    made.set(name, (m = "mat" in s ? s.mat : s));
  }
  return m;
};
const walnut = () => shared("walnut", () => M.wood("#5b3820"));
const beech = () => shared("beech", () => M.wood("#7a4f2c"));
const bright = () => shared("bright", () => M.metal("#b9bec4", 0.8));
const blued = () => shared("blued", () => M.metal("#3b3f45", 0.55));
const parkerized = () => shared("parkerized", () => M.metal("#4b4d4a", 0.25));
const brass = () => shared("gunbrass", () => M.metal("#c29a4c", 0.7));
const flint = () => shared("flint", () => M.plain("#5d564c", 0.5));

/** Points on the gun that the acting and the smoke need to find (in the gun's own frame). */
export interface GunParts {
  muzzle: THREE.Vector3;
  /** The pan, nipple or breech: where the other hand primes it or feeds it, and where a flintlock flashes. */
  lock: THREE.Vector3;
  /** Middle of the butt plate, for the shoulder (long guns only). */
  butt: THREE.Vector3 | null;
  /** How it is reloaded: rammed from the muzzle, or fed from a clip. */
  load: "ram" | "clip" | "none";
  /** Flintlocks spit fire at the pan as well as the muzzle. */
  pan: boolean;
  /** Black powder makes a cloud; 0 = modern powder. */
  smoke: number;
  /** The rod in the loader's hand (hidden until he rams), and the one stowed under the barrel. */
  rod?: THREE.Object3D;
  stowed?: THREE.Object3D;
  /** A bolt that is drawn back after each shot. */
  bolt?: THREE.Object3D;
  /** The cock or hammer, which snaps forward when he fires. */
  cock?: THREE.Object3D;
}

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
const tube = (from: number, to: number, r0: number, r1 = r0, sides = 18) => new THREE.CylinderGeometry(r1, r0, to - from, sides, 4).translate(0, (from + to) / 2, 0);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

/** A smooth solid through a row of rounded sections: [along the gun, centre up/down, half height, half width]. */
function loft(rows: [number, number, number, number][], square = 0.72): THREE.BufferGeometry {
  const curve = rows.map((r) => new THREE.Vector4(...r)), n = (rows.length - 1) * 8, sides = 28;
  const at = (t: number) => {
    const k = Math.min(rows.length - 2, Math.floor(t)), u = t - k, s = u * u * (3 - 2 * u);
    return curve[k].clone().lerp(curve[k + 1], (s + u) / 2).setX(curve[k].x + (curve[k + 1].x - curve[k].x) * u);
  };
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let r = 0; r <= n; r++) {
    const p = at((r / n) * (rows.length - 1));
    for (let c = 0; c <= sides; c++) {
      const a = (c / sides) * PI * 2, x = Math.cos(a), z = Math.sin(a);
      pos.push(Math.sign(x) * Math.abs(x) ** square * p.w, p.x, p.y + Math.sign(z) * Math.abs(z) ** square * p.z);
      uv.push((c / sides) * 0.5, p.x * 1.6);
    }
  }
  const w = sides + 1;
  for (let r = 0; r < n; r++) for (let c = 0; c < sides; c++) index.push(r * w + c, (r + 1) * w + c, r * w + c + 1, r * w + c + 1, (r + 1) * w + c, (r + 1) * w + c + 1);
  for (const [r, flip] of [[0, false], [n, true]] as const) {
    const p = at((r / n) * (rows.length - 1)), centre = pos.length / 3;
    pos.push(0, p.x, p.y);
    uv.push(0, 0);
    for (let c = 0; c < sides; c++) index.push(centre, r * w + c + (flip ? 1 : 0), r * w + c + (flip ? 0 : 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  // The winding above faces inwards; turn every triangle round.
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
/** A flat plate cut to an outline of [up (-Z), along (+Y)] points, `thick` metres through. */
function plate(outline: [number, number][], thick: number) {
  const s = new THREE.Shape(outline.map(([up, y]) => new THREE.Vector2(up, y)));
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 1 }).translate(0, 0, -thick / 2).rotateY(PI / 2);
}
const guard = (g: THREE.Object3D, mat: THREE.Material, y: number, z: number, long = 0.05) => {
  const c = new THREE.CatmullRomCurve3([[-long * 1.3, 0], [-long * 0.7, 0.014], [0, 0.03], [long * 0.6, 0.016], [long * 1.2, 0]].map(([a, d]) => new THREE.Vector3(0, y + a, z + d)));
  add(g, new THREE.TubeGeometry(c, 24, 0.0032, 6).scale(1.7, 1, 1), mat);
  add(g, box(0.004, 0.006, 0.022), mat, 0, y + 0.004, z + 0.01).rotation.x = 0.25;
};

/** Flintlock or caplock on the right side of the stock. Returns the cock. */
function lockwork(g: THREE.Object3D, at: number, z: number, x: number, flintlock: boolean, mat: THREE.Material, size = 1) {
  const k = size, P = (o: [number, number][]) => o.map(([a, b]) => [a * k, b * k] as [number, number]);
  add(g, plate(P([[-0.008, -0.075], [0.004, -0.07], [0.012, -0.03], [0.013, 0.045], [0.008, 0.068], [-0.006, 0.07], [-0.013, 0.03], [-0.012, -0.03]]), 0.005), mat, -x, at, z);
  const cock = new THREE.Group();
  cock.position.set(-x - 0.006, at - 0.008 * k, z);
  g.add(cock);
  if (flintlock) {
    add(cock, plate(P([[-0.008, -0.006], [0.004, -0.014], [0.02, -0.012], [0.038, -0.002], [0.044, 0.012], [0.038, 0.02], [0.03, 0.01], [0.018, 0.004], [0.006, 0.009], [-0.006, 0.007]]), 0.007), mat);
    add(cock, box(0.016 * k, 0.02 * k, 0.005 * k), mat, 0, 0.018 * k, -0.034 * k);
    add(cock, box(0.016 * k, 0.02 * k, 0.005 * k), mat, 0, 0.016 * k, -0.045 * k);
    add(cock, box(0.017 * k, 0.026 * k, 0.005 * k), flint(), 0, 0.026 * k, -0.0395 * k);
    add(cock, tube(0, 0.026 * k, 0.0025 * k), mat, 0, 0.018 * k, -0.045 * k).rotation.x = -PI / 2;
    // Pan and the steel the flint strikes.
    add(g, box(0.016 * k, 0.026 * k, 0.008 * k), mat, -x - 0.008 * k, at + 0.034 * k, z - 0.012 * k);
    add(g, plate(P([[0.014, 0.048], [0.02, 0.054], [0.046, 0.05], [0.048, 0.044], [0.024, 0.044]]), 0.014 * k), mat, -x - 0.008 * k, at, z);
  } else {
    add(cock, plate(P([[-0.008, -0.006], [0.004, -0.013], [0.024, -0.016], [0.046, -0.012], [0.05, -0.004], [0.042, 0.016], [0.032, 0.016], [0.034, 0.002], [0.018, 0], [0.006, 0.009], [-0.006, 0.007]]), 0.008), mat);
    add(g, tube(0, 0.014, 0.005), mat, -x + 0.004, at + 0.026, z - 0.022).rotation.x = -PI / 2 + 0.3;
  }
  cock.rotation.x = 0.55; // drawn back
  return cock;
}

/** Matchlock: a brass-pinned S-shaped arm that dips a smouldering cord into the pan. Returns the arm. */
function matchwork(g: THREE.Object3D, at: number, z: number, x: number, mat: THREE.Material) {
  add(g, plate([[-0.01, -0.1], [0.008, -0.095], [0.011, 0.05], [0.004, 0.07], [-0.01, 0.065]], 0.005), mat, -x, at, z);
  add(g, box(0.017, 0.03, 0.009), mat, -x - 0.008, at + 0.034, z - 0.012);
  const arm = new THREE.Group(), cord = shared("matchcord", () => M.plain("#b9a47c", 0.95));
  arm.position.set(-x - 0.006, at + 0.085, z);
  g.add(arm);
  const S = new THREE.CatmullRomCurve3([V(0, 0.012, 0.006), V(0, 0.004, -0.012), V(0, -0.012, -0.024), V(0, -0.022, -0.042), V(0, -0.04, -0.047)]);
  add(arm, new THREE.TubeGeometry(S, 24, 0.0034, 8), mat);
  add(arm, new THREE.CylinderGeometry(0.0062, 0.0062, 0.008, 14).rotateZ(PI / 2), brass());
  add(arm, box(0.011, 0.012, 0.01), mat, 0, -0.04, -0.047);
  // The cord: a glowing end held by the arm, the rest looped round the stock.
  add(arm, tube(-0.066, -0.028, 0.0036), cord, 0, 0, -0.047);
  add(arm, new THREE.SphereGeometry(0.0042, 10, 8), shared("ember", () => new THREE.MeshStandardMaterial({ color: "#ff6a1c", emissive: "#ff4a08", emissiveIntensity: 2.2 })), 0, -0.067, -0.047);
  for (let i = 0; i < 4; i++) add(g, new THREE.TorusGeometry(0.0255, 0.0034, 7, 30).rotateX(PI / 2 + 0.18), cord, 0, at + 0.13 + i * 0.0085, z);
  return arm;
}

/** The three-cornered spike of the 1700s and 1800s: a socket over the muzzle, an elbow, and a long blade beside the barrel. */
function socketBayonet(g: THREE.Object3D, muzzle: number, z: number, tip: number) {
  add(g, tube(muzzle - 0.07, muzzle - 0.004, 0.0152, 0.0145), bright(), 0, 0, z);
  add(g, new THREE.TorusGeometry(0.0152, 0.0022, 6, 20).rotateX(PI / 2), bright(), 0, muzzle - 0.066, z);
  const elbow = new THREE.CatmullRomCurve3([[-0.012, muzzle - 0.03], [-0.03, muzzle - 0.022], [-0.034, muzzle + 0.01], [-0.034, muzzle + 0.04]].map(([x, y]) => new THREE.Vector3(x, y, z)));
  add(g, new THREE.TubeGeometry(elbow, 14, 0.0055, 8), bright());
  const blade = new THREE.CylinderGeometry(0.0012, 0.0125, tip - muzzle - 0.03, 3, 6);
  blade.computeVertexNormals();
  const m = blade.toNonIndexed();
  m.computeVertexNormals();
  add(g, m.translate(0, (tip + muzzle + 0.03) / 2, 0), bright(), -0.034, 0, z);
}
/** A knife bayonet under the barrel. */
function knifeBayonet(g: THREE.Object3D, muzzle: number, z: number, tip: number, handle: THREE.Material) {
  add(g, box(0.02, 0.105, 0.026), handle, 0, muzzle - 0.04, z + 0.026);
  add(g, box(0.014, 0.008, 0.062), blued(), 0, muzzle + 0.016, z + 0.012);
  add(g, new THREE.TorusGeometry(0.0115, 0.003, 6, 18).rotateX(PI / 2), blued(), 0, muzzle + 0.016, z);
  add(g, plate([[-0.012, 0], [0.011, 0], [0.011, tip - muzzle - 0.06], [-0.012, tip - muzzle - 0.02]], 0.0035), bright(), 0, muzzle + 0.02, z + 0.027);
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A muzzle-loading musket. Flintlocks are smooth-bores of the 1700s, caplocks the rifle muskets of the 1860s. */
function musket(n: string): WeaponModel {
  const g = new THREE.Group(), caplock = /springfield|enfield|minie|percussion|rifle/.test(n), plain = /trade|matchlock/.test(n), match = /matchlock/.test(n), bess = !caplock && !/charleville|french/.test(n), enfield = /enfield/.test(n);
  const metal = enfield ? blued() : bright(), fittings = bess || enfield ? brass() : bright(), z = -0.034, muzzle = caplock ? 1.09 : 1.14, tip = plain ? muzzle : muzzle + 0.43;
  add(g, loft([[-0.365, 0.058, 0.06, 0.0235], [-0.3, 0.052, 0.056, 0.0255], [-0.17, 0.026, 0.038, 0.0225], [-0.05, 0.003, 0.0235, 0.0185], [0.04, -0.004, 0.0235, 0.02], [0.12, -0.01, 0.028, 0.0235], [0.24, -0.013, 0.025, 0.021], [0.46, -0.018, 0.0195, 0.0185], [muzzle - 0.1, -0.022, 0.0165, 0.0165]]), walnut());
  add(g, loft([[-0.373, 0.058, 0.061, 0.0245], [-0.362, 0.058, 0.061, 0.0245]]), fittings);
  add(g, tube(0.09, muzzle, 0.0145, 0.0105), metal, 0, 0, z);
  add(g, new THREE.CylinderGeometry(0.0085, 0.0085, 0.004, 18), shared("bore", () => M.plain("#060606", 0.9)), 0, muzzle + 0.0002, z);
  add(g, plate([[0, -0.05], [0.006, -0.04], [0.006, 0.03], [0, 0.04]], 0.01), metal, 0, 0.075, -0.026); // breech tang
  add(g, box(0.003, 0.012, 0.006), brass(), 0, muzzle - 0.1, z - 0.012); // foresight
  if (caplock) for (const s of [-1, 1]) add(g, box(0.003, 0.02, 0.012), metal, s * 0.006, 0.26, z - 0.017);
  // Bands (or, on the Brown Bess, brass pipes for the ramrod).
  for (const y of bess ? [0.52, 0.74, 0.94] : [0.44, 0.7, muzzle - 0.14]) add(g, loft([[y, -0.02, 0.0215, 0.0195], [y + (bess ? 0.012 : 0.022), -0.02, 0.021, 0.019]]), fittings);
  const stowed = add(g, tube(0.4, muzzle - 0.03, 0.0036, 0.0036, 8), bright(), 0, 0, 0.001);
  add(stowed, tube(muzzle - 0.05, muzzle - 0.03, 0.0062, 0.0062, 10), bright());
  guard(g, fittings, 0.035, 0.018);
  const cock = match ? matchwork(g, 0.115, -0.012, 0.0225, metal) : lockwork(g, 0.115, -0.012, 0.0225, !caplock, metal);
  if (!plain) socketBayonet(g, muzzle, z, tip);
  const rod = add(g, tube(-1.02, 0, 0.0036, 0.0036, 8), bright(), 0, 0, z);
  rod.visible = false;
  return { object: g, edge: [plain ? muzzle - 0.2 : muzzle + 0.06, tip], offhand: 0.42, handle: V(0, 0.86, -0.5), gun: { muzzle: V(0, muzzle, z), lock: V(-0.035, 0.15, -0.03), butt: V(0, -0.368, 0.045), load: "ram", pan: !caplock, smoke: 1, rod, stowed, cock } };
}

/** The American M1: fat walnut stock, gas cylinder under the muzzle, big peep sight. */
function garand(): WeaponModel {
  const g = new THREE.Group(), z = -0.03, muzzle = 0.76, tip = muzzle + 0.27, park = parkerized();
  add(g, loft([[-0.325, 0.056, 0.062, 0.0215], [-0.26, 0.05, 0.058, 0.0235], [-0.13, 0.024, 0.036, 0.0225], [-0.03, 0.006, 0.0255, 0.02], [0.05, 0.002, 0.03, 0.0245], [0.2, 0, 0.0295, 0.026], [0.33, -0.002, 0.024, 0.0235], [0.46, -0.006, 0.019, 0.021]]), walnut());
  add(g, loft([[-0.333, 0.056, 0.063, 0.0225], [-0.322, 0.056, 0.063, 0.0225]]), park);
  add(g, loft([[0.26, z - 0.004, 0.0155, 0.0195], [0.45, z - 0.003, 0.014, 0.018]]), walnut());
  add(g, loft([[0.47, -0.016, 0.0225, 0.019], [0.62, -0.016, 0.0205, 0.0175]]), walnut());
  for (const y of [0.455, 0.622]) add(g, loft([[y, -0.016, 0.0235, 0.02], [y + 0.012, -0.016, 0.0235, 0.02]]), park);
  add(g, loft([[0.0, z + 0.002, 0.0185, 0.0205], [0.06, z, 0.0185, 0.0215], [0.24, z, 0.0165, 0.0205], [0.262, z, 0.012, 0.014]], 0.55), park);
  add(g, tube(0.24, muzzle, 0.0105, 0.0082), park, 0, 0, z);
  add(g, tube(0.6, 0.745, 0.0098), park, 0, 0, z + 0.021); // gas cylinder
  add(g, tube(0.742, 0.752, 0.0112), park, 0, 0, z + 0.021);
  add(g, box(0.022, 0.018, 0.012), park, 0, 0.725, z - 0.008);
  for (const s of [-1, 1]) add(g, box(0.0025, 0.013, 0.017), park, s * 0.009, 0.725, z - 0.018).rotation.y = s * 0.35;
  add(g, box(0.002, 0.004, 0.015), park, 0, 0.725, z - 0.017);
  add(g, box(0.02, 0.026, 0.02), park, 0, 0.02, z - 0.021);
  for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.0085, 0.0085, 0.007, 14).rotateZ(PI / 2), park, s * 0.021, 0.02, z - 0.014);
  const bolt = new THREE.Group();
  g.add(bolt);
  add(bolt, tube(0.09, 0.2, 0.0085), bright(), 0, 0, z - 0.008);
  add(bolt, new THREE.CapsuleGeometry(0.0045, 0.012, 4, 8).rotateZ(PI / 2), park, -0.028, 0.2, z);
  add(g, tube(0.2, 0.6, 0.0042), park, -0.017, 0, z + 0.012); // operating rod
  guard(g, park, 0.03, 0.028, 0.042);
  knifeBayonet(g, muzzle, z, tip, shared("grip", () => M.plain("#23211e", 0.6)));
  return { object: g, edge: [muzzle + 0.04, tip], offhand: 0.34, handle: V(0, 0.8, -0.6), gun: { muzzle: V(0, muzzle, z), lock: V(-0.012, 0.15, z - 0.02), butt: V(0, -0.33, 0.045), load: "clip", pan: false, smoke: 0, bolt } };
}

/** The German Kar98k: slim laminated stock, bolt handle turned down, hooded foresight. */
function mauser(): WeaponModel {
  const g = new THREE.Group(), z = -0.031, muzzle = 0.77, tip = muzzle + 0.27, steel = blued();
  add(g, loft([[-0.325, 0.058, 0.061, 0.0205], [-0.26, 0.052, 0.057, 0.0225], [-0.12, 0.024, 0.034, 0.0205], [-0.02, 0.004, 0.0245, 0.0185], [0.06, -0.001, 0.028, 0.0225], [0.24, -0.004, 0.027, 0.0225], [0.36, -0.01, 0.0215, 0.0195], [0.62, -0.017, 0.0175, 0.0165]]), beech());
  add(g, loft([[-0.334, 0.058, 0.062, 0.0215], [-0.322, 0.058, 0.062, 0.0215]]), steel);
  add(g, loft([[0.33, z - 0.003, 0.014, 0.0175], [0.6, z - 0.002, 0.012, 0.0155]]), beech());
  for (const y of [0.42, 0.6]) add(g, loft([[y, -0.018, 0.0225, 0.0195], [y + 0.014, -0.018, 0.022, 0.019]]), steel);
  add(g, loft([[0.02, z, 0.013, 0.0145], [0.05, z, 0.0165, 0.018], [0.22, z, 0.0165, 0.018], [0.245, z, 0.013, 0.0145]]), steel);
  add(g, tube(0.24, muzzle, 0.0115, 0.008), steel, 0, 0, z);
  add(g, box(0.017, 0.06, 0.012), steel, 0, 0.29, z - 0.015).rotation.x = -0.12; // rear sight
  add(g, box(0.012, 0.02, 0.008), steel, 0, muzzle - 0.03, z - 0.011);
  add(g, new THREE.TorusGeometry(0.0085, 0.0014, 6, 18).rotateX(PI / 2).scale(1, 9, 1), steel, 0, muzzle - 0.03, z - 0.02);
  add(g, box(0.026, 0.1, 0.012), steel, 0, 0.11, 0.028); // magazine floor
  const bolt = new THREE.Group();
  bolt.position.set(0, 0, z);
  g.add(bolt);
  add(bolt, tube(-0.045, 0.16, 0.0085), bright(), 0, 0, -0.002);
  add(bolt, tube(-0.06, -0.03, 0.0098), steel, 0, 0, -0.002);
  const arm = new THREE.CatmullRomCurve3([V(-0.006, 0.05, 0), V(-0.026, 0.05, 0.004), V(-0.037, 0.047, 0.02), V(-0.041, 0.043, 0.036)]);
  add(bolt, new THREE.TubeGeometry(arm, 12, 0.0038, 8), bright());
  add(bolt, new THREE.SphereGeometry(0.0095, 14, 10), bright(), -0.042, 0.042, 0.041);
  guard(g, steel, 0.02, 0.026, 0.042);
  knifeBayonet(g, muzzle, z, tip, shared("bakelite", () => M.plain("#4a2417", 0.45)));
  return { object: g, edge: [muzzle + 0.04, tip], offhand: 0.34, handle: V(0, 0.82, -0.57), gun: { muzzle: V(0, muzzle, z), lock: V(-0.012, 0.13, z - 0.018), butt: V(0, -0.332, 0.046), load: "clip", pan: false, smoke: 0, bolt } };
}

/** A sea-service flintlock pistol, or the all-steel kind made in the Highlands. Also hung on a pirate's sling, so it is exported by itself. */
export function flintlockPistol(steel = false): WeaponModel {
  const g = new THREE.Group(), z = -0.05, muzzle = 0.29, stock = steel ? bright() : walnut(), fittings = steel ? bright() : brass();
  // The butt curves down from the lock to a brass cap; the hand sits round it.
  const spine = new THREE.CatmullRomCurve3([V(0, -0.055, 0.055), V(0, -0.03, 0.018), V(0, 0.012, -0.022), V(0, 0.06, -0.037), V(0, 0.15, -0.04), V(0, 0.255, -0.042)]);
  const tubeGeo = new THREE.TubeGeometry(spine, 48, 0.0165, 14), p = tubeGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = Math.floor(i / 15) / 48, c = spine.getPointAt(v), k = v < 0.35 ? 1.12 - v * 0.3 : v < 0.6 ? 1.05 : 0.95 - (v - 0.6) * 0.5;
    p.setXYZ(i, p.getX(i) * k * 0.92, c.y + (p.getY(i) - c.y) * k * 1.2, c.z + (p.getZ(i) - c.z) * k * 1.12);
  }
  tubeGeo.computeVertexNormals();
  add(g, tubeGeo, stock);
  if (steel) {
    // Butt split into two ram's horns, with a round pricker between them.
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.0125, 0.0055, 9, 26, PI * 1.6).rotateZ(s > 0 ? -0.6 : PI - PI * 1.6 + 0.6), stock, s * 0.0125, -0.062, 0.061).rotation.x = -0.7;
    add(g, new THREE.SphereGeometry(0.0055, 12, 8), stock, 0, -0.066, 0.066);
  } else add(g, new THREE.SphereGeometry(0.021, 18, 12).scale(1, 0.95, 0.8), brass(), 0, -0.056, 0.058).rotation.x = -0.7;
  add(g, tube(0.055, muzzle, 0.0128, 0.0098), bright(), 0, 0, z - 0.004);
  add(g, tube(muzzle - 0.014, muzzle, 0.0118), fittings, 0, 0, z - 0.004);
  add(g, new THREE.CylinderGeometry(0.0075, 0.0075, 0.003, 14), shared("bore", () => M.plain("#060606", 0.9)), 0, muzzle, z - 0.004);
  add(g, loft([[0.2, -0.045, 0.0185, 0.0165], [0.212, -0.045, 0.0185, 0.0165]]), fittings);
  add(g, tube(0.13, 0.28, 0.0032), ashRod(), 0, 0, -0.026);
  guard(g, fittings, 0.055, -0.02, 0.032);
  const cock = lockwork(g, 0.075, -0.042, 0.0175, true, bright(), 0.72);
  return { object: g, edge: [0.2, muzzle], offhand: 0, handle: V(0, 0.45, -0.89), gun: { muzzle: V(0, muzzle, z - 0.004), lock: V(-0.026, 0.1, -0.055), butt: null, load: "none", pan: true, smoke: 0.7, cock } };
}
const ashRod = () => shared("rodwood", () => M.wood("#8a6236"));

/** Any gun by name, held to shoot, to stab with its bayonet, or to swing by the barrel end of the grip. */
export function buildGun(kind: WeaponKind, name: string): WeaponModel {
  const n = name.toLowerCase();
  const model = kind === "pistol" ? flintlockPistol(/steel/.test(n)) : /garand|\bm1\b/.test(n) ? garand() : /98|mauser|bolt|lee|mosin|arisaka/.test(n) ? mauser() : musket(n);
  return holdAs(kind, model);
}
/** The same gun used another way: only the end that does the hurting changes. */
export function holdAs(kind: WeaponKind, model: WeaponModel): WeaponModel {
  return kind === "butt" ? { ...model, edge: [-0.2, model.gun!.butt!.y] } : model;
}

/** A streak of hot air behind a bullet, one metre long, pointing along +Z. */
export function buildBullet(): THREE.Group {
  const g = new THREE.Group(), mat = shared("streak", () => new THREE.MeshBasicMaterial({ color: "#ffe2a8", transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.001, 1.6, 6).rotateX(PI / 2).translate(0, 0, -0.8), mat));
  return g;
}
