/** Shooting, wounds and hand-to-hand in a gun duel with cover. */
import type { Weapon } from "../../data/schemas";
import * as B from "../balance";
import { DUEL_COVER as C } from "../balance";
import { misfires, type Gun } from "../duelGuns";
import { between, type Rng } from "../rng";
import type { DuelSliders } from "../sliders";
import { gap, headOn, type Ground, type Part } from "./ground";
import { creeping, type Arm, type Man } from "./man";

/** What only happens in a duel with cover. */
export type CoverAction = "dash" | "rush" | "arrive" | "duck" | "up" | "charge";
export interface CoverEvent {
  t: number;
  actor: 0 | 1;
  action: CoverAction | "attack" | "hit" | "miss" | "misfire" | "reload" | "reloaded" | "switchWeapon" | "kill";
  crit?: boolean;
  rounds?: number;
  weapon?: string;
  damage?: number;
  part?: Part;
  /** The bullet struck (or went through) this piece of cover: its number in the list. */
  piece?: number;
  /** A dash or rush made low and quietly. */
  creep?: true;
  x?: number;
  z?: number;
}
export interface Fight { t: number; rng: Rng; sliders: DuelSliders; ground: Ground; log: (e: CoverEvent) => void; winner: 0 | 1 | null; killWeapon: string | null }

const tired = (m: Man) => B.fatigueMultiplier(m.stamina) * (m.hp / m.w.stats.health > B.WOUNDED_THRESHOLD ? 1 : 1 - B.WOUNDED_PENALTY);

/** Take a weapon in hand. */
export function take(f: Fight, m: Man, weapon: Weapon) {
  if (m.holding === weapon) return;
  m.holding = weapon;
  f.log({ t: f.t, actor: m.i, action: "switchWeapon", weapon: weapon.name });
}

/** Bullets passing close, or thumping into his cover, keep a man's head down. */
export function frighten(m: Man, amount: number, s: DuelSliders) {
  m.pin = Math.min(1, m.pin + amount * Math.max(0.4, 1.35 - m.w.stats.training / 150 - B.xFactor(m.w, "morale", s) / 100));
}

function wound(f: Fight, me: Man, foe: Man, weapon: Weapon, amount: number, more: Partial<CoverEvent>) {
  const damage = Math.max(0.5, Math.round(amount * 10) / 10);
  foe.hp = Math.max(0, foe.hp - damage);
  me.since = f.t;
  f.log({ t: f.t, actor: me.i, action: "hit", weapon: weapon.name, damage, ...more });
  if (foe.hp > 0) return frighten(foe, C.PIN_HIT, f.sliders);
  f.winner = me.i;
  f.killWeapon = weapon.name;
  f.log({ t: f.t, actor: me.i, action: "kill", weapon: weapon.name });
}

/** He has one shot (or pistols he can't reload), and the other man has no gun: every shot has to count. */
export const saving = (me: Man, foe: Man, arm: Arm) => arm.spec && (arm.reloads === 0 || me.arms.reduce((n, a) => n + a.loaded, 0) === 1) && !foe.arms.some((a) => a.spec);

/** One shot, arrow or javelin. `foe` is where he really is, so a man who has slipped away is simply not there to be hit. */
export function shoot(f: Fight, me: Man, foe: Man, arm: Arm) {
  const { rng, sliders: s } = f, { weapon, spec } = arm, d = gap(me, foe);
  if (spec && misfires({ ...arm, spec } as Gun, s, rng)) {
    me.cooldown = B.GUN_REPRIME_SECONDS;
    return f.log({ t: f.t, actor: me.i, action: "misfire", weapon: weapon.name });
  }
  const rounds = spec ? Math.min(spec.burst, arm.loaded) : 1, several = (n: number) => (spec && spec.burst > 1 ? { rounds: n } : {});
  const saved = saving(me, foe, arm);
  arm.loaded -= rounds;
  take(f, me, weapon);
  me.cooldown = B.attackCooldown(weapon);
  f.log({ t: f.t, actor: me.i, action: "attack", weapon: weapon.name, x: me.known.x, z: me.known.z, ...several(rounds) });
  // Everybody hears a gun go off, and learns roughly where it was.
  if (spec) {
    foe.known = { x: me.x + (rng() - 0.5), z: me.z + (rng() - 0.5), t: f.t };
    if (me.arms.every((a) => a.loaded === 0)) foe.emptyUntil = f.t + (arm.reloads ? spec.reload * between(rng, 0.7, 1.1) : 999);
  }

  // Firing at the cover he ducked behind, but he has slipped away.
  if (!me.sees && gap(me.known, foe) > 1.5) return f.log({ t: f.t, actor: me.i, action: "miss", weapon: weapon.name });

  const view = f.ground.showing(me, foe), at = view.by ? f.ground.pieces.indexOf(view.by) : undefined;
  const skill = (B.attackSkill(me.w, weapon) + B.xFactor(me.w, "accuracy", s)) * tired(me);
  const dodge = (B.defenseSkill(foe.w) + B.xFactor(foe.w, "speed", s)) * (spec ? B.GUN_DODGE_SHARE : 1);
  const weather = s.weather === "rain" && spec ? 1 : B.WEATHER[s.weather].longAccuracy;
  const plain = B.hitChance(skill, dodge) * B.TERRAIN[s.terrain].longAccuracy * weather * (1 - B.GUN_FAR_LOSS * Math.min(1, d / arm.reach));
  let steady = 1;
  if (me.behind && me.pose === "up") steady *= C.RESTED;
  if (me.pose === "run") steady *= C.ON_THE_RUN;
  else if (me.aim > 0) steady *= C.SNAP;
  if (foe.pose === "run") steady *= C.AT_A_RUNNER + (B.GUN_CHARGED_ACCURACY - C.AT_A_RUNNER) * headOn(foe, foe.dx, foe.dz, me) ** 2;
  if (creeping(foe)) steady *= C.CREEPING;
  if (saved) steady *= C.SAVED_SHOT;
  if (me.wounds.arms) steady *= C.ARM_WOUND;
  if (foe.arms.some((a) => a.loaded > 0)) steady *= C.SHOT_AT;
  steady *= 1 - C.PIN_AIM * me.pin;

  // Every round takes its own chance. One roll against his whole outline: the bullet either misses, strikes a part that shows, or strikes his cover.
  const spread = B.damageSpread(s.randomness), pierces = view.by?.stuff === "wood" && spec?.lock === "cartridge" && weapon.armorPiercing >= C.THROUGH_WOOD_PIERCING;
  let hits = 0, damage = 0, crit = false, part: Part | undefined, pierced = false;
  for (let i = 0; i < rounds; i++) {
    if (rng() >= B.applyRandomness(plain * B.GUN_BURST_CLIMB ** i, s.randomness) * steady) continue;
    const struck = partAt(rng()), open = rng() < view.parts[struck], through = !open && pierces && rng() < C.THROUGH_WOOD;
    if (!open && !through) continue;
    const vital = struck === "torso" && rng() < B.GUN_VITAL_CHANCE ? B.GUN_VITAL_MULTIPLIER : 1;
    const scale = spec ? B.GUN_DAMAGE_SCALE * vital * C.HURTS[struck] : B.DAMAGE_SCALE * B.strengthMultiplier(me.w.stats.strength) * Math.min(1.8, C.HURTS[struck]);
    damage += weapon.damage * scale * between(rng, 1 - spread, 1 + spread) * (1 - B.armorBlock(foe.w.stats.armor, weapon.armorPiercing)) * (through ? C.THROUGH_WOOD_DAMAGE : 1);
    foe.wounds[struck] = true;
    if (!part || struck === "head" || (struck === "torso" && part !== "head")) part = struck;
    crit ||= vital > 1 || struck === "head";
    pierced ||= through;
    hits++;
  }
  if (hits) return wound(f, me, foe, weapon, damage, { part, crit, piece: pierced ? at : undefined, ...several(hits) });
  f.log({ t: f.t, actor: me.i, action: "miss", weapon: weapon.name, piece: view.share < 1 ? at : undefined });
  if (spec) frighten(foe, C.PIN_NEAR * (1 + (rounds - 1) * C.PIN_BURST) * (view.share === 0 ? C.PIN_ON_COVER : 1), s);
}

/** Which part of a man a point on his outline belongs to (0 to 1). */
export function partAt(roll: number): Part {
  for (const k in C.BODY) if ((roll -= C.BODY[k as Part]) <= 0) return k as Part;
  return "legs";
}

/** Can he reach the other man with what he has for close work? Same rules and numbers as a sword duel. */
export function strike(f: Fight, me: Man, foe: Man): boolean {
  const { rng, sliders: s } = f, d = gap(me, foe), band = B.rangeBand(d);
  if (band === "long") return false;
  const close = me.w.weapons.filter((w) => w.range !== "long"), best = (of: Weapon[]) => of.sort((a, b) => B.weaponScore(b) - B.weaponScore(a))[0];
  const right = best(close.filter((w) => w.range === band || (w.range === "special" && band === "short"))), weapon = right ?? (band === "short" ? best(close) : undefined);
  if (!weapon) return false;
  take(f, me, weapon);
  if (me.cooldown > 0) return true;
  me.cooldown = B.attackCooldown(weapon);
  me.stamina = Math.max(0, me.stamina - B.STAMINA_COST_PER_ATTACK);
  f.log({ t: f.t, actor: me.i, action: "attack", weapon: weapon.name });
  const atk = (B.attackSkill(me.w, weapon) + B.xFactor(me.w, "accuracy", s)) * tired(me) * (me.wounds.arms ? 0.85 : 1);
  const def = (B.defenseSkill(foe.w) + B.xFactor(foe.w, "defense", s) + B.xFactor(foe.w, "speed", s)) * tired(foe);
  if (rng() >= B.applyRandomness(B.hitChance(atk, def) * (right ? 1 : B.WRONG_RANGE_ACCURACY), s.randomness) * (creeping(foe) ? C.CREEPING : 1)) {
    f.log({ t: f.t, actor: me.i, action: "miss", weapon: weapon.name });
    return true;
  }
  const spread = B.damageSpread(s.randomness), crit = rng() < B.CRIT_CHANCE;
  wound(f, me, foe, weapon, weapon.damage * B.DAMAGE_SCALE * B.strengthMultiplier(me.w.stats.strength) * (1 + B.xFactor(me.w, "attack", s) * B.X_ATTACK_PER_POINT) * between(rng, 1 - spread, 1 + spread) *
    (1 - B.armorBlock(foe.w.stats.armor, weapon.armorPiercing)) * (crit ? B.CRIT_MULTIPLIER : 1), { crit });
  return true;
}
