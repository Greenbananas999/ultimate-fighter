/** From a clash on the war map to a Firefight and back: which battalions meet, on what ground, and what the result means for the battle. */
import { strength, withSupport, type Company } from "../../data/companies";
import type { Side } from "../../data/fronts";
import { UNIT_FIELDS, type Snap, type Watched } from "../../sim/front/round";
import type { Clash, Unit } from "../../sim/front/state";
import { nameSpot, title, type World } from "../../sim/front/world";
import type { FireResult } from "../../sim/modern/firefight";
import type { FireField } from "../../sim/modern/ground";
import { groundFor } from "../../sim/modern/places";

export interface Meeting { sides: [Company, Company]; field: FireField; holder: Side; attacker: Unit; defender: Unit; where: string; clash: Clash }

/** The unit that would send the leading battalion: the one with the most fight left in it. */
export function leaders(units: Unit[], snap: Snap, c: Clash): { attacker: Unit; defender: Unit } {
  const best = (ids: number[]) => units[[...ids].sort((a, b) => fight(b) - fight(a))[0]], fight = (i: number) => snap.units[i * UNIT_FIELDS + 2] * (snap.units[i * UNIT_FIELDS + 4] + 20);
  return { attacker: best(c.attackers), defender: best(c.defenders) };
}

export function meeting(w: World, units: Unit[], snap: Snap, c: Clash, battalions: Company[], seed: number): Meeting {
  const { attacker, defender } = leaders(units, snap, c), made = [attacker, defender].map((u) => battalion(w, u, snap, battalions)), holder = defender.side, sides = (attacker.side === 0 ? made : [made[1], made[0]]) as [Company, Company];
  const g = w.front.grounds, h = c.hex, kind = w.town[h] > 0.4 ? g.town : w.wood[h] > 0.45 ? g.wood : w.rough[h] > 70 ? g.hill : g.open;
  return { sides, field: groundFor(...sides, seed, kind, holder), holder, attacker, defender, where: nameSpot(w, h), clash: c };
}
/** One of the unit's battalions, as worn down as the unit is. */
function battalion(w: World, u: Unit, snap: Snap, battalions: Company[]): Company {
  const at = u.i * UNIT_FIELDS, left = Math.max(0.4, Math.min(1, snap.units[at + 2] / u.men0)), base = battalions.find((b) => b.id === u.fights)!, seen = new Set<string>();
  // Every company keeps its headquarters and a squad in each platoon; beyond that whole squads are missing.
  const units = base.units.filter((x, i) => {
    const key = `${x.company ?? 0}/${x.platoon}/${x.kind}`, first = !seen.has(key);
    seen.add(key);
    return x.kind === "hq" || (x.kind === "rifle" && first) || (i * 0.618034) % 1 < left;
  }).filter((x, _, all) => x.kind !== "carrier" || all.some((o) => o.name === x.carries && o.company === x.company));
  const c = withSupport({ ...base, units }, u.tanks0 && snap.units[at + 3] >= 5 ? "tanks" : "mortars");
  return { ...c, name: `${title(w, u).replace(/,$/, "")}`, stats: { ...c.stats, training: Math.round((c.stats.training + u.quality) / 2), nerve: Math.round(Math.max(20, Math.min(95, snap.units[at + 4]))) } };
}

/** What to tell the battle. It takes hold in the hour after the one on screen. */
export function outcome(m: Meeting, r: FireResult, hour: number): Watched {
  const a = m.attacker.side, d = m.defender.side, lost = (s: Side) => r.killed[s] + r.wounded[s] + r.captured[s];
  return { hour, hex: m.clash.hex, side: m.clash.side, won: r.winner === null ? null : r.winner === a, attacker: m.attacker.i, defender: m.defender.i, lost: [lost(a), lost(d)] };
}
export const menOf = (m: Meeting) => m.sides.map(strength);
