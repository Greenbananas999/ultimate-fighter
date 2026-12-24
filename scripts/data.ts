// Reads the data files for the command-line scripts, the same way the app does.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BattlefieldSchema } from "../src/data/mapSchema";
import { checkIdMatchesFile, parseDataFile } from "../src/data/parse";
import { buildRoster, type RawFiles } from "../src/data/roster";
import type { Army } from "../src/data/schemas";

const root = join(import.meta.dirname, "..", "data");
const folder = (name: string) => {
  const dir = join(root, name);
  return Object.fromEntries((existsSync(dir) ? readdirSync(dir) : []).filter((f) => f.endsWith(".json")).map((f) => [`data/${name}/${f}`, readFileSync(join(dir, f), "utf8")]));
};
const raw: RawFiles = {
  warriors: folder("warriors"), generals: folder("generals"), armies: folder("armies"), battles: folder("battles"),
  troops: { "data/troops.json": readFileSync(join(root, "troops.json"), "utf8") },
};
const maps = folder("maps");
export const fileNames = [...Object.values(raw), maps].flatMap((f) => Object.keys(f));
export const roster = buildRoster(raw);
for (const [file, text] of Object.entries(maps)) {
  const r = parseDataFile(file, text, BattlefieldSchema);
  const wrongName = r.ok ? checkIdMatchesFile(file, r.value.id) : null;
  if (!r.ok) roster.errors.push(r.error);
  else if (wrongName) roster.errors.push({ file, problems: [wrongName] });
}

export function findArmy(id: string): Army {
  const army = roster.armies.find((a) => a.id === id);
  if (!army) {
    console.error(`No usable army "${id}". Try: ${roster.armies.map((a) => a.id).join(", ")}`);
    process.exit(1);
  }
  return army;
}
