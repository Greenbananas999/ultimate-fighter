/** Ranks the teams for the draw: everybody fights everybody a few times, and the share of fights won is the score. */
import type { Warrior } from "../../data/schemas";
import { BRACKET } from "../balance";
import type { DuelSliders } from "../sliders";
import type { TownId } from "../town/plan";
import { duelFight, isDuel, squadFight } from "./fights";

export interface SeedingRequest {
  teams: Warrior[][];
  sliders: DuelSliders;
  /** The town they fight in, if one was picked. */
  town?: TownId;
  seed: number;
  /** Only every `of`th pair, starting at `part`, so that several workers can share the job. */
  part: number;
  of: number;
}
/** How two teams did against each other. */
export interface PairScore { a: number; b: number; runs: number; wins: [number, number]; draws: number; seconds: number }
export const pairCount = (n: number) => (n * (n - 1)) / 2;

/** Points for each team from this part of the pairs. */
export function scoreTeams({ teams, sliders, town, seed, part, of }: SeedingRequest, onPair?: (score: PairScore) => void): number[] {
  const points = teams.map(() => 0);
  let k = 0;
  for (let a = 0; a < teams.length; a++)
    for (let b = a + 1; b < teams.length; b++) {
      if (k++ % of !== part) continue;
      const pair: [Warrior[], Warrior[]] = [teams[a], teams[b]], fight = isDuel(pair) ? duelFight(pair, sliders, town) : squadFight({ teams: pair, sliders });
      const score: PairScore = { a, b, runs: BRACKET.SEEDING_FIGHTS, wins: [0, 0], draws: 0, seconds: 0 };
      for (let i = 0; i < BRACKET.SEEDING_FIGHTS; i++) {
        const { winner, duration } = fight((seed + k * 104729 + i * 7919) >>> 0, false);
        winner === null ? score.draws++ : score.wins[winner]++;
        score.seconds += duration / score.runs;
        points[a] += winner === null ? 0.5 : winner === 0 ? 1 : 0;
        points[b] += winner === null ? 0.5 : winner;
      }
      onPair?.(score);
    }
  return points;
}
/** Team numbers, strongest first. */
export const ranked = (points: number[]): number[] => points.map((_, i) => i).sort((a, b) => points[b] - points[a] || a - b);
