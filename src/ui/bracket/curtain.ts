import { roundName } from "../../sim/bracket/tree";
import type { Team } from "../../sim/squad/types";
import type { Loading } from "../duel/loading";
import { el } from "../dom";
import { teamLine } from "../squad/state";
import { nameOf, pairOf, type Tournament } from "./state";
import { drawTree, fitTree, treeFor } from "./treeView";

/** Milliseconds before the winner of the last fight moves on, and how long the bracket stays up after a fight at the very least. */
const MOVE_AFTER = 700, LOOK = 2800;

export interface Curtain extends Loading {
  /** Resolves when there has been time to see the bracket change. The heavy work waits for it, so that the movement is smooth. */
  seen: Promise<void>;
}

/** Between two fights: the bracket, with the last winner moving on, and who meets next, while that fight loads. It lies over the page. */
export function bracketCurtain(t: Tournament, m: number, justPlayed: number | null): Curtain {
  const pair = pairOf(t, m)!, tree = treeFor(t), fill = el("div", { class: "fill" }), doing = el("span", {}, "");
  const side = (s: Team) => el("div", { class: `tape-name side-${s ? "b" : "a"}` }, el("strong", {}, nameOf(t.teams[pair[s]])), el("span", {}, teamLine(t.teams[pair[s]].men)));
  const screen = el("div", { class: "duel-loading-screen bracket-curtain" }, el("div", { class: "curtain-page" },
    el("p", { class: "meta" }, `UP NEXT · ${roundName(t.matches[m].round, t.matches)}`),
    el("div", { class: "tape-head" }, side(0), el("span", { class: "vs" }, "VS"), side(1)),
    tree),
    el("div", { class: "bottom-bar" }, el("div", { class: "bar-loading" }, el("strong", {}, "THE FIGHT IS LOADING"), el("div", { class: "bar huge" }, fill), doing)));
  // First as it was before the last fight, then as it is now.
  const before: Tournament = justPlayed === null ? t : { ...t, played: t.played.map((p, i) => (i === justPlayed ? { ...p, roll: null } : p)) };
  drawTree(tree, before);
  document.body.append(screen);
  fitTree(tree);
  const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
  if (justPlayed !== null) void wait(MOVE_AFTER).then(() => drawTree(tree, t, { fresh: justPlayed }));
  return {
    seen: justPlayed === null ? Promise.resolve() : wait(LOOK),
    step: (share, text) => {
      fill.style.width = `${share * 100}%`;
      doing.textContent = `${text}…`;
    },
    count: () => undefined,
    onSkip: () => undefined, // the next fight starts by itself
    close: () => screen.remove(),
  };
}
