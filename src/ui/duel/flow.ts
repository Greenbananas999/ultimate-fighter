import type { Warrior } from "../../data/schemas";
import type { BatchSummary } from "../../sim/batch";
import { loadArena } from "../../render/arena/load";
import type { Place } from "../../render/arena/places";
import { loadHuman } from "../../render/human/data";
import { showLoading, simulate } from "./loading";
import { renderReplay } from "./replay";
import { renderResults } from "./results";
import { nextPlace } from "./rotation";
import { renderSelect } from "./select";
import { fightAt, newDuelState } from "./state";
import { renderTape } from "./tape";

/** Duel mode: select → tale of the tape + sliders → loading → the fight in 3D → final stats. */
export function startDuel(root: HTMLElement, warriors: Warrior[], toMenu: () => void) {
  const state = newDuelState();
  let place: Place; // where this fight happens; watching it again keeps it

  const curtain = () => showLoading(state.a!.name, state.b!.name);
  const select = () => renderSelect(root, warriors, state, { back: toMenu, next: tape });
  const tape = () => renderTape(root, state, { back: select, run });
  async function run() {
    const loading = curtain();
    place = state.place ?? nextPlace();
    fightAt(state, place);
    // Fetch the fighters' bodies and the scenery while the simulations run. (If that fails, the replay says so.)
    void loadHuman().catch(() => undefined);
    void loadArena(place).catch(() => undefined);
    try {
      watch(await simulate(state, place.town, loading), loading);
    } catch (err) {
      loading.close();
      root.replaceChildren(
        Object.assign(document.createElement("pre"), { className: "errors", textContent: `SIMULATION FAILED\n${String(err)}` }),
      );
    }
    window.scrollTo(0, 0);
  }
  function watch(summary: BatchSummary, loading = curtain()) {
    loading.count(state.runs);
    renderReplay(root, summary.representative, state.a!, state.b!, place, loading, (problem) => showResults(summary, problem));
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
