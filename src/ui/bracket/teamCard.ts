import type { Warrior } from "../../data/schemas";
import type { Team } from "../../sim/squad/types";
import { el } from "../dom";
import { tacticOf } from "../squad/tactic";
import { nameOf, pairOf, winnerSide, type Tournament } from "./state";

const BARS: { key: "strength" | "speed" | "training" | "armor"; label: string }[] = [{ key: "strength", label: "STRENGTH" }, { key: "speed", label: "SPEED" }, { key: "training", label: "TRAINING" }, { key: "armor", label: "ARMOR" }];

/** The teams this one has beaten on its way here. */
const beaten = (t: Tournament, team: number): string[] => t.matches.flatMap((_, m) => {
  const w = winnerSide(t.played[m]), pair = w === null ? null : pairOf(t, m);
  return pair && w !== null && pair[w] === team ? [nameOf(t.teams[pair[1 - w]])] : [];
});

/** A team at a glance, before its fight: who is in it and with what, how good they are on average, and whom they have beaten. */
export function teamCard(t: Tournament, team: number, side: Team): HTMLElement {
  const { men } = t.teams[team], road = beaten(t, team), about = t.size === 2 ? (men.length === 1 ? `${men[0].era} · ${men[0].origin}` : `${men.length} FIGHTERS`) : [t.draw === "SEEDED" ? `SEED ${team + 1}` : "", road.length ? `BEAT ${road.join(", ").toUpperCase()}` : "FIRST FIGHT"].filter(Boolean).join(" · ");
  const row = (w: Warrior) => {
    const n = men.filter((o) => o.id === w.id).length, arms = w.weapons.slice(0, 2).map((x) => x.name).join(", ");
    return el("li", { title: arms }, el("b", {}, n > 1 ? `${n} × ${w.name}` : w.name), el("span", {}, arms));
  };
  const tactic = tacticOf(men);
  return el("article", { class: `team-card side-${side ? "b" : "a"}` },
    el("h3", {}, nameOf(t.teams[team])), el("p", { class: "meta", title: about }, about),
    el("ul", {}, ...[...new Set(men)].map(row)),
    ...(tactic ? [el("p", { class: "tactic-tag", title: tactic.about }, `⚑ ${tactic.name.toUpperCase()} · ${tactic.men} MEN`)] : []),
    el("div", { class: "team-bars" }, ...BARS.map(({ key, label }) => {
      const mean = Math.round(men.reduce((sum, w) => sum + w.stats[key], 0) / men.length);
      return el("div", {}, el("span", {}, `${label} ${mean}`), el("div", { class: "bar" }, el("div", { class: `fill side-${side}`, style: `width:${mean}%` })));
    })));
}
