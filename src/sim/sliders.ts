/** The knobs the user can turn before a duel. */
import { START_DISTANCE } from "./balance";
import type { MapName } from "./cover/things";

export type Terrain = "open" | "forest" | "hills" | "mud";
export type Weather = "clear" | "rain" | "fog" | "heat";

export interface DuelSliders {
  terrain: Terrain;
  weather: Weather;
  /** Starting gap between the fighters, in metres. In the game the map sets it (see startGap in places.ts). */
  distance: number;
  /** One of the bigger maps, which have cover of their own (MAP_COVER in balance.ts). Left out = a few pieces at random. */
  map?: MapName;
  /** 0 = pure stats, 100 = chaos. */
  randomness: number;
  /** 0 = ignore X-factors, 1 = normal, 2 = double them. */
  xFactorWeight: number;
}

export const DEFAULT_SLIDERS: DuelSliders = {
  terrain: "open",
  weather: "clear",
  distance: START_DISTANCE,
  randomness: 50,
  xFactorWeight: 1,
};
