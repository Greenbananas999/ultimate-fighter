/** Food, fuel and shells: they come down the roads from the edge of the map, through ground your side holds. */
import type { Side } from "../../data/fronts";
import { FRONT as F } from "../balance";
import { foesAt, friendsAt, isDay, onMap, weatherAt, type FrontEvent, type Picture, type State } from "./state";
import { hours, nameSpot, other, title, type World } from "./world";

const EVERY = 6;
/** Hours of driving from the nearest depot to every cell, and how well that depot is stocked. Infinity = nothing gets through. */
export function supplyLines(w: World, s: State, p: Picture, side: Side): { far: Float32Array; rate: Float32Array } {
  const far = new Float32Array(w.n).fill(Infinity), rate = new Float32Array(w.n), foe = other(side), queue: number[] = [];
  for (const d of w.supply[side]) if (s.owner[d.hex] === side && !foesAt(p, d.hex, side).length) (far[d.hex] = 0), (rate[d.hex] = d.rate), queue.push(d.hex);
  for (let i = 0; i < queue.length; i++) {
    const h = queue[i];
    for (let d = 0; d < 6; d++) {
      const o = w.near[h * 6 + d];
      if (o < 0 || w.sea[o] || s.owner[o] !== side || foesAt(p, o, side).length) continue;
      // Lorries don't drive past enemy guns unless their own troops hold the road.
      if (p.near[foe][o] && !friendsAt(p, o, side).length && p.near[side][o] === 0) continue;
      const t = far[h] + hours(w, h, d, "wheels");
      if (t < far[o] - 0.01) (far[o] = t), (rate[o] = rate[h]), queue.push(o);
    }
  }
  return { far, rate };
}

export function feed(w: World, s: State, p: Picture, log: (side: Side, kind: FrontEvent["kind"], text: string, hex: number, big?: boolean) => void) {
  const sky = weatherAt(w.front, s.hour), clear = isDay(w.front, s.hour);
  for (const side of [0, 1] as const) {
    const { far, rate } = supplyLines(w, s, p, side), newly: number[] = [], freed: number[] = [];
    for (const u of s.units) {
      if (u.side !== side || !onMap(u)) continue;
      const cut = far[u.hex] === Infinity;
      if (cut && !u.cut) newly.push(u.i);
      if (!cut && u.cut) freed.push(u.i);
      u.cut = cut;
      const comes = !cut ? (F.BRING * rate[u.hex]) / (1 + far[u.hex] / F.FAR) / (1 + F.AIR_ROADS * sky.air[other(side)]) : w.front.sides[side].airdrop && clear && sky.air[side] > 0.3 ? F.AIRDROP * 2 : 0;
      u.supply = Math.min(1, u.supply + comes * EVERY);
    }
    const tell = (ids: number[], kind: "cut" | "freed") => {
      if (!ids.length) return;
      const u = s.units[ids[0]], rest = ids.length - 1, who = rest ? `${title(w, u)} and ${rest} more ${rest > 1 ? "units" : "unit"}` : title(w, u), spot = nameSpot(w, u.hex);
      log(side, kind, kind === "cut" ? `${who} ${rest ? "are" : "is"} cut off ${/km/.test(spot) ? spot : `at ${spot}`}.` : `The road to ${who} is open again.`, u.hex, ids.length > 1);
    };
    tell(newly, "cut");
    tell(freed, "freed");
  }
}
