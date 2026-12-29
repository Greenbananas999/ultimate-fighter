import { roundName } from "../../sim/bracket/tree";
import { el } from "../dom";
import { bottomBar, type Choice } from "./bar";
import { outcome, share } from "./outcome";
import { champion, membersOf, nameOf, nextMatch, pairOf, versus, winnerSide, type Tournament } from "./state";
import { drawTree, fitTree, treeFor } from "./treeView";

/** The bracket itself: who beat whom, and who is next. The odds of a match show only once it has been fought. `look` is a played match to show the result of. */
export function renderBoard(root: HTMLElement, t: Tournament, look: number | null, go: { watch: (match: number) => void; setup: () => void; again: () => void; stats: (match: number) => (() => void) | null; menu: () => void; onward?: () => Choice[] }, problem?: string) {
  const top = el("section", {}), tree = treeFor(t);
  const name = (n: number) => nameOf(t.teams[n]);
  let shown = look;

  /** The result of the match that was clicked. */
  const drawTop = () => {
    if (shown === null || winnerSide(t.played[shown]) === null) return top.replaceChildren();
    const m = shown, again = el("button", { class: "back watch" }, "▶ WATCH THIS FIGHT AGAIN");
    again.addEventListener("click", () => go.watch(m));
    const stats = go.stats(m), more = stats ? el("button", { class: "back" }, "FULL STATS") : "";
    if (more) more.addEventListener("click", stats!);
    top.replaceChildren(el("div", { class: "bracket-now" }, el("p", { class: "meta" }, `${roundName(t.matches[m].round, t.matches)} · ${versus(t, m)}`), outcome(t, m), el("div", { class: "actions" }, again, more)));
  };

  const draw = () => drawTree(tree, t, { shown, onPick: (m) => {
    shown = m;
    drawTop();
    draw();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } });
  const winner = champion(t), next = nextMatch(t);
  const crown = el("section", { class: "verdict bracket-crown" });
  if (winner !== null) {
    // The least likely win of the whole bracket.
    const upsets = t.matches.map((_, m) => ({ m, w: winnerSide(t.played[m])! })).map(({ m, w }) => ({ m, w, chance: share(t.played[m].chance!, w) })).sort((a, b) => a.chance - b.chance), big = upsets[0], pair = pairOf(t, big.m)!;
    crown.replaceChildren(el("p", { class: "meta" }, "CHAMPION"), el("div", { class: "banner green" }, name(winner).toUpperCase()), el("p", { class: "verdict-pct" }, membersOf(t.teams[winner])),
      ...(big.chance < 50 ? [el("p", { class: "meta" }, `BIGGEST SURPRISE: ${name(pair[big.w])} beat ${name(pair[1 - big.w])} with a ${big.chance}% chance`)] : []));
  }
  const change: Choice = { label: "⚙ CHANGE THE TEAMS", go: go.setup };
  const [first, ...others] = go.onward?.() ?? [];
  const { bar } = next !== null
    ? bottomBar({ label: "START FIGHT ▶", sub: versus(t, next), go: () => go.watch(next) }, change)
    : first ? bottomBar(first, ...others, { label: "↻ SAME TEAMS AGAIN", go: go.again })
    : bottomBar({ label: "↻ SAME TEAMS AGAIN", sub: "a new draw and new dice", go: go.again }, change);
  const back = el("button", { class: "back", title: "The bracket is kept, and you can go on with it later" }, "◀ MAIN MENU");
  back.addEventListener("click", go.menu);
  root.replaceChildren(el("header", { class: "title" }, el("h1", {}, "BRACKET"), el("p", {}, `// ${t.size} TEAMS. CLICK A FINISHED MATCH TO SEE THE ODDS IT HAD.`)), back, problem ? el("p", { class: "hint" }, problem) : "", crown, top, tree, bar);
  drawTop();
  draw();
  fitTree(tree, bar);
}
