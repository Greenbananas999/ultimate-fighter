/** Striking, shooting and wounds in a squad duel. The chances and the damage are those of an ordinary duel; what is new is who else is standing about. */
import type { Weapon } from "../../data/schemas";
import * as B from "../balance";
import { DUEL_COVER as C, SQUAD as S, TACTICS as T } from "../balance";
import { headOn, offLine, showing } from "../cover/ground";
import type { Arm } from "../cover/man";
import { partAt } from "../cover/shots";
import { misfires, type Gun } from "../duelGuns";
import { between } from "../rng";
import { armed, aside, fitness, foes, friends, gap, standing, type Fight, type Man } from "./man";
import { beside, impact } from "./tactics";
import type { SquadEvent } from "./types";

export function take(f: Fight, m: Man, weapon: Weapon) {
  if (m.holding === weapon) return;
  m.holding = weapon;
  f.log({ actor: m.i, action: "switchWeapon", weapon: weapon.name });
}

/** A man is dead: whoever was fighting him looks for somebody else, and the fight is over if he was the last of his team. */
function falls(f: Fight, m: Man) {
  m.state = "down";
  for (const x of f.men) if (x.foe === m) x.rethink = 0;
  if (!f.men.some((x) => x.team === m.team && standing(x))) f.decided ??= f.t;
}

function wound(f: Fight, me: Man, foe: Man, weapon: Weapon, amount: number, more: Partial<SquadEvent>) {
  if (f.luck) amount *= f.luck.team === me.team ? f.luck.by : 1 / f.luck.by;
  const damage = Math.max(0.5, Math.round(amount * 10) / 10), real = Math.min(foe.hp, damage);
  foe.hp = Math.max(0, foe.hp - damage);
  me.damage += real;
  foe.cooldown = Math.max(foe.cooldown, more.crit ? S.STAGGER_CRIT : S.STAGGER);
  f.log({ actor: me.i, target: foe.i, action: "hit", weapon: weapon.name, damage, ...more });
  // Struck by somebody he wasn't watching: he turns on him.
  if (foe.foe !== me && gap(me, foe) < B.MID_RANGE_MAX && f.rng() < 0.5) foe.foe = me;
  if (foe.hp > 0) return;
  me.kills++;
  f.log({ actor: me.i, target: foe.i, action: "kill", weapon: weapon.name });
  falls(f, foe);
}

/** Can his defence do anything about a blow from there? He guards the way he faces, and only one enemy at a time. */
function guard(f: Fight, foe: Man, me: Man): { share: number; from?: "side" | "behind" } {
  const round = aside(foe, me), others = foes(f, foe).filter((m) => m !== me && gap(m, foe) < S.SPEAR_REACH).length;
  // In a line the men beside him look after the rest, and their shields and spears cover him too. But only from the front.
  if (foe.group?.tactic === "shieldwall" && round <= S.SIDE) return { share: 1 + T.COVERED * beside(foe) * (foe.shield ? 1 : T.NO_SHIELD) };
  const share = S.DISTRACTED ** others;
  return round > S.BEHIND ? { share: share * S.FROM_BEHIND, from: "behind" } : round > S.SIDE ? { share: share * S.FROM_SIDE, from: "side" } : { share };
}

/** The hand weapon for this distance, and whether it is too close to use it well. */
export function handWeapon(m: Man, d: number): { weapon: Weapon; clumsy: boolean } | null {
  const best = (range: string[]) => m.w.weapons.filter((w) => range.includes(w.range)).sort((a, b) => B.weaponScore(b) - B.weaponScore(a))[0];
  const long = best(["mid"]), short = best(["short", "special"]);
  if (d > S.SPEAR_REACH) return null;
  if (d > S.BLADE_REACH) return long ? { weapon: long, clumsy: false } : null;
  // (A spearman with a good sword still drops nothing until the enemy is inside his point.)
  if (short && (!long || d < S.BLADE_REACH - 0.3)) return { weapon: short, clumsy: false };
  return long ? { weapon: long, clumsy: d < S.CLINCH } : short ? { weapon: short, clumsy: false } : null;
}

export function strike(f: Fight, me: Man, foe: Man): boolean {
  const { rng, sliders: s } = f, d = gap(me, foe), pick = handWeapon(me, d);
  if (!pick || me.cooldown > 0 || aside(me, foe) > S.SIDE) return false;
  const { weapon } = pick, { share, from } = guard(f, foe, me);
  const rush = impact(f, me, foe);
  take(f, me, weapon);
  me.cooldown = B.attackCooldown(weapon);
  me.stamina = Math.max(0, me.stamina - B.STAMINA_COST_PER_ATTACK);
  f.log({ actor: me.i, target: foe.i, action: "attack", weapon: weapon.name, from });
  const atk = (B.attackSkill(me.w, weapon) + B.xFactor(me.w, "accuracy", s)) * fitness(me, s) * (me.wounds.arms ? 0.85 : 1) * (me.group ? T.IN_STEP : S.IN_EACH_OTHERS_WAY) ** Math.min(2, friends(f, me).filter((m) => m.foe === foe && gap(m, foe) < S.SPEAR_REACH).length);
  const def = (B.defenseSkill(foe.w) + B.xFactor(foe.w, "defense", s) + B.xFactor(foe.w, "speed", s)) * fitness(foe, s) * share;
  if (rng() >= B.applyRandomness(B.hitChance(atk, def) * (pick.clumsy ? B.WRONG_RANGE_ACCURACY : 1), s.randomness)) {
    f.log({ actor: me.i, target: foe.i, action: "miss", weapon: weapon.name, from });
    return true;
  }
  const spread = B.damageSpread(s.randomness), crit = rng() < B.CRIT_CHANCE;
  wound(f, me, foe, weapon, rush * weapon.damage * B.DAMAGE_SCALE * B.strengthMultiplier(me.w.stats.strength) * (1 + B.xFactor(me.w, "attack", s) * B.X_ATTACK_PER_POINT) * between(rng, 1 - spread, 1 + spread) *
    (1 - B.armorBlock(foe.w.stats.armor, weapon.armorPiercing)) * (crit ? B.CRIT_MULTIPLIER : 1), { crit, from });
  return true;
}

/** Is a friend standing in the line of fire, or so close to the mark that he might be hit? */
export const blocked = (f: Fight, me: Man, foe: Man) => {
  const d = gap(me, foe) || 1, past = { x: foe.x + ((foe.x - me.x) / d) * 1.2, z: foe.z + ((foe.z - me.z) / d) * 1.2 };
  // (Kneeling men and men tucked in close beside him are shot over and past.)
  return friends(f, me).some((m) => gap(m, me) > 0.9 && !(m.behind && m.pose === "down" && !m.behind.tall) && offLine(m, me, past) < S.LANE);
};

/** Bullets passing close keep a man's head down. */
export function frighten(m: Man, amount: number, f: Fight) {
  m.pin = Math.min(1, m.pin + amount * Math.max(0.4, 1.35 - m.w.stats.training / 150 - B.xFactor(m.w, "morale", f.sliders) / 100));
}

/** One shot, burst, arrow or javelin. */
export function shoot(f: Fight, me: Man, mark: Man, arm: Arm) {
  const { rng, sliders: s } = f, { weapon, spec } = arm;
  if (spec && misfires({ ...arm, spec } as Gun, s, rng)) {
    me.cooldown = B.GUN_REPRIME_SECONDS;
    return f.log({ actor: me.i, action: "misfire", weapon: weapon.name });
  }
  // An enemy who steps into the way gets it instead.
  const foe = foes(f, me).filter((m) => m !== mark && gap(me, m) < gap(me, mark) && offLine(m, me, mark) < S.IN_THE_WAY && showing(me, m, f.pieces).share > 0.3).sort((a, b) => gap(me, a) - gap(me, b))[0] ?? mark;
  const d = gap(me, foe), rounds = spec ? Math.min(spec.burst, arm.loaded) : 1, several = (n: number) => (spec && spec.burst > 1 ? { rounds: n } : {});
  arm.loaded -= rounds;
  take(f, me, weapon);
  me.cooldown = B.attackCooldown(weapon);
  f.log({ actor: me.i, target: foe.i, action: "attack", weapon: weapon.name, ...several(rounds) });

  const view = showing(me, foe, f.pieces), at = view.by ? f.pieces.indexOf(view.by) : undefined;
  const skill = (B.attackSkill(me.w, weapon) + B.xFactor(me.w, "accuracy", s)) * fitness(me, s);
  const dodge = (B.defenseSkill(foe.w) + B.xFactor(foe.w, "speed", s)) * (spec ? B.GUN_DODGE_SHARE : 1);
  const weather = s.weather === "rain" && spec ? 1 : B.WEATHER[s.weather].longAccuracy;
  const plain = B.hitChance(skill, dodge) * B.TERRAIN[s.terrain].longAccuracy * weather * (1 - B.GUN_FAR_LOSS * Math.min(1, d / arm.reach));
  let steady = 1;
  if (me.behind && me.pose === "up") steady *= C.RESTED;
  if (me.pose === "run") steady *= C.ON_THE_RUN;
  if (foe.pose === "run") steady *= C.AT_A_RUNNER + (B.GUN_CHARGED_ACCURACY - C.AT_A_RUNNER) * headOn(foe, foe.vx, foe.vz, me) ** 2;
  if (foe.w.sneaks && foe.pose === "run") steady *= C.CREEPING;
  if (me.wounds.arms) steady *= C.ARM_WOUND;
  // (Under fire himself, he aims worse.)
  // (Drilled men load and fire on command, whatever comes their way.)
  if (me.group) steady *= me.group.tactic === "arrows" ? T.TOGETHER : T.ON_COMMAND;
  else if (foes(f, me).some((m) => armed(m) && m.foe === me && m.arms.some((a) => a.loaded > 0 && a.spec))) steady *= C.SHOT_AT;
  if (foe.shield && aside(foe, me) < S.SIDE) steady *= spec ? S.SHIELD_BULLETS : foe.group?.tactic === "shieldwall" ? T.ARROWS : S.SHIELD_ARROWS;
  steady *= 1 - C.PIN_AIM * me.pin;

  const spread = B.damageSpread(s.randomness), pierces = view.by?.stuff === "wood" && spec?.lock === "cartridge" && weapon.armorPiercing >= C.THROUGH_WOOD_PIERCING;
  let hits = 0, damage = 0, crit = false, part: SquadEvent["part"], pierced = false;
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
  if (hits) {
    wound(f, me, foe, weapon, damage, { part, crit, piece: pierced ? at : undefined, ...several(hits) });
    return frighten(foe, C.PIN_HIT, f);
  }
  f.log({ actor: me.i, target: foe.i, action: "miss", weapon: weapon.name, piece: view.share < 1 ? at : undefined });
  if (spec) frighten(foe, C.PIN_NEAR * (1 + (rounds - 1) * C.PIN_BURST) * (view.share === 0 ? C.PIN_ON_COVER : 1), f);
}
