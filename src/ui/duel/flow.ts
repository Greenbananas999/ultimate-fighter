import type { Warrior } from "../../data/schemas";
import type { BatchSummary } from "../../sim/batch";
import { loadHuman } from "../../render/human/data";
import { showLoading, simulate } from "./loading";
import { renderReplay } from "./replay";
import { renderResults } from "./results";
import { renderSelect } from "./select";
import { newDuelState } from "./state";
import { renderTape } from "./tape";

/** Duel mode: select → tale of the tape + sliders → loading → the fight in 3D → final stats. */
export function startDuel(root: HTMLElement, warriors: Warrior[], toMenu: () => void) {
  const state = newDuelState();

  const select = () => renderSelect(root, warriors, state, { back: toMenu, next: tape });
  const tape = () => renderTape(root, state, { back: select, run });
  async function run() {
    const loading = showLoading(state);
    void loadHuman().catch(() => undefined); // fetch the fighters' bodies while the simulations run
    try {
      watch(await simulate(state, loading), loading);
    } catch (err) {
      loading.close();
      root.replaceChildren(
        Object.assign(document.createElement("pre"), { className: "errors", textContent: `SIMULATION FAILED\n${String(err)}` }),
      );
    }
    window.scrollTo(0, 0);
  }
  function watch(summary: BatchSummary, loading = showLoading(state)) {
    loading.count(state.runs);
    renderReplay(root, summary.representative, state.a!, state.b!, loading, (problem) => showResults(summary, problem));
  }
  function showResults(summary: BatchSummary, problem?: string) {
    renderResults(root, summary, state.a!, state.b!, {
      rematch: run,
      settings: tape,
      newMatch: select,
      menu: toMenu,
      watch: () => watch(summary),
    }, problem);
    window.scrollTo(0, 0);
  }
  select();
}
