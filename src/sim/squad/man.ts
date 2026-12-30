/** One fighter in a squad duel, and the fight he is in. */
import type { Warrior, Weapon } from "../../data/schemas";
import { carriesShield } from "../../data/shield";
import * as B from "../balance";
import { SQUAD as S } from "../balance";
import type { Body, Part, Piece, Spot } from "../cover/ground";
import { boldness, type Arm } from "../cover/man";
import type { Rng } from "../rng";
import type { DuelSliders } from "../sliders";
import type { Halves } from "./halves";
import type { Own } from "./ragged";
import type { Group } from "./tactics";
import type { SquadEvent, SquadSetup, State, Team } from "./types";

export interface Man extends Body {
  i: number;
  team: Team;
  w: Warrior;
  shield: boolean;
  hp: number;
  stamina: number;
  /** How good a day he is having: times his skill with everything. */
  form: number;
  state: State;
  /** Which way he faces (radians, 0 = +z), and how he is moving (metres a second). */
  yaw: number;
  vx: number;
  vz: number;
  cooldown: number;
  arms: Arm[];
  /** Those of them that make him an archer or a gunman. (A few javelins don't.) */
  far: Arm[];
  holding: Weapon | null;
  /** The man he is dealing with, and when he will think about that again. */
  foe: Man | null;
  rethink: number;
  /** Taking a breather, out of reach, until then. */
  rest: number;
  wounds: Partial<Record<Part, boolean>>;
  kills: number;
  damage: number;
  // ── Guns and cover ──
  aim: number;
  rising: number;
  pin: number;
  bold: number;
  loading: { arm: Arm; left: number } | null;
  /** The cover he is running to. */
  to: Piece | null;
  left: Piece[];
  /** When he got to his cover, until when he keeps his head down or stays up, and how many shots he has in mind. */
  arrived: number;
  until: number;
  shots: number;
  /** He has made up his mind to go in with cold steel. */
  charging: boolean;
  /** With his gun empty he has already asked himself whether to load or to go in. */
  decided: boolean;
  /** The line he stands in, and until when a volley has knocked the run out of him. */
  group: Group | null;
  /** In a line: what sets him apart from the others, how long after an order he acts (seconds), when his part of a shove comes, and whether an enemy is within reach. */
  own: Own | null;
  word: number;
  shoves: number;
  met: boolean;
  /** The charge has been called, but he only sets off then. */
  setsOff: number;
  reels: number;
  /** Until when he is running in with the others: his first blow is harder. */
  rush: number;
}

export interface Fight {
  t: number;
  rng: Rng;
  sliders: DuelSliders;
  men: Man[];
  /** How far from the middle the teams started. */
  half: number;
  pieces: Piece[];
  /** How far forward each team's front rank stands, and whether it is standing there to shoot. */
  line: [number, number];
  holds: [boolean, boolean];
  /** Each team's halves, if it has modern guns: one covers while the other moves. */
  halves: [Halves | null, Halves | null];
  /** Each team's wall, firing line, archers or pack, as long as it holds. */
  groups: [Group | null, Group | null];
  luck: SquadSetup["luck"];
  decided: number | null;
  /** The last time anybody struck or shot at anybody. */
  struck: number;
  log: (e: Omit<SquadEvent, "t">) => void;
}

/** The same as in cover/ground.ts, only quicker: ten men measure a great many distances. */
export const gap = (a: Spot, b: Spot) => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);

const BOW = /bow|yumi/i;

export function makeMan(i: number, team: Team, w: Warrior, at: Spot, s: DuelSliders, rng: Rng): Man {
  const arms: Arm[] = w.weapons.filter((k) => k.range === "long").map((k) => (k.firearm
    ? { weapon: k, spec: k.firearm, loaded: k.firearm.shots, reloads: k.firearm.reloads, reach: k.firearm.reach }
    : { weapon: k, spec: null, loaded: BOW.test(k.name) ? S.ARROWS : S.THROWN, reloads: 0, reach: BOW.test(k.name) ? B.LONG_RANGE_MAX : B.LONG_RANGE_MAX * 0.45 }));
  return {
    i, team, w, ...at, arms, far: arms.filter((a) => a.spec || BOW.test(a.weapon.name)), decided: false, shield: carriesShield(w), pose: "stand", behind: null, hp: w.stats.health, stamina: 100, state: "fighting",
    form: 1 + (rng() + rng() - 1) * S.FORM,
    yaw: team ? -Math.PI / 2 : Math.PI / 2, vx: 0, vz: 0, cooldown: rng() * 0.6, holding: null, foe: null, rethink: 0, rest: 0, wounds: {}, kills: 0, damage: 0,
    aim: -1, rising: 0, pin: 0, bold: boldness(w, s, rng), loading: null, to: null, left: [], arrived: 0, until: 0, shots: 0, charging: false, group: null, own: null, word: 0, shoves: Infinity, met: false, setsOff: 0, reels: 0, rush: 0,
  };
}

export const standing = (m: Man) => m.state === "fighting";
export const friends = (f: Fight, me: Man) => f.men.filter((m) => m !== me && m.team === me.team && standing(m));
export const foes = (f: Fight, me: Man) => f.men.filter((m) => m.team !== me.team && standing(m));
export const nearest = (me: Spot, list: Man[]): Man | null => list.reduce<Man | null>((best, m) => (!best || gap(me, m) < gap(me, best) ? m : best), null);

const isGun = (a: Arm) => !!a.spec;
export const hasGun = (m: Man) => m.arms.some(isGun);
/** Can he still hurt someone from afar, now or after loading? */
export const armed = (m: Man) => m.arms.some((a) => a.loaded > 0 || a.reloads > 0);
/** Archers and gunmen stay behind the line and shoot. (Men with a few javelins fight in it, and throw them on the way.) */
export const shoots = (m: Man) => !m.charging && m.far.some((a) => a.loaded > 0 || a.reloads > 0);
/** The gun, bow or javelin he would use at this distance. */
export const ready = (m: Man, d: number): Arm | undefined => m.arms.filter((a) => a.loaded > 0 && a.reach >= d).sort((a, b) => B.gunScore(b.weapon) - B.gunScore(a.weapon))[0];
export const empty = (m: Man): Arm | undefined => m.arms.filter((a) => a.spec && a.loaded === 0 && a.reloads > 0).sort((a, b) => a.spec!.reload - b.spec!.reload)[0];

/** How far round from straight ahead something is, seen by him (0 = in front, pi = behind his back). */
export function aside(m: Man, at: Spot): number {
  const a = Math.atan2(at.x - m.x, at.z - m.z) - m.yaw;
  return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
}
/** How fit he is to fight: tiredness and wounds. */
export function fitness(m: Man, s: DuelSliders): number {
  const hurt = m.hp / m.w.stats.health <= B.WOUNDED_THRESHOLD, grit = Math.max(0, Math.min(1, B.xFactor(m.w, "morale", s) * B.MORALE_GRIT_PER_POINT));
  return m.form * B.fatigueMultiplier(m.stamina) * (hurt ? 1 - B.WOUNDED_PENALTY * (1 - grit) : 1);
}
/** His jog, in metres a second. */
export const jog = (f: Fight, m: Man) =>
  B.moveSpeed(m.w.stats.speed + B.xFactor(m.w, "speed", f.sliders)) * fitness(m, f.sliders) * B.TERRAIN[f.sliders.terrain].move * (m.wounds.legs ? B.DUEL_COVER.LEG_WOUND : 1) * (f.t < m.reels ? B.TACTICS.REELING : 1);
export const spearman = (m: Man) => m.w.weapons.some((w) => w.range === "mid");
/** Does he like to fight at spear's length? (The better of his hand weapons decides.) */
export const longReach = (m: Man) => m.w.weapons.filter((w) => w.range !== "long").sort((a, b) => B.weaponScore(b) - B.weaponScore(a))[0]?.range === "mid";
