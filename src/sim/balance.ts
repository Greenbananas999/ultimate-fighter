/**
 * ALL duel balance numbers and formulas live here.
 * Every stat in the data files is on a 0–100 scale.
 * Change a number, reload, and re-run the sim to see the effect.
 */
import type { Warrior, Weapon } from "../data/schemas";
import type { DuelSliders, Terrain, Weather } from "./sliders";

// ── Time ────────────────────────────────────────────────────────────────
/** The sim moves forward in steps of this many seconds. */
export const TICK_SECONDS = 0.25;
/** If nobody is dead after this many seconds, it's a draw. */
export const MAX_FIGHT_SECONDS = 120;

// ── Distance (metres) ───────────────────────────────────────────────────
/** Closer than this = sword/axe range. */
export const SHORT_RANGE_MAX = 1.5;
/** Closer than this (but past short) = spear range. Further = thrown/shot weapons only. */
export const MID_RANGE_MAX = 3.5;
/** Long-range weapons can't reach further than this. */
export const LONG_RANGE_MAX = 45;
/** How many shots/throws a long-range weapon gets per fight (javelins run out, arrows are limited). */
export const LONG_RANGE_AMMO = 4;

/** Which range band a distance falls into. */
export function rangeBand(distance: number): "short" | "mid" | "long" {
  if (distance <= SHORT_RANGE_MAX) return "short";
  if (distance <= MID_RANGE_MAX) return "mid";
  return "long";
}

// ── Movement ────────────────────────────────────────────────────────────
/**
 * Walking/jogging speed in metres per second.
 * A speed-0 fighter moves at 1.5 m/s, a speed-100 fighter at 4.5 m/s.
 */
export function moveSpeed(speedStat: number): number {
  return 1.5 + (speedStat / 100) * 3;
}

/** Terrain slows everyone down and can hide you from arrows. */
export const TERRAIN: Record<Terrain, { move: number; longAccuracy: number }> = {
  open: { move: 1.0, longAccuracy: 1.0 },
  forest: { move: 0.8, longAccuracy: 0.7 }, // trees block shots
  hills: { move: 0.85, longAccuracy: 0.9 },
  mud: { move: 0.6, longAccuracy: 1.0 }, // slow slog, easy target
};

/** Weather mostly hurts ranged weapons; heat drains stamina faster. */
export const WEATHER: Record<Weather, { longAccuracy: number; stamina: number }> = {
  clear: { longAccuracy: 1.0, stamina: 1.0 },
  rain: { longAccuracy: 0.75, stamina: 1.0 }, // wet bowstrings, slippery grip
  fog: { longAccuracy: 0.6, stamina: 1.0 },
  heat: { longAccuracy: 1.0, stamina: 1.6 },
};

// ── Attacking ──────────────────────────────────────────────────────────
/**
 * Seconds between attacks with a weapon.
 * Weapon speed 0 = one attack every 3 s, speed 100 = one every 1 s.
 */
export function attackCooldown(weapon: Weapon): number {
  return 3 - (weapon.speed / 100) * 2;
}

/**
 * Chance (0–1) that an attack lands.
 * In words: start at 50%. Add the attacker's weapon accuracy and training,
 * subtract the defender's speed (dodging) and training (blocking).
 * Every 10 points of difference moves the chance by about 10%.
 * Never below 10% or above 90%: there's always a chance.
 */
export const BASE_HIT_CHANCE = 0.5;
export function hitChance(attackSkill: number, defenseSkill: number): number {
  const chance = BASE_HIT_CHANCE + (attackSkill - defenseSkill) / 100;
  return Math.min(0.9, Math.max(0.1, chance));
}
/** Attacker's skill with this weapon: 60% weapon accuracy, 40% training. */
export function attackSkill(w: Warrior, weapon: Weapon): number {
  return weapon.accuracy * 0.6 + w.stats.training * 0.4;
}
/** Defender's ability to avoid a blow: half speed, half training. */
export function defenseSkill(w: Warrior): number {
  return w.stats.speed * 0.5 + w.stats.training * 0.5;
}

/** Using a weapon outside its range band (e.g. a spear in a clinch) costs this much accuracy. */
export const WRONG_RANGE_ACCURACY = 0.6;

// ── Damage ─────────────────────────────────────────────────────────────
/** Overall damage scale. Lower = longer fights. At 0.35, most fights take 5–8 solid hits. */
export const DAMAGE_SCALE = 0.35;
/** Strong fighters hit harder: strength 0 = ×0.6, strength 100 = ×1.0. */
export function strengthMultiplier(strength: number): number {
  return 0.6 + strength / 250;
}
/**
 * How much of the damage armor soaks up (0–1).
 * Armor-piercing cancels out armor first. Leftover armor of 100 blocks 70%.
 */
export const MAX_ARMOR_BLOCK = 0.7;
export function armorBlock(armor: number, armorPiercing: number): number {
  const leftover = Math.max(0, armor - armorPiercing * 0.8);
  return (leftover / 100) * MAX_ARMOR_BLOCK;
}
/** Small chance of a lucky blow that does extra damage (a cut to the neck, a thrust through a gap). */
export const CRIT_CHANCE = 0.06;
export const CRIT_MULTIPLIER = 2.5;

/**
 * Hit-to-hit luck. At randomness 0 every hit does the same damage.
 * At randomness 100 a hit can do anywhere from 40% to 160%.
 */
export function damageSpread(randomness: number): number {
  return (randomness / 100) * 0.6;
}

// ── Stamina ────────────────────────────────────────────────────────────
/**
 * Stamina starts at 100 and drains each second, plus a bit per attack.
 * High endurance drains slower: endurance 100 drains about a third as fast as endurance 0.
 */
export const STAMINA_DRAIN_PER_SECOND = 0.9;
export const STAMINA_COST_PER_ATTACK = 2;
export function staminaDrain(endurance: number): number {
  return 1.5 - endurance / 100;
}
/** Tired fighters are slower and less accurate: at 0 stamina everything is at 60%. */
export function fatigueMultiplier(stamina: number): number {
  return 0.6 + 0.4 * (stamina / 100);
}

// ── Wounds and morale ──────────────────────────────────────────────────
/** Below this share of health, a fighter is "badly wounded" and fights worse. */
export const WOUNDED_THRESHOLD = 0.35;
/** How much worse (accuracy and speed) a badly wounded fighter gets. */
export const WOUNDED_PENALTY = 0.2;
/** Each point of "morale" X-factor shrinks the wound penalty by 2% (grit). */
export const MORALE_GRIT_PER_POINT = 0.02;

// ── X-factors ──────────────────────────────────────────────────────────
/** Sum a warrior's X-factors of one kind, scaled by the X-factor slider. */
export function xFactor(w: Warrior, effect: Warrior["xFactors"][number]["effect"], sliders: DuelSliders): number {
  return w.xFactors.filter((x) => x.effect === effect).reduce((s, x) => s + x.value, 0) * sliders.xFactorWeight;
}
/** An "attack" X-factor of +10 means +10% damage. */
export const X_ATTACK_PER_POINT = 0.01;
/** "defense", "accuracy" and "speed" X-factors add straight onto the matching skill. */

// ── Randomness slider ──────────────────────────────────────────────────
/**
 * Higher randomness pulls every hit chance toward a coin flip,
 * so underdogs win more often. At 100, chances are pulled halfway to 50%.
 */
export function applyRandomness(chance: number, randomness: number): number {
  return chance + (0.5 - chance) * (randomness / 100) * 0.5;
}

// ── Weapon choice ──────────────────────────────────────────────────────
/** How good a weapon looks to the fighter: damage × accuracy, with a bonus for punching through armor. */
export function weaponScore(weapon: Weapon): number {
  return weapon.damage * (weapon.accuracy / 100) * (1 + weapon.armorPiercing / 200);
}
/** Spear fighters try to hold this distance (metres); sword fighters close to this. */
export const PREFERRED_MID_DISTANCE = 2.5;
export const PREFERRED_SHORT_DISTANCE = 1.0;
/** Backing away is slower than charging forward. */
export const RETREAT_SPEED_FACTOR = 0.3;
/**
 * Getting past a spear point is hard. A fighter pushing in from spear range
 * to sword range, while the other fighter holds a spear, moves at only this share of normal speed.
 */
export const PUSH_PAST_SPEAR_SPEED = 0.3;
