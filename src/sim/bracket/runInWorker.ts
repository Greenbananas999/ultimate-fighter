import { ranked, type PairScore, type SeedingRequest } from "./seeding";
import type { SeedingMessage } from "./worker";

/** How many jobs to run side by side: leave the page itself a processor or two. */
export const HELPERS = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));

/** Rank the teams, strongest first, shared between a few Web Workers. Calls onPair whenever two teams are done with each other. */
export async function seedInWorkers(req: Omit<SeedingRequest, "part" | "of">, onPair: (score: PairScore) => void): Promise<number[]> {
  const parts = await Promise.all(Array.from({ length: HELPERS }, (_, part) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    return new Promise<number[]>((resolve, reject) => {
      worker.onmessage = (e: MessageEvent<SeedingMessage>) => (e.data.type === "pair" ? onPair(e.data.score) : resolve(e.data.points));
      worker.onerror = reject;
      worker.postMessage({ ...req, part, of: HELPERS } satisfies SeedingRequest);
    }).finally(() => worker.terminate());
  }));
  return ranked(req.teams.map((_, i) => parts.reduce((sum, p) => sum + p[i], 0)));
}
