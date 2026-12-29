import type { Warrior } from "../../data/schemas";
import { el } from "../dom";

/** One man of each team, picked at random, and never two of the same kind if it can be helped. */
function pickTwo(a: Warrior[], b: Warrior[]): [Warrior, Warrior] {
  const pairs = a.flatMap((x) => b.map((y): [Warrior, Warrior] => [x, y])), mixed = pairs.filter(([x, y]) => x.id !== y.id), from = mixed.length ? mixed : pairs;
  return from[Math.floor(Math.random() * from.length)];
}

const note = (w: Warrior, side: "a" | "b") => el("article", { class: `history-note side-${side}` }, el("h4", {}, w.name), el("p", {}, w.history ?? w.blurb));

/** A little history to read while the fight loads: who one fighter of each team really was. If both teams are all of one kind, it is told once. */
export function historyNotes(a: Warrior[], b: Warrior[]): HTMLElement {
  const [x, y] = pickTwo(a, b);
  return el("div", { class: "history-notes" }, note(x, "a"), x.id === y.id ? null : note(y, "b"));
}
