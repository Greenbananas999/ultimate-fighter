/**
 * How a man decides what to do next. He goes by what he has seen, heard and counted (`known`, `counted`),
 * never by where the enemy really is or what he is really doing.
 */
import * as B from "../balance";
import { DUEL_COVER as C, DUEL_TOWN as T } from "../balance";
import type { Rng } from "../rng";
import { gap, roundTheSide, type Ground, type Piece, type Spot } from "./ground";
import { armed, empty, pick, ready, type Man, type Task } from "./man";

/** What he believes: can the enemy shoot at him right now? */
export const fearsShot = (me: Man, foe: Man, t: number) => armed(foe) && t >= me.emptyUntil;

const seconds = (me: Man, metres: number) => metres / (B.moveSpeed(me.w.stats.speed) * C.DASH * (me.wounds.legs ? C.LEG_WOUND : 1));

/** How near he passes to `to` if he runs straight from one spot to another. */
function passes(from: Spot, to: Spot, by: Spot): number {
  const dx = to.x - from.x, dz = to.z - from.z, u = Math.max(0, Math.min(1, ((by.x - from.x) * dx + (by.z - from.z) * dz) / Math.max(0.01, dx * dx + dz * dz)));
  return Math.hypot(from.x + dx * u - by.x, from.z + dz * u - by.z);
}

/** How far round the enemy he would have gone, seen from the enemy (radians). */
function swing(from: Spot, to: Spot, foe: Spot): number {
  const a = Math.atan2(from.z - foe.z, from.x - foe.x) - Math.atan2(to.z - foe.z, to.x - foe.x);
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
}

/**
 * The best piece of cover to run to, or null if none is worth it.
 *  "hide"    = he is caught in the open: the nearest one that keeps him out of the way of the enemy.
 *  "advance" = he is safe where he is, so it has to be clearly better: closer, or with a view round the side of the enemy's cover.
 * Never the enemy's own cover, never past him, and he doesn't go back to where he has been.
 */
export function choose(me: Man, ground: Ground, why: "hide" | "advance", rng: Rng): Piece | null {
  if (!me.usesCover) return null;
  const foe = me.known, now = gap(me, foe), gun = me.arms.filter((a) => a.loaded > 0 || a.reloads > 0).sort((a, b) => b.reach - a.reach)[0];
  // A pistol wants to be close, a rifle is happy anywhere, and a sword has to get there.
  const nearEnough = gun ? Math.max(C.SURE_SHOT, Math.min(18, gun.reach * 0.5)) : 0;
  let best: Piece | null = null, most = why === "hide" ? -Infinity : C.WORTH_MOVING;
  const consider = (p: Piece, worth: number) => {
    if (worth + ground.best <= most || !ground.hides(p, foe)) return;
    worth -= ground.against(p, me, foe, !!gun);
    if (worth > most) [best, most] = [p, worth];
  };
  // Among houses he may not be able to see the enemy from where he is at all. Then anywhere with a view of him is better.
  const runs = ground.runs(me), lost = ground.town && !ground.views({ ...me, pose: "up" }, foe) ? T.BLIND : 0;
  for (const p of ground.pieces) {
    if (p.use || p === me.behind || p === me.hisCover || gap(p, foe) < C.TOO_NEAR) continue;
    const to = ground.behind(p, foe), run = runs(p, to), d = gap(to, foe), round = swing(me, to, foe);
    if (run > C.LONGEST_DASH || round > C.TOO_FAR_ROUND || passes(me, to, foe) < Math.min(now, C.TOO_NEAR) - 0.1) continue;
    const been = me.left.includes(p);
    if (why === "hide") {
      consider(p, -run - Math.max(0, 8 - d) - (been ? 3 : 0) + rng());
      continue;
    }
    if (been) continue;
    const closer = Math.max(0, now - nearEnough) - Math.max(0, d - nearEnough), side = gun ? Math.min(1, roundTheSide(to, me, foe) * 1.6) * C.SIDE_VIEW : 0;
    consider(p, lost + closer + side - Math.max(0, d - now) - run * C.RUN_COST + rng() * 1.5);
  }
  return best;
}

export function think(me: Man, foe: Man, ground: Ground, t: number, rng: Rng): Task {
  const d = gap(me, me.known), gun = ready(me, d), dry = empty(me), afraid = fearsShot(me, foe, t);
  const safe = me.behind !== null && ground.hides(me.behind, me.known), waited = t - me.since, settled = t - me.arrived > pick(C.SETTLE, me);
  // (Waiting in a house for a man who isn't looking this way gets nobody anywhere.)
  const patience = pick(C.FED_UP, me) * (ground.town && t - me.saw > T.UNSEEN ? T.GO_LOOKING : 1);
  const dash = (why: "hide" | "advance"): Task | null => {
    const to = choose(me, ground, why, rng);
    return to && { do: "dash", to };
  };

  // Frightened men stay down.
  if (safe && afraid && me.pin > C.PIN_RESUMES) return { do: "hide", until: t + 0.5 };

  // ── He has a loaded gun (or arrows and javelins) that can reach.
  if (gun) {
    me.decided = false;
    const shots = gun.loaded === 1 ? 1 : 1 + Math.floor(rng() * Math.min(gun.loaded / (gun.spec?.burst ?? 1), 2 + (gun.weapon.speed / 100) * 3));
    const watch: Task = { do: "shoot", shots, until: t + pick(C.WATCH, me) + 1.5 };
    // Against a man who can't shoot back there is nothing to hide from: stand and shoot.
    if (!armed(foe)) return { ...watch, until: t + 3 };
    if (!safe) {
      if (t < 0.5 && me.sees && rng() < C.SHOOT_FIRST * (0.5 + me.bold)) return { do: "shoot", shots: 1, until: t + 4 };
      const to = dash("hide");
      if (to) return to;
      // The bigger maps may have nothing to hide behind at all. Two men with muskets don't stand there loading for ever: they go in.
      return t > C.RESTLESS[0] && ground.pieces.every((p) => p.look) ? { do: "charge", allIn: true } : watch;
    }
    // The enemy is running about in the open: that is the moment to shoot, not to move.
    if (me.sees && foe.pose === "run") return watch;
    // He has counted the enemy's shots. Now and then he asks himself: go and catch him with an empty gun, or stay put?
    const left = me.emptyUntil - t;
    if (!afraid && left > 2 && t >= me.askAgain && settled) {
      me.askAgain = t + C.ASK_AGAIN;
      if (rng() < C.PRESS + me.bold * (1 - C.PRESS)) {
        const to = ground.flank(me, me.known, Math.min(C.LONGEST_DASH, (left - 1) / seconds(me, 1)));
        const go: Task | null = to ? { do: "rush", to } : dash("advance") ?? (seconds(me, d - C.SURE_SHOT) + 1 < left ? { do: "charge" } : null);
        if (go) return go;
      }
    }
    // Nobody is getting anywhere: try a better place if there is one, and in the end go straight at him.
    if (settled && waited > patience) {
      me.since = t;
      if (t > C.RESTLESS[1] || (t > C.RESTLESS[0] && rng() < me.bold * 0.4)) return { do: "charge", allIn: true };
      const to = dash("advance");
      if (to) return to;
    }
    return me.pose === "up" ? { do: "hide", until: t + pick(C.STAY_DOWN, me) * (0.6 + rng() * 0.8) } : watch;
  }
  // Loaded, but too far away to hit anything.
  if (me.arms.some((a) => a.loaded > 0)) return settled || !safe ? dash("advance") ?? { do: "charge", allIn: true } : { do: "hide", until: t + 0.5 };

  // ── Everything is empty: load, or go in with cold steel?
  if (dry) {
    const need = dry.spec!.reload, coming = !armed(foe) && t - me.known.t < 2;
    if (coming && seconds(foe, d) < need) return { do: "charge", allIn: true };
    if (!me.decided) {
      me.decided = true;
      // If both are empty and he can get there first, the bold ones charge.
      if (!afraid && armed(foe) && seconds(me, d) < Math.min(need, me.emptyUntil - t) && rng() < B.GUN_CHARGE_CHANCE * (0.4 + me.bold * 1.4)) return { do: "charge", allIn: true };
    }
    if (!safe && afraid) {
      const to = dash("hide");
      if (to) return to;
    }
    return { do: "load", arm: dry, left: need * (me.wounds.arms ? 1.35 : 1) };
  }

  // ── Cold steel only. Work closer from cover to cover, always forwards, and charge when it is close or the gun is empty.
  if (!armed(foe) || d < C.CHARGE_FROM) return { do: "charge", allIn: true };
  if (!afraid && seconds(me, d) < me.emptyUntil - t + 1.5) return { do: "charge", allIn: true };
  const bored = waited > patience * 0.5;
  // Not while he is looking down the barrel, unless he has run out of patience.
  if (safe && (!settled || (!bored && !(rng() < 0.12 + me.bold * 0.2)))) return { do: "hide", until: t + 0.5 };
  me.since = t;
  return dash("advance") ?? (safe && !bored ? { do: "hide", until: t + 1 } : { do: "charge", allIn: true });
}
