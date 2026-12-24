import type { Roster } from "../../data/loader";
import type { HistoricalBattle } from "../../data/history";
import { holdCouncil, type Plans } from "../battle/council";
import { renderBattleView } from "../battle/view";
import { renderBattlePage } from "./battle";
import { renderGeneralPage } from "./general";
import { renderLab } from "./list";

const OPEN = "history-lab-general";
/** Saving a general reloads the page. This remembers whose page to come back to. */
export const rememberGeneral = (id: string) => sessionStorage.setItem(OPEN, id);
export function reopenGeneral(): string | null {
  const id = sessionStorage.getItem(OPEN);
  sessionStorage.removeItem(OPEN);
  return id;
}

/** History Lab: pick a real battle to refight, or a general to train on all of his. */
export function startHistory(root: HTMLElement, roster: Roster, toMenu: () => void, openGeneral?: string) {
  let leave = () => {};
  /** Every screen gets a signal that stops its work when you move on. */
  const show = (draw: (signal: AbortSignal) => void, full = false) => {
    leave();
    const stop = new AbortController();
    leave = () => stop.abort();
    document.body.classList.toggle("battle-mode", full);
    window.scrollTo(0, 0);
    draw(stop.signal);
  };
  const out = () => {
    leave();
    toMenu();
  };
  const lab = () => show(() => renderLab(root, roster, { back: out, battle, general }));
  const battle = (b: HistoricalBattle) => show((signal) => renderBattlePage(root, b, { back: lab, general, watch: (plans) => fight(b, plans), council: () => council(b) }, signal));
  const general = (id: string) => {
    const g = roster.generals.find((x) => x.id === id);
    if (g) show((signal) => renderGeneralPage(root, g, roster.battles, { back: lab, battle }, signal));
    else lab();
  };
  const council = (b: HistoricalBattle) => show(() => holdCouncil(root, b.armies, b.field, { back: () => battle(b), ready: (plans) => fight(b, plans) }, b));
  const fight = (b: HistoricalBattle, plans: Plans) =>
    show(() => renderBattleView(root, b.armies[0], b.armies[1], { field: b.field, plans, history: b }, { back: () => battle(b), again: () => fight(b, plans), replan: () => council(b) }), true);
  if (openGeneral) general(openGeneral);
  else lab();
}
