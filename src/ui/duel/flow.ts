import type { Warrior } from "../../data/schemas";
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
      renderResults(root, summary, state.a!, state.b!, { rematch: run, settings: tape, newMatch: select, menu: toMenu });
    } catch (err) {
      root.replaceChildren(
        Object.assign(document.createElement("pre"), { className: "errors", textContent: `SIMULATION FAILED\n${String(err)}` }),
      );
    }
    window.scrollTo(0, 0);
  }
  select();
}
