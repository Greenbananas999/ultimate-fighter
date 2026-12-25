/**
 * Training a general: find the habits that make his plans most like the orders he really gave.
 * 1. Try habits one at a time on paper (comparing plans takes no fighting), from each kind of plan he might use.
 * 2. Let the most promising few fight his real battles, and keep the best.
 * 3. As an honest test, train again with one battle hidden and see how he does on that one.
 */
import type { HistoricalBattle } from "../data/history";
import { SIGNATURES, type Habits } from "../data/schemas";
import * as B from "./balance";
import { builtInPlan } from "./doctrine";
import { generalMark, likeness, refight, withGeneral, type PlanPair, type Side } from "./lab";

export interface Case { battle: HistoricalBattle; side: Side }
export interface CaseMark { id: string; plan: number; battle: number; mark: number }
export interface Training {
  habits: Habits;
  before: CaseMark[];
  after: CaseMark[];
  /** Plan likeness on battles hidden from him while he trained. Null if he only has one battle. */
  unseen: { before: number; after: number } | null;
}
/** Did he learn something that also helps in a battle he hasn't seen? If not, the habits only fit these battles by chance. */
export const learned = (t: Training) => Object.keys(t.habits).length > 0 && (!t.unseen || t.unseen.after >= t.unseen.before + B.LAB_WORTHWHILE);

const LEVELS = [10, 30, 50, 70, 90];
/** What training may try for each habit. Undefined = leave the plan alone. */
const CHOICES: { [K in Exclude<keyof Habits, "plan">]-?: Habits[K][] } = {
  strike: [undefined, "left", "right"],
  boldness: [undefined, 10, 30, 80],
  patience: [undefined, 10, 30, 60, 90],
  reserve: [undefined, ...LEVELS],
  refuse: [undefined, 0, 30, 60, 90],
  horse: [undefined, 20, ...LEVELS.slice(2), 100],
  reach: [undefined, 10, 30, 70, 90],
};
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);

function planOf(c: Case, habits: Habits | undefined) {
  const b = withGeneral(c.battle, c.side, { habits });
  return builtInPlan(b.armies[c.side], c.side, c.battle.field, b.armies[c.side ? 0 : 1]);
}
const onPaper = (cases: Case[], h: Habits | undefined) => mean(cases.map((c) => likeness(c.battle, c.side, planOf(c, h)).mark));

/** Step 1. Best sets of habits by plan alone, one for each kind of plan, best first. His own kind gets a head start. */
function shortlist(cases: Case[]): Habits[] {
  const usual = cases[0].battle.armies[cases[0].side].general.style?.signature;
  const tried = SIGNATURES.map((plan) => {
    let best: Habits = plan === usual ? {} : { plan }, mark = onPaper(cases, best);
    // Habits affect each other, so go round until nothing helps any more.
    for (let round = 0, better = true; better && round < 4; round++) {
      better = false;
      for (const key of Object.keys(CHOICES) as (keyof typeof CHOICES)[])
        for (const value of CHOICES[key]) {
          const next: Habits = { ...best, [key]: value };
          if (value === undefined) delete next[key];
          const m = onPaper(cases, next);
          if (m > mark + B.LAB_WORTHWHILE) [best, mark, better] = [next, m, true];
        }
    }
    return { best, mark: mark - (best.plan ? B.LAB_NEW_PLAN : 0) };
  });
  return tried.sort((a, b) => b.mark - a.mark).map((t) => t.best);
}

export function markGeneral(c: Case, habits: Habits | undefined, runs: number): CaseMark {
  const plan = planOf(c, habits), real = c.battle.real;
  const plans: PlanPair = c.side ? [real[0], plan] : [plan, real[1]];
  const alike = likeness(c.battle, c.side, plan).mark, fought = refight(c.battle, plans, runs).mark;
  return { id: c.battle.id, plan: alike, battle: fought, mark: generalMark(alike, fought) };
}

/** Train from scratch on all his battles. The same battles and runs always give the same answer. */
export function train(cases: Case[], runs: number, onProgress?: (share: number) => void): Training {
  const total = (B.LAB_FINALISTS + 1) * cases.length;
  let done = 0;
  const fight = (h: Habits | undefined) => cases.map((c) => {
    const m = markGeneral(c, h, runs);
    onProgress?.(++done / total);
    return m;
  });
  const score = (ms: CaseMark[]) => mean(ms.map((m) => m.mark));
  const before = fight(undefined);
  let habits: Habits = {}, after = before;
  for (const h of shortlist(cases).slice(0, B.LAB_FINALISTS)) {
    const marks = fight(h);
    if (score(marks) - (h.plan ? B.LAB_NEW_PLAN : 0) > score(after) - (habits.plan ? B.LAB_NEW_PLAN : 0) + B.LAB_WORTHWHILE) [habits, after] = [h, marks];
  }
  const unseen = cases.length < 2 ? null : {
    before: onPaper(cases, undefined),
    after: mean(cases.map((c) => onPaper([c], shortlist(cases.filter((o) => o !== c))[0]))),
  };
  return { habits, before, after, unseen };
}
