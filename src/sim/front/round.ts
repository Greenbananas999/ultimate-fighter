/**
 * One round of Front mode, hour by hour: from one set of orders to the next. Pure and deterministic: the same state,
 * orders, seed and watched Firefights always give the same days, which is how a watched fight can change the past few hours.
 */
import type { FrontOrder, Side } from "../../data/fronts";
import { FRONT as F } from "../balance";
import { makeRng, type Rng } from "../rng";
import { bleed, capture, compare, fightAnHour, wantOf } from "./combat";
import { levelBack, manTheLine, mayEnter, tidy, wayHome, widen } from "./line";
import { aim, giveOrders, modeOf, nextStep, setGoal, wayOut } from "./orders";
import { copyState, foesAt, friendsAt, isDay, look, onMap, place, STATUSES, taskOf, weatherAt, type Clash, type FrontEvent, type Picture, type State, type Unit } from "./state";
import { feed } from "./supply";
import { apart, around, direction, hours, nameSpot, other, plural, says, type World } from "./world";

/** What happened in a Firefight somebody watched, put back into the battle at that hour. */
export interface Watched { hour: number; hex: number; side: Side; /** Did the attacker win? null = neither. */ won: boolean | null; attacker: number; defender: number; /** Men each battalion lost. */ lost: [number, number] }

/** Per unit: x, y (km), men, tanks, nerve, supply, tiredness, status, cut off. */
export const UNIT_FIELDS = 9;
export interface Snap { hour: number; units: Float32Array; owner: Int8Array; clashes: Clash[] }
export interface Round { from: State; to: State; snaps: Snap[]; events: FrontEvent[]; key: { hour: number; hex: number; side: Side } | null }

export function runRound(w: World, start: State, orders: [FrontOrder[], FrontOrder[]], seed: number, watched: Watched[] = []): Round {
  const s = copyState(start), events: FrontEvent[] = [], snaps = [snap(w, s)], end = Math.min(w.front.hours, start.hour + w.front.roundHours);
  giveOrders(s, 0, orders[0]);
  giveOrders(s, 1, orders[1]);
  for (const u of s.units) if (["hold", "surround", "reserve"].includes(taskOf(u))) u.goal = -1; // a new day, a fresh look at the line
  const worth = new Map<string, { hour: number; hex: number; side: Side; v: number; hours: number }>();
  while (s.hour < end) {
    anHour(w, s, makeRng((seed ^ Math.imul(s.hour + 1, 2654435761)) >>> 0), events, watched);
    snaps.push(snap(w, s));
    for (const c of s.clashes) {
      if (c.seen !== s.hour || s.hour - start.hour < 2 || s.hour > end - 2) continue;
      const k = `${c.side}${c.hex}`, at = w.placeAt[c.hex], close = Math.min(...w.places.filter((p) => p.worth).map((p) => apart(w, p.hex, c.hex))), old = worth.get(k);
      const v = (c.attackers.length + c.defenders.length) * 0.5 + (at >= 0 ? 1 + w.places[at].worth : 0) + Math.max(0, 3 - close) * 0.5 + 2 / (1 + Math.abs(Math.log2(Math.max(0.05, c.odds) / F.NEEDED))) - (c.night ? 2 : 0);
      // Not before it has properly started.
      if (!old) worth.set(k, { hour: s.hour, hex: c.hex, side: c.side, v, hours: 1 });
      else { old.hours++; if (v > old.v || old.hours === 2) Object.assign(old, { hour: s.hour, v: Math.max(v, old.v) }); }
    }
  }
  const key = [...worth.values()].filter((x) => x.hours >= 2).sort((a, b) => b.v - a.v || a.hex - b.hex)[0];
  return { from: start, to: s, snaps, events, key: key ? { hour: key.hour, hex: key.hex, side: key.side } : null };
}

export function snap(w: World, s: State): Snap {
  const units = new Float32Array(s.units.length * UNIT_FIELDS);
  for (const u of s.units) {
    // On the march it is part of the way to the next cell. In an attack it leans on the enemy.
    const t = u.next < 0 ? 0 : u.status === "attacking" ? 0.3 : u.needs ? Math.min(1, u.gone / u.needs) : 0, n = u.next < 0 ? u.hex : u.next;
    units.set([w.x[u.hex] + (w.x[n] - w.x[u.hex]) * t, w.y[u.hex] + (w.y[n] - w.y[u.hex]) * t, u.men, u.tanks, u.nerve, u.supply, u.tired, STATUSES.indexOf(u.status), Number(u.cut)], u.i * UNIT_FIELDS);
  }
  return { hour: s.hour, units, owner: s.owner.slice(), clashes: s.clashes.filter((c) => c.seen === s.hour).map((c) => ({ ...c, attackers: [...c.attackers], defenders: [...c.defenders] })) };
}

function anHour(w: World, s: State, rng: Rng, events: FrontEvent[], watched: Watched[]) {
  s.hour++;
  const f = w.front, day = isDay(f, s.hour), sky = weatherAt(f, s.hour), log = (side: Side, kind: FrontEvent["kind"], text: string, hex: number, big = false) => events.push({ hour: s.hour, side, kind, text, hex, big });
  let p = look(w, s);
  arrive(w, s, p, log);
  for (const x of watched) if (x.hour === s.hour) watchedFight(w, s, x, log);
  if (s.hour % 6 === 1) feed(w, s, p, log);

  if (s.hour % 3 === 1) manTheLine(w, s, 0), manTheLine(w, s, 1);

  // Broken units come back when they have had time, if anyone is left.
  for (const u of s.units) if (u.status === "broken" && s.hour >= u.brokenUntil) Object.assign(u, { status: "ready", nerve: Math.max(u.nerve, 28), goal: -1, next: -1 });

  // Everyone decides where to go, then the attacks are sorted out cell by cell.
  const intents = new Map<string, Unit[]>(), turn = s.units.filter(onMap).map((u) => ({ u, k: rng() })).sort((a, b) => a.k - b.k).map((x) => x.u);
  for (const u of turn) {
    if (u.status === "spent" && s.hour >= u.spentUntil) u.status = "ready";
    decide(w, s, p, u);
    if (u.next >= 0 && u.status !== "broken" && foesAt(p, u.next, u.side).length) {
      const k = `${u.side}${u.next}`;
      intents.set(k, [...(intents.get(k) ?? []), u]);
    }
  }
  const attacking = new Set<number>(), fighting = new Set<number>(), busy = new Map<string, number>(), begun: { hex: number; side: Side; who: Unit[]; foes: Unit[] }[] = [];
  const engaged = new Set([...intents.values()].flat().concat([...intents.keys()].flatMap((k) => foesAt(p, Number(k.slice(1)), Number(k[0]) as Side))));
  for (const u of engaged) busy.set(u.division, (busy.get(u.division) ?? 0) + 1);
  for (const [k, who] of intents) {
    const side = Number(k[0]) as Side, hex = Number(k.slice(1)), foes = foesAt(p, hex, side), can = who.filter((u) => s.hour >= u.spentUntil && u.supply > 0.04 && !attacking.has(u.i));
    if (!can.length) {
      for (const u of who) if (u.status !== "spent") u.status = "ready";
      continue;
    }
    // Two units can't attack each other's cells at once: whoever moved first has the initiative.
    const free = can.filter((u) => !fighting.has(u.i) || u.status === "attacking");
    if (!free.length) continue;
    const { attack, defend } = compare(w, s, hex, free, foes, busy), odds = attack / defend, old = s.clashes.find((c) => c.hex === hex && c.side === side), want = Math.min(...free.map((u) => wantOf(side, w, u)));
    if (!old && odds < want && !(odds > want * F.WAIT_SHARE && free.some((u) => u.waited >= F.WAIT))) {
      for (const u of free) (u.waited++, (u.status = "ready"));
      continue;
    }
    begun.push({ hex, side, who: free, foes });
    for (const u of free) attacking.add(u.i), fighting.add(u.i);
    for (const u of foes) fighting.add(u.i);
  }

  for (const b of begun) {
    const who = b.who.filter((u) => onMap(u) && u.status !== "broken" && u.next === b.hex), foes = b.foes.filter((u) => onMap(u) && u.hex === b.hex);
    if (!who.length) continue;
    if (!foes.length) continue; // they left before it began
    let c = s.clashes.find((x) => x.hex === b.hex && x.side === b.side);
    if (!c) s.clashes.push((c = { hex: b.hex, side: b.side, push: 0, limit: 1, since: s.hour, seen: s.hour, attackers: [], defenders: [], odds: 1, night: !day }));
    Object.assign(c, { seen: s.hour, attackers: who.map((u) => u.i), defenders: foes.map((u) => u.i), night: !day });
    for (const u of who) Object.assign(u, { status: "attacking", dug: 0, waited: 0, quietAt: s.hour });
    for (const u of foes) Object.assign(u, { status: u.status === "broken" ? "broken" : "defending", quietAt: s.hour });
    fightAnHour(w, s, c, who, foes, busy, rng);
    for (const u of [...who, ...foes]) (u.tired = Math.min(100, u.tired + F.TIRED_FIGHT * (day ? 1 : (f.night ?? 0.5)))), (u.supply = Math.max(0, u.supply - F.SHOOT * (day ? 1 : 0.4)));
    settle(w, s, p, c, who, foes, log);
    p = look(w, s);
  }
  s.clashes = s.clashes.filter((c) => c.push < Infinity && c.push > -1 && s.hour - c.seen < 6);
  for (const c of s.clashes) if (c.seen !== s.hour) c.push *= 0.8;

  for (const u of turn) if (onMap(u) && !attacking.has(u.i)) march(w, s, p, u, day, sky.move, sky.air[other(u.side)]);
  p = look(w, s);
  hold(w, s, p, log);
  for (const u of s.units) rest(w, s, u, fighting.has(u.i), onMap(u) && !!p.near[other(u.side)][u.hex], log);
}

function arrive(w: World, s: State, p: Picture, log: Log) {
  for (const u of s.units) {
    if (u.status !== "coming" || s.hour < u.arrives) continue;
    const ok = (h: number) => !w.sea[h] && s.owner[h] === u.side && !foesAt(p, h, u.side).length && friendsAt(p, h, u.side).length < w.front.stack, spot = arrival(w, u, ok);
    if (spot < 0) continue; // the road in is blocked: try again next hour
    Object.assign(u, { hex: spot, status: "ready", goal: -1, next: -1, quietAt: s.hour });
    if (!u.order) u.order = null;
    place(w, p, u);
    if (!s.units.some((o) => o !== u && o.division === u.division && o.side === u.side && onMap(o))) log(u.side, "arrive", `${w.front.sides[u.side].divisions.find((d) => d.id === u.division)!.name} reaches the battlefield ${near(w, u.hex)}.`, u.hex, true);
  }
}
function arrival(w: World, u: Unit, ok: (h: number) => boolean): number {
  let best = -1, least = 9;
  for (let h = 0; h < w.n; h++) {
    const d = apart(w, h, u.hex);
    if (d < least && ok(h)) [best, least] = [h, d];
  }
  return best;
}
const near = (w: World, h: number) => { const n = nameSpot(w, h); return /km/.test(n) ? n : `at ${n}`; };
type Log = (side: Side, kind: FrontEvent["kind"], text: string, hex: number, big?: boolean) => void;

/** Where to next? */
function decide(w: World, s: State, p: Picture, u: Unit) {
  const task = taskOf(u), foe = other(u.side);
  if (u.status === "broken") {
    if (u.next < 0 || s.hour % 4 === 0) u.next = p.near[foe][u.hex] || s.clashes.some((c) => c.hex === u.hex) ? wayOut(w, s, p, u, foesNear(w, p, u)) : -1;
    return;
  }
  // The line comes first: out of a pocket, back level with the neighbours, or off to a stretch nobody is watching.
  const free = u.status !== "attacking" && u.status !== "defending", back = levelBack(w, s, p, u);
  if (back >= 0) return void ((u.next = back), (u.gone = u.next === back ? u.gone : 0), (u.goal = -1));
  if (u.cut && free && w.placeAt[u.hex] < 0) u.post = wayHome(w, s, u);
  if (u.post >= 0 && free) {
    if (u.post === u.hex) return void (u.next = -1);
    const step = nextStep(w, s, p, u, u.post, !u.cut);
    if (step !== u.next) (u.next = step), (u.gone = 0);
    if (step >= 0 && !u.cut && step !== u.post && foesAt(p, step, u.side).length) u.next = -1;
    return;
  }
  const at = aim(w, u);
  // Taken: on to the second place, or settle down here.
  if (task === "attack" && at >= 0 && s.owner[at] === u.side && !around(w, at).some((h) => foesAt(p, h, u.side).length)) {
    if (!u.leg && u.order!.then) Object.assign(u, { leg: 1, goal: -1 });
    else if (u.goal === at && u.hex !== at) u.goal = -1;
  }
  if (u.goal < 0 || (task !== "attack" && u.goal !== u.hex && s.hour % 6 === 0 && foesAt(p, u.goal, u.side).length)) setGoal(w, s, p, u);
  if (task === "delay" && u.status === "defending") {
    const c = s.clashes.find((x) => x.hex === u.hex);
    if (c && c.push > 0.35) {
      u.next = wayOut(w, s, p, u, foesNear(w, p, u));
      u.gone = 0;
      return;
    }
    u.next = -1;
    return;
  }
  if (task === "delay" && p.near[foe][u.hex] && u.dug > 0.1) return void (u.next = -1); // stands until pushed
  if ((task === "hold" || task === "reserve") && u.status === "defending") return void (u.next = -1);
  // A reserve hits back at an enemy who has come too far.
  if (task === "reserve" && u.nerve > 40 && s.hour % 3 === 0) {
    const h = around(w, u.hex).find((o) => foesAt(p, o, u.side).length);
    if (h !== undefined) return void ((u.next = h), (u.gone = 0));
  }
  if (u.next >= 0 && s.hour % 4 && !(u.next === u.hex) && u.status !== "spent") return; // keep going the way we were going
  const shy = task !== "attack" && task !== "surround";
  let step = nextStep(w, s, p, u, u.goal, shy, shy ? undefined : (h) => mayEnter(w, s, p, u, h));
  // Too far ahead of the others to go straight on: widen the hole, or wait for them.
  if (!shy && u.goal !== u.hex && p.near[foe][u.hex] && (step < 0 || apart(w, step, u.goal) >= apart(w, u.hex, u.goal))) step = widen(w, s, p, u, u.goal);
  if (step !== u.next) (u.next = step), (u.gone = 0);
  if (shy && step >= 0 && foesAt(p, step, u.side).length && task !== "reserve") u.next = -1;
}
const foesNear = (w: World, p: Picture, u: Unit) => around(w, u.hex).filter((h) => foesAt(p, h, u.side).length);

function march(w: World, s: State, p: Picture, u: Unit, day: boolean, sky: number, air: number) {
  if (u.next < 0 || foesAt(p, u.next, u.side).length) {
    if (u.status === "marching") u.status = "ready";
    return;
  }
  if (friendsAt(p, u.next, u.side).length >= w.front.stack) return void (u.gone = Math.min(u.gone + 0.5, u.needs)); // traffic jam
  const d = direction(w, u.hex, u.next), mode = modeOf(w, s, u), foe = other(u.side);
  if (d < 0 || (u.status !== "broken" && !u.cut && !mayEnter(w, s, p, u, u.next))) return void (u.next = -1);
  u.needs = (hours(w, u.hex, d, mode) * (p.near[foe][u.next] ? F.NEAR_ENEMY : 1) * (s.owner[u.next] === u.side ? 1 : 1.2)) / sky / (day ? 1 : Math.max(F.NIGHT_MARCH, w.front.night ?? 0)) * (day ? 1 + F.AIR_ROADS * air : 1);
  if (mode !== "foot" && u.supply < 0.12) u.needs *= 4; // out of petrol: on foot, or towed
  u.needs *= 1 + Math.max(0, u.tired - 60) / 60;
  u.gone++;
  u.dug = 0;
  if (u.status !== "broken") u.status = "marching";
  u.tired = Math.min(100, u.tired + F.TIRED_MARCH);
  if (mode !== "foot" && mode !== "truck") u.supply = Math.max(0, u.supply - F.DRIVE);
  if (u.gone < u.needs) return;
  const there = p.at.get(u.hex)!;
  there.splice(there.indexOf(u), 1);
  const spare = u.gone - u.needs;
  Object.assign(u, { hex: u.next, next: -1, gone: Math.min(1, spare) });
  place(w, p, u);
  if (u.hex !== u.goal && u.status !== "broken") u.next = nextStep(w, s, p, u, u.goal, !["attack", "surround"].includes(taskOf(u)));
  // Fast columns cover several cells in an hour.
  if (u.next >= 0 && spare >= 0.5 && !foesAt(p, u.next, u.side).length) (u.gone = spare - 1), march(w, s, p, u, day, sky, air);
}

/** Someone has won the tug of war, or nobody yet. */
function settle(w: World, s: State, p: Picture, c: Clash, who: Unit[], foes: Unit[], log: Log) {
  const limit = (c.limit = foes.some((u) => u.order?.stand && u.nerve > 25) ? F.STAND : 1);
  for (const u of [...foes, ...who]) finish(w, s, u, log);
  const left = foes.filter(onMap);
  if (left.length && c.push <= -1) {
    for (const u of who) if (onMap(u)) Object.assign(u, { status: "spent", spentUntil: s.hour + (w.front.regroup ?? F.SPENT_HOURS), next: -1, gone: 0 });
    c.push = -1;
    if (who.length > 1 || w.placeAt[c.hex] >= 0) log(other(c.side), "stop", `${says(w, left[0], "throws", "throw")} back the attack ${near(w, c.hex)}.`, c.hex);
    return;
  }
  if (left.length && c.push < limit) return;
  const from = who.filter(onMap).map((u) => u.hex), over = c.odds >= F.OVERRUN;
  for (const u of left) {
    const out = wayOut(w, s, p, u, from);
    u.nerve = Math.max(0, u.nerve - F.NERVE_BEATEN);
    if (out < 0) {
      const all = u.men < u.men0 * 0.45 || u.nerve < 25 || c.odds > 4;
      log(c.side, "surrender", all ? `${says(w, u, "is", "are")} trapped ${near(w, c.hex)} and ${plural(u.name) ? "surrender" : "surrenders"}.` : `${says(w, u, "is", "are")} trapped ${near(w, c.hex)}. Hundreds give up.`, c.hex, true);
      capture(s, u, all ? 1 : F.TRAPPED);
      if (all) u.status = "gone";
      continue;
    }
    if (over) capture(s, u, Math.min(F.OVERRUN_MOST, (F.OVERRUN_LOSS * 60) / Math.max(5, u.nerve)));
    const there = p.at.get(u.hex)!;
    there.splice(there.indexOf(u), 1);
    Object.assign(u, { hex: out, next: -1, gone: 0, dug: 0, goal: -1, status: u.status === "broken" ? "broken" : "ready", tired: Math.min(100, u.tired + 5) });
    place(w, p, u);
    if (over && u.status !== "broken") shatter(w, s, u, log);
  }
  if (left.some((u) => onMap(u) && u.hex === c.hex)) return void (c.push = limit * 0.5); // still hanging on inside
  c.push = Infinity;
  const slow = w.front.regroup;
  // The strongest units go in.
  for (const u of who.filter(onMap).sort((a, b) => b.men * b.nerve - a.men * a.nerve).slice(0, w.front.stack)) {
    const there = p.at.get(u.hex)!;
    there.splice(there.indexOf(u), 1);
    Object.assign(u, { hex: c.hex, next: -1, gone: 0, dug: Math.min(0.6, w.belt[other(c.side)][c.hex] * 0.3), status: slow ? "spent" : "ready", spentUntil: slow ? s.hour + slow / 2 : u.spentUntil, nerve: Math.min(u.nerve0, u.nerve + 2) });
    place(w, p, u);
  }
  if (over && left.length) log(c.side, "through", `${says(w, who[0], "breaks", "break")} through ${near(w, c.hex)}.`, c.hex, true);
  take(w, s, c.hex, c.side, log);
}
function shatter(w: World, s: State, u: Unit, log: Log) {
  Object.assign(u, { status: "broken", brokenUntil: s.hour + F.BROKEN_HOURS, next: -1 });
  log(u.side, "break", `${says(w, u, "breaks", "break")} ${near(w, u.hex)}.`, u.hex);
}
function finish(w: World, s: State, u: Unit, log: Log) {
  if (!onMap(u)) return;
  if (u.men < u.men0 * F.FINISHED) {
    log(u.side, "break", `${says(w, u, "has", "have")} been destroyed.`, u.hex, true);
    capture(s, u, 0.6);
    u.status = "gone";
  } else if (u.nerve < F.NERVE_BREAKS && u.status !== "broken") shatter(w, s, u, log);
}

/** Ground belongs to whoever stands on it, or is the only one with troops beside it. */
function hold(w: World, s: State, p: Picture, log: Log) {
  for (const [h, us] of p.at) if (us.length) { const side = us[0].side; if (s.owner[h] !== side) s.owner[h] = side; }
  tidy(w, s, p, (h, side) => take(w, s, h, side, log));
}
/** A place changes hands. Called for fights; walking into an empty town is noticed in `notice`. */
function take(w: World, s: State, h: number, side: Side, log: Log) {
  if (s.owner[h] === side) return;
  s.owner[h] = side;
  const at = w.placeAt[h];
  if (at >= 0) log(side, "take", `${w.front.sides[side].adjective} troops take ${w.places[at].name}.`, h, w.places[at].size > 0);
}

function rest(w: World, s: State, u: Unit, fought: boolean, exposed: boolean, log: Log) {
  if (!onMap(u)) return;
  const at = w.placeAt[u.hex];
  if (at >= 0 && s.owner[u.hex] !== u.side) take(w, s, u.hex, u.side, log);
  u.supply = Math.max(0, u.supply - F.EAT);
  if (u.shop > 0 && !fought && !u.cut) {
    const back = Math.min(u.shop, (u.tanks0 * F.REPAIR) / F.REPAIR_HOURS);
    u.shop -= back;
    u.tanks += back;
  }
  if (u.cut && (fought || exposed) && u.nerve < 60) {
    capture(s, u, F.GIVE_UP * (1 - u.nerve / 60));
    finish(w, s, u, log);
    if (!onMap(u)) return;
  }
  if (fought) return finish(w, s, u, log);
  if (exposed) bleed(s, u, F.LOSS_CONTACT * w.front.deadly * (1 - 0.5 * u.dug));
  if (u.status === "defending" || u.status === "attacking") u.status = "ready";
  if (u.status !== "marching") {
    u.tired = Math.max(0, u.tired - F.TIRED_REST);
    if (u.next < 0) u.dug = Math.min(1, u.dug + 1 / F.DIG_HOURS);
  }
  // Nobody gets all of his nerve back after heavy losses.
  const top = u.nerve0 * (0.45 + 0.55 * (u.men / u.men0));
  if (u.nerve < top && !u.cut) u.nerve = Math.min(top, u.nerve + F.NERVE_REST);
}

function watchedFight(w: World, s: State, x: Watched, log: Log) {
  const c = s.clashes.find((k) => k.hex === x.hex && k.side === x.side), a = s.units[x.attacker], d = s.units[x.defender];
  bleed(s, a, x.lost[0] / a.men0);
  bleed(s, d, x.lost[1] / d.men0);
  if (x.won === null) return;
  const winner = x.won ? a : d, loser = x.won ? d : a;
  if (c) c.push = Math.max(-0.99, Math.min(1.5, c.push + F.WATCHED_PUSH * (x.won ? 1 : -1)));
  winner.nerve = Math.min(winner.nerve0, winner.nerve + F.WATCHED_NERVE);
  loser.nerve = Math.max(F.NERVE_BREAKS, loser.nerve - F.WATCHED_NERVE);
  log(winner.side, "watched", `${says(w, winner, "wins", "win")} the firefight ${near(w, x.hex)}.`, x.hex, true);
}
