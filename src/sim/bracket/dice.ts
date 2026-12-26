/**
 * How a bracket match is decided. The two teams fight on paper hundreds of times, which gives the odds. Then a hundred-sided
 * die is rolled once: with odds of 60 to 40, a roll of 1 to 60 is a win for the first team and 61 to 100 for the second.
 */
import { BRACKET } from "../balance";
import { makeRng } from "../rng";
import type { SquadSummary } from "../squad/batch";
import type { SquadSetup, Team } from "../squad/types";

/** The first team's chances in a hundred. A draw counts half for each. The weaker team never has less than `least`: in a tournament nobody is without a chance, while a single fight goes by the plain odds. */
export function chances(s: Pick<SquadSummary, "wins" | "draws" | "runs">, least: number = BRACKET.LONGEST_SHOT): number {
  const share = Math.round(((s.wins[0] + s.draws / 2) / s.runs) * 100);
  return Math.max(least, Math.min(100 - least, share));
}
/** 1 to 100. */
export const rollDie = (seed: number): number => 1 + Math.floor(makeRng(seed)() * 100);
export const winnerOf = (chance: number, roll: number): Team => (roll <= chance ? 0 : 1);

/** One fight from its seed. `record` keeps everything that happens in it; `luck` makes one team's blows count for more, and the other's for less. */
export type Fight<R> = (seed: number, record: boolean, luck?: SquadSetup["luck"]) => R;

/** A fight that ends the way the dice fell. `typical` is the seed of one, if the simulated fights had any. */
export function fightWonBy<R extends { winner: Team | null }>(fight: Fight<R>, team: Team, typical: number | null, seed: number): R {
  if (typical !== null) {
    const r = fight(typical, true);
    if (r.winner === team) return r;
  }
  for (let by = 1; by < 1000; by *= BRACKET.LUCKIER)
    for (let i = 0; i < BRACKET.TRIES; i++) {
      const luck = by > 1 ? { team, by } : undefined, s = (seed + i * 7919) >>> 0;
      if (fight(s, false, luck).winner === team) return fight(s, true, luck);
    }
  throw new Error("No fight was found that ends this way.");
}
