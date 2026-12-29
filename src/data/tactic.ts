/**
 * Which way of fighting together a man fits into. It goes by what he carries, not by his army, so a new warrior needs nothing
 * in his file. What the groups do is in src/sim/squad/tactics.ts, and why in docs/team-tactics.md.
 */
import { TACTICS } from "../sim/balance";
import type { Tactic, Warrior } from "./schemas";
import { carriesShield } from "./shield";

const BOW = /bow|yumi/i;

/** Everything he could join in with. */
export function tacticsOf(w: Warrior): Tactic[] {
  if (w.tactic) return [w.tactic];
  const guns = w.weapons.flatMap((x) => (x.firearm ? [x.firearm] : [])), out: Tactic[] = [];
  if (guns.some((g) => g.lock === "cartridge" || (g.lock === "percussion" && g.shots > 1))) return ["coverfire"];
  if (guns.some((g) => !g.pistol)) return ["volley"];
  if (carriesShield(w)) out.push("shieldwall");
  if (w.weapons.some((x) => x.range === "long" && BOW.test(x.name))) out.push("arrows");
  // (Pirates with a brace of pistols do best on their own, from behind cover.)
  return out.length || guns.length ? out : ["charge"];
}

/** What a team does together, and which of its men: whatever the most of them fit into, if they are enough. */
export function teamTactic(men: Warrior[]): { tactic: Tactic; who: number[] } | null {
  let best: { tactic: Tactic; who: number[] } | null = null;
  for (const tactic of ["shieldwall", "arrows", "volley", "coverfire", "charge"] as const) {
    const who = men.flatMap((w, i) => (tacticsOf(w).includes(tactic) ? [i] : []));
    if (who.length >= TACTICS.ENOUGH && who.length > (best?.who.length ?? 0)) best = { tactic, who };
  }
  return best;
}
