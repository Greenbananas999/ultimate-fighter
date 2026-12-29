import { roundName } from "../../sim/bracket/tree";
import type { Loading } from "../duel/loading";
import { tape } from "../duel/tape";
import { el } from "../dom";
import { duelAt, pairOf, type Tournament } from "./state";
import { historyNotes } from "./historyNotes";
import { teamCard } from "./teamCard";
import { drawTree, fitTree, treeFor } from "./treeView";

/** Milliseconds before the winner of the last fight moves on, and how long the bracket and the two teams stay up at the very least, so that the history can be read (a click goes on sooner). The tree may shrink further here than elsewhere (SMALLEST), to leave room for the teams. */
const MOVE_AFTER = 700, LOOK = 8000, SMALLEST = 0.45;

export interface Curtain extends Loading {
  /** Resolves when there has been time to see the bracket change. The heavy work waits for it, so that the movement is smooth. */
  seen: Promise<void>;
}

/** Between two fights: the bracket, with the last winner moving on, and who meets next, while that fight loads. It lies over the page. A single fight has no bracket to show, only the two teams, or two men side by side with their stats and weapons. */
export function bracketCurtain(t: Tournament, m: number, justPlayed: number | null): Curtain {
  const pair = pairOf(t, m)!, [a, b] = pair.map((n) => t.teams[n].men), notes = historyNotes(a, b), single = t.size === 2 && duelAt(t, m), tree = treeFor(t), fill = el("div", { class: "fill" });
  const bar = el("div", { class: "loading-line", role: "progressbar", "aria-label": "The fight is loading" }, fill);
  const hint = el("p", { class: "loading-hint" }, "CLICK TO START SOONER");
  const screen = el("div", { class: "duel-loading-screen bracket-curtain" }, el("div", { class: "curtain-page" },
    el("p", { class: "meta" }, t.size === 2 ? "UP NEXT" : `UP NEXT · ${roundName(t.matches[m].round, t.matches)}`),
    single ? tape(a[0], b[0], notes) : el("div", { class: "team-cards" }, teamCard(t, pair[0], 0), el("span", { class: "vs" }, "VS"), teamCard(t, pair[1], 1)),
    single ? "" : notes,
    t.size === 2 ? "" : tree),
    hint,
    bar);
  // First as it was before the last fight, then as it is now.
  const before: Tournament = justPlayed === null ? t : { ...t, played: t.played.map((p, i) => (i === justPlayed ? { ...p, roll: null } : p)) };
  drawTree(tree, before);
  document.body.append(screen);
  if (t.size > 2) fitTree(tree, bar, SMALLEST);
  const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
  const clicked = new Promise<void>((done) => screen.addEventListener("click", () => done(), { once: true }));
  if (justPlayed !== null) void wait(MOVE_AFTER).then(() => drawTree(tree, t, { fresh: justPlayed }));
  return {
    seen: Promise.race([wait(LOOK), clicked]).then(() => hint.remove()),
    step: (share) => void (fill.style.width = `${share * 100}%`),
    close: () => screen.remove(),
  };
}
