/**
 * Keeping the front in one piece. The reasons behind these rules are in docs/how-front-lines-move.md; the numbers are under FRONT in balance.ts.
 *   1. Nobody goes far ahead of the troops beside him.
 *   2. Every stretch of the line has someone watching it.
 *   3. A bit of line that sticks out with nothing on its flanks falls back level.
 *   4. Ground that nobody holds goes to the side that lies around it.
 */
import type { Side } from "../../data/fronts";
import { FRONT as F } from "../balance";
import { canFight, foesAt, taskOf, type Picture, type State, type Unit } from "./state";
import { apart, around, other, type World } from "./world";

/** How much of the ground round a cell this side holds, 0 to 1. On a straight front it is about 0.4 just beyond the line and 0.6 just behind it. */
export function backing(w: World, s: State, side: Side, h: number): number {
  let own = 0;
  for (const o of w.disk[h]) if (s.owner[o] === side) own++;
  return own / w.disk[h].length;
}
/** May this unit step into (or attack) a cell of enemy ground, or would it leave its neighbours too far behind? */
export function mayEnter(w: World, s: State, p: Picture, u: Unit, h: number): boolean {
  if (s.owner[h] === u.side) return true;
  const need = F.BACKING[u.order?.effort ?? "normal"], have = backing(w, s, u.side, h);
  if (have >= need || have < need * F.QUIET) return have >= need;
  for (const o of w.disk[h]) if (o !== h && foesAt(p, o, u.side).length) return false;
  return true; // an open flank is only a danger if there is somebody to strike it
}
/** Held up because it is too far ahead: the open ground beside it that it can take instead, so the hole gets wider and not deeper. */
export function widen(w: World, s: State, p: Picture, u: Unit, goal: number): number {
  let best = -1, most = -Infinity;
  for (const h of around(w, u.hex)) {
    if (w.sea[h] || s.owner[h] === u.side || !mayEnter(w, s, p, u, h)) continue;
    const good = backing(w, s, u.side, h) * 4 - apart(w, h, goal) * 0.6 - foesAt(p, h, u.side).length * F.SHOULDER;
    if (good > most) [best, most] = [h, good];
  }
  return best;
}

/** Its neighbours have gone and it sticks out into the enemy: the next cell back, or -1 to stay. Men told to stand, and the garrison of a place, stay. */
export function levelBack(w: World, s: State, p: Picture, u: Unit): number {
  const at = u.order?.at && w.places.find((x) => x.id === u.order!.at)?.hex, task = taskOf(u);
  if (u.order?.stand || at === u.hex || s.owner[u.hex] !== u.side) return -1;
  const now = backing(w, s, u.side, u.hex);
  if (now >= (task === "attack" || task === "surround" ? F.STICKS_OUT.attack : F.STICKS_OUT.hold) || !p.near[other(u.side)][u.hex]) return -1;
  let best = -1, most = now;
  for (const h of around(w, u.hex)) {
    if (w.sea[h] || s.owner[h] !== u.side || foesAt(p, h, u.side).length || (p.at.get(h)?.length ?? 0) >= w.front.stack) continue;
    const b = backing(w, s, u.side, h);
    if (b > most) [best, most] = [h, b];
  }
  return best;
}

const edge = (w: World, s: State, h: number) => !w.sea[h] && around(w, h).some((o) => !w.sea[o] && s.owner[o] !== s.owner[h]);

/** Send troops to every stretch of the line that nobody is watching: reserves first, then whoever can be spared from close by. */
export function manTheLine(w: World, s: State, side: Side) {
  const mine = s.units.filter((u) => u.side === side && canFight(u)), watch = new Uint8Array(w.n), open = new Set<number>(), old = new Map(mine.map((u) => [u.i, u.post])), covers = (h: number) => [h, ...around(w, h)];
  for (const u of mine) (u.post = -1), covers(u.hex).forEach((h) => watch[h]++);
  for (let h = 0; h < w.n; h++) if (s.owner[h] === side && !watch[h] && edge(w, s, h)) open.add(h);
  // What a unit guards alone now counts against moving it.
  const alone = new Map(mine.map((u) => [u.i, covers(u.hex).filter((h) => watch[h] === 1 && s.owner[h] === side && edge(w, s, h)).length]));
  const spare = mine.filter((u) => u.status !== "attacking" && u.status !== "defending" && !u.order?.stand && !u.cut && u.supply > 0.05);
  mopUp(w, s, side, spare);
  while (open.size && spare.length) {
    let spot = -1, most = 0;
    for (const h of open) { const n = covers(h).filter((o) => open.has(o)).length; if (n > most) [spot, most] = [h, n]; }
    let who = -1, least = F.POST_REACH;
    spare.forEach((u, k) => {
      const task = taskOf(u), wants = task === "reserve" ? 0 : task === "attack" || task === "surround" ? (u.order!.effort === "main" ? F.POST_ATTACKER * 2 : F.POST_ATTACKER) : 1;
      const cost = apart(w, u.hex, spot) + wants + alone.get(u.i)! * 2 + (u.kind === "armor" ? 2 : 0) - (old.get(u.i)! >= 0 && apart(w, old.get(u.i)!, spot) <= 1 ? 4 : 0);
      if (cost < least) [who, least] = [k, cost];
    });
    covers(spot).forEach((h) => open.delete(h));
    if (who < 0) continue;
    spare[who].post = spot;
    spare.splice(who, 1);
  }
}

/** Enemy troops left behind the line are dealt with: the nearest units that can be spared turn on them. */
function mopUp(w: World, s: State, side: Side, spare: Unit[]) {
  for (const hex of new Set(s.units.filter((u) => u.side !== side && canFight(u) && u.cut && backing(w, s, side, u.hex) > F.LEFT_BEHIND).map((u) => u.hex))) {
    const sent = spare.filter((u) => u.order?.effort !== "main" && apart(w, u.hex, hex) <= F.MOP_UP_REACH).sort((a, b) => apart(w, a.hex, hex) - apart(w, b.hex, hex)).slice(0, F.MOP_UP);
    for (const u of sent) (u.post = hex), spare.splice(spare.indexOf(u), 1);
  }
}

/**
 * The front settles into one line. Every stretch of ground along it that nobody stands on is pulled two ways: by the troops of each
 * side near it, and by whose ground lies around it. Corners and dents nobody guards are filled in, and where one side has gone the
 * other's line moves up. Scraps of ground cut off from the rest are given up once nobody is left in them.
 */
export function tidy(w: World, s: State, p: Picture, take: (h: number, side: Side) => void) {
  const was = s.owner.slice(), pull = [new Float32Array(w.n), new Float32Array(w.n)];
  for (const u of s.units) if (canFight(u)) for (const o of w.disk[u.hex]) pull[u.side][o] = Math.max(pull[u.side][o], F.PULL[apart(w, o, u.hex)]);
  for (let h = 0; h < w.n; h++) {
    if (p.at.get(h)?.length || !edge(w, s, h)) continue;
    const own = was[h] as Side, foe = other(own);
    if (w.placeAt[h] >= 0 && !p.near[foe][h]) continue; // nobody takes a town by drawing a line on a map
    let mine = 0;
    for (const o of w.disk[h]) if (was[o] === own) mine++;
    if ((2 * mine) / w.disk[h].length - 1 + pull[own][h] - pull[foe][h] < -F.GIVES_WAY) take(h, foe);
  }
  for (const part of parts(w, s)) {
    const side = s.owner[part[0]] as Side;
    if (part.length < w.n / 4 && !part.some((o) => p.at.get(o)?.length || w.supply[side].some((v) => v.hex === o))) for (const o of part) take(o, other(side));
  }
}
/** The stretches of land that belong together: cells of one side that touch. */
function parts(w: World, s: State): number[][] {
  const seen = new Uint8Array(w.n), out: number[][] = [];
  for (let h = 0; h < w.n; h++) {
    if (seen[h]) continue;
    const part = [h];
    seen[h] = 1;
    for (let i = 0; i < part.length; i++) for (const o of around(w, part[i])) if (!seen[o] && s.owner[o] === s.owner[h]) (seen[o] = 1), part.push(o);
    out.push(part);
  }
  return out;
}
/** How many pieces the map is split into. Two is one solid front line. */
export const pieces = (w: World, s: State) => parts(w, s).filter((part) => part.some((h) => !w.sea[h])).length;

/** Surrounded: the nearest friendly ground that still joins up with a supply point, or -1 if this unit isn't in a pocket. */
export function wayHome(w: World, s: State, u: Unit): number {
  const home = new Uint8Array(w.n), queue = w.supply[u.side].map((v) => v.hex).filter((h) => s.owner[h] === u.side);
  queue.forEach((h) => (home[h] = 1));
  for (let i = 0; i < queue.length; i++) for (const o of around(w, queue[i])) if (!home[o] && !w.sea[o] && s.owner[o] === u.side) (home[o] = 1), queue.push(o);
  if (!queue.length || home[u.hex]) return -1;
  return queue.reduce((a, b) => (apart(w, b, u.hex) < apart(w, a, u.hex) ? b : a));
}
