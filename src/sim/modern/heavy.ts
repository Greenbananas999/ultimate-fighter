/** Everything that explodes: mortar bombs, tank shells and anti-tank rockets. */
import { FIRE } from "../balance";
import { letOut } from "./carrier";
import { sight, underCover, type Spot } from "./ground";
import { cutWire } from "./trench";
import { anyWithin, gap, inFight, inside, nose, onFoot, read, rolling, standing, thin, type Hull, type Man, type Squad } from "./men";
import { gasCloud } from "./gas";
import { scare, type Bang } from "./shooting";
import { gaveWay, giveUp, known, type Battle } from "./squad";

/** A burst at x,z. It doesn't care whose men are there. `from` = where a flat-flying shell came from; bombs drop from above. */
export function burst(b: Battle, by: Man, x: number, z: number, blast: number, what: Bang, from?: Spot) {
  let hit = false;
  // Shells tear gaps in barbed wire, which is the one way an attack gets through it.
  if (cutWire(b.field, x, z, blast, b.rng)) b.log(by.side, "wire", "A shell tears a gap in the wire.");
  for (const s of b.squads) {
    if (rolling(s) && thin(s.hull) && Math.hypot(s.hull.x - x, s.hull.z - z) < blast * FIRE.BLAST_WRECKS && b.rng() < FIRE.BLAST_WRECK_CHANCE) knockOut(b, s, by);
    if (inside(s) || !s.ok.length || Math.hypot(s.x - x, s.z - z) > 90) continue;
    let near = false;
    for (const m of [...s.ok]) {
      const d = Math.hypot(m.x - x, m.z - z);
      if (d < blast * FIRE.BLAST_FRIGHT) near = true;
      if (d >= blast) continue;
      const bank = from ? sight(b.field, from.x, from.z, m.x, m.z).cover : null;
      // A trench or a shell hole is as good as a foxhole against a shell from above, and better against one from the front.
      const deep = s.dugIn || s.sunken || underCover(b.field, m.x, m.z);
      const chance = FIRE.BLAST_HIT * (1 - d / blast) * FIRE.BLAST_POSE[m.pose] * (deep ? FIRE.BLAST_DUG_IN : bank ? FIRE.BLAST_BANK : 1);
      if (b.rng() < chance) (hit = true), b.onHit(m, by, what);
    }
    if (near) scare(b, s, x, z, FIRE.BLAST_PIN, blast * FIRE.BLAST_FRIGHT);
  }
  b.onShot({ t: b.t, from: by.i, x, z, rounds: 0, hit, what });
}

// ── Mortars ─────────────────────────────────────────────────────────────

/** Our men are stuck in front of the enemy: where should a smoke bomb go to hide them? */
function smokeSpot(b: Battle, s: Squad): Spot | null {
  if (!b.attacking[s.side]) return null;
  for (const o of b.squads) {
    if (o.side !== s.side || !onFoot(o) || !standing(o) || o.rush || o.aboard || o.orders?.steps[o.step].do !== "assault" || (!o.pinnedNow && !o.arrived)) continue;
    const e = b.squads[o.target], d = e && gap(o, e);
    if (!e || e.hull || !known(b, e, 20) || d < 45 || d > 190) continue;
    // A row of clouds just in front of the enemy, across his view.
    for (const k of [0, -1, 1]) {
      const dx = (o.x - e.seenX) / d, dz = (o.z - e.seenZ) / d, off = Math.min(28, d * 0.35), side = k * FIRE.SMOKE_RADIUS * 1.7, at = { x: e.seenX + dx * off - dz * side, z: e.seenZ + dz * off + dx * side };
      const there = [...(b.field.smoke ?? []).filter((c) => c.until - b.t > FIRE.MORTAR_FLIGHT + 10), ...b.bombs.filter((m) => m.what === "smoke")];
      if (!there.some((c) => gap(c, at) < FIRE.SMOKE_RADIUS * 1.2)) return at;
    }
  }
  return null;
}

/** Bomb whatever the company can see, correcting shot by shot. */
export function workMortar(b: Battle, s: Squad) {
  const tube = s.tube!;
  tube.reload -= b.dt;
  if (!s.arrived || s.pinnedNow || !standing(s) || s.ok.length < 2 || tube.rounds < 1 || tube.reload > 0) return;
  const hide = tube.smoke > 0 ? smokeSpot(b, s) : null;
  if (hide && gap(s, hide) > tube.type.minRange && gap(s, hide) < tube.type.range) {
    tube.smoke--;
    tube.reload = 60 / tube.type.perMinute;
    b.log(s.side, "smoke", `${s.name} lays smoke to hide the attack.`, s.i);
    return void b.bombs.push({ lands: b.t + FIRE.MORTAR_FLIGHT, x: hide.x + (b.rng() - 0.5) * 9, z: hide.z + (b.rng() - 0.5) * 9, by: s.ok[0], blast: 0, what: "smoke" });
  }
  const friends = b.squads.filter((o) => o.side === s.side && inFight(o));
  const cost = (e: Squad) => {
    const at = { x: e.seenX, z: e.seenZ }, d = gap(s, at);
    if (e.side === s.side || !inFight(e) || e.hull || !known(b, e, 45) || d > tube.type.range || d < tube.type.minRange || friends.some((o) => gap(o, at) < FIRE.MORTAR_SAFETY)) return Infinity;
    // Stay on the same target, and go for machine guns and men who aren't moving.
    return 100 + (b.t - e.seenAt) - (e.i === tube.target ? 60 : 0) - (e.kind === "mg" || e.tube ? 25 : 0) - (e.dugIn || e.arrived ? 20 : 0);
  };
  const best = b.squads.map((e) => ({ e, c: cost(e) })).sort((p, q) => p.c - q.c)[0];
  if (!best || best.c === Infinity) return void (tube.reload = 3);
  if (best.e.i !== tube.target) [tube.target, tube.error] = [best.e.i, FIRE.MORTAR_FIRST_ERROR];
  const angle = b.rng() * Math.PI * 2, off = tube.error * Math.sqrt(b.rng());
  tube.error = Math.max(FIRE.MORTAR_BEST_ERROR, tube.error * FIRE.MORTAR_CORRECTS);
  tube.rounds--;
  tube.reload = (60 / tube.type.perMinute) * (0.8 + b.rng() * 0.4);
  const gunner = s.ok.find((m) => m.gun.kind === "pistol") ?? s.ok[0];
  gunner.facing = Math.atan2(best.e.seenX - gunner.x, best.e.seenZ - gunner.z);
  b.bombs.push({ lands: b.t + FIRE.MORTAR_FLIGHT, x: best.e.seenX + Math.sin(angle) * off, z: best.e.seenZ + Math.cos(angle) * off, by: gunner, blast: tube.type.blast });
}
export function landBombs(b: Battle) {
  if (b.field.smoke?.length) b.field.smoke = b.field.smoke.filter((c) => c.until > b.t);
  for (const m of b.bombs.filter((x) => x.lands <= b.t)) {
    if (m.what === "gas") gasCloud(b, m.x, m.z, m.gas ?? 1);
    else if (m.what !== "smoke") burst(b, m.by, m.x, m.z, m.blast, m.what ?? "mortar");
    else {
      (b.field.smoke ??= []).push({ x: m.x, z: m.z, until: b.t + FIRE.SMOKE_SECONDS });
      b.onShot({ t: b.t, from: m.by.i, x: m.x, z: m.z, rounds: 0, hit: false, what: "smoke" });
    }
  }
  b.bombs = b.bombs.filter((x) => x.lands > b.t);
}

// ── Against tanks ───────────────────────────────────────────────────────

/** Does a hit from this direction go through, and does that finish the tank? */
export function strike(b: Battle, by: Man, from: Spot, s: Squad & { hull: Hull }, penetration: number, what: Bang, hit: boolean) {
  const h = s.hull, miss = hit ? 0 : 5 + b.rng() * 9, a = b.rng() * Math.PI * 2;
  b.onShot({ t: b.t, from: by.i, x: h.x + Math.sin(a) * miss, z: h.z + Math.cos(a) * miss, rounds: 0, hit, what });
  if (!hit) return;
  const off = Math.abs(turn(h.yaw, Math.atan2(from.x - h.x, from.z - h.z)));
  // Twice as much punch as armour always goes through; three quarters as much hardly ever does.
  const through = Math.max(0, Math.min(0.95, (penetration / (off < 1 ? h.type.armour.front : h.type.armour.side) - 0.7) / 0.6));
  if (b.rng() > through) return b.log(s.side, "bounce", `The ${h.type.name} shrugs off a hit.`, s.i);
  if (b.rng() < FIRE.TANK_KILLED) knockOut(b, s, by);
}
/** A burst of bullets meets a thin side: most glance off a half-track, none off a truck. */
export function pierced(b: Battle, s: Squad & { hull: Hull }, by: Man) {
  if (b.rng() < s.hull.type.bulletproof) return;
  s.hull.holes++;
  s.underFire = b.t;
  const men = s.load?.aboard === s ? [...s.ok, ...s.load.ok] : s.ok;
  if (men.length && b.rng() < FIRE.BULLET_INSIDE) b.onHit(men[Math.floor(b.rng() * men.length)], by);
  if (s.hull.holes >= FIRE.HOLES_STOP || !s.ok.length) knockOut(b, s, by);
}

function knockOut(b: Battle, s: Squad & { hull: Hull }, by: Man) {
  const h = s.hull;
  h.dead = true;
  h.speed = 0;
  h.burning = b.rng() < FIRE.TANK_BURNS;
  b.log(s.side, s.kind === "carrier" ? "vehicle" : "tank", `${/^([AEIOU]|M\d)/.test(h.type.name) ? "An" : "A"} ${h.type.name} is ${h.burning ? "hit and burning" : "knocked out"}!`, s.i);
  const load = s.load?.aboard === s ? s.load : null;
  if (load) {
    letOut(b, s, load);
    for (const m of [...load.ok]) if (b.rng() < FIRE.CREW_HIT) b.onHit(m, by, "wreck");
  }
  // Whoever can still move bails out over the sides.
  s.men.forEach((m, k) => ([m.x, m.z] = [h.x + (k % 2 ? 2.4 : -2.4), h.z + (k - 2) * 1.3]));
  for (const m of [...s.ok]) if (b.rng() < FIRE.CREW_HIT * (h.burning ? 1.3 : 0.85)) b.onHit(m, by, "wreck");
  giveUp(b, s, `The crew of the ${h.type.name} bail out.`);
  if (s.kind === "tank") gaveWay(b, s);
}

/** Bazookas and Panzerfausts: fire at any tank in reach, and creep up on one that has been left alone. */
export function huntTanks(b: Battle, s: Squad) {
  const armed = s.ok.filter((m) => m.rockets > 0);
  for (const m of s.men) (m.hunt = null), (m.rocketIn = Math.max(0, m.rocketIn - b.dt));
  if (!armed.length || !standing(s) || s.heldFire) return;
  // With no armour about there is nothing to save them for.
  rocketNest(b, s, armed, b.squads.some((e) => e.side !== s.side && !!e.hull && !e.hull.dead) ? FIRE.ROCKETS_KEPT : 0);
  const tanks = b.squads.filter((e): e is Squad & { hull: Hull } => e.side !== s.side && rolling(e) && inFight(e) && known(b, e, 20));
  for (const e of tanks) {
    const h = e.hull;
    for (const m of armed) {
      const d = gap(m, h), r = m.rocket!;
      if (d > r.range || m.rocketIn > 0 || m.pin > 0.6 || m.climb > 0 || !sight(b.field, m.x, m.z, nose(h).x, nose(h).z).clear) continue;
      m.rockets--;
      m.rocketIn = r.reload;
      m.lastShot = b.t;
      m.facing = Math.atan2(h.x - m.x, h.z - m.z);
      strike(b, m, m, e, r.penetration, "rocket", b.rng() < read(FIRE.ROCKET_HITS, d / r.range) * (1 - 0.6 * m.pin));
      if (h.dead) return;
    }
    const alone = !b.squads.some((o) => o.side === e.side && o !== e && !o.hull && standing(o) && gap(o, h) < FIRE.HUNT_ALONE);
    const best = armed.sort((p, q) => gap(p, h) - gap(q, h))[0], d = gap(best, h), reach = best.rocket!.range * 0.6;
    if (!alone || d > FIRE.HUNT_RANGE || d < reach || best.rockets < 1 || s.pin > 0.35) continue;
    best.hunt = { x: h.x + ((best.x - h.x) / d) * reach, z: h.z + ((best.z - h.z) / d) * reach };
    return;
  }
}

/** Rockets to spare? Then a machine gun or a foxhole across the hedge gets one too. A man keeps a few back for tanks. */
function rocketNest(b: Battle, s: Squad, armed: Man[], kept: number) {
  const e = b.squads[s.target];
  if (!e || e.hull || !(e.kind === "mg" || e.piece || e.dugIn) || !known(b, e, 10)) return;
  for (const m of armed) {
    const r = m.rocket!, mark = e.ok.find((x) => x.spotted > b.t && (e.kind !== "mg" || x.gun.kind === "mg")) ?? e.ok.find((x) => x.spotted > b.t);
    if (!mark) return;
    const d = gap(m, mark);
    if (r.blast === 0 || m.rockets <= kept || m.rocketIn > 0 || d > r.range || d < 15 || m.pin > 0.5 || m.climb > 0 || !sight(b.field, m.x, m.z, mark.x, mark.z).clear || b.squads.some((o) => o.side === s.side && anyWithin(o, mark, 10))) continue;
    m.rockets--;
    m.rocketIn = r.reload;
    m.lastShot = b.t;
    m.facing = Math.atan2(mark.x - m.x, mark.z - m.z);
    const off = (1 - read(FIRE.ROCKET_HITS, d / r.range)) * 9;
    burst(b, m, mark.x + (b.rng() - 0.5) * off, mark.z + (b.rng() - 0.5) * off, r.blast ?? FIRE.ROCKET_BLAST, "rocket", m);
  }
}

/** Rifle grenades, M79s and the like: small bursts lobbed onto men behind cover, a little too far away for a throw. */
export function launch(b: Battle, m: Man) {
  const g = m.launcher, e = b.squads[m.squad.target];
  m.launchIn = Math.max(0, m.launchIn - b.dt);
  if (!g || m.launches < 1 || m.launchIn > 0 || m.pin > FIRE.PIN_HALTS || m.pose === "run" || m.climb > 0 || !e || e.hull || !inFight(e) || !known(b, e, 8)) return;
  const mark = e.ok.find((x) => x.spotted > b.t) ?? { x: e.seenX, z: e.seenZ }, d = gap(m, mark);
  if (d < 20 || d > g.range || b.squads.some((o) => o.side === m.side && anyWithin(o, mark, FIRE.LAUNCHER_SAFETY)) || !sight(b.field, m.x, m.z, mark.x, mark.z).clear) return;
  const off = (d / g.range) * FIRE.LAUNCHER_ERROR + 2, a = b.rng() * Math.PI * 2, r = off * Math.sqrt(b.rng());
  m.launches--;
  m.launchIn = (60 / g.perMinute) * (0.8 + b.rng() * 0.4);
  m.reload = Math.max(m.reload, 3);
  m.lastShot = b.t;
  m.facing = Math.atan2(mark.x - m.x, mark.z - m.z);
  burst(b, m, mark.x + Math.sin(a) * r, mark.z + Math.cos(a) * r, g.blast, "launched");
}

/** The shortest way round from one bearing to another. */
export const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
