/**
 * 1v1 duel engine. Pure and deterministic:
 * same warriors + sliders + seed => exactly the same fight.
 * The renderer only replays the event log; it never decides anything.
 */
import type { Warrior, Weapon } from "../data/schemas";
import * as B from "./balance";
import { simulateCoverDuel, type ManNow } from "./cover/fight";
import type { Part, Piece } from "./cover/ground";
import type { CoverAction } from "./cover/shots";
import { gunMove, misfires, newGunner, type Gun, type Gunner } from "./duelGuns";
import { between, makeRng, type Rng } from "./rng";
import type { DuelSliders } from "./sliders";
import { count, type Arms } from "./tally";
import type { TownId } from "./town/plan";

export type Side = 0 | 1;

export interface DuelEvent {
  t: number;
  actor: Side;
  action: "advance" | "retreat" | "attack" | "hit" | "miss" | "switchWeapon" | "kill" | "reload" | "reloaded" | "misfire" | CoverAction;
  weapon?: string;
  damage?: number;
  crit?: boolean;
  /** Automatic guns: rounds fired in this burst (on the attack), and how many of them hit (on the hit). */
  rounds?: number;
  /** Gun duels with cover: where it hit him, which piece of cover is meant, and where a shot was aimed. */
  part?: Part;
  piece?: number;
  /** A dash or rush made low and quietly. */
  creep?: true;
  x?: number;
  z?: number;
}

/** Position of both fighters each tick, for the 3D replay. */
export interface DuelFrame {
  t: number;
  pos: [number, number];
  hp: [number, number];
  stamina: [number, number];
  /** Gun duels with cover: where each man really is, what he is doing, and the spot he is watching. */
  men?: [ManNow, ManNow];
}

export interface DuelResult {
  seed: number;
  /** 0 = first warrior won, 1 = second, null = draw (time ran out). */
  winner: Side | null;
  duration: number;
  /** Weapon that landed the killing blow. */
  killWeapon: string | null;
  hpLeft: [number, number];
  /** What each man's weapons did. */
  arms: [Arms, Arms];
  events: DuelEvent[];
  frames: DuelFrame[];
  /** Gun duels only: the cover standing about. When it is there, every frame has `men`. */
  cover?: Piece[];
  /** The town it was fought in, house to house. */
  town?: TownId;
}

interface Fighter {
  w: Warrior;
  hp: number;
  stamina: number;
  pos: number;
  cooldown: number;
  weapon: Weapon | null;
  ammo: Map<Weapon, number>;
  moving: "advance" | "retreat" | null;
  preferredDistance: number;
  gunner: Gunner;
}

function makeFighter(w: Warrior, pos: number): Fighter {
  const close = w.weapons.filter((x) => x.range !== "long");
  const best = [...close].sort((a, b) => B.weaponScore(b) - B.weaponScore(a))[0];
  return {
    w,
    hp: w.stats.health,
    stamina: 100,
    pos,
    cooldown: 0,
    weapon: null,
    ammo: new Map(w.weapons.filter((x) => x.range === "long" && !x.firearm).map((x) => [x, B.LONG_RANGE_AMMO])),
    moving: null,
    preferredDistance: best?.range === "mid" ? B.PREFERRED_MID_DISTANCE : B.PREFERRED_SHORT_DISTANCE,
    gunner: newGunner(w),
  };
}

/** Best weapon for the current distance, or null if nothing can reach. Guns are handled in duelGuns.ts. */
function pickWeapon(f: Fighter, distance: number): { weapon: Weapon; offRange: boolean } | null {
  const band = B.rangeBand(distance);
  const usable = f.w.weapons.filter((w) => {
    if (w.firearm) return false;
    if (w.range === "long") return band === "long" && distance <= B.LONG_RANGE_MAX && (f.ammo.get(w) ?? 0) > 0;
    if (w.range === "special") return band === "short";
    return w.range === band;
  });
  if (usable.length) {
    return { weapon: usable.sort((a, b) => B.weaponScore(b) - B.weaponScore(a))[0], offRange: false };
  }
  // In a clinch with only a spear: still usable, but clumsy.
  if (band === "short") {
    const mid = f.w.weapons.filter((w) => w.range === "mid").sort((a, b) => B.weaponScore(b) - B.weaponScore(a))[0];
    if (mid) return { weapon: mid, offRange: true };
  }
  return null;
}

function woundFactor(f: Fighter, sliders: DuelSliders): number {
  if (f.hp / f.w.stats.health > B.WOUNDED_THRESHOLD) return 1;
  const grit = Math.min(1, B.xFactor(f.w, "morale", sliders) * B.MORALE_GRIT_PER_POINT);
  return 1 - B.WOUNDED_PENALTY * (1 - Math.max(0, grit));
}

/** Has he anything left to shoot or throw? */
const canShoot = (f: Fighter) => f.gunner.guns.some((g) => g.loaded > 0) || [...f.ammo.values()].some((n) => n > 0);

/** Anyone with a gun in the fight, and room to run: then there is cover, and both men use it. */
const usesCover = (a: Warrior, b: Warrior, s: DuelSliders) => s.distance >= B.DUEL_COVER.MIN_DISTANCE && [a, b].some((w) => w.weapons.some((x) => x.firearm));

/** `where` = the town they are in, if they are in one: men with guns then fight from house to house. */
export const simulateDuel = (a: Warrior, b: Warrior, sliders: DuelSliders, seed: number, record = true, where?: TownId): DuelResult =>
  usesCover(a, b, sliders) ? simulateCoverDuel(a, b, sliders, seed, record, where) : simulateOpenDuel(a, b, sliders, seed, record);

/** A duel on open ground, along a straight line: every fight without guns, and gun duels at close quarters. */
export function simulateOpenDuel(a: Warrior, b: Warrior, sliders: DuelSliders, seed: number, record = true): DuelResult {
  const rng: Rng = makeRng(seed);
  const f: [Fighter, Fighter] = [makeFighter(a, 0), makeFighter(b, sliders.distance)];
  const events: DuelEvent[] = [];
  const frames: DuelFrame[] = [];
  const arms: [Arms, Arms] = [{}, {}];
  const log = (e: DuelEvent) => {
    count(arms[e.actor], e);
    if (record) events.push(e);
  };
  const terrain = B.TERRAIN[sliders.terrain];
  const weather = B.WEATHER[sliders.weather];
  const spread = B.damageSpread(sliders.randomness);

  let t = 0;
  let winner: Side | null = null;
  let killWeapon: string | null = null;

  /** One pull of the trigger. */
  const shoot = (side: Side, me: Fighter, foe: Fighter, gun: Gun, distance: number, fatigue: number) => {
    const { weapon, spec } = gun;
    if (misfires(gun, sliders, rng)) {
      me.cooldown = B.GUN_REPRIME_SECONDS;
      log({ t, actor: side, action: "misfire", weapon: weapon.name });
      return;
    }
    const rounds = Math.min(spec.burst, gun.loaded), several = (n: number) => (spec.burst > 1 ? { rounds: n } : {});
    gun.loaded -= rounds;
    me.cooldown = B.attackCooldown(weapon);
    log({ t, actor: side, action: "attack", weapon: weapon.name, ...several(rounds) });
    const atk = (B.attackSkill(me.w, weapon) + B.xFactor(me.w, "accuracy", sliders)) * fatigue;
    const def = (B.defenseSkill(foe.w) + B.xFactor(foe.w, "speed", sliders)) * B.GUN_DODGE_SHARE;
    // Wet powder is already covered by misfires, so rain doesn't spoil the aim as well.
    const sight = terrain.longAccuracy * (sliders.weather === "rain" ? 1 : weather.longAccuracy);
    let chance = B.hitChance(atk, def) * sight * (1 - B.GUN_FAR_LOSS * Math.min(1, distance / spec.reach));
    if (foe.moving === "advance") chance *= B.GUN_CHARGED_ACCURACY;
    if (foe.gunner.guns.some((g) => g.loaded > 0 && distance <= g.spec.reach)) chance *= B.GUN_UNDER_FIRE_ACCURACY;
    // Every round of a burst takes its own chance, and does its own harm.
    let hits = 0, damage = 0, vital = false;
    for (let i = 0; i < rounds; i++) {
      if (rng() >= B.applyRandomness(chance * B.GUN_BURST_CLIMB ** i, sliders.randomness)) continue;
      const crit = rng() < B.GUN_VITAL_CHANCE;
      damage += weapon.damage * B.GUN_DAMAGE_SCALE * between(rng, 1 - spread, 1 + spread) * (1 - B.armorBlock(foe.w.stats.armor, weapon.armorPiercing)) * (crit ? B.GUN_VITAL_MULTIPLIER : 1);
      vital ||= crit;
      hits++;
    }
    if (hits) wound(side, foe, weapon.name, damage, vital, several(hits));
    else log({ t, actor: side, action: "miss", weapon: weapon.name });
  };
  /** Take the damage off, and end the fight if that was the last of him. */
  const wound = (side: Side, foe: Fighter, weapon: string, amount: number, crit: boolean, more: Partial<DuelEvent> = {}) => {
    const dmg = Math.max(0.5, Math.round(amount * 10) / 10);
    foe.hp = Math.max(0, foe.hp - dmg);
    log({ t, actor: side, action: "hit", weapon, damage: dmg, crit, ...more });
    if (foe.hp > 0) return;
    winner = side;
    killWeapon = weapon;
    log({ t, actor: side, action: "kill", weapon });
  };

  while (t < B.MAX_FIGHT_SECONDS && winner === null) {
    // Randomise who acts first each tick so neither side gets a built-in edge.
    const order: Side[] = rng() < 0.5 ? [0, 1] : [1, 0];
    for (const side of order) {
      if (winner !== null) break;
      const me = f[side];
      const foe = f[side === 0 ? 1 : 0];
      const distance = Math.abs(foe.pos - me.pos);
      const fatigue = B.fatigueMultiplier(me.stamina) * woundFactor(me, sliders);

      me.stamina = Math.max(0, me.stamina - B.STAMINA_DRAIN_PER_SECOND * B.TICK_SECONDS * B.staminaDrain(me.w.stats.endurance) * weather.stamina * Math.max(0.3, 1 - B.xFactor(me.w, "stamina", sliders) / 50));
      me.cooldown = Math.max(0, me.cooldown - B.TICK_SECONDS);

      // ── Guns first: hold fire, shoot, reload, or put the gun aside.
      let standing = false, closing = false;
      if (me.gunner.guns.length) {
        const foeStands = foe.gunner.loading !== null || (foe.gunner.guns.length > 0 && foe.moving !== "advance");
        const move = gunMove(me.w, me.gunner, me.cooldown, { distance, arrival: distance / (B.moveSpeed(foe.w.stats.speed) * terrain.move), foeComing: !foeStands, foeShoots: canShoot(foe), foeHasGun: foe.gunner.guns.length > 0 }, rng);
        if (move.do !== "none") {
          const name = move.gun.weapon.name;
          if (move.gun.weapon !== me.weapon) {
            me.weapon = move.gun.weapon;
            log({ t, actor: side, action: "switchWeapon", weapon: name });
          }
          if (move.do === "load" && move.started) log({ t, actor: side, action: "reload", weapon: name });
          if (move.do === "loaded") log({ t, actor: side, action: "reloaded", weapon: name });
          if (move.do === "fire") shoot(side, me, foe, move.gun, distance, fatigue);
          closing = move.do === "close";
          standing = !closing;
        }
      }
      if (standing) {
        me.moving = null;
        continue;
      }

      const choice = closing ? null : pickWeapon(me, distance);
      if (choice && choice.weapon !== me.weapon) {
        me.weapon = choice.weapon;
        log({ t, actor: side, action: "switchWeapon", weapon: choice.weapon.name });
      }

      // ── Attack if something can reach and we're ready.
      if (choice && me.cooldown === 0) {
        const weapon = choice.weapon;
        me.cooldown = B.attackCooldown(weapon);
        me.stamina = Math.max(0, me.stamina - B.STAMINA_COST_PER_ATTACK);
        if (weapon.range === "long") me.ammo.set(weapon, (me.ammo.get(weapon) ?? 1) - 1);
        me.moving = null;
        log({ t, actor: side, action: "attack", weapon: weapon.name });

        const atk = (B.attackSkill(me.w, weapon) + B.xFactor(me.w, "accuracy", sliders)) * fatigue;
        const foeFatigue = B.fatigueMultiplier(foe.stamina) * woundFactor(foe, sliders);
        const def = (B.defenseSkill(foe.w) + B.xFactor(foe.w, "defense", sliders) + B.xFactor(foe.w, "speed", sliders)) * foeFatigue;
        let chance = B.hitChance(atk, def);
        if (weapon.range === "long") {
          chance *= terrain.longAccuracy * weather.longAccuracy * (1 - 0.5 * (distance / B.LONG_RANGE_MAX));
        }
        if (choice.offRange) chance *= B.WRONG_RANGE_ACCURACY;
        chance = B.applyRandomness(chance, sliders.randomness);

        if (rng() < chance) {
          const crit = rng() < B.CRIT_CHANCE;
          let dmg =
            weapon.damage *
            B.DAMAGE_SCALE *
            B.strengthMultiplier(me.w.stats.strength) *
            (1 + B.xFactor(me.w, "attack", sliders) * B.X_ATTACK_PER_POINT) *
            between(rng, 1 - spread, 1 + spread) *
            (1 - B.armorBlock(foe.w.stats.armor, weapon.armorPiercing));
          if (crit) dmg *= B.CRIT_MULTIPLIER;
          wound(side, foe, weapon.name, dmg, crit);
        } else {
          log({ t, actor: side, action: "miss", weapon: weapon.name });
        }
        continue;
      }

      // ── Otherwise move toward our preferred fighting distance.
      const step = B.moveSpeed(me.w.stats.speed + B.xFactor(me.w, "speed", sliders)) * fatigue * terrain.move * B.TICK_SECONDS;
      const dir = side === 0 ? 1 : -1; // side 0 walks right, side 1 walks left
      let move: "advance" | "retreat" | null = null;
      if (distance > me.preferredDistance + 0.1) {
        const foeHasSpear = foe.w.weapons.some((w) => w.range === "mid");
        const pushingPast = B.rangeBand(distance) === "mid" && foeHasSpear && me.preferredDistance < B.SHORT_RANGE_MAX;
        const d = Math.min(step * (pushingPast ? B.PUSH_PAST_SPEAR_SPEED : 1), distance - me.preferredDistance);
        me.pos += dir * d;
        move = "advance";
      } else if (distance < me.preferredDistance - 0.4 && distance > B.SHORT_RANGE_MAX) {
        // Spear fighters step back to keep their point between them and the enemy.
        // Once the enemy is inside sword range, they're stuck in the clinch.
        me.pos -= dir * step * B.RETREAT_SPEED_FACTOR;
        move = "retreat";
      }
      if (move && move !== me.moving) log({ t, actor: side, action: move });
      me.moving = move;
    }
    if (record) {
      frames.push({
        t,
        pos: [f[0].pos, f[1].pos],
        hp: [f[0].hp, f[1].hp],
        stamina: [Math.round(f[0].stamina), Math.round(f[1].stamina)],
      });
    }
    t = Math.round((t + B.TICK_SECONDS) * 100) / 100;
  }

  return { seed, winner, duration: t, killWeapon, hpLeft: [f[0].hp, f[1].hp], arms, events, frames };
}
