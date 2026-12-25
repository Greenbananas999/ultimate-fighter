// Headless firefights. Usage: npx tsx scripts/firefight.ts <company or battalion> <company or battalion> [runs] [--holds=nobody|a|b] [--platoon] [--support=none|mortars|tanks[,none|mortars|tanks]] [--ground=bocage|farmland|desert|jungle|hills|mountains|town] [--log]
import { GROUNDS, justOnePlatoon, strength, withSupport, type GroundKind, type Support } from "../src/data/companies";
import { runFirefights, simulateFirefight, standardPlan } from "../src/sim/modern/firefight";
import { groundFor } from "../src/sim/modern/places";
import type { Holder } from "../src/sim/modern/orders";
import { findForce } from "./data";

const [idA, idB, runsArg] = process.argv.slice(2).filter((x) => !x.startsWith("--"));
if (!idA || !idB) {
  console.log("Usage: npx tsx scripts/firefight.ts <company or battalion> <company or battalion> [runs] [--holds=nobody|a|b] [--platoon] [--support=none|mortars|tanks (or one for each side: tanks,none)] [--log]");
  process.exit(1);
}
const cut = process.argv.includes("--platoon") ? justOnePlatoon : <T>(c: T) => c;
const [helpA, helpB = helpA] = (process.argv.find((x) => x.startsWith("--support="))?.slice(10) ?? "tanks").split(",") as Support[];
const a = cut(withSupport(findForce(idA), helpA)), b = cut(withSupport(findForce(idB), helpB)), runs = Number(runsArg ?? 50);
const holds = process.argv.find((x) => x.startsWith("--holds="))?.slice(8), holder: Holder = holds === "a" ? 0 : holds === "b" ? 1 : "nobody";
const asked = process.argv.find((x) => x.startsWith("--ground="))?.slice(9), kind = GROUNDS.includes(asked as GroundKind) ? (asked as GroundKind) : "auto";
const minutes = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

if (process.argv.includes("--log")) {
  const field = groundFor(a, b, 7, kind, holder);
  const r = simulateFirefight(a, b, 7, { field, holder, plans: [standardPlan(a, 0, holder, field), standardPlan(b, 1, holder, field)] });
  for (const e of r.events) console.log(`${minutes(e.t).padStart(6)} ${e.side ? "B" : "A"} ${e.text}`);
  const side = (s: 0 | 1) => `${r.killed[s]} killed, ${r.wounded[s]} wounded, ${r.captured[s]} captured of ${r.starting[s]}`;
  console.log(`A: ${side(0)}\nB: ${side(1)}\n${r.shots.length} shots or bursts in ${minutes(r.duration)}\n`);
}
const start = performance.now(), o = runFirefights(a, b, holder, runs, 4242, kind);
console.log(`${a.name} (${strength(a)}) v ${b.name} (${strength(b)}), ${holder === "nobody" ? "both attacking" : `${holder ? b.name : a.name} holding`} · ${groundFor(a, b, 1, kind, holder).kind} · ${runs} fights · ${((performance.now() - start) / runs).toFixed(0)} ms each`);
console.log(`  wins ${o.wins.join(" / ")}, undecided ${o.draws} · ${o.minutes.toFixed(1)} minutes · lost ${o.lost.map((n) => n.toFixed(0)).join(" / ")}, of them killed ${o.killed.map((n) => n.toFixed(0)).join(" / ")}`);
