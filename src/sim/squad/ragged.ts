/**
 * Men who fight as one are still not one man. Each hears the order a moment sooner or later than the next, walks at a pace of his
 * own, drifts a little out of his place and back again, and strikes when he sees his chance. How much depends on how well he is
 * trained. Every number is under TACTICS in balance.ts.
 */
import { TACTICS as T } from "../balance";
import { between, type Rng } from "../rng";
import type { Man } from "./man";

/** What sets a man apart from the others in his line. Drawn once, when it forms. */
export interface Own {
  /** Where he is in his drifting to and fro, and how quickly he drifts. */
  phase: number;
  quick: number;
  /** How many seconds he is behind the line when it starts, stops or turns. */
  lag: number;
}
export const makeOwn = (m: Man, rng: Rng): Own => ({ phase: rng() * 100, quick: between(rng, 0.8, 1.25), lag: rng() * T.LAGS * ragged(m) });

/** From 0 (hardly trained) to 1 (the best there are). */
export const drilled = (training: number) => Math.max(0, Math.min(1, (training - T.RAW) / (T.DRILLED - T.RAW)));
const by = (range: [number, number], m: Man) => range[0] + (range[1] - range[0]) * drilled(m.w.stats.training);
/** How far from perfect he is, as a share of the numbers below. */
export const ragged = (m: Man) => by(T.RAGGED, m);

/** How far out of his place he has drifted (metres ahead and to the right), and how far he looks to the side (radians). Two slow waves that never quite repeat. */
export function drift(m: Man, t: number) {
  const { phase, quick } = m.own!, wave = (k: number) => 0.6 * Math.sin(t * quick * 0.9 + phase * k) + 0.4 * Math.sin(t * quick * 2.1 + phase * k * 1.7), much = ragged(m);
  // (With an enemy in front of him he minds his place, or a man with a short sword would never get to use it.)
  return { ahead: wave(1) * T.DRIFTS[0] * much * (m.met ? T.MINDS_HIS_PLACE : 1), right: wave(2.3) * T.DRIFTS[1] * much, looks: wave(3.1) * T.LOOKS * much };
}
/** An order is given: how long until he does it? Most are quick, and now and then one is late. */
export const hears = (m: Man, rng: Rng, within: [number, number]) => by(within, m) * rng() ** 1.4;
/** His own rhythm: times how long a blow or a loading takes. On average 1. */
export const rhythm = (m: Man, rng: Rng, by: number) => 1 + (rng() * 2 - 1) * by * ragged(m);
