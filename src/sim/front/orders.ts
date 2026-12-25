/** From "take Bastogne" to where each regiment actually goes. */
import type { FrontOrder, Side } from "../../data/fronts";
import { FRONT as F } from "../balance";
import { canFight, foesAt, friendsAt, onMap, taskOf, weight, type Picture, type State, type Unit } from "./state";
import { apart, around, direction, hexAt, hours, type Mode, type World } from "./world";

/** Hand out orders. Units that aren't mentioned carry on with what they were told before. */
export function giveOrders(s: State, side: Side, orders: FrontOrder[]) {
  for (const u of s.units) {
    if (u.side !== side || u.status === "gone") continue;
    // An order to a single unit beats one to its whole division.
    const o = orders.find((x) => x.who.includes(u.id)) ?? orders.find((x) => x.who.includes(u.division));
    if (!o || (u.order && same(u.order, o))) continue;
    Object.assign(u, { order: o, leg: 0, goal: -1, waited: 0 });
    if (u.status !== "attacking") u.next = -1;
  }
}
const same = (a: FrontOrder, b: FrontOrder) => a.do === b.do && a.at === b.at && a.to === b.to && a.then === b.then && a.effort === b.effort && a.stand === b.stand;

/** The place it is going for now. */
export function aim(w: World, u: Unit): number {
  const o = u.order, id = u.leg && o?.then ? o.then : o?.at;
  return id ? (w.places.find((p) => p.id === id)?.hex ?? -1) : -1;
}

/** Work out which cell each unit should stand in. Only done when an order is new or the situation has upset it. */
export function setGoal(w: World, s: State, p: Picture, u: Unit) {
  const at = aim(w, u), task = taskOf(u);
  if (at < 0) return void (u.goal = u.hex);
  if (task === "attack" && s.owner[at] !== u.side) return void (u.goal = at);
  if (task === "withdraw" || task === "delay" || task === "reserve") return void (u.goal = room(w, s, p, u, at, 2) ?? at);
  const taken = s.units.filter((o) => o !== u && o.side === u.side && onMap(o) && o.goal >= 0 && o.order && (aim(w, o) === at || (u.order!.to && o.order.to === u.order!.to))).map((o) => o.goal);
  if (task === "surround") return void (u.goal = spread(w, p, u, ring(w, at, 2), taken, at, (h) => apart(w, h, at) >= 1 && (s.owner[h] === u.side ? 0.5 : 0)) ?? at);
  const end = u.order!.to && w.places.find((q) => q.id === u.order!.to)?.hex;
  if (end) {
    // Share the line out evenly, in the order the units happen to come.
    const mine = s.units.filter((o) => o.side === u.side && o.status !== "gone" && o.order && o.order.do === "hold" && o.order.at === u.order!.at && o.order.to === u.order!.to), k = mine.indexOf(u), t = mine.length > 1 ? k / (mine.length - 1) : 0.5;
    const h = hexAt(w, w.x[at] + (w.x[end] - w.x[at]) * t, w.y[at] + (w.y[end] - w.y[at]) * t);
    return void (u.goal = room(w, s, p, u, h, 2) ?? h);
  }
  u.goal = spread(w, p, u, [at, ...ring(w, at, 1), ...ring(w, at, 2)], taken, at, (h) => threat(w, s, u.side, h) * 0.5) ?? u.hex;
}
/** All cells exactly this many steps away. */
export function ring(w: World, at: number, k: number): number[] {
  const out: number[] = [], span = k + 1, r = Math.floor(at / w.cols), c = at % w.cols;
  for (let q = r - span; q <= r + span; q++) for (let d = c - span; d <= c + span; d++) if (q >= 0 && d >= 0 && q < w.rows && d < w.cols && apart(w, at, q * w.cols + d) === k) out.push(q * w.cols + d);
  return out;
}
const free = (w: World, p: Picture, u: Unit, h: number) => !w.sea[h] && !foesAt(p, h, u.side).length && friendsAt(p, h, u.side).filter((o) => o !== u).length < w.front.stack;
function room(w: World, s: State, p: Picture, u: Unit, at: number, reach: number): number | null {
  const all = [at, ...ring(w, at, 1), ...(reach > 1 ? ring(w, at, 2) : [])];
  return all.find((h) => free(w, p, u, h) && s.owner[h] === u.side) ?? all.find((h) => free(w, p, u, h)) ?? null;
}
/** How exposed a cell is: how much ground around it belongs to the enemy. */
const threat = (w: World, s: State, side: Side, h: number) => Math.min(3, [...ring(w, h, 1), ...ring(w, h, 2)].filter((o) => s.owner[o] !== side && !w.sea[o]).length / 3);
/** The best cell of these: useful, near the middle, and not where a friend is already going. */
function spread(w: World, p: Picture, u: Unit, cells: number[], taken: number[], at: number, worth: (h: number) => number | false): number | null {
  let best: number | null = null, most = -Infinity;
  for (const h of cells) {
    const v = worth(h);
    if (v === false || w.sea[h] || foesAt(p, h, u.side).length > 0) continue;
    const gap = taken.length ? Math.min(...taken.map((o) => apart(w, o, h))) : 2, good = v + Math.min(2, gap) * 1.6 - apart(w, h, at) * 0.7 - apart(w, h, u.hex) * 0.05 + (h === at && !taken.includes(at) ? 2 : 0) + w.town[h] * 0.3 + w.wood[h] * 0.2;
    if (good > most) [best, most] = [h, good];
  }
  return best;
}

/** How it travels: infantry gets a lift when no enemy is about. */
export function modeOf(w: World, s: State, u: Unit): Mode {
  const safe = !s.units.some((o) => o.side !== u.side && canFight(o) && apart(w, o.hex, u.hex) <= 3);
  if (u.kind === "airmobile" && safe && u.supply > 0.3) return "air";
  if (u.kind === "infantry" || u.kind === "airborne" || u.kind === "airmobile") return safe && w.front.sides[u.side].trucks ? "truck" : "foot";
  return u.kind === "armor" ? "tracks" : "wheels";
}

/** Quickest way to a cell, as this unit would judge it: round strongpoints rather than through them, and not nose to tail with friends. `may` can rule out some of the cells beside it. Returns the next step, or -1. */
export function nextStep(w: World, s: State, p: Picture, u: Unit, goal: number, shy: boolean, may?: (h: number) => boolean): number {
  if (goal === u.hex || goal < 0) return -1;
  const mode = modeOf(w, s, u), cost = new Float64Array(w.n).fill(Infinity), from = new Int16Array(w.n).fill(-1), heap: [number, number][] = [[0, u.hex]], foe = u.side ? 0 : 1, mine = Math.max(0.3, weight(w, u, u.hex)) * 2;
  cost[u.hex] = 0;
  while (heap.length) {
    const [c, h] = pop(heap);
    if (h === goal) break;
    if (c > cost[h]) continue;
    for (let d = 0; d < 6; d++) {
      const o = w.near[h * 6 + d];
      if (o < 0 || (w.sea[o] && mode !== "air") || (may && h === u.hex && !may(o))) continue;
      let t = hours(w, h, d, mode);
      const there = p.at.get(o);
      if (there) {
        let foes = 0, friends = 0;
        for (const x of there) x.side === u.side ? friends++ : (foes += weight(w, x, o) * (1 + x.dug * F.DUG));
        if (foes) t += shy ? 400 : 5 + Math.min(40, (foes / mine) * 14);
        if (friends >= w.front.stack) t += o === goal ? 2 : 6;
        else if (friends) t += 0.8;
      }
      if (p.near[foe][o]) t = t * F.NEAR_ENEMY + (shy ? 5 : 0.5);
      if (s.owner[o] !== u.side) t *= shy ? 3 : 1.15;
      if (w.belt[foe][o] && s.owner[o] !== u.side) t += 3 * w.belt[foe][o];
      if (c + t < cost[o]) {
        cost[o] = c + t;
        from[o] = h;
        push(heap, [c + t, o]);
      }
    }
  }
  if (from[goal] < 0) return -1;
  let h = goal;
  while (from[h] !== u.hex) h = from[h];
  return h;
}
function push(heap: [number, number][], v: [number, number]) {
  heap.push(v);
  for (let i = heap.length - 1; i; ) {
    const up = (i - 1) >> 1;
    if (heap[up][0] <= heap[i][0]) break;
    [heap[up], heap[i]] = [heap[i], heap[up]];
    i = up;
  }
}
function pop(heap: [number, number][]): [number, number] {
  const top = heap[0], last = heap.pop()!;
  if (heap.length) {
    heap[0] = last;
    for (let i = 0; ; ) {
      const l = i * 2 + 1, r = l + 1, k = r < heap.length && heap[r][0] < heap[l][0] ? r : l;
      if (k >= heap.length || heap[k][0] >= heap[i][0]) break;
      [heap[k], heap[i]] = [heap[i], heap[k]];
      i = k;
    }
  }
  return top;
}

/** A way out for a beaten unit: a free cell away from the enemy, on its own ground if possible. -1 = trapped. */
export function wayOut(w: World, s: State, p: Picture, u: Unit, from: number[]): number {
  const foe = u.side ? 0 : 1, home = w.supply[u.side].reduce((b, v) => (apart(w, v.hex, u.hex) < apart(w, b, u.hex) ? v.hex : b), w.supply[u.side][0].hex);
  let best = -1, most = -Infinity;
  for (const h of around(w, u.hex)) {
    if (!free(w, p, u, h) || (s.owner[h] !== u.side && p.near[foe][h])) continue;
    const d = direction(w, u.hex, h), good = (s.owner[h] === u.side ? 3 : 0) - (p.near[foe][h] ? 1.5 : 0) + Math.min(...from.map((a) => apart(w, a, h))) * 1.5 + (apart(w, u.hex, home) - apart(w, h, home)) * 0.8 - (w.river[u.hex * 6 + d] && !w.road[u.hex * 6 + d] ? 1 : 0);
    if (good > most) [best, most] = [h, good];
  }
  return best;
}
