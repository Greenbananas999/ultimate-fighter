// The History Lab from the command line.
//   npm run lab                          every real battle: real orders, then each AI general's own plan, marked against history
//   npm run lab -- <battle-id> [runs]    one battle in detail
//   npm run lab -- train <general-id|all> [runs] [--save]   tune a general's habits on his real battles
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describeHabits } from "../src/sim/habits";
import { battlesOf, likeness, plansFor, refight, type Report } from "../src/sim/lab";
import { learned, train } from "../src/sim/train";
import { roster } from "./data";

const save = process.argv.includes("--save");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const pct = (v: number) => `${Math.round(v * 100)}%`;
const show = (r: Report) => `mark ${r.mark.toFixed(0).padStart(3)} · wins ${r.wins.join("/")}${r.draws ? ` draws ${r.draws}` : ""} · lost ${r.losses.map(pct).join(" / ")} · ${r.minutes.toFixed(0)} min`;

if (args[0] === "train") {
  const runs = Number(args[2] ?? 6);
  const who = roster.generals.filter((g) => battlesOf(g.id, roster.battles).length && (args[1] === "all" || g.id === args[1]));
  if (!who.length) console.log(`No general "${args[1]}" with real battles. Try: ${roster.generals.map((g) => g.id).join(", ")}`);
  for (const g of who) {
    const cases = battlesOf(g.id, roster.battles), t = train(cases, runs);
    const mean = (xs: { mark: number }[]) => xs.reduce((s, x) => s + x.mark, 0) / xs.length;
    console.log(`\n${g.name}: ${mean(t.before).toFixed(0)} → ${mean(t.after).toFixed(0)}${t.unseen ? `   (plans for battles he hadn't seen: ${t.unseen.before.toFixed(0)} → ${t.unseen.after.toFixed(0)})` : "   (one battle only: this copies it rather than learning from it)"}`);
    t.before.forEach((b, i) => console.log(`  ${b.id.padEnd(18)} plan ${b.plan.toFixed(0)} → ${t.after[i].plan.toFixed(0)}   battle ${b.battle.toFixed(0)} → ${t.after[i].battle.toFixed(0)}`));
    console.log(`  ${JSON.stringify(t.habits)}`);
    for (const line of describeHabits(t.habits)) console.log(`  - ${line}`);
    if (!learned(t)) console.log(Object.keys(t.habits).length ? "  Not kept: it doesn't help him in battles he hasn't seen." : "  Nothing to change: no habit helps across all his battles.");
    else if (save) {
      const file = join(import.meta.dirname, "..", "data", "generals", `${g.id}.json`);
      const training = { battles: cases.map((c) => c.battle.id), before: Math.round(mean(t.before)), after: Math.round(mean(t.after)), unseenBefore: t.unseen && Math.round(t.unseen.before), unseenAfter: t.unseen && Math.round(t.unseen.after) };
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), habits: t.habits, training }, null, 2) + "\n");
    }
  }
} else {
  const runs = Number(args[1] ?? 6), list = roster.battles.filter((b) => !args[0] || b.id === args[0]);
  if (!list.length) console.log(`No battle "${args[0]}". Try: ${roster.battles.map((b) => b.id).join(", ")}`);
  for (const b of list) {
    const real = refight(b, plansFor(b, "real"), runs), plans = plansFor(b, "own"), own = refight(b, plans, runs);
    const winner = b.record.winner === null ? "nobody" : b.armies[b.record.winner].general.name;
    console.log(`\n${b.name} (${b.date}) · ${b.armies.map((a) => a.general.name).join(" v ")} · won by ${winner} · lost ${b.record.losses.map((l) => l.map(pct).join("-")).join(" / ")} (${b.record.counting})`);
    console.log(`  real orders   ${show(real)}`);
    console.log(`  own plans     ${show(own)}   plan likeness ${[0, 1].map((s) => likeness(b, s as 0, plans[s]).mark.toFixed(0)).join(" / ")}`);
    if (args[0]) b.record.facts.forEach((f, i) => console.log(`    ${pct(real.facts[i]).padStart(4)} ${pct(own.facts[i]).padStart(4)}  ${f.text}`));
  }
}
