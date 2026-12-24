/// <reference lib="webworker" />
// One firefight, recorded for the 3D view.
import type { Company } from "../../data/companies";
import { simulateFirefight, type FireSetup } from "./firefight";

self.onmessage = (e: MessageEvent<{ sides: [Company, Company]; seed: number; setup: FireSetup }>) => {
  const { sides, seed, setup } = e.data, r = simulateFirefight(...sides, seed, setup);
  self.postMessage(r, [...r.manSnaps, ...r.squadSnaps, ...r.tankSnaps].map((s) => s.buffer as ArrayBuffer));
};
