import type { Warrior } from "../../data/schemas";
import { SQUAD } from "../../sim/balance";
import type { Team } from "../../sim/squad/types";
import { el } from "../dom";
import { groupedCards, WARRIOR_GROUPINGS } from "../grouping";
import { randomRow, styleOf } from "../random";
import { TEAMS, type SquadState } from "./state";

const FULL = SQUAD.MAX_TEAM;
const oneOf = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const button = (label: string, title: string, fn: () => void) => {
  const b = el("button", { title }, label);
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    fn();
  });
  return b;
};

/** Fill the two teams: click a team, then the cards. One to five men each, and the same man as often as you like. */
export function renderSelect(root: HTMLElement, warriors: Warrior[], state: SquadState, go: { back: () => void; next: () => void }) {
  const panels = [0, 1].map((t) => el("div", { class: `slot squad-slot ${t ? "slot-b" : "slot-a"}` }));
  const nextBtn = el("button", { class: "mode run" }, el("strong", {}, "BATTLE CONDITIONS ▶")), quickBtn = el("button", { class: "start" }, "BATTLE CONDITIONS ▶"), counts = new Map<string, HTMLElement>(), cards = new Map<string, HTMLElement>();

  const add = (team: Team, w: Warrior) => {
    if (state.teams[team].length < FULL) state.teams[team].push(w);
    // (This team is full and the other one is not: go on with that.)
    if (state.teams[team].length === FULL && state.teams[1 - team].length < FULL) state.adding = team ? 0 : 1;
    refresh();
  };
  const panel = (team: Team) => {
    const men = state.teams[team], full = men.length >= FULL;
    panels[team].classList.toggle("on", state.adding === team);
    panels[team].replaceChildren(
      el("div", { class: "squad-head" }, el("span", {}, `${TEAMS[team]} · ${men.length} OF ${FULL}${state.adding === team && !full ? " · PICKING" : ""}`), ...(men.length ? [button("CLEAR", "Empty this team", () => { state.teams[team] = []; state.adding = team; refresh(); })] : [])),
      ...Array.from({ length: FULL }, (_, i) => {
        const w = men[i];
        if (!w) return el("div", { class: "squad-man empty" }, i === men.length && state.adding === team ? "click a warrior below" : "—");
        const copy = button("COPY", "One more of him", () => add(team, w)), fill = button(`×${FULL}`, `A whole team of ${FULL} of him`, () => { state.teams[team] = Array<Warrior>(FULL).fill(w); if (state.teams[1 - team].length < FULL) state.adding = team ? 0 : 1; refresh(); });
        copy.disabled = full;
        return el("div", { class: "squad-man" }, el("strong", {}, w.name), copy, fill, button("✕", "Leave him out", () => { men.splice(i, 1); state.adding = team; refresh(); }));
      }));
  };
  const refresh = () => {
    panel(0);
    panel(1);
    for (const w of warriors) {
      const [a, b] = state.teams.map((t) => t.filter((o) => o.id === w.id).length);
      cards.get(w.id)!.classList.toggle("picked-a", a > 0);
      cards.get(w.id)!.classList.toggle("picked-b", b > 0 && !a);
      counts.get(w.id)!.replaceChildren(...(a ? [el("b", { class: "side-a-text" }, `A×${a}`)] : []), " ", ...(b ? [el("b", { class: "side-b-text" }, `B×${b}`)] : []));
    }
    nextBtn.disabled = quickBtn.disabled = state.teams.some((t) => !t.length);
  };
  panels.forEach((p, t) => p.addEventListener("click", () => {
    state.adding = t as Team;
    refresh();
  }));
  for (const w of warriors) {
    const count = el("span", { class: "squad-count" }), card = el("button", { class: "pick-card" }, el("strong", {}, w.name), el("span", { class: "meta" }, w.era), el("span", { class: "pick-origin" }, w.origin), count);
    card.addEventListener("click", () => add(state.adding, w));
    cards.set(w.id, card);
    counts.set(w.id, count);
  }

  const style = styleOf(WARRIOR_GROUPINGS), many = (from: Warrior[], n: number) => Array.from({ length: n }, () => oneOf(from)), size = () => 1 + Math.floor(Math.random() * FULL);
  const roll = (deal: () => [Warrior[], Warrior[]]) => () => {
    state.teams = deal();
    refresh();
  };
  const random = randomRow([
    { label: "ANYONE", hint: "Five against five, anybody at all", roll: roll(() => [many(warriors, FULL), many(warriors, FULL)]) },
    { label: "SAME TYPE", hint: "Five against five, all with the same kind of weapon: guns, bows, polearms or blades", roll: roll(() => { const kind = style(oneOf(warriors.filter(style))), list = warriors.filter((w) => style(w) === kind); return [many(list, FULL), many(list, FULL)]; }) },
    { label: "FIVE OF A KIND", hint: "Five of one warrior against five of another", roll: roll(() => { const a = oneOf(warriors); return [Array<Warrior>(FULL).fill(a), Array<Warrior>(FULL).fill(oneOf(warriors.filter((w) => w !== a)))]; }) },
    { label: "RANDOM SIZES", hint: "Anybody at all, and one to five men on each team", roll: roll(() => [many(warriors, size()), many(warriors, size())]) },
  ], quickBtn);

  const back = el("button", { class: "back" }, "◀ MAIN MENU");
  back.addEventListener("click", go.back);
  for (const b of [nextBtn, quickBtn]) b.addEventListener("click", go.next);
  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "PICK TWO SQUADS"), el("p", {}, "// CLICK WARRIORS TO FILL THE LIT TEAM. ONE TO FIVE A SIDE, AND THE SIDES NEEDN'T BE EVEN.")),
    back,
    el("div", { class: "versus slots squad-teams" }, panels[0], el("span", { class: "vs" }, "VS"), panels[1]),
    random,
    groupedCards("squad", warriors, cards, WARRIOR_GROUPINGS),
    nextBtn,
  );
  refresh();
}
