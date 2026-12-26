import type { Army } from "../data/schemas";
import { simulateBattle, type BattleResult, type BattleSetup } from "./battle";
import { builtInPlan } from "./doctrine";
import { featuresOf, makeField, type Field, type FieldChoice } from "./field";
import { addUnits, type OneFight, type UnitSum } from "./tally";
import { makeSky, type SkyChoice } from "./weather";

export interface BattleOdds {
  runs: number;
  wins: [number, number];
  draws: number;
  avgDuration: number;
  avgCasualties: [number, number];
  /** What became of each regiment (blue's first, then red's), added up over all the battles. */
  units: UnitSum[];
  /** Every battle in a line. */
  each: OneFight[];
  ms: number;
}

/** One battle in a line, for the battle log. */
export const inALine = (r: BattleResult, field: Field | undefined): OneFight => ({ seed: r.seed, winner: r.winner, seconds: r.duration, ending: r.ending, ground: featuresOf(field), weather: field?.sky?.weather, hour: field?.sky?.start, lost: r.casualties, dead: r.dead });

/** Run many battles without recording snapshots, for win odds. */
export function runBattles(a: Army, b: Army, runs: number, baseSeed: number, onProgress?: (done: number) => void, setup?: (run: number) => BattleSetup, first = 0): BattleOdds {
  const start = performance.now();
  const wins: [number, number] = [0, 0];
  const cas: [number, number] = [0, 0];
  const units: UnitSum[] = [], each: OneFight[] = [];
  let draws = 0, dur = 0;
  for (let i = first; i < first + runs; i++) {
    const at = setup?.(i), r = simulateBattle(a, b, (baseSeed + i * 104729) >>> 0, false, at);
    addUnits(units, r.units);
    each.push(inALine(r, at?.field));
    if (r.winner === null) draws++;
    else wins[r.winner]++;
    dur += r.duration;
    cas[0] += r.casualties[0];
    cas[1] += r.casualties[1];
    onProgress?.(i + 1 - first);
  }
  return { runs, wins, draws, avgDuration: dur / runs, avgCasualties: [cas[0] / runs, cas[1] / runs], units, each, ms: performance.now() - start };
}

/** Put the results of several batches together. */
export function mergeOdds(parts: BattleOdds[]): BattleOdds {
  const runs = parts.reduce((n, p) => n + p.runs, 0);
  const sum = (f: (p: BattleOdds) => number) => parts.reduce((n, p) => n + f(p), 0);
  const avg = (f: (p: BattleOdds) => number) => sum((p) => f(p) * p.runs) / runs;
  const units: UnitSum[] = [];
  for (const p of parts) addUnits(units, p.units);
  return { runs, units, each: parts.flatMap((p) => p.each), wins: [sum((p) => p.wins[0]), sum((p) => p.wins[1])], draws: sum((p) => p.draws), avgDuration: avg((p) => p.avgDuration), avgCasualties: [avg((p) => p.avgCasualties[0]), avg((p) => p.avgCasualties[1])], ms: Math.max(...parts.map((p) => p.ms)) };
}

/** For the odds: both generals follow their built-in plans, on fresh ground of the chosen kind each time, or always on one given field. Without `sky`, the field keeps its own weather, if any. */
export function planned(a: Army, b: Army, choice: FieldChoice | Field, seed: number, sky?: SkyChoice): (run: number) => BattleSetup {
  return (run) => {
    const at = (seed + run * 7919) >>> 0, ground = typeof choice === "string" ? makeField(choice, at) : choice;
    const field = sky ? { ...ground, sky: makeSky(sky, at, ground.sky) } : ground;
    return { field, plans: [builtInPlan(a, 0, field, b), builtInPlan(b, 1, field, a)] };
  };
}
