/** The small box beside a nation's card: what kind of unit, how big, with what weapons, dug in or not, and for which side. */
import { strength } from "../../data/companies";
import type { Modern } from "../../data/companyLoader";
import { el } from "../dom";
import { openBeside } from "../popup";
import { branchesOf, HELP, muster, SIZES, sizesOf, type FirePick } from "./force";
import { companyCard } from "./unitCard";

/** Every choice counts at once: `changed` redraws the two sides at the top of the screen. */
export function openUnitPopup(m: Modern, pick: FirePick, start: 0 | 1, card: HTMLElement, changed: () => void) {
  let side = start;
  const force = pick.sides[side]!, options = el("div", { class: "pop-rows" }), about = el("div", {}), details = el("details", {}, el("summary", {}, "MORE ABOUT THIS UNIT"), about);
  const row = <T,>(label: string, choices: [T, string, string?][], now: T, set: (v: T) => void) => el("div", { class: "pop-row", role: "group", "aria-label": label }, el("span", { class: "meta" }, label), ...choices.map(([v, text, small]) => {
    const b = el("button", { class: v === now ? "on" : "", "aria-pressed": String(v === now) }, text, small ? el("small", {}, small) : null);
    b.addEventListener("click", () => {
      set(v);
      show(label);
      changed();
    });
    return b;
  }));
  /** This unit goes to that side, and whoever was there takes its place. */
  const swap = (to: 0 | 1) => {
    if (to === side) return;
    pick.sides.reverse();
    side = to;
  };
  const dig = (on: boolean) => {
    force.dugIn = on;
    // Somebody has to attack.
    const other = pick.sides[side ? 0 : 1];
    if (on && other) other.dugIn = false;
  };

  const show = (pressed = "") => {
    const sizes = sizesOf(m, force.war, force.nation, force.branch);
    if (!sizes.includes(force.size)) force.size = sizes[0];
    options.replaceChildren(
      row<0 | 1>("SIDE", [[0, "BLUE"], [1, "RED"]], side, swap),
      row("TYPE", branchesOf(m, force.war, force.nation).map((b): [string, string] => [b, b.toUpperCase()]), force.branch, (v) => (force.branch = v)),
      row("SIZE", SIZES.filter(([s]) => sizes.includes(s)).map(([s, name]): [typeof s, string, string] => [s, name, `${strength(muster(m, { ...force, size: s }))} men`]), force.size, (v) => (force.size = v)),
      row("HEAVY", HELP, force.support, (v) => (force.support = v)),
      row("ORDERS", [[false, "ATTACK"], [true, "DUG IN"]], force.dugIn, dig));
    about.replaceChildren(companyCard(muster(m, force)));
    // The rows are drawn afresh, so give the keyboard back its place.
    if (pressed) options.querySelector<HTMLElement>(`[aria-label="${pressed}"] .on`)?.focus();
  };
  const done = el("button", { class: "mode run" }, el("strong", {}, "✔ DONE")), remove = el("button", { class: "back" }, "REMOVE");
  show();
  const close = openBeside(card, `${force.nation}, ${force.war}`.toUpperCase(), el("div", { class: "pop-body" }, options, details, el("div", { class: "pop-end" }, done, remove)));
  done.addEventListener("click", close);
  remove.addEventListener("click", () => {
    pick.sides[side] = null;
    close();
    changed();
  });
}
