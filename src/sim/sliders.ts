/** The knobs the user can turn before a duel. */
export type Terrain = "open" | "forest" | "hills" | "mud";
export type Weather = "clear" | "rain" | "fog" | "heat";

export interface DuelSliders {
  terrain: Terrain;
  weather: Weather;
  /** Starting gap between the fighters, in metres. */
  distance: number;
  /** 0 = pure stats, 100 = chaos. */
  randomness: number;
  /** 0 = ignore X-factors, 1 = normal, 2 = double them. */
  xFactorWeight: number;
}

export const DEFAULT_SLIDERS: DuelSliders = {
  terrain: "open",
  weather: "clear",
  distance: 30,
  randomness: 50,
  xFactorWeight: 1,
};
