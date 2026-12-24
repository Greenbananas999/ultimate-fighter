/** Who is on the field: every man, and the squads they belong to. */
import type { Company, Gun, UnitKind } from "../../data/companies";
import { FIRE } from "../balance";
import type { Spot } from "./ground";
import type { SquadOrders } from "./orders";

export type Side = 0 | 1;
export type Life = "ok" | "wounded" | "dead" | "captured" | "gone";
export type Pose = "run" | "stand" | "kneel" | "prone";
export type SquadState = "holding" | "hiding" | "moving" | "bounding" | "firing" | "pinned" | "rushing" | "fallingBack" | "rallying" | "out";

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
}

export interface Squad {
  i: number;
  side: Side;
  name: string;
  kind: UnitKind;
  platoon: number;
  men: Man[];
  start: number;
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
}

export function muster(c: Company, side: Side, orders: (SquadOrders | null)[], firstMan: number, firstSquad: number, day: number): Squad[] {
  let id = firstMan;
  return c.units.map((u, k) => {
    const o = orders[k];
    const squad = {
      i: firstSquad + k, side, name: u.name, kind: u.kind, platoon: u.platoon, men: [], start: 0, state: "holding", nerve: 0, nerveCap: 0, orders: o,
      step: 0, stepAt: 0, arrived: false, goal: { x: o?.x ?? 0, z: o?.z ?? 0 }, placed: "", covered: false, dugIn: false, target: -1, retarget: 0, bound: 0, boundAt: 0, pinnedNow: false, underFire: -99,
      waiting: -1, rush: false, leg: null, heldFire: false, alertAt: 0, rallyAt: 0, breaks: 0, gunnerDownAt: -1, day, seenAt: -999, seenX: 0, seenZ: 0, ok: [], x: 0, z: 0, pin: 0,
    } as Squad;
    for (const m of c.squads[u.squad])
      for (let n = 0; n < m.count; n++)
        squad.men.push({
          i: id++, side, squad, role: m.role, gun: c.guns[m.gun], leader: m.leader, team: m.team, x: 0, z: 0, facing: side ? Math.PI : 0, to: { x: 0, z: 0 },
          life: "ok", pose: "stand", pin: 0, ammo: c.guns[m.gun].ammo, grenades: m.grenades, reload: 1 + (n % 3), throwIn: 0, climb: 0, still: 0, lastShot: -99, spotted: -1,
        });
    squad.start = squad.men.length;
    squad.nerve = squad.nerveCap = Math.min(100, c.stats.nerve * day);
    // Gunners in the middle, with the riflemen of each team on either side.
    squad.men.sort((a, b) => a.team - b.team || Number(b.gun.kind === "auto" || b.gun.kind === "mg") - Number(a.gun.kind === "auto" || a.gun.kind === "mg"));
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
}

export const inFight = (s: Squad) => s.state !== "out" && s.ok.length > 0;
export const standing = (s: Squad) => inFight(s) && s.state !== "fallingBack" && s.state !== "rallying";
export const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** Read a number off a [distance, value] table, blending in between. */
export function read(table: [number, number][], d: number): number {
  for (let i = 1; i < table.length; i++) {
    const [d0, v0] = table[i - 1], [d1, v1] = table[i];
    if (d <= d1) return v0 + ((v1 - v0) * (d - d0)) / (d1 - d0);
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
