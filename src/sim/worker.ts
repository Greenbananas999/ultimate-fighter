/// <reference lib="webworker" />
// Runs a batch of duels off the main thread so the page stays smooth.
import type { Warrior } from "../data/schemas";
import { runBatch, type BatchSummary, type RunSample } from "./batch";
import type { DuelSliders } from "./sliders";
import type { TownId } from "./town/plan";

export interface BatchRequest {
  a: Warrior;
  b: Warrior;
  sliders: DuelSliders;
  runs: number;
  seed: number;
  /** The town they fight in, if any. */
  town?: TownId;
}
export type BatchMessage = { type: "progress"; done: number; sample: RunSample } | { type: "done"; summary: BatchSummary };

self.onmessage = (e: MessageEvent<BatchRequest>) => {
  const { a, b, sliders, runs, seed, town } = e.data;
  const summary = runBatch(a, b, sliders, runs, seed, (done, sample) => self.postMessage({ type: "progress", done, sample } satisfies BatchMessage), town);
  self.postMessage({ type: "done", summary } satisfies BatchMessage);
};
