import type { Warrior } from "../../data/schemas";
import type { BatchSummary } from "../../sim/batch";
import { loadHuman } from "../../render/human/data";
import { renderReplay } from "./replay";
import { renderResults } from "./results";
import { renderRunning } from "./running";
import { renderSelect } from "./select";
import { newDuelState } from "./state";
import { renderTape } from "./tape";

/** Duel mode: select → tale of the tape + sliders → running → results. */
export function startDuel(root: HTMLElement, warriors: Warrior[], toMenu: () => void) {
  const state = newDuelState();

  const select = () => renderSelect(root, warriors, state, { back: toMenu, next: tape });
  const tape = () => renderTape(root, state, { back: select, run });
  async function run() {
    window.scrollTo(0, 0);
    try {
      const summary = await renderRunning(root, state);
      showResults(summary);
    } catch (err) {
      root.replaceChildren(
        Object.assign(document.createElement("pre"), { className: "errors", textContent: `SIMULATION FAILED\n${String(err)}` }),
      );
    }
    window.scrollTo(0, 0);
  }
  function showResults(summary: BatchSummary) {
    void loadHuman().catch(() => undefined); // fetch the fighters' bodies early, so the replay opens quicker
    renderResults(root, summary, state.a!, state.b!, {
      rematch: run,
      settings: tape,
      newMatch: select,
      menu: toMenu,
      watch: () => renderReplay(root, summary.representative, state.a!, state.b!, () => showResults(summary)),
    });
    window.scrollTo(0, 0);
  }
  select();
}
