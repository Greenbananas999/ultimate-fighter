/// <reference lib="webworker" />
// Ranks the teams of a bracket off the main thread.
import { scoreTeams, type SeedingRequest } from "./seeding";

export type SeedingMessage = { type: "pair" } | { type: "done"; points: number[] };

self.onmessage = (e: MessageEvent<SeedingRequest>) => {
  const points = scoreTeams(e.data, () => self.postMessage({ type: "pair" } satisfies SeedingMessage));
  self.postMessage({ type: "done", points } satisfies SeedingMessage);
};
