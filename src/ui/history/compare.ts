/** Side by side: what history says happened, and what the simulator did. */
import type { HistoricalBattle } from "../../data/history";
import type { BattleResult } from "../../sim/battle";
import { checkFact, lossMark, lossShare, type Report } from "../../sim/lab";
import { el } from "../dom";

const pct = (v: number) => (v > 0 && v < 0.01 ? "under 1%" : `${Math.round(v * 100)}%`);
const winner = (b: HistoricalBattle, side: 0 | 1 | null) => (side === null ? "Nobody" : b.armies[side].general.name);
export const lossRange = (b: HistoricalBattle, s: 0 | 1) => {
  const [low, high] = b.record.losses[s];
  return `${pct(low)} to ${pct(high)}`;
};
const lossName = (b: HistoricalBattle, s: 0 | 1) => `${b.armies[s].general.name} lost (${b.record.counting === "dead" ? "dead" : "killed and wounded"})`;

function table(heads: string[], rows: { label: string; cells: { text: string; good: number | null }[] }[]) {
  // 0 to 1 = how well it matches: green, amber or red.
  const tone = (good: number | null) => (good === null ? "" : good >= 0.67 ? "good" : good >= 0.34 ? "fair" : "poor");
  return el("div", { class: "lab-scroll" }, el("table", { class: "lab-table" },
    el("thead", {}, el("tr", {}, ...heads.map((h) => el("th", { scope: "col" }, h)))),
    el("tbody", {}, ...rows.map((r) => el("tr", {}, el("th", { scope: "row" }, r.label), ...r.cells.map((c) => el("td", { class: tone(c.good) }, c.text)))))));
}

/** After watching one battle. */
export function compareOne(b: HistoricalBattle, r: BattleResult): HTMLElement {
  const right = r.winner === b.record.winner ? 1 : 0;
  return el("div", { class: "lab-compare" }, el("h3", {}, "HOW CLOSE WAS IT TO HISTORY?"),
    table(["", "History", "This battle"], [
      { label: "Winner", cells: [{ text: winner(b, b.record.winner), good: null }, { text: winner(b, r.winner), good: right }] },
      ...([0, 1] as const).map((s) => ({ label: lossName(b, s), cells: [{ text: lossRange(b, s), good: null }, { text: pct(lossShare(b, r, s)), good: lossMark(lossShare(b, r, s), b.record.losses[s]) }] })),
      ...b.record.facts.map((f) => {
        const yes = checkFact(f, r);
        return { label: f.text, cells: [{ text: "✔", good: null }, { text: yes ? "✔ yes" : "✘ no", good: yes ? 1 : 0 }] };
      }),
    ]));
}

/** After fighting it many times: real orders against the generals' own plans. */
export function compareMany(b: HistoricalBattle, reports: { name: string; report: Report }[]): HTMLElement {
  const won = (r: Report) => (b.record.winner === null ? r.draws : r.wins[b.record.winner]) / r.runs;
  const row = (label: string, history: string, cell: (r: Report) => { text: string; good: number }) => ({ label, cells: [{ text: history, good: null }, ...reports.map((x) => cell(x.report))] });
  return table(["", "History", ...reports.map((r) => r.name)], [
    row("Match with history", "", (r) => ({ text: `${Math.round(r.mark)} / 100`, good: r.mark / 100 })),
    row("Right winner", winner(b, b.record.winner), (r) => ({ text: `${Math.round(won(r) * r.runs)} of ${r.runs}`, good: won(r) })),
    ...([0, 1] as const).map((s) => row(lossName(b, s), lossRange(b, s), (r) => ({ text: pct(r.losses[s]), good: lossMark(r.losses[s], b.record.losses[s]) }))),
    ...b.record.facts.map((f, i) => row(f.text, "✔", (r) => ({ text: `${Math.round(r.facts[i] * r.runs)} of ${r.runs}`, good: r.facts[i] }))),
  ]);
}
