import type { Army } from "../../data/schemas";
import { makeField, type Field } from "../../sim/field";
import { makeSky } from "../../sim/weather";
import { holdCouncil, type Plans } from "./council";
import { renderBattleSelect, type BattlePick } from "./select";
import { renderBattleView } from "./view";

const seed = () => (Math.random() * 2 ** 32) >>> 0;

/** Battle mode: pick two armies and the ground → the generals make their plans → watch them fight in 3D. */
export function startBattle(root: HTMLElement, armies: Army[], toMenu: () => void) {
  const pick: BattlePick = { a: armies.find((x) => x.id === "alexander-macedon") ?? null, b: armies.find((x) => x.id === "caesar-rome") ?? null, ground: "random", sky: { weather: "random", hour: "random" } };
  const select = () => {
    document.body.classList.remove("battle-mode");
    renderBattleSelect(root, armies, pick, { back: toMenu, fight: () => council({ ...makeField(pick.ground, seed()), sky: makeSky(pick.sky, seed()) }) });
  };
  const council = (field: Field) => {
    document.body.classList.remove("battle-mode");
    window.scrollTo(0, 0);
    holdCouncil(root, [pick.a!, pick.b!], field, { back: select, ready: (plans) => fight(field, plans) });
  };
  const fight = (field: Field, plans: Plans) => {
    document.body.classList.add("battle-mode");
    renderBattleView(root, pick.a!, pick.b!, { field, plans }, { back: select, again: () => fight(field, plans), replan: () => council(field) });
  };
  select();
}
