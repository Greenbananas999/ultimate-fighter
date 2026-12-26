/** Works out the odds of a match in the background: the two teams fight it out on paper. Nobody sees the result until the match has been watched. */
import { chances } from "../../sim/bracket/dice";
import { runSquadsInWorker } from "../../sim/squad/runInWorker";
import { save, setupOf, type Tournament } from "./state";

/** What is being worked out now. Asking twice for the same match gives the same job. */
const jobs = new WeakMap<Tournament["played"][number], Promise<void>>();

/** Resolves when the odds of match `m` are known. `known` is the tournament as it stands once the matches before it are settled. */
export function workOut(t: Tournament, m: number, known = t): Promise<void> {
  const p = t.played[m], { runs } = t.conditions;
  if (p.chance !== null) return Promise.resolve();
  const busy = jobs.get(p);
  if (busy) return busy;
  const job = runSquadsInWorker({ setup: setupOf(known, m), runs, seed: (t.seed + m * 7907) >>> 0 }, () => undefined)
    .then((s) => {
      p.chance = chances(s);
      p.typical = s.typical;
      save(t);
    })
    .finally(() => jobs.delete(p));
  jobs.set(p, job);
  return job;
}
