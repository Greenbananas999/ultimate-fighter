/**
 * The battlefield: hills, woods and rivers, and what they do to troops.
 * Built from a seed, so the same seed always gives the same ground, or loaded from data/maps (a real battlefield).
 * The numbers for "how much does it matter" live in balance.ts under BATTLEFIELD.
 */
import type { Regiment } from "../data/schemas";
import * as B from "./balance";
import { between, makeRng, type Rng } from "./rng";

/** On a real battlefield (one with `relief`) a hill only names a high point: the relief already holds its shape. */
export interface Hill { kind: "hill"; name: string; x: number; z: number; r: number; h: number }
export interface Wood { kind: "wood"; name: string; x: number; z: number; r: number }
/** "across" flows between the armies (left to right); "along" flows past one flank. `at` is its middle line. */
export interface River { kind: "river"; name: string; run: "across" | "along"; at: number; bend: number; phase: number; width: number; fords: number[];
  /** Places along the river with a bridge. */
  bridges?: number[];
  /** A real course as [x, z] points, bends and all. Replaces at, bend and phase; distances along it are measured from its first point. */
  course?: [number, number][];
  /** A lake or the sea. The course is then the shoreline and this says which side is wet: 1 = right hand, -1 = left hand, walking along it. */
  wet?: 1 | -1 }
export interface Marsh { kind: "marsh"; name: string; x: number; z: number; r: number }
export interface Village { kind: "village"; name: string; x: number; z: number; r: number }
export type Feature = Hill | Wood | River | Marsh | Village;
/** Measured heights on a square grid centred on the middle of the field, row by row from -z to +z, left to right from -x to +x. */
export interface Relief { step: number; cols: number; rows: number; heights: number[] }
/** Looks only. Points are [x, z]. */
export interface Road { name: string; points: [number, number][] }
export interface Field { name: string; features: Feature[]; relief?: Relief; roads?: Road[] }

export type FieldChoice = "random" | "plain" | "hill" | "river" | "woods" | "mixed";
export const FIELD_CHOICES: { id: FieldChoice; label: string }[] = [
  { id: "random", label: "RANDOM" },
  { id: "plain", label: "OPEN PLAIN" },
  { id: "hill", label: "HILLS" },
  { id: "river", label: "RIVER" },
  { id: "woods", label: "WOODS" },
  { id: "mixed", label: "ALL THREE" },
];
export const PLAIN: Field = { name: "Open plain", features: [] };

const HILLS = ["Crow Hill", "Long Hill", "Shepherd's Hill", "Windy Hill", "Barrow Hill"];
const WOODS = ["Elder Wood", "Wolf Wood", "Black Copse", "Hazel Wood", "Boar Wood"];
const RIVERS = ["Stony Water", "the Greywater", "Willow River", "the Sallow", "Heron Brook"];

export function makeField(choice: FieldChoice, seed: number): Field {
  const rng = makeRng(seed ^ 0x5f3759df);
  const names = { hill: shuffle(HILLS, rng), wood: shuffle(WOODS, rng), river: shuffle(RIVERS, rng) };
  const either = () => (rng() < 0.5 ? -1 : 1);
  const kind = choice === "random" ? (["plain", "hill", "river", "woods", "mixed", "mixed"] as const)[Math.floor(rng() * 6)] : choice;

  const hill = (): Hill => ({ kind: "hill", name: names.hill.pop()!, x: between(rng, -220, 220), z: between(rng, -110, 110), r: between(rng, 120, 175), h: between(rng, 15, 24) });
  const wood = (side: number): Wood => ({ kind: "wood", name: names.wood.pop()!, x: side * between(rng, 190, 400), z: between(rng, -120, 120), r: between(rng, 55, 95) });
  const river = (across: boolean): River => {
    const reach = across ? 340 : 260;
    const fords = [between(rng, -reach, -reach / 3), between(rng, reach / 3, reach)];
    if (across && rng() < 0.6) fords.push(between(rng, -60, 60));
    return { kind: "river", name: names.river.pop()!, run: across ? "across" : "along", at: across ? between(rng, -45, 45) : either() * between(rng, 330, 420), bend: between(rng, 12, 26), phase: between(rng, 0, 1000), width: between(rng, 26, 38), fords };
  };

  switch (kind) {
    case "plain": return PLAIN;
    case "hill": {
      const main = hill();
      const features: Feature[] = [main];
      // Often a second, lower hill towards the other army's side.
      if (rng() < 0.6) features.push({ ...hill(), x: -Math.sign(main.x || 1) * between(rng, 200, 380), z: -main.z, h: between(rng, 9, 14) });
      return { name: main.name, features };
    }
    case "river": {
      const r = river(rng() < 0.7);
      return { name: `Banks of ${r.name}`, features: [r] };
    }
    case "woods": {
      const s = either(), features = [wood(s), wood(-s)];
      if (rng() < 0.5) features.push({ ...wood(s), x: between(rng, -90, 90), r: between(rng, 40, 60) });
      return { name: features[0].name, features };
    }
    case "mixed": {
      const r = river(rng() < 0.5), h = hill(), w = wood(-Math.sign(h.x || 1));
      return { name: `${h.name} and ${r.name}`, features: [r, h, w] };
    }
  }
}
function shuffle(list: string[], rng: Rng) {
  return list.map((v) => ({ v, k: rng() })).sort((a, b) => a.k - b.k).map((o) => o.v);
}

// ── Reading the ground ──────────────────────────────────────────────────

/** Height of the land, before the river bed is cut into it. */
export function heightAt(f: Field, x: number, z: number): number {
  if (f.relief) return reliefAt(f.relief, x, z);
  let h = 0;
  for (const k of f.features) if (k.kind === "hill") h += k.h * Math.exp((-2 * ((x - k.x) ** 2 + (z - k.z) ** 2)) / (k.r * k.r));
  return h;
}
/** Smooth height between the grid points: a weighted average of the nine nearest, so slopes have no creases. */
function reliefAt(g: Relief, x: number, z: number): number {
  const u = clamp(x / g.step + (g.cols - 1) / 2, 0, g.cols - 1), v = clamp(z / g.step + (g.rows - 1) / 2, 0, g.rows - 1);
  const i = Math.round(u), j = Math.round(v), a = u - i, b = v - j;
  const wu = [0.5 * (0.5 - a) ** 2, 0.75 - a * a, 0.5 * (0.5 + a) ** 2], wv = [0.5 * (0.5 - b) ** 2, 0.75 - b * b, 0.5 * (0.5 + b) ** 2];
  let h = 0;
  for (let q = 0; q < 3; q++) {
    const row = clamp(j + q - 1, 0, g.rows - 1) * g.cols;
    for (let p = 0; p < 3; p++) h += wu[p] * wv[q] * g.heights[row + clamp(i + p - 1, 0, g.cols - 1)];
  }
  return h;
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The river's middle line, for rivers made from a seed: its x (or z) at a given distance along its course. */
const winding = (r: River, along: number) => r.at + r.bend * Math.sin((along + r.phase) / 110) + r.bend * 0.4 * Math.sin((along + r.phase) / 47);

/** The spot on the river's middle line this far along, and the direction it flows there. */
export function riverPoint(r: River, along: number): { x: number; z: number; dx: number; dz: number } {
  if (!r.course) {
    const lean = (winding(r, along + 3) - winding(r, along - 3)) / 6, k = Math.hypot(1, lean);
    return r.run === "across" ? { x: along, z: winding(r, along), dx: 1 / k, dz: lean / k } : { x: winding(r, along), z: along, dx: lean / k, dz: 1 / k };
  }
  const at = measure(r).at;
  let i = 0;
  while (i < r.course.length - 2 && at[i + 1] < along) i++;
  const [ax, az] = r.course[i], [bx, bz] = r.course[i + 1], len = at[i + 1] - at[i] || 1, t = (along - at[i]) / len;
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / len, dz: (bz - az) / len };
}
/** Distances along the river between which it can be on or near the field. */
export const riverSpan = (r: River, reach: number): [number, number] => (r.course ? [0, measure(r).at.at(-1)!] : [-reach, reach]);

/** Lengths along a real course, and which pieces of it pass near each square of the field, worked out once per river. */
interface Measured { at: number[]; near: Map<number, number[]> }
const measured = new WeakMap<River, Measured>();
const SQUARE = 50, NEAR = 45;
const square = (x: number, z: number) => Math.floor(x / SQUARE) * 1000 + Math.floor(z / SQUARE);
function measure(r: River): Measured {
  let m = measured.get(r);
  if (m) return m;
  m = { at: [0], near: new Map() };
  const c = r.course!, reach = r.width / 2 + NEAR;
  for (let i = 1; i < c.length; i++) {
    m.at.push(m.at[i - 1] + Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]));
    const lo = (k: 0 | 1) => Math.floor((Math.min(c[i][k], c[i - 1][k]) - reach) / SQUARE), hi = (k: 0 | 1) => Math.floor((Math.max(c[i][k], c[i - 1][k]) + reach) / SQUARE);
    for (let p = lo(0); p <= hi(0); p++) for (let q = lo(1); q <= hi(1); q++) m.near.set(p * 1000 + q, [...(m.near.get(p * 1000 + q) ?? []), i]);
  }
  measured.set(r, m);
  return m;
}
/** The closest spot on a path of straight pieces: how far away, which piece, how far through it, and on which hand (1 right, -1 left). */
export function closest(points: [number, number][], x: number, z: number, pieces?: number[]) {
  let off = Infinity, piece = 1, t = 0, hand: 1 | -1 = 1;
  const look = (i: number) => {
    const [ax, az] = points[i - 1], dx = points[i][0] - ax, dz = points[i][1] - az;
    const s = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - ax - s * dx, z - az - s * dz);
    if (d < off) [off, piece, t, hand] = [d, i, s, dx * (z - az) - dz * (x - ax) > 0 ? 1 : -1];
  };
  if (pieces) pieces.forEach(look);
  else for (let i = 1; i < points.length; i++) look(i);
  return { off, piece, t, hand };
}

/** How far from the middle of the river, and is this one of its crossings? Water reaches out to half its width. */
export function riverAt(r: River, x: number, z: number) {
  let along: number, off: number;
  if (r.course) {
    const m = measure(r), pieces = r.wet ? undefined : m.near.get(square(x, z));
    if (!r.wet && !pieces) return { off: Infinity, along: 0, ford: false, bridge: false };
    const c = closest(r.course, x, z, pieces);
    along = m.at[c.piece - 1] + (m.at[c.piece] - m.at[c.piece - 1]) * c.t;
    off = r.wet ? r.width / 2 - c.off * c.hand * r.wet : c.off;
  } else {
    along = r.run === "across" ? x : z;
    off = Math.abs((r.run === "across" ? z : x) - winding(r, along));
  }
  return { off, along, ford: r.fords.some((f) => Math.abs(f - along) < B.FORD_HALF_WIDTH), bridge: !!r.bridges?.some((b) => Math.abs(b - along) < B.BRIDGE_HALF_WIDTH) };
}
export type Ground = "open" | "wood" | "water" | "ford" | "bridge" | "marsh" | "village";
export function groundAt(f: Field, x: number, z: number): Ground {
  for (const k of f.features) {
    if (k.kind === "river") {
      const w = riverAt(k, x, z);
      if (w.off < k.width / 2) return w.bridge ? "bridge" : w.ford ? "ford" : "water";
    }
  }
  const inside = (kind: "wood" | "marsh" | "village") => f.features.some((k) => k.kind === kind && Math.hypot(x - k.x, z - k.z) < k.r);
  return inside("village") ? "village" : inside("marsh") ? "marsh" : inside("wood") ? "wood" : "open";
}

// ── What the ground does to troops ──────────────────────────────────────
interface Standing { x: number; z: number; facing: number; data: Pick<Regiment, "type"> }

/** Marching speed on this ground, as a share of normal. */
export function speedOn(f: Field, r: Standing): number {
  if (!f.features.length && !f.relief) return 1;
  const g = groundAt(f, r.x, r.z);
  const base = g === "wood" ? B.WOOD_SPEED[r.data.type] : g === "marsh" ? B.MARSH_SPEED[r.data.type] : g === "village" ? B.VILLAGE_SPEED[r.data.type] : g === "bridge" ? B.BRIDGE_SPEED : g === "water" ? B.WATER_SPEED : g === "ford" ? B.FORD_SPEED : 1;
  const climb = heightAt(f, r.x + Math.sin(r.facing) * 20, r.z + Math.cos(r.facing) * 20) - heightAt(f, r.x, r.z);
  return base * Math.max(B.CLIMB_SLOWEST, 1 - Math.max(0, climb) * B.CLIMB_SLOWS);
}
/** How much harder (or softer) a regiment hits in melee because of where it and its enemy stand. */
export function meleeGround(f: Field, r: Standing, foe: Standing): number {
  if (!f.features.length && !f.relief) return 1;
  const here = groundAt(f, r.x, r.z), there = groundAt(f, foe.x, foe.z);
  let power = 1 + highGround(f, r, foe) * B.HIGH_GROUND_MELEE;
  if (here === "water") power *= B.WATER_ATTACK;
  if (there === "water") power /= B.WATER_ATTACK;
  if (here === "wood") power *= B.WOOD_ATTACK[r.data.type];
  if (here === "marsh") power *= B.MARSH_ATTACK[r.data.type];
  if (there === "village" && here !== "village") power *= B.VILLAGE_DEFENCE;
  return power;
}
/** The same for arrows, stones and bullets. Trees are cover. */
export function missileGround(f: Field, r: Standing, foe: Standing): number {
  if (!f.features.length && !f.relief) return 1;
  const there = groundAt(f, foe.x, foe.z);
  return (1 + highGround(f, r, foe) * B.HIGH_GROUND_MISSILE) * (there === "wood" ? B.WOOD_COVER : there === "village" ? B.VILLAGE_COVER : 1);
}
/** -1 (far below the enemy) to 1 (far above). */
const highGround = (f: Field, r: Standing, foe: Standing) => Math.max(-1, Math.min(1, (heightAt(f, r.x, r.z) - heightAt(f, foe.x, foe.z)) / B.HIGH_GROUND_FULL));
