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
});

export const RegimentSchema = z.object({
  type: z.enum(["infantry", "spear", "cavalry", "archer", "skirmisher", "elephant", "artillery"]),
  name: z.string().min(1),
  count: z.number().int().positive(),
  attack: stat,
  defense: stat,
  charge: stat,
  speed: stat,
  morale: stat,
  ranged: z
    .object({ range: z.number().positive(), damage: stat, ammo: z.number().int().nonnegative() })
    .nullable(),
});

export const ArmySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes"),
  name: z.string().min(1),
  general: z.object({ name: z.string().min(1), leadership: stat, tactics: stat }),
  era: z.string().min(1),
  regiments: z.array(RegimentSchema).min(1),
  confidence,
  sources: z.array(z.string()),
  notes: z.string(),
});

export type Weapon = z.infer<typeof WeaponSchema>;
export type Warrior = z.infer<typeof WarriorSchema>;
export type Regiment = z.infer<typeof RegimentSchema>;
export type Army = z.infer<typeof ArmySchema>;
