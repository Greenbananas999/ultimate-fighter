/** Where the cover stands, and how much of a man shows from where the other man is. */
import { DUEL_COVER as C, spreadOut } from "../balance";
import { between, type Rng } from "../rng";
import type { Look } from "./things";

export interface Spot { x: number; z: number }
/** One piece of cover. The sim only knows its size and stuff; each duel place decides what it looks like. */
export interface Piece extends Spot {
  r: number;
  tall: boolean;
  stuff: "wood" | "stone";
  /** What it is, on the maps with cover of their own (see things.ts). */
  look?: Look;
  /** Nobody hides behind it. Barbed wire only stops men who walk; a house stops everything. */
  use?: "wire" | "house";
  /** Which way round it stands (radians). Only for things nobody hides behind, and for scenery. */
  turn?: number;
}
export type Part = keyof typeof C.BODY;
export type Showing = Record<Part, number>;
/** up = looking and shooting over or round his cover, down = tucked in behind it. In the open: stand or crouch. */
export type Pose = "stand" | "crouch" | "up" | "down" | "run";
export interface Body extends Spot { pose: Pose; behind: Piece | null }

/** What a fight needs to know about where it is fought. Open ground is just below, towns are in ../town/ground.ts. */
export interface Ground {
  pieces: Piece[];
  /** Among houses he can lose sight of the other man altogether, and has to go and look for him. */
  town: boolean;
  /** Where his head is: he may be leaning out from his hiding place. */
  at(m: Body): Spot;
  showing(from: Body, m: Body): { parts: Showing; share: number; by: Piece | null };
  /** Is there nothing between a man and a spot on the ground? And could he walk (or strike) straight across? */
  views(m: Body, spot: Spot): boolean;
  clear(a: Spot, b: Spot): boolean;
  /** Where he stands behind a piece so that it hides him from `threat`. */
  behind(p: Piece, threat: Spot): Spot;
  /** Would it hide him from there? And what else counts against it (in points, see DUEL_COVER.WORTH_MOVING; less than 0 = in its favour)? */
  hides(p: Piece, threat: Spot): boolean;
  against(p: Piece, me: Spot, threat: Spot, gun: boolean): number;
  /** The most that anything can earn by that. */
  best: number;
  /** How far he has to run to a piece, standing at `to`. */
  runs(me: Spot): (p: Piece, to: Spot) => number;
  /** The nearest spot from which the target's cover no longer hides him, if there is one within `most` metres. */
  flank(me: Spot, target: Spot, most: number): Spot | null;
  /** Walk one step towards a goal, going round whatever is in the way. Returns true on arrival. */
  walk(m: Spot, goal: Spot, step: number): boolean;
  /** A step back from an enemy at arm's length, if there is room. */
  giveGround(m: Spot, goal: Spot, step: number): void;
}

/** Open ground with a few logs, stones and trees. */
export const openGround = (pieces: Piece[]): Ground => ({
  pieces, town: false,
  at: (m) => m,
  showing: (from, m) => showing(from, m, pieces),
  views: () => true,
  clear: () => true,
  behind,
  hides: () => true,
  against: () => 0,
  best: 0,
  runs: (me) => (_, to) => gap(me, to),
  flank: (me, target, most) => openSide(me, target, most, pieces),
  walk: (m, goal, step) => walk(m, goal, step, pieces),
  giveGround: (m, goal, step) => void walk(m, goal, step, pieces),
});

export const ALL: Showing = { head: 1, torso: 1, arms: 1, legs: 1 };
export const NONE: Showing = { head: 0, torso: 0, arms: 0, legs: 0 };
export const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Lay out cover for a fight along the x axis, centred on 0. Both men get the same kinds of piece at
 * about the same distances, so neither has the better end, plus one or two in the middle to fight over.
 */
export function layCover(distance: number, rng: Rng): Piece[] {
  if (distance < C.MIN_DISTANCE) return [];
  const half = distance / 2, wide = spreadOut(distance), pieces: Piece[] = [];
  const kind = () => {
    const tall = rng() < C.TALL_SHARE;
    return { tall, r: tall ? C.TALL_RADIUS : C.LOW_RADIUS, stuff: rng() < C.WOOD_SHARE ? "wood" as const : "stone" as const };
  };
  const add = (p: Piece) => { if (pieces.every((q) => gap(p, q) > p.r + q.r + 1.4)) pieces.push(p); };
  const rows = distance < 18 ? [0.7] : distance < 36 ? [0.8, 0.45] : distance < 52 ? [0.85, 0.6, 0.32] : [0.88, 0.68, 0.46, 0.24];
  let hand = rng() < 0.5 ? 1 : -1;
  for (const row of rows) {
    const k = kind(), out = between(rng, 1.5, 4.5) * hand * wide;
    for (const end of [-1, 1]) add({ ...k, x: end * half * row + between(rng, -0.8, 0.8), z: out * -end + between(rng, -0.8, 0.8) });
    hand = -hand;
  }
  add({ ...kind(), x: between(rng, -1.5, 1.5), z: between(rng, 3, 6.5) * hand * wide });
  if (distance >= 24) add({ ...kind(), x: between(rng, -1.5, 1.5), z: between(rng, 3, 6.5) * -hand * wide });
  return pieces;
}

/** How far a piece's middle is from the straight line between two spots, or Infinity if it isn't between them. */
export function offLine(p: Spot, a: Spot, b: Spot): number {
  const dx = b.x - a.x, dz = b.z - a.z, len = dx * dx + dz * dz;
  if (len < 0.01) return Infinity;
  const u = ((p.x - a.x) * dx + (p.z - a.z) * dz) / len;
  return u <= 0 || u >= 1 ? Infinity : Math.hypot(a.x + dx * u - p.x, a.z + dz * u - p.z);
}

/** What `from` can see of `m`, and the piece that hides the rest. */
export function showing(from: Body, m: Body, pieces: Piece[]): { parts: Showing; share: number; by: Piece | null } {
  let parts: Showing = m.pose === "crouch" || m.pose === "down" ? C.SHOWS.crouched : ALL, by: Piece | null = null;
  for (const p of pieces) {
    if (from.behind === p && from.pose === "up") continue; // he looks over or round his own cover
    if (p.use === "wire" || offLine(p, from, m) > p.r) continue;
    by = p;
    const his = m.behind === p;
    if (his && m.pose === "up") parts = p.tall ? C.SHOWS.roundTall : C.SHOWS.overLow;
    else if (p.tall || (m.pose !== "stand" && m.pose !== "run" && gap(p, m) < 3)) { parts = NONE; break; }
    else if (parts === ALL) parts = C.SHOWS.farLow;
  }
  return { parts, share: shareOf(parts), by };
}

/** How much of his whole outline that is, from 0 to 1. */
export function shareOf(parts: Showing): number {
  let share = 0;
  for (const k in C.BODY) share += C.BODY[k as Part] * parts[k as Part];
  return share;
}


/** The nearest spot in open ground from which the target's cover no longer hides him, if there is one within `most` metres. */
function openSide(me: Spot, target: Spot, most: number, pieces: Piece[]): Spot | null {
  const a = Math.atan2(me.z - target.z, me.x - target.x);
  let best: Spot | null = null, least = most;
  for (const turn of [0.5, 0.75, 1, 1.25, 1.5]) for (const side of [1, -1]) for (const far of [C.SURE_SHOT, C.SURE_SHOT + 3]) {
    const to = { x: target.x + Math.cos(a + turn * side) * far, z: target.z + Math.sin(a + turn * side) * far }, run = gap(me, to);
    if (run >= least || pieces.some((p) => gap(p, to) < p.r + 0.5 || (p.use !== "wire" && offLine(p, to, target) < p.r))) continue;
    [best, least] = [to, run];
  }
  return best;
}

/** Is a man who is moving by (dx, dz) coming more or less straight at `me`? 1 = straight at him, 0 = across or away. */
export function headOn(m: Spot, dx: number, dz: number, me: Spot): number {
  const n = Math.hypot(dx, dz) * gap(m, me);
  return n < 1e-6 ? 0 : Math.max(0, (dx * (me.x - m.x) + dz * (me.z - m.z)) / n);
}

/** The spot behind a piece that hides him from `threat`. */
export function behind(p: Piece, threat: Spot): Spot {
  const d = Math.max(0.01, gap(p, threat));
  return { x: p.x + ((p.x - threat.x) / d) * (p.r + 0.4), z: p.z + ((p.z - threat.z) / d) * (p.r + 0.4) };
}

/** Would a man at `from` see round the piece that `hidden` is using to hide from `me`? 0 = no, 1 = right round the side. */
export function roundTheSide(from: Spot, me: Spot, hidden: Spot): number {
  const a = Math.atan2(from.z - hidden.z, from.x - hidden.x) - Math.atan2(me.z - hidden.z, me.x - hidden.x);
  return Math.min(1, Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / (Math.PI / 3));
}

/** Walk one step towards a goal, going round any cover in the way. Returns true on arrival. */
export function walk(m: Spot, goal: Spot, step: number, pieces: Piece[]): boolean {
  const d = gap(m, goal);
  if (d <= step) { m.x = goal.x; m.z = goal.z; return true; }
  let dx = (goal.x - m.x) / d, dz = (goal.z - m.z) / d;
  for (const p of pieces) {
    // Something in the way: head for the corner on the side he would pass anyway, then carry on.
    if (offLine(p, m, goal) >= p.r + 0.3) continue;
    const side = dx * (p.z - m.z) - dz * (p.x - m.x) > 0 ? 1 : -1, out = p.r + 0.45;
    const cx = p.x + dz * side * out - m.x, cz = p.z - dx * side * out - m.z, n = Math.hypot(cx, cz);
    if (n > 0.05) { dx = cx / n; dz = cz / n; }
    break;
  }
  m.x += dx * step; m.z += dz * step;
  for (const p of pieces) {
    const n = gap(m, p), room = p.r + 0.3;
    if (n < room && n > 0.001) { m.x = p.x + ((m.x - p.x) / n) * room; m.z = p.z + ((m.z - p.z) / n) * room; }
  }
  return false;
}
