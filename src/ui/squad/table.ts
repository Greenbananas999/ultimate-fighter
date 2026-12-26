import type { SquadResult, Team } from "../../sim/squad/types";
import { teamOf } from "../../sim/squad/types";
import { el } from "../dom";
import { bestOf, namesOf, TEAMS, type SquadState } from "./state";

const ENDED = { fighting: "standing", running: "ran", away: "ran", down: "fell" };

/** What every man did in one fight, team by team, with the best fighter marked. */
export function killTable(fight: SquadResult, teams: SquadState["teams"], labels = TEAMS): HTMLElement {
  const names = namesOf(teams), best = bestOf(fight.tally);
  const team = (t: Team) =>
    el("table", { class: `squad-table side-${t ? "b" : "a"}-text` },
      el("tr", {}, el("th", {}, labels[t]), el("th", {}, "KILLS"), el("th", {}, "DAMAGE"), el("th", {}, "")),
      ...fight.tally.flatMap((m, i) => (teamOf(i, teams) === t ? [el("tr", { class: m.state === "fighting" ? "" : "out" }, el("td", {}, `${i === best ? "★ " : ""}${names[i]}`), el("td", {}, String(m.kills)), el("td", {}, String(Math.round(m.damage))), el("td", {}, ENDED[m.state]))] : [])));
  return el("div", { class: "squad-tables" }, team(0), team(1));
}
