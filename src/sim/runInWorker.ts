import type { BatchSummary, RunSample } from "./batch";
import type { BatchMessage, BatchRequest } from "./worker";

/** Start a batch in a Web Worker. Calls onProgress as runs finish. */
export function runInWorker(req: BatchRequest, onProgress: (done: number, sample: RunSample) => void): Promise<BatchSummary> {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  return new Promise((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<BatchMessage>) => {
      if (e.data.type === "progress") onProgress(e.data.done, e.data.sample);
      else {
        resolve(e.data.summary);
        worker.terminate();
      }
    };
    worker.onerror = (err) => {
      reject(err);
      worker.terminate();
    };
    worker.postMessage(req);
  });
}
