/**
 * A captain's plan for a firefight, and how it becomes orders for each squad.
 * As in the older battles, "right" and "forward" are from his own point of view and 0,0 is the middle.
 * AI captains and the built-in ones (captain.ts) write exactly the same thing.
 */
import { z } from "zod";
import type { Company, UnitKind } from "../../data/companies";
import { FIRE } from "../balance";
import { toField } from "../plan";
import { sizeOf, type FireField } from "./ground";

export type Stance = "attack" | "defend";
/** Who holds the ground: nobody (both companies attack), side 0 or side 1. */
export type Holder = "nobody" | 0 | 1;
export const stanceOf = (side: 0 | 1, holder: Holder): Stance => (holder === side ? "defend" : "attack");

export const F_WHEN = ["start", "time", "arrived", "contact", "enemy_pinned", "flank_in", "enemy_breaks", "we_waver"] as const;
export const F_DO = ["hold", "ambush", "move", "support", "assault", "withdraw"] as const;

const text = (max: number) => z.string().transform((s) => s.replace(/\s+/g, " ").trim().slice(0, max));
const FStepSchema = z.object({
  when: z.enum(F_WHEN),
  /** Seconds, for "time". */
  value: z.number().optional().nullable(),
  do: z.enum(F_DO),
  right: z.number().optional().nullable(),
  forward: z.number().optional().nullable(),
  note: text(70).optional().nullable(),
});
const FOrderSchema = z.object({
  units: z.array(z.number().int()).min(1),
  right: z.number(),
  forward: z.number(),
  why: text(200).optional().nullable().catch(null),
  /** In a battalion: the number of the company carrying this out. */
  company: z.number().int().optional(),
  /** Kept back until the colonel sends it in. */
  reserve: z.boolean().optional(),
  steps: z.array(FStepSchema).min(1),
});
const FPlanSchema = z.object({ name: text(50), idea: text(260), orders: z.array(FOrderSchema).min(1) });
export type FStep = z.infer<typeof FStepSchema>;
export type FOrder = z.infer<typeof FOrderSchema>;
export type FirePlan = z.infer<typeof FPlanSchema>;

/** One squad's orders in field coordinates. */
export interface SquadStep { when: FStep["when"]; value: number; do: FStep["do"]; x: number | null; z: number | null; note: string }
export interface SquadOrders { x: number; z: number; lead: boolean; /** Which order in the plan this squad belongs to. */ group: number; /** The company it is working with, or 0. */ company: number; reserve: boolean; steps: SquadStep[] }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Squads and machine gun teams get orders; headquarters just follow their men, and carriers their passengers. They are numbered from 1. */
export const commandable = (c: Company) => c.units.map((u, i) => ({ u, i })).filter(({ u }) => u.kind !== "hq" && u.kind !== "carrier").map(({ i }) => i);

export function parseFirePlan(raw: unknown, c: Company): { plan: FirePlan | null; problem: string } {
  const r = FPlanSchema.safeParse(raw);
  if (!r.success) return { plan: null, problem: r.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const plan = r.data, seen = new Set<number>(), count = commandable(c).length;
  for (const o of plan.orders) o.units = o.units.filter((u) => u >= 1 && u <= count && !seen.has(u) && seen.add(u));
  plan.orders = plan.orders.filter((o) => o.units.length);
  if (seen.size < count / 2) return { plan: null, problem: `orders cover only ${seen.size} of ${count} squads` };
  return { plan, problem: "" };
}

/** The plan's orders, plus a reserve of any squads he forgot. */
export function allFireOrders(plan: FirePlan, c: Company, stance: Stance): FOrder[] {
  const given = new Set(plan.orders.flatMap((o) => o.units));
  const spare = commandable(c).map((_, i) => i + 1).filter((u) => !given.has(u));
  if (!spare.length) return plan.orders;
  return [...plan.orders, { units: spare, right: 0, forward: (stance === "defend" ? -130 : -210) - (c.parts ? 130 : 0), why: "Something in hand for whatever goes wrong.", steps: [{ when: "start", do: "hold" }, { when: "we_waver", do: "assault", note: "the reserve goes in" }] }];
}

/** Metres of front a unit takes up, so squads in one order can stand side by side. */
export const frontOf = (kind: UnitKind) => ({ rifle: 46, engineer: 40, tank: 34, car: 34, scout: 34, gun: 24, sniper: 16 } as Partial<Record<UnitKind, number>>)[kind] ?? 26;

/** Orders for every unit in the company (null for headquarters, who follow along). */
export function compileFirePlan(plan: FirePlan, c: Company, side: 0 | 1, stance: Stance, field: FireField): (SquadOrders | null)[] {
  const ids = commandable(c), out: (SquadOrders | null)[] = c.units.map(() => null);
  const front = stance === "defend" ? -FIRE.DEFEND_START + 4 : -FIRE.ATTACK_START + 40;
  const size = sizeOf(field), maxR = size.width - 25, maxF = size.depth - 10;
  allFireOrders(plan, c, stance).forEach((o, group) => {
    const total = o.units.reduce((s, u) => s + frontOf(c.units[ids[u - 1]].kind), 0);
    let at = -total / 2;
    o.units.forEach((u, k) => {
      const i = ids[u - 1], w = frontOf(c.units[i].kind), off = at + w / 2;
      at += w;
      const start = toField(side, clamp(o.right + off, -maxR, maxR), clamp(o.forward, -maxF, front));
      out[i] = {
        ...start, lead: k === 0, group, company: o.company ?? 0, reserve: !!o.reserve,
        steps: o.steps.map((s) => {
          const p = s.right == null && s.forward == null ? null : toField(side, clamp((s.right ?? o.right) + off, -maxR, maxR), clamp(s.forward ?? o.forward, -maxF, maxF));
          return { when: s.when, value: s.value ?? 60, do: s.do, x: p ? p.x : null, z: p ? p.z : null, note: s.note ?? "" };
        }),
      };
    });
  });
  return out;
}
