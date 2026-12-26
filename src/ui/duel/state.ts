import type { Warrior } from "../../data/schemas";
import { mapName, PLACES, startGap, type Place } from "../../render/arena/places";
import { DEFAULT_SLIDERS, type DuelSliders, type Terrain } from "../../sim/sliders";

/** Where and under what conditions a duel is fought, and how often. */
export interface Conditions {
  sliders: DuelSliders;
  /** The map picked under Terrain, or null for one dealt at random. */
  place: Place | null;
  runs: number;
}
/** Everything the duel flow remembers between screens. */
export interface DuelState extends Conditions {
  a: Warrior | null;
  b: Warrior | null;
}

/** The map this fight happens on also says how far apart they start, and what cover there is. Call it before the fight is worked out. */
export function fightAt(state: Conditions, place: Place) {
  state.sliders.distance = startGap(place);
  state.sliders.map = mapName(place);
}

/** Set the terrain to a map (its id), or to a kind of ground on a random map. */
export function setTerrain(state: Conditions, choice: string) {
  state.place = PLACES.find((p) => p.id === choice) ?? null;
  state.sliders.terrain = state.place ? (state.place.terrain ?? "open") : (choice as Terrain);
}

export function newConditions(runs: number): Conditions {
  const state: Conditions = { sliders: { ...DEFAULT_SLIDERS }, place: null, runs };
  // (`?place=ww2` at the end of the address starts with that map picked.)
  const asked = new URLSearchParams(location.search).get("place");
  if (asked && PLACES.some((p) => p.id === asked)) setTerrain(state, asked);
  return state;
}

export const newDuelState = (): DuelState => ({ a: null, b: null, ...newConditions(1000) });
