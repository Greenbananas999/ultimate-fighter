import type { Squad } from "../../data/roster";
import type { Warrior } from "../../data/schemas";
import { loadArena } from "../../render/arena/load";
import { diceEntry, seedingEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { loadHuman } from "../../render/human/data";
import { fightWonBy, rollDie } from "../../sim/bracket/dice";
import { seedInWorkers } from "../../sim/bracket/runInWorker";
import { pairCount, type PairScore } from "../../sim/bracket/seeding";
import { topToBottom } from "../../sim/bracket/tree";
import type { SquadResult } from "../../sim/squad/types";
import { el } from "../dom";
import { fightAt } from "../duel/state";
import { renderReplay } from "../squad/replay";
import { bottomBar } from "./bar";
import { renderBoard } from "./board";
import { bracketCurtain } from "./curtain";
import { nameAll } from "./names";
import { workOut } from "./odds";
import { outcome } from "./outcome";
import { labelsOf, nameOf, newBracketState, newTournament, nextMatch, placeOf, restore, save, setupOf, versus, winnerSide, type Draw, type Tournament } from "./state";
import { renderSetup } from "./setup";

const newSeed = () => (Math.random() * 2 ** 32) >>> 0;

/** Bracket: pick the teams → the draw → fight after fight in 3D → a champion. */
export function startBracket(root: HTMLElement, warriors: Warrior[], squads: Squad[], toMenu: () => void) {
  const state = newBracketState();

  function setup() {
    const old = restore(warriors);
    renderSetup(root, warriors, squads, state, {
      back: toMenu,
      start: () => void draw(state.teams.slice(0, state.size), state.draw),
      resume: old && (() => (nameAll(old.teams), board(old))),
    });
    window.scrollTo(0, 0);
  }

  async function draw(teams: Squad[], how: Draw, conditions = { sliders: { ...state.sliders }, place: state.place, runs: state.runs }) {
    // (The seeding fights start as far apart as on the picked map.)
    if (conditions.place) fightAt(conditions, conditions.place);
    const size = teams.length as Tournament["size"];
    let order = teams.map((_, i) => i);
    if (how === "RANDOM") order = order.map((i) => ({ i, k: Math.random() })).sort((a, b) => a.k - b.k).map(({ i }) => i);
    if (how === "LISTED") topToBottom(size).forEach((seed, line) => (order[seed] = line));
    if (how === "SEEDED") {
      const pairs = pairCount(size), fill = el("div", { class: "fill" }), box = el("section", { class: "running" }, el("h2", {}, "SEEDING THE TEAMS"), el("p", { class: "flavor" }, "Everybody fights everybody a few times, to see who is strong…"), el("div", { class: "bar huge" }, fill));
      const scores: PairScore[] = [];
      root.replaceChildren(box);
      window.scrollTo(0, 0);
      try {
        order = await seedInWorkers({ teams: teams.map((s) => s.men), sliders: conditions.sliders, seed: newSeed() }, (score) => (fill.style.width = `${(scores.push(score) / pairs) * 100}%`));
        writeDown(() => seedingEntry(teams.map((s) => s.men), teams.map(nameOf), conditions.sliders, scores));
      } catch (err) {
        root.replaceChildren(el("pre", { class: "errors" }, `SIMULATION FAILED\n${String(err)}`));
        return;
      }
    }
    const t = newTournament(size, how, order.map((i) => ({ name: teams[i].name, men: [...teams[i].men] })), conditions, newSeed());
    nameAll(t.teams);
    save(t);
    board(t);
  }

  function board(t: Tournament, look: number | null = null, problem?: string) {
    // (Same teams again: a listed bracket keeps its pairs, so put them back in the listed order first.)
    const again = () => void draw(t.draw === "LISTED" ? topToBottom(t.size).map((seed) => t.teams[seed]) : t.teams, t.draw, t.conditions);
    renderBoard(root, t, look, { watch: (m) => void watch(t, m), setup, again, menu: toMenu }, problem);
    // (Get ahead with the next fight while the bracket is being looked at.)
    const next = nextMatch(t);
    if (next !== null) void workOut(t, next).catch(() => undefined);
    window.scrollTo(0, 0);
  }

  /**
   * One match. The bracket is shown while it loads, with the winner of `justPlayed` moving on. The dice fall in secret, and the fight then begins
   * by itself; it is one that ends the way the dice fell. The odds come out at the end, with a big button to the next fight. That one's odds are worked out meanwhile.
   */
  async function watch(t: Tournament, m: number, justPlayed: number | null = null) {
    const p = t.played[m], names = labelsOf(t, m), loading = bracketCurtain(t, m, justPlayed), place = placeOf(t, m), match = setupOf(t, m), seed = (t.seed + m * 104729) >>> 0;
    void loadHuman().catch(() => undefined);
    void loadArena(place).catch(() => undefined);
    loading.step(0.05, "FIGHTING IT OUT ON PAPER");
    let shown: SquadResult | null = null;
    const settle = () => {
      // (The end can be watched again, but it is one match.)
      const first = p.roll === null, fight = shown;
      p.roll = rollDie(seed);
      if (first && fight) writeDown(() => diceEntry(match.teams, match.sliders, fight, { chance: p.chance!, roll: p.roll!, match: m, size: t.size }, place.id, names));
      save(t);
    };
    let then = () => board(t);
    try {
      await Promise.all([workOut(t, m), loading.seen]);
      const roll = rollDie(seed), winner = winnerSide({ ...p, roll })!;
      // (Give the curtain a moment to be drawn: finding a long shot's win can take a second.)
      await new Promise((done) => setTimeout(done, 50));
      const fight = shown = fightWonBy(match, winner, p.typical[winner], seed);
      const after: Tournament = { ...t, played: t.played.map((x, i) => (i === m ? { ...p, roll } : x)) }, next = nextMatch(after);
      renderReplay(root, fight, match.teams, place, loading, (problem) => {
        if (problem) settle();
        problem ? board(t, m, problem) : then();
      }, {
        labels: names,
        onStart: () => void (next !== null && workOut(t, next, after).catch(() => undefined)),
        ending: (close) => {
          settle();
          const leave = (to: () => void) => () => {
            then = to;
            close();
          };
          const { bar, main } = next !== null
            ? bottomBar({ label: "NEXT FIGHT ▶", sub: versus(t, next), go: leave(() => void watch(t, next, m)) }, { label: "PAUSE AT THE BRACKET", go: leave(() => board(t)) })
            : bottomBar({ label: "SEE THE CHAMPION ▶", go: leave(() => board(t)) });
          return { result: outcome(t, m), bar, main };
        },
      });
    } catch (err) {
      loading.close();
      board(t, null, `The fight could not be shown: ${err instanceof Error ? err.message : String(err)} Press the button to try again.`);
    }
  }
  setup();
}
