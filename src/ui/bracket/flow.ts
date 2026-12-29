import type { Featured, Squad } from "../../data/roster";
import type { Warrior } from "../../data/schemas";
import { loadArena } from "../../render/arena/load";
import { diceEntry, seedingEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { loadHuman } from "../../render/human/data";
import { fightWonBy, rollDie } from "../../sim/bracket/dice";
import { duelFight, squadFight } from "../../sim/bracket/fights";
import { seedInWorkers } from "../../sim/bracket/runInWorker";
import { pairCount, type PairScore } from "../../sim/bracket/seeding";
import { topToBottom } from "../../sim/bracket/tree";
import type { DuelResult } from "../../sim/duel";
import type { SquadResult } from "../../sim/squad/types";
import { el } from "../dom";
import { renderReplay as renderDuel, type MatchEnds } from "../duel/replay";
import { renderResults as renderDuelStats } from "../duel/results";
import { fightAt, setTerrain } from "../duel/state";
import { renderReplay as renderSquads } from "../squad/replay";
import { renderResults as renderSquadStats } from "../squad/results";
import { bottomBar, type Choice } from "./bar";
import { renderBoard } from "./board";
import { bracketCurtain } from "./curtain";
import type { Exit } from "./exits";
import { nameAll } from "./names";
import { summaryOf, workOut } from "./odds";
import { outcome } from "./outcome";
import { duelAt, keepShape, labelsOf, nameOf, newBracketState, newTournament, nextMatch, placeOf, restore, save, setupOf, versus, winnerSide, type Draw, type Tournament } from "./state";
import { renderSetup } from "./setup";

/** A ready-made fight from the home page, and where to go after it: first the way on that is offered most, then the other ones. */
export interface ReadyMade { fight: Featured; onward: () => Choice[] }

const newSeed = () => (Math.random() * 2 ** 32) >>> 0;

/** Duels of every size. Two teams: pick them → the fight in 3D → rematch or final stats. More teams: pick them → the draw → fight after fight in 3D → a champion. A ready-made fight skips the picking and begins at once. */
export function startBracket(root: HTMLElement, warriors: Warrior[], squads: Squad[], toMenu: () => void, ready?: ReadyMade) {
  const state = newBracketState();
  /** Set as long as the ready-made fight is the one being watched. */
  let deck = ready;

  function setup(problem?: string) {
    const old = restore(warriors);
    renderSetup(root, warriors, squads, state, {
      back: toMenu,
      start: () => {
        deck = undefined;
        keepShape(state);
        void draw(state.teams.slice(0, state.size), state.size === 2 ? "LISTED" : state.draw);
      },
      resume: old && (() => ((deck = undefined), nameAll(old.teams), board(old))),
    }, problem);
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
        order = await seedInWorkers({ teams: teams.map((s) => s.men), sliders: conditions.sliders, town: conditions.place?.town, seed: newSeed() }, (score) => (fill.style.width = `${(scores.push(score) / pairs) * 100}%`));
        writeDown(() => seedingEntry(teams.map((s) => s.men), teams.map(nameOf), conditions.sliders, scores));
      } catch (err) {
        root.replaceChildren(el("pre", { class: "errors" }, `SIMULATION FAILED\n${String(err)}`));
        return;
      }
    }
    const t = newTournament(size, how, order.map((i) => ({ name: teams[i].name, men: [...teams[i].men] })), conditions, newSeed());
    nameAll(t.teams);
    save(t);
    size === 2 || deck ? void watch(t, 0) : board(t);
  }

  /** The same teams once more, with new dice. (A listed bracket keeps its pairs, so put them back in the listed order first.) */
  const again = (t: Tournament) => void draw(t.draw === "LISTED" ? topToBottom(t.size).map((seed) => t.teams[seed]) : t.teams, t.draw, t.conditions);

  function board(t: Tournament, look: number | null = null, problem?: string) {
    renderBoard(root, t, look, { watch: (m) => void watch(t, m), setup: () => setup(), again: () => again(t), stats: (m) => (summaryOf(t, m) ? () => stats(t, m) : null), menu: toMenu, onward: deck?.onward }, problem);
    // (Get ahead with the next fight while the bracket is being looked at.)
    const next = nextMatch(t);
    if (next !== null) void workOut(t, next).catch(() => undefined);
    window.scrollTo(0, 0);
  }

  /** The full stats of a match: the odds in detail, and everything that happened in the fight that was shown. They are there until the page is closed. */
  function stats(t: Tournament, m: number, problem?: string) {
    const s = summaryOf(t, m), { teams } = setupOf(t, m), names = labelsOf(t, m), watchIt: Exit = { label: "▶ WATCH THE FIGHT AGAIN", go: () => void watch(t, m), main: true };
    const exits: Exit[] = t.size === 2 ? [...(deck ? deck.onward().map(({ label, sub, go }, i) => ({ label: `${label}${sub ? ` · ${sub}` : ""}`, go, main: !i })) : []), { ...watchIt, main: !deck }, { label: "↻ REMATCH", go: () => again(t) }, { label: "⚙ CHANGE THE TEAMS", go: () => setup() }, { label: "◀ MAIN MENU", go: toMenu }] : [{ ...watchIt, main: false }, { label: "◀ BACK TO THE BRACKET", go: () => board(t, m), main: true }];
    if (!s) return t.size === 2 ? setup(problem) : board(t, m, problem);
    if ("duel" in s) renderDuelStats(root, s.duel, teams[0][0], teams[1][0], names, exits, problem);
    else renderSquadStats(root, s.squads, { teams }, names, exits, problem);
    window.scrollTo(0, 0);
  }
  /** Where a match leads if it is left early, or if it can't be shown: the bracket, or the stats of a single fight. */
  const leaveTo = (t: Tournament, m: number, problem?: string) => (t.size === 2 ? stats(t, m, problem) : board(t, problem ? m : null, problem));

  /**
   * One match. The bracket is shown while it loads, with the winner of `justPlayed` moving on. The dice fall in secret, and the fight then begins
   * by itself; it is one that ends the way the dice fell. The odds come out at the end, with a big button to the next fight. That one's odds are worked out meanwhile.
   */
  async function watch(t: Tournament, m: number, justPlayed: number | null = null) {
    const p = t.played[m], names = labelsOf(t, m), loading = bracketCurtain(t, m, justPlayed), place = placeOf(t, m), match = setupOf(t, m), seed = (t.seed + m * 104729) >>> 0;
    void loadHuman().catch(() => undefined);
    void loadArena(place).catch(() => undefined);
    loading.step(0.05, "FIGHTING IT OUT ON PAPER");
    let shown: SquadResult | DuelResult | null = null;
    const settle = () => {
      // (The end can be watched again, but it is one match.)
      const first = p.roll === null, fight = shown;
      p.roll = rollDie(seed);
      // (The odds of a single fight are in the log already.)
      if (first && fight && t.size > 2) writeDown(() => diceEntry(match.teams, match.sliders, fight, { chance: p.chance!, roll: p.roll!, match: m, size: t.size }, place.id, names));
      save(t);
    };
    let then = () => leaveTo(t, m);
    try {
      await Promise.all([workOut(t, m), loading.moved]);
      const roll = rollDie(seed), winner = winnerSide({ ...p, roll })!;
      // (Give the curtain a moment to be drawn: finding a long shot's win can take a second.)
      await new Promise((done) => setTimeout(done, 50));
      const after: Tournament = { ...t, played: t.played.map((x, i) => (i === m ? { ...p, roll } : x)) }, next = nextMatch(after);
      const done = (problem?: string) => {
        if (problem) settle();
        problem ? leaveTo(t, m, problem) : then();
      };
      const ends: MatchEnds = {
        labels: names,
        exit: t.size === 2 ? "FINAL STATS ▶" : "BRACKET",
        onStart: () => void (next !== null && workOut(t, next, after).catch(() => undefined)),
        ending: (close) => {
          settle();
          const leave = (to: () => void) => () => {
            then = to;
            close();
          };
          const [first, ...others] = deck?.onward() ?? [], away = (c: Choice): Choice => ({ ...c, go: leave(c.go) });
          const { bar, main } = t.size === 2 && first
            ? bottomBar(away(first), ...others.map(away), { label: "◀ MAIN MENU", go: leave(toMenu) }, { label: "↻ REMATCH", go: leave(() => again(t)) }, { label: "FINAL STATS", go: leave(() => stats(t, m)) })
            : t.size === 2
            ? bottomBar({ label: "↻ REMATCH", sub: "the same teams, with new dice", go: leave(() => again(t)) }, { label: "⚙ CHANGE THE TEAMS", go: leave(() => setup()) }, { label: "FINAL STATS", go: leave(() => stats(t, m)) })
            : next !== null
              ? bottomBar({ label: "NEXT FIGHT ▶", sub: versus(t, next), go: leave(() => void watch(t, next, m)) }, { label: "PAUSE AT THE BRACKET", go: leave(() => board(t)) })
              : bottomBar({ label: "SEE THE CHAMPION ▶", go: leave(() => board(t)) });
          return { result: outcome(t, m), bar, main };
        },
      };
      const numbers = summaryOf(t, m);
      if (duelAt(t, m)) {
        const [[a], [b]] = match.teams, fight = fightWonBy(duelFight(match.teams, match.sliders, place.town), winner, p.typical[winner], seed);
        shown = fight;
        if (numbers && "duel" in numbers) numbers.duel.representative = fight;
        renderDuel(root, fight, a, b, place, loading, done, ends);
      } else {
        const fight = fightWonBy(squadFight(match), winner, p.typical[winner], seed);
        shown = fight;
        if (numbers && "squads" in numbers) numbers.squads.representative = fight;
        renderSquads(root, fight, match.teams, place, loading, done, ends);
      }
    } catch (err) {
      loading.close();
      leaveTo(t, m, `The fight could not be shown: ${err instanceof Error ? err.message : String(err)} Press the button to try again.`);
    }
  }
  if (!ready) return setup();
  // (The set-up screen gets these teams too, for whoever wants to change them afterwards.)
  const { teams, place } = ready.fight;
  state.size = teams.length as Tournament["size"];
  state.most = Math.max(...teams.map((s) => s.men.length));
  teams.forEach((s, i) => (state.teams[i] = { name: "", men: [...s.men] }));
  state.dealt = null;
  setTerrain(state, place?.id ?? "open");
  void draw(teams.map((s) => ({ name: s.name, men: [...s.men] })), teams.length === 2 ? "LISTED" : "RANDOM");
}
