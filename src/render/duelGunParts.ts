/**
 * The bits every gun model is made from: metals and woods, tubes, stocks, plates and locks.
 * Guns point UP from the hand (muzzle towards +Y), the top faces -Z and the lock is on the right (-X).
 */
import * as THREE from "three";
import * as M from "./human/materials";

const PI = Math.PI;
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const made = new Map<string, THREE.Material>();
export const shared = (name: string, make: () => M.Stuff | THREE.Material) => {
  let m = made.get(name);
  if (!m) {
    const s = make();
    made.set(name, (m = "mat" in s ? s.mat : s));
  }
  return m;
};
export const walnut = () => shared("walnut", () => M.wood("#5b3820"));
export const beech = () => shared("beech", () => M.wood("#7a4f2c"));
export const bright = () => shared("bright", () => M.metal("#b9bec4", 0.8));
export const blued = () => shared("blued", () => M.metal("#3b3f45", 0.55));
export const parkerized = () => shared("parkerized", () => M.metal("#4b4d4a", 0.25));
export const brass = () => shared("gunbrass", () => M.metal("#c29a4c", 0.7));
export const polymer = () => shared("polymer", () => M.plain("#1d1e20", 0.55));
export const tan = () => shared("tanplastic", () => M.plain("#85745a", 0.7));
export const bore = () => shared("bore", () => M.plain("#060606", 0.9));
const flint = () => shared("flint", () => M.plain("#5d564c", 0.5));

/** Points on the gun that the acting and the smoke need to find (in the gun's own frame). */
export interface GunParts {
  muzzle: THREE.Vector3;
  /** The pan, nipple or breech: where the other hand primes it or feeds it, and where a flintlock flashes. */
  lock: THREE.Vector3;
  /** Middle of the butt plate, for the shoulder (long guns only). */
  butt: THREE.Vector3 | null;
  /** How it is reloaded: rammed from the muzzle, fed from a clip, a new magazine, or loose cartridges one by one. */
  load: "ram" | "clip" | "mag" | "shells" | "none";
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
  /** A breech block that hinges up like a trapdoor. */
  breech?: THREE.Object3D;
  /** Worked by hand after each shot: a lever under the grip (it swings down), or a pump under the barrel (it slides back). */
  lever?: THREE.Object3D;
  pump?: THREE.Object3D;
  /** A pistol's slide, which jumps back by itself. */
  slide?: THREE.Object3D;
  /** A magazine that comes out, and where the left hand takes hold of it. For loose cartridges: where they go in. */
  mag?: THREE.Object3D;
  feed?: THREE.Vector3;
  /** How far the fore-end lies above (-) the right hand, where the left hand holds a gun with a pistol grip. */
  fore?: number;
  /** The left hand holds an upright handle instead of the fore-end. */
  foregrip?: boolean;
  /** How high the sights stand over the barrel, if not 2 cm. */
  sight?: number;
  /** It has a silencer: hardly any flash. */
  quiet?: boolean;
}

export function add(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
export const tube = (from: number, to: number, r0: number, r1 = r0, sides = 18) => new THREE.CylinderGeometry(r1, r0, to - from, sides, 4).translate(0, (from + to) / 2, 0);
export const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

/** A smooth solid through a row of rounded sections: [along the gun, centre up/down, half height, half width]. */
export function loft(rows: [number, number, number, number][], square = 0.72): THREE.BufferGeometry {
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
export function plate(outline: [number, number][], thick: number) {
  const s = new THREE.Shape(outline.map(([up, y]) => new THREE.Vector2(up, y)));
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 1 }).translate(0, 0, -thick / 2).rotateY(PI / 2);
}
export const guard = (g: THREE.Object3D, mat: THREE.Material, y: number, z: number, long = 0.05) => {
  const c = new THREE.CatmullRomCurve3([[-long * 1.3, 0], [-long * 0.7, 0.014], [0, 0.03], [long * 0.6, 0.016], [long * 1.2, 0]].map(([a, d]) => new THREE.Vector3(0, y + a, z + d)));
  add(g, new THREE.TubeGeometry(c, 24, 0.0032, 6).scale(1.7, 1, 1), mat);
  add(g, box(0.004, 0.006, 0.022), mat, 0, y + 0.004, z + 0.01).rotation.x = 0.25;
};

/** Flintlock or caplock on the right side of the stock. Returns the cock. */
export function lockwork(g: THREE.Object3D, at: number, z: number, x: number, flintlock: boolean, mat: THREE.Material, size = 1) {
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
export function matchwork(g: THREE.Object3D, at: number, z: number, x: number, mat: THREE.Material) {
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

/** Black end of the barrel. */
export const mouth = (g: THREE.Object3D, y: number, z: number, r: number) => add(g, new THREE.CylinderGeometry(r, r, 0.004, 16), bore(), 0, y + 0.0002, z);
/** A pistol grip: leaning back a little under the hand. `top` is how far above the hand it starts. */
export const pistolGrip = (g: THREE.Object3D, mat: THREE.Material, top: number, thick = 0.027, low = 0.062) =>
  add(g, plate([[top, -0.028], [top, 0.02], [0.01, 0.016], [-low, -0.012], [-low - 0.004, -0.05], [0.005, -0.03]], thick), mat);
/** Trigger and its bow, `z` below the gun's middle. */
export const trigger = (g: THREE.Object3D, mat: THREE.Material, y = 0.035, z = -0.03) => guard(g, mat, y, z, 0.032);
/** Foresight and backsight: small upright blades. */
export const sights = (g: THREE.Object3D, mat: THREE.Material, back: number, front: number, z: number, tall = 0.014) => {
  add(g, box(0.003, 0.012, tall), mat, 0, front, z - tall / 2);
  for (const s of [-1, 1]) add(g, box(0.004, 0.012, tall * 0.8), mat, s * 0.005, back, z - tall * 0.4);
};
/** A knife bayonet under the barrel. */
export function knifeBayonet(g: THREE.Object3D, muzzle: number, z: number, tip: number, handle: THREE.Material) {
  add(g, box(0.02, 0.105, 0.026), handle, 0, muzzle - 0.04, z + 0.026);
  add(g, box(0.014, 0.008, 0.062), blued(), 0, muzzle + 0.016, z + 0.012);
  add(g, new THREE.TorusGeometry(0.0115, 0.003, 6, 18).rotateX(PI / 2), blued(), 0, muzzle + 0.016, z);
  add(g, plate([[-0.012, 0], [0.011, 0], [0.011, tip - muzzle - 0.06], [-0.012, tip - muzzle - 0.02]], 0.0035), bright(), 0, muzzle + 0.02, z + 0.027);
}
