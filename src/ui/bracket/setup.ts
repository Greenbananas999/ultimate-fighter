import type { Squad } from "../../data/roster";
import type { Warrior } from "../../data/schemas";
import { SQUAD } from "../../sim/balance";
import { SIZES } from "../../sim/bracket/tree";
import { sliders } from "../duel/tape";
import { el } from "../dom";
import { groupedCards, WARRIOR_GROUPINGS } from "../grouping";
import { rollUp } from "../rollUp";
import { SIMULATIONS, teamLine } from "../squad/state";
import { bottomBar } from "./bar";
import { LONGEST_NAME, makeName } from "./names";
import { membersOf, nameOf, type BracketState, type Draw, type Place } from "./state";

const FULL = SQUAD.MAX_TEAM;
const DRAWS: Record<Draw, { label: string; hint: string }> = {
  SEEDED: { label: "SEEDED", hint: "The teams are ranked first, and the strongest ones are kept apart until late" },
  RANDOM: { label: "OUT OF A HAT", hint: "Anybody can meet anybody in the first round" },
  LISTED: { label: "MY ORDER", hint: "Exactly as listed here, from top to bottom, so you decide who meets whom" },
};
const shuffled = <T>(list: T[]): T[] => list.map((x) => ({ x, k: Math.random() })).sort((a, b) => a.k - b.k).map(({ x }) => x);
const oneOf = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const hasGun = (w: Warrior) => w.weapons.some((x) => x.firearm);
const button = (label: string, title: string, fn: () => void, cls = "") => {
  const b = el("button", { title, class: cls }, label);
  b.addEventListener("click", fn);
  return b;
};

/** Who takes part: 8, 12 or 16 teams of one to five, ready-made or put together from the cards. */
export function renderSetup(root: HTMLElement, warriors: Warrior[], squads: Squad[], state: BracketState, go: { back: () => void; start: () => void; resume: (() => void) | null }) {
  const sizes = el("div", { class: "ground-pick" }), fills = el("div", { class: "ground-pick" }), draws = el("div", { class: "ground-pick" }), list = el("div", { class: "bracket-teams" }), editor = el("div", { class: "slot slot-a squad-slot on bracket-editor" });
  const { bar, main: start } = bottomBar({ label: "START THE BRACKET ▶", go: go.start }, ...(go.resume ? [{ label: "GO ON WITH THE LAST ONE", go: go.resume }] : []));
  bar.classList.add("at-top");
  const cards = new Map<string, HTMLElement>(), counts = new Map<string, HTMLElement>();
  const teams = () => state.teams.slice(0, state.size), current = () => state.teams[state.editing];

  const fill = (deal: () => Squad[]) => () => {
    const dealt = deal();
    // (Copies, so that changing a team here never changes the ready-made one.)
    for (let i = 0; i < state.size; i++) state.teams[i] = dealt[i] ? { name: dealt[i].name, men: [...dealt[i].men] } : { name: "", men: [] };
    state.editing = 0;
    refresh();
  };
  const each = (make: () => Warrior[]) => () => Array.from({ length: state.size }, () => ({ name: "", men: make() }));
  /** Ready-made teams first, and if there are too few of that kind, random ones after them. */
  const ready = (ok: (w: Warrior) => boolean, some = false) => () => [...shuffled(squads.filter((s) => (some ? s.men.some(ok) : s.men.every(ok)))), ...each(() => Array.from({ length: FULL }, () => oneOf(warriors.filter(ok))))()];
  const FILLS = [
    { label: "READY-MADE", hint: "Ready-made teams from any age", deal: ready(() => true) },
    { label: "NO GUNS", hint: "Ready-made teams with blades, spears and bows only: closer fights", deal: ready((w) => !hasGun(w)) },
    { label: "GUNS", hint: "Ready-made teams with guns", deal: ready(hasGun, true) },
    { label: "FIVE OF A KIND", hint: "Every team is five of one warrior, all different", deal: () => shuffled(warriors).map((w) => ({ name: "", men: Array<Warrior>(FULL).fill(w) })) },
    { label: "ANYONE", hint: "Five random warriors in every team", deal: each(() => Array.from({ length: FULL }, () => oneOf(warriors))) },
  ];

  /** A bigger bracket: the new places start with ready-made teams that aren't in it yet, so that it can begin at once. */
  const grow = (size: BracketState["size"]) => {
    const spare = shuffled(squads.filter((s) => !teams().some((x) => x.name === s.name)));
    for (let i = state.size; i < size; i++) if (!state.teams[i].men.length && spare.length) state.teams[i] = { name: spare[0].name, men: [...spare.shift()!.men] };
    state.size = size;
  };

  const add = (w: Warrior) => {
    if (current().men.length < FULL) current().men.push(w);
    refresh();
  };
  const others = (team: Squad) => teams().filter((s) => s !== team).map((s) => s.name), kinds = (men: Warrior[]) => [...new Set(men.map((w) => w.id))].sort().join();
  const rename = (team: Place) => {
    team.name = team.men.length ? makeName(team.men, others(team)) : "";
    team.madeUp = kinds(team.men);
  };
  /** Teams without a name get one, and a made-up name changes when other warriors come in. A name that somebody typed stays. */
  const nameTeams = () => {
    for (const s of teams()) if (s.madeUp !== undefined ? s.madeUp !== kinds(s.men) : !s.name.trim() && s.men.length) rename(s);
  };
  const edit = (i: number) => {
    state.editing = i;
    refresh();
  };
  const drawEditor = () => {
    const team = current(), { men } = team, name = el("input", { maxlength: String(LONGEST_NAME), placeholder: "Team name", "aria-label": "Team name" });
    name.value = team.name;
    name.addEventListener("input", () => {
      team.name = name.value;
      team.madeUp = undefined;
      drawList();
    });
    const pick = el("select", { "aria-label": "Ready-made team" }, el("option", { value: "" }, "ready-made team…"), ...squads.map((s, i) => el("option", { value: String(i) }, `${s.name} (${teamLine(s.men)})`)));
    pick.addEventListener("change", () => {
      const s = squads[Number(pick.value)];
      if (pick.value === "" || !s) return;
      state.teams[state.editing] = { name: others(team).includes(s.name) ? "" : s.name, men: [...s.men] };
      refresh();
    });
    const another = button("⚄ NEW NAME", "Make up another name", () => { rename(team); refresh(); });
    another.disabled = !men.length;
    const next = teams().findIndex((s) => !s.men.length);
    editor.replaceChildren(
      el("div", { class: "squad-head" }, el("span", {}, `TEAM ${state.editing + 1} · ${men.length} OF ${FULL} · CLICK WARRIORS BELOW TO ADD THEM`),
        el("div", {}, ...(next >= 0 && next !== state.editing ? [button("NEXT EMPTY TEAM ▶", "Go on with the next team that has nobody in it", () => edit(next))] : []), button("CLEAR", "Empty this team", () => { state.teams[state.editing] = { name: "", men: [] }; refresh(); }))),
      el("div", { class: "bracket-name" }, name, another, pick),
      el("div", { class: "bracket-men" }, ...Array.from({ length: FULL }, (_, i) => {
        const w = men[i];
        if (!w) return el("div", { class: "squad-man empty" }, "—");
        const copy = button("+1", "One more of him", () => add(w));
        copy.disabled = men.length >= FULL;
        return el("div", { class: "squad-man" }, el("strong", { title: w.name }, w.name), copy, button(`×${FULL}`, `A whole team of ${FULL} of him`, () => { team.men = Array<Warrior>(FULL).fill(w); refresh(); }), button("✕", "Leave him out", () => { men.splice(i, 1); refresh(); }));
      })));
    for (const w of warriors) {
      const n = men.filter((o) => o.id === w.id).length;
      cards.get(w.id)!.classList.toggle("picked-a", n > 0);
      counts.get(w.id)!.textContent = n ? `×${n}` : "";
    }
  };
  /** In "my order" the list says who meets whom. With 12 teams every third one, starting with the first, waits a round. */
  const drawList = () => {
    const tile = (s: Squad, i: number) => {
      const b = button("", "Change this team", () => edit(i), `bracket-tile ${i === state.editing ? "on" : ""} ${s.men.length ? "" : "empty"}`);
      b.append(el("span", { class: "meta" }, `${i + 1}`), el("strong", {}, s.men.length ? nameOf(s) : "Empty team"), el("span", {}, membersOf(s)));
      return b;
    };
    const all = teams().map(tile);
    if (state.draw !== "LISTED") return list.replaceChildren(...all);
    const groups: HTMLElement[] = [];
    for (let i = 0; i < all.length; ) {
      const waits = state.size === 12 && i % 3 === 0, n = waits ? 1 : 2;
      groups.push(el("div", { class: "bracket-pair" }, el("span", { class: "meta" }, waits ? "WAITS A ROUND" : "FIRST ROUND"), ...all.slice(i, i + n)));
      i += n;
    }
    list.replaceChildren(...groups);
  };
  const choices = <T>(row: HTMLElement, label: string, items: { value: T; label: string; hint: string }[], now: T, set: (v: T) => void) =>
    row.replaceChildren(el("span", { class: "meta" }, label), ...items.map((x) => button(x.label, x.hint, () => { set(x.value); refresh(); }, x.value === now ? "on" : "")));
  const refresh = () => {
    if (state.editing >= state.size) state.editing = 0;
    choices(sizes, "TEAMS:", SIZES.map((n) => ({ value: n, label: String(n), hint: n === 12 ? "Twelve teams: four of them wait for the second round" : `${n} teams` })), state.size, grow);
    fills.replaceChildren(el("span", { class: "meta" }, "FILL WITH:"), ...FILLS.map((f) => button(`⚄ ${f.label}`, f.hint, fill(f.deal))), button("EMPTY ALL", "Start from nothing", fill(() => [])));
    choices(draws, "DRAW:", (Object.keys(DRAWS) as Draw[]).map((d) => ({ value: d, ...DRAWS[d] })), state.draw, (d) => (state.draw = d));
    nameTeams();
    drawList();
    drawEditor();
    start.disabled = teams().some((s) => !s.men.length);
  };
  for (const w of warriors) {
    const count = el("span", { class: "squad-count side-a-text" }), card = el("button", { class: "pick-card" }, el("strong", {}, w.name), el("span", { class: "meta" }, w.era), el("span", { class: "pick-origin" }, w.origin), count);
    card.addEventListener("click", () => add(w));
    cards.set(w.id, card);
    counts.set(w.id, count);
  }
  if (state.teams.every((s) => !s.men.length)) fill(FILLS[0].deal)();
  root.replaceChildren(
    bar,
    el("header", { class: "title" }, el("h1", {}, "BRACKET"), el("p", {}, "// SQUADS OF ONE TO FIVE, ONE KNOCKOUT TOURNAMENT. THE ODDS LOAD THE DICE, AND THE DICE DECIDE.")),
    button("◀ MAIN MENU", "", go.back, "back"),
    sizes, fills, draws, list, editor,
    rollUp("BATTLE CONDITIONS", "bracket-conditions", sliders(state, SIMULATIONS, true)),
    groupedCards("bracket", warriors, cards, WARRIOR_GROUPINGS),
  );
  refresh();
}
