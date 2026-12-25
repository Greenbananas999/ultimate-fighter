import type { Team } from "../../sim/squad/types";
import { sliders } from "../duel/tape";
import { el } from "../dom";
import { SIMULATIONS, TEAMS, type SquadState } from "./state";

/** The two squads side by side, and the map, weather and so on. */
export function renderConditions(root: HTMLElement, state: SquadState, go: { back: () => void; run: () => void }) {
  const back = el("button", { class: "back" }, "◀ CHANGE SQUADS"), run = el("button", { class: "mode run big" }, el("strong", {}, "⚔ FIGHT"));
  back.addEventListener("click", go.back);
  run.addEventListener("click", go.run);
  const side = (team: Team) => el("div", { class: `tape-name ${team ? "side-b" : "side-a"}` }, el("strong", {}, `${TEAMS[team]} · ${state.teams[team].length}`), ...state.teams[team].map((w) => el("span", {}, w.name)));
  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "BATTLE CONDITIONS"), el("p", {}, "// LAST TEAM STANDING WINS. A BEATEN MAN MAY RUN.")),
    back,
    el("section", { class: "tape" }, el("div", { class: "tape-head squad-tape" }, side(0), el("span", { class: "vs" }, "VS"), side(1))),
    sliders(state, SIMULATIONS, true),
    run,
  );
}
