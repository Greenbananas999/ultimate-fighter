import type { Squad } from "../../data/roster";
import type { Warrior } from "../../data/schemas";
import { loadArena } from "../../render/arena/load";
import { loadHuman } from "../../render/human/data";
import { fightWonBy, rollDie } from "../../sim/bracket/dice";
import { seedInWorkers } from "../../sim/bracket/runInWorker";
import { pairCount } from "../../sim/bracket/seeding";
import { topToBottom } from "../../sim/bracket/tree";
import { showLoading } from "../duel/loading";
import { nextPlace } from "../duel/rotation";
import { el } from "../dom";
import { renderReplay } from "../squad/replay";
import { renderBoard } from "./board";
import { nameOf, newBracketState, newTournament, pairOf, restore, save, setupOf, winnerSide, type Draw, type Tournament } from "./state";
import { renderSetup } from "./setup";

const newSeed = () => (Math.random() * 2 ** 32) >>> 0;

/** Bracket: pick the teams → the draw → match after match, rolled or watched in 3D → a champion. */
export function startBracket(root: HTMLElement, warriors: Warrior[], squads: Squad[], toMenu: () => void) {
  const state = newBracketState();

  function setup() {
    const old = restore(warriors);
    renderSetup(root, warriors, squads, state, {
      back: toMenu,
      start: () => void draw(state.teams.slice(0, state.size), state.draw),
      resume: old && (() => board(old)),
    });
    window.scrollTo(0, 0);
  }

  async function draw(teams: Squad[], how: Draw, conditions = { sliders: { ...state.sliders }, place: state.place, runs: state.runs }) {
    const size = teams.length as Tournament["size"];
    let order = teams.map((_, i) => i);
    if (how === "RANDOM") order = order.map((i) => ({ i, k: Math.random() })).sort((a, b) => a.k - b.k).map(({ i }) => i);
    if (how === "LISTED") topToBottom(size).forEach((seed, line) => (order[seed] = line));
    if (how === "SEEDED") {
      const pairs = pairCount(size), fill = el("div", { class: "fill" }), box = el("section", { class: "running" }, el("h2", {}, "SEEDING THE TEAMS"), el("p", { class: "flavor" }, "Everybody fights everybody a few times, to see who is strong…"), el("div", { class: "bar huge" }, fill));
      let done = 0;
      root.replaceChildren(box);
      window.scrollTo(0, 0);
      try {
        order = await seedInWorkers({ teams: teams.map((s) => s.men), sliders: conditions.sliders, seed: newSeed() }, () => (fill.style.width = `${(++done / pairs) * 100}%`));
      } catch (err) {
        root.replaceChildren(el("pre", { class: "errors" }, `SIMULATION FAILED\n${String(err)}`));
        return;
      }
    }
    const t = newTournament(size, how, order.map((i) => ({ name: teams[i].name, men: [...teams[i].men] })), conditions, newSeed());
    save(t);
    board(t);
  }

  function board(t: Tournament, look: number | null = null, problem?: string) {
    // (Same teams again: a listed bracket keeps its pairs, so put them back in the listed order first.)
    const again = () => void draw(t.draw === "LISTED" ? topToBottom(t.size).map((seed) => t.teams[seed]) : t.teams, t.draw, t.conditions);
    renderBoard(root, t, look, { watch: (m) => watch(t, m), setup, again, menu: toMenu }, problem);
    window.scrollTo(0, 0);
  }

  /** The dice fall behind the curtain, and the fight shown is one that ends that way. */
  function watch(t: Tournament, m: number) {
    const p = t.played[m], names = pairOf(t, m)!.map((n) => nameOf(t.teams[n])), loading = showLoading(names[0], names[1]), place = t.conditions.place ?? nextPlace(), match = setupOf(t, m);
    loading.count(t.conditions.runs);
    loading.step(0.05, "ROLLING THE DICE");
    void loadHuman().catch(() => undefined);
    void loadArena(place).catch(() => undefined);
    const seed = (t.seed + m * 104729) >>> 0, roll = p.roll ?? rollDie(seed), winner = winnerSide({ ...p, roll })!;
    const finish = (problem?: string) => {
      p.roll = roll;
      save(t);
      board(t, m, problem);
    };
    // (Give the curtain a moment to be drawn: finding a long shot's win can take a second.)
    setTimeout(() => {
      try {
        renderReplay(root, fightWonBy(match, winner, p.typical[winner], seed), match.teams, place, loading, finish, names, "BACK TO THE BRACKET ▶");
      } catch (err) {
        loading.close();
        finish(`The fight could not be shown: ${err instanceof Error ? err.message : String(err)} The dice still count.`);
      }
    }, 50);
  }
  setup();
}
