// Headless squad duels. Usage: npx tsx scripts/squad.ts <id[,id...]> <id[,id...]> [runs] [--log] [--distance=30] [--map=noman] [--no-tactics]
// --map: one of the twelve bigger maps, with its own distance and cover (MAP_COVER in src/sim/balance.ts). Up to five a side; "samurai*5" means five of the same.
// --no-tactics: every man for himself, without musket lines, phalanxes and shield walls, to see what they are worth.
import type { Warrior } from "../src/data/schemas";
import { SQUAD } from "../src/sim/balance";
import { DEFAULT_SLIDERS } from "../src/sim/sliders";
import { runSquadBatch } from "../src/sim/squad/batch";
import { onMap } from "./onMap";
import { roster } from "./data";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--")), flag = (name: string) => process.argv.find((a) => a.startsWith(`--${name}`))?.split("=")[1];
const team = (list = ""): Warrior[] => list.split(",").filter(Boolean).flatMap((x) => {
  const [id, n] = x.split("*"), w = roster.warriors.find((k) => k.id === id);
  if (!w) {
    console.error(`No usable warrior "${id}". Try: ${roster.warriors.map((k) => k.id).join(", ")}`);
    process.exit(1);
  }
  return Array<Warrior>(Number(n ?? 1)).fill(w);
});
const teams: [Warrior[], Warrior[]] = [team(args[0]), team(args[1])];
if (teams.some((t) => !t.length || t.length > SQUAD.MAX_TEAM)) {
  console.error(`Usage: npx tsx scripts/squad.ts <id[,id...]> <id[,id...]> [runs] [--log]   (one to ${SQUAD.MAX_TEAM} a side, "samurai*5" for five of the same)`);
  process.exit(1);
}
const runs = Number(args[2] ?? 300), s = runSquadBatch({ teams, sliders: { ...DEFAULT_SLIDERS, ...onMap(flag("map")), ...(flag("distance") && { distance: Number(flag("distance")) }) }, loose: process.argv.includes("--no-tactics") }, runs, 12345), pct = (n: number) => `${((n / runs) * 100).toFixed(0)}%`;
console.log(`${args[0]} v ${args[1]} · ${runs} runs · ${s.ms.toFixed(0)} ms`);
console.log(`  wins ${pct(s.wins[0])} / ${pct(s.wins[1])}, draws ${pct(s.draws)}, ${s.avgDuration.toFixed(1)} s, left standing ${s.leftStanding.map((n) => n.toFixed(1)).join(" / ")}`);
const men = teams.flat();
s.men.forEach((m, i) => console.log(`  ${i < teams[0].length ? "A" : "B"} ${men[i].name.padEnd(26)} kills ${m.kills.toFixed(2)}  damage ${m.damage.toFixed(0).padStart(3)}  stood ${(m.survived * 100).toFixed(0).padStart(3)}%`));
if (process.argv.includes("--log")) for (const e of s.representative.events) if (e.action !== "attack") console.log(`  ${e.t.toFixed(2).padStart(6)} ${e.actor} ${e.action} ${e.target ?? ""} ${e.weapon ?? ""} ${e.damage ?? ""} ${e.from ?? ""} ${e.piece ?? ""} ${e.tactic ?? ""} ${e.what ?? ""}`);
