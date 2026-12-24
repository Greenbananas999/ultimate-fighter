import type { Company } from "../../data/companies";
import { makeBocage, type FireField } from "../../sim/modern/ground";
import { el } from "../dom";
import { briefCaptains } from "./council";
import type { FirePlans } from "./plans";
import { renderFireSelect, sides, type FirePick } from "./select";
import { renderFireView } from "./view";

/** Firefight mode: pick two companies → the captains plan → watch it squad by squad in 3D. */
export function startFirefight(root: HTMLElement, companies: Company[], toMenu: () => void) {
  if (!companies.length) {
    const back = el("button", { class: "back" }, "◀ MAIN MENU");
    back.addEventListener("click", toMenu);
    return root.replaceChildren(back, el("p", { class: "hint" }, "No rifle companies could be loaded. The main menu lists what is wrong with each file."));
  }
  const find = (id: string, other: number) => companies.find((c) => c.id === id) ?? companies[other] ?? companies[0];
  const pick: FirePick = { a: find("us-rifle-1944", 0), b: find("german-grenadier-1944", 1), size: "company", holder: "nobody", support: ["tanks", "tanks"] };
  const page = (battle: boolean) => {
    document.body.classList.toggle("battle-mode", battle);
    window.scrollTo(0, 0);
  };
  const select = () => {
    page(false);
    renderFireSelect(root, companies, pick, { back: toMenu, fight: () => council(makeBocage((Math.random() * 2 ** 32) >>> 0)) });
  };
  const council = (field: FireField) => {
    page(false);
    briefCaptains(root, sides(pick), field, pick.holder, { back: select, ready: (plans) => fight(field, plans) });
  };
  const fight = (field: FireField, plans: FirePlans) => {
    page(true);
    renderFireView(root, sides(pick), { field, holder: pick.holder, plans }, { back: select, again: () => fight(field, plans), replan: () => council(field) });
  };
  select();
}
