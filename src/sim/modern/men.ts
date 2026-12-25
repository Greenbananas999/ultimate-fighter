/** Who is on the field: every man, and the squads they belong to. */
import { onWheels, type Cannon, type Company, type FieldGun, type Gun, type Launcher, type Mortar, type Rocket, type UnitKind, type Vehicle } from "../../data/companies";
import { FIRE } from "../balance";
import type { Spot } from "./ground";
import type { SquadOrders } from "./orders";

export type Side = 0 | 1;
export type Life = "ok" | "wounded" | "dead" | "captured" | "gone";
export type Pose = "run" | "stand" | "kneel" | "prone";
export type SquadState = "holding" | "hiding" | "moving" | "bounding" | "firing" | "pinned" | "rushing" | "fallingBack" | "rallying" | "out" | "riding";

/** The tank a crew sits in. Until it is knocked out the men inside can't be hit, pinned or frightened. */
export interface Hull {
  type: Vehicle;
  x: number;
  z: number;
  yaw: number;
  /** Where the gun points, on the map. */
  aim: number;
  speed: number;
  goal: Spot | null;
  /** Forcing a way through a bank: done at this time, or -1. */
  breachAt: number;
  reload: number;
  shells: number;
  piercing: number;
  /** Waiting at the current hedge since this time, or -1. */
  waiting: number;
  dead: boolean;
  burning: boolean;
  /** Corners still to drive round on the way to `goal`. */
  path: Spot[];
  /** Bullets that went through a thin-skinned vehicle. A few of them stop it. */
  holes: number;
  /** Held up behind another vehicle since this time, or -1. */
  queued: number;
}
/** Anything a cannon can be fired from: a tank, or a gun on wheels. */
export type Mount = Pick<Hull, "x" | "z" | "yaw" | "aim" | "speed" | "breachAt" | "reload" | "shells" | "piercing"> & { type: { turret: boolean; cannon?: Cannon } };
/** A towed gun. `towed` = still hooked up behind its truck. */
export interface Piece extends Mount { gun: FieldGun; towed: boolean }

/** A mortar and how well its crew has found the range. */
export interface Tube { type: Mortar; rounds: number; smoke: number; reload: number; target: number; /** Metres its bombs land off the mark. */ error: number }

export interface Man {
  i: number;
  side: Side;
  squad: Squad;
  role: string;
  gun: Gun;
  leader: boolean;
  team: 0 | 1;
  x: number;
  z: number;
  facing: number;
  /** Where he is headed. */
  to: Spot;
  life: Life;
  pose: Pose;
  /** 0 = calm, 1 = face in the dirt. */
  pin: number;
  ammo: number;
  grenades: number;
  /** Seconds until he can shoot, throw or get over a bank. */
  reload: number;
  throwIn: number;
  climb: number;
  still: number;
  lastShot: number;
  /** Until when the other side has him spotted. */
  spotted: number;
  /** Anti-tank rockets he carries. */
  rocket: Rocket | null;
  rockets: number;
  rocketIn: number;
  /** A grenade launcher besides his gun, and grenades for it. */
  launcher: Launcher | null;
  launches: number;
  launchIn: number;
  /** Creeping up on a tank: where he will fire from. */
  hunt: Spot | null;
  /** Gas: when his mask goes on (-1 = no alarm yet), and whether it is on now. */
  maskAt: number;
  masked: boolean;
  /** Seconds he has spent in gas, masked or not. */
  gassed: number;
}

export interface Squad {
  i: number;
  side: Side;
  name: string;
  kind: UnitKind;
  platoon: number;
  /** Which company of a battalion, from 1. 0 = the battalion's own, or there is only one company. */
  company: number;
  men: Man[];
  start: number;
  hull: Hull | null;
  tube: Tube | null;
  piece: Piece | null;
  charges: number;
  /** Engineers setting a charge: when it goes off, or -1. */
  fuseAt: number;
  /** The vehicle this squad is sitting in, and for a carrier the squad it brings. */
  aboard: Squad | null;
  load: Squad | null;
  state: SquadState;
  nerve: number;
  nerveCap: number;
  orders: SquadOrders | null;
  step: number;
  stepAt: number;
  arrived: boolean;
  /** Where the squad is going, and whether its men have been given places there. */
  goal: Spot;
  placed: string;
  covered: boolean;
  /** In foxholes dug before the fight. Lost as soon as they leave. */
  dugIn: boolean;
  /** Standing in a trench or a shell hole, which shelters them wherever they are and however they got there. */
  sunken: boolean;
  /** The enemy squad it is shooting at, or -1. */
  target: number;
  retarget: number;
  /** Which team is rushing. */
  bound: 0 | 1;
  boundAt: number;
  pinnedNow: boolean;
  underFire: number;
  /** Waiting for its chance to rush since this time, or -1. */
  waiting: number;
  rush: boolean;
  /** An assault goes hedge by hedge: where this leg ends, or null when the next one hasn't been picked. */
  leg: Spot | null;
  heldFire: boolean;
  /** Taken by surprise, the squad does nothing until this time. */
  alertAt: number;
  rallyAt: number;
  breaks: number;
  gunnerDownAt: number;
  /** Shared by the whole company: 1 = an ordinary day. */
  day: number;
  /** When and where the enemy last saw this squad. */
  seenAt: number;
  seenX: number;
  seenZ: number;
  // Refreshed every step.
  ok: Man[];
  x: number;
  z: number;
  pin: number;
  /** How far the furthest man is from the middle. */
  spread: number;
}

export function muster(c: Company, side: Side, orders: (SquadOrders | null)[], firstMan: number, firstSquad: number, day: number): Squad[] {
  let id = firstMan;
  return c.units.map((u, k) => {
    const o = orders[k];
    const squad = {
      i: firstSquad + k, side, name: u.name, kind: u.kind, platoon: u.platoon, company: u.company ?? 0, men: [], start: 0, hull: null, tube: null, piece: null, charges: u.charges ?? 0, fuseAt: -1, aboard: null, load: null, state: "holding", nerve: 0, nerveCap: 0, orders: o,
      step: 0, stepAt: 0, arrived: false, goal: { x: o?.x ?? 0, z: o?.z ?? 0 }, placed: "", covered: false, dugIn: false, sunken: false, target: -1, retarget: 0, bound: 0, boundAt: 0, pinnedNow: false, underFire: -99,
      waiting: -1, rush: false, leg: null, heldFire: false, alertAt: 0, rallyAt: 0, breaks: 0, gunnerDownAt: -1, day, seenAt: -999, seenX: 0, seenZ: 0, ok: [], x: 0, z: 0, pin: 0, spread: 0,
    } as Squad;
    for (const m of c.squads[u.squad])
      for (let n = 0; n < m.count; n++)
        squad.men.push({
          i: id++, side, squad, role: m.role, gun: c.guns[m.gun], leader: m.leader, team: m.team, x: 0, z: 0, facing: side ? Math.PI : 0, to: { x: 0, z: 0 },
          life: "ok", pose: "stand", pin: 0, maskAt: -1, masked: false, gassed: 0, ammo: c.guns[m.gun].ammo, grenades: m.grenades, reload: 1 + (n % 3), throwIn: 0, climb: 0, still: 0, lastShot: -99, spotted: -1, rocket: null, rockets: 0, rocketIn: 0, launcher: m.launcher ? c.launchers[m.launcher] : null, launches: m.launcher ? c.launchers[m.launcher].rounds : 0, launchIn: 4, hunt: null,
        });
    squad.start = squad.men.length;
    squad.nerve = squad.nerveCap = Math.min(100, c.stats.nerve * day);
    // Gunners in the middle, with the riflemen of each team on either side.
    squad.men.sort((a, b) => a.team - b.team || Number(b.gun.kind === "auto" || b.gun.kind === "mg") - Number(a.gun.kind === "auto" || a.gun.kind === "mg"));
    const r = u.rockets;
    if (r) for (const m of squad.men.filter((x) => !x.leader && x.gun.kind === "rifle").slice(-r.men)) [m.rocket, m.rockets] = [c.rockets[r.type], r.each];
    const v = onWheels(u.kind) ? c.vehicles[u.weapon!] : null, piece = u.kind === "gun" ? c.fieldGuns[u.weapon!] : null, tube = u.kind === "mortar" ? c.mortars[u.weapon!] : null;
    if (v) squad.hull = { type: v, x: squad.goal.x, z: squad.goal.z, yaw: side ? Math.PI : 0, aim: side ? Math.PI : 0, speed: 0, goal: null, breachAt: -1, reload: 4, shells: v.cannon?.shells ?? 0, piercing: v.cannon?.piercing ?? 0, waiting: -1, dead: false, burning: false, path: [], holes: 0, queued: -1 };
    if (piece) squad.piece = { gun: piece, type: { turret: true, cannon: piece.cannon }, x: squad.goal.x, z: squad.goal.z, yaw: side ? Math.PI : 0, aim: side ? Math.PI : 0, speed: 0, breachAt: -1, reload: 8, shells: piece.cannon.shells, piercing: piece.cannon.piercing, towed: false };
    if (tube) squad.tube = { type: tube, rounds: tube.rounds, smoke: tube.smoke, reload: 15, target: -1, error: 0 };
    return squad;
  });
}

/** Bring the squad's summary numbers up to date. */
export function refresh(s: Squad) {
  s.ok = s.men.filter((m) => m.life === "ok");
  const n = s.ok.length;
  if (!n) return;
  let x = 0, z = 0, pin = 0;
  for (const m of s.ok) (x += m.x), (z += m.z), (pin += m.pin);
  s.x = x / n;
  s.z = z / n;
  s.pin = pin / n;
  let far = 0;
  for (const m of s.ok) far = Math.max(far, (m.x - s.x) ** 2 + (m.z - s.z) ** 2);
  s.spread = Math.sqrt(far);
}

export const inFight = (s: Squad) => s.state !== "out" && s.ok.length > 0;
export const standing = (s: Squad) => inFight(s) && s.state !== "fallingBack" && s.state !== "rallying";
/** The front of a tank, pushed into the hedge: where the crew see and shoot from, and what others see of it. */
export const nose = (h: Pick<Hull, "x" | "z" | "yaw">): Spot => ({ x: h.x + Math.sin(h.yaw) * 1.9, z: h.z + Math.cos(h.yaw) * 1.9 });
/** Still driving and fighting. */
export const rolling = (s: Squad): s is Squad & { hull: Hull } => !!s.hull && !s.hull.dead;
/** Behind steel, in his own vehicle or as a passenger. */
export const inside = (s: Squad) => rolling(s) || !!s.aboard;
/** Bullets are worth firing at it. */
export const thin = (h: Hull) => h.type.bulletproof < 1;
/** Squads that fight on foot with rifles: they storm, hold ground and look after tanks. */
export const onFoot = (s: Squad) => s.kind === "rifle" || s.kind === "engineer";
export const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
/** Is a less than r metres from b? Same answer as `gap(a, b) < r`, but much quicker, so big fights use it. */
export const within = (a: Spot, b: Spot, r: number) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r;
/** Squads' middles are only brought up to date once a step, and a tank's crew sit a little ahead of theirs. */
export const LAG = 4;
/** Is any man of this squad that close? Looks at each man only when the squad as a whole is near enough. */
export const anyWithin = (s: Squad, b: Spot, r: number) => within(s, b, r + s.spread + LAG) && s.ok.some((m) => within(m, b, r));

/** Read a number off a [distance, value] table, blending in between. */
export function read(table: [number, number][], d: number): number {
  for (let i = 1; i < table.length; i++) {
    const p = table[i];
    if (d > p[0]) continue;
    const o = table[i - 1];
    return o[1] + ((p[1] - o[1]) * (d - o[0])) / (p[0] - o[0]);
  }
  return table[table.length - 1][1];
}

/** Someone picks up the squad's machine gun when the gunner is hit. */
export function passTheGun(s: Squad, t: number): Man | null {
  const big = (m: Man) => m.gun.kind === "auto" || m.gun.kind === "mg";
  if (s.gunnerDownAt < 0 || t - s.gunnerDownAt < FIRE.TAKE_OVER) return null;
  s.gunnerDownAt = -1;
  const lost = s.men.find((m) => big(m) && m.life !== "ok" && m.life !== "gone" && m.ammo > 0);
  const next = s.ok.filter((m) => !m.leader && !big(m)).sort((a, b) => (lost ? gap(a, lost) - gap(b, lost) : 0))[0];
  if (!lost || !next || s.state === "fallingBack") return null;
  next.gun = lost.gun;
  next.ammo = lost.ammo;
  lost.ammo = 0;
  next.team = 0;
  next.reload = 3;
  return next;
}
/** A dead man's bazooka or Panzerfausts go to the next rifleman. */
export function passTheRockets(s: Squad): Man | null {
  if (s.state === "fallingBack") return null;
  const lost = s.men.find((m) => m.rockets > 0 && (m.life === "dead" || m.life === "wounded")), next = lost && s.ok.filter((m) => !m.leader && !m.rocket && m.gun.kind === "rifle").sort((a, b) => gap(a, lost) - gap(b, lost))[0];
  if (!lost || !next || s.pinnedNow) return null;
  [next.rocket, next.rockets, next.rocketIn, lost.rockets] = [lost.rocket, lost.rockets, FIRE.TAKE_OVER, 0];
  return next;
}
/** Are shots from there coming in along the line of men instead of across it? Then banks and foxholes help less, and one burst passes many men. */
export function alongTheLine(s: Squad, from: Spot): boolean {
  let xx = 0, xz = 0, zz = 0;
  for (const m of s.ok) (xx += (m.x - s.x) ** 2), (zz += (m.z - s.z) ** 2), (xz += (m.x - s.x) * (m.z - s.z));
  // Too bunched up or scattered to be called a line.
  if (s.spread < 5 || (xx - zz) ** 2 + 4 * xz * xz < (0.8 * (xx + zz)) ** 2) return false;
  const line = Math.atan2(2 * xz, xx - zz) / 2, shot = Math.atan2(s.z - from.z, s.x - from.x);
  return Math.abs(Math.cos(line - shot)) > 0.94;
}
