import type { SquadSummary } from "./batch";
import type { SquadMessage, SquadRequest } from "./worker";

/** Start a batch of squad duels in a Web Worker. Calls onProgress as fights finish. */
export function runSquadsInWorker(req: SquadRequest, onProgress: (done: number) => void): Promise<SquadSummary> {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  return new Promise<SquadSummary>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<SquadMessage>) => (e.data.type === "progress" ? onProgress(e.data.done) : resolve(e.data.summary));
    worker.onerror = reject;
    worker.postMessage(req);
  }).finally(() => worker.terminate());
}
