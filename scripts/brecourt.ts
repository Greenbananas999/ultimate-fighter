/**
 * A check against a real fight: Brécourt Manor, 6 June 1944. About 23 American paratroopers took four howitzers
 * held by about 60 Germans, losing 4 killed and 2 wounded against 20 killed and 12 captured.
 * https://en.wikipedia.org/wiki/Br%C3%A9court_Manor_Assault
 * The ground is a rough sketch, not a survey. Usage: npx tsx scripts/brecourt.ts [runs]
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CompanySchema, strength, type Company } from "../src/data/companies";
import { simulateFirefight } from "../src/sim/modern/firefight";
import type { FireField, LineStyle } from "../src/sim/modern/ground";
import type { FirePlan, FStep } from "../src/sim/modern/orders";

const runs = Number(process.argv[2] ?? 40);
const load = (id: string) => CompanySchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "..", "data", "companies", `${id}.json`), "utf8")));
const us = load("us-rifle-1944"), de = load("german-grenadier-1944");
const man = (role: string, gun: string, count: number, team: 0 | 1, leader = false, grenades = 3) => ({ role, gun, count, team, leader, grenades });

// Picked volunteers with submachine guns and plenty of grenades, plus two machine gun teams.
const easy: Company = {
  ...us, name: "Easy Company assault group", guns: { ...us.guns, thompson: { ...de.guns.mp40, name: "Thompson" } },
  stats: { training: 80, nerve: 85, fieldcraft: 75 }, captain: { ...us.captain, leadership: 85, tactics: 85 },
  squads: {
    assault: [man("Leader", "thompson", 1, 1, true, 4), man("Rifleman", "m1", 3, 0, false, 4), man("Rifleman", "m1", 3, 1, false, 4)],
    gun: [man("Gunner", "m1919", 1, 0, true), man("Crew", "m1", 2, 0)],
    more: [man("Leader", "thompson", 1, 1, true, 4), man("Rifleman", "m1", 2, 1, false, 4)],
  },
  units: [
    { name: "Assault group", kind: "rifle", platoon: 1, squad: "assault" }, { name: "Second group", kind: "rifle", platoon: 1, squad: "assault" },
    { name: "Machine gun 1", kind: "mg", platoon: 0, squad: "gun" }, { name: "Machine gun 2", kind: "mg", platoon: 0, squad: "gun" },
    { name: "Reinforcements", kind: "rifle", platoon: 2, squad: "more" },
  ],
};
// Four gun crews who are artillerymen first, and infantry with machine guns across the field.
const battery: Company = {
  ...de, name: "Battery and its guards", stats: { training: 42, nerve: 42, fieldcraft: 40 },
  squads: { crew: [man("Gun leader", "mp40", 1, 1, true, 1), man("Gunner", "kar98k", 8, 1, false, 1)], guards: [man("Machine gunner", "mg42", 1, 0, true), man("Rifleman", "kar98k", 5, 0)] },
  units: [
    ...[1, 2, 3, 4].map((n) => ({ name: `Gun ${n} crew`, kind: "rifle" as const, platoon: 1, squad: "crew" })),
    ...[1, 2, 3, 4].map((n) => ({ name: `Guards ${n}`, kind: "rifle" as const, platoon: 2, squad: "guards" })),
  ],
};
// The guns stand in a ditch that runs front to back along a hedge, so it can be rolled up from one end.
const line = (style: LineStyle, ax: number, az: number, bx: number, bz: number) => ({ style, ax, az, bx, bz });
const field: FireField = {
  name: "Brécourt Manor", base: { name: "Brécourt", features: [] },
  lines: [line("hedge", -260, -60, 60, -60), line("ditch", 6, -50, 6, 150), line("hedge", 12, -60, 12, 160), line("hedge", 90, -200, 90, 200), line("hedge", -260, 170, 90, 170), line("hedge", -150, -60, -150, 170)],
};
// The Germans look towards -z here, so their "right" is +x and their "forward" is -z.
const hold = (units: number[], right: number, forward: number) => ({ units, right, forward, steps: [{ when: "start" as const, do: "hold" as const }] });
const defence: FirePlan = { name: "Stay with the guns", idea: "", orders: [hold([1], 6, -70), hold([2], 6, -92), hold([3], 6, -114), hold([4], 6, -136), hold([5, 6], -95, -160), hold([7, 8], -135, -100)] };
const step = (when: FStep["when"], what: FStep["do"], right?: number, forward?: number): FStep => ({ when, do: what, right, forward });
const PLANS: Record<string, FirePlan> = {
  "Winters' way (machine guns fire, the rest roll up the ditch from its end)": {
    name: "Roll them up", idea: "", orders: [
      { units: [3, 4], right: 40, forward: -100, steps: [step("start", "support", 40, -62)] },
      { units: [1, 2], right: -10, forward: -110, steps: [step("start", "move", -10, -62), step("arrived", "assault")] },
      { units: [5], right: -10, forward: -140, steps: [step("start", "move", -10, -90), step("flank_in", "assault")] },
    ],
  },
  "Straight across the open field": { name: "Charge", idea: "", orders: [{ units: [1, 2, 5, 3, 4], right: 75, forward: -110, steps: [step("start", "assault")] }] },
};
console.log(`${strength(easy)} Americans against ${strength(battery)} Germans. Really: 4 killed and 2 wounded, against 20 killed and 12 captured.`);
for (const [name, plan] of Object.entries(PLANS)) {
  let wins = 0;
  const sum = [0, 0, 0, 0, 0, 0];
  for (let s = 1; s <= runs; s++) {
    const r = simulateFirefight(easy, battery, s, { field, holder: 1, plans: [plan, defence], surprised: 1 }, false);
    wins += Number(r.winner === 0);
    [r.killed[0], r.wounded[0], r.captured[0], r.killed[1], r.wounded[1], r.captured[1]].forEach((n, i) => (sum[i] += n / runs));
  }
  const [k, w, c, gk, gw, gc] = sum.map((n) => n.toFixed(1));
  console.log(`${name}: won ${wins} of ${runs}\n  Americans ${k} killed, ${w} wounded, ${c} captured · Germans ${gk} killed, ${gw} wounded, ${gc} captured`);
}
