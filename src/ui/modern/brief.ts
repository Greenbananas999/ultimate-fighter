/** What an AI captain is told before a firefight, from his own side of the field. */
import { menIn, strength, type Company } from "../../data/companies";
import { sizeOf, type FireField } from "../../sim/modern/ground";
import { commandable, frontOf, stanceOf, type Holder } from "../../sim/modern/orders";
import { toOwn } from "../../sim/plan";

const n = Math.round;
function squads(c: Company) {
  return commandable(c).map((i, k) => {
    const u = c.units[i], guns = new Map<string, number>();
    for (const m of c.squads[u.squad]) guns.set(c.guns[m.gun].name, (guns.get(c.guns[m.gun].name) ?? 0) + m.count);
    const v = u.kind === "tank" || u.kind === "car" ? c.vehicles[u.weapon!] : null, piece = u.kind === "gun" ? c.fieldGuns[u.weapon!] : null, ride = c.units.find((o) => o.kind === "carrier" && o.carries === u.name && o.company === u.company), tube = u.kind === "mortar" ? c.mortars[u.weapon!] : null, r = u.rockets;
    if (piece) return `${k + 1}. ${u.name}: ${piece.cannon.name} on wheels, front ${frontOf(u.kind)} wide, ${piece.cannon.piercing} armour-piercing and ${piece.cannon.shells} high explosive shells, ${menIn(c, u.squad)} crew${ride ? `, towed by a ${c.vehicles[ride.weapon!].name}` : ""}`;
    if (v?.cannon) return `${k + 1}. ${u.name}: ${u.kind === "car" ? "armoured car" : "tank"}, front ${frontOf(u.kind)} wide, ${v.cannon.name} with ${v.cannon.shells} high explosive and ${v.cannon.piercing} armour-piercing shells, machine guns, ${v.turret ? "turret" : "no turret, so it turns to aim"}, ${v.breach ? `about ${v.breach} seconds to break through a hedge` : "needs a gate to get through a hedge"}`;
    if (tube) return `${k + 1}. ${u.name}: ${tube.name}, front ${frontOf(u.kind)} wide, ${tube.rounds} bombs, reaches ${tube.minRange} to ${tube.range} m`;
    return `${k + 1}. ${u.name}: ${menIn(c, u.squad)} men, front ${frontOf(u.kind)} wide, ${[...guns].map(([g, q]) => `${q} ${g}`).join(", ")}${r ? `, ${r.men * r.each} ${c.rockets[r.type].name} shots (reach ${c.rockets[r.type].range} m)` : ""}${u.charges ? `, engineers with ${u.charges} explosive charges` : u.kind === "scout" ? ", scouts" : u.kind === "sniper" ? ", sniper team" : ""}${ride ? `, riding in a ${c.vehicles[ride.weapon!].name}` : ""}`;
  }).join("\n");
}
function ground(f: FireField, side: 0 | 1) {
  const p = (x: number, z: number) => { const o = toOwn(side, x, z); return `(${n(o.right)}, ${n(o.forward)})`; };
  const rows = f.lines.filter((l) => Math.hypot(l.bx - l.ax, l.bz - l.az) > 12).map((l) => `${l.style} ${p(l.ax, l.az)} to ${p(l.bx, l.bz)}`);
  const woods = f.base.features.flatMap((w) => (w.kind === "wood" ? [`${w.name}: trees around ${p(w.x, w.z)}, radius ${n(w.r)}`] : []));
  return [...rows, ...woods].join("\n");
}
/** A battalion commander hears about companies, not squads. */
function colonelBrief(companies: [Company, Company], side: 0 | 1, field: FireField, holder: Holder): string {
  const me = companies[side], foe = companies[side ? 0 : 1], stance = stanceOf(side, holder);
  const count = (c: Company, kind: string, company?: number) => c.units.filter((u) => u.kind === kind && (company === undefined || u.company === company)).length;
  const list = (c: Company) => (c.parts ?? [{ letter: "The", captain: c.captain }]).map((p, k) => `${k + 1}. ${p.letter} Company, ${p.captain.name}: ${count(c, "rifle", c.parts ? k + 1 : undefined)} rifle squads, ${count(c, "mg", c.parts ? k + 1 : undefined)} machine gun teams. ${p.captain.character}`).join("\n");
  const own = (c: Company) => `Held by the battalion: ${count(c, "mg", 0)} heavy machine guns, ${count(c, "engineer", 0)} engineer squads, ${count(c, "gun", 0)} anti-tank guns, ${count(c, "sniper", 0)} sniper teams, ${count(c, "car", 0)} armoured cars, ${count(c, "mortar", 0)} heavy mortars, ${count(c, "tank", 0)} tanks or assault guns${c.artillery ? `, and ${c.artillery.guns} ${c.artillery.name} on the radio with ${c.artillery.salvos} salvos` : ""}`;
  return `YOU ARE: ${me.captain.name}, commanding a ${me.name} (${me.era}). ${me.captain.character}

YOUR JOB: ${stance === "defend" ? "Hold this ground. Your men had time to dig in behind the middle hedge." : holder === "nobody" ? "Both battalions are advancing towards each other. Drive the enemy off." : "The enemy is dug in ahead, behind the hedge across the open strip. Drive him out."}

YOUR COMPANIES (${strength(me)} men)
${list(me)}
${own(me)}

THE ENEMY: ${foe.captain.name}, ${foe.name}, ${strength(foe)} men. ${foe.captain.character}
${list(foe)}
${own(foe)}

THE GROUND, as (right, forward) in metres from your point of view, near the middle of the field
${ground({ ...field, lines: field.lines.filter((l) => Math.min(Math.abs(l.az), Math.abs(l.bz)) < 140) }, side)}

The front runs from right -${sizeOf(field).width} to ${sizeOf(field).width}. Hedges hide everything behind them unless a man is right up against them. A company fills about 300 metres of front.`;
}
export function captainBrief(companies: [Company, Company], side: 0 | 1, field: FireField, holder: Holder): string {
  if (companies[side].parts) return colonelBrief(companies, side, field, holder);
  const me = companies[side], foe = companies[side ? 0 : 1], stance = stanceOf(side, holder);
  return `YOU ARE: ${me.captain.name}, commanding a ${me.name} (${me.era}). ${me.captain.character}

YOUR JOB: ${stance === "defend" ? "Hold this ground. You had time to dig in. Form up no further forward than -48." : holder === "nobody" ? "Both companies are advancing towards each other. Drive the enemy off. Form up around forward -205." : "The enemy is dug in ahead, probably along the hedges around forward 48. Drive him out. Form up around forward -205."}

YOUR SQUADS (${strength(me)} men with headquarters, which follow by themselves)
${squads(me)}

THE ENEMY: ${foe.captain.name}, ${foe.name}, ${strength(foe)} men. ${foe.captain.character}
${squads(foe)}

THE GROUND, as (right, forward) in metres from your point of view
${ground(field, side)}

The field runs from right -${sizeOf(field).width} to ${sizeOf(field).width} and forward -${sizeOf(field).depth} to ${sizeOf(field).depth}. Hedges hide everything behind them unless a man is right up against them. The open strip between the two middle hedges is about 95 metres across.`;
}
