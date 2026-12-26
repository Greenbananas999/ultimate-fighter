/**
 * The battlefield: hills, woods and rivers, and what they do to troops.
 * Built from a seed, so the same seed always gives the same ground, or loaded from data/maps (a real battlefield).
 * The numbers for "how much does it matter" live in balance.ts under BATTLEFIELD.
 */
import type { Regiment } from "../data/schemas";
import * as B from "./balance";
import { between, makeRng, type Rng } from "./rng";
import type { Sky } from "./weather";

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
export type Feature = Hill | Wood | River | Marsh | Village | Wall;
/** A stone wall, fence or trench: an open line of [x, z] corners. It shelters whoever is behind it, from either side. */
export interface Wall { kind: "wall"; name: string; style: "stone" | "fence" | "trench"; points: [number, number][] }
/** Measured heights on a square grid centred on the middle of the field, row by row from -z to +z, left to right from -x to +x. */
export interface Relief { step: number; cols: number; rows: number; heights: number[] }
/** Looks only. Points are [x, z]. */
export interface Road { name: string; points: [number, number][] }
export interface Field { name: string; features: Feature[]; relief?: Relief; roads?: Road[]; /** Weather and time of day. Left out = clear, and night never falls. */ sky?: Sky }

export type FieldChoice = "random" | "plain" | "hill" | "river" | "woods" | "walls" | "mixed";
export const FIELD_CHOICES: { id: FieldChoice; label: string }[] = [
  { id: "random", label: "RANDOM" },
  { id: "plain", label: "OPEN PLAIN" },
  { id: "hill", label: "HILLS" },
  { id: "river", label: "RIVER" },
  { id: "woods", label: "WOODS" },
  { id: "walls", label: "WALLS" },
  { id: "mixed", label: "HILL, RIVER, WOOD" },
];
export const PLAIN: Field = { name: "Open plain", features: [] };
/** What is on a field, in a few words, such as "hill+river". */
export const featuresOf = (f: Field = PLAIN): string => [...new Set(f.features.map((x) => x.kind))].sort().join("+") || "plain";

const HILLS = ["Crow Hill", "Long Hill", "Shepherd's Hill", "Windy Hill", "Barrow Hill"];
const WOODS = ["Elder Wood", "Wolf Wood", "Black Copse", "Hazel Wood", "Boar Wood"];
const RIVERS = ["Stony Water", "the Greywater", "Willow River", "the Sallow", "Heron Brook"];

export function makeField(choice: FieldChoice, seed: number): Field {
  const rng = makeRng(seed ^ 0x5f3759df);
  const names = { hill: shuffle(HILLS, rng), wood: shuffle(WOODS, rng), river: shuffle(RIVERS, rng) };
  const either = () => (rng() < 0.5 ? -1 : 1);
  const kind = choice === "random" ? (["plain", "hill", "river", "woods", "walls", "mixed", "mixed"] as const)[Math.floor(rng() * 7)] : choice;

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
    case "walls": {
      // A farm wall or fence in front of each army, and now and then a trench dug by whoever came first.
      const farms = shuffle(["Miller's Wall", "Orchard Wall", "Chapel Wall", "Low Wall", "Sheepfold Wall"], rng);
      const line = (z: number, style: Wall["style"], name: string): Wall => {
        const mid = between(rng, -130, 130), half = between(rng, 130, 220), slant = between(rng, -22, 22);
        return { kind: "wall", name, style, points: [-1, -0.35, 0.4, 1].map((k): [number, number] => [mid + k * half, z + k * slant + between(rng, -7, 7)]) };
      };
      const s = either(), dug = rng() < 0.35;
      const features: Feature[] = [line(s * between(rng, 80, 130), dug ? "trench" : "stone", dug ? "the Old Trench" : farms[0]), line(-s * between(rng, 80, 130), rng() < 0.5 ? "stone" : "fence", farms[1])];
      return { name: farms[1], features };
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
interface Standing { x: number; z: number; facing: number; data: Pick<Regiment, "type">; info?: { width: number; depth: number }; posted?: boolean }

/** Marching speed on this ground, as a share of normal. */
export function speedOn(f: Field, r: Standing): number {
  if (!f.features.length && !f.relief) return 1;
  const g = groundAt(f, r.x, r.z);
  const base = g === "wood" ? B.WOOD_SPEED[r.data.type] : g === "marsh" ? B.MARSH_SPEED[r.data.type] : g === "village" ? B.VILLAGE_SPEED[r.data.type] : g === "bridge" ? B.BRIDGE_SPEED : g === "water" ? B.WATER_SPEED : g === "ford" ? B.FORD_SPEED : 1;
  const wall = wallUnder(f, r);
  const over = wall ? (r.data.type === "cavalry" || r.data.type === "elephant" || r.data.type === "artillery" ? B.WALL_SPEED_HORSE : B.WALL_SPEED_FOOT)[wall.style] : 1;
  const climb = heightAt(f, r.x + Math.sin(r.facing) * 20, r.z + Math.cos(r.facing) * 20) - heightAt(f, r.x, r.z);
  return base * over * Math.max(B.CLIMB_SLOWEST, 1 - Math.max(0, climb) * B.CLIMB_SLOWS);
}
/** How much harder (or softer) a regiment hits in melee because of where it and its enemy stand. */
export function meleeGround(f: Field, r: Standing, foe: Standing): number {
  if (!f.features.length && !f.relief) return 1;
  const here = groundAt(f, r.x, r.z), there = groundAt(f, foe.x, foe.z);
  let power = 1 + highGround(f, r, foe) * B.HIGH_GROUND_MELEE;
  if (here === "water") power *= B.WATER_ATTACK;
  if (there === "water") power /= B.WATER_ATTACK;
  if (here === "wood") power *= B.WOOD_ATTACK[r.data.type];
  const wall = wallBefore(f, r, foe);
  if (wall) power *= B.WALL_ATTACK[wall.style];
  if (here === "marsh") power *= B.MARSH_ATTACK[r.data.type];
  if (there === "village" && here !== "village") power *= B.VILLAGE_DEFENCE;
  return power;
}
/** The same for arrows, stones and bullets. Trees are cover. */
export function missileGround(f: Field, r: Standing, foe: Standing): number {
  if (!f.features.length && !f.relief) return 1;
  const there = groundAt(f, foe.x, foe.z), wall = wallBefore(f, r, foe);
  return (1 + highGround(f, r, foe) * B.HIGH_GROUND_MISSILE) * (wall ? B.WALL_COVER[wall.style] : 1) * (there === "wood" ? B.WOOD_COVER : there === "village" ? B.VILLAGE_COVER : 1);
}
// ── Walls and trenches ──
const walls = (f: Field) => f.features.filter((k): k is Wall => k.kind === "wall");
/** The nearest point on a wall, and which way the wall runs there (as a unit vector). */
function onWall(w: Wall, x: number, z: number) {
  let best = { d: Infinity, x: 0, z: 0, ux: 1, uz: 0 };
  for (let i = 1; i < w.points.length; i++) {
    const [ax, az] = w.points[i - 1], [bx, bz] = w.points[i];
    const len = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / len, uz = (bz - az) / len;
    const along = Math.max(0, Math.min(len, (x - ax) * ux + (z - az) * uz)), px = ax + ux * along, pz = az + uz * along;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, x: px, z: pz, ux, uz };
  }
  return best;
}
/** The wall this regiment is climbing over at the moment, if any. */
export function wallUnder(f: Field, r: Standing): Wall | null {
  const c = Math.cos(r.facing), s = Math.sin(r.facing), w = (r.info?.width ?? 0) * 0.35;
  return walls(f).find((k) => [-w, 0, w].some((o) => onWall(k, r.x + c * o, r.z - s * o).d < 4)) ?? null;
}
/** The wall between an attacker and a defender who is standing close behind it, if any. */
export function wallBefore(f: Field, r: Standing, foe: Standing): Wall | null {
  if (foe.posted === false) return null;
  const front = (foe.info?.depth ?? 0) / 2 + B.WALL_CLOSE;
  return walls(f).find((k) => {
    const p = onWall(k, foe.x, foe.z);
    if (p.d > front) return false;
    const side = (o: Standing) => (o.x - p.x) * -p.uz + (o.z - p.z) * p.ux;
    return side(r) * side(foe) < 0;
  }) ?? null;
}
/** How far forward (z) a wall is at this distance along the front, or null where there is none or it slants too much to line up on. */
function wallAt(w: Wall, x: number): number | null {
  for (let i = 1; i < w.points.length; i++) {
    const [ax, az] = w.points[i - 1], [bx, bz] = w.points[i];
    if (x < Math.min(ax, bx) || x > Math.max(ax, bx) || Math.abs(bz - az) > Math.abs(bx - ax) * B.WALL_SLANT) continue;
    return az + ((bz - az) * (x - ax)) / (bx - ax || 1);
  }
  return null;
}
/** A better place to hold: right behind a wall that is close by and faces the enemy. `side` 0 looks towards +z. */
export function behindWall(f: Field, x: number, z: number, depth: number, side: 0 | 1): { x: number; z: number } | null {
  const near = walls(f).map((w) => wallAt(w, x)).filter((q): q is number => q !== null && Math.abs(q - z) <= B.WALL_SNAP).sort((a, b) => Math.abs(a - z) - Math.abs(b - z))[0];
  return near === undefined ? null : { x, z: near + (side === 0 ? -1 : 1) * (depth / 2 + 5) };
}
/** The best wall or trench in this army's half to form a whole line behind: its middle and its length along the front. Fences are too weak to plan around. */
export function wallToHold(f: Field, side: 0 | 1): { name: string; x: number; z: number; length: number } | null {
  const found = walls(f).filter((w) => w.style !== "fence").flatMap((w) => {
    const xs = w.points.map((p) => p[0]), from = Math.min(...xs), to = Math.max(...xs), x = (from + to) / 2, z = wallAt(w, x);
    return z === null || to - from < B.WALL_WORTH || (side === 0 ? z > -20 : z < 20) || Math.abs(z) > B.DEPLOY_BACK - 100 ? [] : [{ name: w.name, x, z, length: to - from }];
  });
  return found.sort((a, b) => b.length - a.length)[0] ?? null;
}

/** -1 (far below the enemy) to 1 (far above). */
const highGround = (f: Field, r: Standing, foe: Standing) => Math.max(-1, Math.min(1, (heightAt(f, r.x, r.z) - heightAt(f, foe.x, foe.z)) / B.HIGH_GROUND_FULL));
