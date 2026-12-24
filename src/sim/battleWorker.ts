/// <reference lib="webworker" />
// Runs many battles off the main thread, for win odds.
import type { Army } from "../data/schemas";
import { planned, runBattles, type BattleOdds } from "./battleBatch";
import type { Field, FieldChoice } from "./field";
import type { SkyChoice } from "./weather";

export interface OddsRequest { a: Army; b: Army; ground: FieldChoice | Field; sky: SkyChoice; runs: number; seed: number; /** Number of the first battle in this batch, when the work is split over several workers. */ first: number }
export type OddsMessage = { type: "progress"; done: number } | { type: "done"; odds: BattleOdds };

self.onmessage = (e: MessageEvent<OddsRequest>) => {
  const { a, b, ground, sky, runs, seed, first } = e.data;
  const odds = runBattles(a, b, runs, seed, (done) => self.postMessage({ type: "progress", done } satisfies OddsMessage), planned(a, b, ground, seed, sky), first);
  self.postMessage({ type: "done", odds } satisfies OddsMessage);
};
