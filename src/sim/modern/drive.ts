/** Driving: anything with an engine follows the gates, keeps its distance and, if it is a tank, breaks through where it must. */
import { FIRE, TRENCH } from "../balance";
import { barrier, breakThrough, clearOfHedges, hides, sizeOf, type Spot } from "./ground";
import { gap, rolling, within, type Hull, type Squad } from "./men";
import { findRoute } from "./route";
import { newsOf, type Battle } from "./squad";
import { turn } from "./heavy";

export type Driven = Squad & { hull: Hull };

/** Send it somewhere. The way there is worked out when it sets off. */
export function sendTo(s: Driven, goal: Spot) {
  s.hull.goal = goal;
  s.hull.path = [];
  s.hull.waiting = -1;
  s.arrived = false;
}
function stay(b: Battle, s: Driven) {
  s.arrived = true;
  s.hull.path = [];
  for (const m of s.men) m.still += b.dt;
}

export function drive(b: Battle, s: Driven) {
  const h = s.hull, breach = h.type.breach;
  h.speed = 0;
  if (!h.goal || gap(h, h.goal) < 1.5) return stay(b, s);
  if (!h.path.length) {
    // A tank likes its nose in the hedge in front; nothing wants to stand on the one beside it.
    h.goal = clearOfHedges(b.field, ownSpace(b, s, h.goal), s.kind === "carrier");
    if (gap(h, h.goal) < 1.5) return stay(b, s);
    // A driver would rather go this many metres round than spend the time breaking through.
    const detour = breach ? breach * FIRE.TANK_WITH_MEN : Infinity;
    // Wire goes down under the tracks of anything armoured; a trench stops all but a tank long enough to span it.
    const crush = h.type.bulletproof > 0.5 ? TRENCH.WIRE_CRUSH * FIRE.TANK_WITH_MEN : Infinity;
    const span = h.type.crosses >= TRENCH.WIDE ? TRENCH.CROSS_SECONDS * FIRE.TANK_WITH_MEN : Infinity;
    const way = findRoute(b.field, h, h.goal, detour, breach ? detour / 5 : Infinity, crush, span);
    if (!way) {
      h.goal = null;
      return stay(b, s);
    }
    h.path = way;
  }
  while (h.path.length > 1 && gap(h, h.path[0]) < 1.6) h.path.shift();
  const to = h.path[0], d = gap(h, to);
  if (h.path.length === 1 && d < 1.5) return stay(b, s);
  const want = Math.atan2(to.x - h.x, to.z - h.z), off = turn(h.yaw, want), rate = FIRE.TANK_TURNS * (s.kind === "tank" ? 1 : 2.2) * b.dt;
  h.yaw += Math.max(-rate, Math.min(rate, off));
  for (const m of s.men) m.still = 0;
  if (Math.abs(off) > 0.3) return;
  if (queue(b, s, want)) return;
  const reach = Math.min(d, 3.4), next = { x: h.x + Math.sin(want) * reach, z: h.z + Math.cos(want) * reach }, wall = barrier(b.field, h.x, h.z, next.x, next.z);
  if (wall && wall !== "ditch") {
    if (!breach) return void (h.path = []); // somebody else's idea of a gap: look for the way again
    if (h.breachAt < 0) h.breachAt = b.t + (hides(wall) && wall !== "bamboo" ? breach : breach / 5);
    if (b.t < h.breachAt) return;
    const gapAt = breakThrough(b.field, h, next, FIRE.TANK_GAP);
    if (gapAt) b.onGap(gapAt);
  }
  h.breachAt = -1;
  h.speed = pace(b, s);
  const go = Math.min(d, h.speed * b.dt);
  h.x += Math.sin(want) * go;
  h.z += Math.cos(want) * go;
}

function pace(b: Battle, s: Driven): number {
  const top = s.hull.type.speed;
  if (s.kind === "carrier") return top * FIRE.CARRIER_PACE;
  if (s.kind === "car") return top * FIRE.CAR_PACE;
  // Under fire or near the enemy a tank keeps to walking pace, so the infantry can stay with it.
  const slow = newsOf(b, s).contact >= 0 || s.orders!.steps[s.step].do === "assault";
  return Math.min(top, slow ? FIRE.TANK_WITH_MEN : FIRE.TANK_WITH_MEN * 1.4);
}

/** Wait for the vehicle in front, but not for ever. */
function queue(b: Battle, s: Driven, heading: number): boolean {
  const h = s.hull, ahead = { x: h.x + Math.sin(heading) * 6, z: h.z + Math.cos(heading) * 6 };
  const blocked = b.squads.some((o) => o !== s && o.side === s.side && rolling(o) && within(o.hull, ahead, 4.5) && (o.hull.speed > 0 || o.i < s.i));
  if (!blocked) return void (h.queued = -1), false;
  if (h.queued < 0) h.queued = b.t;
  return b.t - h.queued < 12;
}

/** A place nobody else is parked on or heading for: shuffle to one side, then the other, until there is one. */
export function ownSpace(b: Battle, s: Driven, goal: Spot): Spot {
  const others = b.squads.filter((o): o is Driven => o !== s && !!o.hull && within(o.hull.goal ?? o.hull, goal, 60)).map((o) => (o.hull.dead ? o.hull : (o.hull.goal ?? o.hull)));
  for (let k = 0; k < 9; k++) {
    const at = onField(b, { x: goal.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * FIRE.PARK_APART, z: goal.z });
    if (!others.some((o) => within(o, at, FIRE.PARK_APART * 0.8)) && (!k || !barrier(b.field, goal.x, goal.z, at.x, at.z))) return at;
  }
  return goal;
}

/** Keep a goal on the field. */
export const onField = (b: Battle, p: Spot): Spot => {
  const { width, depth } = sizeOf(b.field);
  return { x: Math.max(12 - width, Math.min(width - 12, p.x)), z: Math.max(12 - depth, Math.min(depth - 12, p.z)) };
};
