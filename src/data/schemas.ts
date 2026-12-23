import { z } from "zod";

// Shared 0–100 scale used for every stat. Best guesses are fine.
const stat = z.number().min(0).max(100);
const confidence = z.enum(["low", "medium", "high"]);

export const WeaponSchema = z.object({
  name: z.string().min(1),
  range: z.enum(["short", "mid", "long", "special"]),
  damage: stat,
  accuracy: stat,
  speed: stat,
  armorPiercing: stat,
  notes: z.string().optional(),
});

export const XFactorSchema = z.object({
  name: z.string().min(1),
  effect: z.enum(["morale", "attack", "defense", "speed", "stamina", "accuracy"]),
  value: z.number().min(-25).max(25),
});

/**
 * Optional appearance overrides for the 3D duel. Everything here is cosmetic.
 * Leave it out and the look is guessed from origin, armour and weapons (see src/render/duelLook.ts).
 */
export const LookSchema = z
  .object({
    cloth: z.string(),
    trim: z.string(),
    metal: z.string(),
    skin: z.string(),
    hair: z.string(),
    helmet: z.enum(["none", "cap", "crested", "kabuto", "greathelm", "nasal", "furcap", "headdress", "headband"]),
    crest: z.string().nullable(),
    shield: z.enum(["none", "round", "tower", "kite", "oval"]),
    shieldColor: z.string(),
    cape: z.string().nullable(),
    beard: z.boolean(),
    trousers: z.boolean(),
    armor: z.enum(["none", "light", "medium", "heavy"]),
    style: z.enum(["disciplined", "wild", "agile"]),
  })
  .partial();

export const WarriorSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes"),
  name: z.string().min(1),
  era: z.string().min(1),
  origin: z.string().min(1),
  blurb: z.string().min(1),
  stats: z.object({
    strength: stat,
    speed: stat,
    endurance: stat,
    training: stat,
    armor: stat,
    health: stat,
  }),
  weapons: z.array(WeaponSchema).min(1),
  xFactors: z.array(XFactorSchema).default([]),
  confidence,
  sources: z.array(z.string()).min(1, "list at least one source"),
  addedBy: z.string().default("claude"),
  notes: z.string().min(1, "explain how the stats were guessed"),
  look: LookSchema.optional(),
});

/** Gunpowder weapons. Leave `weapon` out for bows, slings and javelins. */
export const FirearmSchema = z.enum(["musket", "rifle", "cannon"]);

const RegimentBase = z.object({
  /** "line" = musket-and-bayonet infantry that fights in long thin lines (1700s to 1860s). */
  type: z.enum(["infantry", "spear", "line", "cavalry", "archer", "skirmisher", "elephant", "artillery"]),
  name: z.string().min(1),
  count: z.number().int().positive(),
  attack: stat,
  defense: stat,
  charge: stat,
  speed: stat,
  morale: stat,
  ranged: z
    .object({ range: z.number().positive(), damage: stat, ammo: z.number().int().nonnegative(), weapon: FirearmSchema.optional() })
    .nullable(),
  /** Parade-ground training for gunpowder troops: faster reloading, holding fire, forming square. Defaults to 50. */
  drill: stat.optional(),
  /** How the unit moves as a body of men. Left out = typical for its type (FORMATION_DEFAULTS in balance.ts). */
  formation: z
    .object({
      /** How smartly it wheels as one block. */
      turning: stat,
      /** How well it splits into smaller blocks to change front. Below 25 it can only move as one piece. */
      flexibility: stat,
      /** How well it keeps its ranks, and how fast it sorts itself out after a scramble. */
      cohesion: stat,
    })
    .optional(),
  /** How the unit stands up to a long fight. Left out = typical for its type (COMBAT_DEFAULTS in balance.ts). */
  combat: z
    .object({
      /** How long the men can fight before they are spent. */
      stamina: stat,
      /** How eagerly they go in: longer clashes and a harder first rush, but they fade when tired. */
      aggression: stat,
      /** How well fresh men take over from tired ones, within the unit and between units. Below 45 whole regiments can't swap. */
      relief: stat,
      /** How much loss they put up with before it shakes them. */
      grit: stat,
      /** What the numbers rest on: this unit's own record, what is known of its people or army, or just its type. */
      basis: z.enum(["unit", "army", "type"]).default("type"),
      /** The evidence, in a sentence. Shown when you hover the unit. */
      record: z.string().optional(),
    })
    .optional(),
});

export const RegimentSchema = RegimentBase.superRefine((r, ctx) => {
  if (r.type === "line" && r.ranged?.weapon !== "musket" && r.ranged?.weapon !== "rifle")
    ctx.addIssue({ code: "custom", path: ["ranged", "weapon"], message: 'line infantry needs a firearm: set ranged.weapon to "musket" or "rifle"' });
});

/** How this general really fought. Feeds the AI general and picks the built-in plan used when no AI is available. */
export const StyleSchema = z.object({
  /** One or two sentences on temperament and habits. */
  character: z.string().min(1),
  /** Real methods, each with the battle it comes from. */
  tactics: z.array(z.string().min(1)).min(1),
  /** The built-in plan closest to his way of fighting (see src/sim/doctrine.ts). */
  signature: z.enum(["hammer", "reserves", "envelop", "feint", "turn-flank", "defend", "sledgehammer"]),
  /** Short thoughts in his voice for the war council screen. */
  musings: z.array(z.string().min(1).max(90)).default([]),
  sources: z.array(z.string()).min(1),
});

export const ArmySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes"),
  name: z.string().min(1),
  general: z.object({ name: z.string().min(1), leadership: stat, tactics: stat, style: StyleSchema.optional() }),
  era: z.string().min(1),
  regiments: z.array(RegimentSchema).min(1),
  confidence,
  sources: z.array(z.string()),
  notes: z.string(),
});

export type Weapon = z.infer<typeof WeaponSchema>;
export type Warrior = z.infer<typeof WarriorSchema>;
export type Firearm = z.infer<typeof FirearmSchema>;
export type Regiment = z.infer<typeof RegimentSchema>;
export type FormationStats = NonNullable<Regiment["formation"]>;
export type CombatStats = Pick<NonNullable<Regiment["combat"]>, "stamina" | "aggression" | "relief" | "grit">;
export type Army = z.infer<typeof ArmySchema>;
export type Style = z.infer<typeof StyleSchema>;
