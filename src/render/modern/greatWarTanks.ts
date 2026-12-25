/** The tanks of 1916-1918: the British rhomboid, the German A7V and the French Renault FT. Looks only. */
import * as THREE from "three";
import { block, mat, PAINT, shade, slab, tube, type Model } from "./vehicleParts";

/**
 * The rhomboid British heavy. Its tracks run right round the hull, which is what let it climb a parapet and
 * span a trench, and its guns sit in sponsons on the sides rather than in a turret.
 */
function rhomboid(male: boolean): Model {
  const body = new THREE.Group(), hull = mat(PAINT.uk.hull), trim = mat(PAINT.uk.trim), dark = mat("#3b3a33"), steel = mat("#2b2d2a");
  // The side plates, in the famous lozenge shape, with the track running round the outside of each.
  const outline: [number, number][] = [[-4.1, 0.95], [-3.5, 0.2], [1.4, 0.05], [3.5, 0.75], [4.15, 1.65], [4.0, 2.25], [-3.6, 2.3], [-4.2, 1.7]];
  for (const s of [-1, 1]) {
    body.add(slab(outline, 0.42, dark, s * 1.52));
    // Track links, as a row of blocks following the outline.
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i], b = outline[(i + 1) % outline.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const link = block([0.5, 0.17, len], [s * 1.52, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2], trim);
      link.rotation.x = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      body.add(link);
    }
  }
  // The body between the tracks, lower than the tracks that frame it.
  body.add(slab([[-3.6, 0.55], [3.5, 0.55], [3.8, 1.1], [3.6, 1.95], [-3.4, 2.0]], 2.6, hull));
  body.add(block([2.2, 0.3, 1.5], [0, 2.05, 0.9], hull), block([0.9, 0.35, 0.9], [0, 2.3, 1.5], trim));
  // Sponsons: a six-pounder on each side if male, machine guns if female.
  for (const s of [-1, 1]) {
    const pod = block([0.95, 0.85, 1.8], [s * 1.75, 1.35, 0.2], hull);
    body.add(pod);
    if (male) {
      const gun = tube(0.075, 2.3, steel, 1.35, 0.9, 0.065);
      gun.position.x = s * 2.1;
      gun.rotation.y = s * 0.5;
      body.add(gun);
    } else {
      const gun = tube(0.045, 0.8, steel, 1.45, 1.0);
      gun.position.x = s * 2.0;
      gun.rotation.y = s * 0.55;
      body.add(gun);
    }
  }
  // The unditching beam carried across the roof, and the exhaust.
  body.add(block([3.1, 0.22, 0.22], [0, 2.46, -0.6], mat("#6b5536")), tube(0.09, 0.5, steel, 2.3, -1.6));
  return { body, turret: null };
}
export const markIV = () => rhomboid(true);
export const markIVFemale = () => rhomboid(false);

/** The A7V: a tall armoured box on a tractor chassis, with a captured field gun in the nose and a crew of eighteen. */
export function a7v(): Model {
  const body = new THREE.Group(), hull = mat(PAINT.de.hull), trim = mat(PAINT.de.trim), steel = mat("#2b2d2a"), dark = mat("#3b3a33");
  for (const s of [-1, 1]) {
    body.add(block([0.52, 0.55, 5.6], [s * 1.25, 0.35, 0], dark));
    for (let z = -2.6; z <= 2.6; z += 0.45) body.add(block([0.6, 0.14, 0.34], [s * 1.25, 0.12, z], trim));
  }
  // The slab sides, overhanging the tracks the whole way round.
  body.add(slab([[-3.3, 0.5], [3.3, 0.5], [3.3, 2.1], [2.9, 2.45], [-2.9, 2.45], [-3.3, 2.1]], 3.1, hull));
  body.add(block([2.0, 0.45, 0.5], [0, 2.6, 0.4], trim), block([1.1, 0.3, 1.1], [0, 2.85, 0.1], hull));
  // The 57 mm gun in the front plate, and machine guns along the sides and at the back.
  body.add(tube(0.085, 1.5, steel, 1.35, 3.1, 0.075));
  for (const s of [-1, 1]) {
    const mg = tube(0.04, 0.7, steel, 1.6, 1.4);
    mg.position.x = s * 1.6;
    mg.rotation.y = s * 1.3;
    body.add(mg, block([0.3, 0.3, 0.3], [s * 1.5, 1.6, -2.9], trim));
  }
  body.add(tube(0.04, 0.7, steel, 1.6, -3.3));
  // A big iron cross painted on each side.
  for (const s of [-1, 1]) for (const [w, h] of [[0.9, 0.26], [0.26, 0.9]] as const) body.add(block([0.03, h, w], [s * 1.57, 1.5, -0.9], mat("#1c1c1a")));
  return { body, turret: null };
}

/** The Renault FT: small, cheap, two men, and the first tank with its gun in a turret that goes all the way round. */
export function renaultFT(): Model {
  const body = new THREE.Group(), hull = mat(PAINT.fr.hull), trim = mat(PAINT.fr.trim), steel = mat("#2b2d2a"), dark = mat("#3b3a33"), turret = new THREE.Group();
  for (const s of [-1, 1]) {
    body.add(slab([[-1.5, 0.12], [1.55, 0.12], [2.0, 0.75], [2.0, 1.15], [-1.5, 0.95]], 0.36, dark, s * 0.78));
    for (let z = -1.3; z <= 1.8; z += 0.4) body.add(block([0.44, 0.12, 0.3], [s * 0.78, 0.1, z], trim));
  }
  body.add(slab([[-1.4, 0.35], [1.5, 0.35], [1.7, 0.8], [1.5, 1.25], [-1.3, 1.2]], 1.36, hull));
  // The tail that let it cross a trench its own length could not.
  body.add(slab([[-2.9, 0.5], [-1.3, 0.75], [-1.3, 1.05], [-2.7, 0.8]], 0.5, trim));
  // The little round turret with the 37 mm gun.
  turret.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.62, 10).translate(0, 0.31, 0), hull)));
  turret.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.14, 8).translate(0, 0.66, -0.1), trim)));
  turret.add(tube(0.055, 0.85, steel, 0.34, 0.5, 0.05));
  turret.position.set(0, 1.2, 0.25);
  body.add(turret);
  return { body, turret };
}
