// Headless test duel. Usage: npx tsx scripts/duel.ts <warrior-id> <warrior-id> [runs]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WarriorSchema } from "../src/data/schemas";
import { runBatch } from "../src/sim/batch";
import { DEFAULT_SLIDERS } from "../src/sim/sliders";

const [idA, idB, runsArg] = process.argv.slice(2);
if (!idA || !idB) {
  console.log("Usage: npx tsx scripts/duel.ts <warrior-id> <warrior-id> [runs]");
  process.exit(1);
}
const load = (id: string) =>
  WarriorSchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "..", "data", "warriors", `${id}.json`), "utf8")));
const a = load(idA);
const b = load(idB);
const runs = Number(runsArg ?? 1000);
const s = runBatch(a, b, DEFAULT_SLIDERS, runs, 12345);

const pct = (n: number) => `${((n / runs) * 100).toFixed(1)}%`;
console.log(`${a.name} vs ${b.name} · ${runs} runs · ${s.ms.toFixed(0)} ms`);
console.log(`  ${a.name}: ${pct(s.wins[0])}   ${b.name}: ${pct(s.wins[1])}   draws: ${pct(s.draws)}`);
console.log(`  avg fight: ${s.avgDuration.toFixed(1)} s`);
for (const side of [0, 1] as const) {
  const name = side ? b.name : a.name;
  const k = Object.entries(s.killsByWeapon[side]).sort((x, y) => y[1] - x[1]).map(([w, n]) => `${w} ${n}`).join(", ");
  console.log(`  ${name} kills: ${k || "none"}`);
}
