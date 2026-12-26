/** The random match-up buttons on the three set-up screens. */
import { el } from "./dom";
import type { Grouping } from "./grouping";

/** Two different items from the list. With `kind`, both are of the same kind. `now` is left out as the first pick, so pressing again always changes something. */
export function randomPair<T>(items: T[], kind?: (item: T) => string | undefined, now?: T | null): [T, T] | null {
  const foes = (a: T) => items.filter((b) => b !== a && (!kind || (kind(a) !== undefined && kind(b) === kind(a))));
  const all = items.filter((x) => foes(x).length), fresh = all.filter((x) => x !== now);
  if (!all.length) return null;
  const a = oneOf(fresh.length ? fresh : all);
  return [a, oneOf(foes(a))];
}
const oneOf = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** Out of ten teams, how many are made up how: [3, 1, 1] is three of one warrior and one each of two others. */
const MIXES: { tenths: number; mixes: number[][] }[] = [
  { tenths: 1, mixes: [[1, 1, 1, 1, 1]] },
  { tenths: 2, mixes: [[2, 1, 1, 1]] },
  { tenths: 4, mixes: [[3, 1, 1], [3, 2], [2, 2, 1]] },
  { tenths: 3, mixes: [[4, 1], [5]] },
];
/** Five random warriors, most often with several of the same: 9 teams in 10 have a double, 7 in 10 have three alike or two pairs, 3 in 10 have four or five alike. */
export function teamWithDoubles<T>(from: T[]): T[] {
  let roll = Math.random() * 10;
  const mix = oneOf((MIXES.find((m) => (roll -= m.tenths) < 0) ?? MIXES[0]).mixes), left = [...from];
  return mix.flatMap((n) => Array<T>(n).fill(left.splice(Math.floor(Math.random() * left.length), 1)[0]));
}

/** What "the same type" means: the fighting style headings of the select screens. */
export const styleOf = <T>(groupings: Grouping<T>[]) => groupings.find((g) => g.label === "FIGHTING STYLE")!.of;

/** The row under the two sides. `start` sits at its end, so nobody has to scroll past all the cards to begin. */
export function randomRow(choices: { label: string; hint: string; roll: () => void }[], start: HTMLButtonElement): HTMLElement {
  return el("div", { class: "ground-pick random-pick" }, el("span", { class: "meta" }, "RANDOM:"), ...choices.map(({ label, hint, roll }) => {
    const b = el("button", { title: hint }, `⚄ ${label}`);
    b.addEventListener("click", roll);
    return b;
  }), start);
}
