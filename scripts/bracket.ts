// Headless brackets of ready-made squads. Usage: npx tsx scripts/bracket.ts [8|12|16] [brackets] [runs per match] [--old|--guns]
// Prints the first bracket match by match, then how often the dice went each way against what the odds promised.
import { BRACKET } from "../src/sim/balance";
import { chances, fightWonBy, rollDie, winnerOf } from "../src/sim/bracket/dice";
import { ranked, scoreTeams } from "../src/sim/bracket/seeding";
import { matchesFor, roundName, SIZES, type Size } from "../src/sim/bracket/tree";
import { makeRng } from "../src/sim/rng";
import { DEFAULT_SLIDERS } from "../src/sim/sliders";
import { runSquadBatch } from "../src/sim/squad/batch";
import { roster } from "./data";

const [size = 8, brackets = 1, runs = 100] = process.argv.slice(2).filter((a) => !a.startsWith("--")).map(Number);
if (!SIZES.includes(size as Size)) {
  console.error(`A bracket has ${SIZES.join(", ")} teams.`);
  process.exit(1);
}
const guns = process.argv.includes("--guns"), old = process.argv.includes("--old"), sliders = { ...DEFAULT_SLIDERS };
const pool = roster.squads.filter((s) => (!guns && !old) || s.men.some((w) => w.weapons.some((x) => x.firearm)) === guns), matches = matchesFor(size as Size);
let promised = 0, happened = 0, played = 0, upsets = 0;
for (let b = 0; b < brackets; b++) {
  const rng = makeRng(1000 + b), sides = pool.map((s) => ({ s, k: rng() })).sort((x, y) => x.k - y.k).slice(0, size).map((x) => x.s);
  const order = ranked(scoreTeams({ teams: sides.map((s) => s.men), sliders, seed: b, part: 0, of: 1 })), won: number[] = [];
  matches.forEach((m, i) => {
    const seeds = m.sides.map((e) => ("seed" in e ? e.seed : won[e.match])), [x, y] = seeds.map((s) => sides[order[s]]), setup = { teams: [x.men, y.men] as [typeof x.men, typeof y.men], sliders };
    const sum = runSquadBatch(setup, runs, b * 100 + i), chance = chances(sum), roll = rollDie(b * 7919 + i * 104729), w = winnerOf(chance, roll), low = Math.min(chance, 100 - chance), upset = (w ? 100 - chance : chance) < 50;
    won.push(seeds[w]);
    promised += low;
    happened += upset ? 1 : 0;
    played++;
    if ((w ? 100 - chance : chance) <= BRACKET.UPSET) upsets++;
    const fight = fightWonBy(setup, w, sum.typical[w], i);
    if (fight.winner !== w) throw new Error("The fight to watch doesn't match the dice.");
    if (!b) console.log(`${roundName(m.round, matches).padEnd(15)} (${seeds[0] + 1}) ${x.name} ${chance}% v ${100 - chance}% (${seeds[1] + 1}) ${y.name} · rolled ${roll} → ${[x, y][w].name}${upset ? " (underdog)" : ""}, ${fight.duration.toFixed(0)} s${sum.typical[w] === null ? ", lucky day" : ""}`);
  });
}
console.log(`\n${played} matches. The underdogs should have won ${(promised / 100).toFixed(1)} of them, and won ${happened}. Upsets: ${upsets}.`);
