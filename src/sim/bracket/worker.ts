/// <reference lib="webworker" />
// Ranks the teams of a bracket off the main thread.
import { scoreTeams, type PairScore, type SeedingRequest } from "./seeding";

export type SeedingMessage = { type: "pair"; score: PairScore } | { type: "done"; points: number[] };

self.onmessage = (e: MessageEvent<SeedingRequest>) => {
  const points = scoreTeams(e.data, (score) => self.postMessage({ type: "pair", score } satisfies SeedingMessage));
  self.postMessage({ type: "done", points } satisfies SeedingMessage);
};
