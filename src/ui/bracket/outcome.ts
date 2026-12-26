import { BRACKET } from "../../sim/balance";
import type { Team } from "../../sim/squad/types";
import { el } from "../dom";
import { nameOf, pairOf, winnerSide, type Tournament } from "./state";

export const share = (chance: number, side: Team) => (side ? 100 - chance : chance);

/** After a match: what the odds were, and where the dice fell. */
export function outcome(t: Tournament, m: number): HTMLElement {
  const p = t.played[m], won = winnerSide(p), pair = pairOf(t, m);
  if (won === null || p.chance === null || !pair) return el("div", {});
  const chance = share(p.chance, won), [a, b] = pair.map((n) => nameOf(t.teams[n])), story = chance <= BRACKET.UPSET ? "UPSET! " : chance < 50 ? "THE UNDERDOG! " : "";
  return el("div", { class: "bracket-outcome" },
    el("p", { class: "bracket-won" }, `${story}${[a, b][won].toUpperCase()} HAD A ${chance}% CHANCE`),
    el("div", { class: "split bracket-odds" }, el("div", { class: "split-a", style: `width:${p.chance}%` }), el("div", { class: "split-b", style: `width:${100 - p.chance}%` }), el("i", { class: "bracket-mark", style: `left:${p.roll! - 0.5}%` })),
    el("div", { class: "split-labels" }, el("span", { class: "side-a-text" }, `${a} ${p.chance}%`), el("span", {}, `DICE: ${p.roll}`), el("span", { class: "side-b-text" }, `${100 - p.chance}% ${b}`)));
}
