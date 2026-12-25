/** One fighter in a gun duel with cover: what he carries, what he knows and what he is doing. */
import type { Warrior, Weapon } from "../../data/schemas";
import * as B from "../balance";
import type { Rng } from "../rng";
import type { DuelSliders } from "../sliders";
import type { Body, Part, Piece, Spot } from "./ground";

/** Something he can shoot or throw. `spec` is null for bows and javelins. */
export interface Arm { weapon: Weapon; spec: Weapon["firearm"] | null; loaded: number; reloads: number; reach: number }

export type Task =
  | { do: "think" }
  /** Dash to a piece of cover. */
  | { do: "dash"; to: Piece }
  /** Keep his head down until then. */
  | { do: "hide"; until: number }
  /** Up and looking for a shot: this many shots, or until he gives up. */
  | { do: "shoot"; shots: number; until: number }
  | { do: "load"; arm: Arm; left: number }
  /** Out into the open, round to where the enemy's cover won't help him. */
  | { do: "rush"; to: Spot }
  /** Straight at the enemy. All in = he won't think better of it on the way. */
  | { do: "charge"; allIn?: boolean };

export interface Man extends Body {
  i: 0 | 1;
  w: Warrior;
  hp: number;
  stamina: number;
  /** Seconds until he can strike or shoot again, until his aim is steady, and until he is up from behind cover. */
  cooldown: number;
  aim: number;
  rising: number;
  arms: Arm[];
  holding: Weapon | null;
  task: Task;
  /** Where he last saw or heard the enemy, and when. This is all he has to go on. */
  known: Spot & { t: number };
  sees: boolean;
  /** When he last had the enemy in sight. */
  saw: number;
  /** How he moved in the last moment. */
  dx: number;
  dz: number;
  /** He has counted the enemy's shots: his gun is empty, and stays so until about now. */
  emptyUntil: number;
  pin: number;
  wounds: Partial<Record<Part, boolean>>;
  /** Always true in a real fight. Tests switch it off to see what taking cover is worth. */
  usesCover: boolean;
  /** 0 = careful, 1 = reckless. */
  bold: number;
  /** When he settled in his present place, or last hurt the enemy. */
  since: number;
  /** When he got to his present cover, and the pieces he has already left behind him. */
  arrived: number;
  left: Piece[];
  /** The last cover he knows the enemy used. */
  hisCover: Piece | null;
  /** When he will next think about going for an enemy with an empty gun. */
  askAgain: number;
  /** He has decided about charging since his gun ran dry. */
  decided: boolean;
}

/**
 * Boldness: spirit and a love of close fighting push it up, a long-reaching gun and good training make him patient.
 * Each man also has good and bad days.
 */
export function boldness(w: Warrior, s: DuelSliders, rng: Rng): number {
  const reach = Math.max(0, ...w.weapons.map((x) => x.firearm?.reach ?? 0));
  const spirit = (B.xFactor(w, "morale", s) + B.xFactor(w, "attack", s)) / 60;
  const b = 0.4 + spirit + (reach && reach <= 40 ? 0.2 : 0) - (reach > 200 ? 0.08 : 0) - (w.stats.training - 60) / 400 + (rng() - 0.5) * 0.4;
  return Math.max(0, Math.min(1, b));
}

export function makeMan(i: 0 | 1, w: Warrior, x: number, foe: number, s: DuelSliders, rng: Rng): Man {
  return {
    i, w, x, z: 0, pose: "stand", behind: null, hp: w.stats.health, stamina: 100, cooldown: 0, aim: -1, rising: 0,
    arms: w.weapons.filter((k) => k.range === "long").map((k) => (k.firearm
      ? { weapon: k, spec: k.firearm, loaded: k.firearm.shots, reloads: k.firearm.reloads, reach: k.firearm.reach }
      : { weapon: k, spec: null, loaded: B.LONG_RANGE_AMMO, reloads: 0, reach: B.LONG_RANGE_MAX })),
    holding: null, task: { do: "think" }, known: { x: foe, z: 0, t: 0 }, sees: true, saw: 0, dx: 0, dz: 0, emptyUntil: -1, pin: 0, wounds: {},
    usesCover: true, bold: boldness(w, s, rng), since: 0, arrived: 0, left: [], hisCover: null, askAgain: 0, decided: false,
  };
}

export const ready = (m: Man, distance: number): Arm | undefined =>
  m.arms.filter((a) => a.loaded > 0 && a.reach >= distance).sort((a, b) => B.gunScore(b.weapon) - B.gunScore(a.weapon))[0];
export const empty = (m: Man): Arm | undefined =>
  m.arms.filter((a) => a.spec && a.loaded === 0 && a.reloads > 0).sort((a, b) => a.spec!.reload - b.spec!.reload)[0];
/** Can he still hurt anyone from a distance, now or after loading? Anybody can see what the other man carries. */
export const armed = (m: Man) => m.arms.some((a) => a.loaded > 0 || a.reloads > 0);
/** Is he slipping low from one piece of cover to another? (When he charges he runs like anybody else.) */
export const creeping = (m: Man) => !!m.w.sneaks && m.pose === "run" && (m.task.do === "dash" || m.task.do === "rush");
/** From boldest to most careful. */
export const pick = (range: [number, number], m: Man) => range[0] + (range[1] - range[0]) * (1 - m.bold);
