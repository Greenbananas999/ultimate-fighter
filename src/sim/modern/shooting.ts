/** Spotting, shooting, pinning and grenades. */
import type { Company } from "../../data/companies";
import { FIRE } from "../balance";
import type { Rng } from "../rng";
import { maskedAim } from "./gas";
import { sight, type FireField } from "./ground";
import { alongTheLine, anyWithin, gap, inFight, read, rolling, thin, within, type Man, type Squad } from "./men";

/** One trigger pull (or grenade), for the 3D view. */
export interface Shot { t: number; from: number; x: number; z: number; /** Rounds in the burst; 0 = something that explodes, see `what`. */ rounds: number; hit: boolean; what?: Bang }
export type Bang = "gas" | "grenade" | "mortar" | "shell" | "piercing" | "rocket" | "howitzer" | "charge" | "flame" | "smoke" | "launched";
/** A mortar bomb on its way down. */
export interface Bomb { lands: number; x: number; z: number; by: Man; blast: number; what?: Bang; /** A gas shell: how strong the cloud it leaves is. */ gas?: number }

export interface Fight {
  field: FireField;
  companies: [Company, Company];
  squads: Squad[];
  rng: Rng;
  t: number;
  dt: number;
  onShot: (s: Shot) => void;
  /** `what` hit him, if it wasn't the gun of the man who did it. */
  onHit: (m: Man, by: Man, what?: string) => void;
  /** Bullets strike a vehicle. */
  onPlate: (s: Squad, by: Man) => void;
  bombs: Bomb[];
}

const skill = (f: Fight, m: Man) => 1 + ((f.companies[m.side].stats.training - 50) / 50) * FIRE.TRAINING_AIM;

/** Each squad takes a look round every two seconds, through one man's eyes at a time. */
export function lookAround(f: Fight) {
  const turn = Math.round(f.t / f.dt);
  for (const s of f.squads) {
    if (!inFight(s) || s.aboard || f.t < s.alertAt || (turn + s.i) % Math.round(2 / f.dt)) continue;
    const eyes = s.ok[Math.floor(f.rng() * s.ok.length)];
    if (eyes.pin > FIRE.PIN_STOPS) continue;
    const eye = (0.6 + f.companies[s.side].stats.fieldcraft / 125) * (s.kind === "scout" || s.kind === "car" ? FIRE.SCOUT_EYES : s.hull && !thin(s.hull) ? FIRE.TANK_BLIND : 1);
    for (const e of f.squads) {
      if (e.side === s.side || e.aboard || !inFight(e) || !within(s, e, 520)) continue;
      const hide = (1.4 - f.companies[e.side].stats.fieldcraft / 125) * (e.kind === "sniper" ? FIRE.SNIPER_HIDES : e.kind === "scout" ? FIRE.SCOUT_HIDES : 1);
      let seen = 0;
      for (const m of e.ok) {
        const firing = f.t - m.lastShot < 3, roll = f.rng();
        const odds = FIRE.SPOT_STANCE[m.pose] * eye * hide * (firing ? FIRE.SPOT_FIRING : 1);
        // Most looks fail even at point-blank odds, so rule those out before measuring anything.
        if (roll > FIRE.SPOT[0][1] * odds || roll > read(FIRE.SPOT, Math.sqrt((eyes.x - m.x) ** 2 + (eyes.z - m.z) ** 2)) * odds) continue;
        const v = sight(f.field, eyes.x, eyes.z, m.x, m.z);
        if (!v.clear || (v.cover && !firing && f.rng() > FIRE.SPOT_COVER)) continue;
        m.spotted = f.t + FIRE.SPOT_SECONDS;
        seen++;
      }
      if (seen) [e.seenAt, e.seenX, e.seenZ] = [f.t, e.x, e.z];
    }
  }
}

/** Pick which enemy squad to shoot at: near, dangerous and in the open first. */
export function pickTarget(f: Fight, s: Squad) {
  if (f.t < s.retarget) return;
  s.retarget = f.t + 3;
  let best = Infinity;
  s.target = -1;
  for (const e of f.squads) {
    if (e.side === s.side || !inFight(e) || e.aboard || (rolling(e) && !thin(e.hull)) || e.hull?.dead) continue; // bullets are wasted on armour
    const ago = f.t - e.seenAt;
    if (ago > FIRE.REMEMBER_SECONDS) continue;
    let cost = gap(s, { x: e.seenX, z: e.seenZ }) + ago * 6;
    if (e.state === "rushing" || e.state === "bounding") cost *= 0.6;
    if (e.kind === "mg") cost *= 0.75;
    if (e.state === "fallingBack") cost *= 1.8;
    if (!sight(f.field, s.x, s.z, e.seenX, e.seenZ).clear) cost += 250;
    // Squads near each other gang up on one target: that is what pins it.
    if (f.squads.some((o) => o.target === e.i && o !== s && o.side === s.side && within(o, s, 130))) cost *= FIRE.GANG_UP;
    if (cost < best) [best, s.target] = [cost, e.i];
  }
}

export function shoot(f: Fight, m: Man) {
  const s = m.squad, e = f.squads[s.target];
  if (m.gun.kind === "flame") return flame(f, m, e);
  if (rolling(s) && m.gun.kind !== "mg") return;
  if (!e || m.reload > 0 || m.pin > FIRE.PIN_STOPS || m.pose === "run" || m.climb > 0 || m.ammo < 1 || !inFight(e)) return;
  // Aim at a man he can see; failing that, spray the hedge where they were last seen.
  const seen = e.ok.filter((x) => x.spotted > f.t);
  let mark: Man | null = null, view = { clear: false, cover: null as ReturnType<typeof sight>["cover"] };
  const scope = m.gun.kind === "scoped", prize = scope ? seen.filter((x) => x.leader || x.gun.kind === "mg" || x.gun.kind === "auto") : [];
  for (let k = 0; k < 3 && seen.length && !mark; k++) {
    const from = k === 0 && prize.length ? prize : seen, x = from[Math.floor(f.rng() * from.length)];
    if (gap(m, x) > m.gun.range * 1.3) continue;
    const v = sight(f.field, m.x, m.z, x.x, x.z);
    if (v.clear) [mark, view] = [x, v];
  }
  const blind = !mark;
  if (!mark) {
    if (f.t - e.seenAt > FIRE.REMEMBER_SECONDS || m.gun.kind === "pistol" || m.ammo < m.gun.ammo * 0.35 || f.rng() < 0.4) return void (m.reload = 2);
    mark = e.ok[Math.floor(f.rng() * e.ok.length)];
    view = sight(f.field, m.x, m.z, mark.x, mark.z);
    if (!view.clear || gap(m, mark) > m.gun.range) return void (m.reload = 2);
  }
  const d = gap(m, mark), g = m.gun;
  m.ammo -= g.burst;
  m.lastShot = f.t;
  m.facing = Math.atan2(mark.x - m.x, mark.z - m.z);
  m.reload = (60 / g.perMinute) * (0.7 + f.rng() * 0.6) * (1 + m.pin) * (m.ammo < g.ammo * 0.25 ? 1.6 : 1);
  const settled = g.kind === "mg" && m.still < FIRE.SET_UP ? 0.35 : 1;
  const chance =
    FIRE.HIT_CHANCE * (g.accuracy / 50) * g.burst ** FIRE.BURST_POWER * read(FIRE.HIT_BY_DISTANCE, d) * (d > g.range ? FIRE.OUT_OF_RANGE : 1) * FIRE.TARGET[mark.pose] *
    (view.cover ? FIRE.COVER[view.cover] : 1) * (e.dugIn ? FIRE.DUG_IN : 1) * (blind ? FIRE.BLIND_FIRE : 1) * skill(f, m) * maskedAim(m) * s.day * (1 - FIRE.PINNED_AIM * m.pin) * settled * (scope ? FIRE.SNIPER_AIM : 1) * (rolling(e) ? FIRE.TRUCK_SIZE : 1);
  const hit = f.rng() < Math.min(0.9, chance * (alongTheLine(e, m) ? FIRE.ENFILADE : 1));
  f.onShot({ t: f.t, from: m.i, x: mark.x + (hit ? 0 : (f.rng() - 0.5) * 5), z: mark.z + (hit ? 0 : (f.rng() - 0.5) * 5), rounds: g.burst, hit });
  scare(f, e, mark.x, mark.z, (FIRE.PIN_PER_SHOT * g.pinning) / 100 * settled * (view.cover ? FIRE.PIN_IN_COVER : 1), FIRE.PIN_REACH);
  if (hit) rolling(e) ? f.onPlate(e, m) : f.onHit(mark, m);
}

/** A flamethrower only reaches across a hedge, but nobody stays to be burned. */
function flame(f: Fight, m: Man, e: Squad | undefined) {
  if (!e || m.reload > 0 || m.ammo < 1 || m.pin > FIRE.PIN_STOPS || !inFight(e) || rolling(e) || !anyWithin(e, m, FIRE.FLAME_REACH)) return;
  const mark = e.ok.reduce((p, x) => (gap(m, x) < gap(m, p) ? x : p));
  if (!sight(f.field, m.x, m.z, mark.x, mark.z).clear) return;
  m.ammo -= m.gun.burst;
  m.reload = 60 / m.gun.perMinute;
  m.lastShot = f.t;
  m.facing = Math.atan2(mark.x - m.x, mark.z - m.z);
  let hit = false;
  for (const x of e.ok.filter((x) => gap(x, mark) < 5)) if (f.rng() < FIRE.FLAME_HIT) (hit = true), f.onHit(x, m, "flame");
  e.nerve -= FIRE.FLAME_NERVE;
  f.onShot({ t: f.t, from: m.i, x: mark.x, z: mark.z, rounds: 0, hit, what: "flame" });
  scare(f, e, mark.x, mark.z, 0.8, 14);
}

/** The first shots at a surprised company: these men wake up quickly, the others wonder what the noise is. */
function wake(f: Fight, e: Squad) {
  e.alertAt = Math.min(e.alertAt, f.t + FIRE.SURPRISED_SECONDS);
  for (const o of f.squads) if (o.side === e.side) o.alertAt = Math.min(o.alertAt, f.t + FIRE.SURPRISED_NEIGHBOURS);
}

/** Shots landing close by push heads down. Trained men recover their wits sooner. */
export function scare(f: Fight, e: Squad, x: number, z: number, amount: number, reach: number) {
  if (f.t < e.alertAt) wake(f, e);
  e.underFire = f.t;
  const calm = (1.3 - f.companies[e.side].stats.training / 200) * (e.dugIn ? FIRE.DUG_IN_PIN : e.sunken ? FIRE.TRENCH_PIN : 1);
  for (const m of e.ok) {
    const d = Math.hypot(m.x - x, m.z - z);
    if (d < reach) m.pin = Math.min(1, m.pin + amount * calm * (1 - (0.5 * d) / reach));
  }
}

export function throwGrenade(f: Fight, m: Man) {
  const e = f.squads[m.squad.target];
  if (!e || m.grenades < 1 || m.throwIn > 0 || m.pin > 0.6 || m.climb > 0 || f.t - e.seenAt > FIRE.REMEMBER_SECONDS) return;
  const near = e.ok.filter((x) => within(m, x, FIRE.GRENADE_RANGE) && !within(m, x, 6));
  if (!near.length || f.rng() > 0.05) return;
  const mark = near[Math.floor(f.rng() * near.length)];
  if (anyWithin(m.squad, mark, 7)) return; // too close to our own men
  m.grenades--;
  m.throwIn = FIRE.GRENADE_SECONDS;
  const x = mark.x + (f.rng() - 0.5) * 9, z = mark.z + (f.rng() - 0.5) * 9;
  let hit = false;
  for (const v of [...e.ok]) if (Math.hypot(v.x - x, v.z - z) < FIRE.GRENADE_BURST && f.rng() < FIRE.GRENADE_HIT) (hit = true), f.onHit(v, m, "grenade");
  f.onShot({ t: f.t, from: m.i, x, z, rounds: 0, hit });
  scare(f, e, x, z, FIRE.GRENADE_PIN, FIRE.GRENADE_BURST * 2);
}
