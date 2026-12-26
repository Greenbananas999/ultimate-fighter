import type { Modern } from "../../data/companyLoader";
import { loadRegion } from "../../data/frontFiles";
import type { Front } from "../../data/fronts";
import type { Snap } from "../../sim/front/round";
import type { Clash } from "../../sim/front/state";
import type { FireResult } from "../../sim/modern/firefight";
import { fireEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { el } from "../dom";
import { briefCaptains } from "../modern/council";
import { fightItOut } from "../modern/fight";
import type { FirePlans } from "../modern/plans";
import { renderFireView } from "../modern/view";
import { meeting, outcome, type Meeting } from "./bridge";
import { Campaign } from "./campaign";
import { renderFrontSelect } from "./select";
import { renderWar } from "./view";

const BACK = "◀ BACK TO THE WAR MAP";
/** Front mode: pick a battle → two generals fight it on the map → step into any clash as a Firefight → the result moves the front. */
export function startFront(root: HTMLElement, fronts: Front[], modern: Modern, toMenu: () => void) {
  const page = (full: boolean) => {
    document.body.classList.toggle("battle-mode", full);
    window.scrollTo(0, 0);
  };
  const select = () => {
    page(false);
    renderFrontSelect(root, fronts, { back: toMenu, start: open });
  };
  const open = async (f: Front) => {
    page(false);
    root.replaceChildren(el("h1", {}, f.name.toUpperCase()), el("p", { class: "flavor" }, "Unrolling the maps…"));
    try {
      war(new Campaign(f, await loadRegion(f.id)));
    } catch (err) {
      const back = el("button", { class: "back" }, "◀ CHOOSE A BATTLE");
      back.addEventListener("click", select);
      root.replaceChildren(back, el("p", { class: "hint" }, `This battle couldn't be opened: ${(err as Error).message}`));
    }
  };
  const war = (c: Campaign) => {
    page(true);
    const close = (then: () => void) => () => {
      c.close();
      then();
    };
    renderWar(root, c, { back: close(select), again: close(() => open(c.front)), fight: (clash, snap, hour) => brief(c, clash, snap, hour) });
  };
  const brief = (c: Campaign, clash: Clash, snap: Snap, hour: number) => {
    page(false);
    const m = meeting(c.world, c.round!.from.units, snap, clash, modern.battalions, (Math.random() * 2 ** 32) >>> 0);
    briefCaptains(root, m.sides, m.field, m.holder, { back: () => war(c), ready: (plans) => fight(c, m, plans, hour), exit: BACK });
  };
  const fight = async (c: Campaign, m: Meeting, plans: FirePlans, hour: number) => {
    const stop = new AbortController(), back = el("button", { class: "back" }, BACK), text = el("p", { class: "flavor" }, "The battalions are finding their places. This takes a few seconds…");
    back.addEventListener("click", () => {
      stop.abort();
      war(c);
    });
    root.replaceChildren(back, el("h1", {}, "THE FIRST SHOTS"), text);
    let result: FireResult;
    try {
      result = await fightItOut(m.sides, (Math.random() * 2 ** 32) >>> 0, { field: m.field, holder: m.holder, plans: [plans[0].plan, plans[1].plan] }, stop.signal);
    } catch (err) {
      if (!stop.signal.aborted) text.textContent = `The fight couldn't be worked out: ${(err as Error).message}`;
      return;
    }
    if (stop.signal.aborted) return;
    writeDown(() => fireEntry("front-firefight", m.sides, ["battalion, worn down", "battalion, worn down"], m.holder, result, m.field, plans));
    page(true);
    // Whoever watches, the battle hears of it: leaving early doesn't undo the fight.
    renderFireView(root, m.sides, result, { field: m.field, holder: m.holder, plans }, { exit: BACK, back: async () => {
      page(false);
      root.replaceChildren(el("p", { class: "flavor" }, "Word of the fight reaches headquarters…"));
      await c.change(outcome(m, result, hour));
      war(c);
    } });
  };
  select();
}
