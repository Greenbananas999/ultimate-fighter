/** Where the cover stands, and how much of a man shows from where the other man is. */
import { DUEL_COVER as C } from "../balance";
import { between, type Rng } from "../rng";

export interface Spot { x: number; z: number }
/** One piece of cover. The sim only knows its size and stuff; each duel place decides what it looks like. */
export interface Piece extends Spot { r: number; tall: boolean; stuff: "wood" | "stone" }
export type Part = keyof typeof C.BODY;
export type Showing = Record<Part, number>;
/** up = looking and shooting over or round his cover, down = tucked in behind it. In the open: stand or crouch. */
export type Pose = "stand" | "crouch" | "up" | "down" | "run";
export interface Body extends Spot { pose: Pose; behind: Piece | null }

const ALL: Showing = { head: 1, torso: 1, arms: 1, legs: 1 };
const NONE: Showing = { head: 0, torso: 0, arms: 0, legs: 0 };
export const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Lay out cover for a fight along the x axis, centred on 0. Both men get the same kinds of piece at
 * about the same distances, so neither has the better end, plus one or two in the middle to fight over.
 */
export function layCover(distance: number, rng: Rng): Piece[] {
  if (distance < C.MIN_DISTANCE) return [];
  const half = distance / 2, pieces: Piece[] = [];
  const kind = () => {
    const tall = rng() < C.TALL_SHARE;
    return { tall, r: tall ? C.TALL_RADIUS : C.LOW_RADIUS, stuff: rng() < C.WOOD_SHARE ? "wood" as const : "stone" as const };
  };
  const add = (p: Piece) => { if (pieces.every((q) => gap(p, q) > p.r + q.r + 1.4)) pieces.push(p); };
  const rows = distance < 18 ? [0.7] : distance < 36 ? [0.8, 0.45] : [0.85, 0.6, 0.32];
  let hand = rng() < 0.5 ? 1 : -1;
  for (const row of rows) {
    const k = kind(), out = between(rng, 1.5, 4.5) * hand;
    for (const end of [-1, 1]) add({ ...k, x: end * half * row + between(rng, -0.8, 0.8), z: out * -end + between(rng, -0.8, 0.8) });
    hand = -hand;
  }
  add({ ...kind(), x: between(rng, -1.5, 1.5), z: between(rng, 3, 6.5) * hand });
  if (distance >= 24) add({ ...kind(), x: between(rng, -1.5, 1.5), z: between(rng, 3, 6.5) * -hand });
  return pieces;
}

/** How far a piece's middle is from the straight line between two spots, or Infinity if it isn't between them. */
function offLine(p: Spot, a: Spot, b: Spot): number {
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
    if (offLine(p, from, m) > p.r) continue;
    by = p;
    const his = m.behind === p;
    if (his && m.pose === "up") parts = p.tall ? C.SHOWS.roundTall : C.SHOWS.overLow;
    else if (p.tall || (m.pose !== "stand" && m.pose !== "run" && gap(p, m) < 3)) { parts = NONE; break; }
    else if (parts === ALL) parts = C.SHOWS.farLow;
  }
  let share = 0;
  for (const k in C.BODY) share += C.BODY[k as Part] * parts[k as Part];
  return { parts, share, by };
}

/** A spot this far from `target`, a quarter turn round from where `me` stands, on the side that is clearer. */
export function flank(me: Spot, target: Spot, far: number, pieces: Piece[]): Spot {
  const a = Math.atan2(me.z - target.z, me.x - target.x);
  const at = [1.25, -1.25].map((k) => ({ x: target.x + Math.cos(a + k) * far, z: target.z + Math.sin(a + k) * far }));
  const blocked = (s: Spot) => pieces.filter((p) => gap(p, target) > p.r + 1 && offLine(p, s, target) < p.r).length * 5 + Math.abs(s.z) * 0.1;
  return blocked(at[0]) <= blocked(at[1]) ? at[0] : at[1];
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
