/** Tanks and carriers from other armies and later wars: T-34, Chi-Ha, M13/40, R35, M48, M1 Abrams, Bradley, BMPs, T-55 and T-72. */
import * as THREE from "three";
import { block, mat, PAINT, shade, slab, STEEL, TRACK, tracks, tube, type Army, type Model } from "./vehicleParts";

const start = (side: Army) => ({ body: new THREE.Group(), turret: new THREE.Group(), hull: mat(PAINT[side].hull), trim: mat(PAINT[side].trim), dark: mat(TRACK), steel: mat(STEEL) });
/** A round turret or hatch. */
const drum = (r: number, r2: number, high: number, long: number, y: number, z: number, m: THREE.Material, sides = 12) => shade(new THREE.Mesh(new THREE.CylinderGeometry(r2, r, high, sides).scale(1, 1, long).translate(0, y + high / 2, z), m));
const moved = (m: THREE.Mesh, x: number) => ((m.position.x = x), m);
function finish(body: THREE.Group, turret: THREE.Group, y: number, z = 0): Model {
  turret.position.set(0, y, z);
  body.add(turret);
  return { body, turret };
}

export function t34(): Model {
  const { body, turret, hull, trim, dark, steel } = start("su");
  tracks(body, 1.2, 5.9, dark, trim, 5);
  // One long sloping plate in front, and sides that lean in.
  body.add(slab([[-2.9, 0.6], [2.6, 0.55], [3.0, 0.85], [1.35, 1.65], [-2.3, 1.65], [-3.0, 1.1]], 1.95, hull));
  for (const s of [-1, 1]) {
    const side = block([0.06, 0.75, 4.6], [0, 0, 0], hull), drumTank = moved(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.95, 9).rotateX(Math.PI / 2).translate(0, 1.32, -1.5), trim)), s * 1.2);
    side.position.set(s * 1.13, 1.3, -0.4);
    side.rotation.z = s * 0.6;
    body.add(side, drumTank, block([0.42, 0.06, 5.6], [s * 1.2, 0.94, -0.05], trim));
  }
  body.add(block([0.55, 0.05, 0.4], [-0.45, 1.36, 2.02], trim), tube(0.035, 0.4, steel, 1.2, 2.2));
  turret.add(drum(1.0, 0.72, 0.72, 1.3, 0, 0, hull, 10), block([0.75, 0.42, 0.4], [0, 0.36, 1.05], trim), tube(0.085, 2.9, steel, 0.38, 1.1, 0.07), moved(drum(0.32, 0.3, 0.28, 1, 0.68, -0.25, trim), -0.32));
  return finish(body, turret, 1.65, 0.45);
}

export function chiha(): Model {
  const { body, turret, hull, trim, dark, steel } = start("jp");
  tracks(body, 0.98, 4.9, dark, trim, 6);
  body.add(slab([[-2.4, 0.45], [2.1, 0.45], [2.5, 0.75], [1.5, 1.05], [1.2, 1.5], [-1.6, 1.5], [-2.5, 0.95]], 1.75, hull), tube(0.03, 0.4, steel, 1.25, 1.35));
  for (const [z, m] of [[-1.4, trim], [0.1, hull], [1.3, trim]] as const) for (const s of [-1, 1]) body.add(block([0.4, 0.05, 1.2], [s * 1.0, 0.92, z], m));
  turret.add(drum(0.82, 0.72, 0.55, 1.1, 0, 0, hull), tube(0.075, 0.95, steel, 0.28, 0.75, 0.065), drum(0.32, 0.3, 0.25, 1, 0.53, -0.1, trim), moved(tube(0.03, 0.5, steel, 0.3, -1.4), 0.3));
  // The rail aerial round the turret.
  const rail = shade(new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.025, 5, 22, Math.PI * 1.5).rotateX(Math.PI / 2).translate(0, 0.62, 0), steel));
  rail.rotation.y = Math.PI * 0.25;
  turret.add(rail);
  return finish(body, turret, 1.5, 0.1);
}

export function m13(): Model {
  const { body, turret, hull, trim, dark, steel } = start("it");
  tracks(body, 0.95, 4.6, dark, trim, 8);
  body.add(slab([[-2.3, 0.45], [2.0, 0.45], [2.35, 0.75], [2.1, 1.05], [1.25, 1.1], [1.15, 1.65], [-0.75, 1.65], [-0.85, 1.25], [-2.3, 1.15]], 1.7, hull));
  body.add(moved(tube(0.03, 0.45, steel, 1.42, 1.15), 0.55), moved(tube(0.03, 0.45, steel, 1.42, 1.15), 0.42), block([1.3, 0.1, 1.0], [0, 1.22, -1.55], trim));
  turret.add(drum(0.75, 0.68, 0.6, 1.1, 0, 0, hull, 9), block([0.6, 0.38, 0.25], [0, 0.3, 0.75], trim), tube(0.055, 1.15, steel, 0.32, 0.8, 0.045), block([0.75, 0.05, 0.6], [0, 0.62, -0.15], trim));
  return finish(body, turret, 1.65, 0.25);
}

export function r35(): Model {
  const { body, turret, hull, trim, dark, steel } = start("fr");
  tracks(body, 0.78, 3.9, dark, trim, 5);
  // Rounded cast hull, and a small one-man turret.
  body.add(slab([[-1.85, 0.4], [1.65, 0.4], [2.0, 0.7], [1.75, 1.05], [0.95, 1.2], [0.75, 1.5], [-0.75, 1.5], [-1.9, 1.05]], 1.4, hull), block([0.55, 0.14, 0.05], [-0.25, 1.33, 0.9], dark), block([1.1, 0.12, 0.9], [0, 1.24, -1.25], trim));
  turret.add(drum(0.66, 0.52, 0.62, 1.12, 0, 0, hull, 9), tube(0.05, 0.65, steel, 0.32, 0.6, 0.045), drum(0.27, 0.16, 0.24, 1, 0.6, -0.05, trim, 8), block([0.3, 0.28, 0.2], [0, 0.32, 0.58], trim));
  return finish(body, turret, 1.5, 0.1);
}

export function m48(): Model {
  const { body, turret, hull, trim, dark, steel } = start("us");
  tracks(body, 1.45, 6.6, dark, trim, 6);
  // The hull and turret are cast and rounded like half an egg.
  body.add(slab([[-3.2, 0.55], [2.7, 0.55], [3.3, 0.95], [2.5, 1.4], [1.4, 1.6], [-3.2, 1.55]], 2.35, hull));
  for (const s of [-1, 1]) body.add(block([0.55, 0.07, 6.2], [s * 1.45, 1.05, 0], trim), block([0.45, 0.3, 1.3], [s * 1.45, 1.23, -0.9], trim));
  turret.add(shade(new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.78, 1.35), hull)), block([0.9, 0.45, 0.4], [0, 0.4, 1.4], trim), tube(0.1, 3.3, steel, 0.42, 1.5, 0.08), moved(drum(0.38, 0.33, 0.38, 1, 0.85, -0.15, trim), 0.4), moved(tube(0.035, 1.0, steel, 1.15, 0.1), 0.4));
  turret.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 10).rotateX(Math.PI / 2).translate(0, 0.42, 4.75), steel)), block([1.7, 0.35, 0.6], [0, 0.45, -1.65], trim));
  return finish(body, turret, 1.58, 0.35);
}

export function abrams(): Model {
  const { body, turret, hull, trim, dark, steel } = start("sand");
  tracks(body, 1.5, 7.4, dark, trim, 7);
  body.add(slab([[-3.7, 0.55], [3.0, 0.5], [3.9, 0.95], [2.0, 1.3], [-3.75, 1.45], [-3.85, 0.9]], 2.6, hull));
  for (const s of [-1, 1]) body.add(block([0.07, 0.62, 6.4], [s * 1.78, 0.98, 0.1], hull), block([0.6, 0.06, 7.0], [s * 1.5, 1.28, -0.1], hull));
  // Flat, wedge-fronted turret with baskets at the back.
  turret.add(slab([[-1.7, 0], [1.5, 0], [1.95, 0.32], [1.3, 0.78], [-1.7, 0.78]], 2.9, hull), tube(0.11, 3.9, steel, 0.42, 1.8, 0.09), shade(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.6, 10).rotateX(Math.PI / 2).translate(0, 0.42, 3.9), steel)), block([2.7, 0.45, 0.6], [0, 0.4, -2.0], trim));
  turret.add(moved(drum(0.42, 0.38, 0.28, 1, 0.76, -0.2, trim), 0.6), moved(tube(0.04, 1.2, steel, 1.2, -0.1), 0.6), moved(tube(0.03, 0.8, steel, 1.05, 0), -0.6), block([0.4, 0.3, 0.45], [-0.75, 0.92, 0.45], trim));
  return finish(body, turret, 1.42, 0.2);
}

export const bmp2 = () => bmp("su", 2.2, 0.045);
export const bmp1 = () => bmp("iq", 1.3, 0.07);
function bmp(side: Army, barrel: number, bore: number): Model {
  const { body, turret, hull, trim, dark, steel } = start(side);
  tracks(body, 1.25, 5.9, dark, trim, 6);
  // Low, with a sharp nose, ribs across the front plate and two doors behind.
  body.add(slab([[-3.1, 0.5], [2.4, 0.5], [3.3, 1.0], [1.0, 1.42], [-3.1, 1.42]], 2.35, hull));
  for (const z of [1.5, 1.9, 2.3, 2.7]) body.add(block([2.1, 0.05, 0.06], [0, 1.42 - (z - 1) * 0.183, z], trim));
  for (const s of [-1, 1]) body.add(block([0.95, 0.75, 0.12], [s * 0.55, 0.98, -3.12], trim), block([0.5, 0.06, 5.8], [s * 1.25, 1.12, 0], trim), block([0.05, 0.35, 4.6], [s * 1.5, 0.92, -0.2], hull));
  turret.add(drum(1.0, 0.62, 0.48, 1.1, 0, 0, hull, 14), tube(bore, barrel, steel, 0.27, 0.75, bore * 0.8), moved(tube(0.075, 1.0, trim, 0.72, -0.6), 0.1), moved(drum(0.24, 0.22, 0.14, 1, 0.46, -0.15, trim), -0.35));
  return finish(body, turret, 1.42, -0.1);
}

/** Low and round-turreted, the Soviet pattern sold all over the world. */
function soviet(long: number, bore: number, barrel: number, wheels: number, skirts: boolean): Model {
  const { body, turret, hull, trim, dark, steel } = start("iq");
  tracks(body, 1.35, long, dark, trim, wheels);
  body.add(slab([[-long / 2 + 0.05, 0.5], [long / 2 - 0.6, 0.5], [long / 2, 0.85], [long / 2 - 1.5, 1.3], [-long / 2 + 0.1, 1.3]], 2.25, hull));
  for (const s of [-1, 1]) {
    body.add(block([0.6, 0.06, long - 0.3], [s * 1.36, 1.0, 0], trim), moved(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.0, 10).rotateZ(Math.PI / 2).translate(0, 1.2, -long / 2 - 0.15), trim)), s * 0.6));
    if (skirts) body.add(block([0.05, 0.45, long * 0.72], [s * 1.68, 0.82, 0.3], hull));
  }
  turret.add(shade(new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1.1), hull)), block([0.55, 0.32, 0.35], [0, 0.3, 1.1], trim), tube(bore, barrel, steel, 0.32, 1.2, bore * 0.85), shade(new THREE.Mesh(new THREE.CylinderGeometry(bore * 1.6, bore * 1.6, 0.5, 10).rotateX(Math.PI / 2).translate(0, 0.32, 1.2 + barrel * 0.62), steel)));
  turret.add(moved(drum(0.3, 0.28, 0.2, 1, 0.6, -0.2, trim), 0.45), moved(drum(0.28, 0.26, 0.16, 1, 0.58, -0.2, trim), -0.45), moved(tube(0.035, 0.9, steel, 0.95, -0.1), 0.45), block([0.7, 0.3, 0.45], [0, 0.35, -1.25], trim));
  return finish(body, turret, 1.3, 0.2);
}
export const t55 = () => soviet(6.0, 0.085, 3.4, 5, false);
export const t72 = () => soviet(6.6, 0.11, 3.9, 6, true);

export function bradley(): Model {
  const { body, turret, hull, trim, dark, steel } = start("sand");
  tracks(body, 1.3, 6.2, dark, trim, 6);
  // Tall and boxy, with a steep glacis, side armour plates and a missile box on the turret.
  body.add(slab([[-3.1, 0.55], [2.6, 0.55], [3.2, 0.95], [1.9, 1.75], [-3.1, 1.85]], 2.5, hull), block([1.7, 1.0, 0.1], [0, 1.15, -3.13], trim));
  for (const s of [-1, 1]) body.add(block([0.08, 0.95, 5.4], [s * 1.62, 1.15, -0.1], hull), block([0.5, 0.08, 5.8], [s * 1.38, 1.62, -0.1], hull));
  turret.add(slab([[-0.95, 0], [0.95, 0], [0.8, 0.62], [-0.9, 0.66]], 1.8, hull), tube(0.045, 2.1, steel, 0.35, 0.85, 0.035), block([0.35, 0.5, 1.15], [1.08, 0.38, 0], trim), moved(drum(0.32, 0.3, 0.16, 1, 0.64, -0.25, trim), 0.4), block([0.35, 0.28, 0.35], [-0.45, 0.78, 0.35], trim));
  return finish(body, turret, 1.8, 0.1);
}
