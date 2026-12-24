// Headless firefights. Usage: npx tsx scripts/firefight.ts <company> <company> [runs] [--holds=nobody|a|b] [--platoon] [--support=none|mortars|tanks[,none|mortars|tanks]] [--log]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CompanySchema, justOnePlatoon, strength, withSupport, type Support } from "../src/data/companies";
import { builtInFirePlan } from "../src/sim/modern/captain";
import { runFirefights, simulateFirefight } from "../src/sim/modern/firefight";
import { makeBocage } from "../src/sim/modern/ground";
import { stanceOf, type Holder } from "../src/sim/modern/orders";

const [idA, idB, runsArg] = process.argv.slice(2).filter((x) => !x.startsWith("--"));
if (!idA || !idB) {
  console.log("Usage: npx tsx scripts/firefight.ts <company> <company> [runs] [--holds=nobody|a|b] [--platoon] [--support=none|mortars|tanks (or one for each side: tanks,none)] [--log]");
  process.exit(1);
}
const load = (id: string) => CompanySchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "..", "data", "companies", `${id}.json`), "utf8")));
const cut = process.argv.includes("--platoon") ? justOnePlatoon : <T>(c: T) => c;
const [helpA, helpB = helpA] = (process.argv.find((x) => x.startsWith("--support="))?.slice(10) ?? "tanks").split(",") as Support[];
const a = cut(withSupport(load(idA), helpA)), b = cut(withSupport(load(idB), helpB)), runs = Number(runsArg ?? 50);
const holds = process.argv.find((x) => x.startsWith("--holds="))?.slice(8), holder: Holder = holds === "a" ? 0 : holds === "b" ? 1 : "nobody";
const minutes = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

if (process.argv.includes("--log")) {
  const field = makeBocage(7);
  const r = simulateFirefight(a, b, 7, { field, holder, plans: [builtInFirePlan(a, 0, stanceOf(0, holder), field), builtInFirePlan(b, 1, stanceOf(1, holder), field)] });
  for (const e of r.events) console.log(`${minutes(e.t).padStart(6)} ${e.side ? "B" : "A"} ${e.text}`);
  const side = (s: 0 | 1) => `${r.killed[s]} killed, ${r.wounded[s]} wounded, ${r.captured[s]} captured of ${r.starting[s]}`;
  console.log(`A: ${side(0)}\nB: ${side(1)}\n${r.shots.length} shots or bursts in ${minutes(r.duration)}\n`);
}
const start = performance.now(), o = runFirefights(a, b, holder, runs, 4242);
console.log(`${a.name} (${strength(a)}) v ${b.name} (${strength(b)}), ${holder === "nobody" ? "both attacking" : `${holder ? b.name : a.name} holding`} · ${runs} fights · ${((performance.now() - start) / runs).toFixed(0)} ms each`);
console.log(`  wins ${o.wins.join(" / ")}, undecided ${o.draws} · ${o.minutes.toFixed(1)} minutes · lost ${o.lost.map((n) => n.toFixed(0)).join(" / ")}, of them killed ${o.killed.map((n) => n.toFixed(0)).join(" / ")}`);
