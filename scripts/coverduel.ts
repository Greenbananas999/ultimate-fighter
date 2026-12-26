// Headless gun duels with cover. Usage: npx tsx scripts/coverduel.ts <id> <id> [runs] [--distance=30] [--town=medieval|hamlet|ww2|iraq] [--map=noman] [--log=<seed>]
//        npx tsx scripts/coverduel.ts all [runs]   every gun fighter against everyone, old rules beside new
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { WarriorSchema, type Warrior } from "../src/data/schemas";
import { simulateCoverDuel } from "../src/sim/cover/fight";
import { simulateOpenDuel } from "../src/sim/duel";
import { DEFAULT_SLIDERS } from "../src/sim/sliders";
import { onMap } from "./onMap";
import type { TownId } from "../src/sim/town/plan";

const dir = join(import.meta.dirname, "..", "data", "warriors");
const load = (id: string) => WarriorSchema.parse(JSON.parse(readFileSync(join(dir, `${id}.json`), "utf8")));
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const flag = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
const sliders = { ...DEFAULT_SLIDERS, ...onMap(flag("map")), ...(flag("distance") && { distance: Number(flag("distance")) }) };
const town = flag("town") as TownId | undefined;
const pct = (n: number, of: number) => `${((100 * n) / of).toFixed(0)}%`.padStart(4);

function tally(a: Warrior, b: Warrior, runs: number) {
  const n = { a: 0, b: 0, draw: 0, time: 0, dash: 0, shots: 0, hits: 0, oldA: 0, oldTime: 0 };
  for (let i = 0; i < runs; i++) {
    const seed = 12345 + i * 7919, r = simulateCoverDuel(a, b, sliders, seed, true, town), o = simulateOpenDuel(a, b, sliders, seed, false);
    if (r.winner === 0) n.a++; else if (r.winner === 1) n.b++; else n.draw++;
    n.time += r.duration;
    n.oldTime += o.duration;
    if (o.winner === 0) n.oldA++;
    const guns = new Set([...a.weapons, ...b.weapons].filter((w) => w.firearm).map((w) => w.name));
    for (const e of r.events) {
      if (e.action === "dash") n.dash++;
      if (e.action === "attack" && guns.has(e.weapon!)) n.shots++;
      if (e.action === "hit" && guns.has(e.weapon!)) n.hits++;
    }
  }
  return n;
}
const row = (a: Warrior, b: Warrior, runs: number) => {
  const n = tally(a, b, runs);
  console.log(`${a.id.padEnd(22)} ${b.id.padEnd(24)} wins ${pct(n.a, runs)} (was ${pct(n.oldA, runs)})  draws ${pct(n.draw, runs)}  ${(n.time / runs).toFixed(1).padStart(5)} s (was ${(n.oldTime / runs).toFixed(1).padStart(4)})  dashes ${(n.dash / runs).toFixed(1)}  shots ${(n.shots / runs).toFixed(1)}  hit ${pct(n.hits, n.shots)}`);
};

if (args[0] === "all") {
  const all = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => load(f.slice(0, -5))), gunmen = all.filter((w) => w.weapons.some((x) => x.firearm));
  for (const g of gunmen) for (const w of all) if (w !== g) row(g, w, Number(args[1] ?? 100));
} else if (args.length < 2) console.log("Usage: npx tsx scripts/coverduel.ts <id> <id> [runs] [--distance=30] [--town=medieval|hamlet|ww2|iraq] [--map=noman] [--log=<seed>]");
else {
  const [a, b] = [load(args[0]), load(args[1])], seed = flag("log");
  if (!seed) row(a, b, Number(args[2] ?? 500));
  else {
    const r = simulateCoverDuel(a, b, sliders, Number(seed), true, town);
    for (const e of r.events) console.log(e.t.toFixed(1).padStart(6), [a, b][e.actor].name.padEnd(26), e.action, e.weapon ?? "", e.part ?? "", e.damage ?? "", e.piece !== undefined ? `(cover ${e.piece})` : "");
    console.log(`winner: ${r.winner === null ? "nobody" : [a, b][r.winner].name} after ${r.duration.toFixed(1)} s`);
  }
}
