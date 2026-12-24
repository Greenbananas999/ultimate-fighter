/**
 * Guns in a duel: when to hold fire, when to shoot, when to reload and when to forget the gun and charge.
 * The numbers are in balance.ts. Fighters without guns never touch any of this.
 */
import type { Warrior, Weapon } from "../data/schemas";
import * as B from "./balance";
import { between, type Rng } from "./rng";
import type { DuelSliders } from "./sliders";

/** One gun as it is right now. */
export interface Gun {
  weapon: Weapon;
  spec: NonNullable<Weapon["firearm"]>;
  /** Shots in it. */
  loaded: number;
  /** Reloads he still has. */
  reloads: number;
}

/** A fighter's state as far as his guns are concerned. */
export interface Gunner {
  guns: Gun[];
  /** Seconds until his aim is steady. */
  aim: number;
  loading: { gun: Gun; left: number } | null;
  /** He has decided to charge rather than reload. */
  charging: boolean;
}

export const newGunner = (w: Warrior): Gunner => ({
  guns: w.weapons.filter((x) => x.firearm).map((x) => ({ weapon: x, spec: x.firearm!, loaded: x.firearm!.shots, reloads: x.firearm!.reloads })),
  aim: -1,
  loading: null,
  charging: false,
});

/** What he does this moment. "none" = no use for a gun now, fight by hand. */
export type GunMove = { do: "none" } | { do: "close"; gun: Gun } | { do: "stand"; gun: Gun } | { do: "fire"; gun: Gun } | { do: "load"; gun: Gun; started: boolean } | { do: "loaded"; gun: Gun };

export interface Situation {
  distance: number;
  /** Seconds the enemy needs to reach him at a run. */
  arrival: number;
  /** The enemy is on his way in (not standing to shoot or load). */
  foeComing: boolean;
  /** The enemy still has something to shoot or throw. */
  foeShoots: boolean;
  /** The enemy has a gun, loaded or not. */
  foeHasGun: boolean;
}

const aimTime = (w: Warrior, rng: Rng) => {
  const [quick, slow] = B.GUN_AIM_SECONDS;
  return between(rng, quick, slow - (slow - quick) * 0.6 * (w.stats.training / 100));
};
/** Can this gun be used at this distance at all? */
const fits = (g: Gun, distance: number) => distance <= g.spec.reach && (g.spec.pistol || distance > B.SHORT_RANGE_MAX);

export function gunMove(w: Warrior, me: Gunner, cooldown: number, at: Situation, rng: Rng): GunMove {
  if (!me.guns.length) return { do: "none" };
  // Busy loading: carry on, unless the enemy will be on him first.
  if (me.loading) {
    const { gun, left } = me.loading;
    if (at.distance < B.GUN_RELOAD_ROOM || (at.foeComing && at.arrival < left)) me.loading = null;
    else {
      me.loading.left -= B.TICK_SECONDS;
      if (me.loading.left > 0) return { do: "load", gun, started: false };
      me.loading = null;
      gun.loaded = gun.spec.shots;
      gun.reloads--;
      me.aim = aimTime(w, rng);
      return { do: "loaded", gun };
    }
  }

  const ready = me.guns.filter((g) => g.loaded > 0 && (g.spec.pistol || at.distance > B.SHORT_RANGE_MAX)).sort((a, b) => (fits(b, at.distance) ? 1 : 0) - (fits(a, at.distance) ? 1 : 0) || B.weaponScore(b.weapon) - B.weaponScore(a.weapon));
  const gun = ready[0];
  if (gun) {
    const shots = me.guns.reduce((n, g) => n + g.loaded, 0);
    // Shooting it out, he likes to be well inside his gun's reach. Against a blade he lets the man come.
    if (at.distance > gun.spec.reach || ((at.foeShoots || at.foeHasGun) && at.distance > gun.spec.reach * B.GUN_STAND_SHARE)) return { do: "close", gun };
    if (me.aim < 0) me.aim = aimTime(w, rng);
    me.aim = Math.max(0, me.aim - B.TICK_SECONDS);
    const holdUntil = B.GUN_HOLD_FIRE * (2 - w.stats.training / 100);
    const saveIt = shots === 1 && !at.foeShoots && at.foeComing && at.distance > holdUntil;
    // At arm's length there is no time to aim.
    if (cooldown > 0 || saveIt || (me.aim > 0 && at.distance > B.MID_RANGE_MAX)) return { do: "stand", gun };
    return { do: "fire", gun };
  }

  // Nothing loaded that he can use. Reload, or go in with cold steel?
  const empty = me.charging ? undefined : me.guns.filter((g) => g.loaded === 0 && g.reloads > 0).sort((a, b) => a.spec.reload - b.spec.reload)[0];
  if (!empty || at.distance < B.GUN_RELOAD_ROOM) return { do: "none" };
  if (at.foeComing && at.arrival < empty.spec.reload * B.GUN_RELOAD_MARGIN) return { do: "none" };
  // Both guns empty, and close enough to get there before the other man is loaded: some charge.
  if (at.foeHasGun && !at.foeShoots && at.arrival < empty.spec.reload && rng() < B.GUN_CHARGE_CHANCE) {
    me.charging = true;
    return { do: "none" };
  }
  me.loading = { gun: empty, left: empty.spec.reload };
  return { do: "load", gun: empty, started: true };
}

/** Does the gun fail to go off? */
export const misfires = (gun: Gun, sliders: DuelSliders, rng: Rng) => {
  const odds = B.GUN_MISFIRE[gun.spec.lock];
  return rng() * 100 < (sliders.weather === "rain" ? odds.rain : odds.dry);
};
