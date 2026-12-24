/** Anti-tank guns on two wheels, with their trails spread behind them. */
import * as THREE from "three";
import { block, mat, PAINT, shade, STEEL, tube, wheel, type Model } from "./vehicleParts";

function fieldGun(side: "us" | "de", barrel: number, thick: number, shield: [number, number], brake: boolean): Model {
  const body = new THREE.Group(), hull = mat(PAINT[side].hull), trim = mat(PAINT[side].trim), steel = mat(STEEL);
  for (const s of [-1, 1]) {
    wheel(body, s * 0.85, 0, 0.42, 0.2, PAINT[side].trim);
    const trail = block([0.13, 0.13, 3.0], [0, 0, -1.5], trim), wing = block([shield[0] / 2, shield[1], 0.04], [(s * shield[0]) / 4, 0, 0], hull);
    trail.position.set(s * 0.2, 0.5, -0.1);
    trail.rotation.set(-0.13, s * -0.32, 0);
    // The shield's halves are swept back.
    wing.position.set(0, 0.35 + shield[1] / 2, 0.42);
    wing.rotation.y = s * 0.22;
    body.add(trail, wing, block([0.3, 0.3, 0.1], [s * 1.12, 0.14, -2.95], steel));
  }
  body.add(block([1.5, 0.14, 0.16], [0, 0.42, 0], steel), block([0.34, 0.26, 1.5], [0, 0.78, -0.15], trim), block([0.3, 0.3, 0.45], [0, 0.95, -0.75], steel), tube(thick, barrel, steel, 0.95, -0.6, thick * 0.75));
  if (brake) body.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(thick * 1.7, thick * 1.7, 0.34, 10).rotateX(Math.PI / 2).translate(0, 0.95, barrel - 0.6), steel)));
  return { body, turret: null };
}
export const m1Gun = () => fieldGun("us", 2.9, 0.075, [1.7, 0.75], false);
export const pak40 = () => fieldGun("de", 3.7, 0.1, [1.95, 0.8], true);
