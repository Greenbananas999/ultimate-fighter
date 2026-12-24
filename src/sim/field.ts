/**
 * The battlefield: hills, woods and rivers, and what they do to troops.
 * Built from a seed, so the same seed always gives the same ground.
 * The numbers for "how much does it matter" live in balance.ts under BATTLEFIELD.
 */
import type { Regiment } from "../data/schemas";
import * as B from "./balance";
import { between, makeRng, type Rng } from "./rng";
import type { Sky } from "./weather";

export interface Hill { kind: "hill"; name: string; x: number; z: number; r: number; h: number }
export interface Wood { kind: "wood"; name: string; x: number; z: number; r: number }
/** "across" flows between the armies (left to right); "along" flows past one flank. `at` is its middle line. */
export interface River { kind: "river"; name: string; run: "across" | "along"; at: number; bend: number; phase: number; width: number; fords: number[] }
/** A stone wall, fence or trench: an open line of [x, z] corners. It shelters whoever is behind it, from either side. */
export interface Wall { kind: "wall"; name: string; style: "stone" | "fence" | "trench"; points: [number, number][] }
export type Feature = Hill | Wood | River | Wall;
export interface Field { name: string; features: Feature[]; /** Weather and time of day. Left out = clear, and night never falls. */ sky?: Sky }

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
  let h = 0;
  for (const k of f.features) if (k.kind === "hill") h += k.h * Math.exp((-2 * ((x - k.x) ** 2 + (z - k.z) ** 2)) / (k.r * k.r));
  return h;
}
/** The river's middle line: its x (or z) at a given distance along its course. */
export const riverLine = (r: River, along: number) => r.at + r.bend * Math.sin((along + r.phase) / 110) + r.bend * 0.4 * Math.sin((along + r.phase) / 47);

/** How far from the middle of the river, and is this one of its shallow crossings? */
export function riverAt(r: River, x: number, z: number) {
  const along = r.run === "across" ? x : z, side = r.run === "across" ? z : x;
  return { off: Math.abs(side - riverLine(r, along)), ford: r.fords.some((f) => Math.abs(f - along) < B.FORD_HALF_WIDTH) };
}
export type Ground = "open" | "wood" | "water" | "ford";
export function groundAt(f: Field, x: number, z: number): Ground {
  for (const k of f.features) {
    if (k.kind === "river") {
      const w = riverAt(k, x, z);
      if (w.off < k.width / 2) return w.ford ? "ford" : "water";
    }
  }
  return f.features.some((k) => k.kind === "wood" && Math.hypot(x - k.x, z - k.z) < k.r) ? "wood" : "open";
}

// ── What the ground does to troops ──────────────────────────────────────
interface Standing { x: number; z: number; facing: number; data: Pick<Regiment, "type">; info?: { width: number; depth: number } }

/** Marching speed on this ground, as a share of normal. */
export function speedOn(f: Field, r: Standing): number {
  if (!f.features.length) return 1;
  const g = groundAt(f, r.x, r.z);
  const base = g === "wood" ? B.WOOD_SPEED[r.data.type] : g === "water" ? B.WATER_SPEED : g === "ford" ? B.FORD_SPEED : 1;
  const wall = wallUnder(f, r);
  const over = wall ? (r.data.type === "cavalry" || r.data.type === "elephant" || r.data.type === "artillery" ? B.WALL_SPEED_HORSE : B.WALL_SPEED_FOOT)[wall.style] : 1;
  const climb = heightAt(f, r.x + Math.sin(r.facing) * 20, r.z + Math.cos(r.facing) * 20) - heightAt(f, r.x, r.z);
  return base * over * Math.max(B.CLIMB_SLOWEST, 1 - Math.max(0, climb) * B.CLIMB_SLOWS);
}
/** How much harder (or softer) a regiment hits in melee because of where it and its enemy stand. */
export function meleeGround(f: Field, r: Standing, foe: Standing): number {
  if (!f.features.length) return 1;
  const here = groundAt(f, r.x, r.z), there = groundAt(f, foe.x, foe.z);
  let power = 1 + highGround(f, r, foe) * B.HIGH_GROUND_MELEE;
  if (here === "water") power *= B.WATER_ATTACK;
  if (there === "water") power /= B.WATER_ATTACK;
  if (here === "wood") power *= B.WOOD_ATTACK[r.data.type];
  const wall = wallBefore(f, r, foe);
  if (wall) power *= B.WALL_ATTACK[wall.style];
  return power;
}
/** The same for arrows, stones and bullets. Trees are cover. */
export function missileGround(f: Field, r: Standing, foe: Standing): number {
  if (!f.features.length) return 1;
  const wall = wallBefore(f, r, foe);
  return (1 + highGround(f, r, foe) * B.HIGH_GROUND_MISSILE) * (wall ? B.WALL_COVER[wall.style] : 1) * (groundAt(f, foe.x, foe.z) === "wood" ? B.WOOD_COVER : 1);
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
  const front = (foe.info?.depth ?? 0) / 2 + B.WALL_CLOSE;
  return walls(f).find((k) => {
    const p = onWall(k, foe.x, foe.z);
    if (p.d > front) return false;
    const side = (o: Standing) => (o.x - p.x) * -p.uz + (o.z - p.z) * p.ux;
    return side(r) * side(foe) < 0;
  }) ?? null;
}
/** A better place to hold: right behind a wall that is close by and faces the enemy. `side` 0 looks towards +z. */
export function behindWall(f: Field, x: number, z: number, depth: number, side: 0 | 1): { x: number; z: number } | null {
  let best: { x: number; z: number; d: number } | null = null;
  for (const w of walls(f)) {
    const p = onWall(w, x, z);
    if (p.d > B.WALL_SNAP || Math.abs(p.ux) < 0.8 || (best && best.d <= p.d)) continue;
    best = { x: p.x, z: p.z + (side === 0 ? -1 : 1) * (depth / 2 + 5), d: p.d };
  }
  return best && { x: best.x, z: best.z };
}

/** -1 (far below the enemy) to 1 (far above). */
const highGround = (f: Field, r: Standing, foe: Standing) => Math.max(-1, Math.min(1, (heightAt(f, r.x, r.z) - heightAt(f, foe.x, foe.z)) / B.HIGH_GROUND_FULL));
