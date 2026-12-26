/**
 * How loud everything is, and what each place sounds like. Turn the knobs here.
 * All the recordings are about equally loud by themselves; these numbers put them in proportion. 1 = as loud as a gun.
 * A name stands for every recording that starts with it: "gun" is all guns, unless "gun-silenced" has a line of its own.
 */
import type { Place } from "../render/arena/places";

const LOUD: Record<string, number> = {
  gun: 0.95, "gun-silenced": 0.3,
  clash: 0.5, shield: 0.55, hit: 0.55, "hit-bullet": 0.42,
  swing: 0.3, "swing-heavy": 0.36,
  bow: 0.4, nock: 0.12, "arrow-pass": 0.22, "arrow-stick": 0.35, "bullet-pass": 0.25, strike: 0.3,
  draw: 0.25, mag: 0.2, slide: 0.2, pump: 0.28, bolt: 0.22, cock: 0.2, shell: 0.15, ramrod: 0.14, butt: 0.14,
  step: 0.2, "body-fall": 0.5, drop: 0.22,
  gear: 0.2,
  drum: 0.42, weight: 0.6,
  effort: 0.2, hurt: 0.3, die: 0.42,
};
export function loudness(sound: string): number {
  return LOUD[sound] ?? LOUD[sound.split("-")[0]] ?? 0.3;
}

/** A sound this far from the camera (metres) is as loud as it gets. Beyond that it fades: 1 = as fast as in real life, 0 = not at all. */
export const NEAR = 6;
const FADES: Record<string, number> = { gun: 0.35, step: 1, gear: 0.9, drum: 0, weight: 0.2, effort: 0.6, cock: 1, ramrod: 1, shell: 1, nock: 1 };
export const fading = (sound: string) => FADES[sound.split("-")[0]] ?? 0.6;
/** Far sounds are duller as well: by this many metres the brightest third is gone. */
export const DULL = 60;
/** How far to the left or right a sound can go (1 = only one ear hears it). */
export const WIDE = 0.65;
/** Slow motion makes sounds deeper and longer: 0 = not at all, 1 = as slow as the picture. */
export const SLOW_PITCH = 0.42;
/** No two blows sound quite alike: each is played up to this much higher or lower. */
export const VARY = 0.05;
/** ... and up to this many decibels louder or softer. */
export const VARY_LOUD = 1.5;
/** Seconds in which the sound swells up when a fight begins (or is wound back), and dies away before the last picture. */
export const EASE_IN = 0.5, EASE_OUT = 1.3;
/** These step back for a moment when something loud happens, so that a blow stands alone: down to this share, for so many seconds. */
export const MEEK = ["step", "gear", "shell", "nock"], MEEK_SHARE = 0.4, MEEK_FOR = 0.2;
/** ... and only this share of them reaches the echo: nobody hears a footstep come back from the hills. */
export const MEEK_ECHO = 0.3;
/** What counts as loud. */
export const LOUD_ENOUGH = 0.25;
/** At most this many sounds at once. When it is crowded, the quiet ones are left out. */
export const VOICES = 40;

/** What feet sound like on each ground picture. */
export type Footing = "dirt" | "stone" | "grass" | "leaves" | "snow" | "mud";
const FOOTING: Record<string, Footing> = { cobbles: "stone", shingle: "stone", gravel: "stone", ice: "stone", snow: "snow", dirtysnow: "snow", leaves: "leaves", litter: "leaves", needles: "leaves", mud: "mud", moss: "grass", drygrass: "grass", thingrass: "grass", petals: "grass" };
/** The ground this far from the middle (metres). */
export const footing = (place: Place, far: number): Footing => FOOTING[place.ground[far < place.worn ? 1 : 0]] ?? "dirt";

/** The echo of each place: how long it rings (seconds) and how strong it is. There is no wind, water or crowd: only the fighters are heard. */
export interface Echo {
  echo: [secs: number, strong: number];
}
export const ECHO: Record<Place["id"], Echo> = {
  cliff: { echo: [1.6, 0.08] },
  pines: { echo: [1.3, 0.12] },
  woods: { echo: [0.9, 0.12] },
  pass: { echo: [2.2, 0.14] },
  savanna: { echo: [0.4, 0.04] },
  desert: { echo: [0.5, 0.06] },
  blossom: { echo: [0.5, 0.06] },
  jungle: { echo: [0.7, 0.1] },
  fjord: { echo: [2.2, 0.12] },
  sands: { echo: [1.3, 0.2] },
  medieval: { echo: [0.5, 0.16] },
  hamlet: { echo: [0.5, 0.13] },
  ww2: { echo: [0.7, 0.22] },
  iraq: { echo: [0.6, 0.2] },
  ice: { echo: [1.5, 0.1] },
  bamboo: { echo: [1.1, 0.1] },
  heath: { echo: [0.9, 0.06] },
  beach: { echo: [0.4, 0.04] },
  lava: { echo: [1.2, 0.08] },
  poppies: { echo: [0.4, 0.03] },
  steppe: { echo: [0.4, 0.03] },
  canyon: { echo: [2.4, 0.18] },
  noman: { echo: [0.5, 0.04] },
  harvest: { echo: [0.4, 0.04] },
  castle: { echo: [0.7, 0.05] },
  wall: { echo: [1.4, 0.1] },
};
