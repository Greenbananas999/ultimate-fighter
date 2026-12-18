import type { Army } from "../../data/schemas";
import { renderBattleSelect, type BattlePick } from "./select";
import { renderBattleView } from "./view";

/** Battle mode: pick two armies → watch them fight in 3D. */
export function startBattle(root: HTMLElement, armies: Army[], toMenu: () => void) {
  const pick: BattlePick = { a: armies.find((x) => x.id === "alexander-macedon") ?? null, b: armies.find((x) => x.id === "caesar-rome") ?? null };
  const select = () => {
    document.body.classList.remove("battle-mode");
    renderBattleSelect(root, armies, pick, { back: toMenu, fight });
  };
  const fight = () => {
    document.body.classList.add("battle-mode");
    renderBattleView(root, pick.a!, pick.b!, { back: select, again: fight });
  };
  select();
}
