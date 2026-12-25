/** Shooting, wounds and hand-to-hand in a gun duel with cover. */
import type { Weapon } from "../../data/schemas";
import * as B from "../balance";
import { DUEL_COVER as C } from "../balance";
import { misfires, type Gun } from "../duelGuns";
import { between, type Rng } from "../rng";
import type { DuelSliders } from "../sliders";
import { gap, headOn, showing, type Part, type Piece } from "./ground";
import type { Arm, Man } from "./man";

export interface CoverEvent {
  t: number;
  actor: 0 | 1;
  action: "dash" | "rush" | "arrive" | "duck" | "up" | "charge" | "attack" | "hit" | "miss" | "misfire" | "reload" | "reloaded" | "kill";
  weapon?: string;
  damage?: number;
  part?: Part;
  /** The bullet struck (or went through) this piece of cover: its number in the list. */
  piece?: number;
  x?: number;
  z?: number;
}
export interface Fight { t: number; rng: Rng; sliders: DuelSliders; pieces: Piece[]; log: (e: CoverEvent) => void; winner: 0 | 1 | null; killWeapon: string | null }

const tired = (m: Man) => B.fatigueMultiplier(m.stamina) * (m.hp / m.w.stats.health > B.WOUNDED_THRESHOLD ? 1 : 1 - B.WOUNDED_PENALTY);

/** Bullets passing close, or thumping into his cover, keep a man's head down. */
export function frighten(m: Man, amount: number, s: DuelSliders) {
  m.pin = Math.min(1, m.pin + amount * Math.max(0.4, 1.35 - m.w.stats.training / 150 - B.xFactor(m.w, "morale", s) / 100));
}

function wound(f: Fight, me: Man, foe: Man, weapon: Weapon, amount: number, part?: Part, piece?: number) {
  const damage = Math.max(0.5, Math.round(amount * 10) / 10);
  foe.hp = Math.max(0, foe.hp - damage);
  me.since = f.t;
  if (part) foe.wounds[part] = true;
  f.log({ t: f.t, actor: me.i, action: "hit", weapon: weapon.name, damage, part, piece });
  if (foe.hp > 0) return frighten(foe, C.PIN_HIT, f.sliders);
  f.winner = me.i;
  f.killWeapon = weapon.name;
  f.log({ t: f.t, actor: me.i, action: "kill", weapon: weapon.name });
}

/** One shot, arrow or javelin. `foe` is where he really is, so a man who has slipped away is simply not there to be hit. */
export function shoot(f: Fight, me: Man, foe: Man, arm: Arm) {
  const { rng, sliders: s } = f, { weapon, spec } = arm, d = gap(me, foe);
  if (spec && misfires({ ...arm, spec } as Gun, s, rng)) {
    me.cooldown = B.GUN_REPRIME_SECONDS;
    return f.log({ t: f.t, actor: me.i, action: "misfire", weapon: weapon.name });
  }
  arm.loaded--;
  me.cooldown = B.attackCooldown(weapon);
  f.log({ t: f.t, actor: me.i, action: "attack", weapon: weapon.name, x: me.known.x, z: me.known.z });
  // Everybody hears a gun go off, and learns roughly where it was.
  if (spec) {
    foe.known = { x: me.x + (rng() - 0.5), z: me.z + (rng() - 0.5), t: f.t };
    foe.counted++;
    if (me.arms.every((a) => a.loaded === 0)) foe.emptyUntil = f.t + (arm.reloads ? spec.reload * between(rng, 0.7, 1.1) : 999);
  }

  // Firing at the cover he ducked behind, but he has slipped away.
  if (!me.sees && gap(me.known, foe) > 1.5) return f.log({ t: f.t, actor: me.i, action: "miss", weapon: weapon.name });

  const view = showing(me, foe, f.pieces), at = view.by ? f.pieces.indexOf(view.by) : undefined;
  const skill = (B.attackSkill(me.w, weapon) + B.xFactor(me.w, "accuracy", s)) * tired(me);
  const dodge = (B.defenseSkill(foe.w) + B.xFactor(foe.w, "speed", s)) * (spec ? B.GUN_DODGE_SHARE : 1);
  const weather = s.weather === "rain" && spec ? 1 : B.WEATHER[s.weather].longAccuracy;
  let chance = B.applyRandomness(B.hitChance(skill, dodge) * B.TERRAIN[s.terrain].longAccuracy * weather * (1 - B.GUN_FAR_LOSS * Math.min(1, d / arm.reach)), s.randomness);
  if (me.behind && me.pose === "up") chance *= C.RESTED;
  if (me.pose === "run") chance *= C.ON_THE_RUN;
  else if (me.aim > 0) chance *= C.SNAP;
  if (foe.pose === "run") chance *= C.AT_A_RUNNER + (B.GUN_CHARGED_ACCURACY - C.AT_A_RUNNER) * headOn(foe, foe.dx, foe.dz, me) ** 2;
  if (me.wounds.arms) chance *= C.ARM_WOUND;
  if (foe.arms.some((a) => a.loaded > 0)) chance *= C.SHOT_AT;
  chance *= 1 - C.PIN_AIM * me.pin;

  // One roll against his whole outline: the bullet either misses, strikes a part that shows, or strikes his cover.
  let part: Part | null = null, through = false;
  if (rng() < chance) {
    let roll = rng();
    for (const k in C.BODY) {
      const p = k as Part;
      roll -= C.BODY[p];
      if (roll > 0) continue;
      const open = rng() < view.parts[p];
      through = !open && view.by?.stuff === "wood" && spec?.lock === "cartridge" && weapon.armorPiercing >= C.THROUGH_WOOD_PIERCING && rng() < C.THROUGH_WOOD;
      if (open || through) part = p;
      break;
    }
  }
  if (!part) {
    f.log({ t: f.t, actor: me.i, action: "miss", weapon: weapon.name, piece: view.share < 1 ? at : undefined });
    if (spec) frighten(foe, C.PIN_NEAR * (view.share === 0 ? C.PIN_ON_COVER : 1), s);
    return;
  }
  const spread = B.damageSpread(s.randomness), vital = part === "torso" && rng() < B.GUN_VITAL_CHANCE ? B.GUN_VITAL_MULTIPLIER : 1;
  const scale = spec ? B.GUN_DAMAGE_SCALE * vital * C.HURTS[part] : B.DAMAGE_SCALE * B.strengthMultiplier(me.w.stats.strength) * Math.min(1.8, C.HURTS[part]);
  wound(f, me, foe, weapon, weapon.damage * scale * between(rng, 1 - spread, 1 + spread) * (1 - B.armorBlock(foe.w.stats.armor, weapon.armorPiercing)) * (through ? C.THROUGH_WOOD_DAMAGE : 1), part, through ? at : undefined);
}

/** Can he reach the other man with what he has for close work? Same rules and numbers as a sword duel. */
export function strike(f: Fight, me: Man, foe: Man): boolean {
  const { rng, sliders: s } = f, d = gap(me, foe), band = B.rangeBand(d);
  if (band === "long") return false;
  const close = me.w.weapons.filter((w) => w.range !== "long"), best = (of: Weapon[]) => of.sort((a, b) => B.weaponScore(b) - B.weaponScore(a))[0];
  const right = best(close.filter((w) => w.range === band || (w.range === "special" && band === "short"))), weapon = right ?? (band === "short" ? best(close) : undefined);
  if (!weapon) return false;
  me.holding = weapon;
  if (me.cooldown > 0) return true;
  me.cooldown = B.attackCooldown(weapon);
  me.stamina = Math.max(0, me.stamina - B.STAMINA_COST_PER_ATTACK);
  f.log({ t: f.t, actor: me.i, action: "attack", weapon: weapon.name });
  const atk = (B.attackSkill(me.w, weapon) + B.xFactor(me.w, "accuracy", s)) * tired(me) * (me.wounds.arms ? 0.85 : 1);
  const def = (B.defenseSkill(foe.w) + B.xFactor(foe.w, "defense", s) + B.xFactor(foe.w, "speed", s)) * tired(foe);
  if (rng() >= B.applyRandomness(B.hitChance(atk, def) * (right ? 1 : B.WRONG_RANGE_ACCURACY), s.randomness)) {
    f.log({ t: f.t, actor: me.i, action: "miss", weapon: weapon.name });
    return true;
  }
  const spread = B.damageSpread(s.randomness);
  wound(f, me, foe, weapon, weapon.damage * B.DAMAGE_SCALE * B.strengthMultiplier(me.w.stats.strength) * (1 + B.xFactor(me.w, "attack", s) * B.X_ATTACK_PER_POINT) * between(rng, 1 - spread, 1 + spread) *
    (1 - B.armorBlock(foe.w.stats.armor, weapon.armorPiercing)) * (rng() < B.CRIT_CHANCE ? B.CRIT_MULTIPLIER : 1));
  return true;
}
