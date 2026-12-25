import type { Warrior } from "../../data/schemas";
import { PLACES, type Place } from "../../render/arena/places";
import { DEFAULT_SLIDERS, type DuelSliders, type Terrain } from "../../sim/sliders";

/** Everything the duel flow remembers between screens. */
export interface DuelState {
  a: Warrior | null;
  b: Warrior | null;
  sliders: DuelSliders;
  /** The map picked under Terrain, or null for one dealt at random. */
  place: Place | null;
  runs: number;
}

/** Set the terrain to a map (its id), or to a kind of ground on a random map. */
export function setTerrain(state: DuelState, choice: string) {
  state.place = PLACES.find((p) => p.id === choice) ?? null;
  state.sliders.terrain = state.place ? (state.place.terrain ?? "open") : (choice as Terrain);
}

export function newDuelState(): DuelState {
  const state: DuelState = { a: null, b: null, sliders: { ...DEFAULT_SLIDERS }, place: null, runs: 1000 };
  // (`?place=ww2` at the end of the address starts with that map picked.)
  const asked = new URLSearchParams(location.search).get("place");
  if (asked && PLACES.some((p) => p.id === asked)) setTerrain(state, asked);
  return state;
}
