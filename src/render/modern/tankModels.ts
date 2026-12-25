/** The tanks: Sherman, StuG III and Panzer IV. */
import * as THREE from "three";
import { block, mat, PAINT, shade, slab, stars, STEEL, TRACK, tracks, tube, type Model } from "./vehicleParts";

const start = (side: "us" | "de") => ({ body: new THREE.Group(), hull: mat(PAINT[side].hull), trim: mat(PAINT[side].trim), dark: mat(TRACK), steel: mat(STEEL) });

export function sherman(): Model {
  const { body, hull, trim, dark, steel } = start("us");
  tracks(body, 1.1, 5.7, dark, trim, 6);
  body.add(slab([[-2.6, 0.5], [2.35, 0.5], [2.75, 0.85], [2.5, 1.2], [1.55, 1.85], [-2.2, 1.85], [-2.75, 1.45]], 2.35, hull));
  body.add(block([0.5, 0.3, 0.4], [-0.6, 1.72, 1.85], hull), block([0.5, 0.3, 0.4], [0.6, 1.72, 1.85], hull), tube(0.035, 0.6, steel, 1.45, 2.2));
  // Steel teeth for tearing through hedgerow banks.
  for (const x of [-0.9, -0.3, 0.3, 0.9]) body.add(block([0.08, 0.3, 0.75], [x, 0.6, 3.0], steel));
  body.add(block([1.5, 0.35, 0.5], [0, 2.0, -2.0], trim));
  const turret = new THREE.Group();
  const dome = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.08, 0.78, 12).scale(1, 1, 1.18).translate(0, 0.39, -0.1), hull));
  turret.add(dome, block([1.05, 0.55, 0.35], [0, 0.4, 1.1], trim), tube(0.085, 2.1, steel, 0.42, 1.1, 0.07));
  const hatch = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.18, 10).translate(0.35, 0.86, -0.25), trim)), top = tube(0.04, 1.1, steel, 1.12, -0.4);
  top.position.x = -0.35;
  turret.add(hatch, top);
  // The white star.
  turret.add(...stars(0.3, 1.09, 0.4, -0.1));
  turret.position.y = 1.85;
  body.add(turret);
  return { body, turret };
}

export function stug(): Model {
  const { body, hull, trim, dark, steel } = start("de");
  tracks(body, 1.2, 5.3, dark, trim, 6);
  body.add(slab([[-2.6, 0.5], [2.4, 0.5], [2.7, 0.8], [2.3, 1.15], [1.2, 1.3], [-2.65, 1.35]], 2.2, hull));
  body.add(slab([[-1.0, 1.3], [1.35, 1.3], [1.0, 1.95], [-0.7, 2.0]], 2.5, hull));
  body.add(tube(0.3, 0.55, trim, 1.6, 1.1, 0.22), tube(0.085, 2.5, steel, 1.6, 1.5, 0.075), tube(0.13, 0.32, steel, 1.6, 3.95));
  body.add(block([0.5, 0.16, 0.5], [-0.6, 2.06, -0.25], trim), block([0.45, 0.4, 0.04], [0.5, 2.18, 0.15], trim), tube(0.03, 0.7, steel, 2.2, 0.15));
  // Side skirts, with a splash of green over the sand yellow.
  for (const s of [-1, 1]) for (const [z, m] of [[-1.7, hull], [-0.6, trim], [0.5, hull], [1.5, trim]] as const) body.add(block([0.04, 0.65, 1.02], [s * 1.48, 0.92, z], m));
  body.add(block([1.9, 0.3, 0.7], [0, 1.5, -2.0], trim));
  return { body, turret: null };
}

export function panzer4(): Model {
  const { body, hull, trim, dark, steel } = start("de"), turret = new THREE.Group();
  tracks(body, 1.2, 5.6, dark, trim, 8);
  body.add(slab([[-2.7, 0.5], [2.45, 0.5], [2.8, 0.85], [2.6, 1.15], [1.75, 1.25], [1.65, 1.75], [-2.2, 1.75], [-2.8, 1.3]], 2.3, hull));
  body.add(tube(0.035, 0.45, steel, 1.5, 1.7), block([0.55, 0.18, 0.05], [-0.65, 1.55, 1.72], dark), block([2.0, 0.22, 0.8], [0, 1.84, -1.6], trim));
  for (const s of [-1, 1]) for (const [z, m] of [[-1.95, hull], [-0.85, trim], [0.25, hull], [1.35, trim]] as const) body.add(block([0.04, 0.8, 1.02], [s * 1.52, 1.0, z], m));
  turret.add(slab([[-1.0, 0], [0.95, 0], [0.8, 0.68], [-0.95, 0.72]], 1.55, hull));
  // Thin plates stand off round the turret.
  for (const s of [-1, 1]) turret.add(block([0.04, 0.55, 1.9], [s * 1.08, 0.36, -0.35], s > 0 ? trim : hull));
  turret.add(block([1.9, 0.55, 0.04], [0, 0.36, -1.45], hull), block([0.7, 0.42, 0.4], [0, 0.36, 1.0], trim), tube(0.08, 2.75, steel, 0.38, 1.1, 0.07), tube(0.13, 0.32, steel, 0.38, 3.8));
  turret.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.32, 12).translate(0, 0.86, -0.55), trim)));
  turret.position.y = 1.78;
  body.add(turret);
  return { body, turret };
}
