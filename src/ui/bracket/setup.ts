import type { Squad } from "../../data/roster";
import type { Warrior } from "../../data/schemas";
import { SQUAD } from "../../sim/balance";
import { SIZES } from "../../sim/bracket/tree";
import { sliders, tape } from "../duel/tape";
import { el } from "../dom";
import { groupedCards, WARRIOR_GROUPINGS } from "../grouping";
import { rollUp } from "../rollUp";
import { teamLine } from "../squad/state";
import { tacticOf } from "../squad/tactic";
import { bottomBar } from "./bar";
import { fillsFor, type Fill } from "./fills";
import { LONGEST_NAME, makeName, usualName } from "./names";
import { membersOf, nameOf, type BracketState, type Draw, type Place } from "./state";

const DRAWS: Record<Draw, { label: string; hint: string }> = {
  SEEDED: { label: "SEEDED", hint: "The teams are ranked first, and the strongest ones are kept apart until late" },
  RANDOM: { label: "OUT OF A HAT", hint: "Anybody can meet anybody in the first round" },
  LISTED: { label: "MY ORDER", hint: "Exactly as listed here, from top to bottom, so you decide who meets whom" },
};
const NOBODY = (): Place => ({ name: "", men: [] });
const button = (label: string, title: string, fn: () => void, cls = "") => {
  const b = el("button", { title, class: cls }, label);
  b.addEventListener("click", (e) => {
    e.stopPropagation(); // (a click on the panel behind it means something else)
    fn();
  });
  return b;
};

/** Who takes part: 2 to 16 teams of one to five, ready-made or put together from the cards. Two teams stand side by side; more are a list, with the one being changed below it. */
export function renderSetup(root: HTMLElement, warriors: Warrior[], squads: Squad[], state: BracketState, go: { back: () => void; start: () => void; resume: (() => void) | null }, problem?: string) {
  const row = () => el("div", { class: "ground-pick" }), sizes = row(), numbers = row(), fills = row(), draws = row(), teamsBox = el("div", {}), compare = el("div", {});
  const { bar, main: start } = bottomBar({ label: "", go: go.start }, ...(go.resume ? [{ label: "GO ON WITH THE LAST BRACKET", go: go.resume }] : [])), startLabel = start.querySelector("strong")!;
  bar.classList.add("at-top");
  const cards = new Map<string, HTMLElement>(), counts = new Map<string, HTMLElement>(), list = el("div", { class: "bracket-teams" });
  const teams = () => state.teams.slice(0, state.size), full = (s: Squad) => s.men.length >= state.most;
  let tapeOpen = false;

  // ── Filling the places ──
  const fillers = (): Fill[] => fillsFor(warriors, squads, state.size, state.most);
  /** Fills the places from number `from` on. (With copies, so that changing a team here never changes the ready-made one.) */
  const fill = (f: Fill, from = 0) => {
    const used = teams().slice(0, from).map((s) => s.name), dealt = f.deal().filter((s) => !s.name || !used.includes(s.name));
    for (let i = from; i < state.size; i++) state.teams[i] = dealt[i - from] ? { name: dealt[i - from].name, men: [...dealt[i - from].men] } : NOBODY();
    state.editing = 0;
    state.dealt = f.label;
  };
  const lastFill = () => fillers().find((f) => f.label === state.dealt) ?? fillers()[0];
  const resize = (size: BracketState["size"]) => {
    const before = state.size, { dealt } = state;
    state.size = size;
    if (state.editing >= size) state.editing = 0;
    // (New places are filled, so that it can begin at once. The teams that were there stay.)
    if (size > before) fill(lastFill(), before);
    state.dealt = dealt;
  };
  const setMost = (most: number) => {
    state.most = most;
    // Teams that were dealt at random are dealt again in the new size. Those picked by hand only lose the men who no longer fit.
    if (state.dealt !== null) return fill(lastFill());
    for (const s of state.teams) {
      if (s.men.length <= most) continue;
      s.men = s.men.slice(0, most);
      if (squads.some((o) => o.name === s.name)) s.name = "";
    }
  };

  // ── Names ──
  const others = (team: Squad) => teams().filter((s) => s !== team).map((s) => s.name);
  const kinds = (men: Warrior[]) => `${men.length === 1 ? "only " : ""}${[...new Set(men.map((w) => w.id))].sort().join()}`;
  const rename = (team: Place, make = usualName) => {
    team.name = team.men.length ? make(team.men, others(team)) : "";
    team.madeUp = kinds(team.men);
  };
  /** Teams without a name get one, and a made-up name changes when other warriors come in. A name that somebody typed stays. */
  const nameTeams = () => {
    // ("Samurai 2" may have become the only one.)
    for (const s of teams()) if (s.madeUp !== undefined && s.men.length === 1 && / \d+$/.test(s.name)) rename(s);
    for (const s of teams()) if (s.madeUp !== undefined ? s.madeUp !== kinds(s.men) : !s.name.trim() && s.men.length) rename(s);
  };

  // ── Changing one team ──
  const changed = (i: number) => {
    state.editing = i;
    state.dealt = null;
    refresh();
  };
  /** After a team is full, the cards go to the next one that has room (two teams) or nobody in it (a bracket). */
  const nextTeam = (i: number): number => {
    const open = teams().findIndex((s) => (state.size === 2 ? !full(s) : !s.men.length));
    return open >= 0 ? open : i;
  };
  const add = (i: number, w: Warrior) => {
    const team = state.teams[i];
    if (state.most === 1) {
      // One man a team: a click puts him in the lit place, and the next click goes to the next place.
      team.men = [w];
      const next = nextTeam(-1);
      return changed(next >= 0 ? next : (i + 1) % state.size);
    }
    if (!full(team)) team.men.push(w);
    changed(full(team) ? nextTeam(i) : i);
  };
  const edit = (i: number) => {
    state.editing = i;
    refresh();
  };
  const panel = (i: number): HTMLElement => {
    const team = state.teams[i], { men } = team, tactic = tacticOf(men), two = state.size === 2, lit = state.editing === i, name = el("input", { maxlength: String(LONGEST_NAME), placeholder: "Name", "aria-label": `Name of team ${i + 1}` });
    name.value = team.name;
    name.addEventListener("click", (e) => e.stopPropagation()); // (drawing the panel again would take the cursor out of the box)
    name.addEventListener("input", () => {
      team.name = name.value;
      team.madeUp = undefined;
      drawList();
    });
    const offers = squads.filter((s) => s.men.length <= state.most), pick = el("select", { "aria-label": "Ready-made team" }, el("option", { value: "" }, "ready-made team…"), ...offers.map((s, k) => el("option", { value: String(k) }, `${s.name} (${teamLine(s.men)})`)));
    pick.addEventListener("click", (e) => e.stopPropagation());
    pick.addEventListener("change", () => {
      const s = offers[Number(pick.value)];
      if (pick.value === "" || !s) return;
      state.teams[i] = { name: others(team).includes(s.name) ? "" : s.name, men: [...s.men] };
      changed(i);
    });
    const another = button("⚄ NEW NAME", "Make up another name", () => { rename(team, makeName); refresh(); });
    another.disabled = !men.length;
    const next = teams().findIndex((s) => !s.men.length), who = state.most === 1 ? `FIGHTER ${i + 1}` : `TEAM ${i + 1} · ${men.length} OF ${state.most}`;
    const box = el("div", { class: `slot squad-slot ${two && i ? "slot-b" : "slot-a"} ${lit ? "on" : ""} ${two ? "" : "bracket-editor"}` },
      el("div", { class: "squad-head" }, el("span", {}, `${who}${lit && (state.most === 1 || !full(team)) ? " · CLICK A WARRIOR BELOW" : ""}`),
        el("div", {}, ...(!two && next >= 0 && next !== i ? [button("NEXT EMPTY TEAM ▶", "Go on with the next team that has nobody in it", () => edit(next))] : []), button("CLEAR", "Empty this place", () => { state.teams[i] = NOBODY(); changed(i); }))),
      el("div", { class: "bracket-name" }, name, another, offers.length ? pick : ""),
      ...(tactic ? [el("p", { class: "tactic-tag", title: tactic.about }, `⚑ TEAM TACTIC: ${tactic.name.toUpperCase()} · ${tactic.men} MEN`)] : []),
      el("div", { class: "bracket-men" }, ...Array.from({ length: state.most }, (_, k) => {
        const w = men[k];
        if (!w) return el("div", { class: "squad-man empty" }, "—");
        const label = el("strong", { title: w.name }, w.name);
        if (state.most === 1) return el("div", { class: "squad-man" }, label);
        const copy = button("+1", "One more of him", () => add(i, w));
        copy.disabled = full(team);
        return el("div", { class: "squad-man" }, label, copy, button(`×${state.most}`, `A whole team of ${state.most} of him`, () => { team.men = Array<Warrior>(state.most).fill(w); changed(nextTeam(i)); }), button("✕", "Leave him out", () => { men.splice(k, 1); changed(i); }));
      })));
    if (two) box.addEventListener("click", () => edit(i));
    return box;
  };

  // ── Drawing it all ──
  /** The teams of a bracket. In "my order" the list says who meets whom. */
  const drawList = () => {
    const tile = (s: Squad, i: number) => {
      const b = button("", "Change this team", () => edit(i), `bracket-tile ${i === state.editing ? "on" : ""} ${s.men.length ? "" : "empty"}`);
      b.append(el("span", { class: "meta" }, `${i + 1}`), el("strong", {}, s.men.length ? nameOf(s) : "Empty"), el("span", {}, membersOf(s)));
      return b;
    };
    const all = teams().map(tile);
    if (state.draw !== "LISTED") return list.replaceChildren(...all);
    const groups: HTMLElement[] = [];
    for (let i = 0; i < all.length; i += 2) groups.push(el("div", { class: "bracket-pair" }, el("span", { class: "meta" }, `FIRST ROUND · FIGHT ${i / 2 + 1}`), ...all.slice(i, i + 2)));
    list.replaceChildren(...groups);
  };
  const drawTeams = () => {
    const two = state.size === 2;
    if (!two) drawList();
    teamsBox.className = two ? "versus slots squad-teams" : "";
    teamsBox.replaceChildren(...(two ? [panel(0), el("span", { class: "vs" }, "VS"), panel(1)] : [list, panel(state.editing)]));
    // On the cards: who is in which of the two teams, or in the team being changed. (With one man a team: who is in the bracket at all.)
    const [a, b] = two ? [state.teams[0].men, state.teams[1].men] : [state.most === 1 ? teams().flatMap((s) => s.men) : state.teams[state.editing].men, []];
    for (const w of warriors) {
      const [n, m] = [a, b].map((men) => men.filter((o) => o.id === w.id).length), card = cards.get(w.id)!;
      card.classList.toggle("picked-a", n > 0);
      card.classList.toggle("picked-b", m > 0 && !n);
      counts.get(w.id)!.replaceChildren(...(n ? [el("b", { class: "side-a-text" }, `×${n}`)] : []), " ", ...(m ? [el("b", { class: "side-b-text" }, `×${m}`)] : []));
    }
  };
  /** One man against one man: their stats and weapons side by side. */
  const drawTape = () => {
    const [a, b] = state.teams;
    if (state.size > 2 || a.men.length !== 1 || b.men.length !== 1) return compare.replaceChildren();
    const box = rollUp("TALE OF THE TAPE · COMPARE THE TWO", "bracket-conditions", tape(a.men[0], b.men[0]));
    box.open = tapeOpen;
    box.addEventListener("toggle", () => (tapeOpen = box.open));
    compare.replaceChildren(box);
  };
  const choices = <T>(row: HTMLElement, label: string, items: { value: T; label: string; hint: string }[], now: T, set: (v: T) => void) =>
    row.replaceChildren(el("span", { class: "meta" }, label), ...items.map((x) => button(x.label, x.hint, () => { set(x.value); refresh(); }, x.value === now ? "on" : "")));
  const refresh = () => {
    choices(sizes, "TEAMS:", SIZES.map((n) => ({ value: n, label: n === 2 ? "2 · ONE FIGHT" : String(n), hint: n === 2 ? "Two teams, one fight" : `A knockout bracket of ${n} teams` })), state.size, resize);
    choices(numbers, "FIGHTERS A TEAM:", Array.from({ length: SQUAD.MAX_TEAM }, (_, i) => i + 1).map((n) => ({ value: n, label: n === 1 ? "1 ON 1" : `UP TO ${n}`, hint: n === 1 ? "One man against one man" : `Teams of one to ${n}. They needn't be the same size` })), state.most, setMost);
    fills.replaceChildren(el("span", { class: "meta" }, "RANDOM:"), ...fillers().map((f) => button(`⚄ ${f.label}`, f.hint, () => { fill(f); refresh(); })), button("EMPTY ALL", "Start from nothing", () => { state.teams = state.teams.map(NOBODY); changed(0); }));
    draws.hidden = state.size === 2;
    choices(draws, "DRAW:", (Object.keys(DRAWS) as Draw[]).map((d) => ({ value: d, ...DRAWS[d] })), state.draw, (d) => (state.draw = d));
    nameTeams();
    drawTeams();
    drawTape();
    startLabel.textContent = state.size === 2 ? "⚔ FIGHT" : "START THE BRACKET ▶";
    start.disabled = teams().some((s) => !s.men.length);
  };
  for (const w of warriors) {
    const count = el("span", { class: "squad-count" }), card = el("button", { class: "pick-card" }, el("strong", {}, w.name), el("span", { class: "meta" }, w.era), el("span", { class: "pick-origin" }, w.origin), count);
    card.addEventListener("click", () => add(state.editing, w));
    cards.set(w.id, card);
    counts.set(w.id, count);
  }
  if (state.teams.every((s) => !s.men.length)) fill({ ...fillers()[0], label: "" });
  root.replaceChildren(
    bar,
    el("header", { class: "title" }, el("h1", {}, "DUEL"), el("p", {}, "// 1 ON 1 TO 5 ON 5. ONE FIGHT, OR A KNOCKOUT BRACKET. THE ODDS LOAD THE DICE, AND THE DICE DECIDE.")),
    button("◀ MAIN MENU", "", go.back, "back"),
    problem ? el("p", { class: "hint" }, problem) : "",
    sizes, numbers, fills, draws, teamsBox, compare,
    rollUp("BATTLE CONDITIONS", "bracket-conditions", sliders(state)),
    groupedCards("bracket", warriors, cards, WARRIOR_GROUPINGS),
  );
  refresh();
}
