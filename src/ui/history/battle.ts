/** One real battle: what happened, and how close the simulator gets to it. */
import type { HistoricalBattle } from "../../data/history";
import { historyEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { plansFor } from "../../sim/lab";
import { runLab } from "../../sim/runLab";
import type { Plans } from "../battle/council";
import { showPlans } from "../battle/plans";
import { unitTable } from "../battle/units";
import { el } from "../dom";
import { compareMany, lossRange } from "./compare";

const RUNS = 12;
export const realPlans = (b: HistoricalBattle): Plans => [{ plan: b.real[0], from: "history" }, { plan: b.real[1], from: "history" }];

export function button(label: string, onClick: () => void, cls = "back") {
  const b = el("button", { class: cls }, label);
  b.addEventListener("click", onClick);
  return b;
}
/** A progress bar and how to move it. */
export function progressBar(box: HTMLElement, what: string) {
  const fill = el("div", { class: "fill", style: "width:0%" }), label = el("span", { class: "counter" }, "0%");
  box.replaceChildren(el("p", { class: "flavor" }, what), el("div", { class: "progress" }, el("div", { class: "bar" }, fill), label));
  return (share: number) => {
    fill.style.width = label.textContent = `${Math.round(share * 100)}%`;
  };
}

export function renderBattlePage(root: HTMLElement, b: HistoricalBattle, go: { back: () => void; general: (id: string) => void; watch: (plans: Plans) => void; council: () => void }, signal: AbortSignal) {
  const { record } = b, out = el("div", { class: "lab-out" });
  const many = button(`⚄ FIGHT IT ${RUNS} TIMES AND COMPARE`, async () => {
    many.disabled = true;
    try {
      const onProgress = progressBar(out, "FIGHTING IT AGAIN AND AGAIN…");
      const reports = await runLab("refight", { battle: b, plans: [plansFor(b, "real"), plansFor(b, "own")], runs: RUNS }, onProgress, signal);
      writeDown(() => historyEntry(b, [{ planner: "history", report: reports[0] }, { planner: "standing", report: reports[1] }]));
      out.replaceChildren(
        compareMany(b, [{ name: "Real orders", report: reports[0] }, { name: "Their own plans", report: reports[1] }]),
        el("p", { class: "hint" }, "“Real orders” tests the simulator: both sides do what they really did. “Their own plans” tests the generals: nobody tells them what happened. For speed this uses their standing orders, not live AI plans. Green is close to history, red is far off."));
    } catch (err) {
      if (!signal.aborted) out.replaceChildren(el("p", { class: "council-status bad" }, `That didn't work: ${(err as Error).message}`));
    }
    many.disabled = false;
  });
  const watch = (label: string, sub: string, onClick: () => void) => {
    const m = el("button", { class: "mode" }, el("strong", {}, label), el("span", {}, sub));
    m.addEventListener("click", onClick);
    return m;
  };
  const lost = record.counting === "dead" ? "dead" : "killed and wounded";
  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, b.name.toUpperCase()), el("p", {}, `// ${b.date} · ${b.place}`)),
    button("◀ HISTORY LAB", go.back),
    el("section", { class: "lab-panel" },
      el("p", { class: "lab-lead" }, b.blurb),
      el("h2", {}, "WHAT REALLY HAPPENED"),
      el("p", {}, record.story),
      el("ul", { class: "lab-facts" },
        el("li", {}, `Winner: ${record.winner === null ? "nobody" : b.armies[record.winner].general.name}`),
        ...([0, 1] as const).map((s) => el("li", {}, `${b.armies[s].general.name}: ${b.armies[s].regiments.reduce((n, r) => n + r.count, 0).toLocaleString()} men, about ${lossRange(b, s)} ${lost}`)),
        el("li", {}, `Lasted: ${record.lasted}`)),
      el("div", { class: "actions" },
        button("☰ THE REAL BATTLE PLANS", () => showPlans(b.armies, b.field, realPlans(b))),
        ...([0, 1] as const).map((s) => button(`TRAIN ${b.armies[s].general.name.toUpperCase()}`, () => go.general(b.armies[s].general.id))))),
    el("nav", { class: "modes" },
      watch("▶ WATCH THE REAL ORDERS", "both generals do what they really did", () => go.watch(realPlans(b))),
      watch("▶ LET THE GENERALS DECIDE", "they plan it themselves, and aren't told how it went", go.council)),
    many,
    out,
    el("details", { class: "lab-panel" }, el("summary", {}, "Both armies, the sources and what was guessed"),
      el("p", {}, b.notes),
      el("ul", {}, ...b.sources.map((s) => el("li", {}, el("a", { href: s, target: "_blank", rel: "noreferrer" }, s)))),
      el("div", { class: "unit-tables" }, ...b.armies.map(unitTable))),
  );
}
