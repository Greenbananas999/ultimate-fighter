/** The pop-up behind a nation's card: what kind of unit, how big, with what weapons, dug in or not, and for which side. */
import { strength } from "../../data/companies";
import type { Modern } from "../../data/companyLoader";
import { el } from "../dom";
import { openPopup } from "../popup";
import { branchesOf, HELP, muster, SIZES, sizesOf, type FirePick, type Force } from "./force";
import { companyCard } from "./unitCard";

const NAMES = ["BLUE", "RED"];

/** Nothing changes in `pick` until the player presses the button at the bottom. */
export function openUnitPopup(m: Modern, pick: FirePick, start: Force, first: 0 | 1, changed: () => void) {
  let side = first, force: Force = { ...start };
  const options = el("div", {}), details = el("div", {}), add = el("button", { class: "mode run" }, ""), remove = el("button", { class: "back" }, "REMOVE");
  const row = <T,>(label: string, choices: [T, string][], now: T, set: (v: T) => void, note = "") => el("div", { class: "ground-pick" }, el("span", { class: "meta" }, label), ...choices.map(([v, text]) => {
    const b = el("button", v === now ? { class: "on", "aria-pressed": "true" } : { "aria-pressed": "false" }, text);
    b.addEventListener("click", () => {
      set(v);
      show(label);
    });
    return b;
  }), note ? el("span", { class: "pick-origin" }, note) : null);

  const show = (pressed = "") => {
    const sizes = sizesOf(m, force.nation, force.branch), other = pick.sides[side ? 0 : 1];
    if (!sizes.includes(force.size)) force.size = sizes[0];
    const men = (size: Force["size"]) => strength(muster(m, { ...force, size }));
    options.replaceChildren(
      row("SIDE:", [[0, "BLUE"], [1, "RED"]] as [0 | 1, string][], side, (v) => (side = v)),
      row("TYPE:", branchesOf(m, force.nation).map((b): [string, string] => [b, b.toUpperCase()]), force.branch, (v) => (force.branch = v)),
      row("SIZE:", SIZES.filter(([s]) => sizes.includes(s)).map(([s, name]): [Force["size"], string] => [s, `${name} (${men(s)} MEN)`]), force.size, (v) => (force.size = v)),
      row("HEAVY WEAPONS:", HELP, force.support, (v) => (force.support = v)),
      row("POSITION:", [[false, "ATTACKING"], [true, "DUG IN"]], force.dugIn, (v) => (force.dugIn = v), force.dugIn && other?.dugIn ? `${NAMES[side ? 0 : 1]} will have to attack: only one side can be dug in.` : ""));
    details.replaceChildren(companyCard(muster(m, force)));
    add.replaceChildren(el("strong", {}, pick.sides[side] ? `✔ USE THIS UNIT FOR ${NAMES[side]}` : `✔ ADD TO ${NAMES[side]}`));
    remove.hidden = !pick.sides[side];
    // The rows are drawn afresh, so give the keyboard back its place.
    if (pressed) [...options.children].find((r) => r.firstChild?.textContent === pressed)?.querySelector<HTMLElement>("button.on")?.focus();
  };
  const close = openPopup(start.nation.toUpperCase(), el("div", {}, options, details, el("div", { class: "pop-end" }, add, remove)));
  const done = (f: Force | null) => {
    pick.sides[side] = f;
    const other = pick.sides[side ? 0 : 1];
    if (f?.dugIn && other) other.dugIn = false;
    close();
    changed();
  };
  add.addEventListener("click", () => done(force));
  remove.addEventListener("click", () => done(null));
  show();
}
