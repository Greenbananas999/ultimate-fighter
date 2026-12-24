/**
 * What a historical battle file looks like: the ground, both real armies, what each general really ordered,
 * and what really happened. The real orders use the same format as every other battle plan.
 */
import { z } from "zod";
import type { Field } from "../sim/field";
import { PlanSchema, type BattlePlan } from "../sim/plan";
import type { Army } from "./schemas";

const slug = z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes");
const share = z.number().min(0).max(1);
const range = z.tuple([share, share]);
const side = z.union([z.literal(0), z.literal(1)]);

const FeatureSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hill"), name: z.string(), x: z.number(), z: z.number(), r: z.number().positive(), h: z.number().positive() }),
  z.object({ kind: z.literal("wood"), name: z.string(), x: z.number(), z: z.number(), r: z.number().positive() }),
  z.object({ kind: z.literal("river"), name: z.string(), run: z.enum(["across", "along"]), at: z.number(), bend: z.number(), phase: z.number(), width: z.number().positive(), fords: z.array(z.number()) }),
]);

/** Something the sources say happened, and how to tell whether it happened in a simulated battle. Regiments are numbered from 1. */
export const FactSchema = z.object({
  text: z.string().min(1),
  check: z.discriminatedUnion("kind", [
    /** This side's foot did more of the walking before the lines met. */
    z.object({ kind: z.literal("attacks"), side }),
    /** The first of this side's main regiments to run was one of these. */
    z.object({ kind: z.literal("breaks-first"), side, who: z.array(z.number().int().positive()).min(1) }),
    /** At least half of these ran or were destroyed. */
    z.object({ kind: z.literal("breaks"), side, who: z.array(z.number().int().positive()).min(1) }),
    /** Fewer than half of these ran, were destroyed or left the field. */
    z.object({ kind: z.literal("holds"), side, who: z.array(z.number().int().positive()).min(1) }),
    /** Some of this side's foot was struck in the side or back by one of these enemy regiments. */
    z.object({ kind: z.literal("struck-behind"), side, by: z.array(z.number().int().positive()).min(1) }),
    /** This side's general fell or fled. */
    z.object({ kind: z.literal("general-lost"), side }),
  ]),
});

const SideSchema = z.object({
  general: slug,
  /** Name of the army, such as "Macedonian army". */
  army: z.string().min(1),
  regiments: z
    .array(
      z.object({
        /** Whose stats to use: a troop type from data/troops.json, or "army-id/Regiment name" from data/armies. */
        like: z.string().min(1),
        name: z.string().min(1),
        count: z.number().int().positive(),
        /** For men who were better or worse that day than their kind usually was. */
        morale: z.number().min(0).max(100).optional(),
      }),
    )
    .min(2),
  /** What he really ordered, as well as the sources let us tell. */
  orders: PlanSchema,
});

export const BattleFileSchema = z
  .object({
    id: slug,
    name: z.string().min(1),
    /** For sorting. Years BC are negative. */
    year: z.number().int(),
    date: z.string().min(1),
    place: z.string().min(1),
    /** Names an AI general could recognise the battle by. They are kept out of his briefing. */
    aliases: z.array(z.string()).default([]),
    blurb: z.string().min(1),
    /** The real ground: the id of a map in data/maps. Without one, give a hand-drawn `field` instead. */
    map: slug.optional(),
    field: z.object({ name: z.string(), features: z.array(FeatureSchema) }).optional(),
    sides: z.tuple([SideSchema, SideSchema]),
    record: z.object({
      /** Which side won, or null for no clear winner. */
      winner: side.nullable(),
      /** What the losses below count: "dead" or "out" (killed and wounded). Prisoners taken after the fighting are left out. */
      counting: z.enum(["dead", "out"]),
      /** Lowest and highest believable share of each army lost. */
      losses: z.tuple([range, range]),
      lasted: z.string().min(1),
      story: z.string().min(1),
      facts: z.array(FactSchema).min(1),
    }),
    confidence: z.enum(["low", "medium", "high"]),
    sources: z.array(z.string()).min(1),
    notes: z.string().min(1),
  })
  .refine((b) => !b.map !== !b.field, "give either a map or a field, not both");
export type BattleFile = z.infer<typeof BattleFileSchema>;
export type Fact = z.infer<typeof FactSchema>;

/** A historical battle ready to fight: troop stats and generals filled in. */
export interface HistoricalBattle extends Omit<BattleFile, "sides" | "field" | "map"> {
  field: Field;
  armies: [Army, Army];
  real: [BattlePlan, BattlePlan];
}
