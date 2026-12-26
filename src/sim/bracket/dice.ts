/**
 * How a bracket match is decided. The two squads fight on paper hundreds of times, which gives the odds. Then a hundred-sided
 * die is rolled once: with odds of 60 to 40, a roll of 1 to 60 is a win for the first team and 61 to 100 for the second.
 */
import { BRACKET } from "../balance";
import { makeRng } from "../rng";
import type { SquadSummary } from "../squad/batch";
import { simulateSquads } from "../squad/fight";
import type { SquadResult, SquadSetup, Team } from "../squad/types";

/** The first team's chances in a hundred. A draw counts half for each, and nobody is ever without a chance. */
export function chances(s: Pick<SquadSummary, "wins" | "draws" | "runs">): number {
  const share = Math.round(((s.wins[0] + s.draws / 2) / s.runs) * 100);
  return Math.max(BRACKET.LONGEST_SHOT, Math.min(100 - BRACKET.LONGEST_SHOT, share));
}
/** 1 to 100. */
export const rollDie = (seed: number): number => 1 + Math.floor(makeRng(seed)() * 100);
export const winnerOf = (chance: number, roll: number): Team => (roll <= chance ? 0 : 1);

/** A fight that ends the way the dice fell. `typical` is the seed of one, if the simulated fights had any. */
export function fightWonBy(setup: SquadSetup, team: Team, typical: number | null, seed: number): SquadResult {
  if (typical !== null) {
    const r = simulateSquads(setup, typical);
    if (r.winner === team) return r;
  }
  for (let by = 1; by < 1000; by *= BRACKET.LUCKIER)
    for (let i = 0; i < BRACKET.TRIES; i++) {
      const lucky: SquadSetup = by > 1 ? { ...setup, luck: { team, by } } : setup, s = (seed + i * 7919) >>> 0;
      if (simulateSquads(lucky, s, false).winner === team) return simulateSquads(lucky, s);
    }
  throw new Error("No fight was found that ends this way.");
}
