// Headless battles in Front mode. Usage: npx tsx scripts/front.ts <id> [runs] [--log] [--map]
import { modern, fronts, region } from "./data";
import { runRound } from "../src/sim/front/round";
import { muster, onMap, type State } from "../src/sim/front/state";
import { standingOrders } from "../src/sim/front/staff";
import { points, verdict } from "../src/sim/front/result";
import { pieces } from "../src/sim/front/line";
import { makeWorld, type World } from "../src/sim/front/world";

const [id, runsArg] = process.argv.slice(2).filter((x) => !x.startsWith("--")), front = fronts.find((f) => f.id === id), log = process.argv.includes("--log"), runs = log ? 1 : Number(runsArg ?? 10);
if (!front) {
  console.log(`Usage: npx tsx scripts/front.ts <battle> [runs] [--log] [--map]\nBattles: ${fronts.map((f) => f.id).join(", ")}`);
  process.exit(1);
}
void modern;
const w = makeWorld(front, region(front.id)), g = front.goal, began = performance.now();
const when = (h: number) => { const d = new Date(`${front.start}:00Z`); d.setUTCHours(d.getUTCHours() + h); return d.toUTCString().slice(5, 11) + " " + String(d.getUTCHours()).padStart(2, "0") + "h"; };

/** The front line in letters: who owns each cell, with units as capitals. */
function draw(w: World, s: State) {
  for (let r = 0; r < w.rows; r++) {
    let line = r % 2 ? " " : "";
    for (let c = 0; c < w.cols; c++) {
      const h = r * w.cols + c, u = s.units.find((x) => onMap(x) && x.hex === h);
      line += (u ? (u.side ? "R" : "B") : w.placeAt[h] >= 0 ? "o" : w.sea[h] ? "~" : s.owner[h] ? "." : " ") + " ";
    }
    console.log(line);
  }
}
let looks = 0, split = 0, lost = 0;
const all: ReturnType<typeof verdict>[] = [];
for (let k = 0; k < runs; k++) {
  let s = muster(w), round = 0;
  while (s.hour < front.hours) {
    const r = runRound(w, s, [standingOrders(w, s, 0, round), standingOrders(w, s, 1, round)], 1000 + k * 7919 + round * 104729);
    if (log) {
      for (const e of r.events.filter((x) => x.big || process.argv.includes("--all"))) console.log(`${when(e.hour)} ${e.side ? "R" : "B"} ${e.text}`);
      console.log(`== ${when(r.to.hour)}  points ${points(w, r.to, g.side)}  lost ${r.to.lost.map(Math.round).join(" / ")}  prisoners ${r.to.captured.map(Math.round).join(" / ")}  tanks ${r.to.wrecked.map(Math.round).join(" / ")}  key: ${r.key ? w.places.reduce((a, b) => (Math.hypot(a.x - w.x[r.key!.hex], a.y - w.y[r.key!.hex]) < Math.hypot(b.x - w.x[r.key!.hex], b.y - w.y[r.key!.hex]) ? a : b)).name + " " + when(r.key.hour) : "none"}`);
      if (process.argv.includes("--map") && (round % 3 === 2 || round === 0)) draw(w, r.to);
    }
    s = r.to;
    looks++;
    split += pieces(w, s);
    lost += s.units.filter((u) => onMap(u) && u.cut).length;
    round++;
  }
  all.push(verdict(w, s));
}
const mean = (f: (v: (typeof all)[number]) => number) => all.reduce((n, v) => n + f(v), 0) / all.length, share = (n: number) => `${Math.round((100 * n) / all.length)}%`;
console.log(`${front.name}: ${runs} battles, ${((performance.now() - began) / runs).toFixed(0)} ms each`);
console.log(`  ${front.sides[0].adjective} wins ${share(all.filter((v) => v.winner === 0).length)}, ${front.sides[1].adjective} wins ${share(all.filter((v) => v.winner === 1).length)}, undecided ${share(all.filter((v) => v.winner === null).length)}`);
console.log(`  ${front.sides[g.side].adjective} points ${mean((v) => v.points).toFixed(1)} of ${all[0].of} (wins at ${g.win}, loses at ${g.lose}; history ${Object.entries(front.history.held).reduce((n, [p, s]) => n + (s === g.side ? (w.places.find((q) => q.id === p)?.worth ?? 0) : 0), 0)})`);
console.log(`  lost ${mean((v) => v.lost[0]).toFixed(0)} / ${mean((v) => v.lost[1]).toFixed(0)} (history ${front.history.losses.join(" / ")}), prisoners ${mean((v) => v.captured[0]).toFixed(0)} / ${mean((v) => v.captured[1]).toFixed(0)}, tanks ${mean((v) => v.wrecked[0]).toFixed(0)} / ${mean((v) => v.wrecked[1]).toFixed(0)}`);
console.log("  " + all[0].places.filter((p) => p.worth).map((p) => { const n = all.filter((v) => v.places.find((q) => q.id === p.id)!.holder === g.side).length; return `${p.name} ${share(n)}${p.really === null ? "" : p.really === g.side ? " (yes)" : " (no)"}`; }).join(", "));
console.log(`  the front: ${(split / looks).toFixed(1)} pieces of ground (2 = one solid line), ${(lost / looks).toFixed(1)} units cut off on average`);
