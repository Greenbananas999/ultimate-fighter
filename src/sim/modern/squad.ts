/** What a squad does from moment to moment: carry out its orders, move in rushes, go to ground, fall back, rally. */
import { FIRE, TRENCH } from "../balance";
import type { Leader } from "../../data/companies";
import { localWords } from "./places";
import { barrier, nextCover, sizeOf, slope, smoked, takeCover, underCover, type Spot } from "./ground";
import { gap, inFight, onFoot, standing, within, type Man, type Side, type Squad } from "./men";
import type { Battery } from "./artillery";
import type { Colonel } from "./colonel";
import type { Fight } from "./shooting";
import { maskedSpeed } from "./gas";
import { nearestCrater } from "./trench";

/** Things the whole company knows about. */
export interface CompanyNews { /** First shots fired by or at us. */ contact: number; /** The furthest step any squad of each group in the plan has reached: the rest of the group goes when one goes. */ steps: Map<number, number>; broke: number; lost: number; /** Its captain has called off his attack. */ halted: boolean }
export interface Battle extends Fight { /** A tank has broken a hole in a hedge. */ onGap: (at: Spot) => void; /** For each side, one entry per company (index 0 = the battalion's own, or the only company). */ news: [CompanyNews[], CompanyNews[]]; /** Every squad that has given way, and where. */ breaks: { t: number; side: Side; company: number; x: number; z: number }[]; batteries: [Battery | null, Battery | null]; colonels: [Colonel, Colonel]; attacking: [boolean, boolean]; log: (side: Side, kind: string, text: string, squad?: number) => void }

/** The company a squad is fighting with: its own, or the one it is lent to. */
export const withCompany = (s: Squad) => s.orders?.company || s.company;
export const newsOf = (b: Battle, s: Squad) => b.news[s.side][withCompany(s)];
export const bossOf = (b: Battle, s: Squad): Leader => b.companies[s.side].parts?.[withCompany(s) - 1]?.captain ?? b.companies[s.side].captain;
/** Has an enemy squad given way in this squad's part of the field? */
const enemyBroke = (b: Battle, s: Squad) => b.breaks.some((k) => k.side !== s.side && (!b.companies[s.side].parts || within(k, s, FIRE.EARSHOT)));
export function gaveWay(b: Battle, s: Squad) {
  newsOf(b, s).broke++;
  b.breaks.push({ t: b.t, side: s.side, company: withCompany(s), x: s.x, z: s.z });
}

export const ahead = (side: Side) => (side === 0 ? 1 : -1);
const foes = (b: Battle, s: Squad) => b.squads.filter((e) => e.side !== s.side && inFight(e) && !e.hull);
export const known = (b: Battle, e: Squad, within = FIRE.REMEMBER_SECONDS) => b.t - e.seenAt < within;

/** Send the men to places around the goal: along the nearest hedge if there is one, spread out if not. */
function place(b: Battle, s: Squad, goal: Spot, toward: Spot, reach: number) {
  const key = `${goal.x.toFixed(0)},${goal.z.toFixed(0)}`;
  if (s.placed === key) return;
  s.placed = key;
  s.goal = goal;
  if (b.t > 1) s.dugIn = false;
  s.arrived = false;
  const { spots, covered } = takeCover(b.field, goal, toward, s.ok.length, reach);
  s.covered = covered;
  // A trench or a shell hole shelters men wherever they are and however they got there, unlike a foxhole dug before the fight.
  s.sunken = underCover(b.field, spots[0]?.x ?? goal.x, spots[0]?.z ?? goal.z);
  // Keep left-hand men on the left so nobody crosses over, but let each team stay together.
  const dx = toward.x - goal.x, dz = toward.z - goal.z, side = (p: Spot) => p.x * -dz + p.z * dx;
  const order = [...spots].sort((p, q) => side(p) - side(q));
  const mid = (team: 0 | 1) => { const m = s.ok.filter((o) => o.team === team); return m.length ? m.reduce((n, o) => n + side(o), 0) / m.length : 0; };
  const flip = mid(0) > mid(1);
  [...s.ok].sort((p, q) => (flip ? q.team - p.team : p.team - q.team) || side(p) - side(q)).forEach((m, k) => (m.to = order[k]));
}

function front(b: Battle, s: Squad, from: Spot): Spot {
  const near = foes(b, s).filter((e) => known(b, e)).sort((p, q) => gap(from, { x: p.seenX, z: p.seenZ }) - gap(from, { x: q.seenX, z: q.seenZ }))[0];
  return near && gap(from, { x: near.seenX, z: near.seenZ }) < 130 ? { x: near.seenX, z: near.seenZ } : { x: from.x, z: from.z + ahead(s.side) * 80 };
}

export function threatened(b: Battle, s: Squad): boolean {
  if (b.t - s.underFire < 9) return true;
  const e = b.squads[s.target];
  return !!e && known(b, e, 8) && gap(s, { x: e.seenX, z: e.seenZ }) < 230;
}

/** Has the moment for this step of the plan come? */
function due(b: Battle, s: Squad, k: number): boolean {
  const step = s.orders!.steps[k], news = newsOf(b, s), since = b.t - s.stepAt, group = s.orders!.group;
  if (step.when !== "arrived" && s.arrived && (news.steps.get(group) ?? 0) >= k) return true;
  switch (step.when) {
    case "start": return true;
    case "time": return since >= step.value;
    case "arrived": return s.arrived;
    case "contact": return news.contact >= 0;
    case "enemy_pinned": return s.arrived && foes(b, s).some((e) => known(b, e) && e.pin > FIRE.RUSH_PIN * 0.8 && gap(s, e) < 170);
    case "flank_in": return enemyBroke(b, s) || b.squads.some((o) => o.side === s.side && standing(o) && !o.hull && o.orders && o.orders.group !== group && o.orders.company === s.orders!.company && o.orders.steps[o.step].do === "assault" && foes(b, o).some((e) => known(b, e) && gap(o, e) < FIRE.FLANK_CLOSE));
    case "enemy_breaks": return enemyBroke(b, s);
    case "we_waver": return news.broke > 1 || news.lost > 0.18;
  }
}

export function followPlan(b: Battle, s: Squad) {
  const o = s.orders!;
  for (let k = s.step + 1; k < o.steps.length; k++) {
    const next = o.steps[k], alarm = next.when === "we_waver" || next.when === "enemy_breaks";
    if (k > s.step + 1 && !alarm) continue;
    // Attackers who have been waiting in place for ages stop waiting for the perfect moment.
    const tired = k === s.step + 1 && next.do === "assault" && !alarm && b.attacking[s.side] && s.arrived && b.t - s.stepAt > FIRE.RUSH_PATIENCE * 2.4;
    if (!due(b, s, k) && !tired) continue;
    enter(b, s, k);
    return;
  }
}
export function enter(b: Battle, s: Squad, k: number) {
  const o = s.orders!, step = o.steps[k];
  s.step = k;
  s.stepAt = b.t;
  s.placed = "";
  s.arrived = false;
  s.leg = null;
  s.rush = false;
  s.waiting = -1;
  s.heldFire = step.do === "ambush";
  const steps = newsOf(b, s).steps;
  steps.set(o.group, Math.max(k, steps.get(o.group) ?? 0));
  if (step.note && o.lead) b.log(s.side, "order", `${bossOf(b, s).name}: “${localWords(step.note, b.field)}”`, s.i);
}

export function command(b: Battle, s: Squad) {
  // Too much fire: everyone goes flat until it eases.
  if (s.pinnedNow ? s.pin < FIRE.PIN_RESUMES : s.pin > FIRE.PIN_HALTS) {
    s.pinnedNow = !s.pinnedNow;
    if (s.pinnedNow && s.kind !== "hq" && (s.state === "bounding" || s.state === "rushing")) b.log(s.side, "pinned", `${s.name} are pinned down.`, s.i);
    if (s.pinnedNow) s.rush = false;
  }
  if (s.state === "fallingBack" || s.state === "rallying") return recover(b, s);
  if (s.kind === "hq" || !s.orders) return followMen(b, s);
  followPlan(b, s);
  const step = s.orders.steps[s.step];
  if (step.do === "assault") assault(b, s);
  else {
    const goal = step.x === null ? (s.placed ? s.goal : { x: s.x, z: s.z }) : { x: step.x, z: step.z! };
    place(b, s, goal, front(b, s, goal), 24);
    faceTheDanger(b, s);
    if (s.heldFire) {
      const near = foes(b, s).some((e) => known(b, e, 5) && gap(s, { x: e.seenX, z: e.seenZ }) < FIRE.AMBUSH_RANGE);
      const others = b.squads.some((o) => o.side === s.side && o !== s && o.orders?.steps[o.step].do === "ambush" && !o.heldFire && gap(o, s) < 200);
      if (near || others || b.t - s.underFire < 4) {
        s.heldFire = false;
        if (near) b.log(s.side, "ambush", `${s.name} spring the ambush!`, s.i);
      }
    }
  }
  if (s.pinnedNow) s.state = "pinned";
  else if (s.rush) s.state = "rushing";
  else if (!s.arrived) s.state = threatened(b, s) ? "bounding" : "moving";
  else s.state = s.heldFire ? "hiding" : s.target >= 0 && known(b, b.squads[s.target], 15) ? "firing" : "holding";
}

/** Shot at from the side? Shuffle round the corner of the field to face it. */
function faceTheDanger(b: Battle, s: Squad) {
  const e = b.squads[s.target];
  if (!s.arrived || s.pinnedNow || !e || !known(b, e, 6) || b.t - s.boundAt < 20) return;
  s.boundAt = b.t;
  const d = gap(s, { x: e.seenX, z: e.seenZ }), side = Math.abs(e.seenX - s.x) / (d || 1);
  if (d > 110 || side < 0.8) return;
  const goal = { x: s.x + 0.5, z: s.z };
  s.placed = "";
  place(b, s, goal, { x: e.seenX, z: e.seenZ }, 20);
}

/** Work forward hedge by hedge, shoot them down, then rush the last stretch. */
function assault(b: Battle, s: Squad) {
  const all = foes(b, s).filter((e) => known(b, e, 90)).sort((p, q) => near(s, p) - near(s, q)), e = all[0];
  // Nobody in sight: keep pushing towards the enemy's side of the field.
  const at: Spot = e ? { x: e.seenX, z: e.seenZ } : { x: s.x * (b.field.half ? 1 : 0.85), z: Math.max(60 - sizeOf(b.field).depth, Math.min(sizeOf(b.field).depth - 60, s.z + ahead(s.side) * 100)) };
  const d = gap(s, at);
  if (s.rush && e) {
    if (d < 7 || !known(b, e, 25)) {
      s.rush = false;
      s.leg = null;
      s.waiting = -1;
      return;
    }
    const key = `${at.x.toFixed(0)},${at.z.toFixed(0)}`;
    if (s.placed !== key) {
      s.placed = key;
      s.goal = at;
      s.ok.forEach((m, k) => (m.to = { x: at.x + ((k % 5) - 2) * 4, z: at.z + (k % 3) * 2 - 2 }));
    }
    s.arrived = false;
    return;
  }
  if (!s.leg) {
    const c = nextCover(b.field, s, at, 16, 20);
    if (!c && e && d <= rushFrom(b, s)) s.leg = { x: s.x, z: s.z };
    else if (c) s.leg = c;
    else {
      const go = Math.min(55, Math.max(10, d - 35));
      s.leg = { x: s.x + ((at.x - s.x) / (d || 1)) * go, z: s.z + ((at.z - s.z) / (d || 1)) * go };
    }
    s.placed = "";
    place(b, s, s.leg, at, 14);
    s.waiting = -1;
  }
  if (!s.arrived) return;
  if (s.waiting < 0) s.waiting = b.t;
  const waited = b.t - s.waiting;
  if (s.pinnedNow || waited < (e ? 25 : 4)) return;
  const last = e && d <= rushFrom(b, s) && !nextCover(b.field, s, at, 16, 20);
  if (!last) s.leg = null;
  else if (((e.pin > FIRE.RUSH_PIN || smoked(b.field, s.x, s.z, at.x, at.z)) && s.pin < 0.35) || waited > FIRE.RUSH_PATIENCE) {
    s.rush = true;
    s.placed = "";
    b.log(s.side, "rush", `${s.name} rush ${e.name}!`, s.i);
  }
}
const near = (s: Squad, e: Squad) => gap(s, { x: e.seenX, z: e.seenZ });

/** Lieutenants stay just behind their squads, the captain a bit further back. */
function followMen(b: Battle, s: Squad) {
  const mine = b.squads.filter((o) => o.side === s.side && (onFoot(o) || o.kind === "mg") && standing(o) && (s.platoon === 0 || o.platoon === s.platoon) && (s.company === 0 || o.company === s.company));
  if (mine.length) {
    const back = s.platoon ? 26 : 60;
    const at = { x: mine.reduce((n, o) => n + o.x, 0) / mine.length, z: mine.reduce((n, o) => n + o.z, 0) / mine.length - ahead(s.side) * back };
    if (!s.placed || gap(at, s.goal) > 32) {
      s.placed = "";
      place(b, s, at, { x: at.x, z: at.z + ahead(s.side) * 50 }, 16);
    }
  }
  s.state = s.pinnedNow ? "pinned" : s.arrived ? (s.target >= 0 ? "firing" : "holding") : threatened(b, s) ? "bounding" : "moving";
}

export function breakAway(b: Battle, s: Squad) {
  s.breaks++;
  s.rush = false;
  s.leg = null;
  s.placed = "";
  s.pinnedNow = false;
  if (onFoot(s)) gaveWay(b, s);
  const lost = 1 - s.ok.length / s.start;
  if (s.breaks > 2 || lost > FIRE.SPENT_SHARE) return giveUp(b, s, `${s.name} have had enough and pull out of the fight.`);
  s.state = "fallingBack";
  s.rallyAt = b.t + FIRE.RALLY_SECONDS;
  const deep = sizeOf(b.field).depth, z = Math.max(-deep + 12, Math.min(deep - 12, s.z - ahead(s.side) * FIRE.FALL_BACK));
  place(b, s, { x: s.x, z }, { x: s.x, z: z + ahead(s.side) * 60 }, 30);
  b.log(s.side, "break", `${s.name} fall back.`, s.i);
  for (const o of b.squads) if (o !== s && o.side === s.side && o.company === s.company && standing(o) && gap(o, s) < FIRE.NEIGHBOUR_REACH) o.nerve -= FIRE.NERVE_NEIGHBOUR;
}
export function giveUp(b: Battle, s: Squad, text: string) {
  s.state = "out";
  if (s.ok.length) b.log(s.side, "out", text, s.i);
  for (const m of s.ok) m.to = { x: m.x, z: -ahead(s.side) * (sizeOf(b.field).depth + 60) };
}
function recover(b: Battle, s: Squad) {
  if (s.arrived) s.state = "rallying";
  if (s.state !== "rallying" || b.t < s.rallyAt) return;
  if (s.nerve > FIRE.NERVE_RALLIED) {
    s.state = "holding";
    s.placed = "";
    b.log(s.side, "rally", `${s.name} are back on their feet.`, s.i);
    // Those who were waiting for a signal or attacking go on with it; everyone else goes back to his place.
  } else if (b.t > s.rallyAt + 150) giveUp(b, s, `${s.name} can't go on.`);
}

/** Move one squad's men and settle how low each of them keeps. */
/**
 * Attacking men of a trench army walk: the pace of the barrage lifts, loaded with sixty pounds of kit.
 * Everyone else moves at the usual rate.
 */
function walkShare(b: Battle, m: Man): number {
  return b.companies[m.side].trenches && b.attacking[m.side] && !m.squad.rush ? TRENCH.WALK : 1;
}
/** Seconds to get through a belt of wire: a long climb, or less for men with cutters. */
function wireTime(b: Battle, m: Man): number {
  return b.companies[m.side].trenches?.cutters ?? FIRE.CLIMB.wire;
}

/**
 * How close men get before the last rush. Men crossing no man's land walk nearly all the way: there was no
 * point running with sixty pounds of kit, and the charge was the last few yards into the trench.
 */
const rushFrom = (b: Battle, s: Squad) => (b.companies[s.side].trenches ? TRENCH.STORM_RANGE : FIRE.RUSH_RANGE);

/** A man pinned in the open crawls to the nearest shell hole, because anywhere is better than flat ground. */
function crawl(b: Battle, m: Man): boolean {
  const hole = nearestCrater(b.field, m);
  if (!hole) return false;
  const d = gap(m, hole);
  if (d < 1.2) return false;
  const go = Math.min(d, FIRE.WALK * TRENCH.CRAWL * b.dt);
  m.x += ((hole.x - m.x) / d) * go;
  m.z += ((hole.z - m.z) / d) * go;
  m.pose = "prone";
  return true;
}

export function moveMen(b: Battle, s: Squad) {
  const run = s.state === "rushing" || s.state === "fallingBack" || s.state === "out", danger = threatened(b, s), split = s.ok.some((m) => m.team !== s.ok[0].team);
  if (s.state === "bounding" && b.t - s.boundAt > FIRE.BOUND_SECONDS) {
    s.boundAt = b.t;
    s.bound = s.bound ? 0 : 1;
  }
  let there = 0;
  s.ok.forEach((m, k) => {
    if (m.hunt && !run && m.pin < FIRE.PIN_STOPS) {
      const far = gap(m, m.hunt);
      if (far > 1.5) step(b, m, far, true, m.hunt);
      else (m.pose = "kneel"), (m.climb = 0);
      there++;
      return;
    }
    const d = gap(m, m.to), team = split ? m.team : ((k % 2) as 0 | 1);
    if (d < 5) there++;
    const mayGo = run || s.state === "moving" || (s.state === "bounding" && team === s.bound) || (d < 5 && s.state !== "pinned");
    if (d > 0.7 && mayGo && (m.pin < FIRE.PIN_STOPS || run)) step(b, m, d, run || (danger && s.state !== "moving"));
    else if (m.pin > FIRE.PIN_STOPS && !s.covered && !s.sunken && !m.hunt && b.field.craters?.length && crawl(b, m)) {
      m.still = 0;
    } else {
      m.still += b.dt;
      m.climb = 0;
      m.pose = m.pin > FIRE.PIN_PRONE || (danger && !s.covered) || (s.state === "bounding" && !s.covered) || s.state === "pinned" ? "prone" : "kneel";
    }
  });
  if (s.ok.length && there >= s.ok.length * 0.75) s.arrived = true;
}
function step(b: Battle, m: Man, d: number, run: boolean, to = m.to) {
  m.still = 0;
  const dx = (to.x - m.x) / d, dz = (to.z - m.z) / d;
  m.facing = Math.atan2(dx, dz);
  m.pose = run ? "run" : "stand";
  if (m.climb > 0) {
    m.climb -= b.dt;
    if (m.climb > 0) return;
    m.climb = 0;
    m.x += dx * Math.min(d, 2.8);
    m.z += dz * Math.min(d, 2.8);
    return;
  }
  const pace = (run ? FIRE.RUN : FIRE.WALK) * walkShare(b, m) * maskedSpeed(m);
  const go = Math.min(d, pace * (1 - 0.4 * m.pin) * Math.max(FIRE.UPHILL_SLOWEST, 1 - Math.max(0, slope(b.field, m.x, m.z, dx, dz)) * FIRE.UPHILL) * b.dt), x = m.x + dx * go, z = m.z + dz * go;
  // Nobody strolls through a bank of earth and thorn: it takes a while to get over.
  const wall = barrier(b.field, m.x, m.z, m.x + dx * Math.min(d, go + 0.9), m.z + dz * Math.min(d, go + 0.9));
  if (wall) m.climb = (wall === "wire" ? wireTime(b, m) : FIRE.CLIMB[wall]) * (run ? 0.75 : 1);
  else [m.x, m.z] = [x, z];
}
