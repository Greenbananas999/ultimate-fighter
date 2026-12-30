/**
 * Team tactics: three or more men who carry the same kind of thing fight together, whatever army they come from (who fits
 * where is in src/data/tactic.ts). Shields make a wall and shove, slow guns fire all at once and go in with the bayonet, bows
 * loose together, men with big weapons rush in together. Each has its weak spot, and when it falls apart every man fights for
 * himself again. (Men with modern guns stand in no line at all: how half of them cover the other half is in halves.ts.)
 * What they are based on is in docs/team-tactics.md; every number is under TACTICS in balance.ts.
 */
import type { Tactic } from "../../data/schemas";
import { teamTactic } from "../../data/tactic";
import { SQUAD as S, TACTICS as T } from "../balance";
import { offLine, showing, type Spot } from "../cover/ground";
import { between } from "../rng";
import { blocked, frighten, shoot, strike, take } from "./blows";
import { aside, foes, gap, hasGun, jog, longReach, nearest, ready, standing, type Fight, type Man } from "./man";
import { arrive, goTo, turnTo } from "./move";
import { drift, drilled, hears, makeOwn, rhythm } from "./ragged";
import type { SquadEvent, Team } from "./types";

export interface Group extends Spot {
  team: Team;
  tactic: Exclude<Tactic, "coverfire">;
  /** From his left to his right as he looks at the enemy. The fallen are taken out and the others close up. */
  men: Man[];
  /** Which way the line faces. */
  yaw: number;
  /** Seconds an enemy has been at its side or back. */
  turned: number;
  /** Firing line and archers: what they are doing, since when, and how many volleys they have fired. */
  stage: "form" | "aim" | "fire" | "load";
  since: number;
  volleys: number;
  /** ...and whether this one has been noted down, for the camera. */
  called?: boolean;
  /** Shield wall: when it shoves next. */
  shove: number;
  /** ...and whom this shove has thrown back already. */
  shoved: Man[];
  /** Where the line was in the last second or so. (Not everybody starts and stops with it.) */
  trail: { t: number; x: number; z: number; yaw: number }[];
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const fileOf = (g: Group) => T.FILE[g.tactic];
/** How far ahead of the line a spot is, and how far to its right. */
const seen = (g: Group, p: Spot) => {
  const dx = p.x - g.x, dz = p.z - g.z, sin = Math.sin(g.yaw), cos = Math.cos(g.yaw);
  return { ahead: dx * sin + dz * cos, right: dz * sin - dx * cos };
};
const spotIn = (g: Spot & { yaw: number }, ahead: number, right: number): Spot => ({ x: g.x + Math.sin(g.yaw) * ahead - Math.cos(g.yaw) * right, z: g.z + Math.cos(g.yaw) * ahead + Math.sin(g.yaw) * right });
/** His place in the line: more or less. He is a moment behind it, and drifts a little to and fro. */
function slot(f: Fight, g: Group, m: Man): Spot {
  const then = g.trail.find((p) => p.t >= f.t - m.own!.lag * (m.met ? T.MINDS_HIS_PLACE : 1)) ?? g, off = drift(m, f.t);
  return spotIn(then, off.ahead, (g.men.indexOf(m) - (g.men.length - 1) / 2) * fileOf(g) + off.right);
}
/** The word is given. Each acts on it in his own time. */
const order = (f: Fight, g: Group, within: [number, number]) => g.men.forEach((m) => (m.word = hears(m, f.rng, within)));
const last = (g: Group) => Math.max(...g.men.map((m) => m.word));
/** Where the men of the team who aren't in it stand: on its wings, a step back, to keep enemies off its sides. */
export function wing(g: Group, k: number): Spot {
  const side = k % 2 ? 1 : -1;
  return spotIn(g, -T.WING_BACK, side * (((g.men.length - 1) / 2) * fileOf(g) + T.WING * (1 + Math.floor(k / 2))));
}

/** Guns that fire again at once: standing shoulder to shoulder in front of them is what people stopped doing. */
const quickGuns = (men: Man[]) => men.some((m) => m.arms.some((a) => a.spec?.lock === "cartridge"));

/** The men of a team who fit together form up, if there are enough of them. */
export function formUp(f: Fight, team: Team): Group | null {
  const mine = f.men.filter((m) => m.team === team), found = teamTactic(mine.map((m) => m.w)), against = foes(f, mine[0]);
  if (!found || found.tactic === "coverfire" || (found.tactic !== "volley" && quickGuns(against)) || (found.tactic === "charge" && against.some(hasGun))) return null;
  const tactic = found.tactic, men = found.who.map((k) => mine[k]);
  const g: Group = { team, tactic, men, x: team ? f.half : -f.half, z: 0, yaw: team ? -Math.PI / 2 : Math.PI / 2, turned: 0, stage: "form", since: 0, volleys: 0, shove: 0, shoved: [], trail: [] };
  for (const m of men) {
    m.group = g;
    m.own = makeOwn(m, f.rng);
    Object.assign(m, slot(f, g, m));
  }
  tell(f, g, "forms");
  return g;
}
export const tell = (f: Fight, g: { men: Man[]; tactic: Tactic }, what: SquadEvent["what"]) => f.log({ actor: g.men[0].i, action: "tactic", tactic: g.tactic, what });

/** From now on every man fights for himself: broken by the enemy, let loose to finish it, or charging. */
function end(f: Fight, g: Group, what: "charge" | "broken" | "loose") {
  if (g.men.length) tell(f, g, what);
  for (const m of g.men) {
    m.group = null;
    m.rethink = 0;
    if (what === "charge") {
      m.charging = true;
      m.loading = null;
      m.setsOff = f.t + hears(m, f.rng, T.SETS_OFF);
      if (g.tactic === "charge") m.rush = f.t + T.RUSH_LASTS;
      f.log({ actor: m.i, action: "charge" });
    }
  }
  f.groups[g.team] = null;
}

/** How disciplined these men are together, from 0 (hardly trained) to 1 (the best there are). */
const discipline = (men: Man[]) => drilled(men.reduce((n, m) => n + m.w.stats.training, 0) / men.length);
/** When one of them falls: do the others lose their nerve and stop fighting as one? */
export function loses(f: Fight, before: Man[], now: Man[]): boolean {
  const risk = T.SCATTER[0] + (T.SCATTER[1] - T.SCATTER[0]) * discipline(before);
  return before.some((m) => !now.includes(m) && f.rng() < risk);
}

/** A few times a second each line looks at itself and at the enemy, and moves. */
export function lead(f: Fight, team: Team, dt: number) {
  const g = f.groups[team];
  if (!g) return;
  const before = g.men;
  g.men = before.filter(standing);
  if (g.men.length < T.LEAST) {
    if (!g.men.length) g.men = before.slice(0, 1);
    return end(f, g, "broken");
  }
  const against = foes(f, g.men[0]), near = nearest(g, against);
  if (!near) return;
  // (Men in a wild charge who lose their nerve run in too early.)
  if (loses(f, before, g.men)) return end(f, g, g.tactic === "charge" ? "charge" : "broken");
  // The line comes round to face whoever is nearest, slowly: that is its weak spot.
  const close = against.filter((m) => gap(g, m) < gap(g, near) + 4), at = { x: close.reduce((n, m) => n + m.x, 0) / close.length, z: close.reduce((n, m) => n + m.z, 0) / close.length };
  g.yaw = wrap(g.yaw + clamp(wrap(Math.atan2(at.x - g.x, at.z - g.z) - g.yaw), -T.WHEEL * dt, T.WHEEL * dt));
  g.trail.push({ t: f.t, x: g.x, z: g.z, yaw: g.yaw });
  if (g.trail.length > 60) g.trail.shift();
  if (g.tactic === "volley") muskets(f, g, against, near, dt);
  else if (g.tactic === "arrows") archers(f, g, against, near, dt);
  else if (g.tactic === "charge") pack(f, g, near, dt);
  else wall(f, g, against, dt);
}
/** His place in the line, or right beside it if a tree or a rock is standing there. */
function place(f: Fight, g: Group, m: Man): Spot {
  const at = slot(f, g, m), p = f.pieces.find((q) => gap(q, at) < q.r + T.CLEAR);
  if (!p) return at;
  const d = gap(p, m) || 1, out = p.r + T.CLEAR;
  return { x: p.x + ((m.x - p.x) / d) * out, z: p.z + ((m.z - p.z) / d) * out };
}
/** To his place: straight there, or round what is in the way. */
function toPlace(f: Fight, g: Group, m: Man, speed: number, dt: number) {
  const at = place(f, g, m);
  if (gap(m, at) > 0.4 && f.pieces.some((p) => gap(p, m) < 3 && offLine(p, m, at) < p.r + 0.3)) goTo(f, m, at, speed, dt);
  else arrive(f, m, at, speed, dt);
}
/** How far the man who is most out of place still has to go. */
const untidy = (f: Fight, g: Group) => Math.max(...g.men.map((m) => gap(m, place(f, g, m))));
function step(f: Fight, g: Group, by: number, dt: number) {
  g.x += Math.sin(g.yaw) * by * dt;
  g.z += Math.cos(g.yaw) * by * dt;
  g.x = clamp(g.x, -f.half - 1, f.half + 1);
}

// ── Shield wall ────────────────────────────────────────────
function wall(f: Fight, g: Group, against: Man[], dt: number) {
  // An enemy at its side or back for too long, and it falls apart.
  const round = against.some((e) => g.men.some((m) => gap(m, e) < T.AT_ITS_SIDE && Math.abs(wrap(Math.atan2(e.x - m.x, e.z - m.z) - g.yaw)) > T.SIDE));
  g.turned = Math.max(0, g.turned + (round ? dt : -dt * 0.5));
  if (g.turned > T.TURNED[0] + (T.TURNED[1] - T.TURNED[0]) * discipline(g.men)) return end(f, g, "broken");
  // Few enemies left, or nobody can get at anybody: after them, every man for himself.
  if (against.length <= g.men.length * T.FINISH || f.t - f.struck > T.PATIENCE) return end(f, g, "loose");
  const half = ((g.men.length - 1) / 2) * fileOf(g) + 1.5, front = Math.min(...against.map((m) => seen(g, m)).filter((s) => s.ahead > -0.5 && Math.abs(s.right) < half).map((s) => s.ahead), 99);
  const want = g.men.filter(longReach).length * 2 >= g.men.length ? S.SPEAR_STANCE : S.BLADE_STANCE, slow = Math.min(...g.men.map((m) => jog(f, m)));
  // Under fire there is no time to walk.
  const shotAt = against.some((m) => m.far.some((a) => a.loaded > 0)), pace = slow * (shotAt ? T.DOUBLE : T.MARCH);
  if (untidy(f, g) < T.TIDY) step(f, g, clamp((front - want) * 1.5, -T.GIVES, front > S.CONTACT ? pace : Math.min(pace, T.PRESS)), dt);
  if (f.t >= g.shove) callShove(f, g, against);
  for (const m of g.men) if (f.t >= m.shoves) shove(f, g, m, against);
}

const shovedBy = (m: Man, against: Man[]) => nearest(m, against.filter((x) => gap(m, x) < T.SHOVE_REACH && aside(m, x) < S.SIDE));
/** All together, or nearly, with the whole weight behind the shields. */
function callShove(f: Fight, g: Group, against: Man[]) {
  const men = g.men.filter((m) => shovedBy(m, against));
  if (!men.length) return;
  g.shove = f.t + between(f.rng, ...T.SHOVE_EVERY);
  g.shoved = [];
  tell(f, g, "shove");
  order(f, g, T.HEAVES);
  for (const m of men) {
    m.shoves = f.t + m.word;
    m.cooldown = Math.max(m.cooldown, m.word + 0.35);
  }
}
function shove(f: Fight, g: Group, m: Man, against: Man[]) {
  m.shoves = Infinity;
  const e = shovedBy(m, against);
  // (Two shields against one man throw him back no further than one.)
  if (e && !g.shoved.includes(e)) {
    g.shoved.push(e);
    const d = gap(m, e) || 1, firm = e.group ? T.SHOVE_LINE : 1;
    e.vx += ((e.x - m.x) / d) * T.SHOVE_SPEED * firm;
    e.vz += ((e.z - m.z) / d) * T.SHOVE_SPEED * firm;
    e.cooldown = Math.max(e.cooldown, T.SHOVE_STUNS * firm);
    f.log({ actor: m.i, target: e.i, action: "shove" });
  }
}

/** A man in the wall: in his place, facing front, striking at whoever is in front of it. */
function holdTheLine(f: Fight, g: Group, me: Man, dt: number) {
  const against = foes(f, me), front = (m: Man) => Math.abs(wrap(Math.atan2(m.x - me.x, m.z - me.z) - g.yaw));
  const cost = (m: Man) => gap(me, m) + front(m) * 1.5;
  const foe = against.filter((m) => gap(me, m) < S.SPEAR_REACH && front(m) < T.SIDE).sort((a, b) => cost(a) - cost(b))[0] ?? against.reduce((a, b) => (cost(b) < cost(a) ? b : a)), d = gap(me, foe);
  me.foe = foe;
  me.pose = "stand";
  me.behind = me.to = null;
  // (The man at the end may turn to an enemy at his side. The others keep facing front.)
  const atTheEnd = me === g.men[0] || me === g.men[g.men.length - 1], ahead = g.yaw + drift(me, f.t).looks;
  turnTo(me, d < S.SPEAR_REACH && (atTheEnd || front(foe) < T.SIDE) ? foe : { x: me.x + Math.sin(ahead) * 5, z: me.z + Math.cos(ahead) * 5 }, dt);
  toPlace(f, g, me, jog(f, me), dt);
  const arm = ready(me, d);
  if (arm && (!arm.spec || (arm.spec.pistol && d < T.PISTOL)) && me.cooldown === 0 && d > S.CONTACT * 0.6 && d < arm.reach * 0.8 && !blocked(f, me, foe)) return shoot(f, me, foe, arm);
  // They don't all strike the moment the enemy is there, nor to one beat after that.
  if (d < S.SPEAR_REACH && !me.met) me.cooldown = Math.max(me.cooldown, hears(me, f.rng, T.PICKS_HIS_MOMENT));
  me.met = d < S.SPEAR_REACH + (me.met ? 0.5 : 0);
  if (d < S.SPEAR_REACH) {
    if (strike(f, me, foe)) me.cooldown *= rhythm(me, f.rng, T.RHYTHM);
  }
  else if (d < S.CONTACT || !arm) {
    const spear = me.w.weapons.find((w) => w.range === "mid");
    if (spear) take(f, me, spear);
  }
}

// ── Firing line ────────────────────────────────────────────────────────
const gunOf = (m: Man) => m.arms.find((a) => a.spec);
function muskets(f: Fight, g: Group, against: Man[], near: Man, dt: number) {
  const far = gap(g, near), next = (stage: Group["stage"]) => {
    g.stage = stage;
    g.since = f.t;
  }, waited = f.t - g.since, bows = against.some((m) => m.far.some((a) => !a.spec && a.loaded > 0)), reach = Math.min(bows ? 99 : T.VOLLEY_AT, ...g.men.map((m) => gunOf(m)!.reach * T.VOLLEY_REACH));
  // Too close to load or to form up: at them.
  if (far < T.TOO_CLOSE && g.stage !== "fire" && !(g.stage === "aim" && g.men.some((m) => gunOf(m)!.loaded))) return end(f, g, "charge");
  if (g.stage === "form") {
    if (far > reach && untidy(f, g) < T.TIDY) step(f, g, Math.min(...g.men.map((m) => jog(f, m))) * T.ADVANCE, dt);
    if (waited > T.STUCK) return end(f, g, "loose");
    if (far <= reach && (untidy(f, g) < 0.4 || waited > T.FORMS_IN)) next("aim");
  } else if (g.stage === "aim") {
    // Hold fire until they are close, unless they shoot too or don't come.
    const danger = against.some((m) => m.far.some((a) => a.loaded > 0 && a.reach > far)), inSight = against.some((e) => showing(g.men[0], e, f.pieces).share > 0.3);
    if (waited < T.AIM || (!inSight && waited < T.WAITS)) return;
    if (danger || far < T.WHITES_OF_EYES || waited > T.WAITS) {
      next("fire");
      order(f, g, T.RIPPLE);
      g.called = false;
    }
  } else if (g.stage === "fire") {
    if (waited < last(g) + 0.3) return;
    const fired = g.men.filter((m) => !gunOf(m)!.loaded).length;
    if (fired) {
      g.volleys++;
      // The crash of it, and men going down all at once, checks everybody who is coming on in the open.
      for (const e of against) if (seen(g, e).ahead > 0 && gap(g, e) < T.SHOCK_REACH && showing(g.men[0], e, f.pieces).share > 0.5) {
        frighten(e, T.SHOCK * fired, f);
        e.reels = f.t + T.REELS * (fired / S.MAX_TEAM);
      }
    }
    // Load again, or in with the bayonet? Loading needs time, and an enemy who isn't already on his way. (Archers would shoot ten arrows meanwhile.)
    const slowest = Math.max(...g.men.map((m) => gunOf(m)!.spec!.reload)), coming = against.filter((m) => !m.far.some((a) => a.loaded > 0 || a.reloads > 0)), soon = bows ? 0 : Math.min(...coming.map((m) => gap(g, m) / T.THEY_COME));
    if (g.volleys < T.VOLLEYS && soon > slowest * T.LOADS && !quickGuns(against) && g.men.every((m) => gunOf(m)!.reloads > 0 || gunOf(m)!.loaded)) {
      next("load");
      order(f, g, T.RIPPLE);
    }
    // (Against quick guns and bows it is no use standing in the open: one volley, and then every man finds cover.)
    else if (bows || quickGuns(against)) end(f, g, "loose");
    else end(f, g, "charge");
  } else if (g.men.every((m) => gunOf(m)!.loaded > 0) || (waited > Math.max(...g.men.map((m) => gunOf(m)!.spec!.reload)) * T.LOADS * (1 + T.RHYTHM) + 1.5 && g.men.some((m) => gunOf(m)!.loaded))) next("aim"); // (it doesn't wait long for a man with a bad arm)
}

/** A man in the firing line: in his place, and everything on the word of command. */
function inTheRanks(f: Fight, g: Group, me: Man, dt: number) {
  const arm = gunOf(me)!, against = foes(f, me), right = seen(g, me).right;
  me.pose = "stand";
  me.behind = me.to = null;
  // Each takes the man in front of him.
  const cost = (m: Man) => Math.abs(seen(g, m).right - right) + gap(me, m) * 0.15 + (1 - showing(me, m, f.pieces).share) * 8 + g.men.filter((o) => o !== me && o.foe === m).length * T.SHARE_OUT;
  if (!me.foe || !standing(me.foe) || f.t >= me.rethink) {
    me.foe = against.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    me.rethink = f.t + between(f.rng, ...S.RETHINK);
  }
  turnTo(me, me.foe, dt);
  toPlace(f, g, me, jog(f, me), dt);
  take(f, me, arm.weapon);
  if (g.stage === "fire" && arm.loaded && me.cooldown === 0 && f.t - g.since >= me.word && !against.some((e) => e !== me.foe && gap(me, e) < 1 && offLine(e, me, me.foe!) < 0.3)) {
    if (!g.called) tell(f, g, "volley");
    g.called = true;
    shoot(f, me, me.foe, arm);
  }
  if ((g.stage !== "load" && !me.loading) || arm.loaded) return;
  if (!me.loading) {
    if (f.t - g.since < me.word) return;
    me.loading = { arm, left: arm.spec!.reload * T.LOADS * rhythm(me, f.rng, T.RHYTHM) * (me.wounds.arms ? 1.35 : 1) };
    return f.log({ actor: me.i, action: "reload", weapon: arm.weapon.name });
  }
  me.loading.left -= dt;
  if (me.loading.left > 0) return;
  arm.loaded = arm.spec!.shots;
  arm.reloads--;
  me.loading = null;
  f.log({ actor: me.i, action: "reloaded", weapon: arm.weapon.name });
}

// ── Archers ────────────────────────────────────────────────────────────
/** They stand and draw, wait for the slowest, and loose together. When somebody gets close every man looks after himself. */
function archers(f: Fight, g: Group, against: Man[], near: Man, dt: number) {
  const far = gap(g, near), bows = g.men.filter((m) => ready(m, far));
  if (far < T.ARROWS_UNTIL || g.men.every((m) => !m.far.some((a) => a.loaded > 0)) || against.length <= g.men.length * T.FINISH) return end(f, g, "loose");
  if (bows.length < g.men.length && untidy(f, g) < T.TIDY) return step(f, g, Math.min(...g.men.map((m) => jog(f, m))) * T.ADVANCE, dt);
  const waited = f.t - g.since, next = (stage: Group["stage"]) => {
    g.stage = stage;
    g.since = f.t;
  };
  if (g.stage === "fire") {
    if (waited > last(g) + 0.1) next("aim");
  } else if (g.men.every((m) => m.cooldown === 0) && waited > T.DRAWS) {
    next("fire");
    order(f, g, T.LOOSE_IN);
  }
}
function onTheWord(f: Fight, g: Group, me: Man, dt: number) {
  const against = foes(f, me);
  me.pose = "stand";
  me.behind = me.to = null;
  const cost = (m: Man) => gap(me, m) + (1 - showing(me, m, f.pieces).share) * 10 + (blocked(f, me, m) ? 9 : 0) + g.men.filter((o) => o !== me && o.foe === m).length * T.SHARE_OUT;
  if (!me.foe || !standing(me.foe) || f.t >= me.rethink) {
    me.foe = against.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    me.rethink = f.t + between(f.rng, ...S.RETHINK);
  }
  turnTo(me, me.foe, dt);
  toPlace(f, g, me, jog(f, me), dt);
  const arm = ready(me, gap(me, me.foe));
  if (g.stage !== "fire" || !arm || arm.spec || me.cooldown > 0 || f.t - g.since < me.word || blocked(f, me, me.foe)) return;
  // (There are many volleys. Only one is noted down for the camera, once the camera has shown the field.)
  if (!g.called && f.t > T.CALLED_AT) {
    tell(f, g, "volley");
    g.called = true;
  }
  shoot(f, me, me.foe, arm);
}

// ── Wild charge ────────────────────────────────────────────────────────
/** They come on together, and from a few steps away they all run in at once. */
function pack(f: Fight, g: Group, near: Man, dt: number) {
  const far = gap(g, near), pistols = g.men.some((m) => m.arms.some((a) => a.spec && a.loaded > 0));
  // (Men with pistols fire them first, and then go in.)
  if (far < (pistols ? T.PISTOLS_UNTIL : T.RUSH_FROM)) return end(f, g, "charge");
  if (pistols && far < T.PISTOL) return;
  if (untidy(f, g) < T.TIDY * 1.5) step(f, g, Math.min(...g.men.map((m) => jog(f, m))) * T.DOUBLE, dt);
}
/** The first blow of a man who comes in at a run: harder, and it knocks a hole in a wall. How many times as hard? */
export function impact(f: Fight, me: Man, foe: Man): number {
  if (f.t >= me.rush) return 1;
  me.rush = 0;
  const g = foe.group;
  foe.cooldown = Math.max(foe.cooldown, T.IMPACT_STUNS);
  if (g?.tactic === "shieldwall") g.turned += T.IMPACT_SPLITS;
  return T.IMPACT;
}

/** What a man in a line does. */
export function drill(f: Fight, me: Man, dt: number) {
  const g = me.group!;
  if (!foes(f, me).length) return arrive(f, me, me, 0, dt); // (the last of them has just fallen)
  if (g.tactic === "volley") inTheRanks(f, g, me, dt);
  else if (g.tactic === "arrows") onTheWord(f, g, me, dt);
  else holdTheLine(f, g, me, dt);
}
/** How many men of his own line stand right beside him. */
export const beside = (m: Man): number => (m.group ? m.group.men.filter((o) => o !== m && standing(o) && gap(o, m) < T.BESIDE).length : 0);
