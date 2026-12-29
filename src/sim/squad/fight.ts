/**
 * A squad duel: up to five fighters a side who fight as a team, to the death. Pure and deterministic, like every other fight:
 * the same teams, sliders and seed give exactly the same fight.
 */
import * as B from "../balance";
import { DUEL_COVER as C, SQUAD as S } from "../balance";
import { layCover, type Piece } from "../cover/ground";
import { layMap } from "../cover/lay";
import { between, makeRng, type Rng } from "../rng";
import { count } from "../tally";
import { hasGun, makeMan, shoots, standing, type Fight, type Man } from "./man";
import { chooseFoe, fightByHand, shootFrom, teamPlan } from "./mind";
import { inHalves, takeTurns } from "./halves";
import { settle } from "./move";
import { drill, formUp, lead, wing } from "./tactics";
import type { ManAt, SquadResult, SquadSetup, Team } from "./types";

/** Cover for a fight with guns: what two men would get, and something more for every two men beyond that. */
function groundFor(distance: number, men: number, rng: Rng): Piece[] {
  const pieces = layCover(distance, rng);
  if (!pieces.length) return pieces;
  for (let k = 0; k < Math.floor(men / 2); k++) {
    const like = pieces[Math.floor(rng() * pieces.length)], x = distance * between(rng, 0.1, 0.46), z = between(rng, -S.HALF_WIDTH + 1, S.HALF_WIDTH - 1) * B.spreadOut(distance);
    // (One for each team, in the same place.)
    for (const end of [-1, 1]) {
      const p = { ...like, x: x * end, z: z * end };
      if (pieces.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > p.r + q.r + 1.5)) pieces.push(p);
    }
  }
  return pieces;
}

function act(f: Fight, me: Man, dt: number) {
  me.stamina = Math.max(0, me.stamina - B.STAMINA_DRAIN_PER_SECOND * dt * B.staminaDrain(me.w.stats.endurance) * B.WEATHER[f.sliders.weather].stamina * Math.max(0.3, 1 - B.xFactor(me.w, "stamina", f.sliders) / 50) * (me.pose === "run" ? 1.4 : f.t < me.rest ? 0.4 : 1));
  me.cooldown = Math.max(0, me.cooldown - dt);
  me.rising = Math.max(0, me.rising - dt);
  me.pin = Math.max(0, me.pin - C.PIN_FADES * dt);
  if (me.group) return drill(f, me, dt);
  if (!me.foe || me.foe.state === "down" || f.t >= me.rethink) {
    me.foe = chooseFoe(f, me);
    me.rethink = f.t + between(f.rng, ...S.RETHINK);
  }
  // Two men behind cover who can't get at each other: in the end they go in.
  if (f.t - f.struck > S.STANDOFF) me.charging = true;
  if (shoots(me)) shootFrom(f, me, dt);
  else fightByHand(f, me, dt);
}

export function simulateSquads({ teams, sliders, luck, loose }: SquadSetup, seed: number, record = true): SquadResult {
  const rng = makeRng(seed), half = sliders.distance / 2, all = teams.flat(), guns = all.some((w) => w.weapons.some((x) => x.firearm));
  // (The big maps have cover of their own, which is there whether or not anybody has a gun.)
  const pieces = sliders.map ? layMap(sliders.map, sliders.distance, rng) : guns ? groundFor(sliders.distance, all.length, rng) : [];
  const result: SquadResult = { seed, winner: null, duration: 0, decided: 0, tally: [], arms: all.map(() => ({})), events: [], frames: [], cover: pieces };
  const f: Fight = { t: 0, rng, sliders, men: [], half, pieces, line: [-half, half], holds: [false, false], groups: [null, null], halves: [null, null], luck, decided: null, struck: 0, log: (e) => {
    if (e.action === "attack") f.struck = f.t;
    count(result.arms[e.actor], e);
    if (record) result.events.push({ t: f.t, ...e });
  } };
  for (const team of [0, 1] as const) for (const w of teams[team]) f.men.push(makeMan(f.men.length, team, w, { x: 0, z: 0 }, sliders, rng));
  // They start in their places: shields in front, archers behind.
  for (const m of f.men) {
    const rank = (o: Man) => (shoots(o) && !hasGun(o) ? 2 : o.shield ? 0 : 1), mates = f.men.filter((o) => o.team === m.team), ranks = [...new Set(mates.map(rank))].sort(), row = mates.filter((o) => rank(o) === rank(m)), k = row.indexOf(m) - (row.length - 1) / 2;
    m.x = (half + ranks.indexOf(rank(m)) * S.SECOND_RANK) * (m.team ? 1 : -1);
    m.z = k * S.FILE + (ranks.indexOf(rank(m)) && row.length % 2 ? S.FILE / 2 : 0);
  }
  if (!loose) for (const team of [0, 1] as const) {
    const g = (f.groups[team] = formUp(f, team));
    if (!g) f.halves[team] = inHalves(f, team);
    // The others stand on its wings, archers and gunmen behind.
    if (g) f.men.filter((m) => m.team === team && !m.group).forEach((m, k) => Object.assign(m, shoots(m) && !hasGun(m) ? { x: m.x + (team ? 1 : -1) * S.SECOND_RANK } : wing(g, k)));
  }
  const dt = S.TICK;
  for (let tick = 0; ; tick++) {
    f.t = tick * dt;
    if (tick % 2 === 0) for (const team of [0, 1] as const) {
      lead(f, team, dt * 2);
      takeTurns(f, team);
    }
    if (tick % 2 === 0) teamPlan(f, dt * 2);
    // Who acts first is drawn afresh every time, so neither team has an edge.
    const order = [...f.men];
    for (let i = order.length - 1; i > 0; i--) {
      const k = Math.floor(rng() * (i + 1));
      [order[i], order[k]] = [order[k], order[i]];
    }
    for (const m of order) if (standing(m)) act(f, m, dt);
    settle(f, dt);
    if (record) result.frames.push({ t: f.t, men: f.men.map((m): ManAt => ({ x: m.x, z: m.z, yaw: m.yaw, hp: m.hp, stamina: Math.round(m.stamina), state: m.state, pose: m.pose, behind: m.behind ? pieces.indexOf(m.behind) : -1, ...(m.group ? { drill: m.group.tactic } : {}), ...(m.w.sneaks && m.pose === "run" && m.to ? { creep: true as const } : {}) })) });
    if (f.t >= S.MAX_SECONDS) break;
    if (f.decided !== null) break;
  }
  const left = ([0, 1] as Team[]).filter((team) => f.men.some((m) => m.team === team && standing(m)));
  return { ...result, winner: left.length === 1 ? left[0] : null, duration: f.t, decided: f.decided ?? f.t, tally: f.men.map((m) => ({ kills: m.kills, damage: m.damage, state: m.state, hp: m.hp })) };
}
