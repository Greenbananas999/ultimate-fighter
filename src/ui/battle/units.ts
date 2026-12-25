import type { Army } from "../../data/schemas";
import { CHARGE_SPEED, COMBAT_DEFAULTS, FORMATION_DEFAULTS, regimentSpeed } from "../../sim/balance";
import { el } from "../dom";

const HELP = {
  WALK: "Marching speed in metres per second. This is how fast the unit crosses the field at 1x.",
  RUSH: "Speed for the last stretch of a charge, in metres per second.",
  TURNING: "How smartly it wheels as one block.",
  FLEXIBILITY: "How well it splits into smaller blocks to change front. Below 25 it can only move as one piece.",
  COHESION: "How well it keeps its ranks, and how fast it sorts itself out after a scramble.",
  STAMINA: "How long the men can fight before they are spent.",
  AGGRESSION: "How eagerly they go in: longer clashes and a harder first rush, but they fade when tired.",
  RELIEF: "How well fresh men take over from tired ones. From 45 up, whole regiments can swap places in mid-battle.",
  GRIT: "How much loss they put up with before it shakes them.",
};
const BASIS = { unit: "own record", army: "its people", type: "typical" };
const BASIS_HELP = "What the last four stats rest on: this unit's own record, what is known of its people or army, or just its type. Hover a unit's name for the evidence.";

function statCell(value: number) {
  return el("td", { class: "unit-stat" }, el("div", { class: "bar thin" }, el("div", { class: "fill", style: `width:${value}%` })), el("span", {}, String(value)));
}

/** How every unit in an army moves and fights: real speeds, formation stats and staying power. */
export function unitTable(army: Army): HTMLElement {
  const rows = army.regiments.map((r) => {
    const walk = regimentSpeed(r.type, r.speed);
    const f = r.formation ?? FORMATION_DEFAULTS[r.type];
    const c = { ...COMBAT_DEFAULTS[r.type], ...r.combat };
    return el("tr", {},
      el("td", { title: r.combat?.record ?? "" }, r.name), el("td", {}, r.count.toLocaleString()), el("td", {}, walk.toFixed(1)),
      el("td", {}, r.type === "artillery" ? "–" : (walk * CHARGE_SPEED).toFixed(1)),
      statCell(f.turning), statCell(f.flexibility), statCell(f.cohesion),
      statCell(c.stamina), statCell(c.aggression), statCell(c.relief), statCell(c.grit), el("td", { class: "meta" }, BASIS[r.combat?.basis ?? "type"]));
  });
  const heads = Object.entries(HELP).map(([name, title]) => el("th", { title }, name));
  return el("div", { class: "unit-table" },
    el("strong", {}, `${[army.general.name, army.campaign].filter(Boolean).join(", ").toUpperCase()}: HOW THE UNITS MOVE AND FIGHT`),
    el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "UNIT"), el("th", {}, "MEN"), ...heads, el("th", { title: BASIS_HELP }, "BASED ON"))), el("tbody", {}, ...rows)),
    el("p", { class: "meta" }, "WALK AND RUSH ARE IN METRES PER SECOND. HOVER A HEADING TO SEE WHAT IT MEANS, OR A UNIT TO SEE ITS RECORD."));
}
