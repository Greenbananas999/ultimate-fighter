import type { Warrior } from "../../data/schemas";
import { el } from "../dom";
import { groupedCards, WARRIOR_GROUPINGS } from "../grouping";
import type { DuelState } from "./state";

/** Pick two fighters from cards. First click = Fighter A, second = Fighter B. */
export function renderSelect(root: HTMLElement, warriors: Warrior[], state: DuelState, go: { back: () => void; next: () => void }) {
  const slotA = el("div", { class: "slot slot-a" });
  const slotB = el("div", { class: "slot slot-b" });
  const nextBtn = el("button", { class: "mode run" }, el("strong", {}, "TALE OF THE TAPE ▶"));
  const cards = new Map<string, HTMLElement>();

  const refresh = () => {
    slotA.replaceChildren(el("span", {}, "FIGHTER A"), el("strong", {}, state.a?.name ?? "— select —"));
    slotB.replaceChildren(el("span", {}, "FIGHTER B"), el("strong", {}, state.b?.name ?? "— select —"));
    for (const [id, card] of cards) {
      card.classList.toggle("picked-a", state.a?.id === id);
      card.classList.toggle("picked-b", state.b?.id === id);
    }
    nextBtn.disabled = !(state.a && state.b);
  };

  for (const w of warriors) {
    const card = el(
      "button",
      { class: "pick-card" },
      el("strong", {}, w.name),
      el("span", { class: "meta" }, w.era),
      el("span", { class: "pick-origin" }, w.origin),
    );
    card.addEventListener("click", () => {
      if (state.a?.id === w.id) state.a = null;
      else if (state.b?.id === w.id) state.b = null;
      else if (!state.a) state.a = w;
      else state.b = w; // replaces B if both are set
      refresh();
    });
    cards.set(w.id, card);
  }

  const back = el("button", { class: "back" }, "◀ MAIN MENU");
  back.addEventListener("click", go.back);
  nextBtn.addEventListener("click", go.next);

  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "SELECT COMBATANTS"), el("p", {}, "// CLICK TWO WARRIORS. CLICK AGAIN TO REMOVE.")),
    back,
    el("div", { class: "versus slots" }, slotA, el("span", { class: "vs" }, "VS"), slotB),
    groupedCards("duel", warriors, cards, WARRIOR_GROUPINGS),
    nextBtn,
  );
  refresh();
}
