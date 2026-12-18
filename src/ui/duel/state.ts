import type { Warrior } from "../../data/schemas";
import { DEFAULT_SLIDERS, type DuelSliders } from "../../sim/sliders";

/** Everything the duel flow remembers between screens. */
export interface DuelState {
  a: Warrior | null;
  b: Warrior | null;
  sliders: DuelSliders;
  runs: number;
}

export function newDuelState(): DuelState {
  return { a: null, b: null, sliders: { ...DEFAULT_SLIDERS }, runs: 1000 };
}
