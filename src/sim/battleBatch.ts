import type { Army } from "../data/schemas";
import { simulateBattle } from "./battle";

export interface BattleOdds {
  runs: number;
  wins: [number, number];
  draws: number;
  avgDuration: number;
  avgCasualties: [number, number];
  ms: number;
}

/** Run many battles without recording snapshots, for win odds. */
export function runBattles(a: Army, b: Army, runs: number, baseSeed: number, onProgress?: (done: number) => void): BattleOdds {
  const start = performance.now();
  const wins: [number, number] = [0, 0];
  const cas: [number, number] = [0, 0];
  let draws = 0, dur = 0;
  for (let i = 0; i < runs; i++) {
    const r = simulateBattle(a, b, (baseSeed + i * 104729) >>> 0, false);
    if (r.winner === null) draws++;
    else wins[r.winner]++;
    dur += r.duration;
    cas[0] += r.casualties[0];
    cas[1] += r.casualties[1];
    onProgress?.(i + 1);
  }
  return { runs, wins, draws, avgDuration: dur / runs, avgCasualties: [cas[0] / runs, cas[1] / runs], ms: performance.now() - start };
}
