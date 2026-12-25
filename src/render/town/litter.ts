/** What a shelled house leaves on the ground round it: loose bricks, splinters and plaster. All of it lies below the ankle, so nobody has to walk round it. */
import { onGround, SIDES, sideOut, type House, type Town } from "../../sim/town/plan";
import type { Rand } from "../arena/hewn";
import { lookOf } from "./look";
import type { Piles } from "./pile";

export function buildLitter(piles: Piles, town: Town, rand: Rand): void {
  const drop = (h: House, x: number, z: number, big: number) => {
    const at = onGround(h, x, z), roll = rand(), core = lookOf(town.id, h).core, size = 0.7 + rand() * 0.6 * big;
    const [skin, w, t, d] = roll < 0.6 ? [core, 0.21 * size, 0.07 * size, 0.11 * size] as const : roll < 0.85 ? [{ ...core, pic: "plaster", tint: "#c9bfa9" }, 0.24 * size, 0.04, 0.17 * size] as const : [{ pic: "planks", tile: 1.5, tint: "#8d7c6a" }, 0.07, 0.04, 0.5 * size + 0.2] as const;
    piles.box(skin, [at.x, t * 0.4 + rand() * 0.03 * big, at.z], [w, t, d], [(rand() - 0.5) * 0.5, rand() * 6.3, (rand() - 0.5) * 0.5], 0.65 + rand() * 0.5);
  };
  for (const h of town.houses) {
    if (h.ruin < 0.12) continue;
    // Thickest at the foot of the walls, inside and out, and in front of every hole.
    for (let i = 0; i < 90 * h.ruin; i++) {
      const side = Math.floor(rand() * 4), { n, t } = SIDES[side], out = sideOut(h, side) + (rand() < 0.7 ? 1 : -1) * (0.2 + rand() ** 2 * 1.8), along = (rand() - 0.5) * (side % 2 ? h.deep : h.wide);
      drop(h, n.x * out + t.x * along, n.z * out + t.z * along, 1);
    }
    h.sides.forEach((openings, side) => {
      const { n, t } = SIDES[side];
      for (const o of openings) if (o.kind === "gap" || o.kind === "low") for (let i = 0; i < 34; i++) {
        const out = sideOut(h, side) + (rand() + rand() - 0.8) * 1.1, along = o.at + (rand() - 0.5) * o.wide * 1.25;
        drop(h, n.x * out + t.x * along, n.z * out + t.z * along, 1.6);
      }
    });
  }
}
