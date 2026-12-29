import type { Squad } from "../../data/roster";
import type { Warrior } from "../../data/schemas";
import { mapName, PLACES, startGap, type Place as Ground } from "../../render/arena/places";
import { isDuel } from "../../sim/bracket/fights";
import { matchesFor, SIZES, type Entry, type Match, type Size } from "../../sim/bracket/tree";
import { SQUAD } from "../../sim/balance";
import type { SquadSetup, Team } from "../../sim/squad/types";
import { nextPlace } from "../duel/rotation";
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
  /** The id of the map it is fought on, dealt before the odds are worked out: the map says how far apart they start. */
  place: string | null;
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
/** Everything the set-up screen remembers. `teams` always has room for 16; a smaller bracket uses the first ones. Two teams are a single fight. */
export interface BracketState extends Conditions {
  size: Size;
  /** The most fighters a team can have: 1 is for duels, man against man. */
  most: number;
  draw: Draw;
  teams: Place[];
  editing: number;
  /** The random button that filled the teams last (empty: none was pressed yet), or null once somebody has changed them by hand. */
  dealt: string | null;
}
export const MOST = Math.max(...SIZES);
/** The number of teams and fighters is remembered from last time. */
const SHAPE = "bracket-shape";
export function newBracketState(): BracketState {
  const state: BracketState = { size: 2, most: 1, draw: "SEEDED", teams: Array.from({ length: MOST }, () => ({ name: "", men: [] })), editing: 0, dealt: null, ...newConditions(300) };
  try {
    const { size, most } = JSON.parse(localStorage.getItem(SHAPE) ?? "{}");
    if (SIZES.includes(size)) state.size = size;
    if (Number.isInteger(most) && most >= 1 && most <= SQUAD.MAX_TEAM) state.most = most;
  } catch {
    // Nothing remembered: a single duel.
  }
  return state;
}
export function keepShape({ size, most }: BracketState) {
  try {
    localStorage.setItem(SHAPE, JSON.stringify({ size, most }));
  } catch {
    // Not remembered: next time starts with a single duel.
  }
}

/** (Every team has a name by the time the bracket starts; see names.ts.) */
export const nameOf = (s: Squad): string => s.name.trim() || teamLine(s.men) || "Empty team";

/** Who is in it, for under the name. Nothing if the name already says so. */
export const membersOf = (s: Squad): string => (s.name.trim() && !(s.men.length === 1 && s.name.startsWith(s.men[0].name)) ? teamLine(s.men) : "");

export const newTournament = (size: Size, draw: Draw, teams: Squad[], conditions: Conditions, seed: number): Tournament => {
  const matches = matchesFor(size);
  return { size, draw, teams, matches, played: matches.map(() => ({ chance: null, typical: [null, null], roll: null, place: null })), conditions, seed };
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
/** What the two teams of a match are called. */
export const labelsOf = (t: Tournament, m: number) => pairOf(t, m)!.map((n) => nameOf(t.teams[n])) as [string, string];
/** Where a match is fought: on the map that was picked, or on one dealt the first time somebody asks. */
export function placeOf(t: Tournament, m: number): Ground {
  const p = t.played[m], place = PLACES.find((x) => x.id === p.place) ?? t.conditions.place ?? nextPlace();
  p.place = place.id;
  return place;
}
export function setupOf(t: Tournament, m: number): SquadSetup {
  const [a, b] = pairOf(t, m)!;
  const place = placeOf(t, m);
  return { teams: [t.teams[a].men, t.teams[b].men], sliders: { ...t.conditions.sliders, distance: startGap(place), map: mapName(place) } };
}
/** Is this match one man against one man? Then it is fought and shown as a duel. */
export const duelAt = (t: Tournament, m: number): boolean => isDuel(pairOf(t, m)!.map((n) => t.teams[n].men) as SquadSetup["teams"]);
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
/** (A single fight is not worth keeping, and must not push out a bracket that is still going on.) */
export function save(t: Tournament) {
  if (t.size === 2) return;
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
    // (Odds without a map are from before the map set the distance: work them out again.)
    for (const p of s.played as Played[]) if (p.roll === null && !PLACES.some((x) => x.id === p.place)) Object.assign(p, { chance: null, typical: [null, null], place: null });
    return { size: s.size, draw: s.draw, seed: s.seed, played: s.played, teams, matches, conditions: { ...s.conditions, place: PLACES.find((p) => p.id === s.conditions.place) ?? null } };
  } catch {
    return null;
  }
}
