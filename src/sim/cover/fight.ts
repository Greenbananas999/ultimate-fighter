/**
 * A gun duel with cover, in two dimensions. Deterministic from the seed, like every other fight.
 */
import type { Warrior } from "../../data/schemas";
import * as B from "../balance";
import { DUEL_COVER as C, DUEL_TOWN as T } from "../balance";
import { between, makeRng } from "../rng";
import type { DuelSliders } from "../sliders";
import { count, type Arms } from "../tally";
import { layTown } from "../town/lay";
import { townGround } from "../town/ground";
import type { TownId } from "../town/plan";
import { gap, layCover, openGround, type Piece, type Pose } from "./ground";
import { layMap } from "./lay";
import { armed, creeping, makeMan, ready, type Arm, type Man } from "./man";
import { choose, think } from "./mind";
import { saving, shoot, strike, take, type CoverEvent, type Fight } from "./shots";

/** Where a man is, what he is doing, and the spot he is watching. */
export interface ManNow { x: number; z: number; pose: Pose; behind: number; look: [number, number]; creep?: true }
export interface CoverFrame { t: number; pos: [number, number]; hp: [number, number]; stamina: [number, number]; men: [ManNow, ManNow] }
/** The same shape as any other duel's result (see duel.ts), with the cover and the men's places added. */
export interface CoverDuel { seed: number; winner: 0 | 1 | null; duration: number; killWeapon: string | null; hpLeft: [number, number]; arms: [Arms, Arms]; cover: Piece[]; town?: TownId; events: CoverEvent[]; frames: CoverFrame[] }
/** Pictures are kept every quarter of a second, as in other duels. */
const KEEP_EVERY = B.TICK_SECONDS / C.TICK;

const aimTime = (m: Man, f: Fight) => {
  const [quick, slow] = B.GUN_AIM_SECONDS;
  const plenty = m.arms.some((a) => a.spec && a.loaded >= C.PLENTY) ? C.PLENTY_AIM : 1;
  return plenty * between(f.rng, quick, slow - (slow - quick) * 0.6 * (m.w.stats.training / 100)) * (1 + m.pin * 0.5) * (m.wounds.arms ? 1.4 : 1);
};

function setPose(f: Fight, m: Man, pose: Pose) {
  if (m.pose === pose) return;
  if (pose === "up") {
    m.rising = C.RISE;
    f.log({ t: f.t, actor: m.i, action: "up" });
  } else if (pose === "down") f.log({ t: f.t, actor: m.i, action: "duck" });
  m.pose = pose;
}

/** Saving his shot, he waits while the man is hiding, or running about too far off. */
const saveIt = (f: Fight, me: Man, foe: Man, d: number, arm: Arm) =>
  saving(me, foe, arm) && d > B.GUN_HOLD_FIRE * (2 - me.w.stats.training / 100) && (foe.pose === "run" || (f.t < C.RESTLESS[0] && f.ground.showing(me, foe).share < C.GOOD_MARK));

/** What he can see and hear this instant. */
function look(f: Fight, me: Man, foe: Man) {
  const before = me.sees, blind = me.pose === "down" && me.behind !== null && f.ground.showing(me, foe).share < 0.5;
  me.sees = !blind && me.rising <= 0 && f.ground.showing(me, foe).share > 0;
  if (me.sees) {
    me.saw = f.t;
    // He pops up and the other man isn't where he was: it takes a moment to find him.
    if (!before && gap(me.known, foe) > 1.5) me.aim = Math.max(me.aim, 0) + between(f.rng, ...C.FIND_AGAIN);
    const { x, z } = f.ground.at(foe);
    me.known = { x, z, t: f.t };
  } else if (foe.pose === "run" && gap(me, foe) < C.HEARS) me.known = { x: foe.x, z: foe.z, t: f.t };
  else if (f.ground.town && f.t - me.known.t > T.LISTEN) {
    // Lost him among the houses. A boot on a floorboard, a bolt drawn back: he has a rough idea, better the nearer it is.
    const rough = gap(me, foe) * T.ROUGHLY, x = foe.x + (f.rng() - 0.5) * 2 * rough, z = foe.z + (f.rng() - 0.5) * 2 * rough;
    me.known = { x, z, t: f.t };
  }
  me.hisCover = f.ground.pieces.find((p) => !p.use && Math.abs(p.x - me.known.x) < p.r + 0.9 && gap(p, me.known) < p.r + 0.9) ?? me.hisCover;
}

/** Hand to hand: spearmen and bayonets try to keep him off, swordsmen try to get inside. Same numbers as a sword duel. */
function footwork(f: Fight, me: Man, foe: Man, step: number) {
  const close = (m: Man) => m.w.weapons.filter((w) => w.range !== "long").sort((a, b) => B.weaponScore(b) - B.weaponScore(a))[0];
  const d = gap(me, foe), want = close(me)?.range === "mid" ? B.PREFERRED_MID_DISTANCE : B.PREFERRED_SHORT_DISTANCE;
  if (d > want + 0.1) {
    const past = d > B.SHORT_RANGE_MAX && want < B.SHORT_RANGE_MAX && foe.w.weapons.some((w) => w.range === "mid");
    f.ground.walk(me, foe, Math.min(d - want, step * (past ? B.PUSH_PAST_SPEAR_SPEED : 1)));
  } else if (d < want - 0.4 && d > B.SHORT_RANGE_MAX) f.ground.giveGround(me, { x: me.x * 2 - foe.x, z: me.z * 2 - foe.z }, step * B.RETREAT_SPEED_FACTOR);
}

function act(f: Fight, me: Man, foe: Man) {
  const dt = C.TICK, d = gap(me, foe);
  const speed = (B.moveSpeed(me.w.stats.speed + B.xFactor(me.w, "speed", f.sliders)) * B.TERRAIN[f.sliders.terrain].move * B.fatigueMultiplier(me.stamina)) * (me.wounds.legs ? C.LEG_WOUND : 1);
  me.stamina = Math.max(0, me.stamina - B.STAMINA_DRAIN_PER_SECOND * dt * B.staminaDrain(me.w.stats.endurance) * B.WEATHER[f.sliders.weather].stamina * (me.pose === "run" ? 1.6 : 0.7));
  me.cooldown = Math.max(0, me.cooldown - dt);
  me.rising = Math.max(0, me.rising - dt);
  me.pin = Math.max(0, me.pin - C.PIN_FADES * dt);
  me.bold = Math.max(me.bold, Math.min(1, (f.t - C.RESTLESS[0]) / (C.RESTLESS[1] - C.RESTLESS[0])));
  look(f, me, foe);

  // ── Face to face: a loaded pistol, then cold steel.
  if (d <= B.MID_RANGE_MAX && (me.sees || foe.sees) && f.ground.clear(me, foe)) {
    const point = me.arms.find((a) => a.loaded > 0 && a.spec && (a.spec.pistol || d > B.SHORT_RANGE_MAX));
    me.behind = null;
    if (me.task.do !== "charge") me.task = { do: "charge", allIn: true };
    me.pose = "stand";
    if (point) {
      if (me.cooldown === 0) shoot(f, me, foe, point);
      return;
    }
    strike(f, me, foe);
    if (f.winner === null) footwork(f, me, foe, speed * dt);
    return;
  }

  // Too frightened to go on shooting, or caught by a rush while loading.
  if (me.task.do === "shoot" && me.behind && me.pin > C.PIN_STOPS && armed(foe)) me.task = { do: "hide", until: f.t + 0.5 };
  if (me.task.do === "load" && !armed(foe) && f.t - me.known.t < 1 && gap(me, me.known) < B.GUN_RELOAD_ROOM) me.task = { do: "charge", allIn: true };
  // Caught loading by a man with a gun who has come round the side: go for him, or run.
  if (me.task.do === "load" && me.task.left > 1 && armed(foe) && me.sees && d < C.STOP_AND_SHOOT && f.ground.showing(foe, me).share > 0.5) {
    const close = d < 4 + me.bold * 6, to = choose(me, f.ground, "hide", f.rng);
    me.behind = null;
    foe.emptyUntil = f.t + me.task.arm.spec!.reload; // the other man sees that he never finished
    me.task = close || !to ? { do: "charge", allIn: true } : { do: "dash", to };
    f.log({ t: f.t, actor: me.i, action: me.task.do === "dash" ? "dash" : "charge", piece: to && !close ? f.ground.pieces.indexOf(to) : undefined, ...(me.w.sneaks && me.task.do === "dash" ? { creep: true as const } : {}) });
  }
  // Flanked: he can see the man who has got round him, or has just been shot at from the side.
  if (me.behind && (me.task.do === "hide" || me.task.do === "load") && me.pin < C.PIN_STOPS && me.sees && f.ground.showing(foe, me).share > 0.5 && ready(me, d)) me.task = { do: "shoot", shots: 2, until: f.t + 3 };
  if (me.task.do === "think") {
    const next = think(me, foe, f.ground, f.t, f.rng);
    if (next.do === "dash" || next.do === "charge" || next.do === "rush") {
      if (me.behind) me.left.push(me.behind);
      me.behind = null;
      me.aim = -1;
      f.log({ t: f.t, actor: me.i, action: next.do, piece: next.do === "dash" ? f.ground.pieces.indexOf(next.to) : undefined, ...(me.w.sneaks && next.do !== "charge" ? { creep: true as const } : {}) });
    }
    if (next.do === "load") {
      me.aim = -1;
      take(f, me, next.arm.weapon);
      f.log({ t: f.t, actor: me.i, action: "reload", weapon: next.arm.weapon.name });
    }
    me.task = next;
  }

  // Behind cover he keeps shuffling round so that it stays between him and where he thinks the enemy is.
  if (me.behind) f.ground.walk(me, f.ground.behind(me.behind, me.known), C.SHUFFLE * (me.task.do === "load" ? C.SHUFFLE_LOADING : 1) * dt);

  const task = me.task;
  switch (task.do) {
    case "dash": {
      me.pose = "run";
      if (!f.ground.walk(me, f.ground.behind(task.to, me.known), speed * C.DASH * dt)) return;
      me.behind = task.to;
      me.since = me.arrived = f.t;
      f.log({ t: f.t, actor: me.i, action: "arrive", piece: f.ground.pieces.indexOf(task.to) });
      setPose(f, me, "down");
      me.task = { do: "think" };
      return;
    }
    case "rush":
      me.pose = "run";
      if (!(me.sees && d < C.STOP_AND_SHOOT && f.ground.showing(me, foe).share > 0.6) && !f.ground.walk(me, task.to, speed * C.DASH * dt)) return;
      if (me.sees) {
        me.aim = aimTime(me, f) * 0.4;
        me.task = { do: "shoot", shots: 3, until: f.t + 4 };
      } else me.task = { do: "charge" }; // still hidden: go on in, as long as the gun is empty
      return;
    case "charge": {
      me.pose = "run";
      const arm = me.sees ? ready(me, d) : undefined;
      if (arm && d < C.SURE_SHOT && me.cooldown === 0) {
        me.pose = "stand";
        shoot(f, me, foe, arm);
        return;
      }
      if (f.ground.walk(me, me.sees ? foe : me.known, speed * C.DASH * dt) && !me.sees) me.known = { x: foe.x, z: foe.z, t: f.t }; // he got there and has to look about
      // Think again if there is something to shoot, or the other man has loaded.
      if (!arm && !me.arms.some((a) => a.loaded > 0)) return;
      if (f.ground.town && !me.sees) return; // on through the houses until he finds him
      if (!task.allIn && f.t >= me.emptyUntil && d > C.SURE_SHOT * 1.5) me.task = { do: "think" };
      return;
    }
    case "hide":
      setPose(f, me, me.behind ? "down" : "crouch");
      if (f.t >= task.until) me.task = { do: "think" };
      return;
    case "load": {
      const long = !task.arm.spec!.pistol && task.arm.spec!.lock !== "cartridge";
      // A long muzzle-loader is loaded standing, which only tall cover hides.
      me.pose = me.behind && (me.behind.tall || !long) ? "down" : me.behind ? "down" : "crouch";
      task.left -= dt * (long && !me.behind?.tall ? 0.8 : 1);
      if (task.left > 0) return;
      task.arm.loaded = task.arm.spec!.shots;
      task.arm.reloads--;
      f.log({ t: f.t, actor: me.i, action: "reloaded", weapon: task.arm.weapon.name });
      me.task = { do: "think" };
      return;
    }
    case "shoot": {
      setPose(f, me, me.behind ? "up" : "stand");
      const arm = ready(me, d);
      if (!arm || f.t > task.until) return void (me.task = { do: "think" });
      if (!me.sees) {
        // Nothing to see, but he knows where the man went: keep his head down.
        if (arm.spec && arm.loaded > C.PLENTY && me.rising <= 0 && me.cooldown === 0 && f.t - me.known.t < C.KEEP_HIM_DOWN_FOR && f.ground.views(me, me.known) && f.rng() < C.KEEP_HIM_DOWN * dt) shoot(f, me, foe, arm);
        return;
      }
      take(f, me, arm.weapon);
      if (me.aim < 0) me.aim = aimTime(me, f);
      me.aim = Math.max(0, me.aim - dt);
      if (me.cooldown > 0 || me.rising > 0 || me.aim > 0 || saveIt(f, me, foe, d, arm)) return;
      shoot(f, me, foe, arm);
      task.shots--;
      me.aim = me.arms.some((a) => a.loaded > 0) ? aimTime(me, f) * 0.3 : -1; // he is already on target
      if (task.shots <= 0 || arm.loaded === 0) me.task = { do: "think" };
    }
  }
}

export function simulateCoverDuel(a: Warrior, b: Warrior, sliders: DuelSliders, seed: number, record = true, where?: TownId, tweak?: (men: [Man, Man]) => void): CoverDuel {
  const rng = makeRng(seed), half = sliders.distance / 2, events: CoverEvent[] = [], frames: CoverFrame[] = [];
  const ground = where ? townGround(layTown(where, seed)) : openGround(sliders.map ? layMap(sliders.map, sliders.distance, rng) : layCover(sliders.distance, rng));
  const arms: [Arms, Arms] = [{}, {}];
  const f: Fight = { t: 0, rng, sliders, ground, winner: null, killWeapon: null, log: (e) => {
    count(arms[e.actor], e);
    if (record) events.push(e);
  } };
  const men: [Man, Man] = [makeMan(0, a, -half, half, sliders, rng), makeMan(1, b, half, -half, sliders, rng)];
  tweak?.(men);
  for (let tick = 0; f.t < B.MAX_FIGHT_SECONDS && f.winner === null; tick++) {
    f.t = tick * C.TICK;
    const first = rng() < 0.5 ? 0 : 1;
    for (const i of [first, 1 - first]) {
      if (f.winner !== null) break;
      const { x, z } = men[i];
      act(f, men[i], men[1 - i]);
      men[i].dx = men[i].x - x;
      men[i].dz = men[i].z - z;
    }
    if (record && (tick % KEEP_EVERY === 0 || f.winner !== null)) {
      const now = (m: Man): ManNow => ({ x: m.x, z: m.z, pose: m.pose, behind: m.behind ? f.ground.pieces.indexOf(m.behind) : -1, look: [m.known.x, m.known.z], ...(creeping(m) ? { creep: true as const } : {}) });
      const [p, q] = men;
      frames.push({ t: f.t, pos: [p.x, q.x], hp: [p.hp, q.hp], stamina: [Math.round(p.stamina), Math.round(q.stamina)], men: [now(p), now(q)] });
    }
  }
  return { seed, winner: f.winner, duration: f.t, killWeapon: f.killWeapon, hpLeft: [men[0].hp, men[1].hp], arms, cover: ground.pieces, town: where, events, frames };
}
