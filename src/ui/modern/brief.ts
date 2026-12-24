/** What an AI captain is told before a firefight, from his own side of the field. */
import { menIn, strength, type Company } from "../../data/companies";
import { FIRE } from "../../sim/balance";
import type { FireField } from "../../sim/modern/ground";
import { commandable, frontOf, stanceOf, type Holder } from "../../sim/modern/orders";
import { toOwn } from "../../sim/plan";

const n = Math.round;
function squads(c: Company) {
  return commandable(c).map((i, k) => {
    const u = c.units[i], guns = new Map<string, number>();
    for (const m of c.squads[u.squad]) guns.set(c.guns[m.gun].name, (guns.get(c.guns[m.gun].name) ?? 0) + m.count);
    const v = u.kind === "tank" ? c.vehicles[u.weapon!] : null, tube = u.kind === "mortar" ? c.mortars[u.weapon!] : null, r = u.rockets;
    if (v) return `${k + 1}. ${u.name}: tank, front ${frontOf(u.kind)} wide, ${v.cannon.name} with ${v.cannon.shells} high explosive and ${v.cannon.piercing} armour-piercing shells, machine guns, ${v.turret ? "turret" : "no turret, so it turns to aim"}, about ${v.breach} seconds to break through a hedge`;
    if (tube) return `${k + 1}. ${u.name}: ${tube.name}, front ${frontOf(u.kind)} wide, ${tube.rounds} bombs, reaches ${tube.minRange} to ${tube.range} m`;
    return `${k + 1}. ${u.name}: ${menIn(c, u.squad)} men, front ${frontOf(u.kind)} wide, ${[...guns].map(([g, q]) => `${q} ${g}`).join(", ")}${r ? `, ${r.men * r.each} ${c.rockets[r.type].name} shots (reach ${c.rockets[r.type].range} m)` : ""}`;
  }).join("\n");
}
function ground(f: FireField, side: 0 | 1) {
  const p = (x: number, z: number) => { const o = toOwn(side, x, z); return `(${n(o.right)}, ${n(o.forward)})`; };
  const rows = f.lines.filter((l) => Math.hypot(l.bx - l.ax, l.bz - l.az) > 12).map((l) => `${l.style} ${p(l.ax, l.az)} to ${p(l.bx, l.bz)}`);
  const woods = f.base.features.flatMap((w) => (w.kind === "wood" ? [`${w.name}: trees around ${p(w.x, w.z)}, radius ${n(w.r)}`] : []));
  return [...rows, ...woods].join("\n");
}
export function captainBrief(companies: [Company, Company], side: 0 | 1, field: FireField, holder: Holder): string {
  const me = companies[side], foe = companies[side ? 0 : 1], stance = stanceOf(side, holder);
  return `YOU ARE: ${me.captain.name}, commanding a ${me.name} (${me.era}). ${me.captain.character}

YOUR JOB: ${stance === "defend" ? "Hold this ground. You had time to dig in. Form up no further forward than -48." : holder === "nobody" ? "Both companies are advancing towards each other. Drive the enemy off. Form up around forward -205." : "The enemy is dug in ahead, probably along the hedges around forward 48. Drive him out. Form up around forward -205."}

YOUR SQUADS (${strength(me)} men with headquarters, which follow by themselves)
${squads(me)}

THE ENEMY: ${foe.captain.name}, ${foe.name}, ${strength(foe)} men. ${foe.captain.character}
${squads(foe)}

THE GROUND, as (right, forward) in metres from your point of view
${ground(field, side)}

The field runs from right -${FIRE.HALF_WIDTH} to ${FIRE.HALF_WIDTH} and forward -${FIRE.HALF_DEPTH} to ${FIRE.HALF_DEPTH}. Hedges hide everything behind them unless a man is right up against them. The open strip between the two middle hedges is about 95 metres across.`;
}
