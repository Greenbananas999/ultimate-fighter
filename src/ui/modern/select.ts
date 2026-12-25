/** Firefight set-up, laid out like the army screen: click a nation, choose its unit in the box beside it, then fight. */
import { strength } from "../../data/companies";
import type { Modern } from "../../data/companyLoader";
import { el } from "../dom";
import { branchesOf, holderOf, isBig, muster, nationsOf, newForce, sides as sidesOf, sizesOf, type FirePick } from "./force";
import { fireOdds } from "./odds";
import { openUnitPopup } from "./unitPopup";

/** A battalion fight takes several seconds to work out, so its odds come from fewer of them. */
const runsFor = (p: FirePick) => (isBig(p) ? 24 : 60);

const WEAPONS = { none: "no heavy weapons", mortars: "mortars", tanks: "mortars, guns and tanks" };

function nationCard(m: Modern, nation: string) {
  const files = [...m.companies, ...m.battalions].filter((c) => c.nation === nation), men = branchesOf(m, nation).flatMap((branch) => sizesOf(m, nation, branch).map((size) => strength(muster(m, { nation, branch, size, support: "tanks", dugIn: false }))));
  return el("button", { class: "pick-card army-card" },
    el("strong", {}, nation),
    el("span", { class: "meta" }, [...new Set(files.map((c) => c.era))].join(" · ")),
    ...branchesOf(m, nation).map((b) => el("span", { class: "pick-origin" }, b)),
    el("span", { class: "pick-origin" }, `${Math.min(...men)} to ${Math.max(...men)} men`),
    el("span", { class: "badge" }, "CHOOSE A UNIT ▸"));
}

export function renderFireSelect(root: HTMLElement, m: Modern, pick: FirePick, go: { back: () => void; fight: () => void }) {
  const slots = [el("button", { class: "slot slot-a slot-btn" }), el("button", { class: "slot slot-b slot-btn" })], oddsOut = el("div", { class: "odds" }), cards = new Map<string, HTMLElement>();
  const oddsBtn = el("button", { class: "back" }, ""), back = el("button", { class: "back" }, "◀ MAIN MENU"), fight = el("button", { class: "mode run big" }, el("strong", {}, "⚔ BRIEF THE OFFICERS"));
  let running = new AbortController();
  const sides = (p: FirePick) => sidesOf(m, p);

  const refresh = () => {
    running.abort();
    running = new AbortController();
    slots.forEach((slot, s) => {
      const f = pick.sides[s], c = f && muster(m, f);
      slot.replaceChildren(el("span", {}, s ? "RED" : "BLUE"), el("strong", {}, c?.name ?? "— select —"),
        el("span", {}, f && c ? `${c.captain.name} · ${strength(c)} men · ${f.dugIn ? "dug in" : "attacking"} · ${WEAPONS[f.support]}` : "Click a nation below."),
        el("span", { class: "slot-change" }, f ? "CHANGE ▸" : ""));
      (slot as HTMLButtonElement).disabled = !f;
    });
    for (const [nation, card] of cards) {
      card.classList.toggle("picked-a", pick.sides[0]?.nation === nation);
      card.classList.toggle("picked-b", pick.sides[1]?.nation === nation);
    }
    fight.disabled = oddsBtn.disabled = !(pick.sides[0] && pick.sides[1]);
    oddsBtn.textContent = `⚄ RUN ${runsFor(pick)} FIREFIGHTS FOR THE ODDS`;
    oddsOut.replaceChildren();
  };
  const open = (side: 0 | 1) => {
    refresh();
    openUnitPopup(m, pick, side, cards.get(pick.sides[side]!.nation)!, refresh);
  };
  slots.forEach((slot, s) => slot.addEventListener("click", () => pick.sides[s] && open(s as 0 | 1)));
  for (const nation of nationsOf(m)) {
    const card = nationCard(m, nation);
    // Like the army screen, a click picks: it fills the empty side, or takes Red's place. A nation that already fights just opens.
    card.addEventListener("click", () => {
      const empty = pick.sides.findIndex((f) => !f), mine = pick.sides.findIndex((f) => f?.nation === nation), side = (empty >= 0 ? empty : mine >= 0 ? mine : 1) as 0 | 1;
      if (empty >= 0 || mine < 0) pick.sides[side] = newForce(m, nation, pick.sides[side ? 0 : 1]);
      open(side);
    });
    cards.set(nation, card);
  }

  oddsBtn.addEventListener("click", async () => {
    const [a, b] = sides(pick)!, RUNS = runsFor(pick), { signal } = running;
    oddsBtn.disabled = true;
    const bar = el("div", { class: "fill" }), label = el("span", { class: "counter" }, `0 / ${RUNS}`);
    oddsOut.replaceChildren(el("div", { class: "progress" }, el("div", { class: "bar" }, bar), label));
    try {
      const o = await fireOdds({ a, b, holder: holderOf(pick), runs: RUNS, seed: (Math.random() * 2 ** 32) >>> 0 }, (n) => {
        bar.style.width = `${(n / RUNS) * 100}%`;
        label.textContent = `${n} / ${RUNS}`;
      }, signal);
      if (signal.aborted) return;
      const pct = (n: number) => Math.round((n / RUNS) * 100);
      oddsOut.replaceChildren(
        el("div", { class: "split" }, el("div", { class: "split-a", style: `width:${pct(o.wins[0])}%` }), el("div", { class: "split-d", style: `width:${pct(o.draws)}%` }), el("div", { class: "split-b", style: `width:${pct(o.wins[1])}%` })),
        el("div", { class: "split-labels" }, el("span", { class: "side-a-text" }, `${a.captain.name} ${pct(o.wins[0])}%`), el("span", {}, o.draws ? `draws ${pct(o.draws)}%` : ""), el("span", { class: "side-b-text" }, `${pct(o.wins[1])}% ${b.captain.name}`)),
        el("p", { class: "meta" }, `AVERAGE FIGHT ${o.minutes.toFixed(0)} MIN · AVERAGE LOSSES ${Math.round(o.lost[0])} (${Math.round(o.killed[0])} KILLED) VS ${Math.round(o.lost[1])} (${Math.round(o.killed[1])} KILLED) · BOTH SIDES ON THEIR BUILT-IN PLANS`));
    } catch (err) {
      if (!signal.aborted) oddsOut.replaceChildren(el("p", { class: "meta" }, `Couldn't work out the odds: ${(err as Error).message}`));
    }
    if (!signal.aborted) oddsBtn.disabled = false;
  });
  const leave = (then: () => void) => () => {
    running.abort();
    then();
  };
  back.addEventListener("click", leave(go.back));
  fight.addEventListener("click", leave(go.fight));
  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "FIREFIGHT"), el("p", {}, "// SELECT TWO SIDES. CLICK ONE TO CHOOSE ITS UNIT, SIZE AND WEAPONS.")),
    back, el("div", { class: "versus slots" }, slots[0], el("span", { class: "vs" }, "VS"), slots[1]),
    el("div", { class: "pick-grid" }, ...cards.values()), oddsBtn, oddsOut, fight);
  refresh();
}
