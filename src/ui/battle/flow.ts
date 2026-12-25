import { fieldOf, type Battlefield } from "../../data/mapSchema";
import type { Army } from "../../data/schemas";
import { makeField, type Field } from "../../sim/field";
import { makeSky } from "../../sim/weather";
import { holdCouncil, type Plans } from "./council";
import { tellApart } from "./names";
import { renderBattleSelect, type BattlePick } from "./select";
import type { takePending } from "./maps";
import { renderBattleView } from "./view";

const seed = () => (Math.random() * 2 ** 32) >>> 0;

/** Battle mode: pick two armies and the ground → the generals make their plans → watch them fight in 3D. */
export function startBattle(root: HTMLElement, armies: Army[], maps: Battlefield[], toMenu: () => void, resume?: ReturnType<typeof takePending>) {
  const pick: BattlePick = { a: armies.find((x) => x.id === (resume?.a ?? "alexander-macedon")) ?? null, b: armies.find((x) => x.id === (resume?.b ?? "caesar-rome")) ?? null, ground: "random", sky: { weather: "random", hour: "random" }, map: resume?.fresh ?? null };
  const select = () => {
    document.body.classList.remove("battle-mode");
    renderBattleSelect(root, armies, maps, pick, { back: toMenu, fight: () => {
      const field = pick.map ? fieldOf(pick.map) : makeField(pick.ground, seed());
      council({ ...field, sky: makeSky(pick.sky, seed(), field.sky) });
    } });
  };
  const council = (field: Field) => {
    document.body.classList.remove("battle-mode");
    window.scrollTo(0, 0);
    holdCouncil(root, tellApart(pick.a!, pick.b!), field, { back: select, ready: (plans) => fight(field, plans) });
  };
  const fight = (field: Field, plans: Plans) => {
    document.body.classList.add("battle-mode");
    renderBattleView(root, ...tellApart(pick.a!, pick.b!), { field, plans }, { back: select, again: () => fight(field, plans), replan: () => council(field) });
  };
  select();
}
