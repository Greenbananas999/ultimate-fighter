// Compare battles with and without the generals' built-in plans.
// Usage: npx tsx scripts/plans.ts [runs] [field: plain|hill|river|woods|mixed|random] [part/parts]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ArmySchema, type Army } from "../src/data/schemas";
import { planned, runBattles } from "../src/sim/battleBatch";
import type { FieldChoice } from "../src/sim/field";

const runs = Number(process.argv[2] ?? 20), choice = (process.argv[3] ?? "plain") as FieldChoice;
const [part, parts] = (process.argv[4] ?? "1/1").split("/").map(Number);
const dir = join(import.meta.dirname, "..", "data", "armies");
const armies: Army[] = readdirSync(dir).map((f) => ArmySchema.parse(JSON.parse(readFileSync(join(dir, f), "utf8"))));
let n = 0;
for (let i = 0; i < armies.length; i++)
  for (let j = i + 1; j < armies.length; j++) {
    if (n++ % parts !== part - 1) continue;
    const a = armies[i], b = armies[j];
    const plain = runBattles(a, b, runs, 4242), plan = runBattles(a, b, runs, 4242, undefined, planned(a, b, choice, 4242));
    const show = (o: typeof plain) => `${String(o.wins[0]).padStart(3)}/${String(o.wins[1]).padEnd(3)} draws ${o.draws} ${Math.round(o.avgDuration)}s`.padEnd(26);
    console.log(`${a.id.padEnd(24)} ${b.id.padEnd(24)} no plan ${show(plain)} plans ${show(plan)}`);
  }
