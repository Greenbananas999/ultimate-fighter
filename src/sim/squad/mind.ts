/** What the men of a squad do and why: keeping the line, choosing an enemy, helping each other, covering each other. */
import * as B from "../balance";
import { DUEL_COVER as C, SQUAD as S, TACTICS as T } from "../balance";
import { behind, offLine, roundTheSide, showing, type Piece, type Spot } from "../cover/ground";
import { between } from "../rng";
import { blocked, shoot, strike, take } from "./blows";
import { armed, aside, empty, foes, friends, gap, hasGun, jog, longReach, nearest, ready, shoots, standing, type Fight, type Man } from "./man";
import { covering, moves } from "./halves";
import { arrive, away, goTo, turnTo } from "./move";
import { wing } from "./tactics";

const pick = (range: [number, number], m: Man) => range[0] + (range[1] - range[0]) * (1 - m.bold);
/** Is somebody close to him with a friend of his already dealing with it? */
const heldBy = (f: Fight, foe: Man, not: Man) => f.men.filter((m) => m !== not && m.team !== foe.team && standing(m) && m.foe === foe && gap(m, foe) < 4);

/** Is he the first or the last man of a shield wall? */
const atTheEnd = (m: Man) => m.group?.tactic === "shieldwall" && (m === m.group.men[0] || m === m.group.men[m.group.men.length - 1]);

/** Whom to fight. Near ones first, but they share them out, look after their archers, and take a man from behind when they can. */
export function chooseFoe(f: Fight, me: Man): Man | null {
  const mine = friends(f, me), archer = shoots(me);
  let best: Man | null = null, least = Infinity;
  for (const m of f.men) {
    if (m.team === me.team || !standing(m)) continue;
    const d = gap(me, m);
    let cost = d;
    if (m === me.foe) cost -= S.STICK;
    if (archer) {
      if (blocked(f, me, m)) cost += 9;
      cost += (1 - showing(me, m, f.pieces).share) * 10 + mine.filter((x) => shoots(x) && x.foe === m).length;
    } else {
      cost += S.TAKEN * mine.filter((x) => !shoots(x) && x.foe === m && gap(x, m) < d + 2).length;
      const victim = m.foe;
      if (victim && victim !== me && victim.team === me.team && gap(victim, m) < 5 && (shoots(victim) || victim.hp < victim.w.stats.health * 0.35)) cost -= S.RESCUE;
      if (d < 6 && aside(m, me) > S.SIDE) cost -= S.OPENING;
      // The end of a line is its weak spot.
      if (atTheEnd(m)) cost -= T.END_OF_LINE;
      // The one who is on him already comes first.
      if (m.foe === me && d < S.SPEAR_REACH) cost -= 2;
    }
    if (cost < least) [best, least] = [m, cost];
  }
  return best;
}

/** Once a second or so each team looks at itself: stand and shoot, or go in? And how far has the line got? */
export function teamPlan(f: Fight, dt: number) {
  const power = [0, 1].map((team) => f.men.filter((m) => m.team === team && standing(m) && shoots(m)).reduce((n, m) => n + Math.max(...m.arms.map((a) => (a.loaded || a.reloads ? B.gunScore(a.weapon) * (a.spec ? B.GUN_DAMAGE_SCALE / B.DAMAGE_SCALE : 1) : 0))), 0));
  for (const team of [0, 1] as const) {
    const g = f.groups[team];
    if (g) {
      // Everybody else goes by the men who fight together.
      f.holds[team] = g.tactic === "volley" || g.tactic === "arrows";
      f.line[team] = g.x;
      continue;
    }
    f.holds[team] = power[team] > power[1 - team] * S.STAND_AND_SHOOT;
    if (f.holds[team]) continue;
    const men = f.men.filter((m) => m.team === team && standing(m) && !shoots(m)), way = team ? -1 : 1;
    if (!men.length) continue;
    // The line moves on when nobody has been left behind.
    const last = Math.max(0, ...men.map((m) => (f.line[team] - m.x) * way)), slow = Math.min(...men.map((m) => jog(f, m)));
    if (last < S.SECOND_RANK + 1.2) f.line[team] += way * slow * S.MARCH * dt;
  }
}

/** His place in the line: shields and spears in the front rank, others in the gaps behind them, archers well back. */
function placeInLine(f: Fight, me: Man): Spot {
  const g = f.groups[me.team];
  if (g && !shoots(me)) return wing(g, f.men.filter((m) => m.team === me.team && standing(m) && !m.group).indexOf(me));
  const way = me.team ? -1 : 1, all = f.men.filter((m) => m.team === me.team && standing(m)), line = all.filter((m) => !shoots(m) || (m.group && m !== me)), shields = line.filter((m) => m.shield);
  const front = shields.length && shields.length < line.length ? shields : line, back = line.filter((m) => !front.includes(m)), rank = shoots(me) ? all.filter(shoots) : front.includes(me) ? front : back;
  // (Archers with nobody in front of them are the line.)
  const behindBy = shoots(me) ? (line.length ? S.SHOOTERS_BACK : 0) : rank === back ? S.SECOND_RANK : 0, k = rank.indexOf(me) - (rank.length - 1) / 2;
  // The second rank and the archers look between the men in front.
  const shift = rank !== front && rank.length % 2 === front.length % 2 && front.length ? S.FILE / 2 : 0;
  return { x: f.line[me.team] - way * behindBy, z: k * S.FILE * (shoots(me) ? 1.25 : 1) + shift };
}

/** A man on foot with something in his hand: keep the line, close in, trade blows, and don't let them get round him. */
export function fightByHand(f: Fight, me: Man, dt: number) {
  const foe = me.foe, against = foes(f, me), near = nearest(me, against), pace = jog(f, me);
  me.pose = "stand";
  if (!foe || !near) return arrive(f, me, { x: me.x, z: me.z }, 0, dt);
  const d = gap(me, foe), touch = f.men.some((m) => m.team === me.team && standing(m) && against.some((x) => gap(m, x) < S.CONTACT));

  // ── Still coming on: in line, together. Against guns there is no time for that.
  if (!touch && d > S.CONTACT) {
    turnTo(me, foe, dt);
    // (The charge has been called. The first are off already, and he is just getting going.)
    if (f.t < me.setsOff) return void goTo(f, me, foe, pace * T.GETS_GOING, dt);
    if (f.t < me.rush) return rush(f, me, foe, dt);
    const guns = against.some((m) => hasGun(m) && armed(m)), arm = ready(me, d);
    if (arm && !arm.spec && me.cooldown === 0 && d < arm.reach * 0.8 && !blocked(f, me, foe)) return shoot(f, me, foe, arm);
    if (f.groups[me.team]) return goTo(f, me, placeInLine(f, me), pace * (guns ? C.DASH : 1), dt);
    if (guns && f.pieces.length && !f.holds[me.team] && !me.charging) return stealUp(f, me, foe, dt);
    if (guns && !f.holds[me.team]) return rush(f, me, foe, dt);
    // (Once the line has gone past that enemy there is no line to keep: straight for him.)
    const past = (foe.x - f.line[me.team]) * (me.team ? -1 : 1) < 0;
    return goTo(f, me, past ? foe : placeInLine(f, me), pace, dt);
  }
  me.behind = null;
  me.to = null;
  if (d > S.SPEAR_REACH + 3.5) {
    const arm = ready(me, d);
    if (arm && me.cooldown === 0 && (!arm.spec || arm.spec.pistol) && !blocked(f, me, foe) && f.rng() < 0.5) return shoot(f, me, foe, arm);
    if (d > S.CONTACT + 3) return rush(f, me, foe, dt);
  }
  turnTo(me, foe, dt);
  const struck = d < S.SPEAR_REACH && strike(f, me, foe);
  if (struck && f.rng() < 0.16 && me.stamina < 85 && foe.foe === me) me.rest = f.t + between(f.rng, 1, 2.2);

  // ── Where to stand. A step out of reach between blows, in again to strike.
  const long = longReach(me), stance = long ? S.SPEAR_STANCE : S.BLADE_STANCE, waits = me.cooldown > 0.7 || f.t < me.rest;
  const want = stance + (waits ? S.STEP_BACK * (f.t < me.rest ? 2.2 : 1) : 0);
  // Round him, if friends are on him too: each takes his own side, and whoever he isn't watching goes for his back.
  let turn = Math.atan2(me.x - foe.x, me.z - foe.z);
  const others = heldBy(f, foe, me);
  for (const o of others) {
    const off = Math.atan2(Math.sin(turn - Math.atan2(o.x - foe.x, o.z - foe.z)), Math.cos(turn - Math.atan2(o.x - foe.x, o.z - foe.z)));
    if (Math.abs(off) < 2) turn += (off >= 0 ? 1 : -1) * 0.55 * (2 - Math.abs(off)) / Math.max(1, d / 3);
  }
  // Round the end of a line, when the man there is busy with somebody else.
  if (atTheEnd(foe) && foe.foe !== me) {
    const g = foe.group!, out = g.yaw + (foe === g.men[0] ? 1 : -1) * T.ROUND_THE_END, off = Math.atan2(Math.sin(out - turn), Math.cos(out - turn));
    turn += Math.max(-T.SLIPS_ROUND, Math.min(T.SLIPS_ROUND, off));
  }
  let goal: Spot = { x: foe.x + Math.sin(turn) * want, z: foe.z + Math.cos(turn) * want }, speed = pace;
  if (d < want) speed *= 0.55; // backwards
  else if (d < S.SPEAR_REACH && !long && foe.foe === me && longReach(foe) && aside(foe, me) < S.SIDE) speed *= B.PUSH_PAST_SPEAR_SPEED;

  // ── Alone against several: keep moving so that they get in each other's way.
  const on = against.filter((m) => gap(m, me) < 4.5), help = friends(f, me).some((m) => gap(m, me) < 3.5);
  if (on.length > 1 && !help) {
    const rest = on.filter((m) => m !== foe), cx = rest.reduce((n, m) => n + m.x, 0) / rest.length, cz = rest.reduce((n, m) => n + m.z, 0) / rest.length, far = gap(me, { x: cx, z: cz }) || 1;
    // Away from the others, and round the near one so that he stands between them.
    const side = (foe.x - me.x) * (cz - me.z) - (foe.z - me.z) * (cx - me.x) > 0 ? 1 : -1, ux = (foe.x - me.x) / (d || 1), uz = (foe.z - me.z) / (d || 1);
    goal = { x: me.x + ((me.x - cx) / far) * 1.4 + uz * side * 1.1, z: me.z + ((me.z - cz) / far) * 1.4 - ux * side * 1.1 };
    if (d > want + 0.5) goal = { x: goal.x + ux, z: goal.z + uz };
    speed = pace * S.GIVE_GROUND;
  }
  arrive(f, me, goal, speed, dt);
}

/** Straight at him, as fast as he can. */
function rush(f: Fight, me: Man, foe: Man, dt: number) {
  if (me.pose !== "run" && !me.charging) f.log({ actor: me.i, target: foe.i, action: "charge" });
  me.charging = true;
  // (A shot he has kept goes off at arm's length.)
  const kept = ready(me, gap(me, foe));
  if (kept?.spec && gap(me, foe) < C.SURE_SHOT && me.cooldown === 0 && !blocked(f, me, foe)) {
    me.pose = "stand";
    return shoot(f, me, foe, kept);
  }
  me.behind = me.to = null;
  me.pose = "run";
  turnTo(me, foe, dt);
  goTo(f, me, foe, jog(f, me) * C.DASH, dt);
}

/** How many men a piece of cover hides, and who is using it. */
const spare = (f: Fight, p: Piece, me: Man) => f.men.filter((m) => m !== me && standing(m) && (m.behind === p || m.to === p)).length < (p.tall ? 1 : 2);
/** Where he stands behind it. Two men behind the same log lie side by side. */
function hideout(f: Fight, me: Man, p: Piece, threat: Spot): Spot {
  const at = behind(p, threat), mate = f.men.find((m) => m !== me && standing(m) && (m.behind === p || m.to === p));
  if (!mate) return at;
  const dx = at.x - p.x, dz = at.z - p.z, n = Math.hypot(dx, dz) || 1, side = me.i > mate.i ? 0.55 : -0.55;
  return { x: at.x - (dz / n) * side, z: at.z + (dx / n) * side };
}

/** The best cover to run to, or null. Going forward it has to be worth leaving a good place for. */
function chooseCover(f: Fight, me: Man, threat: Spot, why: "hide" | "advance", wantNear: number): Piece | null {
  const now = gap(me, threat), against = foes(f, me);
  let best: Piece | null = null, most = why === "hide" ? -Infinity : C.WORTH_MOVING;
  for (const p of f.pieces) {
    if (p.use || p === me.behind || !spare(f, p, me) || against.some((m) => gap(p, m) < C.TOO_NEAR)) continue;
    const to = behind(p, threat), run = gap(me, to), d = gap(to, threat);
    if (run > C.LONGEST_DASH || against.some((m) => offLine(m, me, to) < C.TOO_NEAR)) continue;
    const closer = Math.max(0, now - wantNear) - Math.max(0, d - wantNear), side = roundTheSide(to, me, threat) * C.SIDE_VIEW;
    const worth = why === "hide" ? -run - Math.max(0, d - now) * 0.7 - (me.left.includes(p) ? 3 : 0) + f.rng() : me.left.includes(p) ? -Infinity : closer + side - run * C.RUN_COST + f.rng() * 1.5;
    if (worth > most) [best, most] = [p, worth];
  }
  return best;
}
function dash(f: Fight, me: Man, p: Piece) {
  if (me.behind) me.left.push(me.behind);
  me.behind = null;
  me.to = p;
  me.aim = -1;
  me.loading = null;
  f.log({ actor: me.i, action: "dash", piece: f.pieces.indexOf(p), ...(me.w.sneaks ? { creep: true as const } : {}) });
}
/** On his way to cover. True while he is still running. */
function running(f: Fight, me: Man, foe: Man, dt: number): boolean {
  if (!me.to) return false;
  me.pose = "run";
  if (!goTo(f, me, hideout(f, me, me.to, foe), jog(f, me) * C.DASH, dt, 0.35)) return true;
  me.behind = me.to;
  me.to = null;
  me.arrived = f.t;
  me.until = f.t + pick(C.STAY_DOWN, me) * 0.4;
  me.pose = "down";
  f.log({ actor: me.i, action: "arrive", piece: f.pieces.indexOf(me.behind) });
  return false;
}

/** Without a gun, against men who have them: from cover to cover while friends keep their heads down, and then in. */
function stealUp(f: Fight, me: Man, foe: Man, dt: number) {
  if (running(f, me, foe, dt)) return;
  const threats = foes(f, me).filter((m) => m.arms.some((a) => a.loaded > 0)), d = gap(me, foe);
  if (!threats.length || d < C.CHARGE_FROM || f.t > S.RESTLESS[0]) return rush(f, me, foe, dt);
  if (me.behind) {
    arrive(f, me, hideout(f, me, me.behind, foe), C.SHUFFLE, dt);
    turnTo(me, foe, dt);
    me.pose = "down";
    if (me.pin > C.PIN_RESUMES || f.t < me.arrived + pick(S.NEXT_BOUND, me)) return;
  }
  const next = chooseCover(f, me, foe, "advance", 0);
  if (next) dash(f, me, next);
  else rush(f, me, foe, dt);
}

/** An archer or a gunman: from behind the line or behind cover, a clear shot, and out of the way of anyone who comes too close. */
export function shootFrom(f: Fight, me: Man, dt: number) {
  const foe = me.foe, against = foes(f, me), near = nearest(me, against), mates = friends(f, me);
  if (!foe || !near) return arrive(f, me, me, 0, dt);
  const close = gap(me, near), d = gap(me, foe), line = mates.filter((m) => !shoots(m)), danger = against.some((m) => m.arms.some((a) => a.loaded > 0 && (a.spec || a.reach > 30)));

  // ── Somebody has got through to him: a loaded pistol, then cold steel.
  if (close < S.SPEAR_REACH + 0.6) {
    me.foe = near;
    me.behind = me.to = me.loading = null;
    const arm = me.arms.find((a) => a.loaded > 0 && a.spec && (a.spec.pistol || close > B.SHORT_RANGE_MAX));
    if (arm && me.cooldown === 0 && !blocked(f, me, near)) {
      turnTo(me, near, dt, 2);
      me.pose = "stand";
      return shoot(f, me, near, arm);
    }
    return fightByHand(f, me, dt);
  }
  if (running(f, me, foe, dt)) return;

  // ── An enemy is coming for him and nobody is on that man: back, behind the friends who are left.
  if (close < S.DRAW_BACK && line.length && !heldBy(f, near, me).length && !near.arms.some((a) => a.loaded > 0)) {
    const back = away(near, me, 3), guardian = nearest(me, line)!, past = away(near, guardian, S.SHOOTERS_BACK * 0.6);
    turnTo(me, near, dt);
    me.behind = null;
    me.pose = "stand";
    arrive(f, me, { x: (back.x + past.x) / 2, z: (back.z + past.z) / 2 }, jog(f, me) * 0.8, dt);
    if (me.cooldown > 0 || me.loading) return;
  }

  // ── Cover, when there is something to hide from.
  const useCover = f.pieces.length > 0 && danger, covered = me.behind !== null && showing(foe, { ...me, pose: "down" }, f.pieces).share < 0.5;
  if (useCover && !me.behind) {
    const p = f.t < 0.5 && f.rng() < C.SHOOT_FIRST ? null : chooseCover(f, me, foe, "hide", 0);
    if (p && f.t >= me.until) return dash(f, me, p);
  }
  if (!useCover) me.behind = null;
  if (me.behind) arrive(f, me, hideout(f, me, me.behind, foe), C.SHUFFLE * (me.loading ? C.SHUFFLE_LOADING : 1), dt);
  const pose = (p: Man["pose"]) => {
    if (me.pose === p) return;
    if (p === "up") me.rising = C.RISE;
    if (p === "up" || (p === "down" && me.pose === "up")) f.log({ actor: me.i, action: p === "up" ? "up" : "duck" });
    me.pose = p;
  };
  const helped = mates.some((m) => m.pose === "run" || m.loading);

  // ── Loading.
  if (me.loading) {
    pose(me.behind ? "down" : danger ? "crouch" : "stand");
    turnTo(me, foe, dt);
    if (!me.behind) arrive(f, me, me, 0, dt);
    me.loading.left -= dt;
    if (me.loading.left > 0) return;
    const { arm } = me.loading;
    arm.loaded = arm.spec!.shots;
    arm.reloads--;
    me.loading = null;
    me.aim = -1;
    f.log({ actor: me.i, action: "reloaded", weapon: arm.weapon.name });
  }
  const arm = ready(me, d), dry = empty(me);
  if (goIn(f, me, foe, arm ? 0 : (dry?.spec!.reload ?? 0))) return rush(f, me, foe, dt);
  if (!arm) {
    if (dry && !me.arms.some((a) => a.loaded > 0 && a.reach * 0.9 > d)) {
      take(f, me, dry.weapon);
      me.loading = { arm: dry, left: dry.spec!.reload * (me.wounds.arms ? 1.35 : 1) };
      return f.log({ actor: me.i, action: "reload", weapon: dry.weapon.name });
    }
    // Loaded, but too far away.
    const p = useCover ? chooseCover(f, me, foe, "advance", me.arms.reduce((n, a) => Math.max(n, a.reach * 0.6), 0)) : null;
    if (p) return dash(f, me, p);
    me.pose = "stand";
    turnTo(me, foe, dt);
    return void goTo(f, me, foe, jog(f, me), dt);
  }

  // ── Head down, if he has cover to keep it behind.
  if (covered && me.pose !== "up") {
    pose("down");
    turnTo(me, foe, dt);
    if (me.pin > C.PIN_RESUMES || f.t < me.until) return;
    if (moveUp(f, me, foe)) return;
    me.shots = Math.max(1, Math.min(4, Math.floor(arm.loaded / (arm.spec?.burst ?? 1))) - (f.rng() < 0.5 ? 1 : 0));
    me.until = f.t + pick(C.WATCH, me) + 2;
    pose("up");
  } else if (!me.behind) pose("stand");

  // ── Up and looking for a shot. With a friend in the way he takes a step to the side.
  turnTo(me, foe, dt);
  take(f, me, arm.weapon);
  const duck = (long: number) => {
    if (!covered) return;
    me.until = f.t + pick(C.STAY_DOWN, me) * long * (covering(f, me) ? T.KEEPS_UP : helped ? S.COVERING : 1);
    pose("down");
  };
  if (covered && me.pin > C.PIN_STOPS) return duck(1);
  if (blocked(f, me, foe) || showing(me, foe, f.pieces).share === 0) {
    if (me.behind) {
      if (f.t > me.until) duck(0.6);
      return;
    }
    const side = me.i % 2 ? 1 : -1, ux = (foe.x - me.x) / d, uz = (foe.z - me.z) / d, to = { x: me.x - uz * side * 1.5, z: me.z + ux * side * 1.5 };
    return arrive(f, me, Math.abs(to.z) > S.HALF_WIDTH * B.spreadOut(f.half * 2) - 0.5 ? { x: me.x + ux * 1.2, z: me.z - Math.sign(me.z) } : to, jog(f, me) * 0.7, dt);
  }
  if (!me.behind) {
    // In the open with the others: in his place behind the line, as long as nobody is near.
    const place = placeInLine(f, me), still = close < S.CONTACT + 3 || gap(place, me) < 1 || f.pieces.length > 0;
    arrive(f, me, still ? me : place, still ? 0 : jog(f, me) * 0.8, dt);
  }
  if (me.aim < 0) me.aim = aimTime(f, me, arm.loaded >= C.PLENTY);
  me.aim = Math.max(0, me.aim - dt);
  if (me.cooldown > 0 || me.rising > 0 || me.aim > 0 || Math.hypot(me.vx, me.vz) > 1.2) return;
  // One shot in the gun and a man with a blade coming on: wait for the whites of his eyes.
  const last = arm.spec && arm.loaded === 1 && !danger && foe.pose === "run";
  if (last && d > B.GUN_HOLD_FIRE * (2 - me.w.stats.training / 100)) return;
  shoot(f, me, foe, arm);
  me.aim = arm.loaded > 0 ? aimTime(f, me, true) * 0.3 : -1;
  me.rethink = Math.min(me.rethink, f.t + 0.2);
  if (--me.shots <= 0 || !me.arms.some((a) => a.loaded > 0) || f.t > me.until) duck(0.6 + f.rng() * 0.8);
}

/**
 * The volley is fired: load again, which takes for ever, or go in with bayonet and sword? Bold men go, the more so when the
 * enemy's guns are empty too, and when one goes his friends go with him.
 */
function goIn(f: Fight, me: Man, foe: Man, load: number): boolean {
  if (load < S.SLOW_TO_LOAD) return (me.decided = false);
  if (me.decided) return false;
  me.decided = true;
  const against = foes(f, me).filter((m) => m.arms.some((a) => a.spec)), harmless = against.filter((m) => m.arms.every((a) => a.loaded === 0)).length / Math.max(1, against.length);
  const others = friends(f, me).filter((m) => m.charging).length, near = gap(me, foe) < S.CHARGE_WITHIN ? 1 : 0.5;
  return f.rng() < near * (0.3 + me.bold) * (S.GO_IN + (1 - S.GO_IN) * harmless * 0.6) + others * S.FOLLOW;
}

/** Fire and movement: one man runs to a better place while the others shoot. Alone, he only goes when they are loading or hugging the ground. */
function moveUp(f: Fight, me: Man, foe: Man): boolean {
  const mates = friends(f, me).filter(shoots), against = foes(f, me).filter(armed);
  if (f.t > S.RESTLESS[1] || (f.t > S.RESTLESS[0] && f.rng() < me.bold * 0.1)) return (me.charging = true);
  if (f.t - me.arrived < pick(C.FED_UP, me) * (moves(f, me) ? T.BOUNDS : mates.length ? S.BOLDER : 1) || (moves(f, me) ? false : covering(f, me) || mates.some((m) => m.to))) return false;
  const safe = mates.some((m) => m.behind && !m.loading && m.pin < C.PIN_RESUMES && m.arms.some((a) => a.loaded > 0)) || against.every((m) => m.loading || m.pin > C.PIN_STOPS || !m.arms.some((a) => a.loaded > 0));
  if (!safe) return false;
  const p = chooseCover(f, me, foe, "advance", Math.max(C.SURE_SHOT, Math.min(16, Math.max(...me.arms.map((a) => a.reach)) * 0.5)));
  me.arrived = f.t;
  if (!p) return false;
  dash(f, me, p);
  return true;
}

function aimTime(f: Fight, me: Man, plenty: boolean): number {
  const [quick, slow] = B.GUN_AIM_SECONDS;
  return (plenty ? C.PLENTY_AIM : 1) * between(f.rng, quick, slow - (slow - quick) * 0.6 * (me.w.stats.training / 100)) * (1 + me.pin * 0.5) * (me.wounds.arms ? 1.4 : 1);
}
