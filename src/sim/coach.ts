/**
 * Coaching an AI general: shows a coach what he planned (blind) next to what he really ordered in each battle,
 * and asks for a few standing lessons. The lessons go into his file and he reads them before every battle.
 */
import type { General } from "../data/schemas";
import type { Case } from "./train";
import { likeness } from "./lab";
import type { BattlePlan } from "./plan";

export interface Attempt extends Case { plan: BattlePlan }

export const MAX_LESSONS = 6;

function orders(a: Attempt, plan: BattlePlan): string {
  const army = a.battle.armies[a.side];
  const lines = plan.orders.map((o) => {
    const steps = o.steps.map((s) => `${s.when}${s.value != null ? ` ${s.value}` : ""}: ${s.do}${s.right != null || s.forward != null ? ` to right ${Math.round(s.right ?? o.right)}, forward ${Math.round(s.forward ?? o.forward)}` : ""}`).join("; ");
    const men = o.units.map((u) => army.regiments[u - 1]).map((r) => `${r.count} ${r.type}`).join(" + ");
    return `  - ${men}, form up at right ${Math.round(o.right)}, forward ${Math.round(o.forward)}. ${steps}`;
  });
  return `  ${plan.posture}. ${plan.idea}\n${lines.join("\n")}`;
}

export function coachBrief(g: General, attempts: Attempt[]): string {
  const cases = attempts.map((a, i) => {
    const l = likeness(a.battle, a.side, a.plan), foe = a.battle.armies[a.side ? 0 : 1], own = a.battle.armies[a.side];
    const men = (x: typeof foe) => x.regiments.reduce((s, r) => s + r.count, 0);
    const p = (v: number) => `${Math.round(v * 100)}%`;
    return `BATTLE ${i + 1}: ${men(own)} men against ${men(foe)}. Likeness ${Math.round(l.mark)} of 100 (starting places ${p(l.start)}, where they attack from ${p(l.place)}, when they go in ${p(l.timing)}, attack or defend ${p(l.posture)}).
 WHAT THE AI PLANNED
${orders(a, a.plan)}
 WHAT HE REALLY DID
${orders(a, a.battle.real[a.side])}`;
  });
  return `THE GENERAL: ${g.name}. ${g.style?.character ?? ""}\n\nHIS LESSONS SO FAR\n${g.lessons?.map((l) => `- ${l}`).join("\n") ?? "None."}\n\n${cases.join("\n\n")}`;
}

/** Read the coach's reply: one lesson per line. */
export function readLessons(reply: string): string[] {
  return reply
    .split("\n")
    .map((l) => l.match(/^\s*[-*]*\s*LESSON:\s*(.+)$/i)?.[1].trim())
    .filter((l): l is string => !!l)
    .map((l) => l.slice(0, 240))
    .slice(0, MAX_LESSONS);
}
