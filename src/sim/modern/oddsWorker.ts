/// <reference lib="webworker" />
// Runs many firefights off the main thread, for win odds.
import type { Company } from "../../data/companies";
import { runFirefights, type FireOdds } from "./firefight";
import type { Holder } from "./orders";

export interface FireOddsRequest { a: Company; b: Company; holder: Holder; runs: number; seed: number }
export type FireOddsMessage = { type: "progress"; done: number } | { type: "done"; odds: FireOdds };

self.onmessage = (e: MessageEvent<FireOddsRequest>) => {
  const { a, b, holder, runs, seed } = e.data;
  const odds = runFirefights(a, b, holder, runs, seed, (done) => self.postMessage({ type: "progress", done } satisfies FireOddsMessage));
  self.postMessage({ type: "done", odds } satisfies FireOddsMessage);
};
