import type { Warrior } from "../../data/schemas";
import { loadArena } from "../../render/arena/load";
import type { Place } from "../../render/arena/places";
import { squadEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { loadHuman } from "../../render/human/data";
import type { SquadSummary } from "../../sim/squad/batch";
import { runSquadsInWorker } from "../../sim/squad/runInWorker";
import { showLoading } from "../duel/loading";
import { nextPlace } from "../duel/rotation";
import { fightAt } from "../duel/state";
import { el } from "../dom";
import { renderConditions } from "./conditions";
import { renderReplay } from "./replay";
import { renderResults } from "./results";
import { renderSelect } from "./select";
import { newSquadState, teamLine, type SquadState } from "./state";

/** Squad duel: pick two teams → conditions → loading → the fight in 3D → final stats. */
export function startSquad(root: HTMLElement, warriors: Warrior[], toMenu: () => void) {
  const state = newSquadState();
  let place: Place; // where this fight happens; watching it again keeps it

  const curtain = () => showLoading(teamLine(state.teams[0]), teamLine(state.teams[1]));
  const select = () => (renderSelect(root, warriors, state, { back: toMenu, next: conditions }), window.scrollTo(0, 0));
  const conditions = () => (renderConditions(root, state, { back: select, run }), window.scrollTo(0, 0));
  async function run() {
    const loading = curtain();
    place = state.place ?? nextPlace();
    fightAt(state, place);
    // Fetch the fighters' bodies and the scenery while the simulations run. (If that fails, the replay says so.)
    void loadHuman().catch(() => undefined);
    void loadArena(place).catch(() => undefined);
    loading.step(0.05, "FIGHTING IT OUT ON PAPER");
    try {
      const setup = { teams: [[...state.teams[0]], [...state.teams[1]]] as SquadState["teams"], sliders: { ...state.sliders } }, seed = (Math.random() * 2 ** 32) >>> 0, on = place.id;
      const summary = await runSquadsInWorker({ setup, runs: state.runs, seed }, loading.count);
      writeDown(() => squadEntry("squad", setup.teams, setup.sliders, summary, seed, on));
      watch(summary, loading);
    } catch (err) {
      loading.close();
      root.replaceChildren(el("pre", { class: "errors" }, `SIMULATION FAILED\n${String(err)}`));
    }
  }
  function watch(summary: SquadSummary, loading = curtain()) {
    loading.count(summary.runs);
    renderReplay(root, summary.representative, state.teams, place, loading, (problem) => {
      renderResults(root, summary, state, { rematch: run, settings: conditions, newMatch: select, menu: toMenu, watch: () => watch(summary) }, problem);
      window.scrollTo(0, 0);
    });
  }
  select();
}
