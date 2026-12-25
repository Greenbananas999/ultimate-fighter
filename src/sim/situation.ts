/**
 * What a general notices before he plans: is he outnumbered, whose cavalry is stronger, is there a hill or a river?
 * Many great commanders had a usual plan and dropped it when these were wrong for it. Numbers in balance.ts under SIZING UP.
 */
import type { Army, SITUATIONS, Style } from "../data/schemas";
import * as B from "./balance";
import type { Field } from "./field";
import { toOwn } from "./plan";

export type Situation = (typeof SITUATIONS)[number];
const men = (a: Army) => a.regiments.reduce((n, r) => n + r.count, 0);
const horse = (a: Army) => a.regiments.reduce((n, r) => n + (r.type === "cavalry" ? r.count * (r.attack + r.defense) : 0), 0);

/** Without an enemy to look at, only the ground counts. */
export function sizeUp(army: Army, side: 0 | 1, field: Field, enemy?: Army): Set<Situation> {
  const seen = new Set<Situation>(), has = (s: Situation, yes: boolean) => yes && seen.add(s);
  if (enemy) {
    has("outnumbered", men(enemy) > men(army) * B.CLEARLY_MORE);
    has("outnumbering", men(army) > men(enemy) * B.CLEARLY_MORE);
    has("stronger-horse", horse(army) > horse(enemy) * B.CLEARLY_MORE);
    has("weaker-horse", horse(enemy) > horse(army) * B.CLEARLY_MORE);
  }
  has("river", field.features.some((f) => f.kind === "river" && f.run === "across" && !f.wet && Math.abs(f.at) < 150));
  has("high-ground", field.features.some((f) => f.kind === "hill" && toOwn(side, f.x, f.z).forward < 40 && Math.abs(toOwn(side, f.x, f.z).right) < 300));
  has("open-ground", !field.relief && !field.features.some((f) => f.kind !== "wall" && !(f.kind === "river" && f.run !== "across") && Math.abs(f.kind === "river" ? 0 : f.x) < 300));
  return seen;
}

/** The plan he would drop his usual one for, if any. */
export const adapted = (style: Style | undefined, seen: Set<Situation>) => style?.adapts?.find((a) => a.when.every((w) => seen.has(w)))?.plan;

export const SITUATION_WORDS: Record<Situation, string> = {
  outnumbered: "clearly outnumbered",
  outnumbering: "clearly stronger in numbers",
  "stronger-horse": "clearly stronger in cavalry",
  "weaker-horse": "clearly weaker in cavalry",
  "open-ground": "on open ground",
  "high-ground": "with high ground on his side",
  river: "with a river between the armies",
};
