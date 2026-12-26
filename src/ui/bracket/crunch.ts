/** Works out the odds in the background: a match is fought on paper as soon as both its teams are known, a few matches at a time. */
import { chances } from "../../sim/bracket/dice";
import { HELPERS } from "../../sim/bracket/runInWorker";
import { runSquadsInWorker } from "../../sim/squad/runInWorker";
import { pairOf, save, setupOf, type Tournament } from "./state";

export interface Crunch {
  /** Start on whatever can be started. Call it after every result. */
  go: () => void;
  /** How far a match is, from 0 to 1. */
  progress: (match: number) => number;
  stop: () => void;
}

export function crunch(t: Tournament, onOdds: () => void, onProgress: (match: number, share: number) => void, onFail: (why: string) => void): Crunch {
  const busy = new Map<number, number>();
  let stopped = false;
  const go = () => {
    for (let m = 0; m < t.matches.length && busy.size < HELPERS && !stopped; m++) {
      if (busy.has(m) || t.played[m].chance !== null || !pairOf(t, m)) continue;
      busy.set(m, 0);
      const { runs } = t.conditions;
      runSquadsInWorker({ setup: setupOf(t, m), runs, seed: (t.seed + m * 7907) >>> 0 }, (done) => {
        busy.set(m, done / runs);
        if (!stopped) onProgress(m, done / runs);
      }).then((s) => {
        busy.delete(m);
        t.played[m].chance = chances(s);
        t.played[m].typical = s.typical;
        if (stopped) return;
        save(t);
        onOdds();
        go();
      }).catch((err) => {
        stopped = true;
        onFail(err instanceof Error ? err.message : "a simulation stopped working");
      });
    }
  };
  return { go, progress: (m) => busy.get(m) ?? 0, stop: () => void (stopped = true) };
}
