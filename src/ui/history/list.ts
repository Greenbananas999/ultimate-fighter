/** The front page of the History Lab: every real battle, and every general who fought in one. */
import type { HistoricalBattle } from "../../data/history";
import type { Roster } from "../../data/loader";
import { battlesOf } from "../../sim/lab";
import { el } from "../dom";

const men = (b: HistoricalBattle, s: 0 | 1) => b.armies[s].regiments.reduce((n, r) => n + r.count, 0).toLocaleString();

export function renderLab(root: HTMLElement, roster: Roster, go: { back: () => void; battle: (b: HistoricalBattle) => void; general: (id: string) => void }) {
  const back = el("button", { class: "back" }, "◀ MAIN MENU");
  back.addEventListener("click", go.back);
  const battles = roster.battles.map((b) => {
    const w = b.record.winner;
    const card = el("button", { class: "pick-card lab-card" },
      el("strong", {}, b.name),
      el("span", { class: "meta" }, b.date),
      ...([0, 1] as const).map((s) => el("span", { class: "pick-origin" }, `${w === s ? "★ " : ""}${b.armies[s].general.name}, ${men(b, s)} men`)),
      w === null ? el("span", { class: "pick-origin" }, "No clear winner") : null,
      el("span", { class: `badge conf-${b.confidence}` }, `CONF: ${b.confidence.toUpperCase()}`));
    card.addEventListener("click", () => go.battle(b));
    return card;
  });
  const generals = roster.generals
    .map((g) => ({ g, n: battlesOf(g.id, roster.battles).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || a.g.name.localeCompare(b.g.name))
    .map(({ g, n }) => {
      const card = el("button", { class: "pick-card" },
        el("strong", {}, g.name),
        el("span", { class: "pick-origin" }, `${n} real battle${n > 1 ? "s" : ""}`),
        el("span", { class: "meta" }, [g.habits && "HABITS TRAINED", g.lessons?.length && "AI COACHED"].filter(Boolean).join(" · ") || "UNTRAINED"));
      card.addEventListener("click", () => go.general(g.id));
      return card;
    });
  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "HISTORY LAB"), el("p", {}, "// FIGHT REAL BATTLES AGAIN, COMPARE THEM WITH THE RECORD, AND TRAIN THE GENERALS")),
    back,
    el("h2", {}, "REAL BATTLES (★ = WON)"),
    el("div", { class: "pick-grid lab-grid" }, ...battles),
    el("h2", {}, "TRAIN A GENERAL"),
    el("div", { class: "pick-grid" }, ...generals),
  );
}
