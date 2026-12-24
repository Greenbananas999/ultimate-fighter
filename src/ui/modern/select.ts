import { justOnePlatoon, menIn, onWheels, strength, withSupport, type Company, type Support, type UnitKind } from "../../data/companies";
import type { Modern } from "../../data/companyLoader";
import type { Holder } from "../../sim/modern/orders";
import { el } from "../dom";
import { fireOdds } from "./odds";

export interface FirePick { a: Company; b: Company; size: "battalion" | "company" | "platoon"; holder: Holder; /** Heavy weapons for each side. */ support: [Support, Support] }
/** The two sides at the chosen size. */
export const sides = (p: FirePick): [Company, Company] => [p.a, p.b].map((c, s) => {
  const helped = withSupport(c, p.support[s]);
  return p.size === "platoon" ? justOnePlatoon(helped) : helped;
}) as [Company, Company];

/** The first force on the list against the first one of another country, on foot if there is a choice. */
export const firstPair = (list: Company[]): [Company, Company] => {
  const walks = [...list].sort((p, q) => Number(rides(p)) - Number(rides(q))), a = walks[0];
  return [a, walks.find((c) => c.nation !== a.nation) ?? walks[1] ?? a];
};
const rides = (c: Company) => c.units.filter((u) => u.kind === "carrier").length > c.units.length / 4;

/** A battalion fight takes several seconds to work out, so its odds come from fewer of them. */
const runsFor = (p: FirePick) => (p.size === "battalion" ? 24 : 60);
const HELP: [Support, string][] = [["none", "NONE"], ["mortars", "MORTARS"], ["tanks", "MORTARS, GUNS AND TANKS"]];

const SPECIAL: [UnitKind, string, string][] = [["engineer", "engineer squad", "engineer squads"], ["scout", "scout section", "scout sections"], ["sniper", "sniper team", "sniper teams"], ["gun", "anti-tank gun crew", "anti-tank gun crews"]];

function companyCard(shown: Company) {
  const c = shown, guns = new Map<string, number>();
  for (const u of shown.units) if (!onWheels(u.kind)) for (const m of c.squads[u.squad]) guns.set(c.guns[m.gun].name, (guns.get(c.guns[m.gun].name) ?? 0) + m.count);
  for (const u of shown.units) {
    const heavy = u.kind === "mortar" ? c.mortars[u.weapon!].name : u.kind === "gun" ? c.fieldGuns[u.weapon!].name : onWheels(u.kind) ? c.vehicles[u.weapon!].name : null, r = u.rockets;
    if (heavy) guns.set(heavy, (guns.get(heavy) ?? 0) + 1);
    if (r) guns.set(c.rockets[r.type].name, (guns.get(c.rockets[r.type].name) ?? 0) + r.men * (r.each > 2 ? 1 : r.each));
  }
  const rifles = shown.units.filter((u) => u.kind === "rifle"), mgs = shown.units.filter((u) => u.kind === "mg"), special = SPECIAL.flatMap(([kind, one, more]) => {
    const n = shown.units.filter((u) => u.kind === kind).length;
    return n ? [`${n} ${n > 1 ? more : one}`] : [];
  });
  return el("div", { class: "card" },
    el("header", {}, el("h3", {}, shown.name), el("span", { class: `badge conf-${c.confidence}` }, `CONF: ${c.confidence.toUpperCase()}`)),
    el("p", { class: "meta" }, `${c.captain.name} · ${c.era}`),
    el("p", { class: "blurb" }, c.blurb),
    el("p", { class: "blurb" }, `${strength(shown)} men: ${shown.parts ? `${shown.parts.length} rifle companies with ` : ""}${rifles.length} rifle squads of ${menIn(c, rifles[0].squad)}, ${mgs.length} machine gun team${mgs.length === 1 ? "" : "s"}, ${special.length ? `${special.join(", ")}, ` : ""}and headquarters.`),
    shown.parts ? el("p", { class: "blurb" }, shown.parts.map((p) => `${p.letter} Company: ${p.captain.name}`).join(" · "), shown.artillery ? `. On the radio: ${shown.artillery.guns} ${shown.artillery.name}.` : "") : null,
    el("p", { class: "blurb" }, `Training ${c.stats.training} · nerve ${c.stats.nerve} · fieldcraft ${c.stats.fieldcraft}`),
    el("p", { class: "weapons" }, [...guns].map(([g, n]) => `${n} ${g}`).join(" · ")),
    el("p", { class: "blurb" }, c.notes));
}

export function renderFireSelect(root: HTMLElement, { companies, battalions }: Modern, pick: FirePick, go: { back: () => void; fight: () => void }) {
  const cards = el("div", { class: "fire-cards" }), oddsOut = el("div", { class: "odds" });
  const oddsBtn = el("button", { class: "back" }, ""), back = el("button", { class: "back" }, "◀ MAIN MENU"), fight = el("button", { class: "mode run big" }, el("strong", {}, "⚔ BRIEF THE OFFICERS"));
  let running = new AbortController();

  const refresh = () => {
    running.abort();
    running = new AbortController();
    oddsBtn.disabled = false;
    oddsBtn.textContent = `⚄ RUN ${runsFor(pick)} FIREFIGHTS FOR THE ODDS`;
    const list = pick.size === "battalion" ? battalions : companies;
    if (!list.includes(pick.a)) [pick.a, pick.b] = firstPair(list);
    options[0] = row("BLUE:", named(list), () => pick.a, (c) => (pick.a = c));
    options[1] = row("RED:", named(list), () => pick.b, (c) => (pick.b = c));
    whoBox.replaceChildren(options[0].box, options[1].box);
    oddsOut.replaceChildren();
    cards.replaceChildren(...sides(pick).map(companyCard));
    options.forEach((o) => o.show());
  };
  const row = <T,>(label: string, choices: [T, string][], get: () => T, set: (v: T) => void) => {
    const buttons = choices.map(([v, text]) => {
      const b = el("button", {}, text);
      b.addEventListener("click", () => {
        set(v);
        refresh();
      });
      return { v, b };
    });
    return { box: el("div", { class: "ground-pick" }, el("span", { class: "meta" }, label), ...buttons.map((x) => x.b)), show: () => buttons.forEach((x) => x.b.classList.toggle("on", x.v === get())) };
  };
  const named = (list: Company[]) => list.map((c): [Company, string] => [c, c.name.toUpperCase()]), whoBox = el("div", {});
  const options = [
    row<Company>("BLUE:", [], () => pick.a, () => {}), // both filled in by refresh()
    row<Company>("RED:", [], () => pick.b, () => {}),
    row<FirePick["size"]>("SIZE:", [...(battalions.length ? [["battalion", "BATTALION (490 TO 725 A SIDE)"] as [FirePick["size"], string]] : []), ["company", "FULL COMPANY (125 TO 200 MEN)"], ["platoon", "ONE PLATOON (40 TO 65)"]], () => pick.size, (s) => (pick.size = s)),
    row<Support>("BLUE'S HEAVY WEAPONS:", HELP, () => pick.support[0], (h) => (pick.support[0] = h)),
    row<Support>("RED'S HEAVY WEAPONS:", HELP, () => pick.support[1], (h) => (pick.support[1] = h)),
    row<Holder>("WHO HOLDS THE HEDGEROW:", [["nobody", "NOBODY, BOTH ATTACK"], [0, "BLUE IS DUG IN"], [1, "RED IS DUG IN"]], () => pick.holder, (h) => (pick.holder = h)),
  ];

  oddsBtn.addEventListener("click", async () => {
    const [a, b] = sides(pick), RUNS = runsFor(pick), { signal } = running;
    oddsBtn.disabled = true;
    const bar = el("div", { class: "fill" }), label = el("span", { class: "counter" }, `0 / ${RUNS}`);
    oddsOut.replaceChildren(el("div", { class: "progress" }, el("div", { class: "bar" }, bar), label));
    try {
      const o = await fireOdds({ a, b, holder: pick.holder, runs: RUNS, seed: (Math.random() * 2 ** 32) >>> 0 }, (n) => {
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
    el("header", { class: "title" }, el("h1", {}, "FIREFIGHT"), el("p", {}, "// NORMANDY, 1944. FROM A PLATOON TO A BATTALION, EVERY MAN COUNTED.")),
    back, options[2].box, whoBox, ...options.slice(3).map((o) => o.box), cards, oddsBtn, oddsOut, fight);
  refresh();
}
