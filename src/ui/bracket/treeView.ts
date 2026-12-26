import { BRACKET } from "../../sim/balance";
import { roundName, topToBottom } from "../../sim/bracket/tree";
import type { Team } from "../../sim/squad/types";
import { el } from "../dom";
import { teamLine } from "../squad/state";
import { share } from "./outcome";
import { nameOf, nextMatch, pairOf, teamAt, winnerSide, type Tournament } from "./state";

export interface TreeLook {
  /** The match picked out by a click. */
  shown?: number | null;
  /** The match that has just been fought: its winner moves on before your eyes. */
  fresh?: number | null;
  onPick?: (match: number) => void;
}
/** The smallest the tree is shrunk to so that all of it can be seen at once. */
const SMALLEST = 0.6;

export const treeFor = (t: Tournament) => el("section", { class: "bracket-tree", style: `--rounds:${t.matches[t.matches.length - 1].round + 1}` });

/** Draws the bracket: every round is a column, and a match stands level with the middle of the teams that can still get there. The odds show only once a match is over. */
export function drawTree(tree: HTMLElement, t: Tournament, { shown = null, fresh = null, onPick }: TreeLook = {}) {
  const lines = topToBottom(t.size), from = (m: number): number[] => t.matches[m].sides.flatMap((e) => ("seed" in e ? [lines.indexOf(e.seed)] : from(e.match)));
  const last = t.matches[t.matches.length - 1].round, next = nextMatch(t), name = (n: number) => nameOf(t.teams[n]);
  const row = (m: number, s: Team) => {
    const entry = t.matches[m].sides[s], n = teamAt(t, entry), p = t.played[m], won = winnerSide(p), upset = won === s && p.chance !== null && share(p.chance, s) <= BRACKET.UPSET;
    const moved = fresh !== null && ("match" in entry && entry.match === fresh ? "moves-in" : m === fresh ? "just-played" : "");
    return el("div", { class: `bracket-side ${n === null ? "open" : won === null ? "" : won === s ? "won" : "lost"} ${moved || ""}` },
      el("span", { class: "bracket-seed" }, n !== null && t.draw === "SEEDED" ? `${n + 1}` : ""), el("span", { class: "bracket-team" }, n === null ? "—" : name(n)),
      el("span", { class: "bracket-chance" }, won === null || p.chance === null ? "" : `${upset ? "⚡" : ""}${share(p.chance, s)}%`));
  };
  tree.replaceChildren(
    ...Array.from({ length: last + 1 }, (_, r) => el("h2", { style: `grid-column:${r + 1};grid-row:1` }, roundName(r, t.matches))),
    ...t.matches.map((x, m) => {
      const rows = from(m), a = Math.min(...rows), b = Math.max(...rows), pair = pairOf(t, m);
      const box = el("button", { class: `bracket-match ${m === shown ? "on" : ""} ${m === next ? "next" : ""}`, title: pair ? pair.map((n) => `${name(n)}: ${teamLine(t.teams[n].men)}`).join("\n") : "The teams aren't known yet" }, row(m, 0), row(m, 1));
      box.disabled = !onPick || winnerSide(t.played[m]) === null;
      if (onPick) box.addEventListener("click", () => onPick(m));
      // The line to the next match: down from the upper of its two feeders and up from the lower one.
      const into = t.matches.find((y) => y.sides.some((e) => "match" in e && e.match === m)), first = into && "match" in into.sides[0] && into.sides[0].match === m;
      const line = `${!into ? "" : first ? "down" : "up"} ${x.sides.some((e) => "match" in e) ? "fed" : ""}`;
      return el("div", { class: `bracket-cell ${line}`, style: `grid-column:${x.round + 1};grid-row:${a + 2} / ${b + 3}` }, box);
    }));
}

/** Shrinks the tree, if need be, so that all of it fits above the bar at the bottom of the window. Call it once both are on the page. */
export function fitTree(tree: HTMLElement, bar: HTMLElement, smallest = SMALLEST) {
  const room = () => bar.getBoundingClientRect().top - tree.getBoundingClientRect().top - window.scrollY, tall = () => tree.getBoundingClientRect().height;
  let zoom = 1;
  tree.style.setProperty("zoom", "1");
  // (A few goes, because not everything in it shrinks by quite the same share.)
  for (let i = 0; i < 3 && tall() > room() && zoom > smallest; i++) tree.style.setProperty("zoom", String((zoom = Math.max(smallest, (zoom * room()) / tall() - 0.005))));
}
