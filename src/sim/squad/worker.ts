/// <reference lib="webworker" />
// Runs a batch of squad duels off the main thread so the page stays smooth.
import { runSquadBatch, type SquadSummary } from "./batch";
import type { SquadSetup } from "./types";

export interface SquadRequest { setup: SquadSetup; runs: number; seed: number }
export type SquadMessage = { type: "progress"; done: number } | { type: "done"; summary: SquadSummary };

self.onmessage = (e: MessageEvent<SquadRequest>) => {
  const { setup, runs, seed } = e.data, summary = runSquadBatch(setup, runs, seed, (done) => self.postMessage({ type: "progress", done } satisfies SquadMessage));
  self.postMessage({ type: "done", summary } satisfies SquadMessage);
};
