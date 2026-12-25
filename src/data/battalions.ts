/**
 * Data files for whole battalions: data/battalions/. A battalion names the rifle companies it is made of
 * (from data/companies/), gives each its own captain, and adds the weapons the battalion keeps for itself.
 */
import { z } from "zod";
import { ArtillerySchema, CompanySchema, LeaderSchema, UnitSchema, type Company } from "./companies";

const shape = CompanySchema.shape;
export const BattalionSchema = z.object({
  id: shape.id, name: shape.name, nation: shape.nation, branch: shape.branch, war: shape.war, era: shape.era, grounds: shape.grounds, blurb: shape.blurb,
  commander: LeaderSchema,
  stats: shape.stats,
  /** The rifle companies, in order. Anything in `without` stays behind, for example tanks lent to a company fighting alone. */
  companies: z.array(z.object({ company: z.string().min(1), letter: z.string().min(1).max(4), captain: LeaderSchema, without: z.array(UnitSchema.shape.kind).default([]) })).min(2).max(4),
  /** The battalion's own weapons, squads and units, written the same way as in a company file. */
  trenches: shape.trenches, guns: shape.guns, squads: shape.squads, mortars: shape.mortars, rockets: shape.rockets, launchers: shape.launchers, vehicles: shape.vehicles, fieldGuns: shape.fieldGuns, units: shape.units,
  artillery: ArtillerySchema.optional(),
  /** Men on the real battalion's rolls, including the cooks, clerks and drivers who aren't on the field here. */
  paperStrength: z.number().int().positive(),
  confidence: shape.confidence, sources: shape.sources, notes: shape.notes,
});
export type Battalion = z.infer<typeof BattalionSchema>;

/** Put the battalion together as one big side for the firefight. Throws a readable error if a piece is missing or wrong. */
export function assemble(b: Battalion, companies: Company[]): Company {
  const out = { guns: { ...b.guns }, squads: { ...b.squads }, mortars: { ...b.mortars }, rockets: { ...b.rockets }, launchers: { ...b.launchers }, vehicles: { ...b.vehicles }, fieldGuns: { ...b.fieldGuns } }, units: Company["units"] = [];
  let first: Company | null = null;
  b.companies.forEach((part, k) => {
    const c = companies.find((x) => x.id === part.company);
    if (!c) throw new Error(`companies.${k}: no usable company file called "${part.company}"`);
    first ??= c;
    // Two different companies may both have a squad called "rifle", so everything gets its company's name in front.
    const own = (key: string) => `${c.id}/${key}`;
    for (const kind of ["guns", "mortars", "rockets", "launchers", "vehicles", "fieldGuns"] as const) for (const [key, v] of Object.entries(c[kind])) (out[kind] as Record<string, unknown>)[own(key)] = v;
    for (const [key, men] of Object.entries(c.squads)) out.squads[own(key)] = men.map((m) => ({ ...m, gun: own(m.gun), launcher: m.launcher && own(m.launcher) }));
    for (const u of c.units) if (!part.without.includes(u.kind) && !(u.kind === "carrier" && part.without.includes(c.units.find((o) => o.name === u.carries)!.kind))) units.push({ ...u, carries: u.carries && `${u.carries}, ${part.letter} Company`, name: `${u.name}, ${part.letter} Company`, company: k + 1, squad: own(u.squad), weapon: u.weapon && own(u.weapon), rockets: u.rockets && { ...u.rockets, type: own(u.rockets.type) } });
  });
  const whole = { id: b.id, name: b.name, nation: b.nation, branch: b.branch, war: b.war, era: b.era, grounds: b.grounds, blurb: b.blurb, captain: b.commander, stats: b.stats, ...out, look: first!.look, protection: first!.protection, noQuarter: first!.noQuarter, trenches: b.trenches, confidence: b.confidence, sources: b.sources, notes: b.notes };
  // The same checks as for a company file: every gun, squad and vehicle that is named has to exist.
  const r = CompanySchema.safeParse({ ...whole, units: [...units, ...b.units].map(({ ...u }) => u) });
  if (!r.success) throw new Error(r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  return { ...whole, units: [...units, ...b.units.map((u) => ({ ...u, company: 0 }))], parts: b.companies.map((p) => ({ letter: p.letter, captain: p.captain })), artillery: b.artillery };
}
