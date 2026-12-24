/**
 * Weather and the time of day. A battle opens at some hour; the sun moves on, fog lifts, and night stops the fighting.
 * A field without a sky has clear weather and an endless afternoon. All numbers live in balance.ts under WEATHER AND DAYLIGHT.
 */
import type { Firearm, Regiment } from "../data/schemas";
import * as B from "./balance";
import { between, makeRng } from "./rng";

export type FieldWeather = "clear" | "heat" | "rain" | "mud" | "fog";
export interface Sky { weather: FieldWeather; /** The hour the battle opens, such as 9.5 for half past nine. */ start: number }

export type WeatherChoice = "random" | FieldWeather;
export type HourChoice = "random" | "morning" | "noon" | "evening";
export interface SkyChoice { weather: WeatherChoice; hour: HourChoice }
export const WEATHER_CHOICES: { id: WeatherChoice; label: string }[] = [
  { id: "random", label: "RANDOM" }, { id: "clear", label: "CLEAR" }, { id: "heat", label: "HEAT" }, { id: "rain", label: "RAIN" }, { id: "mud", label: "MUD" }, { id: "fog", label: "FOG" },
];
export const HOUR_CHOICES: { id: HourChoice; label: string }[] = [
  { id: "random", label: "RANDOM" }, { id: "morning", label: "MORNING" }, { id: "noon", label: "NOON" }, { id: "evening", label: "LATE AFTERNOON" },
];
export const WEATHER_NAMES: Record<FieldWeather, string> = { clear: "Clear", heat: "Fierce heat", rain: "Rain", mud: "Deep mud", fog: "Morning fog" };

/** `own` is the known weather of a real battlefield: whatever the player leaves on random is then as it was that day. */
export function makeSky(choice: SkyChoice, seed: number, own?: Sky): Sky {
  const rng = makeRng(seed ^ 0x2c1b3c6d);
  const roll = rng(), when = rng(), minutes = between(rng, 0, 1);
  // Good fighting weather is the most common: generals chose their days.
  const weather = choice.weather === "random" ? own?.weather ?? (["clear", "clear", "clear", "heat", "rain", "mud", "fog"] as const)[Math.floor(roll * 7)] : choice.weather;
  if (own && choice.hour === "random") return { weather, start: own.start };
  const hour = choice.hour === "random" ? (weather === "fog" ? "morning" : (["morning", "morning", "noon", "evening"] as const)[Math.floor(when * 4)]) : choice.hour;
  const [from, to] = B.START_HOURS[hour];
  return { weather, start: Math.round((from + (to - from) * minutes) * 4) / 4 };
}

/** The hour of the day at this point in the battle. */
export const hourAt = (sky: Sky, t: number) => sky.start + (t * B.DAY_SCALE) / 3600;
/** Battle seconds until it is too dark to fight. */
export const nightfall = (sky: Sky | undefined) => (sky ? ((B.DARK_HOUR - sky.start) * 3600) / B.DAY_SCALE : Infinity);
/** 1 = full daylight, 0 = night. */
export const daylight = (sky: Sky | undefined, t: number) => (sky ? Math.max(0, Math.min(1, (B.DARK_HOUR - hourAt(sky, t)) / (B.DARK_HOUR - B.DUSK_HOUR))) : 1);
export function clockTime(hour: number): string {
  const h = Math.floor(hour), m = Math.floor((hour - h) * 60);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h % 24 < 12 ? "AM" : "PM"}`;
}
/** How thick the fog still is: 1 at first light, 0 once the sun has burned it off. */
export const fogLeft = (sky: Sky | undefined, t: number) => (sky?.weather === "fog" ? Math.max(0, 1 - ((t * B.DAY_SCALE) / 3600) / B.FOG_LIFTS_HOURS) : 0);

/** What the weather and the light are doing to everyone right now. */
export interface Conditions {
  /** How far a man can make out a regiment on open ground. */
  sight: number;
  /** Tiredness builds up this many times faster. */
  tire: number;
  speed: (type: Regiment["type"]) => number;
  /** Share of the usual shock a charge keeps. */
  charge: number;
  /** Share of the usual effect of a volley. */
  shoot: (weapon: Firearm | undefined) => number;
}
export function conditions(sky: Sky | undefined, t: number): Conditions {
  const w = sky?.weather ?? "clear", light = daylight(sky, t), fog = fogLeft(sky, t);
  const clear = w === "rain" ? B.RAIN_SIGHT : B.CLEAR_SIGHT;
  return {
    sight: (clear + (B.FOG_SIGHT - clear) * Math.sqrt(fog)) * (B.NIGHT_SIGHT + (1 - B.NIGHT_SIGHT) * light),
    tire: B.WEATHER_TIRES[w],
    speed: (type) => (B.WEATHER_SPEED[w] ?? {})[type] ?? 1,
    charge: B.WEATHER_CHARGE[w],
    shoot: (weapon) => (B.WEATHER_SHOOTING[w][weapon ?? "bow"] ?? 1) * (B.DUSK_AIM + (1 - B.DUSK_AIM) * light),
  };
}
