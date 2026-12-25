/**
 * Line infantry: how musket-and-bayonet regiments of the 1700s and 1800s fight.
 * March up in a long thin line, halt, trade volleys, form square against horsemen,
 * and go in with the bayonet once the enemy wavers. All numbers live in balance.ts.
 */
import * as B from "./balance";
import { active, attackAngle, dist, isRanged, targetCost, type BattleEvent, type Reg, type Side } from "./battle";
import { advanceTo, angleDiff, marchTo, nearestFront, turnTo } from "./march";
import type { Ranks } from "./ranks";
import { between, type Rng } from "./rng";
import { vigour } from "./rhythm";
import { saving } from "./supply";

interface Turn {
  t: number;
  dt: number;
  rng: Rng;
  log: (t: number, side: Side, kind: BattleEvent["kind"], text: string) => unknown;
  shoot: (target: Reg) => void;
  /** The general wants this line to stay where it is: shoot, but don't advance. */
  holding: boolean;
  ranks: Ranks;
}

/** Squares belong to armies that really used them in battle, and take drill. */
export const formsSquare = (r: Reg) => !!r.data.square && r.drill >= B.SQUARE_MIN_DRILL;
/** Is that cavalry riding at this regiment right now? Horsemen just standing about on the wing are no reason to form square. */
export const threatens = (f: Reg, r: Reg) => f.target === r.i && (f.state === "charging" || f.state === "moving") && dist(r, f) < B.SQUARE_ALARM;
/** In a finished square (still forming doesn't count). */
export const isSquare = (r: Reg, t: number) => r.squareAt >= 0 && t >= r.squareAt;

export const reload = (r: Reg) => B.reloadSeconds(r.data.ranged!.weapon!, r.drill) * saving(r) / vigour(r); // tired men load slowly
export const smokeAfter = (r: Reg) => Math.min(1, r.smoke + B.SMOKE_PER_VOLLEY);

/** Front, flank or rear of a long line, judged by which way the two regiments face. */
export function lineAngle(attacker: Reg, defender: Reg): "front" | "flank" | "rear" {
  if (defender.squareAt >= 0) return "front"; // a square has no flanks
  const facing = Math.cos(attacker.facing - defender.facing); // -1 = face to face, 1 = same direction
  return facing < -0.3 ? "front" : facing > 0.5 ? "rear" : "flank";
}

/** Men hit by one volley. */
export function gunLoss(r: Reg, target: Reg, t: number, rng: Rng): number {
  const { weapon, damage } = r.data.ranged!;
  let hit = Math.min(r.alive, r.info.frontage) * (damage / 100) * B.GUN_KILL_RATE * B.fireEffect(weapon!, gap(r, target));
  if (r.volleys === 0) hit *= B.FIRST_VOLLEY;
  if (attackAngle(r, target) !== "front") hit *= B.ENFILADE;
  if (r.squareAt >= 0) hit *= B.SQUARE_FIRE;
  if (isSquare(target, t)) hit *= B.SQUARE_TARGET;
  if (!target.posted) hit *= B.IN_THE_OPEN;
  return hit * (1 - r.smoke * B.SMOKE_BLINDS) * between(rng, 0.7, 1.3);
}

function gap(r: Reg, foe: Reg) {
  const p = nearestFront(r, foe);
  return Math.hypot(p.x - r.x, p.z - r.z);
}

/** Is a friendly line standing between us and the target? Then we are the reserve and must hold fire. */
function masked(r: Reg, foe: Reg, regs: Reg[]): boolean {
  const p = nearestFront(r, foe);
  const tx = p.x - r.x, tz = p.z - r.z, td = Math.hypot(tx, tz) || 1;
  return regs.some((f) => {
    if (f === r || f.info.side !== r.info.side || f.data.type !== "line" || !active(f)) return false;
    const fx = f.x - r.x, fz = f.z - r.z;
    const along = (fx * tx + fz * tz) / td;
    return along > 15 && along < td && Math.abs(fx * tz - fz * tx) / td < f.info.width * 0.4;
  });
}

/** One step for a line regiment that is not in hand-to-hand contact. */
export function actLine(r: Reg, foes: Reg[], regs: Reg[], turn: Turn) {
  const { t, dt, log, ranks } = turn;
  const live = foes.filter(active);
  if (!live.length) {
    // Everyone left is running: job done.
    r.state = "idle";
    r.bayonet = r.squareAt = -1;
    return;
  }

  // ── Square: the answer to cavalry that means to charge (horse archers hang back, so just shoot them) ──
  const horse = live
    .filter((f) => f.data.type === "cavalry" && !isRanged(f) && threatens(f, r))
    .sort((p, q) => dist(r, p) - dist(r, q))[0];
  const footNear = live.some((f) => f.data.type !== "cavalry" && gap(r, f) < B.SQUARE_BREAKS_UP);
  if (horse && formsSquare(r) && !footNear) {
    if (r.squareAt < 0) {
      r.squareAt = t + B.squareSeconds(r.drill);
      r.bayonet = -1;
      log(t, r.info.side, "square", `${r.info.name} FORM SQUARE against ${horse.info.name}!`);
    }
    r.squareUntil = t + B.SQUARE_LINGER;
    r.state = "square";
    r.target = horse.i;
    if (isSquare(r, t) && r.ammo > 0 && r.volleyCooldown === 0) turn.shoot(horse);
    return;
  }
  // The horsemen have sheered off: wait and see if they come again, unless enemy foot is close enough to shoot a square to pieces.
  if (r.squareAt >= 0 && t < r.squareUntil && !footNear) {
    r.state = "square";
    return;
  }
  r.squareAt = -1;

  // ── Bayonet charge already under way ──
  const quarry = r.bayonet >= 0 ? regs[r.bayonet] : null;
  if (quarry && active(quarry) && r.morale > B.BAYONET_FALTER) {
    const before = gap(r, quarry);
    r.state = "charging";
    r.target = quarry.i;
    const q = nearestFront(r, quarry);
    marchTo(r, q.x, q.z, dt, B.CHARGE_SPEED);
    const now = gap(r, quarry);
    // The moment of truth: do the defenders stand, or run from the steel?
    if (before > B.NERVE_DISTANCE && now <= B.NERVE_DISTANCE && quarry.data.type === "line" && quarry.state !== "engaged" && quarry.morale > B.ROUT_MORALE) {
      const chance = B.NERVE_BASE + (r.data.charge - quarry.morale) / 100;
      if (turn.rng() < chance) {
        quarry.morale = Math.min(quarry.morale, B.ROUT_MORALE);
        log(t, quarry.info.side, "bayonet", `${quarry.info.name} won't face the bayonets of ${r.info.name}!`);
      }
    }
    return;
  }
  if (quarry && active(quarry)) log(t, r.info.side, "bayonet", `${r.info.name} falter; the charge stalls.`);
  r.bayonet = -1;

  // ── Pick the enemy in front, preferring ones we can shoot without hitting friends ──
  const byCost = ranks.choose(r, live).sort((p, q) => targetCost(r, p) - targetCost(r, q));
  const open = byCost.filter((f) => f.state !== "engaged");
  const { weapon, range } = r.data.ranged!;
  const stand = Math.min(range, B.openFireDistance(weapon!, r.drill));
  const inRange = open.find((f) => gap(r, f) <= stand);
  // Nobody straight ahead in range? Then help the neighbours by firing at an angle.
  const aslant = inRange ? undefined : live.filter((f) => f.state !== "engaged" && gap(r, f) <= stand && ranks.bearsOn(r, f)).sort((p, q) => gap(r, p) - gap(r, q))[0];
  const target = inRange ?? aslant ?? open[0] ?? byCost[0];
  const friends = regs.filter((f) => f.info.side === r.info.side && active(f));
  if (!target) {
    if (turn.holding) {
      if (r.order!.x !== null || !ranks.follow(r, dt)) r.state = "idle";
    }
    else ranks.keepPlace(r, friends, dt); // nobody in front of us: stay with the line
    return;
  }
  r.target = target.i;
  const d = gap(r, target);

  if (d < stand + 80 && masked(r, target, regs)) {
    r.state = "idle"; // in reserve behind another regiment; steps up if that one breaks
    return;
  }

  // ── Time for the bayonet? ──
  const shaky = target.morale < B.bayonetTrigger(r.data.charge) && r.morale > target.morale + B.BAYONET_CONFIDENCE;
  const catchable = target.data.type !== "cavalry" && target.data.type !== "skirmisher";
  const helpFriend = target.state === "engaged" && !(turn.holding && r.lined); // can't shoot into the scrum, so pile in (but nobody told to hold a wall climbs over it)
  if (catchable && d <= stand && r.morale > B.BAYONET_FALTER && ((shaky && !turn.holding) || helpFriend || (r.ammo === 0 && !(turn.holding && r.wagonAt >= 0)))) {
    r.bayonet = target.i;
    r.state = "charging";
    log(t, r.info.side, "bayonet", `${r.info.name} FIX BAYONETS and charge ${target.info.name}!`);
    return;
  }

  // ── Stand and fire, or keep marching ──
  if (d <= stand && r.ammo > 0) {
    const p = nearestFront(r, target);
    const way = Math.atan2(p.x - r.x, p.z - r.z);
    turnTo(r, ranks.face(r, way, target), dt);
    r.state = "shooting";
    if (r.volleyCooldown === 0 && Math.abs(angleDiff(way, r.facing)) < (r.lined ? B.WALL_OBLIQUE : B.OBLIQUE_FIRE)) turn.shoot(target);
    return;
  }
  const p = nearestFront(r, target);
  if (turn.holding) {
    if (r.order!.x === null && ranks.follow(r, dt)) return;
    r.state = "idle";
    if (d < 250) turnTo(r, ranks.face(r, Math.atan2(p.x - r.x, p.z - r.z), target), dt);
    return;
  }
  const goal = ranks.steer(r, p), pace = ranks.pace(r, d);
  // Out in front of the others, or no room to get past: wait.
  r.state = pace > 0 && advanceTo(r, goal.x, goal.z, friends, dt, pace) ? "moving" : "idle";
}
