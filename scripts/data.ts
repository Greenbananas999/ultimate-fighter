// Reads the data files for the command-line scripts, the same way the app does.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readModern } from "../src/data/companyLoader";
import { readFronts, readRegion } from "../src/data/fronts";
import { buildRoster, type RawFiles } from "../src/data/roster";
import type { Company } from "../src/data/companies";
import type { Army } from "../src/data/schemas";

const root = join(import.meta.dirname, "..", "data");
const folder = (name: string) => {
  const dir = join(root, name);
  return Object.fromEntries((existsSync(dir) ? readdirSync(dir) : []).filter((f) => f.endsWith(".json")).map((f) => [`data/${name}/${f}`, readFileSync(join(dir, f), "utf8")]));
};
const raw: RawFiles = {
  warriors: folder("warriors"), generals: folder("generals"), armies: folder("armies"), battles: folder("battles"), maps: folder("maps"),
  squads: { "data/squads.json": readFileSync(join(root, "squads.json"), "utf8") },
  featured: { "data/featured.json": readFileSync(join(root, "featured.json"), "utf8") },
  troops: { "data/troops.json": readFileSync(join(root, "troops.json"), "utf8") },
};
// Modern firefights have their own loader in the app.
const companies = folder("companies"), battalions = folder("battalions");
export const modern = readModern(companies, battalions);
const frontFiles = folder("fronts"), readF = readFronts(frontFiles, modern.battalions.map((b) => b.id));
/** Front mode's battles, and the map under each one. */
export const fronts = readF.fronts;
export const region = (id: string) => readRegion(readFileSync(join(root, "regions", `${id}.json`), "utf8"));
export const fileNames = [...Object.values(raw), companies, battalions, frontFiles].flatMap((f) => Object.keys(f));
export const roster = buildRoster(raw);
roster.errors.push(...modern.errors, ...readF.errors);
for (const f of fronts)
  try {
    region(f.id);
  } catch (err) {
    roster.errors.push({ file: `data/fronts/${f.id}.json`, problems: [`its map in data/regions/ can't be used: ${(err as Error).message}`] });
  }

/** A company or battalion by id. */
export function findForce(id: string): Company {
  const all = [...modern.companies, ...modern.battalions], c = all.find((x) => x.id === id);
  if (!c) {
    console.error(`No usable company or battalion "${id}". Try: ${all.map((x) => x.id).join(", ")}`);
    process.exit(1);
  }
  return c;
}

export function findArmy(id: string): Army {
  const army = roster.armies.find((a) => a.id === id);
  if (!army) {
    console.error(`No usable army "${id}". Try: ${roster.armies.map((a) => a.id).join(", ")}`);
    process.exit(1);
  }
  return army;
}
