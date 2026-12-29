// Re-checks the odds of every ready-made fight on the home page (data/featured.json). Run it after any change to the fighting rules or to a warrior.
// Usage: npm run featured [-- <id> ...]   Marks a fight LOPSIDED when one side wins more than OK of the time.
import { execFile } from "node:child_process";
import { availableParallelism } from "node:os";
import { runBatch } from "../src/sim/batch";
import { chances } from "../src/sim/bracket/dice";
import { isDuel } from "../src/sim/bracket/fights";
import { makeRng } from "../src/sim/rng";
import { DEFAULT_SLIDERS } from "../src/sim/sliders";
import { runSquadBatch } from "../src/sim/squad/batch";
import type { SquadSetup } from "../src/sim/squad/types";
import { mapName, startGap, type Place } from "../src/render/arena/places";
import { DEALT } from "../src/ui/duel/rotation";
import { roster } from "./data";

/** In a hundred. In a bracket, the strongest should not win the title much more than twice as often as an even draw would give. */
const OK = 65, DUEL_RUNS = 2000, SQUAD_RUNS = 400, DRAWS = 20000;
type Teams = SquadSetup["teams"];

/** The first team's chances in a hundred, and the length of a fight in seconds. */
function odds(teams: Teams, place: Place, runs: number, least?: number) {
  const sliders = { ...DEFAULT_SLIDERS, distance: startGap(place), map: mapName(place) };
  if (least === 0) sliders.terrain = place.terrain ?? "open"; // (only a map that was picked decides the kind of ground)
  const s = isDuel(teams) ? runBatch(teams[0][0], teams[1][0], sliders, runs, 4242, undefined, place.town) : runSquadBatch({ teams, sliders }, runs, 4242);
  return { chance: chances(s, least), seconds: s.avgDuration };
}
const asked = process.argv.slice(2), alone = asked.includes("--alone"), only = asked.filter((a) => a !== "--alone"), fights = roster.featured.filter((f) => !only.length || only.includes(f.id));
let lopsided = 0;
/** Works out one fight and prints its line. */
function check({ id, title, place, teams }: (typeof fights)[number]) {
  const names = teams.map((t) => t.name || t.men[0].name);
  if (teams.length === 2) {
    const duel = teams.every((t) => t.men.length === 1), where = place ? [place] : DEALT;
    const all = where.map((p) => odds([teams[0].men, teams[1].men], p, Math.ceil((duel ? DUEL_RUNS : SQUAD_RUNS) / where.length), 0)), mean = (k: "chance" | "seconds") => all.reduce((sum, x) => sum + x[k], 0) / all.length;
    const a = Math.round(mean("chance")), bad = Math.max(a, 100 - a) > OK;
    lopsided += Number(bad);
    console.log(`${bad ? "LOPSIDED" : "ok      "} ${title.padEnd(32)} ${a} to ${100 - a}, ${mean("seconds").toFixed(0)} s (${id})`);
    return;
  }
  // A bracket: everybody against everybody on each map that can be dealt, and then thousands of draws with those odds.
  const beats = teams.map(() => teams.map(() => 50)), titles = teams.map(() => 0), rng = makeRng(1);
  teams.forEach((a, i) => teams.slice(i + 1).forEach((b, k) => {
    const j = i + 1 + k, duel = isDuel([a.men, b.men]), sum = DEALT.reduce((s, p) => s + odds([a.men, b.men], p, duel ? 100 : 30).chance, 0) / DEALT.length;
    beats[i][j] = sum;
    beats[j][i] = 100 - sum;
  }));
  for (let n = 0; n < DRAWS; n++) {
    let left = teams.map((_, i) => ({ i, k: rng() })).sort((a, b) => a.k - b.k).map(({ i }) => i);
    while (left.length > 1) left = left.flatMap((a, i) => (i % 2 ? [] : [rng() * 100 < beats[a][left[i + 1]] ? a : left[i + 1]]));
    titles[left[0]]++;
  }
  const share = titles.map((n, i) => ({ name: names[i], pct: (n / DRAWS) * 100 })).sort((a, b) => b.pct - a.pct), bad = share[0].pct > 225 / teams.length;
  lopsided += Number(bad);
  console.log(`${bad ? "LOPSIDED" : "ok      "} ${title.padEnd(32)} wins the title: ${share.map((s) => `${s.name} ${s.pct.toFixed(0)}%`).join(", ")} (${id})`);
}
if (alone) fights.forEach(check);
else {
  // Several at a time, each in a process of its own: it takes about a third of the time.
  const lines: string[] = [], todo = fights.map((f, i) => ({ f, i })).sort((a, b) => b.f.teams.length - a.f.teams.length);
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
    for (let job; (job = todo.shift()); ) {
      const { f, i } = job;
      lines[i] = await new Promise<string>((done, fail) => execFile(process.execPath, [...process.execArgv, process.argv[1], f.id, "--alone"], (err, out) => (err ? fail(err) : done(out.trimEnd()))));
    }
  }));
  for (const line of lines) console.log(line);
  lopsided = lines.filter((l) => l.startsWith("LOPSIDED")).length;
  console.log(lopsided ? `\n${lopsided} of ${fights.length} need another look: change the teams or the map in data/featured.json.` : `\nAll ${fights.length} are close enough.`);
}
