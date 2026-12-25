/**
 * A general's habits bend his usual plan (doctrine.ts) towards the way he really fought.
 * Training (train.ts) tries out different habits and keeps the ones that match his real battles best.
 * A habit that isn't set changes nothing.
 */
import type { Army, Habits } from "../data/schemas";
import { formationFor } from "./formation";
import type { BattlePlan, Order, Step } from "./plan";

/** What a group is for, so habits know whom to change. */
export type Job = "front" | "weak-front" | "reserve" | "strike" | "guard" | "other";
export interface Tasked extends Order { job: Job }
export interface Draft extends Omit<BattlePlan, "orders"> { orders: Tasked[]; /** Which side strikes unless a habit says otherwise. */ natural: "left" | "right" }

const GAP = 10;

export function bend(draft: Draft, army: Army): BattlePlan {
  const h = army.general.habits ?? {};
  const { natural, ...plan } = draft;
  let orders = draft.orders;
  const dir = natural === "right" ? 1 : -1;
  const span = (us: number[]) => us.reduce((s, u) => s + formationFor(army.regiments[u - 1]).width + GAP, 0);
  const worth = (u: number) => army.regiments[u - 1].attack + army.regiments[u - 1].defense + army.regiments[u - 1].morale;
  const of = (...jobs: Job[]) => orders.filter((o) => jobs.includes(o.job));
  const front = of("front")[0];

  if (h.horse !== undefined && front) shareOutHorse(h.horse);
  if (h.reserve !== undefined && front) setReserve(h.reserve);
  if (h.refuse !== undefined && front) holdBackWeakEnd(h.refuse);
  if (h.patience !== undefined) for (const o of of("strike")) o.steps = waitFor(o.steps, h.patience);
  if (h.boldness !== undefined) {
    if (h.boldness < 40) {
      plan.posture = "defend";
      // The more cautious he is, the closer the enemy must come before the line moves.
      for (const o of of("front", "weak-front")) o.steps = [{ when: "start", do: "hold" }, { when: "enemy_near", value: 45 + h.boldness, do: "attack", note: "now, meet them!" }];
    } else if (h.boldness > 60) {
      plan.posture = "attack";
      for (const o of of("front", "weak-front")) o.steps = [{ when: "start", do: "attack", note: "the line goes forward" }];
    }
  }
  if (h.reach !== undefined) {
    const k = 0.6 + h.reach / 125;
    for (const o of of("strike", "guard")) {
      o.right *= k;
      o.steps = o.steps.map((s) => (s.right == null ? s : { ...s, right: s.right * k }));
    }
  }
  if (h.strike && h.strike !== natural)
    orders = orders.map((o) => ({ ...o, right: -o.right, units: [...o.units].reverse(), steps: o.steps.map((s) => (s.right == null ? s : { ...s, right: -s.right })) }));
  return { ...plan, orders: orders.filter((o) => o.units.length).map(({ job: _, ...o }) => o) };

  /** Split the lancers and heavy horse between the striking wing and the other one. */
  function shareOutHorse(share: number) {
    const horse = army.regiments.flatMap((r, i) => (r.type === "cavalry" && (r.ranged?.ammo ?? 0) < 10 ? [i + 1] : [])).sort((a, b) => worth(b) - worth(a));
    if (!horse.length) return;
    const isHorse = (o: Tasked) => o.units.some((u) => horse.includes(u));
    const strikers = of("strike").find(isHorse), n = Math.round((horse.length * share) / 100);
    for (const o of orders) o.units = o.units.filter((u) => !horse.includes(u));
    const edge = of("front", "weak-front").reduce((s, o) => s + span(o.units), 0) / 2 + 20;
    const wing = (units: number[], side: 1 | -1, job: Job, steps: Step[]) => units.length && orders.push({ units, right: side * (edge + span(units) / 2), forward: -220, why: job === "strike" ? "Most of the horse rides on the side where I mean to win." : "Enough horse to keep this side safe.", steps, job });
    wing(horse.slice(0, n), dir as 1 | -1, "strike", strikers?.steps ?? [{ when: "start", do: "hold" }, { when: "enemy_near", value: 120, do: "attack", prefer: ["cavalry"] }, { when: "lines_locked", do: "attack", note: "cavalry, round their flank" }]);
    wing(horse.slice(n), -dir as 1 | -1, "guard", [{ when: "start", do: "hold" }, { when: "enemy_near", value: 130, do: "attack", prefer: ["cavalry"] }, { when: "lines_locked", do: "attack" }]);
  }
  /** Keep this much of the foot behind the line (100 = half), the weakest regiments first. */
  function setReserve(share: number) {
    const lines = of("front", "weak-front"), back = of("reserve");
    const inLine = lines.flatMap((o) => o.units), behind = back.flatMap((o) => o.units);
    const foot = [...inLine, ...behind].filter((u) => army.regiments[u - 1].type !== "artillery").sort((a, b) => worth(a) - worth(b));
    const wanted = new Set(foot.slice(0, Math.round((foot.length * share) / 200)));
    for (const o of lines) o.units = o.units.filter((u) => !wanted.has(u));
    for (const o of back) o.units = [];
    front.units = [...front.units, ...behind.filter((u) => !wanted.has(u))];
    const units = [...wanted];
    if (units.length) orders.push({ units, right: front.right, forward: front.forward - 95, why: "Fresh men for the moment it hangs in the balance.", steps: back[0]?.steps ?? [{ when: "start", do: "hold" }, { when: "lines_locked", do: "attack", note: "reserves into the line" }], job: "reserve" });
  }
  /** The end of the line away from the blow stands further back, so it meets the enemy last. */
  function holdBackWeakEnd(amount: number) {
    let weak = of("weak-front")[0];
    if (!weak && front.units.length >= 3) {
      const n = Math.max(1, Math.floor(front.units.length / 3)), all = front.units, w = span(all);
      const away = dir > 0 ? all.slice(0, n) : all.slice(-n);
      front.units = dir > 0 ? all.slice(n) : all.slice(0, -n);
      weak = { ...front, units: away, right: front.right - dir * (w / 2 - span(away) / 2), steps: front.steps.map((s) => ({ ...s, note: undefined })), why: "This end hangs back and meets them last.", job: "weak-front" };
      front.right += dir * (w / 2 - span(front.units) / 2);
      orders.push(weak);
    }
    if (weak) weak.forward = Math.max(-380, front.forward - amount);
  }
}

/** When the striking troops finally go in: 0 = at once, 100 = once the enemy is breaking. */
function waitFor(steps: Step[], patience: number): Step[] {
  const last = [...steps].reverse().find((s) => s.do === "attack");
  if (!last) return steps;
  const moved = steps.some((s) => s.do === "move");
  const before = steps.filter((s) => s !== last && (s.do !== "attack" || s.when === "enemy_near"));
  if (patience < 20) return moved ? [...before.filter((s) => s.do === "move"), { ...last, when: "arrived" }] : [{ ...last, when: "start" }];
  const when = patience < 45 ? "battle_joined" : patience < 75 ? "lines_locked" : "enemy_shaken";
  return [...(before.length ? before : [{ when: "start", do: "hold" } as Step]), { ...last, when }];
}

/** The habits in plain words, for the player and for the AI general's briefing. */
export function describeHabits(h: Habits | undefined): string[] {
  if (!h) return [];
  const out: string[] = [];
  const pick = (v: number | undefined, ...levels: [number, string][]) => v !== undefined && out.push(levels.find(([top]) => v <= top)![1]);
  if (h.plan) out.push(PLAN_WORDS[h.plan]);
  if (h.strike) out.push(`Strikes the main blow with his ${h.strike} wing.`);
  pick(h.boldness, [39, "Lets the enemy come to him, then hits back at close range."], [60, "Attacks or waits as the usual plan has it."], [100, "Sends the main line forward at once."]);
  pick(h.patience, [19, "Launches the striking troops at the very start."], [44, "Launches the striking troops as soon as the infantry meets."], [74, "Holds the striking troops until the enemy line is pinned."], [100, "Holds the striking troops until the enemy is already breaking."]);
  pick(h.reserve, [9, "Puts all his foot in the front line."], [39, "Keeps a small reserve behind the line."], [100, "Keeps a large share of his foot behind the line."]);
  pick(h.refuse, [14, "Keeps his line level."], [59, "Holds the weaker end of his line back a little."], [100, "Holds the weaker end of his line well back."]);
  pick(h.horse, [34, "Puts most of his cavalry on the side away from the main blow."], [65, "Splits his cavalry evenly between the wings."], [100, "Masses his cavalry on the side of the main blow."]);
  pick(h.reach, [34, "Keeps his wings close to the infantry."], [65, "Stands his wings at the usual distance."], [100, "Spreads his wings wide."]);
  return out;
}
export const PLAN_WORDS: Record<NonNullable<Habits["plan"]>, string> = {
  hammer: "Pins with the infantry and strikes with the cavalry.",
  reserves: "Fights in lines, with fresh troops behind the front.",
  envelop: "Offers a weak centre and closes in from both ends.",
  feint: "Shoots, pretends to run, and turns on the pursuers.",
  "turn-flank": "Holds in front with part of the army and marches the rest round the flank.",
  defend: "Takes a strong position and strikes back when the enemy wavers.",
  sledgehammer: "Sends stacked brigades through one spot.",
  "horse-wing": "Stands still with the foot and rides round one flank with nearly all the cavalry.",
};
