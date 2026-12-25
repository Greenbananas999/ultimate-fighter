/** Half-tracks, armoured cars, trucks and small cars. */
import * as THREE from "three";
import { block, crewman, mat, PAINT, shade, slab, stars, STEEL, TRACK, tracks, tube, wheel, type Model, type P } from "./vehicleParts";

type Side = "us" | "de";
const start = (side: Side) => ({ body: new THREE.Group(), hull: mat(PAINT[side].hull), trim: mat(PAINT[side].trim), canvas: mat(PAINT[side].canvas), dark: mat(TRACK), steel: mat(STEEL) });
/** A machine gun on a post. */
const gunAt = (g: THREE.Group, x: number, y: number, z: number, long: number, m: THREE.Material) => {
  const barrel = tube(0.035, long, m, y, z);
  barrel.position.x = x;
  g.add(barrel, block([0.12, 0.16, 0.5], [x, y, z], m), block([0.07, 0.4, 0.07], [x, y - 0.25, z], m));
};
/** An open box: floor and four walls, with nothing on top. */
function tub(g: THREE.Group, half: number, z0: number, z1: number, y0: number, y1: number, m: THREE.Material, floor: THREE.Material) {
  const mid = (z0 + z1) / 2, long = z1 - z0, high = y1 - y0;
  g.add(block([half * 2, 0.08, long], [0, y0 + 0.04, mid], floor), block([half * 2, high, 0.06], [0, (y0 + y1) / 2, z0], m), block([half * 2, high, 0.06], [0, (y0 + y1) / 2, z1], m));
  for (const s of [-1, 1]) g.add(block([0.06, high, long], [s * half, (y0 + y1) / 2, mid], m));
}

export function m3(): Model {
  const { body, hull, trim, dark, steel } = start("us");
  tracks(body, 0.92, 2.9, dark, trim, 4, -1.35);
  for (const s of [-1, 1]) wheel(body, s * 0.9, 1.95, 0.46), body.add(block([0.42, 0.08, 1.25], [s * 0.9, 1.0, 1.95], hull));
  body.add(slab([[0.6, 0.6], [2.6, 0.6], [2.65, 1.45], [1.0, 1.6], [0.6, 1.6]], 1.3, hull), block([1.1, 0.75, 0.04], [0, 1.05, 2.68], trim), block([1.5, 0.22, 0.25], [0, 0.65, 2.9], steel));
  body.add(block([1.9, 0.5, 0.05], [0, 1.95, 0.85], hull), block([0.5, 0.14, 0.03], [-0.45, 2.0, 0.89], dark), block([0.5, 0.14, 0.03], [0.45, 2.0, 0.89], dark));
  tub(body, 0.98, -2.95, 0.6, 0.85, 2.0, hull, trim);
  body.add(block([0.35, 0.16, 2.2], [-0.7, 1.35, -1.6], trim), block([0.35, 0.16, 2.2], [0.7, 1.35, -1.6], trim));
  crewman(body, -0.45, 2.0, 0.2, "us");
  crewman(body, 0.35, 2.35, -0.35, "us");
  gunAt(body, 0.35, 2.4, 0.15, 1.35, steel);
  body.add(...stars(0.3, 1.02, 1.45, -1.3));
  return { body, turret: null };
}

function hanomag(short75: boolean): Model {
  const { body, hull, trim, dark, steel } = start("de");
  tracks(body, 0.88, 3.7, dark, trim, 6, -0.95);
  for (const s of [-1, 1]) wheel(body, s * 0.85, 2.1, 0.46), body.add(block([0.36, 0.07, 1.2], [s * 0.86, 1.0, 2.1], trim));
  // The boat-shaped nose, and walls that lean in towards the top.
  body.add(slab([[0.4, 0.55], [2.55, 0.6], [2.85, 0.95], [2.55, 1.2], [1.1, 1.45], [0.75, 1.75], [0.4, 1.75]], 1.35, hull), block([1.6, 0.16, 0.03], [0, 1.6, 0.98], dark));
  body.add(slab([[-2.9, 1.15], [0.6, 1.15], [0.6, 1.2], [-2.8, 1.2]], 1.95, trim));
  for (const s of [-1, 1]) for (const [y, x, lean] of [[0.9, 0.92, 0.14], [1.47, 0.89, -0.2]] as const) {
    const wall = block([0.06, 0.62, 3.4], [0, 0, 0], s > 0 && y > 1 ? trim : hull);
    wall.position.set(s * x, y, -1.1);
    wall.rotation.z = -s * lean;
    body.add(wall);
  }
  body.add(block([1.75, 1.1, 0.06], [0, 1.2, -2.8], hull));
  crewman(body, -0.42, 1.72, 0.1, "de");
  if (short75) body.add(block([0.75, 0.55, 0.06], [0.3, 1.95, 0.55], trim), tubeAt(0.3, tube(0.09, 1.25, steel, 1.92, 0.5, 0.08)));
  else body.add(block([0.7, 0.42, 0.04], [0, 2.0, 0.5], trim)), gunAt(body, 0, 2.02, 0.4, 0.95, steel), crewman(body, 0.1, 2.0, -0.05, "de");
  gunAt(body, 0, 1.95, -2.7, -0.7, steel);
  return { body, turret: null };
}
const tubeAt = (x: number, m: THREE.Mesh) => ((m.position.x = x), m);
export const sdkfz251 = () => hanomag(false);
export const sdkfz2519 = () => hanomag(true);

export function m8(): Model {
  const { body, hull, trim, dark, steel } = start("us"), turret = new THREE.Group();
  for (const s of [-1, 1]) for (const z of [1.6, -0.75, -1.85]) wheel(body, s * 1.05, z, 0.5, 0.3);
  body.add(slab([[-2.4, 0.6], [2.1, 0.55], [2.55, 0.95], [2.2, 1.35], [1.2, 1.6], [-1.3, 1.6], [-2.5, 1.35]], 1.75, hull));
  for (const s of [-1, 1]) body.add(block([0.4, 0.07, 2.5], [s * 1.08, 1.1, -1.3], trim), block([0.4, 0.07, 1.2], [s * 1.08, 1.1, 1.6], trim), block([0.45, 0.24, 0.35], [s * 0.4, 1.62, 1.35], hull));
  // Open-topped turret with a thin 37 mm gun.
  turret.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.84, 0.6, 14, 1, true).translate(0, 0.3, 0), hull)), block([0.6, 0.42, 0.3], [0, 0.32, 0.78], trim), tube(0.05, 1.5, steel, 0.34, 0.85, 0.04));
  crewman(turret, -0.28, 0.72, -0.15, "us");
  gunAt(turret, 0.3, 0.95, -0.45, 1.1, steel);
  turret.position.y = 1.6;
  body.add(turret, block([1.2, 0.06, 0.5], [0, 1.63, -1.6], dark), ...stars(0.27, 0.9, 1.05, 0.4));
  return { body, turret };
}

export function sdkfz222(): Model {
  const { body, hull, trim, steel } = start("de"), turret = new THREE.Group();
  for (const s of [-1, 1]) for (const z of [1.45, -1.35]) wheel(body, s * 0.86, z, 0.48, 0.26), body.add(block([0.32, 0.07, 1.25], [s * 0.88, 1.03, z], trim));
  body.add(slab([[-2.3, 0.6], [2.0, 0.6], [2.4, 0.9], [1.3, 1.25], [0.75, 1.65], [-0.9, 1.65], [-2.4, 1.2]], 1.4, hull), block([1.44, 0.4, 1.0], [0, 0.95, 0.05], trim));
  // Ten-sided open turret with a mesh lid against grenades.
  turret.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.78, 0.5, 10, 1, true).translate(0, 0.25, 0), hull)), tube(0.045, 1.35, steel, 0.42, 0.4, 0.035), tubeAt(0.25, tube(0.03, 0.7, steel, 0.42, 0.4)));
  for (const s of [-1, 1]) turret.add(block([0.03, 0.45, 0.95], [s * 0.6, 0.68, 0], trim));
  crewman(turret, 0, 0.62, -0.2, "de");
  turret.position.y = 1.65;
  body.add(turret);
  return { body, turret };
}

/** A lorry with a canvas top over hoops. */
function truck(side: Side, axles: number[], nose: P[], cab: number): Model {
  const { body, hull, trim, canvas, dark, steel } = start(side), rear = -3.1;
  for (const s of [-1, 1]) for (const z of axles) wheel(body, s * 0.88, z, 0.47, z < 0 ? 0.36 : 0.24, PAINT[side].trim);
  for (const s of [-1, 1]) body.add(block([0.42, 0.07, 1.15], [s * 0.86, 1.02, axles[0]], trim));
  body.add(block([0.8, 0.16, 5.9], [0, 0.66, -0.2], steel), slab(nose, 1.15, hull), block([0.9, 0.6, 0.05], [0, 1.05, nose[1][0] + 0.02], dark), block([1.9, 0.18, 0.12], [0, 0.65, nose[1][0] + 0.22], steel));
  body.add(slab([[cab - 1.05, 0.75], [cab + 0.15, 0.75], [cab + 0.05, 1.6], [cab - 0.1, 2.15], [cab - 1.05, 2.15]], 1.75, side === "us" ? canvas : hull), block([1.5, 0.42, 0.05], [0, 1.82, cab + 0.03], dark));
  const front = cab - 1.2, long = front - rear;
  body.add(block([2.05, 0.55, long], [0, 1.2, (front + rear) / 2], hull));
  const hood = new THREE.Shape([[-1.0, 0], [1.0, 0], [1.0, 0.8], [0.7, 1.15], [-0.7, 1.15], [-1.0, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)));
  body.add(shade(new THREE.Mesh(new THREE.ExtrudeGeometry(hood, { depth: long - 0.1, bevelEnabled: false }).translate(0, 1.45, rear + 0.05), canvas)));
  if (side === "us") body.add(...stars(0.25, 0.91, 1.3, cab - 0.5));
  return { body, turret: null };
}
export const gmc = () => truck("us", [2.15, -1.35, -2.4], [[0.9, 0.7], [2.85, 0.7], [2.85, 1.4], [0.9, 1.55]], 1.0);
export const opel = () => truck("de", [2.0, -1.9], [[0.8, 0.7], [2.7, 0.7], [2.65, 1.3], [2.3, 1.45], [0.8, 1.55]], 0.95);

export function jeep(): Model {
  const { body, hull, trim, dark, steel } = start("us");
  for (const s of [-1, 1]) for (const z of [1.05, -1.0]) wheel(body, s * 0.65, z, 0.36, 0.18);
  body.add(slab([[0.35, 0.45], [1.55, 0.45], [1.55, 0.95], [0.35, 1.02]], 1.05, hull), block([0.8, 0.4, 0.03], [0, 0.72, 1.57], dark), block([1.3, 0.12, 0.1], [0, 0.5, 1.7], steel));
  for (const s of [-1, 1]) body.add(block([0.28, 0.05, 0.75], [s * 0.65, 0.88, 1.1], hull));
  tub(body, 0.72, -1.6, 0.35, 0.45, 0.95, hull, trim);
  // Windscreen folded flat, as it was near the front.
  body.add(block([1.3, 0.05, 0.5], [0, 1.07, 0.6], trim), block([0.3, 0.5, 0.5], [0, 0.9, -1.8], dark), ...stars(0.18, 0.76, 0.72, -0.9));
  crewman(body, -0.35, 1.35, -0.2, "us");
  crewman(body, 0.1, 1.55, -1.0, "us");
  gunAt(body, 0.1, 1.55, -0.65, 1.1, steel);
  return { body, turret: null };
}

export function kubelwagen(): Model {
  const { body, hull, trim, canvas, dark, steel } = start("de");
  for (const s of [-1, 1]) for (const z of [1.15, -1.15]) wheel(body, s * 0.66, z, 0.35, 0.17);
  body.add(slab([[0.6, 0.45], [1.75, 0.5], [1.7, 0.75], [0.6, 1.08]], 1.05, hull), slab([[-1.9, 0.5], [-1.1, 0.45], [-1.1, 1.1], [-1.45, 1.05]], 1.2, hull));
  for (const s of [-1, 1]) body.add(block([0.26, 0.05, 0.8], [s * 0.66, 0.8, 1.15], trim));
  tub(body, 0.75, -1.1, 0.6, 0.42, 1.08, hull, trim);
  // A spare wheel on the nose and the folded hood behind.
  body.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.14, 12).rotateX(0.28).translate(0, 1.0, 1.2), dark)), block([1.45, 0.2, 0.35], [0, 1.18, -1.15], canvas), block([1.4, 0.4, 0.03], [0, 1.3, 0.62], steel));
  crewman(body, -0.35, 1.42, 0.05, "de");
  return { body, turret: null };
}
