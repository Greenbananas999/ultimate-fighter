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
