/// <reference lib="webworker" />
// Runs a batch of duels off the main thread so the page stays smooth.
import type { Warrior } from "../data/schemas";
import { runBatch, type BatchSummary, type RunSample } from "./batch";
import type { DuelSliders } from "./sliders";

export interface BatchRequest {
  a: Warrior;
  b: Warrior;
  sliders: DuelSliders;
  runs: number;
  seed: number;
}
export type BatchMessage = { type: "progress"; done: number; sample: RunSample } | { type: "done"; summary: BatchSummary };

self.onmessage = (e: MessageEvent<BatchRequest>) => {
  const { a, b, sliders, runs, seed } = e.data;
  const summary = runBatch(a, b, sliders, runs, seed, (done, sample) => self.postMessage({ type: "progress", done, sample } satisfies BatchMessage));
  self.postMessage({ type: "done", summary } satisfies BatchMessage);
};
