import { ArmySchema, WarriorSchema, type Army, type Warrior } from "./schemas";
import { checkIdMatchesFile, parseDataFile, type LoadError } from "./parse";

// Vite bundles every JSON file as raw text, so a broken file can't crash the build.
const warriorFiles = import.meta.glob("/data/warriors/*.json", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const armyFiles = import.meta.glob("/data/armies/*.json", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export interface Roster {
  warriors: Warrior[];
  armies: Army[];
  errors: LoadError[];
}

function loadAll<T extends { id: string; name: string }>(files: Record<string, string>, schema: Parameters<typeof parseDataFile<T>>[2], errors: LoadError[]): T[] {
  const out: T[] = [];
  for (const [file, raw] of Object.entries(files)) {
    const r = parseDataFile(file, raw, schema);
    if (!r.ok) {
      errors.push(r.error);
      continue;
    }
    const idProblem = checkIdMatchesFile(file, r.value.id);
    if (idProblem) {
      errors.push({ file, problems: [idProblem] });
      continue;
    }
    out.push(r.value);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function loadRoster(): Roster {
  const errors: LoadError[] = [];
  const warriors = loadAll<Warrior>(warriorFiles, WarriorSchema, errors);
  const armies = loadAll<Army>(armyFiles, ArmySchema, errors);
  return { warriors, armies, errors };
}
