/**
 * The History Lab: fights real battles over again and marks the result against what really happened.
 * Three ways to fight one: with the orders both generals really gave ("real"), with each AI general
 * making his own plan ("own"), or with one thinking for himself against the other's real orders (0 or 1).
 */
import type { Fact, HistoricalBattle } from "../data/history";
import type { Army } from "../data/schemas";
import * as B from "./balance";
import { simulateBattle, STATE_CODES, type BattleResult } from "./battle";
import { builtInPlan } from "./doctrine";
import { compilePlan, type BattlePlan, type RegOrders } from "./plan";

export type Side = 0 | 1;
export type Who = "real" | "own" | Side;
export type PlanPair = [BattlePlan, BattlePlan];

export function plansFor(b: HistoricalBattle, who: Who): PlanPair {
  const pick = (s: Side) => (who === "own" || who === s ? builtInPlan(b.armies[s], s, b.field, b.armies[s ? 0 : 1]) : b.real[s]);
  return [pick(0), pick(1)];
}

// ── Did it go the way the sources say? ──────────────────────────────────

export function checkFact(f: Fact, r: BattleResult): boolean {
  const c = f.check, first = r.regiments.findIndex((g) => g.side === 1);
  const index = (side: Side, no: number) => (side ? first : 0) + no - 1;
  switch (c.kind) {
    case "general-lost": return r.generalFell[c.side];
    case "breaks": return brokenShare(r, c.who.map((w) => index(c.side, w))) >= 0.5;
    case "holds": return brokenShare(r, c.who.map((w) => index(c.side, w)), GONE) < 0.5;
    case "breaks-first": {
      // Light troops always scatter early, so they don't count.
      const main = r.regiments.flatMap((g, i) => (g.side === c.side && g.type !== "skirmisher" && g.type !== "archer" ? [i] : []));
      const when = main.map((i) => ({ i, t: brokeAt(r, i) })).filter((x) => x.t < Infinity).sort((a, b) => a.t - b.t);
      return when.length > 0 && c.who.some((w) => index(c.side, w) === when[0].i);
    }
    case "struck-behind": {
      let seconds = 0;
      const by = new Set(c.by.map((w) => index(c.side ? 0 : 1, w)));
      for (const [pair, s] of r.turned) {
        const [from, on] = pair.split(">").map(Number);
        if (by.has(from) && r.regiments[on].side === c.side && !["cavalry", "elephant"].includes(r.regiments[on].type)) seconds += s;
      }
      return seconds >= B.LAB_FLANK_SECONDS;
    }
    case "attacks": return walked(r, c.side) > walked(r, c.side ? 0 : 1);
  }
}
const FIELDS = (r: BattleResult) => r.snapshots[0].length / r.regiments.length;
const RAN = new Set(["routing", "destroyed", "fled"].map((s) => STATE_CODES.indexOf(s as never)));

/** Marching off in good order isn't breaking, but it isn't holding the line either. */
const GONE = new Set([...RAN, ...["withdrawing", "withdrawn"].map((s) => STATE_CODES.indexOf(s as never))]);

function brokeAt(r: BattleResult, i: number, states = RAN): number {
  const at = r.snapshots.findIndex((s) => states.has(s[i * FIELDS(r) + 5]));
  return at < 0 ? Infinity : at;
}
function brokenShare(r: BattleResult, who: number[], states = RAN): number {
  return who.filter((i) => brokeAt(r, i, states) < Infinity).length / who.length;
}
/** How far this side's foot came towards the enemy, on average, before a third of either side's foot was fighting. */
function walked(r: BattleResult, side: Side): number {
  const n = FIELDS(r), foot = r.regiments.flatMap((g, i) => (g.type === "infantry" || g.type === "spear" || g.type === "line" ? [i] : []));
  const busy = new Set(["engaged", "shooting", "charging"].map((s) => STATE_CODES.indexOf(s as never)));
  const met = r.snapshots.findIndex((s) => ([0, 1] as Side[]).some((d) => {
    const own = foot.filter((i) => r.regiments[i].side === d);
    return own.filter((i) => busy.has(s[i * n + 5])).length >= own.length / 3;
  }));
  const then = r.snapshots[met < 0 ? r.snapshots.length - 1 : met], own = foot.filter((i) => r.regiments[i].side === side);
  return own.reduce((sum, i) => sum + (then[i * n + 1] - r.snapshots[0][i * n + 1]) * (side ? -1 : 1), 0) / Math.max(1, own.length);
}

/** 1 = inside the recorded range, falling to 0 as it gets further out. */
export function lossMark(share: number, [low, high]: readonly [number, number]): number {
  return Math.max(0, 1 - Math.max(0, low - share, share - high) / B.LAB_LOSS_SLACK);
}
export const lossShare = (b: HistoricalBattle, r: BattleResult, s: Side) => (b.record.counting === "dead" ? r.dead[s] : r.casualties[s]) / r.starting[s];

// ── Many battles ────────────────────────────────────────────────────────

export interface Report {
  runs: number;
  wins: [number, number];
  draws: number;
  minutes: number;
  /** Average share of each army lost, counted the way the record counts it. */
  losses: [number, number];
  /** Share of the battles in which each recorded fact came true. */
  facts: number[];
  /** Out of 100 (see LAB_BATTLE). */
  mark: number;
}

export function refight(b: HistoricalBattle, plans: PlanPair, runs: number, seed = 1): Report {
  const wins: [number, number] = [0, 0], losses: [number, number] = [0, 0], facts = b.record.facts.map(() => 0);
  let draws = 0, seconds = 0, lossMarks = 0;
  for (let k = 0; k < runs; k++) {
    const r = simulateBattle(b.armies[0], b.armies[1], (seed + k * 104729) >>> 0, true, { field: b.field, plans });
    if (r.winner === null) draws++;
    else wins[r.winner]++;
    seconds += r.duration;
    for (const s of [0, 1] as Side[]) {
      losses[s] += lossShare(b, r, s) / runs;
      lossMarks += lossMark(lossShare(b, r, s), b.record.losses[s]) / 2 / runs;
    }
    b.record.facts.forEach((f, i) => (facts[i] += checkFact(f, r) ? 1 / runs : 0));
  }
  const right = (b.record.winner === null ? draws : wins[b.record.winner]) / runs;
  const told = facts.reduce((s, x) => s + x, 0) / facts.length;
  return { runs, wins, draws, minutes: seconds / runs / 60, losses, facts, mark: 100 * (B.LAB_BATTLE.winner * right + B.LAB_BATTLE.losses * lossMarks + B.LAB_BATTLE.facts * told) };
}

// ── How like the real man is this plan? ─────────────────────────────────

export interface Likeness { start: number; place: number; timing: number; posture: number; /** Out of 100 (see LAB_PLAN). */ mark: number }

export function likeness(b: HistoricalBattle, side: Side, plan: BattlePlan): Likeness {
  const army = b.armies[side], mine = compilePlan(plan, army, side), real = compilePlan(b.real[side], army, side);
  let start = 0, place = 0, timing = 0, all = 0;
  army.regiments.forEach((r, i) => {
    // Sending the wrong regiment of the same kind is no great mistake, so weigh by the root of the numbers, not the numbers.
    const w = Math.sqrt(r.count), p = goesIn(mine[i]), q = goesIn(real[i]);
    all += w;
    start += w * near(mine[i], real[i]);
    place += w * near(p, q);
    timing += w * (1 - Math.abs(p.stage - q.stage) / 4);
  });
  const l = { start: start / all, place: place / all, timing: timing / all, posture: plan.posture === b.real[side].posture ? 1 : 0 };
  return { ...l, mark: 100 * (B.LAB_PLAN.start * l.start + B.LAB_PLAN.place * l.place + B.LAB_PLAN.timing * l.timing + B.LAB_PLAN.posture * l.posture) };
}
const near = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.max(0, 1 - Math.hypot(a.x - b.x, a.z - b.z) / B.LAB_FAR);

/** Where a regiment stands when it is first sent in, and how late in the battle that is: 0 = at once, 4 = never. */
function goesIn(o: RegOrders): { x: number; z: number; stage: number } {
  let { x, z } = o, stage = 0;
  for (const s of o.steps) {
    if (s.when === "time") stage = Math.max(stage, Math.min(3, s.value / B.CROSSING_SECONDS));
    else if (s.when === "arrived") stage = Math.max(stage, 0.5);
    else if (s.when === "enemy_near" || s.when === "battle_joined") stage = Math.max(stage, 1);
    else if (s.when === "lines_locked") stage = Math.max(stage, 2);
    else if (s.when !== "start") stage = Math.max(stage, 3);
    if (s.do === "attack") return { x, z, stage };
    if (s.x !== null && s.z !== null) ({ x, z } = { x: s.x, z: s.z });
  }
  return { x, z, stage: 4 };
}

/** A general's mark for one battle: his own plan against the enemy's real one. */
export const generalMark = (plan: number, battle: number) => B.LAB_GENERAL.plan * plan + B.LAB_GENERAL.battle * battle;

/** Every battle a general fought, and on which side. */
export const battlesOf = (id: string, battles: HistoricalBattle[]) =>
  battles.flatMap((battle) => battle.armies.flatMap((a, s) => (a.general.id === id ? [{ battle, side: s as Side }] : [])));

/** The same battle with one general's habits changed. */
export function withGeneral(b: HistoricalBattle, side: Side, change: Partial<Army["general"]>): HistoricalBattle {
  const armies = [...b.armies] as [Army, Army];
  armies[side] = { ...armies[side], general: { ...armies[side].general, ...change } };
  return { ...b, armies };
}
