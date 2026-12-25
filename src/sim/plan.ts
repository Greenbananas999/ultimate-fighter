/**
 * What a battle plan looks like, and how it is turned into orders for each regiment.
 * Plans are written from the general's own point of view: "right" is his right hand,
 * "forward" is towards the enemy, and 0,0 is the middle of the field.
 * AI generals and the built-in ones (doctrine.ts) write exactly the same thing.
 */
import { z } from "zod";
import type { Army, Regiment } from "../data/schemas";
import * as B from "./balance";
import { formationFor } from "./formation";

export const WHEN = ["start", "time", "arrived", "enemy_near", "battle_joined", "lines_locked", "enemy_shaken", "we_waver"] as const;
export const DO = ["hold", "move", "attack", "withdraw"] as const;
const TYPES = ["infantry", "spear", "line", "cavalry", "archer", "skirmisher", "elephant", "artillery"] as const;

// AI replies can be slightly off, so small slips are repaired here rather than rejected.
const text = (max: number) => z.string().transform((s) => s.replace(/\s+/g, " ").trim().slice(0, max));
export const StepSchema = z.object({
  /** When this step begins. The step before it lasts until then. */
  when: z.enum(WHEN),
  /** Seconds for "time", distance for "enemy_near". */
  value: z.number().optional().nullable(),
  do: z.enum(DO),
  right: z.number().optional().nullable(),
  forward: z.number().optional().nullable(),
  /** Enemy troop types to go for first. */
  prefer: z.array(z.enum(TYPES)).optional().nullable().catch(null),
  /** Number of one enemy regiment to go for first. */
  target: z.number().int().optional().nullable().catch(null),
  /** A few words of command, shown with the plan and in the battle log. */
  note: text(70).optional().nullable(),
});
export const OrderSchema = z.object({
  /** Regiment numbers (from 1), standing side by side from the general's left to his right. */
  units: z.array(z.number().int()).min(1),
  /** Where the middle of this group forms up. */
  right: z.number(),
  forward: z.number(),
  /** The general's reason for this, in his own words. Shown on the battle plans screen. */
  why: text(200).optional().nullable().catch(null),
  steps: z.array(StepSchema).min(1),
});
export const PlanSchema = z.object({
  name: text(50),
  idea: text(260),
  posture: z.enum(["attack", "defend"]),
  /** How long he fights on when it goes badly (see retreat.ts). */
  stand: z.enum(["careful", "normal", "stubborn"]).optional().nullable().catch(null),
  orders: z.array(OrderSchema).min(1),
});
export type Step = z.infer<typeof StepSchema>;
export type Order = z.infer<typeof OrderSchema>;
export type BattlePlan = z.infer<typeof PlanSchema>;

/** One regiment's orders in field coordinates, ready for the sim. */
export interface RegStep { when: Step["when"]; value: number; do: Step["do"]; x: number | null; z: number | null; prefer: Regiment["type"][]; target: number; note: string }
export interface RegOrders { x: number; z: number; steps: RegStep[]; /** Speaks for its group in the battle log. */ lead: boolean }

/** Turn a general's "right / forward" into field coordinates, and back. Side 0 looks towards +z, so his right hand is -x. */
export const toField = (side: 0 | 1, right: number, forward: number) => (side === 0 ? { x: -right, z: forward } : { x: right, z: -forward });
export const toOwn = (side: 0 | 1, x: number, z: number) => (side === 0 ? { right: -x, forward: z } : { right: x, forward: -z });

const GAP = 10;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Read a plan out of raw JSON. Returns null and the reason if it can't be used. */
export function parsePlan(raw: unknown, army: Army): { plan: BattlePlan | null; problem: string } {
  const r = PlanSchema.safeParse(raw);
  if (!r.success) return { plan: null, problem: r.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const plan = r.data, seen = new Set<number>();
  for (const o of plan.orders) o.units = o.units.filter((u) => u >= 1 && u <= army.regiments.length && !seen.has(u) && seen.add(u));
  plan.orders = plan.orders.filter((o) => o.units.length);
  if (seen.size < army.regiments.length / 2) return { plan: null, problem: `orders cover only ${seen.size} of ${army.regiments.length} regiments` };
  return { plan, problem: "" };
}

/** The plan's orders, plus a reserve made of any regiments he forgot. */
export function allOrders(plan: BattlePlan, army: Army): Order[] {
  const given = new Set(plan.orders.flatMap((o) => o.units));
  const spare = army.regiments.map((_, i) => i + 1).filter((u) => !given.has(u));
  if (!spare.length) return plan.orders;
  return [...plan.orders, { units: spare, right: 0, forward: -330, why: "Something in hand for whatever goes wrong.", steps: [{ when: "start", do: "hold" }, { when: "lines_locked", do: "attack", note: "the reserve goes in" }] }];
}

/** Work out every regiment's starting place and orders. Forgotten regiments form a reserve. */
export function compilePlan(plan: BattlePlan, army: Army, side: 0 | 1): RegOrders[] {
  const size = army.regiments.map((r) => formationFor(r));
  const orders = allOrders(plan, army);

  // Own-frame positions first, so spreading them out is easy.
  const places: { right: number; forward: number; w: number; d: number }[] = [];
  const out: RegOrders[] = [];
  const maxRight = B.FIELD_HALF_WIDTH - 30, maxForward = B.FIELD_HALF_DEPTH - 30;
  for (const o of orders) {
    const total = o.units.reduce((s, u) => s + size[u - 1].width, 0) + GAP * (o.units.length - 1);
    let at = -total / 2;
    o.units.forEach((u, k) => {
      const f = size[u - 1], off = at + f.width / 2;
      at += f.width + GAP;
      places[u - 1] = { right: o.right + off, forward: o.forward, w: f.width, d: f.depth };
      out[u - 1] = {
        x: 0, z: 0, lead: k === 0,
        steps: o.steps.map((s) => {
          const p = s.right == null && s.forward == null ? null : toField(side, clamp((s.right ?? o.right) + off, -maxRight, maxRight), clamp(s.forward ?? o.forward, -maxForward, maxForward));
          return { when: s.when, value: s.value ?? (s.when === "enemy_near" ? 100 : 60), do: s.do, x: p ? p.x : null, z: p ? p.z : null, prefer: s.prefer ?? [], target: s.target ?? -1, note: s.note ?? "" };
        }),
      };
    });
  }
  spreadOut(places);
  // The foot of the first line forms one straight front, and marches to its first position as one too.
  const inLine = firstLine(places, army), first = (i: number) => out[i].steps[0];
  straighten(inLine.map((i) => places[i]));
  const going = inLine.filter((i) => first(i).z !== null && first(i).do !== "attack").map((i) => ({ step: first(i), w: places[i].w, ...toOwn(side, first(i).x!, first(i).z!) }));
  straighten(going);
  for (const g of going) Object.assign(g.step, toField(side, g.right, g.forward));
  places.forEach((p, i) => Object.assign(out[i], toField(side, p.right, p.forward)));
  return out;
}

/** Which regiments are foot with nobody of their own foot in front of them? */
function firstLine(ps: { right: number; forward: number; w: number }[], army: Army): number[] {
  const foot = ps.map((_, i) => i).filter((i) => ["infantry", "spear", "line"].includes(army.regiments[i].type));
  return foot.filter((i) => !foot.some((j) => ps[j].forward > ps[i].forward + 15 && Math.abs(ps[j].right - ps[i].right) < (ps[i].w + ps[j].w) * 0.3));
}

/** The straight line, level or at a slant, that best fits these regiments: gives the "forward" for any "right". Null if there is no line to speak of. */
export function fitLine(ps: { right: number; forward: number; w: number }[]): ((right: number) => number) | null {
  if (ps.length < 2) return null;
  const men = ps.reduce((s, p) => s + p.w, 0), mid = (k: "right" | "forward") => ps.reduce((s, p) => s + p[k] * p.w, 0) / men;
  const r = mid("right"), f = mid("forward");
  const slope = ps.reduce((s, p) => s + p.w * (p.right - r) * (p.forward - f), 0) / Math.max(1, ps.reduce((s, p) => s + p.w * (p.right - r) ** 2, 0));
  return (right) => f + clamp(slope, -B.LINE_SLANT, B.LINE_SLANT) * (right - r);
}
/** Bring regiments that are meant to stand in one line onto it. Any placed well in front or behind are left where the general wants them. */
function straighten(ps: { right: number; forward: number; w: number }[]) {
  const mid = [...ps].sort((a, b) => a.forward - b.forward)[Math.floor(ps.length / 2)]?.forward;
  const line = ps.filter((p) => Math.abs(p.forward - mid) < B.LINE_BAND), at = fitLine(line);
  if (at) for (const p of line) p.forward = at(p.right);
}

/** Nudge overlapping regiments apart and keep everyone inside the army's own deployment zone. */
function spreadOut(ps: { right: number; forward: number; w: number; d: number }[]) {
  const fit = () => {
    for (const p of ps) {
      const edge = Math.max(0, B.FIELD_HALF_WIDTH - 20 - p.w / 2);
      p.right = clamp(p.right, -edge, edge);
      p.forward = clamp(p.forward, -B.DEPLOY_BACK, -B.DEPLOY_FRONT);
    }
  };
  fit();
  for (let round = 0; round < 200; round++) {
    let clash = false;
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        const ox = (a.w + b.w) / 2 + 6 - Math.abs(a.right - b.right), oz = (a.d + b.d) / 2 + 10 - Math.abs(a.forward - b.forward);
        if (ox <= 0.5 || oz <= 0.5) continue;
        clash = true;
        // Slide whichever way is shorter: sideways along the line, or back into a second line.
        if (ox < oz) {
          const s = a.right <= b.right ? 1 : -1;
          a.right -= (s * ox) / 2;
          b.right += (s * ox) / 2;
        } else {
          const s = a.forward <= b.forward ? 1 : -1;
          a.forward -= (s * oz) / 2;
          b.forward += (s * oz) / 2;
        }
      }
    fit();
    if (!clash) return;
  }
}
