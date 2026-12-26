/**
 * A squad duel: up to five fighters a side who fight as a team. Pure and deterministic, like every other fight:
 * the same teams, sliders and seed give exactly the same fight.
 */
import * as B from "../balance";
import { DUEL_COVER as C, SQUAD as S } from "../balance";
import { layCover, type Piece } from "../cover/ground";
import { between, makeRng, type Rng } from "../rng";
import { outOfIt } from "./blows";
import { foes, hasGun, jog, makeMan, nearest, shoots, standing, type Fight, type Man } from "./man";
import { chooseFoe, fightByHand, shootFrom, teamPlan } from "./mind";
import { goTo, settle } from "./move";
import type { ManAt, SquadResult, SquadSetup, Team } from "./types";

/** The chase goes on for at most this long once a team has nobody left standing (seconds). */
const CHASE_SECONDS = 6;

/** Cover for a fight with guns: what two men would get, and something more for every two men beyond that. */
function groundFor(distance: number, men: number, rng: Rng): Piece[] {
  const pieces = layCover(distance, rng);
  if (!pieces.length) return pieces;
  for (let k = 0; k < Math.floor(men / 2); k++) {
    const like = pieces[Math.floor(rng() * pieces.length)], x = distance * between(rng, 0.1, 0.46), z = between(rng, -S.HALF_WIDTH + 1, S.HALF_WIDTH - 1);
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
  if (me.state === "running") return flee(f, me, dt);
  if (loseHeart(f, me, dt)) return flee(f, me, dt);
  if (!me.foe || me.foe.state === "down" || me.foe.state === "away" || f.t >= me.rethink) {
    me.foe = chooseFoe(f, me);
    me.rethink = f.t + between(f.rng, ...S.RETHINK);
  }
  if (shoots(me) && me.foe?.state !== "running") shootFrom(f, me, dt);
  else fightByHand(f, me, dt);
}

/** Does his nerve give way? */
function loseHeart(f: Fight, me: Man, dt: number): boolean {
  const against = foes(f, me);
  if (!against.length) return false;
  const left = f.men.filter((m) => m.team === me.team && standing(m)).length, near = nearest(me, against)!;
  if (f.lost[me.team] && against.length >= left * 2) me.nerve -= S.NERVE_HOPELESS * dt;
  if (me.hp < me.w.stats.health * 0.3 && near.hp / near.w.stats.health > 0.6) me.nerve -= S.NERVE_HOPELESS * dt;
  if (me.nerve > 0 || f.rng() >= S.BREAKS * dt) return false;
  me.state = "running";
  me.behind = me.to = me.loading = me.foe = null;
  f.log({ actor: me.i, action: "flee" });
  outOfIt(f, me, false);
  return true;
}
/** Back the way he came, and out of it. */
function flee(f: Fight, me: Man, dt: number) {
  const way = me.team ? 1 : -1, end = (f.half + S.AWAY) * way, near = nearest(me, foes(f, me));
  me.pose = "run";
  // (Not straight into the arms of a man who is between him and the way out.)
  const dodge = near && (near.x - me.x) * way > 0 && Math.abs(near.x - me.x) < 6 ? (me.z > near.z ? 1 : -1) * 4 : 0;
  goTo(f, me, { x: end + way * 3, z: Math.max(-S.HALF_WIDTH, Math.min(S.HALF_WIDTH, me.z * 0.7 + dodge)) }, jog(f, me) * S.FLIGHT, dt);
  if (me.x * way < end * way) return;
  me.state = "away";
  f.log({ actor: me.i, action: "away" });
}

export function simulateSquads({ teams, sliders, luck }: SquadSetup, seed: number, record = true): SquadResult {
  const rng = makeRng(seed), half = sliders.distance / 2, all = teams.flat(), guns = all.some((w) => w.weapons.some((x) => x.firearm));
  const pieces = guns ? groundFor(sliders.distance, all.length, rng) : [];
  const result: SquadResult = { seed, winner: null, duration: 0, decided: 0, tally: [], events: [], frames: [], cover: pieces };
  const f: Fight = { t: 0, rng, sliders, men: [], half, pieces, line: [-half, half], holds: [false, false], lost: [0, 0], luck, decided: null, log: (e) => void (record && result.events.push({ t: f.t, ...e })) };
  for (const team of [0, 1] as const) for (const w of teams[team]) f.men.push(makeMan(f.men.length, team, w, { x: 0, z: 0 }, sliders, rng));
  // They start in their places: shields in front, archers behind.
  for (const m of f.men) {
    const rank = (o: Man) => (shoots(o) && !hasGun(o) ? 2 : o.shield ? 0 : 1), mates = f.men.filter((o) => o.team === m.team), ranks = [...new Set(mates.map(rank))].sort(), row = mates.filter((o) => rank(o) === rank(m)), k = row.indexOf(m) - (row.length - 1) / 2;
    m.x = (half + ranks.indexOf(rank(m)) * S.SECOND_RANK) * (m.team ? 1 : -1);
    m.z = k * S.FILE + (ranks.indexOf(rank(m)) && row.length % 2 ? S.FILE / 2 : 0);
  }
  const dt = S.TICK;
  for (let tick = 0; ; tick++) {
    f.t = tick * dt;
    if (tick % 2 === 0) teamPlan(f, dt * 2);
    // Who acts first is drawn afresh every time, so neither team has an edge.
    const order = [...f.men];
    for (let i = order.length - 1; i > 0; i--) {
      const k = Math.floor(rng() * (i + 1));
      [order[i], order[k]] = [order[k], order[i]];
    }
    for (const m of order) if (m.state === "fighting" || m.state === "running") act(f, m, dt);
    settle(f, dt);
    if (record) result.frames.push({ t: f.t, men: f.men.map((m): ManAt => ({ x: m.x, z: m.z, yaw: m.yaw, hp: m.hp, stamina: Math.round(m.stamina), state: m.state, pose: m.pose, behind: m.behind ? pieces.indexOf(m.behind) : -1, ...(m.w.sneaks && m.pose === "run" && m.to ? { creep: true as const } : {}) })) });
    if (f.t >= S.MAX_SECONDS) break;
    if (f.decided !== null && (f.men.every((m) => m.state !== "running") || f.t - f.decided > CHASE_SECONDS)) break;
  }
  const left = ([0, 1] as Team[]).filter((team) => f.men.some((m) => m.team === team && standing(m)));
  // (Whoever is still running when nobody is left to catch him has got away.)
  for (const m of f.men) if (m.state === "running") m.state = "away";
  return { ...result, winner: left.length === 1 ? left[0] : null, duration: f.t, decided: f.decided ?? f.t, tally: f.men.map((m) => ({ kills: m.kills, damage: m.damage, state: m.state, hp: m.hp })) };
}
