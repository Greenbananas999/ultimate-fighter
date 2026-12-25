import type { BatchSummary } from "../../sim/batch";
import { runInWorker } from "../../sim/runInWorker";
import { el } from "../dom";
import type { TownId } from "../../sim/town/plan";
import type { DuelState } from "./state";

/** The loading screen. It lies over the page while the 3D fight is put together behind it. */
export interface Loading {
  /** Move the bar to this share (0 to 1) and say what is happening. */
  step: (share: number, doing: string) => void;
  count: (fights: number) => void;
  /** Calls `fn` if the person would rather go straight to the stats. */
  onSkip: (fn: () => void) => void;
  close: () => void;
}

export function showLoading(state: DuelState): Loading {
  const counter = el("div", { class: "big-counter" }, "0");
  const fill = el("div", { class: "fill" });
  const doing = el("p", { class: "flavor" });
  const done = el("pre", { class: "feed" });
  const skip = el("button", { class: "back", hidden: "" }, "SKIP TO THE STATS ▶");
  const screen = el("div", { class: "duel-loading-screen" },
    el("section", { class: "running" },
      el("p", { class: "meta" }, `${state.a!.name.toUpperCase()}  VS  ${state.b!.name.toUpperCase()}`),
      el("h2", {}, "SIMULATED FIGHTS"),
      counter,
      el("div", { class: "bar huge" }, fill),
      doing,
      done,
      el("div", {}, skip)));
  document.body.append(screen);
  return {
    step(share, text) {
      fill.style.width = `${share * 100}%`;
      if (doing.textContent) done.textContent += `${doing.textContent} DONE\n`;
      doing.textContent = `${text}…`;
    },
    count: (n) => (counter.textContent = n.toLocaleString()),
    onSkip(fn) {
      skip.hidden = false;
      skip.addEventListener("click", fn);
    },
    close: () => screen.remove(),
  };
}

/** Runs all the simulated fights, counting them on the loading screen. In a town the walls change the fight, so all of them are fought there. */
export function simulate(state: DuelState, town: TownId | undefined, loading: Loading): Promise<BatchSummary> {
  loading.step(0.05, "FIGHTING IT OUT ON PAPER");
  return runInWorker(
    { a: state.a!, b: state.b!, sliders: state.sliders, runs: state.runs, seed: (Math.random() * 2 ** 32) >>> 0, town },
    loading.count,
  ).then((s) => {
    loading.count(state.runs);
    return s;
  });
}
