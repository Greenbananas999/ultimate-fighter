// Validate every warrior/army/map/company JSON file. Usage: npm run validate [file ...]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CompanySchema } from "../src/data/companies";
import { ArmySchema, WarriorSchema } from "../src/data/schemas";
import { BattlefieldSchema } from "../src/data/mapSchema";
import { checkIdMatchesFile, parseDataFile } from "../src/data/parse";

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const files = args.length
  ? args
  : ["warriors", "armies", "maps", "companies"].flatMap((d) =>
      readdirSync(join(root, "data", d)).filter((f) => f.endsWith(".json")).map((f) => join("data", d, f)),
    );

let bad = 0;
for (const file of files) {
  const schema = file.includes("companies") ? CompanySchema : file.includes("maps") ? BattlefieldSchema : file.includes("armies") ? ArmySchema : WarriorSchema;
  const r = parseDataFile(file, readFileSync(join(root, file), "utf8"), schema as unknown as typeof WarriorSchema);
  const problems = r.ok ? [checkIdMatchesFile(file, r.value.id)].filter((p): p is string => !!p) : r.error.problems;
  if (problems.length) {
    bad++;
    console.log(`✗ ${file}`);
    for (const p of problems) console.log(`    ${p}`);
  } else {
    console.log(`✓ ${file}`);
  }
}
console.log(bad ? `\n${bad} file(s) failed validation.` : `\nAll ${files.length} file(s) valid.`);
process.exit(bad ? 1 : 0);
