/** The built-in general: gives the orders the real one gave, on the days he gave them, and looks after units that are at a loose end. */
import type { FrontOrder, Side } from "../../data/fronts";
import { onMap, type State } from "./state";
import { apart, type World } from "./world";

export function standingOrders(w: World, s: State, side: Side, round: number): FrontOrder[] {
  const me = w.front.sides[side], out: FrontOrder[] = [], done = new Set<string>();
  // The latest word for every unit counts.
  for (const p of [...me.plan].filter((x) => x.round <= round).sort((a, b) => b.round - a.round))
    for (const o of p.orders) {
      const who = o.who.filter((id) => !done.has(id) && !(id.includes("/") && done.has(id.split("/")[0])));
      if (who.length) out.push({ ...o, who });
      who.forEach((id) => done.add(id));
    }
  // Attackers whose places are all taken go for the nearest one that isn't, if attacking is this side's job.
  if (w.front.goal.side !== side) return out;
  return out.flatMap((o) => {
    if (o.do !== "attack" || [o.at, o.then].some((id) => id && s.owner[w.places.find((p) => p.id === id)!.hex] !== side)) return [o];
    const unit = s.units.find((u) => u.side === side && onMap(u) && (o.who.includes(u.id) || o.who.includes(u.division)));
    const next = unit && w.places.filter((p) => p.worth && s.owner[p.hex] !== side).sort((a, b) => apart(w, a.hex, unit.hex) - apart(w, b.hex, unit.hex))[0];
    return [next ? { ...o, at: next.id, then: undefined, why: `${o.at === next.id ? "" : "That's done. "}On to ${next.name}.` } : o];
  });
}
