/**
 * ALL duel balance numbers and formulas live here.
 * Every stat in the data files is on a 0–100 scale.
 * Change a number, reload, and re-run the sim to see the effect.
 */
import type { Firearm, FormationStats, Regiment, Warrior, Weapon, CombatStats } from "../data/schemas";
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

/** How far apart duellists start on a map of the usual size (metres). A map twice as big doubles it, so every map has its own fixed distance. */
export const START_DISTANCE = 30;

/**
 * On a bigger map the fight also spreads out sideways, but only half as much as they start further apart: twice the distance
 * gives one and a half times the width. This is how many times wider the ground (and the cover on it) is than on a usual map.
 */
export const spreadOut = (distance: number): number => 1 + Math.max(0, distance / START_DISTANCE - 1) / 2;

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
 * Armor-piercing cancels out armor first. Leftover armor of 100 blocks 80%.
 */
export const MAX_ARMOR_BLOCK = 0.8;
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
/** The same for a gun, counting a burst as the hits it is likely to land. For a gun that fires one shot at a time nothing changes. */
export function gunScore(weapon: Weapon): number {
  let rounds = 0;
  for (let i = 0; i < (weapon.firearm?.burst ?? 1); i++) rounds += GUN_BURST_CLIMB ** i;
  return weaponScore(weapon) * rounds;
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

// ── Guns in duels ──────────────────────────────────────────────────────
/** A bullet that hits does this share of the weapon's damage number (a sword does about a third). Strength doesn't matter. */
export const GUN_DAMAGE_SCALE = 0.72;
/** Chance that a bullet that hits strikes the head, heart or lungs. That multiplies the damage and usually ends the fight. */
export const GUN_VITAL_CHANCE = 0.34;
export const GUN_VITAL_MULTIPLIER = 2.2;
/**
 * You can't block or dodge a bullet, only be a hard target. A quick, trained man counts for
 * this share of his usual defense; the rest is up to the shooter.
 */
export const GUN_DODGE_SHARE = 0.45;
/** At the end of its reach a gun hits this much less often than at arm's length (0.5 = half as often). */
export const GUN_FAR_LOSS = 0.5;
/** Shooting at a man who is running straight at you is easier to aim but harder on the nerves: accuracy times this. */
export const GUN_CHARGED_ACCURACY = 0.9;
/** Being shot at spoils anyone's aim. While the enemy has a loaded gun that can reach him, accuracy is multiplied by this. */
export const GUN_UNDER_FIRE_ACCURACY = 0.6;
/**
 * An automatic gun climbs as it fires: each round of a burst is this much less likely to hit than the one before
 * (0.6 = a little over half as likely). So a burst of four from close by lands one or two, not four.
 */
export const GUN_BURST_CLIMB = 0.6;
/** A long gun is useless in a clinch, so inside sword range he can only use the bayonet or the butt. Pistols still fire. */

/** Seconds to take aim, from quickest to slowest. A fully trained man is always near the quick end. */
export const GUN_AIM_SECONDS: [number, number] = [1.2, 3.4];
/**
 * With one shot and a man with a blade charging, a trained soldier holds his fire until this close (metres):
 * "the whites of their eyes". A raw recruit shoots up to twice as far away.
 */
export const GUN_HOLD_FIRE = 11;
/** If the enemy can shoot back, a gunman stops this share of his gun's reach away and shoots it out. */
export const GUN_STAND_SHARE = 0.5;

/** Chance in 100 that the gun fails to go off, and in the rain. A flash in the pan costs seconds, not the bullet. */
export const GUN_MISFIRE: Record<NonNullable<Weapon["firearm"]>["lock"], { dry: number; rain: number }> = {
  matchlock: { dry: 18, rain: 70 },
  flintlock: { dry: 12, rain: 45 },
  percussion: { dry: 2, rain: 6 },
  cartridge: { dry: 0, rain: 0 },
};
/** Seconds to clear a misfire and prime again. */
export const GUN_REPRIME_SECONDS = 4;

/** A man only stops to reload if the enemy is at least this far off (metres)... */
export const GUN_RELOAD_ROOM = 6;
/** ...and needs at least this many times as long to reach him as the reload will take. */
export const GUN_RELOAD_MARGIN = 1.1;
/** When both guns are empty, the chance that he fixes on the enemy and charges with cold steel instead of reloading. */
export const GUN_CHARGE_CHANCE = 0.35;

// ═══════════════════════════════════════════════════════════════════════
// BATTLE MODE (army vs army)
// Distances are in "field units" (roughly metres). Time is in seconds.
// ═══════════════════════════════════════════════════════════════════════
type UnitType = Regiment["type"];

/** The battle sim moves forward in steps of this many seconds. */
export const BATTLE_TICK = 0.5;
/** If neither army breaks by then, the side with more fighting men left wins. */
export const BATTLE_MAX_SECONDS = 5400;
/** Each army starts this far from the centre line. */
export const DEPLOY_DISTANCE = 220;
/** Regiments that run past this edge have left the battle. */
export const FIELD_HALF_WIDTH = 650;
export const FIELD_HALF_DEPTH = 450;

/** One capsule on screen stands for this many soldiers. */
export const MEN_PER_CAPSULE = 10;

/**
 * Marching speed in real metres per second, so 1x playback looks true to life.
 * Foot soldiers walk (0.9 to 1.6; drill books say 1.1 to 1.3). Horsemen trot (2.4 to 4.2; Cooke's manual says 3.4).
 * The unit's speed stat picks the place inside that range.
 */
const MARCH: Record<"foot" | "cavalry" | "elephant" | "artillery", [number, number]> = {
  foot: [0.9, 1.6], cavalry: [2.4, 4.2], elephant: [1.3, 2.2], artillery: [0.4, 1.2],
};
export function regimentSpeed(type: UnitType, speedStat: number): number {
  const [slow, fast] = MARCH[type === "cavalry" || type === "elephant" || type === "artillery" ? type : "foot"];
  return slow + (fast - slow) * (speedStat / 100);
}
/** Walk, then rush: for the last stretch men break into a run and horses into a gallop, this many times marching speed. */
export const CHARGE_SPEED = 1.8;
/** Nobody goes from a walk to a run at once: the pace changes by this much per second. */
export const PACE_CHANGE = 0.25;
/** Distance from the target at which a regiment starts its charge. */
export function chargeDistance(type: UnitType): number {
  return type === "cavalry" || type === "elephant" ? 110 : 45;
}

// ── Moving in formation (see march.ts) ──────────────────────────────────
/** Formation stats for a unit whose data file doesn't give any. */
export const FORMATION_DEFAULTS: Record<UnitType, FormationStats> = {
  infantry: { turning: 60, flexibility: 50, cohesion: 65 },
  spear: { turning: 35, flexibility: 15, cohesion: 75 },
  line: { turning: 65, flexibility: 65, cohesion: 65 },
  cavalry: { turning: 75, flexibility: 70, cohesion: 65 },
  archer: { turning: 70, flexibility: 60, cohesion: 55 },
  skirmisher: { turning: 80, flexibility: 75, cohesion: 45 },
  elephant: { turning: 40, flexibility: 10, cohesion: 35 },
  artillery: { turning: 30, flexibility: 20, cohesion: 65 },
};
/**
 * A regiment turns like a gate: the outer man has the furthest to go, so he sets the pace, at marching speed.
 * Wide regiments therefore turn slowly. Turning 100 = the full drill-book rate, turning 0 = half of it.
 */
export function turningRate(turning: number): number {
  return 0.5 + turning / 200;
}
/**
 * Changing front in pieces: for a turn bigger than this (0.5 = about 30 degrees) a wide unit splits into blocks
 * that march to the new line one after another, instead of swinging round whole.
 */
export const CHANGE_FRONT_ANGLE = 0.5;
/** Only units at least this wide bother... */
export const CHANGE_FRONT_WIDTH = 40;
/** ...and only if their flexibility is at least this. A phalanx can't do it at all. */
export const CHANGE_FRONT_FLEXIBILITY = 25;
/** Nobody splits up with the enemy this close. */
export const CHANGE_FRONT_CLEAR = 35;
/** How many blocks it splits into: 3 for a barely flexible unit, 8 for the best. */
export function frontPieces(flexibility: number): number {
  return Math.round(2 + (flexibility / 100) * 6);
}
/** The blocks hurry to their new places at this many times marching speed: 1.3 for clumsy units, 1.8 for the best. */
export function piecePace(flexibility: number): number {
  return 1.1 + (flexibility / 100) * 0.7;
}
/** Each later block sets off a little after the one before; together the delays add this share of the whole move. */
export const PIECE_STAGGER = 0.2;

/**
 * Disorder: 0 = neat ranks, 1 = a crowd. A disordered unit hits this much less hard and is this much easier to kill
 * (0.4 = 40% worse at full disorder). It comes from turning about in a hurry or being caught while changing front.
 */
export const DISORDER_COST = 0.4;
/** Disorder after an about-face: 0.8 for a unit with no cohesion, 0.3 for the best. */
export function aboutFaceDisorder(cohesion: number): number {
  return 0.8 - cohesion / 200;
}
/** Share of disorder cleared per second: a mob needs a minute or more, veterans about 15 seconds. */
export function reorderRate(cohesion: number): number {
  return 0.015 + (cohesion / 100) * 0.055;
}
/** Skirmishers, archers and gun crews turn man by man, so they come round this many times faster. */
export const LOOSE_TURN = 2.5;
/** Even a tiny regiment never turns faster than this (0.6 = about 35 degrees a second). */
export const MAX_TURN_RATE = 0.6;
/** To face something almost directly behind (more than 2.4 = about 140 degrees), men about-face on the spot... */
export const ABOUT_FACE_ANGLE = 2.4;
/** ...which takes 3 seconds in a flexible unit and up to 15 in a deep, packed one like the phalanx. */
export function aboutFaceSeconds(flexibility: number): number {
  return 15 - (flexibility / 100) * 12;
}
/** Marching ranks can drift this far off straight ahead without turning (0.5 = about 30 degrees). */
export const OBLIQUE_ANGLE = 0.5;
/** A regiment told to march to a spot has arrived once it is this close. */
export const ARRIVED = 3;
/** Archers and gunners must be turned to within this angle of the enemy to shoot (0.6 = about 35 degrees). */
export const FIRING_ARC = 0.6;
/** Clear ground friendly regiments try to keep between each other. */
export const FRIEND_GAP = 8;
/** Regiments shuffle out of each other's way at this share of marching speed. */
export const SIDESTEP = 0.6;
/** A friend counts as being in the way once he has stood still for this many seconds. */
export const STANDING_SECONDS = 3;
/** Regiments start steering round something in their way from this far off. */
export const LOOK_AHEAD = 90;
/** Two regiments are fighting hand to hand when their outlines are this close. */
export const CONTACT_GAP = 4;
/** In melee the losing side gives ground a step or two at a time: a shove this fast (units per second)... */
export const PUSH_SPEED = 0.6;
/** ...lasting this long, once in every PUSH_EVERY seconds. At most about 2 metres each time. */
export const PUSH_SECONDS = 3;
export const PUSH_EVERY = 12;
/** Horse archers ride in to this distance, shooting as they come, then turn away... */
export const RIDE_IN = 45;
/** ...and come back round once they are this far off. */
export const RIDE_OUT = 140;

/** Routing troops run this much faster than they march (panic). */
export const ROUT_SPEED = 1.9;

/**
 * Who beats whom. Read as: ROW attacking COLUMN does this many times normal damage.
 * Spears wreck cavalry; cavalry rides down archers and skirmishers; elephants terrify horses.
 */
export const MATCHUP: Record<UnitType, Record<UnitType, number>> = {
  infantry:   { infantry: 1.0, spear: 0.75, line: 1.2, cavalry: 1.0, archer: 1.4, skirmisher: 1.3, elephant: 0.8, artillery: 1.5 },
  spear:      { infantry: 1.0, spear: 1.0, line: 1.2, cavalry: 1.8, archer: 1.2, skirmisher: 1.1, elephant: 1.3, artillery: 1.5 },
  line:       { infantry: 0.85, spear: 0.75, line: 1.0, cavalry: 1.0, archer: 1.4, skirmisher: 1.3, elephant: 0.7, artillery: 1.5 },
  cavalry:    { infantry: 1.0, spear: 0.5, line: 1.4, cavalry: 1.0, archer: 2.0, skirmisher: 1.7, elephant: 0.5, artillery: 2.0 },
  archer:     { infantry: 0.5, spear: 0.5, line: 0.5, cavalry: 0.4, archer: 1.0, skirmisher: 0.8, elephant: 0.4, artillery: 1.0 },
  skirmisher: { infantry: 0.6, spear: 0.6, line: 0.6, cavalry: 0.5, archer: 1.1, skirmisher: 1.0, elephant: 0.7, artillery: 1.2 },
  elephant:   { infantry: 1.6, spear: 0.9, line: 1.6, cavalry: 2.0, archer: 1.8, skirmisher: 1.2, elephant: 1.0, artillery: 1.8 },
  artillery:  { infantry: 0.3, spear: 0.3, line: 0.3, cavalry: 0.3, archer: 0.3, skirmisher: 0.3, elephant: 0.3, artillery: 0.3 },
};

/**
 * Melee: men killed per second = fighting men × KILL_RATE × (attack ÷ (attack + defense)).
 * Only the front of a regiment fights: the first FIGHTING_RANKS rows of capsules.
 * So a wide regiment brings more swords to bear than a deep one.
 */
export const KILL_RATE = 0.006;
export const FIGHTING_RANKS = 2;
/** On first contact a charge hits harder: up to +150% for a charge stat of 100, fading over CHARGE_BONUS_SECONDS. */
export const CHARGE_POWER = 1.5;
export const CHARGE_BONUS_SECONDS = 6;
/** Hitting the side or back of a regiment is much deadlier. */
export const FLANK_DAMAGE = 1.6;
export const REAR_DAMAGE = 2.2;
/** Routing troops barely fight back. */
export const ROUTING_DEFENSE = 0.25;

/** Ranged: men killed per volley = shooters × damage/100 × RANGED_KILL_RATE, less vs heavily defended targets. */
export const RANGED_KILL_RATE = 0.035;
/** Seconds between volleys. */
export const VOLLEY_SECONDS = 5;
/** Skirmishers and archers fall back if enemy melee troops get this close. */
export const EVADE_DISTANCE = 60;

// ── Morale ──────────────────────────────────────────────────────────────
/** Losing 10% of the regiment in one go costs this × 10 morale. */
export const CASUALTY_MORALE = 1.6;
/** Morale lost per second while attacked from the side / from behind. */
export const FLANK_MORALE_PER_SEC = 0.4;
export const REAR_MORALE_PER_SEC = 0.9;
/** Morale hit when a friendly regiment nearby breaks and runs. */
export const NEARBY_ROUT_MORALE = 5;
/** Light troops are expected to run back once their job is done, so that costs only this share. */
export const LIGHT_ROUT_SHARE = 0.25;
export const NEARBY_ROUT_DISTANCE = 140;
/** Morale hit to the whole army when its general falls or flees. */
export const GENERAL_LOST_MORALE = 10;
/** Regiments near the general recover morale (scaled by leadership). */
export const GENERAL_AURA = 160;
export const GENERAL_RALLY_PER_SEC = 0.6;
/** Chance per second that a general fighting in melee is killed. */
export const GENERAL_DEATH_RISK = 0.0004;
/** Break and run below this morale. */
export const ROUT_MORALE = 15;
/** A regiment with fewer than this share of its men left is destroyed. */
export const DESTROYED_SHARE = 0.05;
/** Tactics 50 = no bonus; tactics 100 = +10% damage. */
export function tacticsBonus(tactics: number): number {
  return 1 + (tactics - 50) / 500;
}

// ═══════════════════════════════════════════════════════════════════════
// GUNPOWDER (line infantry, riflemen, cannon)
// Only troops whose data file says "weapon": musket / rifle / cannon use these.
// ═══════════════════════════════════════════════════════════════════════
/** Line infantry stands this many rows deep on screen, so nearly every man can fire. */
export const LINE_RANKS = 2;
/** Drill score used when a data file doesn't give one. */
export const DEFAULT_DRILL = 50;

/**
 * Seconds between volleys. Muskets were loaded down the barrel, one shot at a time.
 * Every 10 points of drill saves about a second: raw militia manage two shots a minute, veterans four.
 */
export function reloadSeconds(weapon: Firearm, drill: number): number {
  const slowest = { musket: 26, rifle: 27, cannon: 36 }[weapon];
  return slowest - drill * 0.12;
}

/**
 * How deadly a volley is at each distance, as [distance, share of full effect].
 * Numbers in between are blended. A smoothbore musket is fearsome up close and nearly useless past 150.
 * A rifle keeps its punch much further out. Cannon switch to canister (a giant shotgun blast) up close.
 */
const FIRE_BY_DISTANCE: Record<Firearm, [number, number][]> = {
  musket: [[0, 1.5], [40, 1.1], [80, 0.6], [120, 0.25], [200, 0.05]],
  rifle: [[0, 1.4], [60, 1.05], [120, 0.7], [200, 0.4], [350, 0.15]],
  cannon: [[0, 9], [100, 7], [180, 4], [350, 2], [700, 0.8]],
};
export function fireEffect(weapon: Firearm, distance: number): number {
  const table = FIRE_BY_DISTANCE[weapon];
  for (let i = 1; i < table.length; i++) {
    const [d0, e0] = table[i - 1], [d1, e1] = table[i];
    if (distance <= d1) return e0 + ((e1 - e0) * (distance - d0)) / (d1 - d0);
  }
  return table[table.length - 1][1];
}

/** Men hit per volley = men firing × damage/100 × GUN_KILL_RATE × the distance effect above. Shields and armour don't stop bullets. */
export const GUN_KILL_RATE = 0.015;
/** Troops marching upright across open ground are this much easier to hit than troops who have taken up a position, where men kneel, lie down and use every fold in the ground. */
export const IN_THE_OPEN = 1.6;
/** The first volley is carefully loaded and fired together, so it does this much more. */
export const FIRST_VOLLEY = 1.35;
/** Firing along the length of a line (enfilade) instead of at its front hits far more men. */
export const ENFILADE = 1.6;
/** Being shot to pieces shakes men more than the losses alone: morale loss is this many times normal. */
export const GUNFIRE_MORALE = 1.7;
/** An army with no gunpowder of its own has never met thunder that kills: gunfire shakes it this many times harder still. */
export const NEVER_SEEN_GUNS = 2;
/** Troops under fire can't be rallied by the general until it has been quiet for this many seconds. */
export const UNDER_FIRE_SECONDS = 12;

/** Black powder smoke: each volley adds this much (0 to 1) in front of the regiment... */
export const SMOKE_PER_VOLLEY = 0.22;
/** ...it drifts away this fast per second... */
export const SMOKE_CLEARS = 0.007;
/** ...and at its thickest it spoils this share of the regiment's shots. */
export const SMOKE_BLINDS = 0.45;

/**
 * How close a line marches before it halts and opens fire. Well-drilled troops hold their fire
 * and get closer; nervous ones start blazing away too early. Rifles open up from further out.
 */
export function openFireDistance(weapon: Firearm, drill: number): number {
  return weapon === "rifle" ? 180 - drill * 0.8 : 120 - drill * 0.6;
}

/**
 * Bayonet charge: a line charges when the enemy in front looks shaky.
 * "Shaky" = enemy morale below this number. Troops with a high charge stat go in earlier.
 */
export function bayonetTrigger(chargeStat: number): number {
  return 25 + chargeStat * 0.35;
}
/** They only charge if their own morale is at least this much better than the enemy's. */
export const BAYONET_CONFIDENCE = 8;
/** Chargers whose own morale drops below this lose heart, stop, and go back to shooting. */
export const BAYONET_FALTER = 30;
/** Few bayonet charges ended in stabbing: at this distance the defenders decide whether to stand or run. */
export const NERVE_DISTANCE = 35;
/** Chance the defenders run = this + (charge stat − defender's morale) / 100. Shakier men run more often. */
export const NERVE_BASE = 0.2;

/** Line infantry starts forming square when cavalry coming straight for it is this close. */
export const SQUARE_ALARM = 150;
/** Once formed, a square stays formed this many seconds after the horsemen turn away, in case they come again. */
export const SQUARE_LINGER = 25;
/** Horsemen who find a square waiting for them look for easier prey for this many seconds. */
export const SQUARE_SHY = 120;
/** With enemy foot this close, nobody forms square, and a square goes back into line: packed like that, it would be shot to pieces. */
export const SQUARE_BREAKS_UP = 70;
/** Seconds to form square. Drill 100 = 5 s, drill 0 = 15 s. Too slow and the horsemen are in among them. */
export function squareSeconds(drill: number): number {
  return 15 - drill * 0.1;
}
/** Troops with less drill than this never manage a square. (Only regiments marked "square" in their data file form one at all: see docs/how-armies-move.md.) */
export const SQUARE_MIN_DRILL = 40;
/** Horses won't run onto a hedge of bayonets: cavalry does only this share of its damage to a square. */
export const SQUARE_VS_CAVALRY = 0.3;
/** A square faces four ways, so only about this share of the men can fire at one target. */
export const SQUARE_FIRE = 0.3;
/** But it is a packed, easy target for bullets and cannonballs. */
export const SQUARE_TARGET = 1.5;

// ═══════════════════════════════════════════════════════════════════════
// MODERN FIREFIGHTS (squads with rifles and machine guns, see src/sim/modern/)
// Distances are real metres, time is in seconds. Nothing here touches the older battles.
// Nobody has good figures for how fire "pins" men, so those numbers are informed guesses.
// ═══════════════════════════════════════════════════════════════════════
export const FIRE = {
  /** The fight moves forward in steps of this many seconds, and is called off after MAX_SECONDS. */
  TICK: 0.5,
  MAX_SECONDS: 2700,
  /** If nobody has been hit for this long, both sides have settled in and the fight is over. */
  QUIET_SECONDS: 420,
  /** Half the width and depth of the fighting area. */
  HALF_WIDTH: 270,
  HALF_DEPTH: 250,
  /** The same for a battalion, which attacks on a front of about half a mile. */
  BIG_HALF_WIDTH: 480,
  BIG_HALF_DEPTH: 430,
  BIG_MAX_SECONDS: 3600,
  /** Attackers form up this far from the middle, defenders this far. */
  ATTACK_START: 205,
  DEFEND_START: 52,

  // ── Moving ──
  WALK: 1.3,
  RUN: 3.4,
  /** Seconds one team rushes while the other covers it, then they swap. */
  BOUND_SECONDS: 6,
  /** Seconds to get over a hedgerow bank, a stone wall, through a ditch, in at a door or window, or through bamboo. */
  CLIMB: { hedge: 7, wall: 2.5, ditch: 1, house: 4.5, bamboo: 3, trench: 4, wire: 30 },
  /** Going uphill: for every metre up per metre forward, this share of the speed is lost, down to the second number. */
  UPHILL: 1.2,
  UPHILL_SLOWEST: 0.45,
  /** Metres between men. */
  SPACING: 4,

  // ── Shooting ──
  /** Chance that one aimed rifle shot by an average soldier hits a man standing in the open at 100 m. Far below the firing range: he is scared, tired and rushed. */
  HIT_CHANCE: 0.034,
  /** How that changes with distance, as [metres, times as likely]. Most real hits came inside 300 yards. */
  HIT_BY_DISTANCE: [[0, 9], [10, 6], [30, 2.6], [60, 1.6], [100, 1], [200, 0.38], [300, 0.16], [500, 0.04]] as [number, number][],
  /** A burst has more chances to hit than one shot, but each extra round adds less: 4 rounds count double, 9 count triple. */
  BURST_POWER: 0.5,
  /** Beyond a gun's useful range its chance drops to this share. */
  OUT_OF_RANGE: 0.25,
  /** How much of a man there is to hit. Running men are harder to track. */
  TARGET: { run: 0.75, stand: 1, kneel: 0.6, prone: 0.3 },
  /** Share of shots that still find a man behind cover, on top of his being low down. */
  COVER: { hedge: 0.2, wall: 0.3, ditch: 0.3, wood: 0.6, house: 0.17, bamboo: 0.7, trench: 0.12, wire: 1 },
  /** Metres of jungle a man can see through. Most fights in Vietnam were at 10 to 50 metres. */
  JUNGLE_SEE: 40,
  /** Defenders had time to dig foxholes into the bank before the fight: this share of the hits, and of the fright, until they leave them. */
  DUG_IN: 0.55,
  DUG_IN_PIN: 0.85,
  /** A man counts as behind cover when it is this close in front of him. */
  COVER_REACH: 3.5,
  /** Firing at the place where the enemy was last seen, without seeing anyone: this share of the hit chance. */
  BLIND_FIRE: 0.12,
  /** Best and worst training change the hit chance by this much either way. */
  TRAINING_AIM: 0.4,
  /** A fully pinned man's shots are this much less likely to hit. */
  PINNED_AIM: 0.85,
  /** Seconds before a machine gun on a mount fires well after moving. */
  SET_UP: 12,
  /** Seconds for another man to take over a squad's machine gun when the gunner is hit. */
  TAKE_OVER: 8,
  /** Of the men hit, this share are killed. The rest are wounded and out of the fight. */
  KILLED_SHARE: 0.24,

  // ── Pinning: 0 = calm, 1 = face in the dirt ──
  /** Each shot or burst that lands near a man adds up to this much, times the gun's own pinning score. */
  PIN_PER_SHOT: 0.13,
  /** It reaches men this close to where the shots land. */
  PIN_REACH: 9,
  /** Behind cover it frightens them this much less. */
  PIN_IN_COVER: 0.65,
  /** Share of it that wears off each second once the fire stops. */
  PIN_FADES: 0.05,
  /** Above this a man goes flat... */
  PIN_PRONE: 0.35,
  /** ...and above this he neither moves nor shoots. */
  PIN_STOPS: 0.72,
  /** A squad stops moving above this average, and gets going again below the second number. */
  PIN_HALTS: 0.5,
  PIN_RESUMES: 0.3,

  /** Shots that come in along a line of men, from its end, hit this many times as often: a bank covers the front, not the side. */
  ENFILADE: 1.8,

  /** An enemy squad that friends nearby are already shooting at looks this much closer, so fire gets concentrated. */
  GANG_UP: 0.6,

  // ── Seeing ──
  /** Chance per look (one every 2 seconds) of spotting a standing man, as [metres, chance]. */
  SPOT: [[0, 1], [40, 0.95], [100, 0.5], [200, 0.18], [350, 0.06], [600, 0.02]] as [number, number][],
  SPOT_STANCE: { run: 1.6, stand: 1, kneel: 0.6, prone: 0.3 },
  /** Behind a hedge, wall or ditch he is this much harder to spot, until he shoots. */
  SPOT_COVER: 0.35,
  SPOT_FIRING: 3,
  /** A spotted man stays marked for this long; the squad's rough position is remembered for longer. */
  SPOT_SECONDS: 5,
  REMEMBER_SECONDS: 40,
  /** Waiting in ambush: well-hidden defenders hold their fire until the enemy is this close. */
  AMBUSH_RANGE: 110,

  /** Taken by surprise: a squad needs this long to grab its weapons once it is shot at, and its neighbours take longer to work out what is going on. */
  SURPRISED_SECONDS: 25,
  SURPRISED_NEIGHBOURS: 100,

  // ── Nerve: a squad falls back when it runs out ──
  /** Losing the whole squad would cost this many points, so losing a third of it costs a third. */
  NERVE_LOSSES: 125,
  NERVE_LEADER: 9,
  /** Points lost per second while badly pinned, and won back per second when it is quiet. */
  NERVE_PINNED: 0.13,
  NERVE_RECOVERS: 0.16,
  /** The platoon leader being within this distance adds this much per second. */
  OFFICER_REACH: 70,
  OFFICER_STEADIES: 0.1,
  /** Seeing the squad next door fall back. */
  NERVE_NEIGHBOUR: 6,
  NEIGHBOUR_REACH: 90,
  /** Below this they fall back; above the second they can be sent forward again. */
  NERVE_BREAKS: 20,
  NERVE_RALLIED: 38,
  /** They fall back about this far, and stay there at least this long. */
  FALL_BACK: 90,
  RALLY_SECONDS: 60,
  /** A squad that has lost more than this share is finished for the day. */
  SPENT_SHARE: 0.6,

  // ── Close in ──
  /** Grenades: thrown at men in cover this close, hitting each man within the burst with this chance. */
  GRENADE_RANGE: 32,
  GRENADE_SECONDS: 9,
  GRENADE_BURST: 5,
  GRENADE_HIT: 0.08,
  GRENADE_PIN: 0.55,
  /** The last rush starts from this close, once the defenders are at least this pinned. */
  RUSH_RANGE: 105,
  RUSH_PIN: 0.42,
  /** Squads that have waited this long for their chance go anyway. */
  RUSH_PATIENCE: 150,
  /** The flank attack counts as "going in" once it is this close, and the others join it. */
  FLANK_CLOSE: 65,
  /** Enemies storming in this close cost nerve every second. Steady troops lose about half as much as shaky ones. */
  STORM_REACH: 26,
  STORM_NERVE: 0.9,
  /** Pinned, outnumbered men with the enemy this close give up. */
  SURRENDER_RANGE: 14,
  SURRENDER_ODDS: 1.6,

  // ── Mortars ──
  /** Chance that a man standing right at the burst is hit. It falls away to nothing at the edge of the blast. */
  BLAST_HIT: 0.5,
  /** Share of that when he is kneeling, lying down, or in a foxhole. A bank doesn't help against bombs from above, but it does against shells from the front. */
  BLAST_POSE: { run: 1, stand: 1, kneel: 0.7, prone: 0.35 },
  BLAST_DUG_IN: 0.4,
  BLAST_BANK: 0.4,
  /** How badly a near burst frightens, and how many times the blast distance it reaches. */
  BLAST_PIN: 0.7,
  BLAST_FRIGHT: 1.9,
  /** The first bombs land this many metres off. Each one the spotters can see brings it closer, down to the second number. */
  MORTAR_FIRST_ERROR: 45,
  MORTAR_BEST_ERROR: 11,
  MORTAR_CORRECTS: 0.78,
  /** Seconds in the air. */
  MORTAR_FLIGHT: 14,
  /** Bombs are not dropped this close to our own men. */
  MORTAR_SAFETY: 48,
  /** A smoke bomb hides everything behind a cloud this wide (from the middle to the edge, in metres) for this many seconds. */
  SMOKE_RADIUS: 10,
  SMOKE_SECONDS: 75,

  // ── Tanks ──
  /** Looking out through slits, a crew spots this much less than men on foot. */
  TANK_BLIND: 0.6,
  /** Creeping along with the infantry, metres per second. */
  TANK_WITH_MEN: 1.6,
  /** How fast it turns, and how fast a turret does, in turns-of-a-radian per second (3.1 is right round to the back). */
  TANK_TURNS: 0.35,
  TURRET_TURNS: 0.45,
  /** Width of the hole it leaves in a hedge. */
  TANK_GAP: 6,
  /** It waits this long at each hedge, shooting, before moving on. */
  TANK_WAITS: 35,
  /** It keeps this far from enemy infantry who still have their heads up, because of their rockets. */
  TANK_KEEPS_OFF: 60,
  /** ...and it remembers a nest of them for this many seconds. */
  TANK_REMEMBERS: 120,
  /** It won't go on without its own infantry within this distance, for up to this many seconds. */
  TANK_ESCORT: 60,
  TANK_PATIENCE: 150,
  /** Chance that a tank's gun hits another tank, as [metres, chance]. */
  TANK_HITS_TANK: [[0, 0.85], [100, 0.7], [250, 0.5], [500, 0.3]] as [number, number][],
  /** Of the hits that go through, this share finish the tank. */
  TANK_KILLED: 0.75,
  /** When it is knocked out: chance of a fire, and of each crewman being hit. Real losses averaged one man in five. */
  TANK_BURNS: 0.4,
  CREW_HIT: 0.2,
  /** Rockets: chance to hit a tank, as [share of the rocket's range, chance]. */
  ROCKET_HITS: [[0, 0.65], [0.5, 0.45], [1, 0.2]] as [number, number][],
  /** Fired at a machine gun or foxhole instead: metres from the burst at which men are hit. A man keeps this many rockets for tanks. */
  ROCKET_BLAST: 3.5,
  ROCKETS_KEPT: 2,
  /** Grenade launchers: metres off the mark at full range, and how close to our own men they may land. */
  LAUNCHER_ERROR: 9,
  LAUNCHER_SAFETY: 12,
  /** Men with rockets creep up on a tank this close, if it has no infantry within the second distance to look after it. */
  HUNT_RANGE: 95,
  HUNT_ALONE: 32,

  // ── Half-tracks, trucks and armoured cars ──
  /** Across fields they manage this share of their top speed. An armoured car feeling its way forward goes slower. */
  CARRIER_PACE: 0.75,
  CAR_PACE: 0.35,
  /** They stop this many metres behind the hedge their passengers are to line... */
  DROP_SHORT: 22,
  /** ...or wherever they are, once an enemy who can see them is this close. */
  CARRIER_DANGER: 260,
  /** Of the bullets that get through a thin side, this share hit somebody inside. This many holes stop the vehicle. */
  BULLET_INSIDE: 0.45,
  HOLES_STOP: 9,
  /** Parked vehicles keep this far from a hedge beside them, in metres. */
  PARK_CLEAR: 2.8,
  /** ...and this far from each other. */
  PARK_APART: 6,
  /** A truck is this much easier to hit than a man. */
  TRUCK_SIZE: 4,
  /** Shells and bombs this close (as a share of their blast) wreck a thin-skinned vehicle with this chance. */
  BLAST_WRECKS: 0.5,
  BLAST_WRECK_CHANCE: 0.55,

  // ── Specialists ──
  /** A sniper with a scope hits this many times as often, is this much harder to spot, and picks leaders and gunners. */
  SNIPER_AIM: 5,
  SNIPER_HIDES: 0.4,
  /** Scouts notice more and are noticed less. */
  SCOUT_EYES: 1.7,
  SCOUT_HIDES: 0.65,
  /** Engineers: seconds to set a charge in a bank, how far they throw one, and how wide it hurts. */
  CHARGE_SECONDS: 14,
  CHARGE_THROW: 24,
  CHARGE_BLAST: 8,
  /** Flamethrower: reach in metres, chance for each man caught in it, and nerve lost by his squad. */
  FLAME_REACH: 32,
  FLAME_HIT: 0.35,
  FLAME_NERVE: 14,
  /** Pushing a field gun by hand, metres per second. */
  PUSH_GUN: 0.8,
  /** A hidden anti-tank gun waits until a vehicle is this close. */
  GUN_WAITS: 280,

  // ── The company ──
  /** A company pulls out when less than this share of its men are still in the fight and the enemy has clearly more left. */
  COMPANY_BREAKS: 0.5,
  COMPANY_EDGE: 1.2,
  /** Attackers who have lost this share of their men call the attack off. */
  ATTACK_CALLED_OFF: 0.36,
  /** Each point of nerve above 60 lets them take this much more before that (below 60, less): 85 nerve means about 0.46. */
  ATTACK_NERVE: 0.004,
  // ── The battalion ──
  /** A battalion's attack is called off sooner than a single company's: its colonel has more to look after and sees less. */
  BATTALION_CALLED_OFF: 0.33,
  /** ...but while his reserve hasn't had this many seconds to change things he hangs on, up to the second share of losses. */
  RESERVE_CHANCE: 330,
  BATTALION_LIMIT: 0.45,
  BATTALION_BREAKS: 0.62,
  /** The colonel weighs up sending in his reserve this often, in seconds, and not before the second number. */
  COLONEL_LOOKS: 20,
  COLONEL_WAITS: 240,
  /** He sends it when this many enemy squads have given way in front of one company, or when a company of his own has lost this share. */
  RESERVE_BREAKTHROUGH: 3,
  RESERVE_RESCUE: 0.2,
  /** Shooting and breaking squads this far off concern a company; further away it is somebody else's fight. */
  EARSHOT: 260,

  // ── Artillery, called up by radio ──
  /** Shells of one salvo land scattered this many metres round the aiming point. */
  SHELL_SPREAD: 38,
  /** Never called this close to our own men. */
  SHELL_SAFETY: 95,
  /** Before an attack the guns shell the enemy's hedge for this many seconds. */
  BARRAGE_SECONDS: 250,
  /** ...and the infantry sets off this long after the first shells, so it arrives as they lift. */
  WAIT_FOR_GUNS: 120,

  /** Luck of the day: each company shoots and stands up to fire this much better or worse than usual. */
  DAY: 0.18,

  // ── Trenches and wire (see trench.ts) ──
  /** A squad looks for a trench this many times further away than it would look for a hedge, because a trench is worth the walk. */
  TRENCH_PULL: 3.5,
  /** Men stand this far apart along a fire trench: closer than in the open, because the parapet protects them. */
  TRENCH_SPACING: 2.6,
  /** Men down in a trench are this much harder to frighten than men behind a bank. */
  TRENCH_PIN: 0.7,
};

// ═══════════════════════════════════════════════════════════════════════
// TRENCH WARFARE (1914-1918, see src/sim/modern/trench.ts, whistle.ts and gas.ts)
// Armies that dug as a habit bring their own trenches to a fight, whatever ground it is on
// and whoever they are fighting. Distances follow the field manuals of 1916-1918; how much each
// thing matters is judgement, as everywhere else in this file.
// ═══════════════════════════════════════════════════════════════════════
export const TRENCH = {
  /** The fire trench is dug this far from the middle of the field, so no man's land is about 100 metres across: about the narrower end of the real thing, which ran from a few yards to 500. */
  FRONT: 52,
  /** The support trench is this far behind the fire trench, with communication trenches joining the two. */
  SUPPORT: 85,
  /** A fire trench is dug in short straight bays this long, with a traverse of earth between them, so that one shell or one burst along the trench cannot sweep the lot. */
  BAY: 9,
  /** How far each bay steps forward or back from its neighbours. */
  TRAVERSE: 2.4,
  /** Belts of wire stand this far out in front of the fire trench, each belt this deep. In quiet sectors the wire ran 30 metres deep; this is the narrower, broken version of a sector that has been shelled. */
  WIRE_OUT: 26,
  WIRE_BELTS: 2,
  WIRE_APART: 7,
  /** Metres of wire a shell has to land within to tear a gap in it, and the chance that a shell landing that close does. Cutting wire with artillery was the attacker's hardest job. */
  WIRE_CUT_REACH: 9,
  WIRE_CUT_CHANCE: 0.22,
  /** How wide a gap a shell, a charge or a tank leaves in the wire. */
  WIRE_GAP: 7,
  /** Seconds for a tank to flatten a path through a belt of wire, and to climb across a trench. */
  WIRE_CRUSH: 12,
  CROSS_SECONDS: 25,
  /** Metres across a fire trench. Only a vehicle whose `crosses` reaches this can get over one. */
  WIDE: 1.9,
  /** Seconds for men with cutters to get through a belt, instead of the 30 it takes to climb over it. */
  WIRE_CUTTERS: 14,
  /** Shell holes: how many pit no man's land, and how wide each is. A sector that had been fought over was more hole than field. */
  CRATERS: 40,
  CRATER_RADIUS: [2.5, 5] as [number, number],
  /** Men pinned in no man's land crawl to a shell hole up to this far away instead of lying in the open, at this share of walking pace. */
  CRATER_REACH: 22,
  CRAWL: 0.3,

  // ── Going over the top ──
  /** The attack steps off this many seconds after the first shell of the bombardment, and the bombardment itself lasts this long. The real thing was hours or days; one battle minute here stands for many. */
  BOMBARDMENT: 420,
  /** Waves of men leave the jumping-off trench this many seconds apart. */
  WAVE_GAP: 45,
  /** Walking into no man's land behind the barrage, men keep to this share of normal walking speed: the pace of the lifts, loaded with sixty pounds of kit. */
  WALK: 0.72,
  /** The barrage creeps forward this many metres every lift, and lifts this often: 100 yards every three or four minutes in 1917. */
  LIFT_METRES: 90,
  LIFT_SECONDS: 55,
  /** The infantry follow this close behind the falling shells, which is why some of them are hit by their own guns. */
  LIFT_FOLLOW: 55,
  /** A squad caught where its own barrage is falling takes this share of the usual blast. */
  OWN_SHELLS: 0.5,
  /** Once the wire is behind them, the last stretch is taken at a run from this close. */
  STORM_RANGE: 55,

  // ── How long it takes ──
  /** A trench fight runs this long before it is called off, instead of the 45 minutes of a 1944 firefight: these attacks ground on all day. */
  MAX_SECONDS: 4200,
  BIG_MAX_SECONDS: 5400,
  /** Men dug in opposite each other need this much quiet before the fight counts as over. */
  QUIET_SECONDS: 540,
};

/** Gas (see gas.ts). Abstracted to what it did to a fight: it blinded, slowed and frightened men far more often than it killed them. */
export const GAS = {
  /** A cloud starts this wide and grows to this wide as it spreads. */
  RADIUS: [14, 26] as [number, number],
  /** It hangs about for this many seconds on a still day; wind and sun clear it sooner. */
  SECONDS: 220,
  /** How fast it thins: share of its thickness lost each second. */
  FADES: 0.0055,
  /** Metres a second the wind carries it. */
  DRIFT: 1.2,
  /** Seconds between the alarm and a man having his mask on. Troops were drilled to do it in six. */
  MASK_SECONDS: 9,
  /** Chance each second that an unmasked man in a thick cloud is put out of the fight, and of a masked one, whose mask may leak or be torn. */
  HURT_UNMASKED: 0.012,
  HURT_MASKED: 0.0008,
  /** Of the men gas puts out of the fight, this share die. The rest were blind or choking for days and came back: gas wounded far more than it killed. */
  KILLED_SHARE: 0.06,
  /** Fighting in a mask: this share of normal aim, through fogged eyepieces, and this share of normal speed. */
  MASKED_AIM: 0.6,
  MASKED_SPEED: 0.78,
  /** How much a cloud frightens the men in it, and how much nerve a squad loses each second while it sits in gas. */
  PIN: 0.5,
  NERVE: 0.12,
  /** Gas is never dropped this close to our own men. */
  SAFETY: 140,
  /** Share of an artillery battery's salvos that can be gas, and how many shells of a salvo make one cloud. */
  SHARE_OF_SALVOS: 0.4,
  PER_CLOUD: 2,
};

// ═══════════════════════════════════════════════════════════════════════
// BATTLEFIELD (hills, woods, rivers)
// ═══════════════════════════════════════════════════════════════════════
/** Being this many units higher than the enemy gives the full high-ground bonus. Less height gives a share of it. */
export const HIGH_GROUND_FULL = 12;
/** Full high ground: hit this much harder in melee (0.25 = +25%), and the men below hit that much softer. */
export const HIGH_GROUND_MELEE = 0.25;
/** The same for arrows, stones and bullets. */
export const HIGH_GROUND_MISSILE = 0.2;
/** Climbing: each unit of height gained over the next 20 paces takes this share off marching speed... */
export const CLIMB_SLOWS = 0.09;
/** ...but nobody drops below this share of normal speed. */
export const CLIMB_SLOWEST = 0.6;

/** Wading through a river: this share of normal speed. At a ford it is much easier. */
export const WATER_SPEED = 0.4;
export const FORD_SPEED = 0.8;
/** Half the width of a ford, measured along the river. */
export const FORD_HALF_WIDTH = 45;
/** Men up to their waists in a river hit this much softer, and are hit that much harder. */
export const WATER_ATTACK = 0.75;

/** Marching speed inside a wood. Big solid blocks and horses suffer most. */
export const WOOD_SPEED: Record<UnitType, number> = { infantry: 0.75, spear: 0.6, line: 0.65, cavalry: 0.5, archer: 0.85, skirmisher: 0.95, elephant: 0.6, artillery: 0.4 };
/** Fighting strength inside a wood. Pikes and horses are at a loss among trees; loose fighters are at home. */
export const WOOD_ATTACK: Record<UnitType, number> = { infantry: 0.95, spear: 0.7, line: 0.85, cavalry: 0.6, archer: 1, skirmisher: 1.2, elephant: 0.8, artillery: 0.8 };
/** Trees stop this many missiles: only this share gets through. */
export const WOOD_COVER = 0.5;

// ═══════════════════════════════════════════════════════════════════════
// KEEPING TOGETHER (see ranks.ts and docs/how-armies-move.md)
// Only foot soldiers in the line follow these. Distances are in metres between the outlines of two regiments.
// ═══════════════════════════════════════════════════════════════════════
/** Gap neighbours in the line try to keep: about 10 for a phalanx, 20 for flexible troops such as Roman cohorts (10 to 20 is one estimate for maniples). */
export function interval(flexibility: number): number {
  return 8 + flexibility * 0.12;
}
/** Out in front by up to this much is fine. Beyond it a regiment slows down... */
export const LEVEL = 6;
/** ...and this far ahead of a neighbour who is still marching up, it halts and waits for him. */
export const HALT_AHEAD = 28;
/** On the advance the line bends no more than this towards an enemy to one side (0.12 = 12 metres for every 100 forward). */
export const SLANT = 0.12;
/** Men with shields edge to the right, behind the next man's shield: metres for every metre forward, less for steady troops. */
export function shieldDrift(cohesion: number): number {
  return 0.08 * (1 - cohesion / 100);
}
/** This close to the enemy they simply go for him. */
export const LAST_RUSH = 40;
/** An enemy this close is dealt with wherever he comes from. */
export const THREAT = 30;
/** A regiment with a clear front turns in on the enemy next door if he is no further to the side than this... */
export const TURN_IN = 15;
/** ...and after standing unused for this many seconds it looks further, by this many metres a second, up to a limit. */
export const STAND_READY = 40;
export const TURN_IN_GROWS = 1.5;
export const TURN_IN_MOST = 160;
/** With no friend this close it is on its own (a flanking column, for example) and uses its own judgement. */
export const DETACHED = 90;
/** Cut off like that, it still goes for enemies up to this close; otherwise it makes its way back to its friends. */
export const LONE_REACH = 80;
/** Foot soldiers only go for horsemen and light troops this close. Archers skip away before that (EVADE_DISTANCE), so chasing them just pulls the line apart. */
export const CATCH = 45;
/** With a neighbour locked in a fight, a regiment doesn't march on to an enemy further off than this. */
export const LEASH = 70;
/** Troops told to wait, and the horse on the wings, follow this far behind the line as it moves on. */
export const FOLLOW = 90;
/** Regiments this far ahead of or behind each other still count as the same line. */
export const SAME_LINE = 50;
/** The second line follows this far behind the first. Sources give about 90 metres for legions and 75 to 300 for musket armies; the field here is smaller. */
export const SECOND_LINE = 60;
/** A friend further ahead than this is not "the first line" any more. */
export const SECOND_LINE_MOST = 260;
/** While fighting, a regiment with neighbours turns at most this far out of the line (0.17 = about 10 degrees; musket lines, who can simply fire at an angle, half that)... */
export const FRONT_BEND = 0.17;
/** ...unless the enemy is this far round to the side (1.0 = about 57 degrees). */
export const FLANK_THREAT = 1.0;
/** Musket lines can fire this far to either side of straight ahead without breaking the line (0.8 = about 45 degrees; drill books had "right oblique, fire"). */
export const OBLIQUE_FIRE = 0.8;
/** Regiments of one line halt to wait for any of the others marching within this far to either side, not just the man next door. */
export const LINE_REACH = 320;
/** An army may form up at a slant (Epaminondas, Alexander, Frederick), but as one straight line: at most this steep (0.15 = 15 metres in 100). */
export const LINE_SLANT = 0.15;
/** Regiments within this many metres of the middle of the first line are meant to be part of it, so they form up level with it. */
export const LINE_BAND = 80;
/** While they fight, neighbours pull each other straight at up to this many metres a second: a regiment out in front lets the enemy come to it, one left behind presses on. */
export const STRAIGHTEN = 0.5;
/** Pushing the enemy back stops once a regiment is this far ahead of the friends beside it. */
export const PUSH_AHEAD = 15;

// How far past the front line a general lets anyone go. "The front" is the foremost of the two nearest regiments of foot.
/** Foot may go this far past its own front (or up to the enemy's front line)... */
export const PAST_FRONT_FOOT = 40;
/** ...horsemen (and columns sent round the flank) this far past the enemy's front line, enough to hit it from behind... */
export const PAST_FRONT_HORSE = 45;
/** ...or this far when they are out on the wings, fighting the enemy's horse with no foot near. */
export const PAST_FRONT_WING = 150;
/** ...or this far once they have driven the enemy's horse away and the foot is locked in its fight: right round behind the line, to strike it in the back as Hasdrubal did at Cannae... */
export const PAST_FRONT_REAR = 130;
/** ...which takes having no enemy horse still fighting within this many metres. */
export const WING_WON = 260;
/** Nor may fresh enemy foot be standing within this many metres (that is what Caesar's hidden line at Pharsalus was for), and the riders must have at least this much morale left. */
export const FLANK_GUARD = 90;
export const RIDE_ROUND_MORALE = 40;
/** Horse riding round the end of a line of foot keeps this many metres clear of it. */
export const RIDE_ROUND_ROOM = 20;
/** Archers and skirmishers go ahead to open the battle, but once the lines have met they stay this close to their own front. */
export const PAST_FRONT_LIGHT = 10;
/** Men who lose their heads and chase a beaten enemy get this much further before they turn back. */
export const CHASE_EXTRA_FOOT = 25;
export const CHASE_EXTRA_HORSE = 90;
/** Anyone this far beyond the limit, and not fighting, comes back. */
export const TOO_DEEP = 15;
/** How far to each side to look for the enemy's front line. */
export const FRONT_NEAR = 170;

/** Between fights, the whole army takes up a new front once the enemy is this far off the old one (0.7 = 40 degrees). */
export const NEW_FRONT = 0.7;

// ═══════════════════════════════════════════════════════════════════════
// SIZING UP (see situation.ts)
// ═══════════════════════════════════════════════════════════════════════
/** Before a battle a general counts one side as clearly stronger, in men or in cavalry, when it has this many times as much as the other. */
export const CLEARLY_MORE = 1.25;

// ═══════════════════════════════════════════════════════════════════════
// GENERALS' ORDERS (see command.ts)
// ═══════════════════════════════════════════════════════════════════════
/** Armies must form up at least this far from the centre line, and no further back than DEPLOY_BACK. */
export const DEPLOY_FRONT = 130;
export const DEPLOY_BACK = 400;
/** A regiment told to hold still springs forward to meet an enemy this close, so it isn't hit standing still. */
export const COUNTER_CHARGE = 40;
export const COUNTER_CHARGE_HORSE = 90;
/** Horse riding at one enemy doesn't wheel off after another unless he is much handier: the one it has picked looks this much closer than he is. */
export const MIND_MADE_UP = 0.5;
/** An enemy type (or regiment) the general picked out looks this much closer than it is. */
export const PREFERRED_TYPE = 0.25;
export const PREFERRED_REGIMENT = 0.15;
/** "The lines are locked" = this share of the army's foot soldiers' regiments is in hand-to-hand fighting or a firefight. */
export const LOCKED_SHARE = 0.4;
/** A line holding under fire it can't answer goes forward, all of it together, once any of its regiments has lost this share of its men. */
export const STAND_UNDER_FIRE = 0.2;
/** Seconds an ordinary infantry regiment needs to march from its starting place to the middle. Waiting times are measured in this, so they still fit if speeds change. */
export const CROSSING_SECONDS = DEPLOY_DISTANCE / regimentSpeed("infantry", 45);
/** If the main lines still haven't met, or almost nobody has fallen, for this long, one general loses patience and orders everyone forward. */
export const PATIENCE_SECONDS = CROSSING_SECONDS * 1.2;
/** In an attacking army, troops still waiting for their signal after this long join the fight on their own. */
export const WAIT_LIMIT_SECONDS = CROSSING_SECONDS * 3;
/** Once the main lines have been fighting for this long, front-line foot and the cavalry stop waiting for a signal and join in... */
export const COMMIT_SECONDS = 75;
/** ...and the second line is let loose to fill gaps and lengthen the front. Reserves really were held back, often for hours, but seldom for the whole battle. */
export const COMMIT_RESERVE_SECONDS = 180;
/** An army that is defending waits this many times longer. */
export const COMMIT_DEFENDER = 2;
/** When the enemy has less than this share of his men still fighting, everyone joins the final push. */
export const FINISH_THEM = 0.35;
/** Marching orders count as finished if the regiment is still on the road after this many times the normal marching time, plus the grace seconds. */
export const MARCH_PATIENCE = 1.6;
export const MARCH_GRACE_SECONDS = 30;

// ═══════════════════════════════════════════════════════════════════════
// THE RHYTHM OF CLOSE COMBAT (see rhythm.ts)
// Based on the research in "What battle was really like for the troops". Sources agree that men fought in
// bursts with breathers in between; none of them timed it, so the seconds below are informed guesses.
// ═══════════════════════════════════════════════════════════════════════
/** Combat stats for a unit whose data file doesn't give any. */
export const COMBAT_DEFAULTS: Record<UnitType, CombatStats> = {
  infantry: { stamina: 55, aggression: 55, relief: 40, grit: 50 },
  spear: { stamina: 60, aggression: 40, relief: 20, grit: 55 },
  line: { stamina: 55, aggression: 50, relief: 55, grit: 50 },
  cavalry: { stamina: 50, aggression: 65, relief: 40, grit: 50 },
  archer: { stamina: 50, aggression: 20, relief: 30, grit: 35 },
  skirmisher: { stamina: 60, aggression: 35, relief: 40, grit: 35 },
  elephant: { stamina: 45, aggression: 60, relief: 0, grit: 40 },
  artillery: { stamina: 60, aggression: 10, relief: 20, grit: 60 },
};
/** How long two lines trade blows before drawing apart: 15 to 45 seconds, less when tired. Fiery troops keep at it longer. */
export function clashSeconds(aggression: number, tired: number): number {
  return (15 + aggression * 0.3) * (1 - 0.5 * tired);
}
/** How long they stand off getting their breath back: 25 to 60 seconds, up to twice that when worn out. Pike blocks press on sooner. */
export function lullSeconds(aggression: number, tired: number, steady: boolean): number {
  return (60 - aggression * 0.35) * (1 + tired) * (steady ? 0.45 : 1);
}
/** How far apart the lines stand during a breather, in metres. Two pike or shield-wall blocks barely separate. */
export const LULL_GAP = 11;
export const LULL_GAP_STEADY = 4;
/** They step back and forth at this share of marching speed. */
export const SHUFFLE_PACE = 0.6;
/** During a stand-off a few javelins and stones still fly: killing drops to this share. */
export const STANDOFF_KILLING = 0.08;
/** The side that came off worse in a clash loses up to this much morale. The side that did better cheers up a little. */
export const BOUT_MORALE = 3.5;
export const BOUT_CHEER = 1;
/** Luck in who seems to have won a clash (0.12 = it can hide a fairly clear difference). */
export const BOUT_LUCK = 0.12;
/** Simply being in a clash wears at the nerves: morale lost per second, more when tired... */
export const STRAIN_PER_SEC = 0.03;
/** ...and this many times more for musket troops, who hardly ever stood a hand-to-hand fight for long. */
export const BAYONET_STRAIN = 5;

/** Seconds of solid clashing before a regiment is spent: 180 for the feeblest, about 700 for the fittest. Rear ranks taking a turn stretches it. */
export function clashStamina(stamina: number, relief: number): number {
  return (180 + stamina * 5) * (0.75 + relief / 200);
}
/** Horses blow quickly in a mounted fight: they tire this many times faster. */
export const HORSE_TIRES = 1.2;
/** Seconds to go from fresh to spent when running, marching, or loading and firing. */
export const RUN_STAMINA = 500;
export const MARCH_STAMINA = 5000;
export const SHOOT_STAMINA = 2400;
/** Seconds to get from spent back to fresh: standing off from the enemy, or properly out of the fight. */
export const BREATHER_RECOVERY = 900;
export const REST_RECOVERY = 600;
/** A spent regiment hits this much softer and is this much easier to hurt (0.4 = 40%). */
export const TIRED_COST = 0.4;
/** Fiery troops start with up to +25% and end, spent, with up to -25%. Livy on the Gauls: more than men at first, less than women at the end. */
export const RUSH = 0.5;
/** Tired men's spirits can't recover as far: up to this many points less. Lost men lower the ceiling too (points per 100% lost). */
export const TIRED_MORALE = 35;
export const LOSS_MORALE_CEILING = 90;
/** Grit: how hard losses and setbacks hit morale. Grit 50 = normal, 100 = 0.6 times, 0 = 1.4 times. */
export function shakenBy(grit: number): number {
  return 1.4 - grit * 0.008;
}
/** The general's voice carries less in the middle of the fighting: he restores morale at this share of the usual rate. */
export const RALLY_IN_MELEE = 0.15;

/** Relief: both regiments need at least this much training in it to swap places in the middle of a battle. */
export const RELIEF_MIN = 45;
/** They look for relief once this tired, or once this share of the men is down. */
export const RELIEF_TIRED = 0.35;
export const RELIEF_LOSSES = 0.12;
/** The fresh regiment must be this close behind. */
export const RELIEF_REACH = 120;
/** Swapping takes at least this many seconds. */
export const RELIEF_SECONDS = 20;
/** A rested regiment is ready to fight again below this tiredness. */
export const RESTED = 0.12;

/** Horsemen who can't break a line of foot at the first shock pull out after this many seconds... */
export const BREAK_OFF_SECONDS = 20;
/** Archers and skirmishers caught by formed foot get away from it after this many seconds, as long as their own foot is there to take over. */
export const LIGHT_SLIP_SECONDS = 12;
/** Both then go back this far, and horsemen take this long to rally before they come again. */
export const BREAK_OFF_DISTANCE = 110;
export const RALLY_SECONDS = 25;

/** Running men are cut down this many times faster than men who stand and fight. This is where most of the dying happened. */
export const PURSUIT_KILLING = 6;
/** But a man only has so much of it in him: however long the chase, a regiment never cuts down more runaways than this many for each of its men, and slows down as it gets near. */
export const RUNAWAYS_EACH = 1.2;
/** Not by musket troops, though: they stopped to reload and dress their ranks and let the enemy run, so beaten armies of the 1700s and 1800s lost far fewer men. */
export const PURSUIT_KILLING_LINE = 0.8;
/** Bayonets frightened far more men than they stabbed: under 1 in 100 wounds treated in the American Civil War came from one. Musket troops kill at this share of the usual rate hand to hand. */
export const BAYONET_KILLING = 0.4;
/** How many of the men put out of action are dead or dying rather than wounded. Fox counts 1 in 3.5 for Civil War gunfire. */
export const DEAD_SHARE = { melee: 0.33, missile: 0.25, gun: 0.28, pursuit: 0.85, heat: 0.35 };

/** Dead per 10 by 10 metre patch before the ground counts as carpeted. */
export const BODIES_THICK = 15;
/** Crossing carpeted ground: this much slower, and this much disorder per second for troops with no cohesion at all. */
export const BODIES_SLOW = 0.35;
export const BODIES_DISORDER = 0.05;

/** When less than this share of an army is still in the fight, and the enemy has clearly more left, the rest leave too... */
export const COLLAPSE_SHARE = 0.4;
/** ...clearly more = this many times the share. */
export const COLLAPSE_EDGE = 1.3;
/** The winners chase the beaten army for this many seconds before the battle is called. */
export const CHASE_SECONDS = 180;

// ═══════════════════════════════════════════════════════════════════════
// WEATHER AND DAYLIGHT (see weather.ts)
// ═══════════════════════════════════════════════════════════════════════
/** A battle here is a shortened version of the real thing: one minute stands for this many minutes of the day. */
export const DAY_SCALE = 12;
/** The light starts to go at this hour, and it is too dark to fight at the next. */
export const DUSK_HOUR = 18.75;
export const DARK_HOUR = 20.25;
/** When battles open: between these hours. */
export const START_HOURS = { morning: [7, 10], noon: [11.5, 13.5], evening: [15.5, 16.5] } as const;
/** Morning fog takes this many hours to burn off. */
export const FOG_LIFTS_HOURS = 3;

/** How much faster men tire. Heat is the killer: at Monmouth it brought down almost as many British soldiers as the shooting did. */
export const WEATHER_TIRES = { clear: 1, heat: 1.6, rain: 1.1, mud: 1.35, fog: 1 };
/** Marching speed in bad going, as a share of normal. Anything not listed is not slowed. Wheels and hooves suffer most. */
export const WEATHER_SPEED: Record<string, Partial<Record<UnitType, number>>> = {
  rain: { infantry: 0.92, spear: 0.9, line: 0.92, cavalry: 0.88, archer: 0.95, skirmisher: 0.95, elephant: 0.95, artillery: 0.8 },
  mud: { infantry: 0.75, spear: 0.7, line: 0.75, cavalry: 0.65, archer: 0.82, skirmisher: 0.85, elephant: 0.75, artillery: 0.45 },
};
/** Share of its usual shock that a charge keeps. Nobody gallops through deep mud. */
export const WEATHER_CHARGE = { clear: 1, heat: 1, rain: 0.85, mud: 0.5, fog: 1 };
/** Share of normal shooting. Rain soaks bowstrings and the open priming of flintlock muskets; cannonballs don't bounce on in mud. */
export const WEATHER_SHOOTING: Record<string, Partial<Record<"bow" | "musket" | "rifle" | "cannon", number>>> = {
  clear: {}, heat: {}, fog: {}, rain: { bow: 0.7, musket: 0.5, rifle: 0.8, cannon: 0.75 }, mud: { cannon: 0.65 },
};
/** Aim at the very last of the light, as a share of normal. */
export const DUSK_AIM = 0.4;
/** In fierce heat, exhausted men collapse: this share of a regiment per second once it is more tired than the second number. */
export const HEAT_COLLAPSE = 0.00004;
export const HEAT_COLLAPSE_TIRED = 0.5;

// ═══════════════════════════════════════════════════════════════════════
// LINE OF SIGHT (see sight.ts)
// ═══════════════════════════════════════════════════════════════════════
/** How far away a regiment can be made out on open ground: on a clear day, in rain, and in thick fog. */
export const CLEAR_SIGHT = 1000;
export const RAIN_SIGHT = 500;
export const FOG_SIGHT = 110;
/** At nightfall, sight shrinks to this share. */
export const NIGHT_SIGHT = 0.12;
/** Troops standing quietly in a wood are only spotted from this close. */
export const WOOD_HIDES = 80;
/** Anything this close is always noticed. */
export const ALWAYS_SEEN = 45;
/** Thick gun smoke takes up to this share off how far the men behind it can see... */
export const SMOKE_HIDES = 0.65;
/** ...but the flash of a volley can be seen from here even through trees and fog, for this many seconds. */
export const FLASH_SEEN = 260;
export const FLASH_SECONDS = 15;
/** A man's eyes (and his banner) are this high above the ground, for looking over rises. */
export const EYE_HEIGHT = 3;
/** Everyone looks round this often, in seconds. */
export const LOOK_EVERY = 2;
/** Regiments this close to each other share what they see. */
export const WORD_PASSES = 220;
/** News needs this many seconds to reach the general. */
export const REPORT_SECONDS = 20;
/** A regiment that had less than this many seconds to get ready was surprised. */
export const SURPRISE_SECONDS = 15;
/** Being hit by an enemy nobody knew was there costs this much morale. */
export const AMBUSH_MORALE = 9;

// ═══════════════════════════════════════════════════════════════════════
// THE GENERAL'S EYE: riders and changes of plan (see command.ts and staff.ts)
// ═══════════════════════════════════════════════════════════════════════
/** A mounted messenger covers this many metres a second. */
export const RIDER_SPEED = 6;
/** Deciding, writing and finding the right colonel takes this many seconds, and up to this many more for a poor tactician. */
export const ORDER_SECONDS = 10;
export const ORDER_FUMBLE = 30;
/** Regiments this close to the general hear the trumpet instead. */
export const VOICE = 110;
/** With the general dead or gone, his deputy takes over: orders are this many seconds slower, and he has this tactics score. */
export const DEPUTY_SECONDS = 45;
export const DEPUTY_TACTICS = 50;
/** The general takes his first good look after this many seconds, then again about this often (a poor tactician up to twice as long). */
export const FIRST_LOOK = 40;
export const LOOK_SECONDS = 22;
/** A regiment given a new order is left to carry it out for this many seconds. */
export const LEAVE_ALONE = 120;
/** Reserves are sent to trouble at most this far away. */
export const RESERVE_REACH = 380;
/** An enemy this close to the side or back of a busy regiment is an alarm. */
export const FLANK_ALARM = 220;
/** A regiment in a fight with less morale than this needs help. */
export const SHAKY = 28;
/** A broken regiment is worth reacting to for this many seconds. */
export const GAP_NEWS_SECONDS = 90;

// ═══════════════════════════════════════════════════════════════════════
// SURROUNDED (see surround.ts)
// ═══════════════════════════════════════════════════════════════════════
/** Foot attacked from two directions at once is packed too tightly to use its weapons: it hits with only this share of its strength. */
export const HEMMED_IN = 0.7;
/** Foot in the fight that hears an enemy charging or fighting behind it, within this many metres, loses this much morale a second even before he reaches it. */
export const HEARD_BEHIND = 110;
export const CUT_OFF_MORALE = 0.12;

// ═══════════════════════════════════════════════════════════════════════
// BREAKING OFF (see retreat.ts)
// ═══════════════════════════════════════════════════════════════════════
/** Each general weighs up the battle this often, in seconds, and must feel the same way this many times running before he quits. */
export const WEIGH_EVERY = 15;
export const DOUBTS = 3;
/** When a general gives up: he has lost more than this share of his men, and thinks he holds less than this share of the strength left on the field. */
export const STAND = { careful: { losses: 0.07, odds: 0.43 }, normal: { losses: 0.12, odds: 0.34 }, stubborn: { losses: 0.22, odds: 0.26 } };
/** The more men he has lost, the less it takes to send him home: for every 10% of his army lost beyond the share above, he wants this much more than that share of the strength left (0.6 = 6 points in 100). */
export const LOSSES_WEIGH = 0.6;
/** Nobody calls it a stalemate if an enemy regiment has broken in the last this many seconds. */
export const GETTING_SOMEWHERE = 300;
/** He misjudges the enemy's strength by up to about this share (a good tactician much less). */
export const MISJUDGE = 0.4;
/** Worn out and getting nowhere: after this many seconds of fighting, with the men this tired, and his share of the strength no better than this, he calls it off. */
export const STALEMATE_SECONDS = 720;
export const SPENT = 0.33;
export const STUCK_ODDS = 0.54;
/** He stays put while his share of losses is below this much of the enemy's. */
export const TRADING_WELL = 0.8;
/** Troops in contact cover the others for this many seconds before slipping away themselves. */
export const REAR_GUARD_SECONDS = 45;
/** Turning your back on an enemy costs morale and order. Much worse at sword's length than across a field of musket smoke. */
export const SLIP_MORALE = 4;
export const SLIP_MORALE_MELEE = 11;
export const SLIP_DISORDER = 0.4;
/** Marching pace in retreat (1 = normal). */
export const RETREAT_PACE = 1.35;
/** Foot soldiers let a retreating enemy go once he is this far off. Horsemen keep after him. */
export const LET_GO = 30;
/** The retreating army has got away once nobody is within this distance for this many seconds. */
export const CLEAR_AWAY = 170;
export const CLEAR_SECONDS = 30;
/** However it goes, the battle is over this many seconds after the retreat began. */
export const RETREAT_LASTS = 480;
/** An army that leaves the field has lost, unless it left because nobody was winning, with light losses and at most this many times the enemy's. Then it is a draw. */
export const EVEN_LOSSES = 1.3;
export const LIGHT_LOSSES = 0.16;

// ═══════════════════════════════════════════════════════════════════════
// RALLYING (see rally.ts)
// ═══════════════════════════════════════════════════════════════════════
/** Broken men run for at least this many seconds before anyone can stop them, and only if no enemy is within this distance. */
export const RUN_AT_LEAST = 25;
export const RALLY_SAFE = 130;
/** Chance per second of stopping an average regiment under an average general. Twice this if the general is within the next distance. */
export const RALLY_CHANCE = 0.006;
export const RALLY_GENERAL = 250;
/** Too few left (this share of the starting men) and there is nothing to rally. */
export const RALLY_MIN_MEN = 0.4;
/** The toughest troops, with at least this much grit, can be rallied twice. Everyone else once. */
export const RALLY_TWICE_GRIT = 80;
/** Seconds to sort the crowd into ranks again (steady troops are quicker). */
export const RALLY_FORM_SECONDS = 75;
/** Their morale when they come back, and how much lower than before it can ever climb again. */
export const RALLIED_MORALE = 38;
export const RALLIED_CEILING = 20;

// ═══════════════════════════════════════════════════════════════════════
// SUPPLY (see supply.ts)
// ═══════════════════════════════════════════════════════════════════════
/** The camp stands this far in from the army's own edge of the field. */
export const CAMP_EDGE = 28;
/** Spare ammunition in camp: this many extra full loads per shooting regiment. */
export const SPARE_LOADS = 0.75;
/** A regiment sends back for more once it is down to this share of a full load, and each delivery brings this share. */
export const AMMO_LOW = 0.3;
export const WAGON_LOAD = 0.5;
/** Seconds to load up, then the wagon's speed in metres a second. */
export const WAGON_LOADING = 40;
export const WAGON_SPEED = 1.8;
/** Men who are nearly out fire this many times more slowly to make it last. */
export const SAVING_SHOTS = 1.6;

// ═══════════════════════════════════════════════════════════════════════
// OUT OF HAND (see pursuit.ts)
// ═══════════════════════════════════════════════════════════════════════
/** Chance that a typical regiment runs wild after an enemy it has just broken. Fiery and loosely ordered troops more, steady ones less. */
export const CHASE_HORSE = 0.55;
export const CHASE_FOOT = 0.15;
/** How long before they stop, in seconds. */
export const CHASE_LASTS_HORSE = 100;
export const CHASE_LASTS_FOOT = 35;
/** They come back this disordered (1 = a crowd). */
export const CHASE_DISORDER = 0.7;
/** A fresh enemy this close brings them to their senses. */
export const SOBER_DISTANCE = 55;
/** The enemy camp tempts anyone chasing within this distance: chance per second of heading for it. */
export const CAMP_TEMPTS = 340;
export const LOOT_CHANCE = 0.1;
export const CAMP_SIZE = 40;
/** Looters are lost to their general for this many seconds, and the army that loses its camp loses heart. */
export const LOOT_SECONDS = 150;
export const CAMP_LOST_MORALE = 5;

// ═══════════════════════════════════════════════════════════════════════
// WALLS AND TRENCHES (see field.ts)
// ═══════════════════════════════════════════════════════════════════════
/** Share of shots that still get through to men behind each kind. */
export const WALL_COVER = { stone: 0.45, fence: 0.75, trench: 0.35 };
/** Men attacking someone behind it hit this much softer, and their charge counts for nothing. */
export const WALL_ATTACK = { stone: 0.7, fence: 0.85, trench: 0.6 };
/** Speed while climbing over: foot soldiers, then anything on hooves or wheels. */
export const WALL_SPEED_FOOT = { stone: 0.45, fence: 0.6, trench: 0.4 };
export const WALL_SPEED_HORSE = { stone: 0.25, fence: 0.45, trench: 0.15 };
/** Ranks get muddled while climbing over: this much disorder a second. */
export const WALL_DISORDER = 0.06;
/** Men count as behind it when their front rank is within this distance. */
export const WALL_CLOSE = 12;
/** Men behind a wall shoot this far to either side without turning the whole line (0.8 is about 45 degrees). */
export const WALL_OBLIQUE = 0.8;
/** Seconds of standing still before a wall shelters them. */
export const WALL_SETTLE = 3;
/** Troops told to hold a place this near a wall line up behind it instead. */
export const WALL_SNAP = 60;
/** Only stretches facing the enemy will do: a wall may slant this much (0.35 is about 20 degrees) before lining up on it would break the army's line. */
export const WALL_SLANT = 0.35;
/** A defending general plans his whole line around a wall or trench at least this long. */
export const WALL_WORTH = 120;

/**
 * The luck of the day. Nobody knows beforehand how an army slept, ate or felt that morning, so each battle rolls it:
 * the whole army fights up to this much better or worse than usual, and each regiment has its own good or bad day on top.
 * This is why the favourite doesn't win every time.
 */
export const ARMY_DAY = 0.12;
export const REGIMENT_DAY = 0.12;
/** A good or bad day also moves starting morale by this many points per 10%. */
export const DAY_MORALE = 5;

// ═══════════════════════════════════════════════════════════════════════
// HISTORY LAB (see lab.ts and train.ts)
// How simulated battles are marked against the real ones, and how generals are trained. None of this changes a battle.
// ═══════════════════════════════════════════════════════════════════════
/** A battle's mark out of 100: this much for the right winner, for believable losses, and for what the sources say happened. */
export const LAB_BATTLE = { winner: 0.35, losses: 0.25, facts: 0.4 };
/** Losses inside the recorded range get full marks. Being this far outside it (0.15 = 15% of the army) gets none. */
export const LAB_LOSS_SLACK = 0.15;
/**
 * How like the real man a plan is: where his regiments form up, where they go in from, when they go in,
 * and whether he attacks or defends. The real orders are the answer sheet.
 */
export const LAB_PLAN = { start: 0.25, place: 0.25, timing: 0.35, posture: 0.15 };
/** A regiment this many metres from its real place gets no marks for place. */
export const LAB_FAR = 350;
/**
 * A general's mark: mostly how like his real orders his own are, and only partly how the battle came out.
 * If results counted for more, training would teach him tricks that cover up mistakes in the simulator.
 */
export const LAB_GENERAL = { plan: 0.7, battle: 0.3 };
/** Struck from the side or behind for at least this many seconds in all counts as having been taken in the flank. */
export const LAB_FLANK_SECONDS = 15;
/** Training changes a habit only if it gains at least this many points out of 100. Small gains are luck, not learning. */
export const LAB_WORTHWHILE = 1;
/** Swapping his whole way of fighting for another needs a gain this big. With a few battles to go on, it is usually a coincidence. */
export const LAB_NEW_PLAN = 8;
/** Training fights real battles with this many of the most promising sets of habits. */
export const LAB_FINALISTS = 5;

// ═══════════════════════════════════════════════════════════════════════
// REAL BATTLEFIELDS (see field.ts and data/maps)
// ═══════════════════════════════════════════════════════════════════════
/** Marching speed in a marsh, as a share of normal. Horses, elephants and guns sink. */
export const MARSH_SPEED: Record<UnitType, number> = { infantry: 0.55, spear: 0.5, line: 0.5, cavalry: 0.35, archer: 0.65, skirmisher: 0.75, elephant: 0.35, artillery: 0.2 };
/** How hard troops hit while standing in a marsh. Nobody can charge or keep a tidy line in one. */
export const MARSH_ATTACK: Record<UnitType, number> = { infantry: 0.85, spear: 0.7, line: 0.8, cavalry: 0.5, archer: 0.9, skirmisher: 1, elephant: 0.6, artillery: 0.7 };
/** Marching speed between houses and garden walls. */
export const VILLAGE_SPEED: Record<UnitType, number> = { infantry: 0.75, spear: 0.55, line: 0.7, cavalry: 0.5, archer: 0.8, skirmisher: 0.9, elephant: 0.45, artillery: 0.5 };
/** Attacking troops who hold a village is this much less effective, and houses stop this share of missiles (0.45 = a bit under half get through). */
export const VILLAGE_DEFENCE = 0.75;
export const VILLAGE_COVER = 0.45;
/** Everyone has to squeeze over a bridge, but at least their feet stay dry. */
export const BRIDGE_SPEED = 0.65;
export const BRIDGE_HALF_WIDTH = 14;

// ═══════════════════════════════════════════════════════════════════════
// COVER IN GUN DUELS (src/sim/cover)
// Nobody has exact figures for most of this, so unless a line says otherwise it is an informed guess.
// ═══════════════════════════════════════════════════════════════════════
export const DUEL_COVER = {
  /** The fight moves forward in steps of this many seconds (finer than a sword duel, because ducking is quick). */
  TICK: 0.125,

  // ── What the cover is ──
  /** Radius in metres. Low = a log or broken wall, about a metre high. Tall = a tree or pillar. */
  LOW_RADIUS: 0.85,
  TALL_RADIUS: 0.4,
  /** Share of pieces that are tall, and share that are wood (the rest are stone). */
  TALL_SHARE: 0.45,
  WOOD_SHARE: 0.5,
  /** Duels that start closer than this (metres) have no room for cover. */
  MIN_DISTANCE: 9,
  /** A modern rifle bullet gets through wood this often, and then does this share of its damage. Lead balls and pistols never do. */
  THROUGH_WOOD: 0.3,
  THROUGH_WOOD_DAMAGE: 0.5,
  /** Weapons with at least this much armour-piercing count as "a modern rifle" if they fire cartridges. */
  THROUGH_WOOD_PIERCING: 85,

  // ── The body as a target. Each part's share of a standing man's front, adding up to 1. ──
  BODY: { head: 0.1, torso: 0.45, arms: 0.17, legs: 0.28 },
  /** How much of each part shows (0 = hidden, 1 = all of it)... */
  SHOWS: {
    /** ...firing over low cover */
    overLow: { head: 1, torso: 0.35, arms: 0.8, legs: 0 },
    /** ...leaning round tall cover */
    roundTall: { head: 0.8, torso: 0.3, arms: 0.6, legs: 0.2 },
    /** ...crouching in the open */
    crouched: { head: 1, torso: 0.8, arms: 0.8, legs: 0.5 },
    /** ...standing, with something low between him and the shooter. */
    farLow: { head: 1, torso: 0.8, arms: 1, legs: 0.2 },
  },
  /** Damage by where it lands, times the normal bullet damage. A torso hit can also strike the heart or lungs (GUN_VITAL_CHANCE). */
  HURTS: { head: 2.6, torso: 1, arms: 0.4, legs: 0.5 },
  /** After an arm wound his aim is this good, and after a leg wound he runs this fast. */
  ARM_WOUND: 0.65,
  LEG_WOUND: 0.55,

  // ── Shooting ──
  /** Resting the gun on something solid steadies it. */
  RESTED: 1.15,
  /** A man running across is this much harder to hit (one running straight at the gun: GUN_CHARGED_ACCURACY), and a running man's own shots this much worse. */
  AT_A_RUNNER: 0.55,
  ON_THE_RUN: 0.3,
  /** While the enemy has a loaded gun or an arrow ready, nobody aims as well as on the range. */
  SHOT_AT: 0.7,
  /** A shot fired before the aim is steady. */
  SNAP: 0.5,
  /** With this many shots still in the gun he needn't make each one count, so he aims for only this share of the time. */
  PLENTY: 3,
  PLENTY_AIM: 0.65,
  /** ...and he keeps shooting at the cover the enemy ducked behind, about this often a second, for this many seconds. */
  KEEP_HIM_DOWN: 0.4,
  KEEP_HIM_DOWN_FOR: 6,
  /** A man who has saved his only shot for one with no gun takes it carefully: this much better. He waits until this much of the man shows. */
  SAVED_SHOT: 1.35,
  GOOD_MARK: 0.6,
  /** Seconds to rise or lean out, and to notice an enemy who isn't where he was expected. */
  RISE: 0.35,
  FIND_AGAIN: [0.5, 1.4] as [number, number],

  // ── Keeping heads down: 0 = calm, 1 = face in the dirt ──
  /** A near miss adds this much, a hit this much. Trained men take it better. */
  PIN_NEAR: 0.24,
  PIN_HIT: 0.45,
  /** Each further round of a burst adds this share again. */
  PIN_BURST: 0.3,
  /** A bullet striking the cover in front of him counts for this share of a near miss. */
  PIN_ON_COVER: 0.6,
  /** It wears off by this much a second. */
  PIN_FADES: 0.13,
  /** Above the first he stays down. Below the second he dares to look again. */
  PIN_STOPS: 0.6,
  PIN_RESUMES: 0.32,
  /** A fully frightened man's aim is this much worse. */
  PIN_AIM: 0.5,

  // ── Moving ──
  /** A dash is this much faster than a jog. A leg wound and tiredness slow it. */
  DASH: 1.35,
  /** A spy or scout (`sneaks` in his file) creeps from cover to cover instead of running upright. Everything aimed at him meanwhile hits this much less often: 0.6 = four in ten that would have hit him miss. */
  CREEPING: 0.6,
  /** Speed (metres a second) while shuffling round behind his cover. */
  SHUFFLE: 1.6,
  /** With his hands full of cartridge and ramrod he shuffles at this share of that, so he can be caught from the side. */
  SHUFFLE_LOADING: 0.3,
  /** He hears running feet this close, even with his head down. */
  HEARS: 7,

  // ── Choices ──
  /** Chance that an average man shoots first, from where he stands, before running for cover. */
  SHOOT_FIRST: 0.25,
  /** Seconds he keeps his head down between shots, from boldest to most careful. */
  STAY_DOWN: [0.5, 2.6] as [number, number],
  /** Seconds he waits behind his cover for a mark to show before ducking again. */
  WATCH: [1.2, 3.5] as [number, number],
  /** Seconds without anyone being hit before he tries somewhere else, from boldest to most careful. */
  FED_UP: [5, 16] as [number, number],
  /** Nobody can stand it for ever: after the first figure (seconds) everyone grows bolder, and by the second even careful men are reckless. */
  RESTLESS: [40, 85] as [number, number],
  /** While the enemy is loading he thinks this often (seconds) about going for him. */
  ASK_AGAIN: 5,
  /** Knowing the enemy's gun is empty, a careful man goes for him this often, and a reckless one always. */
  PRESS: 0.6,
  /** Once behind cover he stays at least this long before he leaves it again (seconds, from boldest to most careful). */
  SETTLE: [1.5, 3.5] as [number, number],
  /** He only leaves good cover for a clearly better place. A place is worth one point for every metre it brings him nearer (as far as his weapon needs), and up to SIDE_VIEW points for a view round the side of the enemy's cover. It has to be worth this many points... */
  WORTH_MOVING: 2,
  SIDE_VIEW: 4,
  /** ...after taking off this many for every metre he has to run in the open. */
  RUN_COST: 0.25,
  /** He never runs to cover this close to the enemy, or passes him as near as this on the way (metres)... */
  TOO_NEAR: 5,
  /** ...and never goes further round him than this in one run (radians; 1.3 is about a fifth of a full circle), so the two don't swap sides. */
  TOO_FAR_ROUND: 1.3,
  /** Longest dash he will risk, in metres. */
  LONGEST_DASH: 13,
  /** A man without a gun stops creeping up and charges from this close (metres). */
  CHARGE_FROM: 9,
  /** With the enemy's gun empty, he runs round to about this many metres from him, where the cover no longer helps. */
  SURE_SHOT: 7,
  /** Coming round the side, he stops and shoots as soon as he can see him from this close. */
  STOP_AND_SHOOT: 12,
};

/**
 * What stands about on each of the twelve bigger maps, and how much of it. Every number is how many of that thing EACH side
 * gets: the ground is laid out the same for both, turned half round, so neither has the better end. (The other maps get a
 * few pieces at random, see layCover.) What each thing is made of is in src/sim/cover/things.ts.
 * Groups: "burntHouse" is three stumps of wall and a chimney, "trench" four lengths of trench wall in a row, "wireLine" three
 * trestles of barbed wire, "village" a cottage with a garden wall and barrels at its corners, "fieldWall" the one short stone
 * wall across the middle (there is only ever one of it, shared by both).
 */
export const MAP_COVER = {
  // Open: nothing to hide behind.
  ice: {},
  steppe: {},
  // Mostly open, with one short stone wall.
  harvest: { fieldWall: 1 },
  // Light: about six pieces.
  heath: { boulder: 2, stone: 1 },
  beach: { palm: 1, boulder: 1, crates: 1 },
  canyon: { boulder: 2, tree: 1 },
  castle: { wall: 2, leafy: 1 },
  // Medium: ten to twelve.
  bamboo: { boulder: 2, bamboo: 2, leafy: 1 },
  wall: { wall: 3, stone: 1, boulder: 1, leafy: 1 },
  poppies: { village: 1, hay: 1, leafy: 1, logs: 1 },
  // Heavy: 24 on the volcano, 36 on no man's land, which is bigger.
  lava: { burntHouse: 2, boulder: 2, charred: 2 },
  noman: { trench: 1, wireLine: 2, breastwork: 3, crates: 2, stump: 3 },
} as const;

/** Gun duels in a town, from house to house. Everything in DUEL_COVER counts here too (see src/sim/town). */
export const DUEL_TOWN = {
  /** Having lost sight of the enemy for this many seconds, he hears where he is... */
  LISTEN: 4,
  /** ...give or take this share of the distance between them. */
  ROUGHLY: 0.18,
  /** Not having seen the enemy for this many seconds, he goes looking for him sooner: his patience shrinks to this share of the usual. */
  UNSEEN: 3,
  GO_LOOKING: 0.4,
  /** Over a window sill or a yard wall he sees out, and it hides him, when he is this close to it (metres). */
  AT_THE_SILL: 1.25,
  // ── What makes one place better than another, in metres he would run further for it ──
  /** He couldn't shoot at the enemy from there. */
  BLIND: 7,
  /** It is inside a house, with walls all round him. */
  INDOORS: 2.5,
  /** The whole way there is in the enemy's sight. */
  IN_SIGHT: 6,
  /** Creeping up on an enemy's side he keeps between these distances of him (metres). */
  FLANK_FROM: [3, 13] as [number, number],
};

/** Squad duels: up to five fighters a side who fight as a team (see src/sim/squad). Hitting and hurting use the same numbers as a duel. */
export const SQUAD = {
  MAX_TEAM: 5,
  /** The fight moves forward in steps of this many seconds, and is a draw if it isn't settled after this long. */
  TICK: 0.125,
  MAX_SECONDS: 180,

  // ── Distances (metres) ──
  /** One step and a blow: how far a sword and a spear reach here. Closer than CLINCH a spear is clumsy. */
  BLADE_REACH: 2.2,
  SPEAR_REACH: 3.4,
  CLINCH: 1.3,
  /** Where he likes to stand between blows: with a blade, and with a spear. */
  BLADE_STANCE: 1.8,
  SPEAR_STANCE: 2.8,
  /** After his own blow he steps back this much further until he is nearly ready again. */
  STEP_BACK: 0.55,
  /** Nobody stands closer to a friend, or to an enemy, than this. */
  ROOM_FRIEND: 1.15,
  ROOM_FOE: 1.25,
  /** ...and they step round the fallen, this far from the middle of a body. */
  ROOM_FALLEN: 0.9,
  /** The ground they fight on: this far to either side of the middle (further on a bigger map, see spreadOut), and this far beyond where they started. */
  HALF_WIDTH: 7.5,
  BEHIND_START: 3,

  // ── The line ──
  /** Side by side in the front rank, and how far the second rank and the archers stand behind it. */
  FILE: 1.7,
  SECOND_RANK: 1.7,
  SHOOTERS_BACK: 4.5,
  /** Once an enemy is this close the line breaks up and every man picks his fight. */
  CONTACT: 7,
  /** A team with clearly more to shoot (this many times the other's) stands still and lets the enemy come. */
  STAND_AND_SHOOT: 1.2,
  /** Men waiting for each other walk at this share of the slowest man's jog. */
  MARCH: 0.85,

  // ── Being outnumbered ──
  /** He can guard only the way he is facing. His defence against a blow from the side, and from behind, is this share of the usual. */
  FROM_SIDE: 0.75,
  FROM_BEHIND: 0.35,
  /** How far round counts as the side, and as behind (radians from straight ahead). */
  SIDE: 1.05,
  BEHIND: 2.1,
  /** Every further enemy within reach of him takes his mind off the one in front: his defence times this, for each. */
  DISTRACTED: 0.95,
  /** Two or three men striking at one have to mind each other's blades: their skill times this, for each other man (two at most). */
  IN_EACH_OTHERS_WAY: 0.7,
  /** Some days a man is at his best and some days he isn't: his skill is up to this share better or worse than usual, mostly much less. */
  FORM: 0.5,
  /** Radians a second he can turn to face somebody else. */
  TURN: 5,
  /** Being hit puts him off his stroke for this long (seconds), and a critical hit for this long. */
  STAGGER: 0.2,
  STAGGER_CRIT: 0.7,
  /** With two or more on him and no friend close by, he gives ground at this share of his jog, so that they come at him one behind the other. */
  GIVE_GROUND: 0.75,

  // ── Choosing whom to fight, in metres he would walk further for it ──
  /** A friend is already on that enemy (for each friend). Without spare enemies they gang up all the same. */
  TAKEN: 3,
  /** That enemy is about to get at one of our archers or gunmen, or has a badly hurt friend in front of him. */
  RESCUE: 4,
  /** That enemy has his back to him. */
  OPENING: 2,
  /** He sticks with the man he is fighting. */
  STICK: 1.5,
  /** Seconds between two such decisions. */
  RETHINK: [0.5, 1] as [number, number],

  // ── Shooting past friends ──
  /** Arrows in the quiver, and javelins, darts or stones. */
  ARROWS: 10,
  THROWN: 3,
  /** Nobody shoots with a friend this close to the line of the shot (metres). An enemy this close to it is hit instead. */
  LANE: 0.6,
  IN_THE_WAY: 0.4,
  /** A man facing the shooter with a shield up: arrows and javelins hit him this much less often, and bullets, which mostly go through, this much less. */
  SHIELD_ARROWS: 0.5,
  SHIELD_BULLETS: 0.9,
  /** Archers and gunmen draw back behind their friends when an enemy without a friend on him is this close (metres). */
  DRAW_BACK: 8,

  // ── Gunmen working together ──
  /** While a friend runs or loads, a man with a loaded gun keeps his head down for only this share of the usual time, to cover him. */
  COVERING: 0.35,
  /** Men with friends to cover them grow impatient sooner: this share of the time a lone man waits before moving up. */
  BOLDER: 0.6,
  /** Seconds a man without a gun waits behind cover before running on, from boldest to most careful. */
  NEXT_BOUND: [0.6, 2.4] as [number, number],
  /** A gun that takes this long to load (seconds) makes a man think of going in with the bayonet instead... */
  SLOW_TO_LOAD: 6,
  /** ...which an average man does about this often, oftener when the enemy's guns are empty, and only half as often from further away than this (metres). */
  GO_IN: 0.35,
  CHARGE_WITHIN: 25,
  /** Every friend who has already gone in adds this to the chance. */
  FOLLOW: 0.3,
  /** After the first figure (seconds) men grow tired of waiting and go in, and by the second all of them do. */
  RESTLESS: [25, 50] as [number, number],
  /** When nobody has struck or shot for this long (seconds), everybody goes in: a squad duel is to the death. */
  STANDOFF: 20,
};

// ── Team tactics in squad fights ────────────────────────────────────────
/**
 * Three or more men who carry the same kind of thing fight together: shields make a wall, slow guns a firing line, bows shoot
 * together, modern guns cover each other, and men with big weapons charge. Who fits where is worked out in src/data/tactic.ts.
 * The history behind it is in docs/team-tactics.md.
 */
export const TACTICS = {
  /** This many men make a line. It breaks when fewer than LEAST are left. */
  ENOUGH: 3,
  LEAST: 2,
  /**
   * Discipline is the average training of the men in the group: RAW or less is none at all, DRILLED or more is the best. Every time one
   * of them falls, there is this chance that the rest stop fighting as one: the first number without discipline (0.65 = about two times in
   * three), the second with the best (one time in twenty).
   */
  RAW: 40,
  DRILLED: 95,
  SCATTER: [0.65, 0.05] as [number, number],
  /** Metres from one man to the next, and the nearest they are ever pushed together. */
  FILE: { volley: 0.95, shieldwall: 0.9, arrows: 1.25, charge: 1.3 },
  ROOM: 0.8,
  /** Neighbours this close (metres) cover each other. */
  BESIDE: 1.35,
  /** How fast the whole line turns (radians a second; 1.57 is a quarter turn). Slow, so it can be got round. */
  WHEEL: 0.45,
  /** It waits for a man who is further out of place than this (metres). */
  TIDY: 0.8,
  /** A tree or rock in the way: he stands this far from its edge (metres). */
  CLEAR: 0.4,
  /** The other men of the team stand this far out from the end of the line, and this far back (metres). */
  WING: 1.7,
  WING_BACK: 0.8,

  // ── Nobody is a machine ──
  /**
   * How far from perfect the men in a line are. All the numbers below are for a man who is hardly trained; the best trained man is
   * out by only this share of them (0.45 = a bit under half). Where there are two numbers in brackets, the first is for hardly trained men and the second for the best.
   */
  RAGGED: [1, 0.45] as [number, number],
  /** Each drifts this far out of his place and back again: forwards or backwards, and sideways (metres). And he looks this far to the side (radians; 0.2 is about 11 degrees). */
  DRIFTS: [0.34, 0.16] as [number, number],
  LOOKS: 0.24,
  /** With an enemy within reach he is careful: he drifts forwards and backwards, and lags behind, only this share as much. */
  MINDS_HIS_PLACE: 0.2,
  /** When the line starts, stops or turns, each is up to so many seconds behind it. */
  LAGS: 0.55,
  /** The enemy comes within reach: the first blow comes up to so many seconds later. After that the time between his blows is up to this share longer or shorter (0.35 = about a third). The same goes for loading a gun in the ranks. */
  PICKS_HIS_MOMENT: [0.9, 0.5] as [number, number],
  RHYTHM: 0.35,
  /** In a shove the last shield comes up to so many seconds after the first. */
  HEAVES: [0.5, 0.25] as [number, number],
  /** When a charge is called, the last man sets off up to so many seconds after the first; until then he jogs at this share of his pace. */
  SETS_OFF: [0.8, 0.4] as [number, number],
  GETS_GOING: 0.7,

  // ── Shield wall ──
  /** How fast it walks, as a share of its slowest man's jog; DOUBLE when it is shot at; and at most PRESS (metres a second) once it is close. */
  MARCH: 0.57,
  DOUBLE: 0.95,
  PRESS: 1.1,
  /** How fast it gives ground when it is pressed (metres a second). */
  GIVES: 0.35,
  /** Every neighbour makes a man this much harder to hit from the front (0.12 = 12% better defence). */
  COVERED: 0.16,
  /** Two or three men in a line striking at the same enemy get in each other's way less than men in a brawl: skill times this, for each other man. */
  IN_STEP: 0.88,
  /** Arrows and javelins hit a man behind these shields this often, compared with a man in the open. Bullets go through as always. */
  ARROWS: 0.32,
  /** An enemy this close (metres) who stands further round than SIDE (radians from straight ahead) has got round it. After so many seconds of that it falls apart: the first number for undisciplined men, the second for the most disciplined. */
  AT_ITS_SIDE: 2.6,
  SIDE: 1.25,
  TURNED: [1.2, 4.8] as [number, number],
  /** A man with a pistol in a wall or a pack fires it at this distance (metres). */
  PISTOL: 11,
  /** Enemies like to go for the end of a line: they walk this much further for it (metres). They aim for this far round from its front, turning at most so far at a time (radians). */
  END_OF_LINE: 1.5,
  ROUND_THE_END: 1.7,
  SLIPS_ROUND: 0.8,
  /** When the enemy has no more than this share of the line's number left, or nothing has happened for so many seconds, the line lets go and hunts them down. */
  FINISH: 0.5,
  PATIENCE: 14,
  /** The shove of a shield wall: every so many seconds, at enemies this close (metres). It throws them back (metres a second) and off their stroke (seconds). Men in a line of their own feel only a share of it. */
  SHOVE_EVERY: [4.5, 7] as [number, number],
  SHOVE_REACH: 2.7,
  SHOVE_SPEED: 4.2,
  SHOVE_STUNS: 1,
  SHOVE_LINE: 0.45,

  // ── Archers ──
  /** They need at least this long to draw (seconds), wait for the slowest, and all loose within so many seconds (hardly trained men, then the best). */
  DRAWS: 0.3,
  LOOSE_IN: [1.1, 0.6] as [number, number],
  /** Seconds into the fight before the camera films a volley of arrows. (It changes nothing in the fight.) */
  CALLED_AT: 3.5,
  /** Shooting together, at men who can't watch every arrow, each shoots this much better. */
  TOGETHER: 1.35,
  /** With an enemy this close (metres) every man looks after himself. */
  ARROWS_UNTIL: 7,

  // ── Cover fire (modern guns) ──
  /** The halves change places after this many seconds. */
  TURN: 5,
  /** The half that shoots keeps its head down only this share of the usual time, and the half that moves waits only this share before it runs on. */
  KEEPS_UP: 0.6,
  BOUNDS: 0.45,

  // ── Wild charge ──
  /** They come on together until this near (metres), and then run in, for at most so many seconds. */
  RUSH_FROM: 9,
  RUSH_LASTS: 4,
  /** With loaded pistols they stop and fire first, until the enemy is this near. */
  PISTOLS_UNTIL: 5,
  /** The first blow of the run does this many times the damage, puts the man it meets off his stroke (seconds), and counts as so many seconds of being got round for a shield wall. */
  IMPACT: 1.6,
  IMPACT_STUNS: 0.6,
  IMPACT_SPLITS: 1.2,

  // ── Firing line ──
  /** It walks up until the enemy is this near (metres; not against archers, who would like that), and within this share of its guns' reach, at this share of a jog, and takes at most so many seconds to dress its ranks. */
  VOLLEY_AT: 22,
  VOLLEY_REACH: 0.6,
  ADVANCE: 0.7,
  FORMS_IN: 2.5,
  /** If it still isn't within reach after this long (seconds), it gives up and every man fights for himself. */
  STUCK: 25,
  /** Seconds to level the guns. Then it holds its fire until the enemy is this close (metres), unless he can shoot too, or until it has waited this long. */
  AIM: 2.2,
  WHITES_OF_EYES: 15,
  WAITS: 7,
  /** The shots of one volley all fall within this many seconds: hardly trained men, then the best. */
  RIPPLE: [1.5, 0.8] as [number, number],
  /** Every friend who has the same target counts as this many metres when a man picks his. */
  SHARE_OUT: 1.6,
  /** A man in the ranks shoots this well compared with a man on his own who isn't being shot at. */
  ON_COMMAND: 1.2,
  /** The shock: enemies in the open this near (metres) are frightened by every gun that went off, and slow down to this share of their speed for up to so many seconds. */
  SHOCK_REACH: 35,
  SHOCK: 0.1,
  REELS: 2.2,
  REELING: 0.45,
  /** It loads again only if the enemy, coming at this pace (metres a second), can't be there before it is done. After this many volleys, or with an enemy this close, it goes in with the bayonet. */
  THEY_COME: 3,
  VOLLEYS: 2,
  /** Loading to the beat of a drum takes this share of the usual time. */
  LOADS: 0.75,
  TOO_CLOSE: 7,
};

// ── Front: whole divisions on a map ─────────────────────────────────────
/**
 * Front mode moves regiments hour by hour. An attack is a tug of war for one piece of ground: the attacker's weight
 * is set against the defender's weight, and "push" creeps up or down every hour until one of them gives way.
 */
export const FRONT = {
  /**
   * Kilometres an hour a whole regiment really covers, day in, day out, halts and traffic jams included.
   * In order: on a road, across open country, through woods. "truck" is infantry getting a lift behind the lines.
   */
  PACE: { foot: [1.2, 0.95, 0.6], wheels: [5, 2.2, 0.8], tracks: [4.5, 2.8, 0.6], air: [22, 22, 22], truck: [3.6, 1, 0.6] },
  /** Steep country slows everyone: ground that rises and falls by this many metres inside a cell halves the pace. */
  STEEP: 55,
  MARSH: 0.35,
  /** Hours to get over a river with no bridge, on foot and with vehicles: a small one, then a big one like the Meuse. */
  RIVER: { small: [1, 3], big: [6, 14] },
  /** Moving where the enemy is close by takes this many times longer. */
  NEAR_ENEMY: 1.9,
  /** And at night everything moves at this share of its daytime pace. */
  NIGHT_MARCH: 0.7,

  /** What things weigh in a fight. 1,000 rifles weigh 1. A Sherman weighs as much as this many thousand men in open country... */
  TANK: 0.022,
  /** ...and only this share of that in woods or streets. */
  TANK_CLOSE: 0.4,
  /** A gun or howitzer firing for them, shared among the division's units that are fighting. */
  GUN: 0.045,
  /** Weight of shells against men who have dug in deep: this much is lost for each point of dug-in strength. */
  SHELLS_WASTED: 0.3,
  /** Quality 60 counts as normal; every 10 points more or less is worth about 17% of a unit's weight. */
  QUALITY: 60,
  /** A unit with no nerve left still fights with this share of its weight, an exhausted or unsupplied one with these. */
  NO_NERVE: 0.35, EXHAUSTED: 0.55, NO_SUPPLY: 0.35,
  /** Attacking from several sides: this much more for each extra side. */
  FLANKS: 0.15,

  /** What helps a defender. Each is added on top: a wood, a town (per size), a steep slope, a river in front of him, and a full day's digging. */
  WOOD: 0.4, TOWN: 0.18, SLOPE: 0.35, RIVER_LINE: 0.45, DUG: 0.7,
  /** Trenches and minefields built before the battle, for each point of strength. They wear out as ground is fought over. */
  BELT: 0.75,
  /** Hours of quiet to dig in fully. */
  DIG_HOURS: 30,

  /** The attacker needs this much more weight than the defender to gain ground at all. Soldiers say three to one; that is for doing it quickly. */
  NEEDED: 1.25,
  /** How fast the tug of war moves: at twice the weight that is needed, ground changes hands in 1 divided by this many hours. */
  PUSH: 0.16,
  PUSH_MOST: 0.6,
  /** Luck in any one hour. */
  LUCK: 0.12,
  /** At night the fighting drops to this share. */
  NIGHT: 0.35,
  /** A beaten attacker needs this many hours before he can try again. A battle file can ask for more (`regroup`). */
  SPENT_HOURS: 11,
  /** "Hold to the last man" makes a unit give way this much later. */
  STAND: 1.9,

  /** Share of the men in an even fight who are hit each hour, attacking and defending. */
  LOSS_ATTACK: 0.0115, LOSS_DEFEND: 0.022,
  /** And in a quiet hour, simply from being next to the enemy: shelling, patrols, snipers and frostbite. */
  LOSS_CONTACT: 0.0014,
  /** Tanks are knocked out this many times faster than men are hit. */
  LOSS_TANKS: 2,
  /** Better soldiers lose fewer men and cost the enemy more: every 10 points of quality between two sides changes both by this many times. */
  SKILL: 1.35,
  /** Mines, wire and trenches make attacking bloodier: this much more for each point of a belt's strength. */
  BELT_BLOOD: 1.4,
  /** Share of knocked-out tanks the workshops can bring back, and how many hours it takes. */
  REPAIR: 0.45, REPAIR_HOURS: 70,
  /** Nerve lost for each 1% of a unit's men lost, and for being driven back once. */
  NERVE_LOSS: 0.9, NERVE_BEATEN: 6,
  /** Nerve that comes back in a quiet hour. */
  NERVE_REST: 0.35,
  /** Below this a unit breaks and streams to the rear. */
  NERVE_BREAKS: 14,
  BROKEN_HOURS: 30,
  /** With no way out, this share of the men is taken prisoner each time the position falls. */
  TRAPPED: 0.4,
  /** Caught by an attack this many times too strong, a unit is overrun and loses this share of its men as prisoners. */
  OVERRUN: 3.4, OVERRUN_LOSS: 0.25,
  /** That share is for steady troops of nerve 60. Shaky ones give up in greater numbers, up to this share. */
  OVERRUN_MOST: 0.85,
  /** Cut off, under fire and out of hope: up to this share of a unit gives itself up every hour, the most when it has no nerve left. */
  GIVE_UP: 0.03,
  /** Below this share of its men a unit is finished. */
  FINISHED: 0.14,

  /** Tiredness out of 100: for each hour of fighting, of marching, and what a quiet hour gives back. */
  TIRED_FIGHT: 1.7, TIRED_MARCH: 0.7, TIRED_REST: 1.9,

  /** Supply out of 1, which lasts about three days of hard fighting. Used per hour: living, fighting, and driving for units with vehicles. */
  EAT: 0.003, SHOOT: 0.011, DRIVE: 0.013,
  /** What comes up in an hour when the road is short and open, and how many hours of driving from the depot halves it. */
  BRING: 0.032, FAR: 12,
  /** What parachutes can bring a cut-off unit on a clear day. */
  AIRDROP: 0.012,

  /** Help from the air by day: weight added to an attack or defence, and how much it slows enemy columns. */
  AIR: 0.45, AIR_ROADS: 0.9,

  /** How strong an attack must look before a unit starts it: the main effort, an ordinary attack, a probe. */
  DARE: { main: 0.65, normal: 0.85, probe: 1.4 },
  /**
   * Keeping the front in one piece (see docs/how-front-lines-move.md). A unit goes on into enemy ground only while its own side holds
   * this share of the ground around the next step. On a straight front that is about 0.4; a spearhead two or three steps ahead
   * of its neighbours is down to 0.2. So the main effort may lead a little, and everyone else keeps level.
   */
  BACKING: { main: 0.22, normal: 0.3, probe: 0.34 },
  /** With no enemy within three steps to strike its flanks, a unit needs only this part of that share. */
  QUIET: 0.4,
  /** A unit whose side holds less than this share of the ground around it is sticking out, and falls back level with its neighbours. */
  STICKS_OUT: { attack: 0.2, hold: 0.42 },
  /** Enemy troops cut off where our side holds more than this share of the ground around them are behind our line: this many units for each pocket, from within this many steps, turn back to deal with them. */
  LEFT_BEHIND: 0.6,
  MOP_UP: 1,
  MOP_UP_REACH: 4,
  /** When a unit widens a hole: above 0 it prefers empty ground, below 0 it turns on the enemy beside the hole, which rolls up his line. */
  SHOULDER: -0.4,
  /** How strongly troops hold the empty ground 0, 1, 2 and 3 steps from them. Set against whose ground lies around it, which counts from -1 (all theirs) to 1 (all ours). */
  PULL: [0.7, 0.6, 0.25, 0],
  /** How far the balance must tip against a piece of empty ground before it changes hands. Higher makes a rougher line. */
  GIVES_WAY: 0.15,
  /** How many steps troops may be brought from to watch an empty stretch of the line. */
  POST_REACH: 14,
  /** How many steps farther off a unit under orders to attack counts as, twice that for the main effort, so that others are sent first. */
  POST_ATTACKER: 6,
  /** Hours a unit waits for help before it tries anyway, if it has at least this share of the weight it wants. */
  WAIT: 7, WAIT_SHARE: 0.5,

  /** Kilometres off that troops notice the enemy, and that aircraft do in flying weather. An AI general is only told about enemies seen this way. */
  SEEN: 9, SEEN_BY_AIR: 40,

  /** A Firefight you watched: how far it moves the tug of war when one side wins it. */
  WATCHED_PUSH: 0.7, WATCHED_NERVE: 6,
};

/** Duels and brackets: two teams in a single fight, or up to 16 in a knockout tournament (see src/sim/bracket). A match is fought many times over for the odds, and then one roll of a hundred-sided die decides it. */
export const BRACKET = {
  /** Nobody is ever a hopeless case: the weaker team wins at least this many times in a hundred, whatever the simulated fights say. (Not in a single fight between two teams: that goes by the plain odds.) */
  LONGEST_SHOT: 5,
  /** A win counts as an upset when the winner had at most this many chances in a hundred. */
  UPSET: 35,
  /** One man against one man is quick to work out, so it is fought at least this many times for the odds. */
  DUEL_FIGHTS: 1000,
  /** To seed the teams, every team fights every other team this many times. */
  SEEDING_FIGHTS: 10,
  /** When the dice pick a team that never won a simulated fight, look for one it does win: this many tries, then its blows count this much more (and the enemy's less), and again. */
  TRIES: 12,
  LUCKIER: 1.25,
};
