/** Works a firefight out off the main thread, so the page stays alive while a thousand men make up their minds. */
import type { Company } from "../../data/companies";
import type { FireResult, FireSetup } from "../../sim/modern/firefight";

export function fightItOut(sides: [Company, Company], seed: number, setup: FireSetup, signal: AbortSignal): Promise<FireResult> {
  const w = new Worker(new URL("../../sim/modern/fightWorker.ts", import.meta.url), { type: "module" });
  return new Promise<FireResult>((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new Error("stopped")));
    w.onmessage = (e: MessageEvent<FireResult>) => resolve(e.data);
    w.onerror = (e) => reject(new Error(e.message || "the simulation stopped"));
    w.postMessage({ sides, seed, setup });
  }).finally(() => w.terminate());
}
