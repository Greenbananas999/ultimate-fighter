// How close is the simulator to real battles? Runs many battles and sets the results beside the historical record.
// Usage: npm run history [-- runs]      (add part/parts, e.g. "20 1/4", to split the work over several processes)
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ArmySchema, type Army } from "../src/data/schemas";
import { STATE_CODES, SNAP_FIELDS, simulateBattle } from "../src/sim/battle";
import { BATTLE_TICK } from "../src/sim/balance";
import { planned } from "../src/sim/battleBatch";
import type { SkyChoice } from "../src/sim/weather";

const runs = Number(process.argv[2] ?? 6);
const [part, parts] = (process.argv[3] ?? "1/1").split("/").map(Number);
const dir = join(import.meta.dirname, "..", "data", "armies");
const armies: Record<string, Army> = Object.fromEntries(readdirSync(dir).map((f) => [f.slice(0, -5), ArmySchema.parse(JSON.parse(readFileSync(join(dir, f), "utf8")))]));
const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);

const ANCIENT = ["alexander-macedon", "caesar-rome", "hannibal-carthage", "genghis-mongols"];
const DAY: SkyChoice = { weather: "clear", hour: "morning" };
const pairs: [string, string, string, SkyChoice][] = [
  ["clinton-redcoats", "washington-continentals", "mixed", { weather: "heat", hour: "noon" }], ["hancock-union", "longstreet-confederates", "walls", { weather: "clear", hour: "noon" }],
  ...ANCIENT.flatMap((a, i) => ANCIENT.slice(i + 1).map((b): [string, string, string, SkyChoice] => [a, b, "plain", DAY])),
];
pairs.forEach(([ia, ib, ground, sky], n) => {
  if (n % parts !== part - 1) return;
  const a = armies[ia], b = armies[ib], setup = planned(a, b, ground as "plain", 99, sky);
  const wins = [0, 0], mins: number[] = [], win: number[] = [], lose: number[] = [], winDead: number[] = [], loseDead: number[] = [], run: number[] = [], side: number[][] = [[], []], lull: number[] = [], reliefs: number[] = [];
  const count: Record<string, number> = {}, tally = (k: string, n = 1) => (count[k] = (count[k] ?? 0) + n);
  const lossOf = new Map<string, number[]>();
  for (let k = 0; k < runs; k++) {
    const r = simulateBattle(a, b, 1000 + k * 7717, true, setup(k));
    mins.push(r.duration / 60);
    reliefs.push(r.events.filter((e) => e.kind === "relief").length);
    [0, 1].forEach((s) => side[s].push(r.casualties[s] / r.starting[s]));
    tally(r.ending + (r.winner === null ? " (no winner)" : ""));
    for (const e of r.events) if (["rally", "chase", "loot", "supply", "ambush"].includes(e.kind) || (e.kind === "order" && e.text.startsWith("New orders"))) tally(`~${e.kind}`, 1 / runs);
    if (r.winner !== null) {
      const w = r.winner, l = w ? 0 : 1;
      wins[w]++;
      win.push(r.casualties[w] / r.starting[w]);
      lose.push(r.casualties[l] / r.starting[l]);
      winDead.push(r.dead[w] / r.starting[w]);
      loseDead.push(r.dead[l] / r.starting[l]);
      // Share of the loser's dead who fell after their regiment broke.
      let after = 0, clash = 0, rest = 0;
      const last = r.snapshots.at(-1)!;
      r.regiments.forEach((g, i) => {
        const o = i * SNAP_FIELDS;
        lossOf.set(g.name, [...(lossOf.get(g.name) ?? []), 1 - last[o + 3] / g.start]);
        const broke = r.snapshots.findIndex((x) => STATE_CODES[x[o + 5]] === "routing");
        if (g.side === l && broke >= 0) after += last[o + 13] - r.snapshots[broke][o + 13];
        for (const x of r.snapshots) if (x[o + 12] === 1) clash += BATTLE_TICK; else if (x[o + 12] === 2) rest += BATTLE_TICK;
      });
      run.push(after / Math.max(1, r.dead[l]));
      if (clash + rest) lull.push(rest / (clash + rest));
    }
  }
  console.log(`\n${a.general.name} ${wins[0]} : ${wins[1]} ${b.general.name}  (${runs} battles, ${mean(mins).toFixed(0)} min, from ${Math.min(...mins).toFixed(0)} to ${Math.max(...mins).toFixed(0)})`);
  console.log(`  out of action: winner ${pct(mean(win))}, loser ${pct(mean(lose))} · dead: winner ${pct(mean(winDead))}, loser ${pct(mean(loseDead))} · loser's dead who fell while running ${pct(mean(run))} · face-to-face time spent resting ${pct(mean(lull))} · reliefs ${mean(reliefs).toFixed(1)}`);
  console.log(`  ended: ${Object.entries(count).map(([k, v]) => (k[0] === "~" ? `${k.slice(1)} ${v.toFixed(1)}/battle` : `${k} ${v}`)).join(", ")}`);
  if (ia === "clinton-redcoats") console.log(`  HISTORY (Monmouth 1778): no clear winner after about 9 hours; British lost 3 to 9%, Americans 3 to 4%.   SIM: British ${pct(mean(side[0]))}, Americans ${pct(mean(side[1]))}`);
  else if (ia === "hancock-union") {
    console.log(`  HISTORY (Gettysburg 1863): Union held; these brigades lost 36% (Union) and 41% (Confederate) over two days.   SIM: ${pct(mean(side[0]))} and ${pct(mean(side[1]))}`);
    const real: Record<string, number> = { "Webb's Philadelphia Brigade": 39, "Hall's Brigade": 40, "Harrow's Brigade (1st Minnesota)": 55, "Smyth's Brigade": 31, "Carroll's Brigade": 23, "Willard's New York Brigade": 47, "Irish Brigade": 37, "Cross's Brigade": 38, "Zook's Brigade": 36, "Brooke's Brigade": 45, "Stannard's Vermont Brigade": 18, "Armistead's Brigade": 63, "Garnett's Brigade": 65, "Kemper's Brigade": 43, "Barksdale's Mississippians": 46, "Kershaw's South Carolinians": 30, "Semmes's Georgians": 33, "Wofford's Georgians": 25 };
    console.log("  " + Object.entries(real).map(([k, v]) => `${k.split(" ")[0]} ${v}→${((mean(lossOf.get(k) ?? []) * 100) || 0).toFixed(0)}`).join(", ") + "  (real % lost → sim)");
  } else console.log("  HISTORY (ancient battles in general): winners' dead about 5%, losers' 14% or more; most of the dying happens once a side runs; one to three hours.");
});
