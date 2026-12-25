/** Puts a whole town up in 3D from its plan (src/sim/town): houses, yard walls and everything standing about. */
import * as THREE from "three";
import type { Blow } from "../arena/plants";
import { seeded } from "../battleWorld";
import { onGround, SIDES, sideLength, sideOut, type Town } from "../../sim/town/plan";
import { buildHouse } from "./house";
import { buildLitter } from "./litter";
import { Piles } from "./pile";
import { daylight, Solid } from "./solid";
import { buildFence, buildThing } from "./things";
import { buildTrees } from "./trees";

export interface Built3D {
  /** Everything solid, and the leaves on the trees. */
  object: THREE.Group;
  leaves: THREE.Object3D[];
  solid: Solid;
  /** May a plant grow here? And a spot at the foot of some wall. */
  open(x: number, z: number): boolean;
  corner(): [number, number];
}

export function buildTown(town: Town, seed: number, blow: Blow): Built3D {
  const object = new THREE.Group(), solid = new Solid(town), piles = new Piles((x, y, z, nx, ny, nz) => daylight(solid, x, y, z, nx, ny, nz)), rand = seeded(seed * 31 + 7);
  for (const h of town.houses) buildHouse(piles, town.id, h);
  town.fences.forEach((f, k) => buildFence(piles, town.id, f, k));
  for (const t of town.things) buildThing(piles, t, rand, town.id);
  buildLitter(piles, town, rand);
  const leaves = buildTrees(piles, town.things, rand, blow);
  object.add(...piles.meshes());
  return {
    object, leaves, solid,
    open: (x, z) => !solid.indoors(x, z, 0.12) && town.things.every((t) => Math.hypot(x - t.x, z - t.z) > t.r * 0.9),
    corner() {
      const h = town.houses[Math.floor(rand() * town.houses.length)], f = town.fences[Math.floor(rand() * town.fences.length)];
      if (f && rand() < 0.4) {
        const u = rand(), off = (rand() < 0.5 ? 1 : -1) * 0.3;
        return [f.a.x + (f.b.x - f.a.x) * u + off, f.a.z + (f.b.z - f.a.z) * u + off];
      }
      const side = rand() < 0.3 ? 0 : 1 + Math.floor(rand() * 3), { n, t } = SIDES[side], out = sideOut(h, side) + 0.3 + rand() * 0.25, along = (rand() - 0.5) * sideLength(h, side), at = onGround(h, n.x * out + t.x * along, n.z * out + t.z * along);
      return [at.x, at.z];
    },
  };
}
