/** Shares the firefights for the odds out over a few processor cores. */
import { addArms, addUnits, type Arms, type UnitSum } from "../../sim/tally";
import type { FireOdds } from "../../sim/modern/firefight";
import type { FireOddsMessage, FireOddsRequest } from "../../sim/modern/oddsWorker";

export async function fireOdds(req: FireOddsRequest, onProgress: (done: number) => void, signal: AbortSignal): Promise<FireOdds> {
  const crew = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 1)), done = new Array<number>(crew).fill(0);
  const share = (k: number) => Math.floor((req.runs * k) / crew);
  const parts = await Promise.all(done.map((_, k) => batch({ ...req, runs: share(k + 1) - share(k), seed: (req.seed + k * 1_000_003) >>> 0 }, (n) => {
    done[k] = n;
    onProgress(done.reduce((a, b) => a + b, 0));
  }, signal)));
  const sum = (get: (o: FireOdds) => number) => parts.reduce((n, o) => n + get(o), 0), mean = (get: (o: FireOdds) => number) => sum((o) => get(o) * o.runs) / req.runs;
  const both = (get: (o: FireOdds, s: 0 | 1) => number, how: typeof sum): [number, number] => [how((o) => get(o, 0)), how((o) => get(o, 1))];
  const units: UnitSum[] = [], arms: [Arms, Arms] = [{}, {}];
  for (const o of parts) {
    addUnits(units, o.units);
    addArms(arms[0], o.arms[0]);
    addArms(arms[1], o.arms[1]);
  }
  return { units, arms, each: parts.flatMap((o) => o.each), runs: req.runs, wins: both((o, s) => o.wins[s], sum), draws: sum((o) => o.draws), minutes: mean((o) => o.minutes), lost: both((o, s) => o.lost[s], mean), killed: both((o, s) => o.killed[s], mean) };
}

function batch(req: FireOddsRequest, onProgress: (n: number) => void, signal: AbortSignal): Promise<FireOdds> {
  const w = new Worker(new URL("../../sim/modern/oddsWorker.ts", import.meta.url), { type: "module" });
  return new Promise<FireOdds>((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new Error("stopped")));
    w.onmessage = (e: MessageEvent<FireOddsMessage>) => (e.data.type === "progress" ? onProgress(e.data.done) : resolve(e.data.odds));
    w.onerror = (e) => reject(new Error(e.message || "the simulation stopped"));
    w.postMessage(req);
  }).finally(() => w.terminate());
}
