/** The tug of war for a cell: how strong each side is there, who gets hurt, and who gives way. */
import type { Side } from "../../data/fronts";
import { FRONT as F } from "../balance";
import type { Rng } from "../rng";
import { isDay, weatherAt, weight, type Clash, type State, type Unit } from "./state";
import { direction, other, type World } from "./world";

/** Guns of the division, shared among its units in action. Low on shells means few guns firing. */
export function gunsFor(w: World, busy: Map<string, number>, u: Unit): number {
  const d = w.front.sides[u.side].divisions.find((x) => x.id === u.division)!;
  return (d.guns / Math.max(1, busy.get(u.division) ?? 1)) * F.GUN * Math.min(1, u.supply / 0.4);
}

export interface Strength { attack: number; defend: number }
export function compare(w: World, s: State, hex: number, attackers: Unit[], defenders: Unit[], busy: Map<string, number>): Strength {
  const side = attackers[0].side, f = w.front, day = isDay(f, s.hour), air = weatherAt(f, s.hour).air, from = new Set(attackers.map((u) => u.hex));
  // Ground he stands on.
  let wet = 0, up = 0;
  for (const h of from) {
    const d = direction(w, h, hex);
    if (d >= 0 && w.river[h * 6 + d]) wet += 1 / from.size;
    if (w.high[hex] - w.high[h] > 15) up += Math.min(1, (w.high[hex] - w.high[h]) / 60) / from.size;
  }
  const belt = w.belt[other(side)][hex], deep = Math.max(...defenders.map((u) => u.dug)) + belt;
  const cover = 1 + w.wood[hex] * F.WOOD + w.town[hex] * 4 * F.TOWN + up * F.SLOPE + wet * F.RIVER_LINE + belt * F.BELT;
  const defend = defenders.reduce((n, u) => n + weight(w, u, hex) * (1 + u.dug * F.DUG) + gunsFor(w, busy, u), 0) * cover;
  const shells = 1 / (1 + deep * F.SHELLS_WASTED), surprise = f.sides[side].surprise, shock = surprise && s.hour < surprise.hours ? surprise.factor : 1;
  const attack = attackers.reduce((n, u) => n + weight(w, u, hex) + gunsFor(w, busy, u) * shells, 0) * (1 + F.FLANKS * (from.size - 1)) * shock;
  return { attack: attack * (day ? 1 + F.AIR * air[side] : 1), defend: Math.max(0.05, defend * (day ? 1 + F.AIR * air[other(side)] : 1)) };
}

const average = (us: Unit[]) => us.reduce((n, u) => n + u.quality, 0) / us.length;

/** One hour of a clash. Moves the push and takes the losses. */
export function fightAnHour(w: World, s: State, c: Clash, attackers: Unit[], defenders: Unit[], busy: Map<string, number>, rng: Rng) {
  const { attack, defend } = compare(w, s, c.hex, attackers, defenders, busy), pace = c.night ? (w.front.night ?? F.NIGHT) : 1, skill = Math.pow(F.SKILL, (average(attackers) - average(defenders)) / 10), belt = w.belt[other(c.side)][c.hex];
  c.odds = attack / defend;
  const lean = Math.log2(c.odds / F.NEEDED) + (rng() - 0.5) * 2 * F.LUCK * 3;
  c.push += Math.max(-F.PUSH_MOST, Math.min(F.PUSH_MOST, lean * F.PUSH)) * pace;
  // The weaker side in the exchange is hurt more. Machine guns against men in the open make attacking dearer still.
  const hurtA = F.LOSS_ATTACK * Math.pow(defend / attack, 0.85) * w.front.deadly * (1 + belt * F.BELT_BLOOD) * pace / skill, hurtD = F.LOSS_DEFEND * Math.pow(attack / defend, 0.7) * Math.sqrt(w.front.deadly) * pace * skill;
  for (const u of attackers) bleed(s, u, hurtA * (0.7 + rng() * 0.6));
  for (const u of defenders) bleed(s, u, hurtD * (0.7 + rng() * 0.6));
}

/** Take a share of a unit's men and tanks out of the fight. */
export function bleed(s: State, u: Unit, share: number) {
  const men = Math.min(u.men, u.men0 * Math.min(0.2, share) * (0.35 + 0.65 * (u.men / u.men0))), tanks = Math.min(u.tanks, u.tanks * share * F.LOSS_TANKS);
  u.men -= men;
  u.tanks -= tanks;
  u.shop += tanks * F.REPAIR;
  s.lost[u.side] += men;
  s.wrecked[u.side] += tanks * (1 - F.REPAIR);
  u.nerve = Math.max(0, u.nerve - (men / u.men0) * 100 * F.NERVE_LOSS);
}
export function capture(s: State, u: Unit, share: number) {
  const men = u.men * share, tanks = u.tanks * share;
  u.men -= men;
  u.tanks -= tanks;
  s.lost[u.side] += men;
  s.captured[u.side] += men;
  s.wrecked[u.side] += tanks;
}
export const wantOf = (side: Side, w: World, u: Unit) => F.NEEDED * F.DARE[u.order?.effort ?? "normal"] * (w.front.goal.side === side ? 1 : 1.05);
