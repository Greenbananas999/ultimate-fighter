/** Fight a squad duel many times over and add it all up for the final stats. */
import { simulateSquads } from "./fight";
import { teamOf, type SquadResult, type SquadSetup, type Team } from "./types";

/** How one man did on average, over all the fights. */
export interface ManStats { kills: number; damage: number; survived: number; ran: number }
export interface SquadSummary {
  runs: number;
  wins: [number, number];
  draws: number;
  avgDuration: number;
  /** Men still standing at the end, when that team wins. */
  leftStanding: [number, number];
  men: ManStats[];
  /** A fight that shows the typical outcome, with everything that happened in it. */
  representative: SquadResult;
  ms: number;
}

export function runSquadBatch(setup: SquadSetup, runs: number, baseSeed: number, onProgress?: (done: number) => void): SquadSummary {
  const start = performance.now(), wins: [number, number] = [0, 0], standing: [number, number] = [0, 0], n = setup.teams[0].length + setup.teams[1].length;
  const men: ManStats[] = Array.from({ length: n }, () => ({ kills: 0, damage: 0, survived: 0, ran: 0 })), seen: { seed: number; winner: Team | null; duration: number; left: number }[] = [];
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
      men[k].kills += t.kills / runs;
      men[k].damage += t.damage / runs;
      if (t.state === "fighting") men[k].survived += 1 / runs;
      if (t.state === "away") men[k].ran += 1 / runs;
    });
    if (onProgress && (i + 1) % 10 === 0) onProgress(i + 1);
  }
  const avgDuration = total / runs, leftStanding: [number, number] = [standing[0] / Math.max(1, wins[0]), standing[1] / Math.max(1, wins[1])];
  // The one to watch: won by the team that usually wins, of about the usual length and with about the usual number left.
  const usual: Team = wins[0] >= wins[1] ? 0 : 1, pool = seen.filter((r) => r.winner === usual), odd = (r: (typeof seen)[number]) => Math.abs(r.duration / avgDuration - 1) * 2 + Math.abs(r.left - leftStanding[usual]);
  const pick = (pool.length ? pool : seen).reduce((a, b) => (odd(b) < odd(a) ? b : a));
  return { runs, wins, draws, avgDuration, leftStanding, men, representative: simulateSquads(setup, pick.seed, true), ms: performance.now() - start };
}
