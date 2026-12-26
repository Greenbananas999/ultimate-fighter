/** Run many duels and boil them down to the numbers the results screen needs. */
import type { Warrior } from "../data/schemas";
import { simulateDuel, type DuelResult } from "./duel";
import type { DuelSliders } from "./sliders";
import { addArms, type Arms } from "./tally";
import type { TownId } from "./town/plan";

/** One finished run, sent with progress updates so the running screen can show real results. */
export interface RunSample {
  run: number;
  winner: 0 | 1 | null;
  killWeapon: string | null;
  duration: number;
}

export interface BatchSummary {
  runs: number;
  wins: [number, number];
  draws: number;
  /** Kills by weapon name, per side. */
  killsByWeapon: [Record<string, number>, Record<string, number>];
  /** What each man's weapons did, added up over all the fights. */
  arms: [Arms, Arms];
  /** Health each man had left, added up over the fights he won. */
  hpLeft: [number, number];
  avgDuration: number;
  /** How many fights ended in each 10-second bucket (0–10 s, 10–20 s, …). */
  durationBuckets: number[];
  baseSeed: number;
  /** A fight that shows the typical outcome, with its full event log. */
  representative: DuelResult;
  ms: number;
}

export function runBatch(
  a: Warrior,
  b: Warrior,
  sliders: DuelSliders,
  runs: number,
  baseSeed: number,
  onProgress?: (done: number, sample: RunSample) => void,
  /** The town they fight in, if any. */
  where?: TownId,
): BatchSummary {
  const start = performance.now();
  const wins: [number, number] = [0, 0];
  const kills: [Record<string, number>, Record<string, number>] = [{}, {}];
  const arms: [Arms, Arms] = [{}, {}], hpLeft: [number, number] = [0, 0];
  let draws = 0;
  let totalDuration = 0;
  const results: Pick<DuelResult, "seed" | "winner" | "duration" | "killWeapon">[] = [];

  for (let i = 0; i < runs; i++) {
    const seed = (baseSeed + i * 7919) >>> 0;
    const r = simulateDuel(a, b, sliders, seed, false, where);
    results.push({ seed, winner: r.winner, duration: r.duration, killWeapon: r.killWeapon });
    totalDuration += r.duration;
    addArms(arms[0], r.arms[0]);
    addArms(arms[1], r.arms[1]);
    if (r.winner === null) draws++;
    else {
      wins[r.winner]++;
      hpLeft[r.winner] += r.hpLeft[r.winner];
      const k = kills[r.winner];
      k[r.killWeapon!] = (k[r.killWeapon!] ?? 0) + 1;
    }
    if (onProgress && (i + 1) % 25 === 0) onProgress(i + 1, { run: i + 1, winner: r.winner, killWeapon: r.killWeapon, duration: r.duration });
  }
  const avgDuration = totalDuration / runs;
  const durationBuckets = new Array(12).fill(0);
  for (const r of results) durationBuckets[Math.min(11, Math.floor(r.duration / 10))]++;

  // Representative fight: won by the overall winner, with their most common killing weapon,
  // and a length close to the average. Re-run it with the event log switched on.
  const overall: 0 | 1 = wins[0] >= wins[1] ? 0 : 1;
  const topWeapon = Object.entries(kills[overall]).sort((x, y) => y[1] - x[1])[0]?.[0];
  const candidates = results.filter((r) => r.winner === overall && r.killWeapon === topWeapon);
  const pool = candidates.length ? candidates : results;
  const pick = pool.reduce((best, r) => (Math.abs(r.duration - avgDuration) < Math.abs(best.duration - avgDuration) ? r : best));
  const representative = simulateDuel(a, b, sliders, pick.seed, true, where);

  return { runs, wins, draws, killsByWeapon: kills, arms, hpLeft, avgDuration, durationBuckets, baseSeed, representative, ms: performance.now() - start };
}
