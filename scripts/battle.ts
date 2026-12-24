// Headless test battles. Usage: npx tsx scripts/battle.ts <army-id> <army-id> [runs] [--log] [--no-plans] [--sky=weather,hour] [--field=plain|hill|river|woods|walls|mixed|random]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ArmySchema } from "../src/data/schemas";
import { simulateBattle } from "../src/sim/battle";
import { planned, runBattles } from "../src/sim/battleBatch";
import type { FieldChoice } from "../src/sim/field";
import type { SkyChoice } from "../src/sim/weather";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const showLog = process.argv.includes("--log");
const [idA, idB, runsArg] = args;
if (!idA || !idB) {
  console.log("Usage: npx tsx scripts/battle.ts <army-id> <army-id> [runs] [--log]");
  process.exit(1);
}
const load = (id: string) => ArmySchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "..", "data", "armies", `${id}.json`), "utf8")));
const a = load(idA), b = load(idB);
const ground = (process.argv.find((x) => x.startsWith("--field="))?.slice(8) ?? "plain") as FieldChoice;
// Weather and hour, such as --sky=heat,noon. Left out: clear weather, and night never falls.
const [weather, hour] = (process.argv.find((x) => x.startsWith("--sky="))?.slice(6) ?? "").split(",");
const sky = weather ? ({ weather, hour: hour ?? "random" } as SkyChoice) : undefined;
// Both generals follow their built-in plans unless you ask for --no-plans.
const setup = process.argv.includes("--no-plans") ? undefined : planned(a, b, ground, 4242, sky);
if (showLog) {
  const r = simulateBattle(a, b, 7, true, setup?.(0));
  for (const e of r.events) console.log(`[${e.t.toFixed(1).padStart(6)}s] ${e.side ? "B" : "A"} ${e.text}`);
  console.log(`ended: ${r.ending}, winner: ${r.winner === null ? "draw" : r.winner ? b.name : a.name} after ${r.duration}s, casualties ${r.casualties.join(" / ")} of ${r.starting.join(" / ")}`);
}
const runs = Number(runsArg ?? 100);
const o = runBattles(a, b, runs, 4242, undefined, setup);
console.log(`${a.name} vs ${b.name} · ${runs} battles · ${o.ms.toFixed(0)} ms`);
console.log(`  ${a.name}: ${o.wins[0]}  ${b.name}: ${o.wins[1]}  draws: ${o.draws}`);
console.log(`  avg length ${o.avgDuration.toFixed(0)} s · avg casualties ${o.avgCasualties.map((c) => Math.round(c)).join(" / ")}`);
