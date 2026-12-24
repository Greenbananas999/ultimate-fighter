import { BattlefieldSchema, type Battlefield } from "./mapSchema";
import { checkIdMatchesFile, parseDataFile, type LoadError } from "./parse";

const files = import.meta.glob("/data/maps/*.json", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/** Every real battlefield in data/maps. Broken files are reported, never fatal. */
export function loadMaps(): { maps: Battlefield[]; errors: LoadError[] } {
  const maps: Battlefield[] = [], errors: LoadError[] = [];
  for (const [file, raw] of Object.entries(files)) {
    const r = parseDataFile<Battlefield>(file, raw, BattlefieldSchema);
    const wrongName = r.ok ? checkIdMatchesFile(file, r.value.id) : null;
    if (!r.ok) errors.push(r.error);
    else if (wrongName) errors.push({ file, problems: [wrongName] });
    else maps.push(r.value);
  }
  return { maps: maps.sort((a, b) => a.name.localeCompare(b.name)), errors };
}
