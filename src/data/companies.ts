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

const ManSchema = z.object({
  role: z.string().min(1),
  gun: z.string().min(1),
  count: z.number().int().positive().default(1),
  /** Team 0 gives covering fire while team 1 moves, then they swap. */
  team: z.union([z.literal(0), z.literal(1)]).default(1),
  leader: z.boolean().default(false),
  grenades: z.number().int().nonnegative().default(2),
});

export const CompanySchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes"),
    name: z.string().min(1),
    nation: z.string().min(1),
    era: z.string().min(1),
    blurb: z.string().min(1),
    captain: z.object({
      name: z.string().min(1),
      leadership: stat,
      tactics: stat,
      character: z.string().min(1),
      /** The built-in way of attacking and meeting the enemy when no AI is planning. */
      signature: z.enum(["fix-and-flank", "ambush-and-counterattack", "frontal"]),
      musings: z.array(z.string().min(1).max(90)).default([]),
    }),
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
    units: z.array(z.object({ name: z.string().min(1), kind: z.enum(["rifle", "mg", "hq"]), platoon: z.number().int().nonnegative(), squad: z.string().min(1) })).min(1),
    look: z.object({ cloth: color, trousers: color, helmet: color, gear: color }),
    confidence: z.enum(["low", "medium", "high"]),
    sources: z.array(z.string()).min(1, "list at least one source"),
    notes: z.string().min(1),
  })
  .superRefine((c, ctx) => {
    for (const [name, men] of Object.entries(c.squads)) for (const m of men) if (!c.guns[m.gun]) ctx.addIssue({ code: "custom", path: ["squads", name], message: `"${m.role}" carries "${m.gun}", which isn't in guns` });
    c.units.forEach((u, i) => {
      if (!c.squads[u.squad]) ctx.addIssue({ code: "custom", path: ["units", i, "squad"], message: `no squad called "${u.squad}"` });
    });
    if (!c.units.some((u) => u.kind === "rifle")) ctx.addIssue({ code: "custom", path: ["units"], message: "a company needs at least one rifle squad" });
  });

export type Company = z.infer<typeof CompanySchema>;
export type Gun = z.infer<typeof GunSchema>;
export type UnitKind = Company["units"][number]["kind"];

export const menIn = (c: Company, squad: string) => c.squads[squad].reduce((s, m) => s + m.count, 0);
export const strength = (c: Company) => c.units.reduce((s, u) => s + menIn(c, u.squad), 0);

/** The same company cut down to its first platoon and one machine gun team, for a smaller fight. */
export function justOnePlatoon(c: Company): Company {
  const gun = c.units.find((u) => u.kind === "mg");
  return { ...c, name: c.name.replace(/company/i, "Platoon"), units: c.units.filter((u) => u.platoon === 1 || u === gun) };
}
