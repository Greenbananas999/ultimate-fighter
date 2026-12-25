/**
 * Data files for Front mode: whole divisions fighting over a region for days.
 *   data/fronts/<id>.json   the battle: places, units, generals, what really happened
 *   data/regions/<id>.json  the map under it, made by scripts/regions/build.py
 */
import { z } from "zod";
import { GROUNDS, WARS } from "./companies";
import { checkIdMatchesFile, parseDataFile, type LoadError } from "./parse";

export type Side = 0 | 1;
const stat = z.number().min(0).max(100);
const spot = z.tuple([z.number(), z.number()]);
/** A place by its id, or latitude and longitude. */
const where = z.union([z.string(), spot]);

/** What a counter is. It decides the symbol on it and how it gets about. */
export const KINDS = ["infantry", "airborne", "mech", "armor", "cavalry", "recon", "airmobile"] as const;
export type UnitKind = (typeof KINDS)[number];

export const FrontUnitSchema = z.object({
  name: z.string().min(1),
  kind: z.enum(KINDS),
  men: z.number().int().positive(),
  tanks: z.number().int().nonnegative().default(0),
  /** How good its tanks are beside a Sherman or T-34, which is 1. */
  worth: z.number().positive().default(1),
  at: where,
  /** Hours after the start that it reaches the map. Left out = there from the beginning. */
  arrives: z.number().nonnegative().optional(),
  quality: stat.optional(),
  nerve: stat.optional(),
  /** Which battalion file stands in for it when one of its clashes is watched as a Firefight. */
  fights: z.string().optional(),
});
const DivisionSchema = z.object({ id: z.string().regex(/^[a-z0-9-]+$/), name: z.string().min(1), /** A few letters for the counter. */ short: z.string().min(1).max(5), quality: stat, nerve: stat, /** Guns and howitzers that fire for this division's units. */ guns: z.number().nonnegative(), units: z.array(FrontUnitSchema).min(1) });

export const TASKS = ["attack", "surround", "hold", "delay", "withdraw", "reserve"] as const;
export type Task = (typeof TASKS)[number];
/** An order to divisions ("28id") or single units ("28id/112th-infantry"). */
export const FrontOrderSchema = z.object({
  who: z.array(z.string()).min(1),
  do: z.enum(TASKS),
  at: z.string().optional(),
  /** hold: the other end of the line. */
  to: z.string().optional(),
  /** attack: where to go once the first place is taken. */
  then: z.string().optional(),
  effort: z.enum(["main", "normal", "probe"]).default("normal"),
  /** Hold to the last man. */
  stand: z.boolean().default(false),
  why: z.string().optional(),
});
export type FrontOrder = z.infer<typeof FrontOrderSchema>;

export const SKIES = ["clear", "cloud", "fog", "rain", "snow", "mud", "heat", "smoke"] as const;
const SideSchema = z.object({
  nation: z.string(), army: z.string(), adjective: z.string(),
  color: z.string(),
  commander: z.object({ name: z.string(), character: z.string(), musings: z.array(z.string()).min(4) }),
  task: z.string(),
  /** What he knows about the enemy before it starts. */
  knows: z.string(),
  /** The enemy isn't expecting it: for so many hours attacks count for this much more. */
  surprise: z.object({ hours: z.number(), factor: z.number() }).optional(),
  /** Where supplies come onto the map, and how much of what is needed really arrives. */
  supply: z.array(z.object({ at: where, rate: z.number().positive() })).min(1),
  /** Cut-off units can be fed by parachute when the sky is clear. */
  airdrop: z.boolean().default(false),
  /** Infantry gets a lift behind its own lines. */
  trucks: z.boolean().default(true),
  fights: z.partialRecord(z.enum(KINDS), z.string()),
  divisions: z.array(DivisionSchema).min(1),
  /** What the real general ordered, by the round it takes effect. Used when no AI is planning. */
  plan: z.array(z.object({ round: z.number().int().nonnegative(), orders: z.array(FrontOrderSchema) })).min(1),
});

export const FrontSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/), name: z.string(), title: z.string(), war: z.enum(WARS), blurb: z.string(),
  start: z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:00$/),
  hours: z.number().int().positive(),
  /** Hours between one set of orders and the next. */
  roundHours: z.number().int().min(6).max(48),
  /** Kilometres across one cell of the hidden grid the units move on. */
  hexKm: z.number().positive(),
  /** Marching speed compared with 1944 on ordinary ground. Desert columns of 1991 went much faster. */
  pace: z.number().positive().default(1),
  /** Units of one side that fit in a cell. */
  stack: z.number().int().positive(),
  region: z.object({ west: z.number(), south: z.number(), east: z.number(), north: z.number(), rivers: z.array(z.object({ name: z.string(), of: z.array(z.string()), big: z.boolean().default(false) })).default([]), minorRoads: z.boolean().default(true) }),
  /** size: 0 = a farm or hill, 1 = village, 2 = small town, 3 = town, 4 = city. worth: points for holding it at the end. */
  places: z.array(z.object({ id: z.string(), name: z.string(), at: spot, size: z.number().int().min(0).max(4), worth: z.number().int().positive().optional() })).min(3),
  /** The front line at the start, and which side holds the ground to the west of it (or, for a line running east to west, `south`). */
  line: z.object({ course: z.array(spot).min(2), west: z.union([z.literal(0), z.literal(1)]).optional(), south: z.union([z.literal(0), z.literal(1)]).optional() }),
  /** Defences dug before the battle: trenches, wire, mines. strength 1 = a proper field position, 3 = years of work. */
  belts: z.array(z.object({ name: z.string(), side: z.union([z.literal(0), z.literal(1)]), strength: z.number().positive().max(4), course: z.array(spot).min(2) })),
  /** From this day on, until the next entry. move = share of normal speed. air = how much each side's aircraft help, 0 to 1. */
  weather: z.array(z.object({ day: z.number().nonnegative(), sky: z.enum(SKIES), move: z.number().positive(), air: z.tuple([z.number(), z.number()]) })).min(1),
  /** The ground a Firefight is fought on, by what the map shows there. */
  grounds: z.object({ open: z.enum(GROUNDS), wood: z.enum(GROUNDS), town: z.enum(GROUNDS), hill: z.enum(GROUNDS) }),
  /** How bloody attacking was compared with 1944: machine guns against men in the open. */
  deadly: z.number().positive(),
  /** How much of the daytime fighting goes on at night. Left out = the usual share. Night sights changed that by 1991. */
  night: z.number().min(0).max(1).optional(),
  /** Hours to get ready for another attack after being thrown back. Winning one takes half as long to follow up. Left out = a night's rest. In 1916 the guns had to be dragged up and the wire cut all over again. */
  regroup: z.number().positive().optional(),
  /** One side has to take ground. It wins with `win` points or more and loses with `lose` or fewer. */
  goal: z.object({ side: z.union([z.literal(0), z.literal(1)]), win: z.number(), lose: z.number(), won: z.string(), lost: z.string(), draw: z.string() }),
  sides: z.tuple([SideSchema, SideSchema]),
  history: z.object({ result: z.string(), /** Who held each place at the end. */ held: z.record(z.string(), z.union([z.literal(0), z.literal(1)])), losses: z.tuple([z.number(), z.number()]) }),
  confidence: z.enum(["low", "medium", "high"]), sources: z.array(z.string()).min(1), notes: z.string().min(1),
}).superRefine((f, ctx) => {
  const bad = (message: string, ...path: (string | number)[]) => ctx.addIssue({ code: "custom", path, message });
  const places = new Set(f.places.map((p) => p.id)), known = (id: unknown) => typeof id !== "string" || places.has(id);
  f.sides.forEach((s, k) => {
    const ids = new Set(s.divisions.flatMap((d) => [d.id, ...d.units.map((u) => unitId(d.id, u.name))]));
    if (ids.size !== s.divisions.length + s.divisions.reduce((n, d) => n + d.units.length, 0)) bad("two units or divisions have the same name", "sides", k);
    s.divisions.forEach((d) => d.units.forEach((u) => {
      if (!known(u.at)) bad(`${d.id}, ${u.name}: no place called "${u.at}"`, "sides", k);
      if (!u.fights && !s.fights[u.kind]) bad(`${d.id}, ${u.name}: "fights" doesn't say who stands in for ${u.kind}`, "sides", k);
    }));
    s.supply.forEach((x) => known(x.at) || bad(`supply: no place called "${x.at}"`, "sides", k));
    s.plan.forEach((p) => p.orders.forEach((o) => {
      for (const w of o.who) if (!ids.has(w)) bad(`round ${p.round}: no unit "${w}"`, "sides", k, "plan");
      for (const at of [o.at, o.to, o.then]) if (!known(at)) bad(`round ${p.round}: no place called "${at}"`, "sides", k, "plan");
    }));
  });
  for (const id of Object.keys(f.history.held)) if (!known(id)) bad(`no place called "${id}"`, "history", "held");
});
export type Front = z.infer<typeof FrontSchema>;
export type FrontUnit = z.infer<typeof FrontUnitSchema>;

export const unitId = (division: string, name: string) => `${division}/${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "")}`;

export const RegionSchema = z.object({
  id: z.string(), km: spot, cols: z.number().int(), rows: z.number().int(),
  heights: z.string(), cover: z.string(),
  rivers: z.array(z.object({ name: z.string(), big: z.boolean(), paths: z.array(z.array(spot)) })),
  roads: z.array(z.object({ big: z.boolean(), path: z.array(spot) })),
  credit: z.string(),
});
/** What the ground is made of, as numbered in the region files. */
export const COVER = { open: 0, wood: 1, town: 2, water: 3, marsh: 4, bare: 5 } as const;
export interface Region extends Omit<z.infer<typeof RegionSchema>, "heights" | "cover"> { heights: Int16Array; cover: Uint8Array }

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export function readRegion(raw: string): Region {
  const r = RegionSchema.parse(JSON.parse(raw)), heights = new Int16Array(bytes(r.heights).buffer), cover = bytes(r.cover);
  if (heights.length !== r.cols * r.rows || cover.length !== r.cols * r.rows) throw new Error("the grid has the wrong size");
  return { ...r, heights, cover };
}

/** All battles whose files are sound. `battalions` are the ids a Firefight can use. */
export function readFronts(files: Record<string, string>, battalions: string[]): { fronts: Front[]; errors: LoadError[] } {
  const fronts: Front[] = [], errors: LoadError[] = [];
  for (const [file, raw] of Object.entries(files)) {
    const r = parseDataFile(file, raw, FrontSchema);
    if (!r.ok) {
      errors.push(r.error);
      continue;
    }
    const wrong = checkIdMatchesFile(file, r.value.id), problems = wrong ? [wrong] : [];
    for (const s of r.value.sides) for (const id of new Set([...Object.values(s.fights), ...s.divisions.flatMap((d) => d.units.flatMap((u) => u.fights ?? []))])) if (!battalions.includes(id)) problems.push(`fights: no usable battalion "${id}"`);
    if (problems.length) errors.push({ file, problems });
    else fronts.push(r.value);
  }
  return { fronts, errors };
}
