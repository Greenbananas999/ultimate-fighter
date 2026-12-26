/** Works out the odds of a match in the background: the two teams fight it out on paper. Nobody sees the result until the match has been watched. */
import { chances } from "../../sim/bracket/dice";
import { runSquadsInWorker } from "../../sim/squad/runInWorker";
import { save, setupOf, type Tournament } from "./state";

interface Job { done: Promise<void>; fights: number; onCount: (fights: number) => void }
/** What is being worked out now. Asking twice for the same match gives the same job. */
const jobs = new WeakMap<Tournament["played"][number], Job>();

/** Resolves when the odds of match `m` are known. `known` is the tournament as it stands once the matches before it are settled. */
export function workOut(t: Tournament, m: number, onCount: (fights: number) => void = () => undefined, known = t): Promise<void> {
  const p = t.played[m], { runs } = t.conditions;
  if (p.chance !== null) return Promise.resolve(onCount(runs));
  const busy = jobs.get(p);
  if (busy) {
    busy.onCount = onCount;
    onCount(busy.fights);
    return busy.done;
  }
  const job: Job = { fights: 0, onCount, done: Promise.resolve() };
  job.done = runSquadsInWorker({ setup: setupOf(known, m), runs, seed: (t.seed + m * 7907) >>> 0 }, (n) => job.onCount((job.fights = n)))
    .then((s) => {
      p.chance = chances(s);
      p.typical = s.typical;
      save(t);
    })
    .finally(() => jobs.delete(p));
  jobs.set(p, job);
  return job.done;
}
