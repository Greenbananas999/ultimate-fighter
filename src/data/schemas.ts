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
    people: z.enum(["northern", "mediterranean", "neareastern", "african", "eastasian", "steppe", "american"]),
    age: z.number().min(0).max(1),
    build: z.enum(["lean", "average", "strong", "heavy"]),
    skin: z.string(),
    hair: z.string(),
    hairStyle: z.enum(["none", "shaved", "cropped", "short", "long", "tied", "topknot", "braids", "sidebraids", "curly"]),
    beardStyle: z.enum(["none", "stubble", "short", "full", "long", "moustache", "goatee"]),
    beard: z.boolean(),
    paint: z.enum(["none", "woad", "red", "black"]),
    cloth: z.string(),
    trim: z.string(),
    metal: z.string(),
    legCloth: z.string(),
    wrapColor: z.string(),
    bootColor: z.string(),
    clothes: z.enum(["none", "tunic", "robe", "loincloth", "kilt"]),
    sleeves: z.enum(["none", "short", "long"]),
    trousers: z.boolean(),
    torso: z.enum(["none", "muscle", "linen", "banded", "laced", "lacquered", "mail", "scale", "padded", "plate", "pelt", "beast"]),
    arms: z.enum(["bare", "bracers", "metal", "splints", "plate", "wraps", "rings", "tufts"]),
    legs: z.enum(["bare", "trousers", "wraps", "greaves", "splints", "plate", "tufts"]),
    feet: z.enum(["bare", "sandals", "shoes", "boots", "tabi"]),
    helmet: z.enum(["none", "cap", "softcap", "crested", "imperial", "kabuto", "greathelm", "bascinet", "nasal", "furcap", "headdress", "headband"]),
    crest: z.string().nullable(),
    cape: z.string().nullable(),
    necklace: z.string().nullable(),
    shield: z.enum(["none", "round", "roundwood", "tower", "kite", "oval", "feathered", "wicker"]),
    shieldColor: z.string(),
    emblem: z.enum(["none", "cross", "lambda", "wings", "spiral", "steps", "sun"]),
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
export type Army = z.infer<typeof ArmySchema>;
export type Style = z.infer<typeof StyleSchema>;
