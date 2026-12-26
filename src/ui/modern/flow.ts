import type { Modern } from "../../data/companyLoader";
import { fightItOut } from "./fight";
import type { FireResult } from "../../sim/modern/firefight";
import type { FireField } from "../../sim/modern/ground";
import { groundFor } from "../../sim/modern/places";
import { fireEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { el } from "../dom";
import { briefCaptains } from "./council";
import type { FirePlans } from "./plans";
import { firstPick, holderOf, isBig, kindsOf, sides } from "./force";
import { renderFireSelect } from "./select";
import { renderFireView } from "./view";

/** Firefight mode: pick two companies → the captains plan → watch it squad by squad in 3D. */
export function startFirefight(root: HTMLElement, modern: Modern, toMenu: () => void) {
  const { companies } = modern;
  if (!companies.length) {
    const back = el("button", { class: "back" }, "◀ MAIN MENU");
    back.addEventListener("click", toMenu);
    return root.replaceChildren(back, el("p", { class: "hint" }, "No rifle companies could be loaded. The main menu lists what is wrong with each file."));
  }
  const pick = firstPick(modern);
  const page = (battle: boolean) => {
    document.body.classList.toggle("battle-mode", battle);
    window.scrollTo(0, 0);
  };
  const select = () => {
    page(false);
    renderFireSelect(root, modern, pick, { back: toMenu, fight: () => council(groundFor(...sides(modern, pick)!, (Math.random() * 2 ** 32) >>> 0, pick.ground, holderOf(pick))) });
  };
  const council = (field: FireField) => {
    page(false);
    briefCaptains(root, sides(modern, pick)!, field, holderOf(pick), { back: select, ready: (plans) => fight(field, plans) });
  };
  const fight = async (field: FireField, plans: FirePlans) => {
    page(false);
    const both = sides(modern, pick)!, stop = new AbortController(), back = el("button", { class: "back" }, "◀ CHOOSE UNITS");
    back.addEventListener("click", () => {
      stop.abort();
      select();
    });
    root.replaceChildren(back, el("h1", {}, "THE FIRST SHOTS"), el("p", { class: "flavor" }, isBig(pick) ? "A thousand men are finding their places. This takes a few seconds…" : "Everyone to his place…"));
    let result: FireResult;
    try {
      result = await fightItOut(both, (Math.random() * 2 ** 32) >>> 0, { field, holder: holderOf(pick), plans: [plans[0].plan, plans[1].plan] }, stop.signal);
    } catch (err) {
      if (!stop.signal.aborted) root.replaceChildren(back, el("p", { class: "hint" }, `The fight couldn't be worked out: ${(err as Error).message}`));
      return;
    }
    if (stop.signal.aborted) return;
    const kinds = kindsOf(pick), holder = holderOf(pick);
    writeDown(() => fireEntry("firefight", both, kinds, holder, result, field, plans));
    page(true);
    renderFireView(root, both, result, { field, holder: holderOf(pick), plans }, { back: select, again: () => fight(field, plans), replan: () => council(field) });
  };
  select();
}
