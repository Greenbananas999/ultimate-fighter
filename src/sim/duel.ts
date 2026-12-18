/**
 * 1v1 duel engine. Pure and deterministic:
 * same warriors + sliders + seed => exactly the same fight.
 * The renderer only replays the event log; it never decides anything.
 */
import type { Warrior, Weapon } from "../data/schemas";
import * as B from "./balance";
import { between, makeRng, type Rng } from "./rng";
import type { DuelSliders } from "./sliders";

export type Side = 0 | 1;

export interface DuelEvent {
  t: number;
  actor: Side;
  action: "advance" | "retreat" | "attack" | "hit" | "miss" | "switchWeapon" | "kill";
  weapon?: string;
  damage?: number;
  crit?: boolean;
}

/** Position of both fighters each tick, for the 3D replay. */
export interface DuelFrame {
  t: number;
  pos: [number, number];
  hp: [number, number];
  stamina: [number, number];
}

export interface DuelResult {
  seed: number;
  /** 0 = first warrior won, 1 = second, null = draw (time ran out). */
  winner: Side | null;
  duration: number;
  /** Weapon that landed the killing blow. */
  killWeapon: string | null;
  hpLeft: [number, number];
  events: DuelEvent[];
  frames: DuelFrame[];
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
    ammo: new Map(w.weapons.filter((x) => x.range === "long").map((x) => [x, B.LONG_RANGE_AMMO])),
    moving: null,
    preferredDistance: best?.range === "mid" ? B.PREFERRED_MID_DISTANCE : B.PREFERRED_SHORT_DISTANCE,
  };
}

/** Best weapon for the current distance, or null if nothing can reach. */
function pickWeapon(f: Fighter, distance: number): { weapon: Weapon; offRange: boolean } | null {
  const band = B.rangeBand(distance);
  const usable = f.w.weapons.filter((w) => {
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

export function simulateDuel(a: Warrior, b: Warrior, sliders: DuelSliders, seed: number, record = true): DuelResult {
  const rng: Rng = makeRng(seed);
  const f: [Fighter, Fighter] = [makeFighter(a, 0), makeFighter(b, sliders.distance)];
  const events: DuelEvent[] = [];
  const frames: DuelFrame[] = [];
  const log = (e: DuelEvent) => record && events.push(e);
  const terrain = B.TERRAIN[sliders.terrain];
  const weather = B.WEATHER[sliders.weather];
  const spread = B.damageSpread(sliders.randomness);

  let t = 0;
  let winner: Side | null = null;
  let killWeapon: string | null = null;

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

      const choice = pickWeapon(me, distance);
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
          dmg = Math.max(0.5, Math.round(dmg * 10) / 10);
          foe.hp = Math.max(0, foe.hp - dmg);
          log({ t, actor: side, action: "hit", weapon: weapon.name, damage: dmg, crit });
          if (foe.hp <= 0) {
            winner = side;
            killWeapon = weapon.name;
            log({ t, actor: side, action: "kill", weapon: weapon.name });
          }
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

  return { seed, winner, duration: t, killWeapon, hpLeft: [f[0].hp, f[1].hp], events, frames };
}
