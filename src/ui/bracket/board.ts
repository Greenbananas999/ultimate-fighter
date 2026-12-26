import { BRACKET } from "../../sim/balance";
import { roundName, topToBottom } from "../../sim/bracket/tree";
import type { Team } from "../../sim/squad/types";
import { el } from "../dom";
import { teamLine } from "../squad/state";
import { bottomBar, type Choice } from "./bar";
import { outcome, share } from "./outcome";
import { champion, membersOf, nameOf, nextMatch, pairOf, teamAt, versus, winnerSide, type Tournament } from "./state";

/** The bracket itself: who beat whom, and who is next. The odds of a match show only once it has been fought. `look` is a played match to show the result of. */
export function renderBoard(root: HTMLElement, t: Tournament, look: number | null, go: { watch: (match: number) => void; setup: () => void; again: () => void; menu: () => void }, problem?: string) {
  const top = el("section", {}), tree = el("section", { class: "bracket-tree", style: `--rounds:${t.matches[t.matches.length - 1].round + 1}` });
  const name = (n: number) => nameOf(t.teams[n]), seedTag = (n: number) => (t.draw === "SEEDED" ? `${n + 1}` : "");
  let shown = look;

  /** The result of the match that was clicked. */
  const drawTop = () => {
    if (shown === null || winnerSide(t.played[shown]) === null) return top.replaceChildren();
    const m = shown, again = el("button", { class: "back watch" }, "▶ WATCH THIS FIGHT AGAIN");
    again.addEventListener("click", () => go.watch(m));
    top.replaceChildren(el("div", { class: "bracket-now" }, el("p", { class: "meta" }, `${roundName(t.matches[m].round, t.matches)} · ${versus(t, m)}`), outcome(t, m), el("div", { class: "actions" }, again)));
  };

  const row = (m: number, s: Team) => {
    const n = teamAt(t, t.matches[m].sides[s]), p = t.played[m], won = winnerSide(p), upset = won === s && p.chance !== null && share(p.chance, s) <= BRACKET.UPSET;
    return el("div", { class: `bracket-side ${n === null ? "open" : won === null ? "" : won === s ? "won" : "lost"}` }, el("span", { class: "bracket-seed" }, n === null ? "" : seedTag(n)), el("span", { class: "bracket-team" }, n === null ? "—" : name(n)), el("span", { class: "bracket-chance" }, won === null || p.chance === null ? "" : `${upset ? "⚡" : ""}${share(p.chance, s)}%`));
  };
  /** Every round is a column. A match stands level with the middle of the teams that can still get there. */
  const drawTree = () => {
    const lines = topToBottom(t.size), from = (m: number): number[] => t.matches[m].sides.flatMap((e) => ("seed" in e ? [lines.indexOf(e.seed)] : from(e.match)));
    const last = t.matches[t.matches.length - 1].round;
    tree.replaceChildren(
      ...Array.from({ length: last + 1 }, (_, r) => el("h2", { style: `grid-column:${r + 1};grid-row:1` }, roundName(r, t.matches))),
      ...t.matches.map((x, m) => {
        const rows = from(m), a = Math.min(...rows), b = Math.max(...rows), pair = pairOf(t, m);
        const box = el("button", { class: `bracket-match ${m === shown ? "on" : ""} ${m === next ? "next" : ""}`, title: pair ? pair.map((n) => `${name(n)}: ${teamLine(t.teams[n].men)}`).join("\n") : "The teams aren't known yet" }, row(m, 0), row(m, 1));
        box.disabled = winnerSide(t.played[m]) === null;
        box.addEventListener("click", () => {
          shown = m;
          drawTop();
          drawTree();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
        // The line to the next match: down from the upper of its two feeders and up from the lower one, or straight on if the other team was waiting.
        const into = t.matches.find((y) => y.sides.some((e) => "match" in e && e.match === m)), waited = into?.sides.some((e) => "seed" in e), first = into && "match" in into.sides[0] && into.sides[0].match === m;
        const line = `${!into ? "" : waited ? "straight" : first ? "down" : "up"} ${x.sides.some((e) => "match" in e) ? "fed" : ""}`;
        return el("div", { class: `bracket-cell ${line}`, style: `grid-column:${x.round + 1};grid-row:${a + 2} / ${b + 3}` }, box);
      }));
  };
  const winner = champion(t), next = nextMatch(t);
  const crown = el("section", { class: "verdict bracket-crown" });
  if (winner !== null) {
    // The least likely win of the whole bracket.
    const upsets = t.matches.map((_, m) => ({ m, w: winnerSide(t.played[m])! })).map(({ m, w }) => ({ m, w, chance: share(t.played[m].chance!, w) })).sort((a, b) => a.chance - b.chance), big = upsets[0], pair = pairOf(t, big.m)!;
    crown.replaceChildren(el("p", { class: "meta" }, "CHAMPION"), el("div", { class: "banner green" }, name(winner).toUpperCase()), el("p", { class: "verdict-pct" }, membersOf(t.teams[winner])),
      ...(big.chance < 50 ? [el("p", { class: "meta" }, `BIGGEST SURPRISE: ${name(pair[big.w])} beat ${name(pair[1 - big.w])} with a ${big.chance}% chance`)] : []));
  }
  const change: Choice = { label: "⚙ CHANGE THE TEAMS", go: go.setup };
  const { bar } = next !== null
    ? bottomBar({ label: next === 0 ? "▶ FIRST FIGHT" : "▶ NEXT FIGHT", sub: versus(t, next), go: () => go.watch(next) }, change)
    : bottomBar({ label: "↻ SAME TEAMS AGAIN", sub: "a new draw and new dice", go: go.again }, change);
  const back = el("button", { class: "back", title: "The bracket is kept, and you can go on with it later" }, "◀ MAIN MENU");
  back.addEventListener("click", go.menu);
  root.replaceChildren(el("header", { class: "title" }, el("h1", {}, "BRACKET"), el("p", {}, `// ${t.size} TEAMS. CLICK A FINISHED MATCH TO SEE THE ODDS IT HAD.`)), back, problem ? el("p", { class: "hint" }, problem) : "", crown, top, tree, bar);
  drawTop();
  drawTree();
}
