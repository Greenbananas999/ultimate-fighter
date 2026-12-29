/** What comes out of a squad duel. Men are numbered through: team one first, then team two. */
import type { Tactic, Warrior } from "../../data/schemas";
import type { Part, Piece, Pose } from "../cover/ground";
import type { DuelSliders } from "../sliders";
import type { Arms } from "../tally";

export type Team = 0 | 1;
/** Nobody runs away: a squad duel is to the death. */
export type State = "fighting" | "down";

export interface SquadEvent {
  t: number;
  actor: number;
  /** The man he strikes or shoots at. */
  target?: number;
  action: "attack" | "hit" | "miss" | "kill" | "misfire" | "reload" | "reloaded" | "switchWeapon" | "dash" | "arrive" | "duck" | "up" | "charge" | "tactic" | "shove";
  /** A line forms, fires together, shoves, charges, half of it moves up, is broken, or is let loose to finish the fight. (The actor is one of its men.) */
  tactic?: Tactic;
  what?: "forms" | "volley" | "shove" | "charge" | "bound" | "broken" | "loose";
  weapon?: string;
  damage?: number;
  crit?: boolean;
  rounds?: number;
  part?: Part;
  /** The piece of cover that is meant, or was struck. */
  piece?: number;
  creep?: true;
  /** The blow came from the side or from behind. */
  from?: "side" | "behind";
}
/** One man at one moment. */
export interface ManAt {
  x: number;
  z: number;
  yaw: number;
  hp: number;
  stamina: number;
  state: State;
  pose: Pose;
  /** The piece he is behind, or -1. */
  behind: number;
  creep?: true;
  /** The line he stands in. */
  drill?: Tactic;
}
export interface SquadFrame { t: number; men: ManAt[] }
/** How each man did. */
export interface Tally { kills: number; damage: number; state: State; hp: number }

export interface SquadResult {
  seed: number;
  /** The team left on the field, or null if time ran out. */
  winner: Team | null;
  duration: number;
  /** When the last man of the losing team fell. */
  decided: number;
  tally: Tally[];
  /** What each man's weapons did. */
  arms: Arms[];
  events: SquadEvent[];
  frames: SquadFrame[];
  cover: Piece[];
}
export interface SquadSetup {
  teams: [Warrior[], Warrior[]];
  sliders: DuelSliders;
  /** Without team tactics, to see what they change. */
  loose?: boolean;
  /** Brackets only: this team is having the day of its life. Its blows hurt `by` times as much, and the other team's that much less. */
  luck?: { team: Team; by: number };
}
/** Which team man `i` is in. */
export const teamOf = (i: number, teams: [unknown[], unknown[]]): Team => (i < teams[0].length ? 0 : 1);
