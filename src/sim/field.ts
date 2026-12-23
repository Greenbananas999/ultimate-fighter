/**
 * The battlefield: hills, woods and rivers, and what they do to troops.
 * Built from a seed, so the same seed always gives the same ground.
 * The numbers for "how much does it matter" live in balance.ts under BATTLEFIELD.
 */
import type { Regiment } from "../data/schemas";
import * as B from "./balance";
import { between, makeRng, type Rng } from "./rng";

export interface Hill { kind: "hill"; name: string; x: number; z: number; r: number; h: number }
export interface Wood { kind: "wood"; name: string; x: number; z: number; r: number }
/** "across" flows between the armies (left to right); "along" flows past one flank. `at` is its middle line. */
export interface River { kind: "river"; name: string; run: "across" | "along"; at: number; bend: number; phase: number; width: number; fords: number[] }
export type Feature = Hill | Wood | River;
export interface Field { name: string; features: Feature[] }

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
interface Standing { x: number; z: number; facing: number; data: Pick<Regiment, "type"> }

/** Marching speed on this ground, as a share of normal. */
export function speedOn(f: Field, r: Standing): number {
  if (!f.features.length) return 1;
  const g = groundAt(f, r.x, r.z);
  const base = g === "wood" ? B.WOOD_SPEED[r.data.type] : g === "water" ? B.WATER_SPEED : g === "ford" ? B.FORD_SPEED : 1;
  const climb = heightAt(f, r.x + Math.sin(r.facing) * 20, r.z + Math.cos(r.facing) * 20) - heightAt(f, r.x, r.z);
  return base * Math.max(B.CLIMB_SLOWEST, 1 - Math.max(0, climb) * B.CLIMB_SLOWS);
}
/** How much harder (or softer) a regiment hits in melee because of where it and its enemy stand. */
export function meleeGround(f: Field, r: Standing, foe: Standing): number {
  if (!f.features.length) return 1;
  const here = groundAt(f, r.x, r.z), there = groundAt(f, foe.x, foe.z);
  let power = 1 + highGround(f, r, foe) * B.HIGH_GROUND_MELEE;
  if (here === "water") power *= B.WATER_ATTACK;
  if (there === "water") power /= B.WATER_ATTACK;
  if (here === "wood") power *= B.WOOD_ATTACK[r.data.type];
  return power;
}
/** The same for arrows, stones and bullets. Trees are cover. */
export function missileGround(f: Field, r: Standing, foe: Standing): number {
  if (!f.features.length) return 1;
  return (1 + highGround(f, r, foe) * B.HIGH_GROUND_MISSILE) * (groundAt(f, foe.x, foe.z) === "wood" ? B.WOOD_COVER : 1);
}
/** -1 (far below the enemy) to 1 (far above). */
const highGround = (f: Field, r: Standing, foe: Standing) => Math.max(-1, Math.min(1, (heightAt(f, r.x, r.z) - heightAt(f, foe.x, foe.z)) / B.HIGH_GROUND_FULL));
