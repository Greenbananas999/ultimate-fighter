import type { Modern } from "../../data/companyLoader";
import { fightItOut } from "./fight";
import type { FireResult } from "../../sim/modern/firefight";
import { makeBocage, type FireField } from "../../sim/modern/ground";
import { el } from "../dom";
import { briefCaptains } from "./council";
import type { FirePlans } from "./plans";
import { renderFireSelect, sides, type FirePick } from "./select";
import { renderFireView } from "./view";

/** Firefight mode: pick two companies → the captains plan → watch it squad by squad in 3D. */
export function startFirefight(root: HTMLElement, modern: Modern, toMenu: () => void) {
  const { companies } = modern;
  if (!companies.length) {
    const back = el("button", { class: "back" }, "◀ MAIN MENU");
    back.addEventListener("click", toMenu);
    return root.replaceChildren(back, el("p", { class: "hint" }, "No rifle companies could be loaded. The main menu lists what is wrong with each file."));
  }
  const find = (id: string, other: number) => companies.find((c) => c.id === id) ?? companies[other] ?? companies[0];
  const pick: FirePick = { a: find("us-rifle-1944", 0), b: find("german-grenadier-1944", 1), size: modern.battalions.length ? "battalion" : "company", holder: "nobody", support: ["tanks", "tanks"] };
  const page = (battle: boolean) => {
    document.body.classList.toggle("battle-mode", battle);
    window.scrollTo(0, 0);
  };
  const select = () => {
    page(false);
    renderFireSelect(root, modern, pick, { back: toMenu, fight: () => council(makeBocage((Math.random() * 2 ** 32) >>> 0, pick.size === "battalion")) });
  };
  const council = (field: FireField) => {
    page(false);
    briefCaptains(root, sides(pick), field, pick.holder, { back: select, ready: (plans) => fight(field, plans) });
  };
  const fight = async (field: FireField, plans: FirePlans) => {
    page(false);
    const both = sides(pick), stop = new AbortController(), back = el("button", { class: "back" }, "◀ COMPANY SELECT");
    back.addEventListener("click", () => {
      stop.abort();
      select();
    });
    root.replaceChildren(back, el("h1", {}, "THE FIRST SHOTS"), el("p", { class: "flavor" }, pick.size === "battalion" ? "A thousand men are finding their places. This takes a few seconds…" : "Everyone to his place…"));
    let result: FireResult;
    try {
      result = await fightItOut(both, (Math.random() * 2 ** 32) >>> 0, { field, holder: pick.holder, plans: [plans[0].plan, plans[1].plan] }, stop.signal);
    } catch (err) {
      if (!stop.signal.aborted) root.replaceChildren(back, el("p", { class: "hint" }, `The fight couldn't be worked out: ${(err as Error).message}`));
      return;
    }
    if (stop.signal.aborted) return;
    page(true);
    renderFireView(root, both, result, { field, holder: pick.holder, plans }, { back: select, again: () => fight(field, plans), replan: () => council(field) });
  };
  select();
}
