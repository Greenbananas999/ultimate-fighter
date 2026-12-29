/** Turns the raw data files into armies and battles. Shared by the app (loader.ts) and the scripts (scripts/data.ts). */
import { z } from "zod";
import { PLACES, type Place } from "../render/arena/places";
import { parsePlan } from "../sim/plan";
import { BattleFileSchema, type BattleFile, type HistoricalBattle } from "./history";
import { BattlefieldSchema, fieldOf, type Battlefield } from "./mapSchema";
import { checkIdMatchesFile, parseDataFile, type LoadError } from "./parse";
import { ArmyFileSchema, FeaturedSchema, GeneralSchema, RegimentSchema, SquadsSchema, TroopsSchema, WarriorSchema, type Army, type FeaturedKind, type General, type Regiment, type Warrior } from "./schemas";

export interface Roster {
  warriors: Warrior[];
  generals: General[];
  armies: Army[];
  battles: HistoricalBattle[];
  maps: Battlefield[];
  /** Ready-made squads for the bracket. */
  squads: Squad[];
  /** Ready-made fights for the window on the home page. */
  featured: Featured[];
  errors: LoadError[];
}
export interface Squad { name: string; men: Warrior[] }
/** `place` null: a random map for every fight. A team may have no name yet (""). */
export interface Featured { id: string; kind: FeaturedKind; title: string; hook: string; place: Place | null; teams: Squad[] }
/** File path to raw text, for each folder of data. */
export type RawFiles = Record<"warriors" | "generals" | "armies" | "battles" | "maps" | "troops" | "squads" | "featured", Record<string, string>>;

export function buildRoster(raw: RawFiles): Roster {
  const errors: LoadError[] = [];
  const read = <T extends { id: string }>(files: Record<string, string>, schema: z.ZodType<T>): { file: string; value: T }[] =>
    Object.entries(files).flatMap(([file, text]) => {
      const r = parseDataFile(file, text, schema);
      const problems = r.ok ? [checkIdMatchesFile(file, r.value.id)].filter((p) => p !== null) : r.error.problems;
      if (problems.length) errors.push({ file, problems });
      return r.ok && !problems.length ? [{ file, value: r.value }] : [];
    });
  /** Keep what could be put together; report the rest. */
  const assemble = <A, B>(items: { file: string; value: A }[], make: (a: A) => B | string[]): B[] =>
    items.flatMap(({ file, value }) => {
      const made = make(value);
      if (!Array.isArray(made)) return [made];
      errors.push({ file, problems: made });
      return [];
    });
  const byName = <T extends { name: string }>(xs: T[]) => xs.sort((a, b) => a.name.localeCompare(b.name));

  const warriors = byName(read<Warrior>(raw.warriors, WarriorSchema as z.ZodType<Warrior>).map((x) => x.value));
  const generals = byName(read<General>(raw.generals, GeneralSchema).map((x) => x.value));
  const armies = byName(assemble(read(raw.armies, ArmyFileSchema), (a): Army | string[] => {
    const general = generals.find((g) => g.id === a.general);
    return general ? { ...a, general: withArmy(general, a.signature) } : [`general: no usable file data/generals/${a.general}.json`];
  }));

  const maps = byName(read<Battlefield>(raw.maps, BattlefieldSchema as z.ZodType<Battlefield>).map((x) => x.value));

  const troops: Record<string, Omit<Regiment, "name" | "count">> = {};
  for (const [file, text] of Object.entries(raw.troops)) {
    const r = parseDataFile(file, text, TroopsSchema);
    if (r.ok) Object.assign(troops, r.value);
    else errors.push(r.error);
  }
  for (const a of armies) for (const r of a.regiments) troops[`${a.id}/${r.name}`] = r;
  const battles = assemble(read<BattleFile>(raw.battles, BattleFileSchema as z.ZodType<BattleFile>), (b) => setUp(b, generals, troops, maps)).sort((a, b) => a.year - b.year);
  const missingFrom = (men: Record<string, number>) => Object.keys(men).filter((id) => !warriors.some((w) => w.id === id));
  const gather = (men: Record<string, number>) => Object.keys(men).flatMap((id) => Array<Warrior>(men[id]).fill(warriors.find((w) => w.id === id)!));
  const squads: Squad[] = [];
  for (const [file, text] of Object.entries(raw.squads)) {
    const r = parseDataFile(file, text, SquadsSchema);
    if (!r.ok) {
      errors.push(r.error);
      continue;
    }
    const problems: string[] = [];
    for (const { name, men } of r.value) {
      const missing = missingFrom(men);
      if (missing.length) problems.push(`"${name}": no usable warrior ${missing.join(", ")}`);
      else squads.push({ name, men: gather(men) });
    }
    if (problems.length) errors.push({ file, problems });
  }
  const featured: Featured[] = [];
  for (const [file, text] of Object.entries(raw.featured)) {
    const r = parseDataFile(file, text, FeaturedSchema);
    if (!r.ok) {
      errors.push(r.error);
      continue;
    }
    const problems: string[] = [];
    for (const { map, teams, ...rest } of r.value) {
      const missing = teams.flatMap((t) => missingFrom(t.men)), place = PLACES.find((p) => p.id === map) ?? null;
      if (missing.length) problems.push(`"${rest.id}": no usable warrior ${missing.join(", ")}`);
      else if (map && !place) problems.push(`"${rest.id}": no map "${map}"`);
      else if (featured.some((f) => f.id === rest.id)) problems.push(`"${rest.id}" is there twice`);
      else featured.push({ ...rest, place, teams: teams.map((t) => ({ name: t.name ?? "", men: gather(t.men) })) });
    }
    if (problems.length) errors.push({ file, problems });
  }
  return { warriors, generals, armies, battles, maps, squads, featured, errors };
}

/** A general who fought differently with this army plans that way, whatever the usual habit. The general's own file is left as it is. */
function withArmy(general: General, signature?: Army["signature"]): General {
  if (!signature || !general.style) return general;
  return { ...general, style: { ...general.style, signature, adapts: undefined }, habits: general.habits && { ...general.habits, plan: undefined } };
}

function setUp(b: BattleFile, generals: General[], troops: Record<string, Omit<Regiment, "name" | "count">>, maps: Battlefield[]): HistoricalBattle | string[] {
  const problems: string[] = [];
  const map = maps.find((m) => m.id === b.map), field = map ? fieldOf(map) : b.field;
  if (!field) problems.push(`map: no usable file data/maps/${b.map}.json`);
  const made = b.sides.map((s, i) => {
    const at = `sides.${i}`, general = generals.find((g) => g.id === s.general);
    if (!general) problems.push(`${at}.general: no usable file data/generals/${s.general}.json`);
    const regiments = s.regiments.flatMap((r, k): Regiment[] => {
      const base = troops[r.like];
      if (!base) {
        problems.push(`${at}.regiments.${k}: "${r.like}" is not in data/troops.json or any army`);
        return [];
      }
      const reg = RegimentSchema.safeParse({ ...base, name: r.name, count: r.count, morale: r.morale ?? base.morale });
      if (!reg.success) problems.push(`${at}.regiments.${k}: ${reg.error.issues[0].message}`);
      return reg.success ? [reg.data] : [];
    });
    const army = { id: `${b.id}-${i}`, name: s.army, general: general!, era: b.date, year: b.year, kin: s.regiments.map((r) => r.like), regiments, confidence: b.confidence, sources: b.sources, notes: b.notes };
    const units = s.orders.orders.flatMap((o) => o.units).sort((p, q) => p - q);
    if (units.length !== s.regiments.length || units.some((u, k) => u !== k + 1)) problems.push(`${at}.orders: every regiment needs to be in exactly one order`);
    const { plan, problem } = parsePlan(s.orders, army);
    if (!plan) problems.push(`${at}.orders: ${problem}`);
    return { army, plan: plan! };
  });
  for (const f of b.record.facts) {
    const c = f.check;
    const who = "who" in c ? c.who : "by" in c ? c.by : [], of = c.kind === "struck-behind" ? 1 - c.side : c.side;
    if (who.some((w) => w > b.sides[of].regiments.length)) problems.push(`record.facts: "${f.text}" names a regiment that doesn't exist`);
  }
  if (problems.length) return problems;
  const { sides: _, map: __, ...rest } = b;
  return { ...rest, field: field!, armies: [made[0].army, made[1].army], real: [made[0].plan, made[1].plan] };
}
