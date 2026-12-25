import type { SquadSummary } from "../../sim/squad/batch";
import { teamOf, type Team } from "../../sim/squad/types";
import { el } from "../dom";
import { bestOf, namesOf, TEAMS, teamLine, type SquadState } from "./state";
import { killTable } from "./table";

const pct = (n: number) => (n > 0 && n < 0.01 ? "under 1%" : n < 1 && n > 0.99 ? "over 99%" : `${(n * 100).toFixed(0)}%`);

/** The final stats: who wins how often, what each man is worth, and how the fight you watched went. */
export function renderResults(root: HTMLElement, s: SquadSummary, state: SquadState, go: { rematch: () => void; settings: () => void; newMatch: () => void; menu: () => void; watch: () => void }, problem?: string) {
  const names = namesOf(state.teams), winner = s.wins[0] === s.wins[1] ? null : s.wins[0] > s.wins[1] ? 0 : 1, most = Math.max(0.01, ...s.men.map((m) => m.kills)), ace = s.men.reduce((b, m, i) => (m.kills > s.men[b].kills ? i : b), 0), share = (n: number) => n / s.runs;
  const btn = (label: string, fn: () => void, cls = "back") => {
    const b = el("button", { class: cls }, label);
    b.addEventListener("click", fn);
    return b;
  };
  const men = (t: Team) => el("div", { class: "kills" }, el("h3", {}, `${TEAMS[t]} · KILLS A FIGHT, AND HOW OFTEN HE IS LEFT STANDING`),
    ...s.men.flatMap((m, i) => (teamOf(i, state.teams) === t ? [el("div", { class: "stat kill-row" }, el("span", { class: "stat-label" }, names[i]), el("div", { class: "bar" }, el("div", { class: `fill side-${t}`, style: `width:${(m.kills / most) * 100}%` })), el("span", { class: "stat-val" }, `${m.kills.toFixed(2)} · ${pct(m.survived)}`))] : [])));
  const rep = s.representative, best = bestOf(rep.tally);
  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "FINAL STATS"), el("p", {}, `// ${s.runs.toLocaleString()} SQUAD DUELS FOUGHT`)),
    problem ? el("p", { class: "hint" }, problem) : "",
    el("section", { class: "verdict" },
      el("p", { class: "meta" }, `AFTER ${s.runs.toLocaleString()} FIGHTS, THE DEADLIER SQUAD IS`),
      el("div", { class: `banner ${winner === 1 ? "amber" : "green"}` }, winner === null ? "DEAD HEAT" : `${TEAMS[winner]} · ${teamLine(state.teams[winner]).toUpperCase()}`),
      el("p", { class: "verdict-pct" }, winner === null ? "Neither side could pull ahead." : `WINS ${pct(share(s.wins[winner]))} OF FIGHTS, WITH ${s.leftStanding[winner].toFixed(1)} OF ${state.teams[winner].length} LEFT STANDING`)),
    el("div", { class: "split" }, el("div", { class: "split-a", style: `width:${share(s.wins[0]) * 100}%` }), el("div", { class: "split-d", style: `width:${share(s.draws) * 100}%` }), el("div", { class: "split-b", style: `width:${share(s.wins[1]) * 100}%` })),
    el("div", { class: "split-labels" }, el("span", { class: "side-a-text" }, `${TEAMS[0]} ${pct(share(s.wins[0]))}`), el("span", {}, s.draws ? `draws ${pct(share(s.draws))}` : ""), el("span", { class: "side-b-text" }, `${pct(share(s.wins[1]))} ${TEAMS[1]}`)),
    el("div", { class: "actions" }, btn("▶ WATCH THE FIGHT AGAIN", go.watch, "back watch"), btn("↻ REMATCH", go.rematch), btn("⚙ CHANGE CONDITIONS", go.settings), btn("⇄ CHANGE SQUADS", go.newMatch), btn("◀ MAIN MENU", go.menu)),
    el("h2", {}, `THE FIGHT YOU WATCHED · ${rep.decided.toFixed(0)} S · BEST FIGHTER: ${names[best].toUpperCase()}`),
    killTable(rep, state.teams),
    el("h2", {}, `ALL ${s.runs.toLocaleString()} FIGHTS · AVERAGE ${s.avgDuration.toFixed(0)} S · DEADLIEST MAN: ${names[ace].toUpperCase()}`),
    el("div", { class: "kill-grid" }, men(0), men(1)),
  );
}
