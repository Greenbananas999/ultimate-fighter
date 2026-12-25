/**
 * How a man decides what to do next. He goes by what he has seen, heard and counted (`known`, `counted`),
 * never by where the enemy really is or what he is really doing.
 */
import * as B from "../balance";
import { DUEL_COVER as C } from "../balance";
import type { Rng } from "../rng";
import { behind, flank, gap, roundTheSide, type Piece } from "./ground";
import { armed, empty, pick, ready, type Man, type Task } from "./man";

/** What he believes: can the enemy shoot at him right now? */
export const fearsShot = (me: Man, foe: Man, t: number) => armed(foe) && t >= me.emptyUntil;

const seconds = (me: Man, metres: number) => metres / (B.moveSpeed(me.w.stats.speed) * C.DASH * (me.wounds.legs ? C.LEG_WOUND : 1));

/** The best piece to run to. `press` = he wants to get closer or round the side, not just out of the way. */
function choose(me: Man, pieces: Piece[], press: boolean, rng: Rng): Piece | null {
  const now = gap(me, me.known), gun = ready(me, 0) ?? empty(me);
  let best: Piece | null = null, cost = Infinity;
  if (!me.usesCover) return null;
  for (const p of pieces) {
    if (p === me.behind) continue;
    const to = behind(p, me.known), run = gap(me, to), d = gap(to, me.known);
    if (run > C.LONGEST_DASH || d < 3) continue;
    if (press && d > now + 2 && roundTheSide(to, me, me.known) < 0.4) continue;
    let c = run * (press ? 0.6 : 1) + rng() * 2;
    if (gun && d > gun.reach * 0.6) c += (d - gun.reach * 0.6) * 1.5; // too far for his gun to be much use
    if (!press && d < 8) c += 8 - d;
    if (press) c -= roundTheSide(to, me, me.known) * 7 + (now - d) * (gun ? 0.35 : 1.4);
    if (c < cost) [best, cost] = [p, c];
  }
  return best;
}

export function think(me: Man, foe: Man, pieces: Piece[], t: number, rng: Rng): Task {
  const d = gap(me, me.known), gun = ready(me, d), dry = empty(me), afraid = fearsShot(me, foe, t);
  const safe = me.behind !== null, waited = t - me.since;
  const dash = (press: boolean): Task | null => {
    const to = choose(me, pieces, press, rng);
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
      return dash(false) ?? watch;
    }
    // He has counted the enemy's shots. Now is the time to get round him or run up close.
    if (!afraid && me.emptyUntil - t > 2) {
      const left = me.emptyUntil - t;
      if (rng() < C.PRESS + me.bold * (1 - C.PRESS)) {
        if (me.bold > 0.85 && t > C.RESTLESS[1]) return { do: "charge" };
        const to = flank(me, me.known, C.SURE_SHOT, pieces);
        return seconds(me, gap(me, to)) + 1 < left ? { do: "rush", to, tries: 3 } : dash(true) ?? watch;
      }
    }
    if (waited > pick(C.FED_UP, me)) {
      me.since = t;
      if (rng() < 0.75) return (t > C.RESTLESS[1] ? null : dash(true)) ?? { do: "charge" };
    }
    return me.pose === "up" ? { do: "hide", until: t + pick(C.STAY_DOWN, me) * (0.6 + rng() * 0.8) } : watch;
  }
  // Loaded, but too far away to hit anything.
  if (me.arms.some((a) => a.loaded > 0)) return dash(true) ?? { do: "charge" };

  // ── Everything is empty: load, or go in with cold steel?
  if (dry) {
    const need = dry.spec!.reload, coming = !armed(foe) && t - me.known.t < 2;
    if (coming && seconds(foe, d) < need) return { do: "charge" };
    if (!me.decided) {
      me.decided = true;
      // If both are empty and he can get there first, the bold ones charge.
      if (!afraid && armed(foe) && seconds(me, d) < Math.min(need, me.emptyUntil - t) && rng() < B.GUN_CHARGE_CHANCE * (0.4 + me.bold * 1.4)) return { do: "charge" };
    }
    if (!safe && afraid) {
      const to = dash(false);
      if (to) return to;
    }
    return { do: "load", arm: dry, left: need * (me.wounds.arms ? 1.35 : 1) };
  }

  // ── Cold steel only. Creep up from cover to cover, and charge when it is close or the gun is empty.
  if (!armed(foe) || d < C.CHARGE_FROM) return { do: "charge" };
  if (!afraid && seconds(me, d) < me.emptyUntil - t + 1.5) return { do: "charge" };
  const bored = waited > pick(C.FED_UP, me) * 0.5;
  // Not while he is looking down the barrel, unless he has run out of patience.
  if (safe && !bored && !(rng() < 0.12 + me.bold * 0.2)) return { do: "hide", until: t + 0.5 };
  me.since = t;
  return dash(true) ?? { do: "charge" };
}
