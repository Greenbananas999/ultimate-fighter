/**
 * How loud everything is, and what each place sounds like. Turn the knobs here.
 * All the recordings are about equally loud by themselves; these numbers put them in proportion. 1 = as loud as a gun.
 * A name stands for every recording that starts with it: "gun" is all guns, unless "gun-silenced" has a line of its own.
 */
import type { Place } from "../render/arena/places";

const LOUD: Record<string, number> = {
  gun: 0.95, "gun-silenced": 0.3,
  clash: 0.5, shield: 0.55, hit: 0.55, "hit-bullet": 0.42,
  swing: 0.22, "swing-heavy": 0.28,
  bow: 0.4, nock: 0.12, "arrow-pass": 0.22, "arrow-stick": 0.35, "bullet-pass": 0.25, strike: 0.3,
  draw: 0.25, mag: 0.2, slide: 0.2, pump: 0.28, bolt: 0.22, cock: 0.2, shell: 0.15, ramrod: 0.14, butt: 0.14,
  step: 0.12, "body-fall": 0.5, drop: 0.22,
  effort: 0.2, hurt: 0.3, die: 0.42, shout: 0.32,
};
export function loudness(sound: string): number {
  return LOUD[sound] ?? LOUD[sound.split("-")[0]] ?? 0.3;
}

/** A sound this far from the camera (metres) is as loud as it gets. Beyond that it fades: 1 = as fast as in real life, 0 = not at all. */
export const NEAR = 6;
const FADES: Record<string, number> = { gun: 0.35, step: 1.1, effort: 0.8, cock: 1, ramrod: 1, shell: 1, nock: 1 };
export const fading = (sound: string) => FADES[sound.split("-")[0]] ?? 0.6;
/** Far sounds are duller as well: by this many metres the brightest third is gone. */
export const DULL = 60;
/** How far to the left or right a sound can go (1 = only one ear hears it). */
export const WIDE = 0.65;
/** Slow motion makes sounds deeper and longer: 0 = not at all, 1 = as slow as the picture. */
export const SLOW_PITCH = 0.42;
/** No two blows sound quite alike: each is played up to this much higher or lower. */
export const VARY = 0.05;
/** At most this many sounds at once. When it is crowded, the quiet ones are left out. */
export const VOICES = 40;

/** What feet sound like on each ground picture. */
export type Footing = "dirt" | "stone" | "grass" | "leaves" | "snow" | "mud";
const FOOTING: Record<string, Footing> = { cobbles: "stone", shingle: "stone", gravel: "stone", snow: "snow", dirtysnow: "snow", leaves: "leaves", litter: "leaves", needles: "leaves", mud: "mud", moss: "grass", drygrass: "grass", thingrass: "grass", petals: "grass" };
/** The ground this far from the middle (metres). */
export const footing = (place: Place, far: number): Footing => FOOTING[place.ground[far < place.worn ? 1 : 0]] ?? "dirt";

/** What is heard all the time, and how loud; and the echo: how long it rings (seconds) and how strong it is. */
export interface Air {
  air: [sound: "wind" | "birds" | "crickets" | "water" | "crowd", loud: number][];
  echo: [secs: number, strong: number];
}
export const AIR: Record<Place["id"], Air> = {
  cliff: { air: [["wind", 0.17], ["water", 0.085]], echo: [1.6, 0.08] },
  pines: { air: [["crickets", 0.06], ["water", 0.051]], echo: [1.3, 0.12] },
  woods: { air: [["birds", 0.06], ["wind", 0.068]], echo: [0.9, 0.12] },
  pass: { air: [["wind", 0.272]], echo: [2.2, 0.14] },
  savanna: { air: [["birds", 0.043], ["wind", 0.085]], echo: [0.4, 0.04] },
  desert: { air: [["wind", 0.204]], echo: [0.5, 0.06] },
  blossom: { air: [["birds", 0.085], ["water", 0.034]], echo: [0.5, 0.06] },
  jungle: { air: [["birds", 0.085], ["crickets", 0.034]], echo: [0.7, 0.1] },
  fjord: { air: [["wind", 0.17], ["water", 0.102]], echo: [2.2, 0.12] },
  sands: { air: [["crowd", 0.153]], echo: [1.3, 0.2] },
  medieval: { air: [["birds", 0.051], ["wind", 0.068]], echo: [0.5, 0.16] },
  hamlet: { air: [["birds", 0.051], ["wind", 0.085]], echo: [0.5, 0.13] },
  ww2: { air: [["wind", 0.136]], echo: [0.7, 0.22] },
  iraq: { air: [["wind", 0.153]], echo: [0.6, 0.2] },
};
/** The crowd in the arena roars at every death: this many times as loud as before, dying away again over so many seconds. */
export const ROAR = 3.5, ROAR_LASTS = 5;
