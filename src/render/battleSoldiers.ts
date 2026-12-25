/** What each regiment is drawn as (the shapes themselves are in units/soldier.ts), and the shape of the fallen. */
import * as THREE from "three";
import type { Firearm, Regiment } from "../data/schemas";

export type SoldierKind = "foot" | "horse" | "musket" | "cannon";

/** Men with muskets are drawn with two shapes: weapon shouldered, and levelled with the bayonet forward. */
export function kindOf({ type, weapon }: { type: Regiment["type"]; weapon?: Firearm }): SoldierKind {
  if (type === "artillery" && weapon) return "cannon";
  if ((type === "line" || type === "skirmisher") && weapon) return "musket";
  if (type === "cavalry" || type === "elephant") return "horse";
  return "foot";
}

/** The fallen use a plain shape: nobody studies them closely. */
export function corpseGeometry(mounted: boolean): THREE.BufferGeometry {
  return mounted
    ? new THREE.CapsuleGeometry(0.45, 1.4, 2, 5).rotateX(Math.PI / 2).translate(0, 0.9, 0)
    : new THREE.CapsuleGeometry(0.34, 1.0, 2, 5).translate(0, 0.85, 0);
}
