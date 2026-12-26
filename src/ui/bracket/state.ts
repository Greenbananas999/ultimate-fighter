import type { Squad } from "../../data/roster";
import type { Warrior } from "../../data/schemas";
import { PLACES } from "../../render/arena/places";
import { matchesFor, SIZES, type Entry, type Match, type Size } from "../../sim/bracket/tree";
import type { SquadSetup, Team } from "../../sim/squad/types";
import { newConditions, type Conditions } from "../duel/state";
import { teamLine } from "../squad/state";

/** SEEDED: the strongest teams are kept apart. RANDOM: out of a hat. LISTED: in the order of the set-up screen, from top to bottom. */
export type Draw = "SEEDED" | "RANDOM" | "LISTED";

/** What is known about one match so far. */
export interface Played {
  /** The first team's chances in a hundred, once the simulated fights are done. */
  chance: number | null;
  /** For each team, the seed of a typical fight that it won. */
  typical: [number | null, number | null];
  roll: number | null;
}
export interface Tournament {
  size: Size;
  draw: Draw;
  /** In the order of the draw: the first seed first. */
  teams: Squad[];
  matches: Match[];
  played: Played[];
  conditions: Conditions;
  seed: number;
}
/** A team being put together. `madeUp` is there if its name was made up for it, and says for which warriors: with others it gets a new one. */
export interface Place extends Squad { madeUp?: string }
/** Everything the set-up screen remembers. `teams` always has room for 16; a smaller bracket uses the first ones. */
export interface BracketState extends Conditions {
  size: Size;
  draw: Draw;
  teams: Place[];
  editing: number;
}
export const MOST = Math.max(...SIZES);
export const newBracketState = (): BracketState => ({ size: 8, draw: "SEEDED", teams: Array.from({ length: MOST }, () => ({ name: "", men: [] })), editing: 0, ...newConditions(300) });

/** (Every team has a name by the time the bracket starts; see names.ts.) */
export const nameOf = (s: Squad): string => s.name.trim() || teamLine(s.men) || "Empty team";

/** Who is in it, for under the name. Nothing if the name already says so. */
export const membersOf = (s: Squad): string => (s.name.trim() ? teamLine(s.men) : "");

export const newTournament = (size: Size, draw: Draw, teams: Squad[], conditions: Conditions, seed: number): Tournament => {
  const matches = matchesFor(size);
  return { size, draw, teams, matches, played: matches.map(() => ({ chance: null, typical: [null, null], roll: null })), conditions, seed };
};

export const winnerSide = (p: Played): Team | null => (p.roll === null || p.chance === null ? null : p.roll <= p.chance ? 0 : 1);
/** The team number (its place in the draw) on one side of a match, or null while that is still open. */
export function teamAt(t: Tournament, e: Entry): number | null {
  if ("seed" in e) return e.seed;
  const w = winnerSide(t.played[e.match]);
  return w === null ? null : teamAt(t, t.matches[e.match].sides[w]);
}
export const pairOf = (t: Tournament, m: number): [number, number] | null => {
  const [a, b] = t.matches[m].sides.map((e) => teamAt(t, e));
  return a === null || b === null ? null : [a, b];
};
export function setupOf(t: Tournament, m: number): SquadSetup {
  const [a, b] = pairOf(t, m)!;
  return { teams: [t.teams[a].men, t.teams[b].men], sliders: t.conditions.sliders };
}
/** The next match to watch, or null when all are played. */
export const nextMatch = (t: Tournament): number | null => {
  const m = t.played.findIndex((p) => p.roll === null);
  return m < 0 ? null : m;
};
export const versus = (t: Tournament, m: number): string => (pairOf(t, m) ?? []).map((n) => nameOf(t.teams[n])).join(" VS ");
export const champion = (t: Tournament): number | null => {
  const last = t.matches.length - 1, w = winnerSide(t.played[last]);
  return w === null ? null : teamAt(t, t.matches[last].sides[w]);
};

// ── The bracket is kept in the browser, so that closing the page doesn't lose it. ──
const KEY = "bracket";
export function save(t: Tournament) {
  const { matches: _, teams, conditions, ...rest } = t;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...rest, teams: teams.map((s) => ({ name: s.name, men: s.men.map((w) => w.id) })), conditions: { ...conditions, place: conditions.place?.id ?? null } }));
  } catch {
    // The browser keeps nothing: the bracket lasts until the page is closed.
  }
}
/** The bracket of last time, or null if there is none or it can't be used any more. */
export function restore(warriors: Warrior[]): Tournament | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!s || !SIZES.includes(s.size)) return null;
    const teams: Squad[] = s.teams.map((x: { name: string; men: string[] }) => ({ name: String(x.name), men: x.men.map((id) => warriors.find((w) => w.id === id)) }));
    const matches = matchesFor(s.size);
    if (teams.length !== s.size || teams.some((x) => !x.men.length || x.men.includes(undefined as never)) || s.played.length !== matches.length) return null;
    return { size: s.size, draw: s.draw, seed: s.seed, played: s.played, teams, matches, conditions: { ...s.conditions, place: PLACES.find((p) => p.id === s.conditions.place) ?? null } };
  } catch {
    return null;
  }
}
