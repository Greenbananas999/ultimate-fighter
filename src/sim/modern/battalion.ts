/** The colonel's plan: a job and a stretch of front for each company. Each captain then works out the details himself. */
import { z } from "zod";
import type { Company, UnitKind } from "../../data/companies";
import { FIRE } from "../balance";
import { companyPlan, handOf, type Hand } from "./captain";
import type { FireField } from "./ground";
import { commandable, type FirePlan, type FOrder, type Stance } from "./orders";

export const JOBS = ["assault", "fix", "hold", "reserve"] as const;
const text = (max: number) => z.string().transform((s) => s.replace(/\s+/g, " ").trim().slice(0, max));
const TaskSchema = z.object({
  /** Its number in the battalion, from 1. */
  company: z.number().int(),
  job: z.enum(JOBS),
  /** The middle of its stretch of the front, in metres to the right of the centre. */
  right: z.number(),
  why: text(200).optional().nullable().catch(null),
});
const BattalionPlanSchema = z.object({ name: text(50), idea: text(260), companies: z.array(TaskSchema).min(1), /** Which companies get the tanks and the heavy machine guns. */ tanks: z.array(z.number().int()).default([]), guns: z.array(z.number().int()).default([]) });
export type BattalionPlan = z.infer<typeof BattalionPlanSchema>;
export type Task = z.infer<typeof TaskSchema>;

/** The built-in colonels: two companies forward and one back, or everyone in line for the reckless. */
export function colonelsPlan(c: Company, stance: Stance): BattalionPlan {
  const n = c.parts!.length, all = c.parts!.map((_, i) => i + 1), wide = FIRE.BIG_HALF_WIDTH * 0.44;
  const place = (i: number, of: number) => (of === 1 ? 0 : -wide + (2 * wide * i) / (of - 1));
  const forward = all.slice(0, Math.max(1, n - 1)), back = all.slice(forward.length);
  const task = (company: number, job: Task["job"], right: number, why: string): Task => ({ company, job, right, why });
  if (stance === "defend")
    return {
      name: "Two up, one back", idea: "Two companies hold the front hedge side by side. The third waits behind them to throw out anyone who gets in.", tanks: forward, guns: forward,
      companies: [...forward.map((k, i) => task(k, "hold", place(i, forward.length), "This is our stretch of hedge, and nobody gets across the field in front of it.")), ...back.map((k) => task(k, "reserve", 0, "From the middle it can reach either company in a few minutes."))],
    };
  if (c.trenches && stance === "attack")
    return {
      name: "Two companies over, one to hold it", idea: "Two companies go over the top side by side on a narrow front. The third stays in our own trench and comes up to hold the ground against the counterattack, which is where most attacks were lost.", tanks: forward, guns: all,
      companies: [...forward.map((k, i) => task(k, "assault", place(i, forward.length) * 0.6, "Over the top here, behind the barrage, on the gap in their wire.")), ...back.map((k) => task(k, "reserve", 0, "It goes up the communication trench once the far trench is ours, and holds it."))],
    };
  if (c.captain.signature === "frontal")
    return { name: "Everyone in line", idea: "All companies go forward together so the enemy can't shift men from one place to another.", tanks: all, guns: all, companies: all.map((k, i) => task(k, "assault", place(i, n), "Straight at the hedge in front of us.")) };
  if (c.captain.signature === "ambush-and-counterattack")
    return {
      name: "Probe, then punch", idea: "Two companies feel for the weak spot behind their machine guns. The third goes in wherever it opens.", tanks: [forward[0]], guns: forward,
      companies: [...forward.map((k, i) => task(k, "assault", place(i, forward.length), "Work forward behind the machine guns and find where they are thin.")), ...back.map((k) => task(k, "reserve", 0, "It goes wherever the enemy starts to crack."))],
    };
  return {
    name: "Hold their nose and kick", idea: "One company pins them from the hedge while the next attacks beside it with the tanks. The third is ready to go through the gap.", tanks: [forward.at(-1)!], guns: [forward[0]],
    companies: [...forward.map((k, i) => (i < forward.length - 1 ? task(k, "fix", place(i, forward.length), "Keep them busy here so they can't help their neighbours.") : task(k, "assault", place(i, forward.length), "The tanks and most of the shells go with this company."))), ...back.map((k) => task(k, "reserve", place(forward.length - 1, forward.length) * 0.6, "Close behind the attack, so it can go straight through when they crack."))],
  };
}

export function parseBattalionPlan(raw: unknown, c: Company): { plan: BattalionPlan | null; problem: string } {
  const r = BattalionPlanSchema.safeParse(raw), n = c.parts?.length ?? 0;
  if (!r.success) return { plan: null, problem: r.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const plan = r.data, seen = new Set<number>(), real = (k: number) => k >= 1 && k <= n;
  plan.companies = plan.companies.filter((t) => real(t.company) && !seen.has(t.company) && seen.add(t.company));
  plan.tanks = plan.tanks.filter(real);
  plan.guns = plan.guns.filter(real);
  if (seen.size < n) return { plan: null, problem: `the plan covers only ${seen.size} of ${n} companies` };
  if (plan.companies.every((t) => t.job === "reserve")) return { plan: null, problem: "every company is in reserve" };
  return { plan, problem: "" };
}

/** Share things out one at a time among the companies that should get them. */
const deal = (units: number[], to: number[], k: number) => (to.includes(k) ? units.filter((_, i) => i % to.length === to.indexOf(k)) : []);

/** From the colonel's plan to orders for every squad. */
export function battalionPlan(c: Company, side: 0 | 1, stance: Stance, field: FireField, plan = colonelsPlan(c, stance)): FirePlan {
  const ids = commandable(c), no = (test: (u: Company["units"][number]) => boolean) => ids.map((i, k) => ({ u: c.units[i], k: k + 1 })).filter(({ u }) => test(u)).map(({ k }) => k);
  const own = (kind: string) => no((u) => !u.company && u.kind === kind), front = plan.companies.filter((t) => t.job !== "reserve").map((t) => t.company);
  const tanksTo = plan.tanks.length ? plan.tanks : front, gunsTo = plan.guns.length ? plan.guns : front;
  const orders = plan.companies.flatMap((t): FOrder[] => {
    const k = t.company, mine = (kind: string) => no((u) => u.company === k && u.kind === kind);
    const platoons = [...new Set(c.units.filter((u) => u.company === k && u.kind === "rifle").map((u) => u.platoon))].map((p) => no((u) => u.company === k && u.kind === "rifle" && u.platoon === p));
    // Tanks, engineers and armoured cars go with the main effort; the rest is shared out along the front.
    const to = (kind: UnitKind) => (kind === "tank" || kind === "engineer" || kind === "car" ? tanksTo : kind === "mg" ? gunsTo : front);
    const hand = handOf(platoons, (kind) => [...mine(kind), ...(kind === "mortar" ? [] : deal(own(kind), to(kind), k))]);
    const captain = c.parts![k - 1].captain, wide = FIRE.BIG_HALF_WIDTH - 190, right = Math.max(-wide, Math.min(wide, t.right));
    const made = t.job === "reserve" ? inHand(hand, stance, right) : t.job === "fix" ? pinThem(hand, right) : companyPlan(hand, side, t.job === "hold" ? "defend" : stance, field, captain.signature, right, c).orders;
    // Let the howitzers have their say before anyone leaves cover.
    const late = c.artillery && stance === "attack" && t.job !== "reserve";
    return made.map((o, i) => ({ ...o, steps: late && o.steps[0].do !== "hold" && ![...hand.mortars, ...hand.scouts, ...hand.snipers].includes(o.units[0]) ? [{ when: "start", do: "hold" }, { ...o.steps[0], when: "time", value: FIRE.WAIT_FOR_GUNS }, ...o.steps.slice(1)] : o.steps, company: k, reserve: t.job === "reserve", why: i === 0 && t.why ? t.why : o.why }));
  });
  // The big mortars stay under the colonel's hand, behind everybody.
  const big = own("mortar");
  if (big.length) orders.push({ units: big, right: 0, forward: -FIRE.BIG_HALF_DEPTH + 80, why: "The big mortars reach the whole front from back here.", steps: [{ when: "start", do: "support" }] });
  return { name: plan.name, idea: plan.idea, orders };
}

function inHand(h: Hand, stance: Stance, right: number): FOrder[] {
  const deep = stance === "defend" ? -218 : -306, wait: FOrder["steps"] = [{ when: "start", do: "hold" }];
  return [
    ...h.platoons.map((units, i) => ({ units, right: right + (i - (h.platoons.length - 1) / 2) * 140, forward: deep, why: "Out of sight until the colonel calls.", steps: wait })),
    ...[[...h.guns, ...h.snipers, ...h.scouts, ...h.antitank], [...h.tanks, ...h.cars, ...h.engineers]].filter((u) => u.length).map((units, i) => ({ units, right: right + (i ? -45 : 45), forward: deep - 40, why: "They go in with the reserve.", steps: wait })),
    ...(h.mortars.length ? [{ units: h.mortars, right, forward: deep - 60, why: "Set up and ready behind the reserve.", steps: [{ when: "start" as const, do: "support" as const }] }] : []),
  ];
}

/** Everybody up to the hedge and shooting, to keep the enemy in front from going anywhere. */
function pinThem(h: Hand, right: number): FOrder[] {
  const steps = (r: number, last = true): FOrder["steps"] => [{ when: "start", do: "support", right: r, forward: -50, note: "line the hedge and keep firing" }, ...(last ? [{ when: "enemy_breaks" as const, do: "assault" as const, note: "they're going, get after them" }] : [])];
  const [a, b = [], ...rest] = h.platoons, spare = rest.flat(), out: FOrder[] = [{ units: a, right: right - 85, forward: -205, why: null, steps: steps(right - 85) }];
  if (b.length) out.push({ units: b, right: right + 85, forward: -205, why: "Two platoons on the hedge look like a whole attack.", steps: steps(right + 85) });
  if (h.guns.length) out.push({ units: h.guns, right, forward: -225, why: "The machine guns do most of the pinning.", steps: steps(right, false) });
  if (spare.length) out.push({ units: spare, right, forward: -215, why: "One platoon back in case they come at us.", steps: [{ when: "start", do: "move", right, forward: -132 }, { when: "we_waver", do: "assault", note: "throw them back" }] });
  if (h.tanks.length) out.push({ units: h.tanks, right, forward: -240, why: "Their guns keep heads down across the field.", steps: steps(right, false) });
  if (h.antitank.length) out.push({ units: h.antitank, right: right + 12, forward: -238, why: "Waiting for any armor that shows itself.", steps: steps(right + 12, false) });
  if (h.cars.length) out.push({ units: h.cars, right: right - 60, forward: -240, why: "Another few guns on the hedge.", steps: steps(right - 60, false) });
  if (h.snipers.length) out.push({ units: h.snipers, right: right - 130, forward: -190, why: "Officers and gunners first.", steps: steps(right - 130, false) });
  if (h.scouts.length) out.push({ units: h.scouts, right: right + 130, forward: -190, why: "Somebody has to look before we all go.", steps: [{ when: "start", do: "move", right: right + 130, forward: -52, note: "see what's over there" }] });
  if (h.engineers.length) out.push({ units: h.engineers, right, forward: -235, why: "Ready with their charges if the hedge has to be opened.", steps: [{ when: "start", do: "move", right, forward: -132 }, { when: "enemy_breaks", do: "assault" }] });
  if (h.mortars.length) out.push({ units: h.mortars, right, forward: -234, why: "Back here nobody can see the tubes.", steps: [{ when: "start", do: "support" }] });
  return out;
}
