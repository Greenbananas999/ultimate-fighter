/** Works out the odds of a match in the background: the two teams fight it out on paper. Nobody sees the result until the match has been watched. */
import { duelEntry, squadEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { BRACKET } from "../../sim/balance";
import type { BatchSummary } from "../../sim/batch";
import { chances } from "../../sim/bracket/dice";
import { runInWorker } from "../../sim/runInWorker";
import type { SquadSummary } from "../../sim/squad/batch";
import { runSquadsInWorker } from "../../sim/squad/runInWorker";
import { duelAt, labelsOf, placeOf, save, setupOf, type Played, type Tournament } from "./state";

/** What is being worked out now. Asking twice for the same match gives the same job. */
const jobs = new WeakMap<Played, Promise<void>>();

export type Summary = { duel: BatchSummary } | { squads: SquadSummary };
/** All the numbers behind the odds, for the full stats. They last until the page is closed. */
const summaries = new WeakMap<Played, Summary>();
export const summaryOf = (t: Tournament, m: number): Summary | undefined => summaries.get(t.played[m]);

/** Resolves when the odds of match `m` are known. `known` is the tournament as it stands once the matches before it are settled. */
export function workOut(t: Tournament, m: number, known = t): Promise<void> {
  const p = t.played[m], { runs } = t.conditions;
  if (p.chance !== null) return Promise.resolve();
  const busy = jobs.get(p);
  if (busy) return busy;
  const { teams, sliders } = setupOf(known, m), names = labelsOf(known, m), place = placeOf(known, m), seed = (t.seed + m * 7907) >>> 0;
  const fight = async (): Promise<Summary> => {
    if (duelAt(known, m)) {
      const [[a], [b]] = teams, duel = await runInWorker({ a, b, sliders, runs: Math.max(runs, BRACKET.DUEL_FIGHTS), seed, town: place.town }, () => undefined);
      writeDown(() => duelEntry(a, b, sliders, duel, place.id));
      return { duel };
    }
    const squads = await runSquadsInWorker({ setup: { teams, sliders }, runs, seed }, () => undefined);
    writeDown(() => squadEntry(t.size === 2 ? "squad" : "bracket", teams, sliders, squads, seed, place.id, names));
    return { squads };
  };
  const job = fight()
    .then((summary) => {
      const s = "duel" in summary ? summary.duel : summary.squads;
      summaries.set(p, summary);
      p.chance = chances(s, t.size === 2 ? 0 : BRACKET.LONGEST_SHOT);
      p.typical = s.typical;
      save(t);
    })
    .finally(() => jobs.delete(p));
  jobs.set(p, job);
  return job;
}
