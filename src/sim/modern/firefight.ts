/**
 * Company against company, man by man. Pure and deterministic: same companies, field, plans and seed = same fight.
 * The 3D view only replays the snapshots; it never decides anything.
 */
import { strength, type Company, type FieldGun, type GroundKind, type UnitKind, type Vehicle } from "../../data/companies";
import { FIRE, TRENCH } from "../balance";
import { between, makeRng } from "../rng";
import { addArms, addUnits, useOf, type Arms, type OneFight, type UnitSum } from "../tally";
import { builtInFirePlan } from "./captain";
import { battalionPlan } from "./battalion";
import { callArtillery, ownShells, startGuns } from "./artillery";
import { colonelsLook, haltTheSpent } from "./colonel";
import { sizeOf, takeCover, underCover, type FireField } from "./ground";
import { driftGas } from "./gas";
import { inFight, inside, LAG, muster, onFoot, passTheGun, passTheRockets, refresh, rolling, standing, type Life, type Man, type Pose, type Side, type Squad, type SquadState, within } from "./men";
import { compileFirePlan, stanceOf, type FirePlan, type Holder } from "./orders";
import { lookAround, pickTarget, shoot, throwGrenade, type Shot } from "./shooting";
import { board, commandCarrier } from "./carrier";
import { huntTanks, landBombs, launch, pierced, workMortar } from "./heavy";
import { serveGun, useCharges } from "./special";
import { commandTank } from "./tank";
import { groundFor, localWords } from "./places";
import { bossOf, breakAway, command, enter, gaveWay, moveMen, newsOf, withCompany, type Battle } from "./squad";

export interface FireSetup { field: FireField; holder: Holder; plans: [FirePlan, FirePlan]; /** This side has no idea an attack is coming. */ surprised?: Side }
export interface FireEvent { t: number; side: Side; kind: string; text: string; squad: number }
export interface ManInfo { side: Side; squad: number; role: string; gun: string; kind: Man["gun"]["kind"]; leader: boolean; /** Carries a bazooka or Panzerfaust. */ rocket: boolean }
export interface SquadInfo { side: Side; name: string; kind: UnitKind; platoon: number; /** In a battalion: which company, or 0. */ company: number; start: number; first: number }

export interface TankInfo { squad: number; side: Side; name: string; model: Vehicle["model"] | FieldGun["model"] }

/** Per man: x, z, facing, look (see LOOKS), pin. Per squad: men left, nerve, state, pin. */
export const MAN_FIELDS = 5, SQUAD_FIELDS = 4;
/** Per tank: x, z, heading, where the gun points, and 0 = fighting, 1 = knocked out, 2 = burning. */
export const TANK_FIELDS = 5;
export const LOOKS = ["run", "stand", "kneel", "prone", "wounded", "dead", "captured", "gone", "inside"] as const;
export const SQUAD_STATES: SquadState[] = ["holding", "hiding", "moving", "bounding", "firing", "pinned", "rushing", "fallingBack", "rallying", "out", "riding"];

export interface FireResult {
  seed: number;
  winner: Side | null;
  /** How it ended, in a sentence. */
  ending: string;
  duration: number;
  men: ManInfo[];
  squads: SquadInfo[];
  manSnaps: Float32Array[];
  squadSnaps: Float32Array[];
  tanks: TankInfo[];
  tankSnaps: Float32Array[];
  /** Holes that tanks broke in the hedges. */
  gaps: { t: number; x: number; z: number }[];
  shots: Shot[];
  events: FireEvent[];
  /** When a man takes over the squad's machine gun. */
  gunPassed: { t: number; man: number }[];
  /** ...and who picked up a bazooka or Panzerfausts. */
  rocketPassed: { t: number; man: number }[];
  starting: [number, number];
  killed: [number, number];
  wounded: [number, number];
  captured: [number, number];
  /** What became of each squad, in the order of `squads`. */
  units: UnitSum[];
  /** What each side's weapons did. A "kill" is a man killed or wounded. */
  arms: [Arms, Arms];
}

const lookOf = (life: Life, pose: Pose) => LOOKS.indexOf(life === "ok" ? pose : life);

export function simulateFirefight(a: Company, b: Company, seed: number, setup: FireSetup, record = true): FireResult {
  // Tanks break holes in hedges, so this fight gets its own copy of the ground.
  const ground = { ...setup.field, lines: setup.field.lines.map((l) => ({ ...l })) };
  const rng = makeRng(seed), dt = FIRE.TICK, companies: [Company, Company] = [a, b];
  const orders = ([0, 1] as const).map((s) => compileFirePlan(setup.plans[s], companies[s], s, stanceOf(s, setup.holder), ground));
  const first = muster(a, 0, orders[0], 0, 0, between(rng, 1 - FIRE.DAY, 1 + FIRE.DAY));
  const squads = [...first, ...muster(b, 1, orders[1], strength(a), first.length, between(rng, 1 - FIRE.DAY, 1 + FIRE.DAY))];
  const men = squads.flatMap((s) => s.men).sort((p, q) => p.i - q.i);
  const starting: [number, number] = [strength(a), strength(b)];
  const events: FireEvent[] = [], shots: Shot[] = [], gunPassed: FireResult["gunPassed"] = [], rocketPassed: FireResult["rocketPassed"] = [], manSnaps: Float32Array[] = [], squadSnaps: Float32Array[] = [], tankSnaps: Float32Array[] = [], gaps: FireResult["gaps"] = [];
  const mounts = squads.filter((s) => s.hull || s.piece);
  const arms: [Arms, Arms] = [{}, {}], kills = squads.map(() => 0);
  let lastHit = 0;
  /** Men each company started with, including anyone lent to it. */
  const began = companies.map((c, side) => Array.from({ length: (c.parts?.length ?? 0) + 1 }, (_, k) => (c.parts ? men.filter((m) => m.side === side && withCompany(m.squad) === k).length || 1 : starting[side])));

  const count = (side: Side, life: Life) => men.reduce((n, m) => n + Number(m.side === side && m.life === life), 0);
  const fight: Battle = {
    field: ground, bombs: [], companies, squads, rng, t: 0, dt,
    news: began.map((n) => n.map(() => ({ contact: -1, steps: new Map<number, number>(), broke: 0, lost: 0, halted: false }))) as Battle["news"], breaks: [], batteries: [null, null], colonels: [{ sentAt: -1, quit: false }, { sentAt: -1, quit: false }],
    attacking: [setup.holder !== 0, setup.holder !== 1],
    log: (side, kind, text, squad = -1) => record && events.push({ t: fight.t, side, kind, text, squad }),
    onGap: (at) => record && gaps.push({ t: fight.t, ...at }),
    onShot: (s) => {
      // (A gas cloud opening is nobody's shot.)
      if (s.what !== "gas") {
        const by = men[s.from], use = useOf(arms[by.side], s.rounds ? by.gun.name : (s.what ?? "grenade"));
        use.attacks++;
        if (s.hit) use.hits++;
      }
      if (record) shots.push(s);
      hear(fight, s);
    },
    onPlate: (s, by) => rolling(s) && pierced(fight, s, by),
    onHit: (m, by, what) => {
      if (m.life !== "ok") return;
      const s = m.squad, guard = companies[m.side].protection;
      if (guard && rng() < guard.stops) return void (m.pin = Math.min(1, m.pin + 0.3)); // knocked down, but the vest held
      m.life = rng() < (guard?.killed ?? FIRE.KILLED_SHARE) ? "dead" : "wounded";
      lastHit = fight.t;
      if (by.side !== m.side) {
        kills[by.squad.i]++;
        useOf(arms[by.side], what ?? by.gun.name).kills++;
      }
      refresh(s);
      s.nerve -= FIRE.NERVE_LOSSES / s.start + (m.leader ? FIRE.NERVE_LEADER : 0);
      s.nerveCap -= 60 / s.start;
      newsOf(fight, s).lost += 1 / began[m.side][withCompany(s)];
      if ((m.gun.kind === "auto" || m.gun.kind === "mg") && m.ammo > 0) s.gunnerDownAt = fight.t;
      if (m.leader && s.kind === "hq") fight.log(m.side, "leader", s.platoon ? `The leader of ${ordinal(s.platoon)} Platoon${s.company ? `, ${companies[m.side].parts![s.company - 1].letter} Company` : ""} is hit!` : `${bossOf(fight, s).name} is hit!`, s.i);
    },
  };

  deploy(fight, setup.surprised);
  startGuns(fight);
  // Trench fighting took all day: both the time limit and the quiet it takes to call it off are longer.
  const trenchWar = !!(a.trenches || b.trenches), edge = sizeOf(ground).depth + 40;
  const limit = ground.half ? (trenchWar ? TRENCH.BIG_MAX_SECONDS : FIRE.BIG_MAX_SECONDS) : trenchWar ? TRENCH.MAX_SECONDS : FIRE.MAX_SECONDS;
  const quiet = trenchWar ? TRENCH.QUIET_SECONDS : FIRE.QUIET_SECONDS;
  const snap = () => {
    if (!record) return;
    const ms = new Float32Array(men.length * MAN_FIELDS), ss = new Float32Array(squads.length * SQUAD_FIELDS);
    men.forEach((m, k) => ms.set([m.x, m.z, m.facing, m.life === "ok" && inside(m.squad) ? LOOKS.indexOf("inside") : lookOf(m.life, m.pose), m.pin], k * MAN_FIELDS));
    squads.forEach((s, k) => ss.set([s.ok.length, s.nerve, SQUAD_STATES.indexOf(s.ok.length ? s.state : "out"), s.pin], k * SQUAD_FIELDS));
    manSnaps.push(ms);
    squadSnaps.push(ss);
    if (mounts.length) tankSnaps.push(Float32Array.from(mounts.flatMap(({ hull: h, piece: p }) => (h ? [h.x, h.z, h.yaw, h.aim, h.dead ? (h.burning ? 2 : 1) : 0] : [p!.x, p!.z, p!.towed ? p!.yaw : p!.aim, p!.aim, 0]))));
  };
  snap();

  let winner: Side | null = null, ending = "";
  while (fight.t < limit && !ending) {
    fight.t = Math.round((fight.t + dt) * 10) / 10;
    squads.forEach(refresh);
    lookAround(fight);
    for (const s of squads) {
      if (!s.ok.length) continue;
      if (rolling(s)) {
        if (fight.t < s.alertAt) continue;
        pickTarget(fight, s);
        s.kind === "carrier" ? commandCarrier(fight, s) : commandTank(fight, s);
        continue;
      }
      if (s.aboard) continue; // whoever drives them decides
      if (inFight(s)) {
        steady(fight, s);
        if (standing(s) && s.nerve < FIRE.NERVE_BREAKS) breakAway(fight, s);
        if (inFight(s)) command(fight, s);
        pickTarget(fight, s);
        const heir = passTheGun(s, fight.t);
        if (heir) gunPassed.push({ t: fight.t, man: heir.i });
        const bearer = passTheRockets(s);
        if (bearer) rocketPassed.push({ t: fight.t, man: bearer.i });
        huntTanks(fight, s);
        if (s.tube) workMortar(fight, s);
        if (s.piece) serveGun(fight, s);
        if (s.charges) useCharges(fight, s);
      }
      moveMen(fight, s);
    }
    for (const m of men) {
      if (m.life !== "ok") continue;
      m.pin = Math.max(0, m.pin * (1 - FIRE.PIN_FADES * dt) - 0.002 * dt);
      m.reload = Math.max(0, m.reload - dt);
      m.throwIn = Math.max(0, m.throwIn - dt);
      if (m.squad.state === "out") {
        if (Math.abs(m.z) > edge) m.life = "gone";
        continue;
      }
      if (m.squad.heldFire || m.squad.aboard || fight.t < m.squad.alertAt || m.squad.state === "fallingBack") continue;
      throwGrenade(fight, m);
      if (m.launcher) launch(fight, m);
      shoot(fight, m);
    }
    callArtillery(fight);
    ownShells(fight);
    landBombs(fight);
    driftGas(fight);
    haltTheSpent(fight);
    colonelsLook(fight);
    squads.forEach(refresh);
    handsUp(fight);
    [winner, ending] = verdict(fight, setup.holder, starting, lastHit, quiet);
    snap();
  }
  if (!ending) [winner, ending] = settled(fight, setup.holder, "Time runs out");
  fight.log(winner ?? 0, "end", ending);

  let at = 0;
  return {
    seed, winner, ending, duration: fight.t, shots, events, gunPassed, rocketPassed, manSnaps, squadSnaps, tankSnaps, gaps, starting,
    tanks: mounts.map((s) => ({ squad: s.i, side: s.side, name: s.hull?.type.name ?? s.piece!.gun.name, model: s.hull?.type.model ?? s.piece!.gun.model })),
    men: men.map((m) => ({ side: m.side, squad: m.squad.i, role: m.role, gun: companies[m.side].guns[Object.keys(companies[m.side].guns).find((g) => companies[m.side].guns[g] === m.gun)!].name, kind: m.gun.kind, leader: m.leader, rocket: !!m.rocket })),
    squads: squads.map((s) => ({ side: s.side, name: s.name, kind: s.kind, platoon: s.platoon, company: s.company, start: s.start, first: (at += s.start) - s.start })),
    killed: [count(0, "dead"), count(1, "dead")], wounded: [count(0, "wounded"), count(1, "wounded")], captured: [count(0, "captured"), count(1, "captured")],
    arms, units: squads.map((s, k) => {
      const fell = (life: Life) => s.men.filter((m) => m.life === life).length, dead = fell("dead");
      return { lost: dead + fell("wounded") + fell("captured"), dead, kills: kills[k], broke: Number(!standing(s)) };
    }),
  };
}
const ordinal = (n: number) => ["", "1st", "2nd", "3rd"][n] ?? `${n}th`;

/** Everyone starts in his place: squads where the plan says, headquarters behind them. */
function deploy(f: Battle, surprised?: Side) {
  for (const s of [...f.squads].sort((p, q) => Number(p.kind === "hq") - Number(q.kind === "hq"))) {
    const dir = s.side ? -1 : 1;
    let at = s.orders ? { x: s.orders.x, z: s.orders.z } : { x: 0, z: 0 };
    if (!s.orders) {
      const mine = f.squads.filter((o) => o.side === s.side && o.orders && !o.hull && !o.tube && (!s.platoon || o.platoon === s.platoon) && (!s.company || o.company === s.company));
      at = { x: mine.reduce((n, o) => n + o.x, 0) / (mine.length || 1), z: mine.reduce((n, o) => n + o.z, 0) / (mine.length || 1) - dir * (s.platoon ? 22 : s.company || !f.companies[s.side].parts ? 40 : 90) };
      const deep = sizeOf(f.field).depth - 5;
      at.z = Math.max(-deep, Math.min(deep, at.z));
    }
    const { spots, covered } = takeCover(f.field, at, { x: at.x, z: at.z + dir * 60 }, s.men.length, 20);
    s.men.forEach((m, k) => ([m.x, m.z, m.to, m.pose] = [spots[k].x, spots[k].z, spots[k], "kneel"]));
    s.covered = covered;
    s.sunken = underCover(f.field, spots[0].x, spots[0].z);
    s.dugIn = !f.attacking[s.side] && s.side !== surprised;
    if (s.side === surprised) s.alertAt = Infinity;
    s.goal = at;
    if (s.hull) [s.hull.x, s.hull.z] = [spots[0].x, spots[0].z - dir * 1.9];
    if (s.piece) refresh(s), ([s.piece.x, s.piece.z] = [s.x, s.z]);
    refresh(s);
  }
  board(f);
  for (const s of f.squads) if (s.orders) enter(f, s, 0);
}

/** Nerve drains away under heavy fire and comes back in quiet, faster with an officer near. */
function steady(f: Battle, s: Squad) {
  if (s.pin > 0.6) s.nerve -= FIRE.NERVE_PINNED * f.dt;
  // Enemies storming into the position are worse than any amount of shooting.
  if (!s.rush && f.squads.some((e) => e.side !== s.side && e.rush && onFoot(e) && inFight(e) && within(e, s, FIRE.STORM_REACH))) s.nerve -= FIRE.STORM_NERVE * (1.5 - f.companies[s.side].stats.nerve / 100) * f.dt;
  if (s.nerve >= s.nerveCap) return;
  const boss = f.squads.find((o) => o !== s && o.side === s.side && o.kind === "hq" && (o.company === s.company ? o.platoon === s.platoon || o.platoon === 0 : o.company === 0) && within(o, s, FIRE.OFFICER_REACH) && o.ok.some((m) => m.leader));
  const lift = (s.pin < 0.3 ? FIRE.NERVE_RECOVERS : 0) + (boss ? (FIRE.OFFICER_STEADIES * bossOf(f, s).leadership) / 60 : 0);
  s.nerve = Math.min(s.nerveCap, s.nerve + lift * f.dt);
}

/** Men who are pinned with the enemy on top of them and no odds left give up. */
function handsUp(f: Battle) {
  if (f.companies.some((c) => c.noQuarter)) return;
  for (const s of f.squads) {
    if (!s.ok.length || s.hull || s.aboard || s.state === "out" || s.pin < 0.45) continue;
    const close = f.squads.reduce((n, e) => (e.side === s.side || !inFight(e) || !within(e, s, FIRE.SURRENDER_RANGE + e.spread + LAG) ? n : n + e.ok.filter((m) => m.pin < 0.6 && within(m, s, FIRE.SURRENDER_RANGE)).length), 0);
    if (close < s.ok.length * FIRE.SURRENDER_ODDS || close < 2) continue;
    f.log(s.side, "surrender", `${s.name}: ${s.ok.length} men put their hands up.`, s.i);
    for (const m of s.ok) m.life = "captured";
    refresh(s);
    gaveWay(f, s);
  }
}

function verdict(f: Battle, holder: Holder, starting: [number, number], lastHit: number, quiet: number): [Side | null, string] {
  const left = ([0, 1] as const).map((side) => f.squads.reduce((n, s) => n + (s.side === side && inFight(s) ? s.ok.length : 0), 0) / starting[side]);
  for (const side of [0, 1] as const) {
    const foe = side ? 0 : 1;
    const big = !!f.companies[side].parts;
    if (f.colonels[side].quit) return [foe, `${f.companies[side].captain.name} has nothing left to send and calls off the attack.`];
    if (left[side] < (big ? FIRE.BATTALION_BREAKS : FIRE.COMPANY_BREAKS) && left[foe] > left[side] * FIRE.COMPANY_EDGE) return [foe, `${f.companies[side].captain.name} pulls out what is left of his men.`];
    const sent = f.colonels[side].sentAt, hopes = big && (sent < 0 || f.t - sent < FIRE.RESERVE_CHANCE);
    const limit = (hopes ? FIRE.BATTALION_LIMIT : big ? FIRE.BATTALION_CALLED_OFF : FIRE.ATTACK_CALLED_OFF) + (f.companies[side].stats.nerve - 60) * FIRE.ATTACK_NERVE;
    if (holder === foe && 1 - left[side] > limit && !crumbling(f, foe)) return [foe, `${f.companies[side].captain.name} calls off the attack.`];
  }
  return f.t - lastHit > quiet ? settled(f, holder, "The firing dies away") : [null, ""];
}
/** Nobody calls off an attack while most of the enemy's squads are running or gone. */
const crumbling = (f: Battle, side: Side) => {
  const line = f.squads.filter((s) => s.side === side && (onFoot(s) || s.kind === "mg"));
  return line.filter((s) => !standing(s)).length > line.length * 0.5;
};
function settled(f: Battle, holder: Holder, how: string): [Side | null, string] {
  return holder === "nobody" ? [null, `${how}. Neither side can shift the other.`] : [holder, `${how}, and ${f.companies[holder].captain.name} still holds the ${localWords("hedgerow", f.field)}.`];
}

/** Shooting puts a company on the alert. In a battalion only those within earshot: the others carry on as they were. */
function hear(f: Battle, shot: Shot) {
  if (shot.what === "howitzer" || shot.what === "smoke") return; // shells from miles away, or a harmless cloud, are not the fight starting
  f.news.forEach((side, k) => side.forEach((n, company) => {
    if (n.contact >= 0) return;
    if (side.length === 1 || f.squads.some((s) => s.side === k && withCompany(s) === company && within(s, shot, FIRE.EARSHOT))) n.contact = f.t;
  }));
}

/** What a captain or colonel does when nobody else is planning for him. */
export const standardPlan = (c: Company, side: Side, holder: Holder, field: FireField): FirePlan => inLocalWords(c.parts ? battalionPlan(c, side, stanceOf(side, holder), field) : builtInFirePlan(c, side, stanceOf(side, holder), field), field);
const inLocalWords = (p: FirePlan, f: FireField): FirePlan => ({ name: localWords(p.name, f), idea: localWords(p.idea, f), orders: p.orders.map((o) => ({ ...o, why: o.why && localWords(o.why, f), steps: o.steps.map((t) => (t.note ? { ...t, note: localWords(t.note, f) } : t)) })) });

// ── Many fights at once, for the odds ───────────────────────────────────
export interface FireOdds { runs: number; wins: [number, number]; draws: number; minutes: number; lost: [number, number]; killed: [number, number]; /** What became of each squad and what each side's weapons did, added up over all the fights. */ units: UnitSum[]; arms: [Arms, Arms]; /** Every fight in a line. */ each: OneFight[] }

/** One firefight in a line, for the battle log. */
export const inALine = (r: FireResult, field: FireField): OneFight => ({ seed: r.seed, winner: r.winner, seconds: r.duration, ending: r.ending, ground: field.kind ?? "bocage", lost: [0, 1].map((s) => r.killed[s] + r.wounded[s] + r.captured[s]) as [number, number], dead: r.killed })

export function runFirefights(a: Company, b: Company, holder: Holder, runs: number, seed: number, kind: GroundKind | "auto", onProgress?: (done: number) => void): FireOdds {
  const o: FireOdds = { runs, wins: [0, 0], draws: 0, minutes: 0, lost: [0, 0], killed: [0, 0], units: [], arms: [{}, {}], each: [] };
  for (let i = 0; i < runs; i++) {
    const field = groundFor(a, b, (seed + i * 7919) >>> 0, kind, holder);
    const plans: [FirePlan, FirePlan] = [standardPlan(a, 0, holder, field), standardPlan(b, 1, holder, field)];
    const r = simulateFirefight(a, b, (seed + i * 104729) >>> 0, { field, holder, plans }, false);
    addUnits(o.units, r.units);
    addArms(o.arms[0], r.arms[0]);
    addArms(o.arms[1], r.arms[1]);
    o.each.push(inALine(r, field));
    if (r.winner === null) o.draws++;
    else o.wins[r.winner]++;
    o.minutes += r.duration / 60 / runs;
    for (const s of [0, 1] as const) {
      o.lost[s] += (r.killed[s] + r.wounded[s] + r.captured[s]) / runs;
      o.killed[s] += r.killed[s] / runs;
    }
    onProgress?.(i + 1);
  }
  return o;
}
