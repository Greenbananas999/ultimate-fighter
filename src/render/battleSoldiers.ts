/**
 * Low-poly soldier shapes for the battlefield. One shape per troop kind, shared by thousands
 * of instances. Each part gets a brightness (body, head, weapon) that the team colour is
 * multiplied by, so a soldier reads as a person with a weapon rather than a pill.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Firearm, Regiment } from "../data/schemas";

export type SoldierKind = "sword" | "spear" | "bow" | "horse" | "musket" | "aim" | "cannon";
export const SOLDIER_KINDS: SoldierKind[] = ["sword", "spear", "bow", "horse", "musket", "aim", "cannon"];

/** Men with muskets are drawn with two shapes: "musket" (weapon shouldered) and "aim" (levelled, bayonet forward). */
export function kindOf({ type, weapon }: { type: Regiment["type"]; weapon?: Firearm }): SoldierKind {
  if (type === "artillery" && weapon) return "cannon";
  if ((type === "line" || type === "skirmisher") && weapon) return "musket";
  if (type === "cavalry" || type === "elephant") return "horse";
  if (type === "spear") return "spear";
  if (type === "archer" || type === "skirmisher" || type === "artillery") return "bow";
  return "sword";
}

/** Paint a whole part with one brightness. */
function part(geo: THREE.BufferGeometry, brightness: number): THREE.BufferGeometry {
  const n = geo.attributes.position.count;
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(brightness), 3));
  return geo;
}

const body = () => part(new THREE.CapsuleGeometry(0.34, 0.9, 2, 6).translate(0, 0.8, 0), 0.85);
const head = (y = 1.85) => part(new THREE.SphereGeometry(0.26, 6, 4).translate(0, y, 0), 1.2);
const shield = (w: number, h: number) => part(new THREE.BoxGeometry(w, h, 0.08).translate(-0.3, 1.0, 0.36), 1.35);

export function soldierGeometry(kind: SoldierKind): THREE.BufferGeometry {
  if (kind === "sword") {
    const sword = part(new THREE.BoxGeometry(0.07, 0.85, 0.07).translate(0.42, 1.4, 0.2), 0.35);
    return mergeGeometries([body(), head(), shield(0.6, 0.85), sword])!;
  }
  if (kind === "spear") {
    // The spear leans forward a little; when the man leans into a charge it comes level.
    const spear = part(new THREE.CylinderGeometry(0.04, 0.04, 4.4, 4).rotateX(0.3).translate(0.4, 2.1, 0.7), 0.3);
    return mergeGeometries([body(), head(), shield(0.65, 0.65), spear])!;
  }
  if (kind === "bow") {
    const bow = part(new THREE.BoxGeometry(0.05, 1.3, 0.05).translate(-0.35, 1.2, 0.42), 0.3);
    return mergeGeometries([body(), head(), bow])!;
  }
  if (kind === "musket" || kind === "aim") {
    // Peaked cap, pale cross-belt, and a long musket with a bright bayonet.
    const cap = part(new THREE.CylinderGeometry(0.24, 0.27, 0.26, 7).translate(0, 2.08, 0), 0.3);
    const belt = part(new THREE.BoxGeometry(0.1, 0.95, 0.04).rotateZ(0.6).translate(0, 1.2, 0.34), 1.9);
    const stock = part(new THREE.BoxGeometry(0.07, 1.5, 0.08), 0.32);
    const bayonet = part(new THREE.BoxGeometry(0.035, 0.5, 0.035).translate(0, 1.0, 0), 1.7);
    const gun = mergeGeometries([stock, bayonet])!;
    if (kind === "aim") gun.rotateX(Math.PI / 2).translate(0.2, 1.6, 0.85);
    else gun.rotateX(-0.12).translate(0.36, 1.75, 0.05);
    return mergeGeometries([body(), head(), cap, belt, gun])!;
  }
  if (kind === "cannon") {
    // One field gun with two of its crew.
    const barrel = part(new THREE.CylinderGeometry(0.17, 0.26, 2.3, 8).rotateX(Math.PI / 2 - 0.08).translate(0, 1.15, 0.5), 0.45);
    const trail = part(new THREE.BoxGeometry(0.25, 0.2, 2.2).rotateX(-0.35).translate(0, 0.6, -1.0), 0.35);
    const wheels = [-1, 1].map((sx) => part(new THREE.TorusGeometry(0.68, 0.08, 4, 12).rotateY(Math.PI / 2).translate(sx * 0.65, 0.72, 0), 0.3));
    const spokes = [-1, 1].flatMap((sx) => [0, 1].map((k) => part(new THREE.BoxGeometry(0.05, 1.3, 0.07).rotateX((k * Math.PI) / 2).translate(sx * 0.65, 0.72, 0), 0.3)));
    const crew = [[-1.35, -0.4], [1.35, -0.9]].flatMap(([x, z]) => [body(), head()].map((g) => g.translate(x, 0, z)));
    return mergeGeometries([barrel, trail, ...wheels, ...spokes, ...crew])!;
  }
  // Horse and rider. The horse is a darker shade of the team colour.
  const trunk = part(new THREE.CapsuleGeometry(0.42, 1.3, 2, 6).rotateX(Math.PI / 2).translate(0, 1.25, 0), 0.55);
  const neck = part(new THREE.CapsuleGeometry(0.2, 0.7, 2, 5).rotateX(0.7).translate(0, 1.85, 1.05), 0.55);
  const legs = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => part(new THREE.BoxGeometry(0.15, 1.0, 0.15).translate(sx * 0.28, 0.5, sz * 0.65), 0.45)));
  const rider = part(new THREE.CapsuleGeometry(0.28, 0.6, 2, 6).translate(0, 2.1, -0.1), 0.95);
  const lance = part(new THREE.CylinderGeometry(0.04, 0.04, 3.6, 4).rotateX(0.5).translate(0.38, 2.6, 0.6), 0.3);
  return mergeGeometries([trunk, neck, ...legs, rider, head(2.85), lance])!;
}

/** The fallen use a plain shape: nobody studies them closely. */
export function corpseGeometry(mounted: boolean): THREE.BufferGeometry {
  return mounted
    ? new THREE.CapsuleGeometry(0.45, 1.4, 2, 5).rotateX(Math.PI / 2).translate(0, 0.9, 0)
    : new THREE.CapsuleGeometry(0.34, 1.0, 2, 5).translate(0, 0.85, 0);
}
