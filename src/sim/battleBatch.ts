import type { Army } from "../data/schemas";
import { simulateBattle, type BattleSetup } from "./battle";
import { builtInPlan } from "./doctrine";
import { makeField, type FieldChoice } from "./field";

export interface BattleOdds {
  runs: number;
  wins: [number, number];
  draws: number;
  avgDuration: number;
  avgCasualties: [number, number];
  ms: number;
}

/** Run many battles without recording snapshots, for win odds. */
export function runBattles(a: Army, b: Army, runs: number, baseSeed: number, onProgress?: (done: number) => void, setup?: (run: number) => BattleSetup): BattleOdds {
  const start = performance.now();
  const wins: [number, number] = [0, 0];
  const cas: [number, number] = [0, 0];
  let draws = 0, dur = 0;
  for (let i = 0; i < runs; i++) {
    const r = simulateBattle(a, b, (baseSeed + i * 104729) >>> 0, false, setup?.(i));
    if (r.winner === null) draws++;
    else wins[r.winner]++;
    dur += r.duration;
    cas[0] += r.casualties[0];
    cas[1] += r.casualties[1];
    onProgress?.(i + 1);
  }
  return { runs, wins, draws, avgDuration: dur / runs, avgCasualties: [cas[0] / runs, cas[1] / runs], ms: performance.now() - start };
}

/** For the odds: both generals follow their built-in plans, on fresh ground of the chosen kind each time. */
export function planned(a: Army, b: Army, choice: FieldChoice, seed: number): (run: number) => BattleSetup {
  return (run) => {
    const field = makeField(choice, (seed + run * 7919) >>> 0);
    return { field, plans: [builtInPlan(a, 0, field), builtInPlan(b, 1, field)] };
  };
}
