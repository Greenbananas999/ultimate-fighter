/**
 * Data files for modern firefights: one rifle company per file in data/companies/.
 * Here the unit is a squad of 9 to 13 men, and every man has his own weapon.
 */
import { z } from "zod";

const stat = z.number().min(0).max(100);
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "use a colour like #5b5a3c");

export const GunSchema = z.object({
  name: z.string().min(1),
  /** How it looks and is handled. Only an "mg" needs setting up before it fires well. */
  kind: z.enum(["rifle", "carbine", "smg", "auto", "mg", "pistol"]),
  /** Range in metres at which it is still useful against one man. */
  range: z.number().positive(),
  /** Aimed shots (or bursts) per minute in a real fight, far below what the gun can do on paper. */
  perMinute: z.number().positive(),
  /** Rounds used each time. */
  burst: z.number().int().positive(),
  /** Chance of a hit compared with the other guns. */
  accuracy: stat,
  /** How well its fire keeps heads down. */
  pinning: stat,
  /** Rounds carried for it. */
  ammo: z.number().int().positive(),
});

/** Weapons that throw something bigger than a bullet. */
export const MortarSchema = z.object({
  name: z.string().min(1),
  range: z.number().positive(),
  /** Closer than this it can't drop its bombs. */
  minRange: z.number().nonnegative(),
  perMinute: z.number().positive(),
  /** Bombs brought up for each tube. */
  rounds: z.number().int().positive(),
  /** Metres from the burst at which men can still be hit. */
  blast: z.number().positive(),
});
export const RocketSchema = z.object({
  name: z.string().min(1),
  range: z.number().positive(),
  /** Millimetres of armour it goes through. */
  penetration: z.number().positive(),
  /** Seconds to get the next one ready. */
  reload: z.number().positive(),
});
export const VehicleSchema = z.object({
  name: z.string().min(1),
  /** Which 3D model to draw. */
  model: z.enum(["sherman", "stug"]),
  /** Without a turret the whole vehicle has to turn to aim. */
  turret: z.boolean(),
  /** Armour in millimetres, counting its slope. */
  armour: z.object({ front: z.number().positive(), side: z.number().positive() }),
  /** Metres per second across fields. */
  speed: z.number().positive(),
  /** Seconds to force a way through a hedgerow bank. */
  breach: z.number().positive(),
  cannon: z.object({ name: z.string().min(1), penetration: z.number().positive(), perMinute: z.number().positive(), shells: z.number().int().nonnegative(), piercing: z.number().int().nonnegative(), blast: z.number().positive() }),
});

export const ManSchema = z.object({
  role: z.string().min(1),
  gun: z.string().min(1),
  count: z.number().int().positive().default(1),
  /** Team 0 gives covering fire while team 1 moves, then they swap. */
  team: z.union([z.literal(0), z.literal(1)]).default(1),
  leader: z.boolean().default(false),
  grenades: z.number().int().nonnegative().default(2),
});

export const LeaderSchema = z.object({
  name: z.string().min(1),
  leadership: stat,
  tactics: stat,
  character: z.string().min(1),
  /** The built-in way of attacking and meeting the enemy when no AI is planning. */
  signature: z.enum(["fix-and-flank", "ambush-and-counterattack", "frontal"]),
  musings: z.array(z.string().min(1).max(90)).default([]),
});
export type Leader = z.infer<typeof LeaderSchema>;

export const UnitSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(["rifle", "mg", "hq", "mortar", "tank"]),
  platoon: z.number().int().nonnegative(),
  squad: z.string().min(1),
  /** For a mortar team: which mortar. For a tank: which vehicle. */
  weapon: z.string().optional(),
  /** Anti-tank rockets in this squad: which kind, how many men carry one, and rockets for each. */
  rockets: z.object({ type: z.string(), men: z.number().int().positive(), each: z.number().int().positive() }).optional(),
});

export const CompanySchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes"),
    name: z.string().min(1),
    nation: z.string().min(1),
    era: z.string().min(1),
    blurb: z.string().min(1),
    captain: LeaderSchema,
    stats: z.object({
      /** Shooting, reloading, working as a team. */
      training: stat,
      /** How much the men can take before they fall back. */
      nerve: stat,
      /** Hiding, spotting and using the ground. */
      fieldcraft: stat,
    }),
    guns: z.record(z.string(), GunSchema),
    squads: z.record(z.string(), z.array(ManSchema).min(1)),
    /** platoon 0 = belongs to the company, not to a platoon. */
    mortars: z.record(z.string(), MortarSchema).default({}),
    rockets: z.record(z.string(), RocketSchema).default({}),
    vehicles: z.record(z.string(), VehicleSchema).default({}),
    units: z.array(UnitSchema).min(1),
    look: z.object({ cloth: color, trousers: color, helmet: color, gear: color }),
    confidence: z.enum(["low", "medium", "high"]),
    sources: z.array(z.string()).min(1, "list at least one source"),
    notes: z.string().min(1),
  })
  .superRefine((c, ctx) => {
    for (const [name, men] of Object.entries(c.squads)) for (const m of men) if (!c.guns[m.gun]) ctx.addIssue({ code: "custom", path: ["squads", name], message: `"${m.role}" carries "${m.gun}", which isn't in guns` });
    c.units.forEach((u, i) => {
      if (!c.squads[u.squad]) ctx.addIssue({ code: "custom", path: ["units", i, "squad"], message: `no squad called "${u.squad}"` });
      const from = u.kind === "mortar" ? c.mortars : u.kind === "tank" ? c.vehicles : null;
      if (from && !from[u.weapon ?? ""]) ctx.addIssue({ code: "custom", path: ["units", i, "weapon"], message: `a ${u.kind} needs "weapon" to name one of the company's ${u.kind === "tank" ? "vehicles" : "mortars"}` });
      if (u.rockets && !c.rockets[u.rockets.type]) ctx.addIssue({ code: "custom", path: ["units", i, "rockets"], message: `no rocket called "${u.rockets.type}"` });
    });
    if (!c.units.some((u) => u.kind === "rifle")) ctx.addIssue({ code: "custom", path: ["units"], message: "a company needs at least one rifle squad" });
  });

/** One of the companies inside a battalion. Units say which one they belong to by number, from 1; 0 = the battalion itself. */
export interface Part { letter: string; captain: Leader }
/** A side in a firefight: a single company, or a whole battalion put together from several (see battalions.ts). */
export type Company = Omit<z.infer<typeof CompanySchema>, "units"> & { units: (z.infer<typeof UnitSchema> & { company?: number })[]; parts?: Part[]; artillery?: Artillery };
/** Guns miles behind the lines, called up by radio. */
export const ArtillerySchema = z.object({
  name: z.string().min(1),
  /** Guns that fire together, and how many such salvos the battalion may ask for. */
  guns: z.number().int().positive(),
  salvos: z.number().int().positive(),
  /** Seconds from the call to the first shell, and between salvos. */
  delay: z.number().positive(),
  every: z.number().positive(),
  blast: z.number().positive(),
});
export type Artillery = z.infer<typeof ArtillerySchema>;
export type Gun = z.infer<typeof GunSchema>;
export type Mortar = z.infer<typeof MortarSchema>;
export type Rocket = z.infer<typeof RocketSchema>;
export type Vehicle = z.infer<typeof VehicleSchema>;
export type UnitKind = Company["units"][number]["kind"];

export const menIn = (c: Company, squad: string) => c.squads[squad].reduce((s, m) => s + m.count, 0);
export const strength = (c: Company) => c.units.reduce((s, u) => s + menIn(c, u.squad), 0);

/** How much heavy help a company gets: nothing, its mortars, or mortars and tanks. */
export type Support = "none" | "mortars" | "tanks";
export function withSupport(c: Company, support: Support): Company {
  return { ...c, artillery: support === "none" ? undefined : c.artillery, units: c.units.filter((u) => (u.kind === "mortar" ? support !== "none" : u.kind === "tank" ? support === "tanks" : true)) };
}

/** The same company cut down to its first platoon with one machine gun team, one mortar and one tank, for a smaller fight. */
export function justOnePlatoon(c: Company): Company {
  const one = (kind: UnitKind) => c.units.find((u) => u.kind === kind), extra = [one("mg"), one("mortar"), one("tank")];
  return { ...c, name: c.name.replace(/company/i, "Platoon"), units: c.units.filter((u) => u.platoon === 1 || extra.includes(u)) };
}
