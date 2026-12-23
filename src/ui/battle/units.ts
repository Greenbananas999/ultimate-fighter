import type { Army } from "../../data/schemas";
import { CHARGE_SPEED, FORMATION_DEFAULTS, regimentSpeed } from "../../sim/balance";
import { el } from "../dom";

const HELP = {
  WALK: "Marching speed in metres per second. This is how fast the unit crosses the field at 1x.",
  RUSH: "Speed for the last stretch of a charge, in metres per second.",
  TURNING: "How smartly it wheels as one block.",
  FLEXIBILITY: "How well it splits into smaller blocks to change front. Below 25 it can only move as one piece.",
  COHESION: "How well it keeps its ranks, and how fast it sorts itself out after a scramble.",
};

function statCell(value: number) {
  return el("td", { class: "unit-stat" }, el("div", { class: "bar thin" }, el("div", { class: "fill", style: `width:${value}%` })), el("span", {}, String(value)));
}

/** How every unit in an army moves: real speeds and the three formation stats. */
export function unitTable(army: Army): HTMLElement {
  const rows = army.regiments.map((r) => {
    const walk = regimentSpeed(r.type, r.speed);
    const f = r.formation ?? FORMATION_DEFAULTS[r.type];
    return el("tr", {},
      el("td", {}, r.name), el("td", {}, r.count.toLocaleString()), el("td", {}, walk.toFixed(1)),
      el("td", {}, r.type === "artillery" ? "–" : (walk * CHARGE_SPEED).toFixed(1)),
      statCell(f.turning), statCell(f.flexibility), statCell(f.cohesion));
  });
  const heads = Object.entries(HELP).map(([name, title]) => el("th", { title }, name));
  return el("div", { class: "unit-table" },
    el("strong", {}, `${army.general.name.toUpperCase()}: HOW THE UNITS MOVE`),
    el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "UNIT"), el("th", {}, "MEN"), ...heads)), el("tbody", {}, ...rows)),
    el("p", { class: "meta" }, "WALK AND RUSH ARE IN METRES PER SECOND. HOVER A HEADING TO SEE WHAT IT MEANS."));
}
