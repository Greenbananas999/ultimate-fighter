/** Works out the odds of a match in the background: the two teams fight it out on paper. Nobody sees the result until the match has been watched. */
import { chances } from "../../sim/bracket/dice";
import { squadEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { runSquadsInWorker } from "../../sim/squad/runInWorker";
import { labelsOf, placeOf, save, setupOf, type Tournament } from "./state";

/** What is being worked out now. Asking twice for the same match gives the same job. */
const jobs = new WeakMap<Tournament["played"][number], Promise<void>>();

/** Resolves when the odds of match `m` are known. `known` is the tournament as it stands once the matches before it are settled. */
export function workOut(t: Tournament, m: number, known = t): Promise<void> {
  const p = t.played[m], { runs } = t.conditions;
  if (p.chance !== null) return Promise.resolve();
  const busy = jobs.get(p);
  if (busy) return busy;
  const setup = setupOf(known, m), names = labelsOf(known, m), on = placeOf(known, m).id, seed = (t.seed + m * 7907) >>> 0;
  const job = runSquadsInWorker({ setup, runs, seed }, () => undefined)
    .then((s) => {
      writeDown(() => squadEntry("bracket", setup.teams, setup.sliders, s, seed, on, names));
      p.chance = chances(s);
      p.typical = s.typical;
      save(t);
    })
    .finally(() => jobs.delete(p));
  jobs.set(p, job);
  return job;
}
