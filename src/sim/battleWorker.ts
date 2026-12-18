/// <reference lib="webworker" />
// Runs many battles off the main thread, for win odds.
import type { Army } from "../data/schemas";
import { runBattles, type BattleOdds } from "./battleBatch";

export interface OddsRequest { a: Army; b: Army; runs: number; seed: number }
export type OddsMessage = { type: "progress"; done: number } | { type: "done"; odds: BattleOdds };

self.onmessage = (e: MessageEvent<OddsRequest>) => {
  const { a, b, runs, seed } = e.data;
  const odds = runBattles(a, b, runs, seed, (done) => self.postMessage({ type: "progress", done } satisfies OddsMessage));
  self.postMessage({ type: "done", odds } satisfies OddsMessage);
};
