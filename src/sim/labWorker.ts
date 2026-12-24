/// <reference lib="webworker" />
// Fights History Lab battles and trains generals off the main thread, so the page stays responsive.
import type { HistoricalBattle } from "../data/history";
import type { Habits } from "../data/schemas";
import { refight, type PlanPair, type Report } from "./lab";
import { markGeneral, train, type Case, type CaseMark, type Training } from "./train";

export interface LabJobs {
  refight: { ask: { battle: HistoricalBattle; plans: PlanPair[]; runs: number }; answer: Report[] };
  mark: { ask: { cases: Case[]; habits: Habits; runs: number }; answer: CaseMark[] };
  train: { ask: { cases: Case[]; runs: number }; answer: Training };
}
type Request = { [K in keyof LabJobs]: { kind: K } & LabJobs[K]["ask"] }[keyof LabJobs];

self.onmessage = (e: MessageEvent<Request>) => {
  const q = e.data;
  const progress = (share: number) => self.postMessage({ progress: share });
  const each = <T, R>(xs: T[], f: (x: T) => R) => xs.map((x, i) => {
    const r = f(x);
    progress((i + 1) / xs.length);
    return r;
  });
  const answer =
    q.kind === "refight" ? each(q.plans, (p) => refight(q.battle, p, q.runs)) :
    q.kind === "mark" ? each(q.cases, (c) => markGeneral(c, q.habits, q.runs)) :
    train(q.cases, q.runs, progress);
  self.postMessage({ answer });
};
