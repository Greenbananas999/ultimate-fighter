/** Tanks: keep with the infantry, shoot from the hedge, break through it, move on. */
import { FIRE } from "../balance";
import { nextCover, sight, sizeOf, takeCover, type Spot } from "./ground";
import { burst, strike, turn } from "./heavy";
import { anyWithin, gap, inFight, nose, onFoot, read, rolling, standing, type Man, type Mount, type Squad } from "./men";
import { drive, sendTo, type Driven } from "./drive";
import { ahead, followPlan, known, type Battle } from "./squad";

type Tank = Driven;

export function commandTank(b: Battle, s: Tank) {
  const h = s.hull;
  followPlan(b, s);
  const step = s.orders!.steps[s.step];
  if (step.do === "assault") pushOn(b, s);
  else if (s.placed !== `step${s.step}`) {
    s.placed = `step${s.step}`;
    sendTo(s, step.x === null ? { x: h.x, z: h.z } : behindHedge(b, { x: step.x, z: step.z! }, s));
  }
  if (s.heldFire && (b.t - s.underFire < 4 || b.squads.some((e) => e.side !== s.side && inFight(e) && known(b, e, 6) && gap(s, { x: e.seenX, z: e.seenZ }) < FIRE.AMBUSH_RANGE))) s.heldFire = false;
  drive(b, s);
  if (!s.heldFire) shootCannon(b, s, h);
  const front = nose(h);
  for (const m of s.men) [m.x, m.z, m.pose] = [front.x, front.z, "kneel"];
  [s.x, s.z] = [h.x, h.z];
  s.state = h.speed > 0.1 || h.breachAt > 0 ? (s.target >= 0 ? "bounding" : "moving") : s.heldFire ? "hiding" : s.target >= 0 ? "firing" : "holding";
}

/** A place with the nose just into the hedge, if there is one. */
function behindHedge(b: Battle, at: Spot, s: Squad): Spot {
  const dir = ahead(s.side), { spots, covered } = takeCover(b.field, at, { x: at.x, z: at.z + dir * 60 }, 1, 24);
  return covered ? { x: spots[0].x, z: spots[0].z - dir * 1.9 } : at;
}

/** Attack: hedge by hedge like the infantry, but never far ahead of them and never close to men who may have rockets. */
function pushOn(b: Battle, s: Tank) {
  const h = s.hull, dir = ahead(s.side);
  if (h.goal && !s.arrived) return;
  if (h.waiting < 0) h.waiting = b.t;
  const waited = b.t - h.waiting, near = (o: Squad) => gap(h, { x: o.seenX, z: o.seenZ });
  const enemy = b.squads.filter((e) => e.side !== s.side && inFight(e) && !e.hull && standing(e) && known(b, e, FIRE.TANK_REMEMBERS)).sort((p, q) => near(p) - near(q))[0];
  if (waited < FIRE.TANK_WAITS) return;
  // Our own men being in among them already is the sign that it's safe to come up.
  const storming = enemy && b.squads.some((o) => o.side === s.side && onFoot(o) && standing(o) && gap(o, { x: enemy.seenX, z: enemy.seenZ }) < 30);
  if (enemy && near(enemy) < FIRE.TANK_KEEPS_OFF * 2 && !storming) return;
  const friends = b.squads.some((o) => o.side === s.side && onFoot(o) && standing(o) && gap(o, h) < FIRE.TANK_ESCORT && (o.z - h.z) * dir > -25);
  if (!friends && waited < FIRE.TANK_PATIENCE) return;
  const at: Spot = enemy ? { x: enemy.seenX, z: enemy.seenZ } : { x: h.x * (b.field.half ? 1 : 0.9), z: Math.max(50 - sizeOf(b.field).depth, Math.min(sizeOf(b.field).depth - 50, h.z + dir * 100)) }, d = gap(h, at);
  const room = enemy ? d - FIRE.TANK_KEEPS_OFF * 0.5 : d;
  if (room < 12) return;
  const c = nextCover(b.field, h, at, 12, enemy ? FIRE.TANK_KEEPS_OFF * 0.5 : 0), go = Math.min(room, 70);
  sendTo(s, c ? behindHedge(b, c, s) : { x: h.x + ((at.x - h.x) / d) * go, z: h.z + ((at.z - h.z) / d) * go });
}

/** The enemy squad most worth a shell: machine guns first, then whoever is near and in plain sight. */
function nest(b: Battle, s: Squad, h: Mount): Squad | null {
  const eye = nose(h), cost = (e: Squad) => gap(h, { x: e.seenX, z: e.seenZ }) * (e.kind === "mg" || e.piece ? 0.6 : 1) + (b.t - e.seenAt);
  const safe = (e: Squad) => !b.squads.some((o) => o.side === s.side && o !== s && anyWithin(o, { x: e.seenX, z: e.seenZ }, h.type.cannon!.blast * 1.5));
  return b.squads.filter((e) => e.side !== s.side && inFight(e) && !e.hull && known(b, e, FIRE.TANK_REMEMBERS) && sight(b.field, eye.x, eye.z, e.seenX, e.seenZ).clear && safe(e)).sort((p, q) => cost(p) - cost(q))[0] ?? null;
}

/** Halt, lay the gun, fire: another tank first, otherwise the infantry it can see. */
export function shootCannon(b: Battle, s: Squad, h: Mount) {
  const eye = nose(h), cannon = h.type.cannon!, by: Man = s.ok[0];
  h.reload = Math.max(0, h.reload - b.dt);
  if (!by) return;
  const foe = b.squads.filter((e): e is Tank => e.side !== s.side && rolling(e) && known(b, e, 12) && sight(b.field, eye.x, eye.z, nose(e.hull).x, nose(e.hull).z).clear).sort((p, q) => gap(h, p) - gap(h, q))[0];
  const men = h.shells > 0 ? nest(b, s, h) : null, target = foe && h.piercing > 0 ? foe : men;
  const resting = turn(h.aim, h.yaw);
  if (!target) return void (h.aim += Math.max(-FIRE.TURRET_TURNS * b.dt, Math.min(FIRE.TURRET_TURNS * b.dt, resting)));
  const mark: Spot = target === foe ? foe!.hull : (men!.ok.find((m) => m.spotted > b.t) ?? { x: men!.seenX, z: men!.seenZ });
  const off = turn(h.aim, Math.atan2(mark.x - h.x, mark.z - h.z)), rate = (h.type.turret ? FIRE.TURRET_TURNS : FIRE.TANK_TURNS) * b.dt;
  if (!h.type.turret) {
    // No turret: the whole vehicle swings round, and only when it isn't going anywhere.
    if (h.speed > 0 || h.breachAt > 0) return void (h.aim = h.yaw);
    h.yaw += Math.max(-rate, Math.min(rate, off));
    h.aim = h.yaw;
  } else h.aim += Math.max(-rate, Math.min(rate, off));
  if (h.speed > 0 || h.reload > 0 || Math.abs(off) > 0.12) return;
  if (target === men && !sight(b.field, eye.x, eye.z, mark.x, mark.z).clear) return;
  h.reload = (60 / cannon.perMinute) * (0.8 + b.rng() * 0.4);
  const d = gap(h, mark);
  if (target === foe) {
    h.piercing--;
    s.men.forEach((m) => (m.lastShot = b.t));
    return strike(b, by, eye, foe, cannon.penetration, "piercing", b.rng() < read(FIRE.TANK_HITS_TANK, d));
  }
  if (d < 12 || b.squads.some((o) => o.side === s.side && o !== s && anyWithin(o, mark, cannon.blast * 1.3))) return;
  h.shells--;
  s.men.forEach((m) => (m.lastShot = b.t));
  const spread = 2 + d / 40;
  burst(b, by, mark.x + (b.rng() - 0.5) * spread, mark.z + (b.rng() - 0.5) * spread, cannon.blast, "shell", eye);
}
