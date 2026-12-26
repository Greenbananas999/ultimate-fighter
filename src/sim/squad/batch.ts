/** Fight a squad duel many times over and add it all up for the final stats. */
import { simulateSquads } from "./fight";
import { addArms, type Arms } from "../tally";
import { teamOf, type SquadResult, type SquadSetup, type Team } from "./types";

/** How one man did on average, over all the fights. */
export interface ManStats { kills: number; damage: number; survived: number }
export interface SquadSummary {
  runs: number;
  wins: [number, number];
  draws: number;
  avgDuration: number;
  /** Men still standing at the end, when that team wins. */
  leftStanding: [number, number];
  men: ManStats[];
  /** What each man's weapons did, added up over all the fights. */
  arms: Arms[];
  /** For each team, the seed of a typical fight that it won, or null if it never did. */
  typical: [number | null, number | null];
  /** A fight that shows the typical outcome, with everything that happened in it. */
  representative: SquadResult;
  ms: number;
}

export function runSquadBatch(setup: SquadSetup, runs: number, baseSeed: number, onProgress?: (done: number) => void): SquadSummary {
  const start = performance.now(), wins: [number, number] = [0, 0], standing: [number, number] = [0, 0], n = setup.teams[0].length + setup.teams[1].length;
  const men: ManStats[] = Array.from({ length: n }, () => ({ kills: 0, damage: 0, survived: 0 })), seen: { seed: number; winner: Team | null; duration: number; left: number }[] = [];
  const arms: Arms[] = men.map(() => ({}));
  let draws = 0, total = 0;
  for (let i = 0; i < runs; i++) {
    const seed = (baseSeed + i * 7919) >>> 0, r = simulateSquads(setup, seed, false), left = r.tally.filter((t, k) => t.state === "fighting" && teamOf(k, setup.teams) === r.winner).length;
    seen.push({ seed, winner: r.winner, duration: r.duration, left });
    total += r.duration;
    if (r.winner === null) draws++;
    else {
      wins[r.winner]++;
      standing[r.winner] += left;
    }
    r.tally.forEach((t, k) => {
      addArms(arms[k], r.arms[k]);
      men[k].kills += t.kills / runs;
      men[k].damage += t.damage / runs;
      if (t.state === "fighting") men[k].survived += 1 / runs;
    });
    if (onProgress && (i + 1) % 10 === 0) onProgress(i + 1);
  }
  const avgDuration = total / runs, leftStanding: [number, number] = [standing[0] / Math.max(1, wins[0]), standing[1] / Math.max(1, wins[1])];
  // The one to watch: of about the usual length for all fights, and with about the usual number left for that winner.
  const typical = (team: Team | null) => {
    const pool = seen.filter((r) => r.winner === team), odd = (r: (typeof seen)[number]) => Math.abs(r.duration / avgDuration - 1) * 2 + (team === null ? 0 : Math.abs(r.left - leftStanding[team]));
    return pool.length ? pool.reduce((a, b) => (odd(b) < odd(a) ? b : a)).seed : null;
  };
  const each: SquadSummary["typical"] = [typical(0), typical(1)], usual: Team = wins[0] >= wins[1] ? 0 : 1;
  return { runs, wins, draws, avgDuration, leftStanding, men, arms, typical: each, representative: simulateSquads(setup, each[usual] ?? typical(null)!, true), ms: performance.now() - start };
}
