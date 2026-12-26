/**
 * Army vs army engine. Simulates REGIMENTS, not individual soldiers.
 * Pure and deterministic: same armies + seed => same battle.
 * The 3D view only replays the snapshots; it never decides anything.
 */
import type { Army, CombatStats, Firearm, FormationStats, Regiment } from "../data/schemas";
import * as B from "./balance";
import { Command, obey, type Ride } from "./command";
import { meleeGround, missileGround, PLAIN, speedOn, wallBefore, wallUnder, type Field } from "./field";
import { formationFor } from "./formation";
import { actLine, gunLoss, isSquare, lineAngle, reload, smokeAfter } from "./line";
import { advanceTo, angleDiff, breakReform, isFoot, isPressed, isStanding, keepApart, marchTo, nearestFront, pushAndGive, stepReform, touches, turnTo, wayPast, type Reform } from "./march";
import type { BattlePlan, RegStep } from "./plan";
import { Pursuit, type Wild } from "./pursuit";
import { tryRally } from "./rally";
import { Ranks } from "./ranks";
import { Resolve } from "./retreat";
import { Fallen, moraleCeiling, Rhythm, rush, tire, vigour, type Passage } from "./rhythm";
import { between, makeRng, type Rng } from "./rng";
import { Sight } from "./sight";
import { Staff } from "./staff";
import { cutOff, elbowRoom } from "./surround";
import { ammoLeft, saving, Supply } from "./supply";
import type { UnitSum } from "./tally";
import { conditions, nightfall } from "./weather";

export type Side = 0 | 1;
export type RegState = "idle" | "moving" | "charging" | "engaged" | "shooting" | "routing" | "destroyed" | "fled" | "square" | "withdrawing" | "withdrawn" | "rallying" | "looting";
export const STATE_CODES: RegState[] = ["idle", "moving", "charging", "engaged", "shooting", "routing", "destroyed", "fled", "square", "withdrawing", "withdrawn", "rallying", "looting"];

/** Fixed info about each regiment on the field (index = position in snapshot arrays). */
export interface RegimentInfo {
  side: Side;
  name: string;
  type: Regiment["type"];
  /** Set for gunpowder troops, so the 3D view knows to draw smoke instead of arrows. */
  weapon?: Firearm;
  start: number;
  startMorale: number;
  /** Marching speed, units per second. */
  speed: number;
  /** How it moves as a body: turning, flexibility, cohesion. */
  formation: FormationStats;
  /** How it stands up to a long fight. */
  combat: CombatStats;
  width: number;
  depth: number;
  /** Men who can fight at once (the front ranks). */
  frontage: number;
  isGeneral: boolean;
}

/** Numbers stored per regiment per snapshot, in this order. */
export const SNAP_FIELDS = 15; // x, z, facing, alive, morale, stateCode, targetIndex, volleysFired, reformDone (0 = not changing front), reformTurn, disorder, tired, phase (0 = not face to face, 1 = clashing, 2 = catching breath), dead, ammo (share of a full load left)
export interface BattleEvent {
  t: number;
  side: Side;
  kind: "charge" | "contact" | "flank" | "rout" | "destroyed" | "general" | "volley" | "fire" | "bayonet" | "square" | "order" | "lull" | "relief" | "retreat" | "night" | "rally" | "chase" | "loot" | "supply" | "ambush";
  text: string;
}

/** Everything about a battle that isn't the armies: the ground, and each general's plan. Leave a plan out and that army just goes at the enemy. */
export interface BattleSetup {
  field?: Field;
  plans?: [BattlePlan | undefined, BattlePlan | undefined];
}

/**
 * How it ended: one side broke, one side marched away in good order, both did, or night fell.
 * With "withdrew" there may still be no winner, if the army that left had not been beaten.
 */
export type Ending = "broken" | "withdrew" | "both left" | "nightfall" | "time";

export interface BattleResult {
  seed: number;
  winner: Side | null;
  ending: Ending;
  /** The side that marched off the field, if one did. */
  left: Side | null;
  /** Messengers sent, for the 3D view. */
  rides: Ride[];
  /** Regiments that ran and came back. */
  rallied: [number, number];
  /** Whose camp was plundered. */
  looted: [boolean, boolean];
  /** Men who collapsed from the heat. */
  heat: [number, number];
  duration: number;
  regiments: RegimentInfo[];
  /** One Float32Array per tick: SNAP_FIELDS numbers for each regiment. */
  snapshots: Float32Array[];
  events: BattleEvent[];
  /** Killed, wounded or taken. */
  casualties: [number, number];
  /** How many of those are dead or dying. */
  dead: [number, number];
  starting: [number, number];
  routed: [number, number];
  generalFell: [boolean, boolean];
  /** Seconds each regiment was attacked from the side or behind, as "attacker>victim" by regiment index. */
  turned: Map<string, number>;
  /** What became of each regiment, in the order of `regiments`. */
  units: UnitSum[];
}

export interface Reg {
  i: number;
  info: RegimentInfo;
  data: Regiment;
  x: number;
  z: number;
  facing: number; // radians; direction (sin, cos)
  alive: number;
  morale: number;
  state: RegState;
  target: number;
  ammo: number;
  volleyCooldown: number;
  chargeTimer: number;
  /** Seconds spent so far turning about to face the other way. */
  aboutFace: number;
  form: FormationStats;
  /** Set while the unit is changing front in pieces. */
  reform: Reform | null;
  /** 0 = neat ranks, 1 = a crowd. */
  disorder: number;
  combat: CombatStats;
  /** 0 = fresh, 1 = spent. */
  tired: number;
  dead: number;
  /** Today's form: 1 = as usual, 1.1 = fighting 10% better. */
  today: number;
  /** Set while swapping places with another regiment. */
  passage: Passage | null;
  /** Just been relieved: stays behind the line until it has its wind back. */
  resting: boolean;
  engagedAt: number;
  /** Horsemen pulling out of a charge that didn't break through: index of the enemy, or -1. */
  breakOff: number;
  rallyUntil: number;
  /** Current gait: 1 = marching speed, CHARGE_SPEED = flat out. */
  pace: number;
  /** Did it march this step? (A unit that stops has to step off again from slow.) */
  marched: boolean;
  /** Standing its ground, so a wall in front shelters it. Attackers who come up to the wall get nothing from it. */
  posted: boolean;
  /** Told to hold a wall, and lined up on it: the line stays put and shoots at an angle instead of swinging round. */
  lined: boolean;
  /** Seconds since it last marched. */
  still: number;
  /** An enemy is close: no splitting up to change front. */
  pressed: boolean;
  /** Horse archers: riding away to come round again. */
  ridingOff: boolean;
  /** Speed right now, after the ground has had its say (info.speed is the normal one). */
  speed: number;
  lastLogged: number;
  /** The last charge the battle log mentioned, so it isn't repeated every time they start another rush. */
  toldCharge: { target: number; t: number };
  // ── Gunpowder troops only (see line.ts) ──
  drill: number;
  volleys: number;
  /** 0 = clear air, 1 = can't see a thing. */
  smoke: number;
  /** Battle time until which this regiment counts as under fire. */
  underFireUntil: number;
  /** Battle time at which the square is complete, or -1 when not in (or forming) square. */
  squareAt: number;
  /** Stay in square until this time, even if the horsemen turn away. */
  squareUntil: number;
  /** Horsemen: the square that turned them away, and until when they leave it alone. */
  shy: { of: number; until: number };
  /** Index of the enemy being charged with the bayonet, or -1. */
  bayonet: number;
  // ── Leaving, running and coming back (see retreat.ts, rally.ts, pursuit.ts) ──
  /** The army is withdrawing: make for the rear. */
  away: boolean;
  brokeAt: number;
  brokeX: number;
  brokeZ: number;
  /** Times it has been rallied. */
  rallies: number;
  /** While rallying: when the ranks are formed again. */
  formedAt: number;
  /** Enemies it has killed or wounded so far. */
  kills: number;
  /** Runaways it has cut down so far. */
  cutDown: number;
  /** Chasing or plundering on its own account. */
  wild: Wild | null;
  /** When the ammunition it sent for arrives, or -1. */
  wagonAt: number;
  /** Its gun flashes give it away until this time. */
  flashUntil: number;
  /** The step of the general's plan being carried out, if any. */
  order: RegStep | null;
}

export const dist = (a: Reg, b: Reg) => Math.hypot(a.x - b.x, a.z - b.z);
export const active = (r: Reg) => r.state !== "routing" && onField(r);
const onField = (r: Reg) => r.state !== "destroyed" && r.state !== "fled" && r.state !== "withdrawn";
/** Troops that stand off and shoot. Horse archers (cavalry with 10+ volleys) count while their arrows last. */
export const isRanged = (r: Reg) =>
  r.data.type === "archer" || r.data.type === "skirmisher" || r.data.type === "artillery" ||
  (r.data.type === "cavalry" && (r.data.ranged?.ammo ?? 0) >= 10 && r.ammo > 0);

const isGun = (r: Reg) => r.data.type === "artillery" && !!r.data.ranged?.weapon;
/** Steady foot soldiers: the kind horsemen think twice about riding straight into. */
const isFormedFoot = isFoot;
/** A line that is busy shooting and not (yet) in square is fair game for cavalry. */
const isOpenLine = (r: Reg, t: number) => r.data.type === "line" && !isSquare(r, t) && (r.state === "shooting" || r.state === "square");

/** Foot with its back or side to these horsemen, and not turning on them, is as good a target as foot busy fighting. */
const unguarded = (r: Reg, foe: Reg) => attackAngle(r, foe) !== "front" && !(foe.target === r.i && (foe.state === "moving" || foe.state === "charging"));

/** Lay out one army: light troops in front, foot in the centre, horse on the wings. */
function deploy(army: Army, side: Side, startIndex: number): Reg[] {
  const dir = side === 0 ? 1 : -1; // side 0 faces +z, side 1 faces -z
  const baseZ = -dir * B.DEPLOY_DISTANCE;
  const general = army.regiments.reduce((best, r, i) => (r.morale > army.regiments[best].morale ? i : best), 0);
  const regs = army.regiments.map((data, k): Reg => {
    const f = formationFor(data);
    const form = data.formation ?? B.FORMATION_DEFAULTS[data.type];
    const combat = data.combat ?? B.COMBAT_DEFAULTS[data.type];
    return {
      i: startIndex + k,
      info: { side, name: data.name, type: data.type, weapon: data.ranged?.weapon, start: data.count, startMorale: data.morale, speed: B.regimentSpeed(data.type, data.speed), formation: form, combat, width: f.width, depth: f.depth, frontage: f.cols * B.MEN_PER_CAPSULE * B.FIGHTING_RANKS, isGeneral: k === general },
      data,
      x: 0,
      z: baseZ,
      facing: side === 0 ? 0 : Math.PI,
      alive: data.count,
      morale: data.morale,
      state: "idle",
      target: -1,
      ammo: data.ranged?.ammo ?? 0,
      volleyCooldown: 0,
      chargeTimer: 0,
      aboutFace: 0,
      form,
      reform: null,
      disorder: 0,
      combat,
      tired: 0,
      dead: 0,
      today: 1,
      passage: null,
      resting: false,
      engagedAt: -1,
      breakOff: -1,
      rallyUntil: 0,
      pace: 0.5,
      marched: false,
      posted: true,
      lined: false,
      still: 0,
      ridingOff: false,
      pressed: false,
      lastLogged: -1,
      toldCharge: { target: -1, t: 0 },
      speed: B.regimentSpeed(data.type, data.speed),
      drill: data.drill ?? B.DEFAULT_DRILL,
      volleys: 0,
      smoke: 0,
      underFireUntil: 0,
      squareAt: -1,
      squareUntil: 0,
      shy: { of: -1, until: 0 },
      bayonet: -1,
      order: null,
      away: false,
      brokeAt: -1,
      brokeX: 0,
      brokeZ: 0,
      rallies: 0,
      formedAt: 0,
      kills: 0,
      cutDown: 0,
      wild: null,
      wagonAt: -1,
      flashUntil: 0,
    };
  });
  const gap = 10;
  const line = (rs: Reg[], z: number) => {
    const total = rs.reduce((s, r) => s + r.info.width, 0) + gap * Math.max(0, rs.length - 1);
    let x = -total / 2;
    for (const r of rs) {
      r.x = (x + r.info.width / 2) * dir; // mirror so each army's "right" is its own right
      r.z = z;
      x += r.info.width + gap;
    }
    return total;
  };
  // Field guns stand in the gaps of the infantry line; other shooters screen the front.
  const guns = regs.filter(isGun);
  const light = regs.filter((r) => isRanged(r) && !isGun(r));
  const horse = regs.filter((r) => r.data.type === "cavalry" || r.data.type === "elephant");
  const foot = regs.filter((r) => !light.includes(r) && !horse.includes(r) && !isGun(r));
  guns.forEach((g, k) => foot.splice(Math.round(((k + 1) * (foot.length + 1)) / (guns.length + 1)), 0, g));
  const centreWidth = line(foot, baseZ);
  line(light, baseZ + dir * 45);
  // Cavalry alternates right wing, left wing, outward from the infantry.
  let right = centreWidth / 2 + gap;
  let left = centreWidth / 2 + gap;
  horse.forEach((r, k) => {
    r.z = baseZ;
    if (k % 2 === 0) {
      r.x = (right + r.info.width / 2) * dir;
      right += r.info.width + gap;
    } else {
      r.x = -(left + r.info.width / 2) * dir;
      left += r.info.width + gap;
    }
  });
  return regs;
}

/** Where is the attacker relative to the defender's facing? */
export function attackAngle(attacker: Reg, defender: Reg): "front" | "flank" | "rear" {
  if (defender.data.type === "line") return lineAngle(attacker, defender);
  const vx = attacker.x - defender.x;
  const vz = attacker.z - defender.z;
  // Two lines meeting face to face are front to front even when they only overlap at one end.
  const ahead = vx * Math.sin(defender.facing) + vz * Math.cos(defender.facing);
  if (isFoot(attacker) && ahead > defender.info.depth / 2 && Math.cos(attacker.facing - defender.facing) < -0.7) return "front";
  const len = Math.hypot(vx, vz) || 1;
  const cos = (vx * Math.sin(defender.facing) + vz * Math.cos(defender.facing)) / len;
  return cos > 0.5 ? "front" : cos > -0.4 ? "flank" : "rear";
}

/** Turn towards a target. True once it is inside the firing arc. */
export function aim(r: Reg, target: Reg, dt: number): boolean {
  const way = Math.atan2(target.x - r.x, target.z - r.z);
  turnTo(r, way, dt);
  return Math.abs(angleDiff(way, r.facing)) < (r.lined ? B.WALL_OBLIQUE : B.FIRING_ARC);
}

/** How attractive is an enemy as a target? Lower is better. */
export function targetCost(me: Reg, foe: Reg): number {
  let d = dist(me, foe);
  if (me.data.type === "cavalry") {
    // Horsemen go after soft targets and avoid spear walls.
    // Charging a fresh, formed infantry line head-on is a bad idea; hitting one that's already busy is a great one.
    const w: Partial<Record<Regiment["type"], number>> = { archer: 0.4, skirmisher: 0.5, cavalry: 0.8, spear: 3, infantry: 2, line: 1.5 };
    d *= w[foe.data.type] ?? 1;
    if (foe.state === "engaged") d *= isFormedFoot(foe) ? 0.35 : 0.7;
  }
  else {
    // Foot soldiers fight whoever is in front of them, not whoever is closest on the diagonal,
    // so the battle line stays a line instead of everyone piling onto one regiment.
    d += Math.abs(foe.x - me.x) * 1.5;
    if (me.data.type === "line" && foe.data.type === "skirmisher") d *= 1.5; // don't chase will-o'-the-wisps
    if (foe.data.type === "cavalry") d *= 2; // can't catch horsemen
  }
  if (foe.state === "routing") d *= 1.5;
  if (me.data.type === "cavalry" && me.target === foe.i) d *= B.MIND_MADE_UP;
  // The general may have picked out whom to go for.
  if (me.order?.target === foe.i) d *= B.PREFERRED_REGIMENT;
  else if (me.order?.prefer.includes(foe.data.type)) d *= B.PREFERRED_TYPE;
  return d;
}

/** Is there a formed enemy infantry regiment standing between me and this target? */
function blocked(me: Reg, target: Reg, foes: Reg[]): boolean {
  const tx = target.x - me.x, tz = target.z - me.z;
  const td = Math.hypot(tx, tz) || 1;
  return foes.some((f) => {
    if (f === target || !isFormedFoot(f) || f.state === "engaged") return false;
    const fx = f.x - me.x, fz = f.z - me.z;
    const along = (fx * tx + fz * tz) / td;
    if (along <= 0 || along >= td) return false;
    const across = Math.abs(fx * tz - fz * tx) / td;
    return across < f.info.width / 2 + 10;
  });
}

/** Told to hold, but the enemy is nearly on us: meet him moving rather than flat-footed. Horsemen won't do that to a wall of foot. */
function springsForward(r: Reg, foe: Reg): boolean {
  if (!active(foe) || isRanged(r)) return false;
  const horse = r.data.type === "cavalry";
  return dist(r, foe) - (r.info.depth + foe.info.depth) / 2 < (horse ? B.COUNTER_CHARGE_HORSE : B.COUNTER_CHARGE) && !(horse && isFormedFoot(foe));
}

export function simulateBattle(armyA: Army, armyB: Army, seed: number, record = true, setup: BattleSetup = {}): BattleResult {
  const field = setup.field ?? PLAIN;
  const rng: Rng = makeRng(seed);
  const regs = [...deploy(armyA, 0, 0), ...deploy(armyB, 1, armyA.regiments.length)];
  const armies = [armyA, armyB];
  const knowsGuns = armies.map((a) => a.regiments.some((r) => r.ranged?.weapon));
  const events: BattleEvent[] = [];
  const snapshots: Float32Array[] = [];
  const generalFell: [boolean, boolean] = [false, false];
  const turned = new Map<string, number>();
  const routedCount: [number, number] = [0, 0];
  const rallied: [number, number] = [0, 0];
  const log = (t: number, side: Side, kind: BattleEvent["kind"], text: string) => record && events.push({ t, side, kind, text });
  const enemiesOf = (r: Reg) => regs.filter((o) => o.info.side !== r.info.side && onField(o));
  const dt = B.BATTLE_TICK;

  const snap = () => {
    if (!record) return;
    const s = new Float32Array(regs.length * B_SNAP);
    regs.forEach((r, k) => {
      s.set([r.x, r.z, r.facing, r.alive, r.morale, STATE_CODES.indexOf(r.state), r.target, r.volleys, r.reform?.done ?? 0, r.reform?.turn ?? 0, r.disorder, r.tired, rhythm.phase(r), r.dead, ammoLeft(r)], k * B_SNAP);
    });
    snapshots.push(s);
  };

  const loseGeneral = (side: Side, t: number, how: string) => {
    if (generalFell[side]) return;
    generalFell[side] = true;
    command.loseGeneral(side);
    log(t, side, "general", `${armies[side].general.name} ${how}! The whole army wavers.`);
    for (const r of regs) if (r.info.side === side && active(r)) r.morale -= B.GENERAL_LOST_MORALE;
  };

  const plans = setup.plans ?? [];
  const sight = new Sight(regs, field);
  const command = new Command(armies, plans, regs, field, sight, log);
  const supply = new Supply(regs, log);
  const pursuit = new Pursuit(armies, regs, supply, rng, log);
  const resolve = new Resolve(armies, plans, regs, rng, log);
  const ranks = new Ranks(regs, command);
  const staff = new Staff(armies, regs, command, sight, ranks, rng);
  const dark = nightfall(field.sky);
  const heat: [number, number] = [0, 0];
  let ending: Ending = "time";

  const mood = [between(rng, -B.ARMY_DAY, B.ARMY_DAY), between(rng, -B.ARMY_DAY, B.ARMY_DAY)];
  for (const r of regs) {
    r.today = 1 + mood[r.info.side] + between(rng, -B.REGIMENT_DAY, B.REGIMENT_DAY);
    r.morale = r.info.startMorale = Math.min(100, r.morale + (r.today - 1) * 10 * B.DAY_MORALE);
  }
  const rhythm = new Rhythm(regs, rng, log, (r) => command.release(r));
  const fallen = new Fallen();

  let t = 0;
  let winner: Side | null = null;
  /** When the losing army gave up, or -1. */
  let lostAt = -1;
  const startMen = armies.map((a) => a.regiments.reduce((n, r) => n + r.count, 0));
  snap();

  while (t < B.BATTLE_MAX_SECONDS) {
    t = Math.round((t + dt) * 100) / 100;
    const now = conditions(field.sky, t);
    sight.update(t, now.sight);

    // ── 1. Contacts (who is touching whom) ──
    const contacts = new Map<Reg, Reg[]>();
    for (const r of regs) contacts.set(r, []);
    for (let a = 0; a < regs.length; a++)
      for (let b = a + 1; b < regs.length; b++) {
        const ra = regs[a], rb = regs[b];
        if (ra.info.side === rb.info.side || !onField(ra) || !onField(rb)) continue;
        if (ra.breakOff === rb.i || rb.breakOff === ra.i) continue;
        if (touches(ra, rb) || rhythm.stillLocked(ra, rb)) {
          contacts.get(ra)!.push(rb);
          contacts.get(rb)!.push(ra);
        }
      }

    rhythm.update(contacts, t, dt);

    // ── 2. Decide and move ──
    if (lostAt < 0) resolve.update(t);
    staff.update(t, generalFell, resolve.leaving);
    command.update(t, dt);
    ranks.update(dt);
    for (const r of regs) {
      if (!onField(r)) continue;
      const touching = contacts.get(r)!;
      tire(r, rhythm.phase(r), dt, now.tire);
      if (field.sky?.weather === "heat" && r.tired > B.HEAT_COLLAPSE_TIRED && active(r)) {
        const down = r.alive * B.HEAT_COLLAPSE * dt;
        heat[r.info.side] += down;
        applyLoss(r, down, "heat", 0);
      }
      supply.update(r, t);
      const bodies = fallen.under(r);
      r.speed = r.info.speed * speedOn(field, r) * now.speed(r.data.type) * (1 - B.BODIES_SLOW * bodies);
      if (r.marched) r.disorder = Math.min(1, r.disorder + bodies * B.BODIES_DISORDER * (1.2 - r.form.cohesion / 100) * dt);
      if (r.marched && wallUnder(field, r)) r.disorder = Math.min(1, r.disorder + B.WALL_DISORDER * dt);
      r.order = command.order(r);
      r.lined = r.state !== "engaged" && command.onWall(r);
      r.smoke = Math.max(0, r.smoke - B.SMOKE_CLEARS * dt);
      r.volleyCooldown = Math.max(0, r.volleyCooldown - dt);
      r.chargeTimer = Math.max(0, r.chargeTimer - dt);
      r.disorder = Math.max(0, r.disorder - B.reorderRate(r.form.cohesion) * dt);
      r.still = r.marched ? 0 : r.still + dt;
      if (!r.marched) r.pace = 0.5;
      if (r.state !== "engaged") r.posted = r.still > B.WALL_SETTLE;
      r.marched = false;

      if (r.state === "routing") {
        r.reform = null;
        if (lostAt < 0 && !r.away && tryRally(r, regs, generalFell[r.info.side] ? 30 : armies[r.info.side].general.leadership, t, dt, rng, log)) {
          command.release(r);
          rallied[r.info.side]++;
          continue;
        }
        // Run directly away from the nearest enemy.
        const foes = enemiesOf(r).filter(active);
        const near = foes.sort((p, q) => dist(r, p) - dist(r, q))[0];
        let ax = 0, az = r.info.side === 0 ? -1 : 1;
        if (near) {
          const d = dist(r, near) || 1;
          ax = (r.x - near.x) / d;
          az = (r.z - near.z) / d;
        }
        const sp = r.speed * B.ROUT_SPEED * dt;
        // Swerve rather than spin: a fleeing crowd still has to turn round.
        const turn = angleDiff(Math.atan2(ax, az), r.facing);
        r.facing = Math.abs(turn) > B.ABOUT_FACE_ANGLE ? Math.atan2(ax, az) : r.facing + Math.max(-B.MAX_TURN_RATE * dt, Math.min(B.MAX_TURN_RATE * dt, turn));
        r.x += Math.sin(r.facing) * sp;
        r.z += Math.cos(r.facing) * sp;
        r.target = -1;
        if (Math.abs(r.x) > B.FIELD_HALF_WIDTH || Math.abs(r.z) > B.FIELD_HALF_DEPTH) r.state = "fled";
        continue;
      }

      if (r.passage) continue; // busy swapping places (see rhythm.ts)
      if (r.breakOff >= 0) {
        const foe = regs[r.breakOff];
        r.state = "moving";
        if (active(foe) && dist(r, foe) - (r.info.depth + foe.info.depth) / 2 < B.BREAK_OFF_DISTANCE) {
          if (r.away) resolve.march(r, dt);
          else rideOff(r, foe);
          continue;
        }
        r.breakOff = -1;
        if (!r.away) r.rallyUntil = t + B.RALLY_SECONDS;
      }

      if (touching.length) {
        r.resting = false;
        if (r.reform) breakReform(r);
        if (r.state !== "engaged") {
          r.engagedAt = t;
          const main = touching.sort((p, q) => dist(r, p) - dist(r, q))[0];
          r.wild = null;
          if (active(main) && !sight.knewOf(r, main, t)) {
            r.morale -= B.AMBUSH_MORALE * B.shakenBy(r.combat.grit);
            r.disorder = Math.max(r.disorder, 0.5);
            log(t, main.info.side, "ambush", `${main.info.name} take ${r.info.name} by surprise!`);
          }
          r.target = main.i;
          if (r.state === "charging" && !wallBefore(field, r, main)) r.chargeTimer = B.CHARGE_BONUS_SECONDS;
          if (main.i !== r.lastLogged) {
            r.lastLogged = main.i;
            log(t, r.info.side, "contact", `${r.info.name} ${r.state === "charging" ? "CRASH INTO" : "engage"} ${main.info.name}.`);
          }
          r.state = "engaged";
        }
        // Leaving: wait for a lull, then turn and go. It costs nerve and order.
        if (r.away && touching.length === 1 && active(touching[0]) && resolve.maySlip(r, t, rhythm.phase(r))) {
          r.breakOff = touching[0].i;
          r.morale -= (isFormedFoot(r) ? B.SLIP_MORALE_MELEE : B.SLIP_MORALE) * B.shakenBy(r.combat.grit);
          r.disorder = Math.max(r.disorder, B.SLIP_DISORDER);
          continue;
        }
        // Horses won't stand and trade blows with a line of foot: if the shock didn't break it, get out and come again.
        if (r.data.type === "cavalry" && t - r.engagedAt > B.BREAK_OFF_SECONDS && touching.every((f) => active(f) && isFormedFoot(f) && attackAngle(r, f) === "front")) {
          r.breakOff = touching[0].i;
          continue;
        }
        // Light troops caught by the main line don't stand toe to toe with it: they slip back through the gaps in their own.
        if ((r.data.type === "skirmisher" || r.data.type === "archer") && t - r.engagedAt > B.LIGHT_SLIP_SECONDS && touching.every((f) => active(f) && isFormedFoot(f) && attackAngle(f, r) === "front") && regs.some((f) => f.info.side === r.info.side && active(f) && isFormedFoot(f))) {
          r.breakOff = touching[0].i;
          continue;
        }
        // Square up to a single opponent. With enemies on two sides there is no turning to face them all.
        if (touching.length === 1 && r.squareAt < 0) {
          const foe = touching[0], p = nearestFront(r, foe);
          turnTo(r, ranks.face(r, Math.atan2(p.x - r.x, p.z - r.z), foe), dt, 1, "melee");
        }
        continue;
      }

      if (r.away) {
        r.wild = r.reform = null;
        r.bayonet = r.squareAt = -1;
        resolve.march(r, dt);
        continue;
      }
      if (r.wild && pursuit.run(r, t, dt, ranks.tooDeep(r, isFormedFoot(r) ? B.CHASE_EXTRA_FOOT : B.CHASE_EXTRA_HORSE))) continue;
      if (r.state === "rallying") {
        if (t < r.formedAt) continue;
        r.state = "idle";
      }

      if (r.reform) {
        r.state = "moving"; // busy changing front: nobody shoots or charges until the line is formed
        stepReform(r, dt);
        continue;
      }

      const all = enemiesOf(r);
      // An enemy marching off is left to the horsemen once he is out of reach.
      const foes = all.filter((f) => (f.state === "routing" || sight.known(r, f)) && !(f.away && !(r.data.type === "cavalry" && !isRanged(r)) && dist(r, f) - (r.info.depth + f.info.depth) / 2 > B.LET_GO));
      if (!foes.length) {
        // Nobody in sight. Carry on with the plan, or go and look where they were last seen.
        r.pressed = false;
        if (r.order && obey(r, r.order, command.post(r), [], regs, dt)) continue;
        // Waiting for a signal, but not left behind when the line moves on out of sight.
        if (r.order?.do === "hold" && r.order.x === null && !isRanged(r) && ranks.follow(r, dt)) continue;
        const spot = r.order && r.order.do !== "attack" ? null : sight.lastPlace(r, all.filter((f) => !f.away));
        r.state = "idle";
        if (!spot && isFormedFoot(r) && !(r.order && r.order.do !== "attack")) {
          ranks.keepPlace(r, regs.filter((f) => f.info.side === r.info.side && active(f)), dt); // nobody left to fight: form up with the others
          continue;
        }
        if (!spot || isRanged(r) && isGun(r) || r.resting || t < r.rallyUntil) continue;
        r.target = -1;
        if (advanceTo(r, isFormedFoot(r) ? r.x + Math.max(-60, Math.min(60, spot.x - r.x)) : spot.x, spot.z, regs.filter((f) => f.info.side === r.info.side && active(f)), dt)) r.state = "moving";
        continue;
      }
      r.pressed = isPressed(r, foes);
      const nearest = [...foes].sort((p, q) => dist(r, p) - dist(r, q))[0];
      const closest = dist(r, nearest) - (r.info.depth + nearest.info.depth) / 2;

      // Out of the line for a rest, or rallying after a charge.
      if (r.resting && (r.tired < B.RESTED || !regs.some((f) => f !== r && f.info.side === r.info.side && active(f)))) r.resting = false;
      if ((r.resting || t < r.rallyUntil) && !(active(nearest) && closest < B.COUNTER_CHARGE)) {
        r.state = "idle";
        continue;
      }
      if (r.data.type === "line" && r.state === "shooting" && rhythm.wantsRelief(r) && rhythm.relieve(r, t, null)) continue;

      // Too far out in front: come back before getting cut off.
      if (closest > B.COUNTER_CHARGE && ranks.tooDeep(r)) {
        ranks.comeBack(r, regs.filter((f) => f !== r && f.info.side === r.info.side && active(f)), dt);
        continue;
      }

      if (r.order && obey(r, r.order, command.post(r), foes.filter(active), regs, dt)) continue;
      const holding = r.order !== null && r.order.do !== "attack";

      // Light troops back off from approaching melee troops.
      const nearestFoot = isFormedFoot(nearest) && !isOpenLine(nearest, t);
      // With no foot of their own left (or, like the Mongols, none to begin with) nobody will pin the enemy for them, so they go in.
      const alone = r.data.type === "cavalry" && !regs.some((f) => f.info.side === r.info.side && active(f) && isFormedFoot(f));
      const evades =
        (isRanged(r) && !isGun(r) && !isRanged(nearest)) ||
        // Horsemen ride clear of an approaching infantry block rather than meet it head-on.
        (r.data.type === "cavalry" && !alone && nearestFoot && nearest.state !== "engaged" && !unguarded(r, nearest));
      if (r.data.type === "line") {
        actLine(r, foes, regs, { t, dt, rng, log, holding, ranks, shoot: (target) => fireGuns(r, target) });
        continue;
      }
      // (Told to hold, horse archers wait until an enemy comes within bowshot.)
      if (r.data.type === "cavalry" && isRanged(r) && active(nearest) && !(holding && dist(r, nearest) > r.data.ranged!.range + nearest.info.depth / 2)) {
        rideAndShoot(r, nearest);
        continue;
      }
      if (evades && active(nearest) && dist(r, nearest) < B.EVADE_DISTANCE + (r.data.type === "cavalry" ? 20 : 0)) {
        rideOff(r, nearest);
        r.state = "moving";
        r.target = nearest.i;
        continue;
      }

      // Shoot if anything is in range.
      const range = r.data.ranged?.range ?? 0;
      if (r.data.ranged?.weapon && r.ammo > 0) {
        // Guns and riflemen don't fire into a melee their own side is part of.
        const mark = foes.filter((f) => active(f) && f.state !== "engaged" && dist(r, f) <= range).sort((p, q) => dist(r, p) - dist(r, q))[0];
        if (mark) {
          const aimed = aim(r, mark, dt);
          r.target = mark.i;
          if (aimed && r.volleyCooldown === 0) fireGuns(r, mark);
        }
        if (isRanged(r) && (mark || isGun(r))) {
          r.state = mark ? "shooting" : "idle"; // guns stay put once unlimbered
          continue;
        }
      } else if (r.ammo > 0 && dist(r, nearest) <= range + nearest.info.depth / 2) {
        // Archers stop and turn to shoot; foot with javelins just throw them as they come on.
        const aimed = !isRanged(r) || aim(r, nearest, dt);
        r.target = nearest.i;
        if (aimed && r.volleyCooldown === 0) {
          looseVolley(r, nearest);
          if (isRanged(r) && r.ammo % 5 === 0) log(t, r.info.side, "volley", `${r.info.name} loose a volley at ${nearest.info.name}.`);
        }
        if (isRanged(r)) {
          r.state = "shooting";
          continue;
        }
      } else if (isRanged(r) && r.ammo === 0 && r.state === "shooting") {
        r.state = "idle";
      }

      if (holding && !springsForward(r, nearest)) {
        if (r.order!.x === null && !isRanged(r) && ranks.follow(r, dt)) continue;
        r.state = "idle";
        if (active(nearest) && dist(r, nearest) < 250 && !isGun(r)) turnTo(r, ranks.face(r, Math.atan2(nearest.x - r.x, nearest.z - r.z), nearest), dt);
        continue;
      }

      // Pick a target and march / charge.
      // Foot soldiers keep to the line: they fight what is in front of it, not whatever they can see.
      let live = isFormedFoot(r) ? ranks.choose(r, foes.filter(active)) : foes.filter((f) => active(f) && !ranks.tooFar(r, f));
      if (!live.length && !isFormedFoot(r) && foes.some(active)) {
        if (!ranks.follow(r, dt)) r.state = "idle"; // everyone left is deep behind the enemy's front: stay with the army
        continue;
      }
      if (!live.length && isFormedFoot(r) && foes.some(active)) {
        ranks.keepPlace(r, regs.filter((f) => f.info.side === r.info.side && active(f)), dt);
        continue;
      }
      // Horsemen look for work they can do: fresh, formed foot only if there is nothing else.
      if (r.data.type === "cavalry") {
        const met = r.target >= 0 && !isRanged(r) ? regs[r.target] : null;
        if (met?.info.side !== r.info.side && met && isSquare(met, t)) r.shy = { of: met.i, until: t + B.SQUARE_SHY };
        if (t < r.shy.until && live.length > 1) live = live.filter((f) => f.i !== r.shy.of || f.state === "engaged");
        const work = live.filter((f) => !isFormedFoot(f) || f.state === "engaged" || isOpenLine(f, t) || unguarded(r, f));
        if (work.length) live = work;
      }
      const cost = (f: Reg) => targetCost(r, f) * (r.data.type === "cavalry" && blocked(r, f, live) ? 4 : 1);
      const target = live.sort((p, q) => cost(p) - cost(q))[0] ?? nearest;
      r.target = target.i;
      // Cavalry won't charge a fresh, formed infantry line head-on: it waits for the lines to lock,
      // then hits them in the flank or rear (the classic "hammer and anvil").
      // A musket line caught shooting is the exception: go for it before it can form square.
      const isFoot = isFormedFoot(target) && !isOpenLine(target, t);
      if (r.data.type === "cavalry" && !alone && isFoot && target.state !== "engaged" && target.state !== "routing" && !unguarded(r, target) && dist(r, target) > 40) {
        r.state = "idle";
        continue;
      }
      let goal = { x: target.x, z: target.z };
      const friends = regs.filter((f) => f.info.side === r.info.side && active(f));
      // Skirmishers and evading horse slip through gaps, so only settled troops count as being in the way.
      const inTheWay = friends.filter((f) => isStanding(f) && f.data.type !== "skirmisher");
      if (r.data.type === "cavalry" && (target.state === "engaged" || isOpenLine(target, t))) {
        // Swing round to hit the target in the back, riding round its end rather than through it.
        goal = { x: target.x - Math.sin(target.facing) * (target.info.depth / 2 + 15), z: target.z - Math.cos(target.facing) * (target.info.depth / 2 + 15) };
        inTheWay.push(target);
        // Standing in front of the line? Then first out past the end of it. Riding straight in would only meet the shields.
        if (isFormedFoot(target) && !isOpenLine(target, t) && attackAngle(r, target) === "front") goal = ranks.roundTheEnd(r) ?? goal;
      } else if (isFormedFoot(r)) goal = ranks.steer(r, nearestFront(r, target));
      const d = Math.hypot(goal.x - r.x, goal.z - r.z) || 1;
      const next = wayPast(r, goal.x, goal.z, inTheWay, friends);
      if (!next) {
        // Friends are fighting in front and there is no way round: stand in reserve behind them.
        r.state = "idle";
        turnTo(r, Math.atan2(goal.x - r.x, goal.z - r.z), dt);
        continue;
      }
      const lined = Math.abs(angleDiff(Math.atan2(next.x - r.x, next.z - r.z), r.facing)) < 0.7;
      const charging = d < B.chargeDistance(r.data.type) && lined;
      if (charging && r.state !== "charging" && target.i !== r.lastLogged && (target.i !== r.toldCharge.target || t - r.toldCharge.t > 60)) {
        r.toldCharge = { target: target.i, t };
        log(t, r.info.side, "charge", `${r.info.name} CHARGE ${target.info.name}!`);
      }
      const pace = charging ? B.CHARGE_SPEED : isFormedFoot(r) ? ranks.pace(r, d) : 1;
      r.state = charging ? "charging" : pace > 0 ? "moving" : "idle";
      if (pace > 0) marchTo(r, next.x, next.z, dt, pace);
    }

    // ── 3. Melee (simultaneous) ──
    const losses = new Map<Reg, number>();
    const dealt = new Map<Reg, number>();
    for (const r of regs) {
      if (!onField(r)) continue;
      const touching = contacts.get(r)!.filter(onField);
      if (!touching.length) continue;
      const fighters = Math.min(r.alive, r.info.frontage) / touching.length;
      const routing = r.state === "routing", room = elbowRoom(r, touching);
      if (cutOff(r, regs)) r.morale -= B.CUT_OFF_MORALE * B.shakenBy(r.combat.grit) * dt;
      for (const foe of touching) {
        const angle = attackAngle(r, foe);
        let power = r.data.attack * room * r.today * vigour(r) * rush(r) * (1 - B.DISORDER_COST * r.disorder) * B.MATCHUP[r.data.type][foe.data.type] * B.tacticsBonus(armies[r.info.side].general.tactics);
        if (r.chargeTimer > 0) power *= 1 + (r.data.charge / 100) * B.CHARGE_POWER * now.charge * (r.chargeTimer / B.CHARGE_BONUS_SECONDS);
        if (angle === "flank") power *= B.FLANK_DAMAGE;
        if (angle === "rear") power *= B.REAR_DAMAGE;
        if (routing) power *= B.ROUTING_DEFENSE;
        if (isSquare(foe, t) && r.data.type === "cavalry") power *= B.SQUARE_VS_CAVALRY;
        power *= meleeGround(field, r, foe);
        const defence = foe.data.defense * foe.today * vigour(foe) * (1 - B.DISORDER_COST * foe.disorder) * (foe.state === "routing" ? B.ROUTING_DEFENSE : 1);
        const heat = rhythm.heat(r, foe);
        let killed = fighters * B.KILL_RATE * heat * (foe.state === "routing" ? (r.data.type === "line" ? B.PURSUIT_KILLING_LINE : B.PURSUIT_KILLING) : r.data.type === "line" ? B.BAYONET_KILLING : 1) * dt * (power / (power + defence)) * between(rng, 0.8, 1.2);
        if (foe.state === "routing") r.cutDown += killed *= Math.max(0, 1 - r.cutDown / (r.info.start * B.RUNAWAYS_EACH)); // arms tire, horses are blown
        losses.set(foe, (losses.get(foe) ?? 0) + killed);
        r.kills += killed;
        dealt.set(r, (dealt.get(r) ?? 0) + killed);
        rhythm.score(r, foe, killed);
        if (foe.state !== "routing") {
          if (angle !== "front") turned.set(`${r.i}>${foe.i}`, (turned.get(`${r.i}>${foe.i}`) ?? 0) + dt);
          if (angle === "flank") foe.morale -= B.FLANK_MORALE_PER_SEC * B.shakenBy(foe.combat.grit) * dt;
          if (angle === "rear") foe.morale -= B.REAR_MORALE_PER_SEC * B.shakenBy(foe.combat.grit) * dt;
        }
      }
    }
    for (const [r, l] of losses) {
      applyLoss(r, l, r.state === "routing" ? "pursuit" : "melee");
      if (r.state === "engaged" && rhythm.phase(r) !== 2) {
        const steel = contacts.get(r)!.some((f) => f.data.type === "line" || r.data.type === "line");
        r.morale -= B.STRAIN_PER_SEC * (1 + r.tired) * (steel ? B.BAYONET_STRAIN : 1) * B.shakenBy(r.combat.grit) * dt;
      }
    }
    for (const r of regs) {
      const foe = r.target >= 0 ? regs[r.target] : null;
      if (r.state !== "engaged" || !foe || foe.state !== "engaged" || (foe.target === r.i && foe.i < r.i) || rhythm.heat(r, foe) < 1) continue;
      if ((t + r.i * 1.7) % B.PUSH_EVERY < B.PUSH_SECONDS) pushAndGive(r, foe, dealt.get(r) ?? 0, losses.get(r) ?? 0, dt, ranks);
    }
    ranks.straighten(dt);
    keepApart(regs, dt);

    // ── 4. Generals ──
    for (const side of [0, 1] as Side[]) {
      const gen = regs.find((r) => r.info.side === side && r.info.isGeneral)!;
      if (generalFell[side]) continue;
      const leadership = armies[side].general.leadership / 100;
      if (gen.state === "engaged" && rng() < B.GENERAL_DEATH_RISK * dt) loseGeneral(side, t, "is cut down in the melee");
      else if (gen.state === "routing" || gen.state === "fled") loseGeneral(side, t, "flees the field");
      else if (gen.state === "destroyed") loseGeneral(side, t, "falls with his bodyguard");
      else
        for (const r of regs)
          if (r.info.side === side && active(r) && t >= r.underFireUntil && dist(r, gen) < B.GENERAL_AURA)
            r.morale = Math.max(r.morale, Math.min(moraleCeiling(r), r.morale + B.GENERAL_RALLY_PER_SEC * (r.state === "engaged" ? B.RALLY_IN_MELEE : 1) * leadership * dt));
    }

    // ── 5. Routs and destruction ──
    for (const r of regs) {
      if (!onField(r)) continue;
      if (r.alive < r.info.start * B.DESTROYED_SHARE) {
        r.state = "destroyed";
        r.alive = 0;
        log(t, r.info.side, "destroyed", `${r.info.name} have been wiped out.`);
        continue;
      }
      if (active(r) && r.morale <= B.ROUT_MORALE) {
        r.state = "routing";
        r.brokeAt = t;
        r.brokeX = r.x;
        r.brokeZ = r.z;
        r.wild = null;
        r.breakOff = -1;
        if (r.rallies === 0) routedCount[r.info.side]++;
        for (const f of contacts.get(r)!) if (f.info.side !== r.info.side) pursuit.tempt(f, r, t);
        log(t, r.info.side, "rout", `${r.info.name} BREAK AND RUN!`);
        for (const o of regs) if (o !== r && o.info.side === r.info.side && active(o) && dist(o, r) < B.NEARBY_ROUT_DISTANCE) o.morale -= B.NEARBY_ROUT_MORALE * B.shakenBy(o.combat.grit) * (r.data.type === "skirmisher" || r.data.type === "archer" ? B.LIGHT_ROUT_SHARE : 1);
      }
    }

    snap();

    // ── 6. Victory ──
    // Nobody fights to the last regiment: once most of an army has gone, the rest give up the field.
    const share = [0, 1].map((s) => regs.reduce((n, r) => n + (r.info.side === s && active(r) ? r.alive : 0), 0) / startMen[s]);
    for (const s of [0, 1] as Side[]) {
      if (lostAt >= 0 || share[s] === 0 || resolve.leaving[s] || share[s] > B.COLLAPSE_SHARE || share[1 - s] < share[s] * B.COLLAPSE_EDGE) continue;
      log(t, s, "rout", `${armies[s].general.name}'s army has had enough. The rest leave the field!`);
      for (const r of regs) if (r.info.side === s && active(r)) {
        r.state = "routing";
        r.wild = null;
        routedCount[s]++;
      }
      share[s] = 0;
    }
    if (lostAt < 0 && (share[0] === 0 || share[1] === 0)) {
      lostAt = t;
      winner = share[0] > 0 ? 0 : share[1] > 0 ? 1 : null;
      const s = share[0] === 0 ? 0 : 1;
      // Did they run, or did most of them march off together?
      ending = resolve.leaving[s] && walkedOff(s) ? "withdrew" : "broken";
    }
    if (lostAt < 0) {
      if (resolve.leaving[0] || resolve.leaving[1]) {
        if (resolve.gotAway(t)) {
          ending = resolve.leaving[0] && resolve.leaving[1] ? "both left" : "withdrew";
          break;
        }
      }
      if (t >= dark) {
        ending = resolve.leaving[0] !== resolve.leaving[1] ? "withdrew" : "nightfall";
        log(t, 0, "night", "Night falls, and the fighting dies away.");
        break;
      }
    }
    // The winners chase for a while. This is where a beaten army does most of its dying.
    if (lostAt >= 0 && (t - lostAt >= B.CHASE_SECONDS || winner === null || ending === "withdrew" || !regs.some((r) => r.info.side !== winner && r.state === "routing"))) break;
  }

  const starting: [number, number] = [0, 0];
  const casualties: [number, number] = [0, 0];
  const dead: [number, number] = [0, 0];
  const strength: [number, number] = [0, 0];
  for (const r of regs) {
    starting[r.info.side] += r.info.start;
    casualties[r.info.side] += r.info.start - r.alive;
    dead[r.info.side] += r.dead;
    if (active(r)) strength[r.info.side] += r.alive;
  }
  const left: Side | null = ending !== "withdrew" ? null : resolve.leaving[0] ? 0 : 1;
  if (left !== null) {
    // Holding the field counts as winning, unless the army that left had plainly not been beaten.
    const lost = [0, 1].map((s) => casualties[s] / starting[s]);
    const holder: Side = left ? 0 : 1;
    winner = !resolve.beaten[left] && lost[left] < B.LIGHT_LOSSES && casualties[left] <= casualties[holder] * B.EVEN_LOSSES ? null : holder;
  }
  if (ending === "time" && winner === null && t >= B.BATTLE_MAX_SECONDS) winner = strength[0] > strength[1] * 1.1 ? 0 : strength[1] > strength[0] * 1.1 ? 1 : null;

  return {
    seed,
    winner,
    ending,
    left,
    rides: command.rides,
    rallied,
    looted: pursuit.looted,
    heat: heat.map(Math.round) as [number, number],
    duration: t,
    regiments: regs.map((r) => r.info),
    snapshots,
    events,
    casualties: casualties.map(Math.round) as [number, number],
    dead: dead.map(Math.round) as [number, number],
    starting,
    routed: routedCount,
    generalFell,
    turned,
    units: regs.map((r) => ({ lost: r.info.start - r.alive, dead: r.dead, kills: r.kills, broke: Number(r.brokeAt >= 0 || r.state === "destroyed") })),
  };

  /** Of this army's regiments, did more march off than run? */
  function walkedOff(s: number) {
    const own = regs.filter((r) => r.info.side === s);
    return own.filter((r) => r.state === "withdrawn").length >= own.filter((r) => r.state !== "withdrawn").length;
  }
  /** Run or ride away from an enemy, bending along the edge of the field rather than off it. */
  function rideOff(r: Reg, foe: Reg) {
    const d = dist(r, foe) || 1;
    const edge = B.FIELD_HALF_DEPTH - 20, side = B.FIELD_HALF_WIDTH - 20;
    const x = Math.max(-side, Math.min(side, r.x + ((r.x - foe.x) / d) * 60));
    const z = Math.max(-edge, Math.min(edge, r.z + ((r.z - foe.z) / d) * 60));
    marchTo(r, x, z, dt, B.CHARGE_SPEED);
  }
  /** Horse archers: ride in shooting, turn away before contact, come round again. */
  function rideAndShoot(r: Reg, nearest: Reg) {
    const d = dist(r, nearest);
    // Enemy horse can catch them, so they turn away from it sooner.
    if (d < B.RIDE_IN + (nearest.data.type === "cavalry" ? 30 : 0) + nearest.info.depth / 2) r.ridingOff = true;
    else if (d > B.RIDE_OUT) r.ridingOff = false;
    r.target = nearest.i;
    const inRange = d <= r.data.ranged!.range + nearest.info.depth / 2;
    r.state = inRange ? "shooting" : "moving";
    if (inRange && r.volleyCooldown === 0) looseVolley(r, nearest); // they shoot forwards riding in and over the shoulder riding off
    if (r.ridingOff) rideOff(r, nearest);
    else marchTo(r, nearest.x, nearest.z, dt, inRange ? B.CHARGE_SPEED : 1);
  }
  /** One volley of arrows, stones or javelins. */
  function looseVolley(r: Reg, target: Reg) {
    r.volleyCooldown = B.VOLLEY_SECONDS * saving(r);
    r.ammo--;
    const falloff = 1 - 0.4 * Math.min(1, dist(r, target) / Math.max(1, r.data.ranged!.range));
    const defence = 1 - target.data.defense / 200;
    const killed = Math.min(target.alive, r.alive * (r.data.ranged!.damage / 100) * B.RANGED_KILL_RATE * falloff * defence * missileGround(field, r, target) * conditions(field.sky, t).shoot(undefined) * between(rng, 0.7, 1.3));
    r.kills += killed;
    applyLoss(target, killed, "missile");
  }
  /** One volley from a gunpowder regiment. */
  function fireGuns(r: Reg, target: Reg) {
    const killed = Math.min(target.alive, gunLoss(r, target, t, rng) * missileGround(field, r, target) * conditions(field.sky, t).shoot(r.data.ranged!.weapon));
    r.kills += killed;
    r.flashUntil = t + B.FLASH_SECONDS;
    if (r.volleys === 0) log(t, r.info.side, "fire", `${r.info.name} OPEN FIRE on ${target.info.name}.`);
    r.volleyCooldown = reload(r);
    r.volleys++;
    r.ammo--;
    r.smoke = smokeAfter(r);
    target.underFireUntil = t + B.UNDER_FIRE_SECONDS;
    if (active(target) && attackAngle(r, target) !== "front") turned.set(`${r.i}>${target.i}`, (turned.get(`${r.i}>${target.i}`) ?? 0) + r.volleyCooldown);
    applyLoss(target, killed, "gun", B.GUNFIRE_MORALE * (knowsGuns[target.info.side] ? 1 : B.NEVER_SEEN_GUNS));
  }
  function applyLoss(r: Reg, killed: number, how: keyof typeof B.DEAD_SHARE, shock = 1) {
    const before = r.alive;
    r.alive = Math.max(0, r.alive - killed);
    r.morale -= ((before - r.alive) / r.info.start) * 100 * B.CASUALTY_MORALE * shock * B.shakenBy(r.combat.grit);
    const dead = (before - r.alive) * B.DEAD_SHARE[how];
    r.dead += dead;
    fallen.add(r, dead);
  }
}
const B_SNAP = SNAP_FIELDS;
