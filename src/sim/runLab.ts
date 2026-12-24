import type { LabJobs } from "./labWorker";

/** Run one History Lab job in its own worker. */
export function runLab<K extends keyof LabJobs>(kind: K, ask: LabJobs[K]["ask"], onProgress: (share: number) => void, signal: AbortSignal): Promise<LabJobs[K]["answer"]> {
  const w = new Worker(new URL("./labWorker.ts", import.meta.url), { type: "module" });
  return new Promise((resolve, reject) => {
    const end = (f: () => void) => {
      w.terminate();
      f();
    };
    signal.addEventListener("abort", () => end(() => reject(new DOMException("Stopped", "AbortError"))), { once: true });
    w.onmessage = (e: MessageEvent<{ progress: number } | { answer: LabJobs[K]["answer"] }>) => {
      const m = e.data;
      if ("answer" in m) end(() => resolve(m.answer));
      else onProgress(m.progress);
    };
    w.onerror = (err) => end(() => reject(new Error(err.message || "The simulation stopped unexpectedly.")));
    w.postMessage({ kind, ...ask });
  });
}
