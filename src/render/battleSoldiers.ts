/**
 * Low-poly soldier shapes for the battlefield. One shape per troop kind, shared by thousands
 * of instances. Each part gets a brightness (body, head, weapon) that the team colour is
 * multiplied by, so a soldier reads as a person with a weapon rather than a pill.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Regiment } from "../data/schemas";

export type SoldierKind = "sword" | "spear" | "bow" | "horse";
export const SOLDIER_KINDS: SoldierKind[] = ["sword", "spear", "bow", "horse"];

export function kindOf(type: Regiment["type"]): SoldierKind {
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
