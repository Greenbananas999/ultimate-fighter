// Win-rate table for every pair of warriors. Usage: npx tsx scripts/matrix.ts [runs]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { WarriorSchema } from "../src/data/schemas";
import { runBatch } from "../src/sim/batch";
import { DEFAULT_SLIDERS } from "../src/sim/sliders";

const dir = join(import.meta.dirname, "..", "data", "warriors");
const ws = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => WarriorSchema.parse(JSON.parse(readFileSync(join(dir, f), "utf8"))));
const runs = Number(process.argv[2] ?? 1000);
for (let i = 0; i < ws.length; i++)
  for (let j = i + 1; j < ws.length; j++) {
    const s = runBatch(ws[i], ws[j], DEFAULT_SLIDERS, runs, 999);
    const top = (k: Record<string, number>) => Object.entries(k).sort((x, y) => y[1] - x[1]).map(([w, n]) => `${w.split(" (")[0]}:${n}`).join(" ");
    console.log(`${ws[i].name.padEnd(18)} ${((s.wins[0] / runs) * 100).toFixed(0).padStart(3)}% – ${((s.wins[1] / runs) * 100).toFixed(0).padStart(3)}% ${ws[j].name.padEnd(18)} avg ${s.avgDuration.toFixed(0)}s  [${top(s.killsByWeapon[0])}] [${top(s.killsByWeapon[1])}]`);
  }
