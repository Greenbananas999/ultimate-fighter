/**
 * Data files for modern firefights: one rifle company per file in data/companies/.
 * Here the unit is a squad of 9 to 13 men, and every man has his own weapon.
 */
import { z } from "zod";

/** In the order the set-up screen shows them. */
export const WARS = ["World War I", "World War II", "Korean War", "Vietnam War", "Soviet-Afghan War", "Gulf War", "Iraq War"] as const;
export type War = (typeof WARS)[number];
/** Kinds of ground to fight on, see src/sim/modern/places.ts. */
export const GROUNDS = ["bocage", "farmland", "desert", "jungle", "hills", "mountains", "town"] as const;
export type GroundKind = (typeof GROUNDS)[number];
/** What the men wear on their heads. Looks only. */
export const HATS = ["round", "flared", "brodie", "crest", "neckflap", "modern", "cap", "pith", "pakol", "scarf"] as const;

const stat = z.number().min(0).max(100);
const color = z.string().regex(/^#[0-9a-f]{6}$/i, "use a colour like #5b5a3c");

export const GunSchema = z.object({
  name: z.string().min(1),
  /** How it looks and is handled. Only an "mg" needs setting up before it fires well. "scoped" = a sniper's rifle, "flame" = a flamethrower. */
  kind: z.enum(["rifle", "carbine", "smg", "auto", "mg", "pistol", "scoped", "flame"]),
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
  /** Smoke bombs on top of those, to hide an attack. */
  smoke: z.number().int().nonnegative().default(0),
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
  /** Metres from the burst at which men are hit. Left out = the usual for a small rocket; 0 = a solid shot, useless against men. */
  blast: z.number().nonnegative().optional(),
});
/** Throws small grenades further than an arm can: a rifle grenade cup, an M79, or a launcher under a rifle barrel. */
export const LauncherSchema = z.object({
  name: z.string().min(1),
  range: z.number().positive(),
  perMinute: z.number().positive(),
  rounds: z.number().int().positive(),
  blast: z.number().positive(),
});
const CannonSchema = z.object({ name: z.string().min(1), penetration: z.number().positive(), perMinute: z.number().positive(), shells: z.number().int().nonnegative(), piercing: z.number().int().nonnegative(), blast: z.number().positive() });
/** A gun on wheels, towed into place and served by its crew. */
export const FieldGunSchema = z.object({ name: z.string().min(1), model: z.enum(["m1-57", "pak40", "light-at", "recoilless"]), cannon: CannonSchema });
export const VehicleSchema = z.object({
  name: z.string().min(1),
  /** Which 3D model to draw. */
  model: z.enum(["sherman", "stug", "panzer4", "m3", "sdkfz251", "sdkfz251-9", "m8", "sdkfz222", "gmc", "opel", "jeep", "kubelwagen", "t34", "chiha", "m13", "r35", "m48", "abrams", "bmp2", "bmp1", "t72", "t55", "bradley", "mark4", "mark4-female", "a7v", "renault-ft"]),
  /** Without a turret the whole vehicle has to turn to aim. */
  turret: z.boolean(),
  /** Armour in millimetres, counting its slope. */
  armour: z.object({ front: z.number().positive(), side: z.number().positive() }),
  /** Metres per second across fields. */
  speed: z.number().positive(),
  /** Seconds to force a way through a hedgerow bank. Left out = it can't, and has to find a gate. */
  breach: z.number().positive().optional(),
  /** Metres of trench it can drive across. The long rhomboid shape of a 1917 tank was built for exactly this; a lorry or a half-track ditches. */
  crosses: z.number().nonnegative().default(0),
  cannon: CannonSchema.optional(),
  /** Share of rifle and machine gun bullets its sides stop: 1 for a tank, 0 for a truck. */
  bulletproof: z.number().min(0).max(1).default(1),
});

export const ManSchema = z.object({
  role: z.string().min(1),
  gun: z.string().min(1),
  count: z.number().int().positive().default(1),
  /** Team 0 gives covering fire while team 1 moves, then they swap. */
  team: z.union([z.literal(0), z.literal(1)]).default(1),
  leader: z.boolean().default(false),
  grenades: z.number().int().nonnegative().default(2),
  /** A grenade launcher he has besides his gun. */
  launcher: z.string().optional(),
});

export const LeaderSchema = z.object({
  name: z.string().min(1),
  leadership: stat,
  tactics: stat,
  character: z.string().min(1),
  /** The built-in way of attacking and meeting the enemy when no AI is planning. */
  signature: z.enum(["fix-and-flank", "ambush-and-counterattack", "frontal", "over-the-top", "stormtroop"]),
  musings: z.array(z.string().min(1).max(90)).default([]),
});
export type Leader = z.infer<typeof LeaderSchema>;

export const UnitSchema = z.object({
  name: z.string().min(1),
  /** "gun" = a towed anti-tank gun, "car" = an armoured car, "carrier" = a half-track, truck or jeep that brings another unit up. */
  kind: z.enum(["rifle", "mg", "hq", "mortar", "tank", "engineer", "scout", "sniper", "gun", "car", "carrier"]),
  platoon: z.number().int().nonnegative(),
  squad: z.string().min(1),
  /** For a mortar team: which mortar. For anything on wheels or tracks: which vehicle. For a gun crew: which field gun. */
  weapon: z.string().optional(),
  /** For a carrier: the name of the unit that rides in it. */
  carries: z.string().optional(),
  /** Explosive charges an engineer squad has with it, for hedges and strongpoints. */
  charges: z.number().int().positive().optional(),
  /** Anti-tank rockets in this squad: which kind, how many men carry one, and rockets for each. */
  rockets: z.object({ type: z.string(), men: z.number().int().positive(), each: z.number().int().positive() }).optional(),
});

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
  /** Gas shells among them: how wide the cloud is and how deadly, as a share of the usual (1 = the numbers in balance.ts under GAS). Left out = no gas. */
  gas: z.object({ name: z.string().min(1), strength: z.number().positive().max(3).default(1) }).optional(),
  /** A creeping barrage that walks forward ahead of the infantry, instead of shelling one spot. */
  creeping: z.boolean().default(false),
});

/** An army that digs in as a habit brings its own trenches to any fight: see src/sim/modern/trench.ts. */
export const TrenchSchema = z.object({
  /** Belts of barbed wire in front of the fire trench. */
  wire: z.number().int().min(0).max(4),
  /** A second trench behind the first, joined to it by communication trenches. */
  support: z.boolean().default(true),
  /** Seconds this army's men need to cut their way through one belt of enemy wire. */
  cutters: z.number().positive().optional(),
});

/** Kinds that are a vehicle with its crew. */
export const onWheels = (kind: string) => kind === "tank" || kind === "car" || kind === "carrier";

export const CompanySchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes"),
    name: z.string().min(1),
    nation: z.string().min(1),
    /** The kind of troops, such as "Infantry". A company and a battalion of the same nation and branch are offered as two sizes of one unit. */
    branch: z.string().min(1),
    war: z.enum(WARS),
    era: z.string().min(1),
    /** The kinds of ground these men fought on, most typical first. */
    grounds: z.array(z.enum(GROUNDS)).min(1),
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
    launchers: z.record(z.string(), LauncherSchema).default({}),
    vehicles: z.record(z.string(), VehicleSchema).default({}),
    fieldGuns: z.record(z.string(), FieldGunSchema).default({}),
    units: z.array(UnitSchema).min(1),
    /** Guns behind the lines that answer this company's radio when it fights alone. In a battalion the battalion's guns do it. */
    artillery: ArtillerySchema.optional(),
    /** This army digs in wherever it fights, trench, wire and all. Left out = it does not. */
    trenches: TrenchSchema.optional(),
    /** Body armour and the hospital: share of hits a vest stops, and share of the men hit who die. Left out = no vest, and 1944's odds. */
    protection: z.object({ stops: z.number().min(0).max(0.9), killed: z.number().min(0).max(1) }).optional(),
    /** In fights with them hardly anyone was taken prisoner, on either side, so nobody puts his hands up. */
    noQuarter: z.boolean().optional(),
    look: z.object({ cloth: color, trousers: color, helmet: color, gear: color, hat: z.enum(HATS).default("round"), /** Rifle stock. */ stock: color.optional(), /** Body armour worn over the shirt. */ vest: color.optional() }),
    confidence: z.enum(["low", "medium", "high"]),
    sources: z.array(z.string()).min(1, "list at least one source"),
    notes: z.string().min(1),
  })
  .superRefine((c, ctx) => {
    for (const [name, men] of Object.entries(c.squads)) for (const m of men) if (m.launcher && !c.launchers[m.launcher]) ctx.addIssue({ code: "custom", path: ["squads", name], message: `"${m.role}" has "${m.launcher}", which isn't in launchers` });
    for (const [name, men] of Object.entries(c.squads)) for (const m of men) if (!c.guns[m.gun]) ctx.addIssue({ code: "custom", path: ["squads", name], message: `"${m.role}" carries "${m.gun}", which isn't in guns` });
    c.units.forEach((u, i) => {
      if (!c.squads[u.squad]) ctx.addIssue({ code: "custom", path: ["units", i, "squad"], message: `no squad called "${u.squad}"` });
      const from = u.kind === "mortar" ? c.mortars : u.kind === "gun" ? c.fieldGuns : onWheels(u.kind) ? c.vehicles : null;
      if (from && !from[u.weapon ?? ""]) ctx.addIssue({ code: "custom", path: ["units", i, "weapon"], message: `a ${u.kind} needs "weapon" to name one of the company's ${u.kind === "mortar" ? "mortars" : u.kind === "gun" ? "fieldGuns" : "vehicles"}` });
      if ((u.kind === "tank" || u.kind === "car") && c.vehicles[u.weapon ?? ""] && !c.vehicles[u.weapon!].cannon) ctx.addIssue({ code: "custom", path: ["units", i, "weapon"], message: `a ${u.kind} needs a vehicle with a cannon` });
      if (u.kind === "carrier" && !c.units.some((o) => o.name === u.carries && !onWheels(o.kind))) ctx.addIssue({ code: "custom", path: ["units", i, "carries"], message: `no unit on foot called "${u.carries}"` });
      if (u.rockets && !c.rockets[u.rockets.type]) ctx.addIssue({ code: "custom", path: ["units", i, "rockets"], message: `no rocket called "${u.rockets.type}"` });
    });
    if (!c.units.some((u) => u.kind === "rifle")) ctx.addIssue({ code: "custom", path: ["units"], message: "a company needs at least one rifle squad" });
  });

/** One of the companies inside a battalion. Units say which one they belong to by number, from 1; 0 = the battalion itself. */
export interface Part { letter: string; captain: Leader }
/** A side in a firefight: a single company, or a whole battalion put together from several (see battalions.ts). */
export type Company = Omit<z.infer<typeof CompanySchema>, "units"> & { units: (z.infer<typeof UnitSchema> & { company?: number })[]; parts?: Part[] };
export type Artillery = z.infer<typeof ArtillerySchema>;
export type Gun = z.infer<typeof GunSchema>;
export type Mortar = z.infer<typeof MortarSchema>;
export type Launcher = z.infer<typeof LauncherSchema>;
export type Rocket = z.infer<typeof RocketSchema>;
export type FieldGun = z.infer<typeof FieldGunSchema>;
export type Cannon = z.infer<typeof CannonSchema>;
export type Vehicle = z.infer<typeof VehicleSchema>;
export type UnitKind = Company["units"][number]["kind"];

export const menIn = (c: Company, squad: string) => c.squads[squad].reduce((s, m) => s + m.count, 0);
export const strength = (c: Company) => c.units.reduce((s, u) => s + menIn(c, u.squad), 0);

/** Leave behind the half-tracks and trucks of units that aren't coming. */
const withRides = (units: Company["units"]) => units.filter((u) => u.kind !== "carrier" || units.some((o) => o.name === u.carries && o.company === u.company));

/** How much heavy help a company gets: nothing, its mortars, or mortars, anti-tank guns, armoured cars and tanks. */
export type Support = "none" | "mortars" | "tanks";
export function withSupport(c: Company, support: Support): Company {
  return { ...c, artillery: support === "none" ? undefined : c.artillery, units: withRides(c.units.filter((u) => (u.kind === "mortar" ? support !== "none" : u.kind === "tank" || u.kind === "gun" || u.kind === "car" || (u.kind === "carrier" && c.vehicles[u.weapon!].cannon) ? support === "tanks" : true))) };
}

/** The same company cut down to its first platoon with one machine gun team, one mortar and one tank, for a smaller fight. */
export function justOnePlatoon(c: Company): Company {
  const one = (kind: UnitKind) => c.units.find((u) => u.kind === kind), extra = [one("mg"), one("mortar"), one("tank")];
  return { ...c, name: c.name.replace(/company/i, "Platoon"), units: withRides(c.units.filter((u) => u.kind === "carrier" || u.platoon === 1 || extra.includes(u))) };
}
