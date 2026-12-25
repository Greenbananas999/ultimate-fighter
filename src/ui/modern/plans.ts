/** The captains' plans on a map, with each group's orders in plain words. */
import type { Company } from "../../data/companies";
import { SIDE_COLORS } from "../../render/battleScene";
import type { FireField } from "../../sim/modern/ground";
import { allFireOrders, commandable, compileFirePlan, stanceOf, type FirePlan, type Holder, type SquadStep } from "../../sim/modern/orders";
import { onMap } from "../battle/map";
import { el } from "../dom";
import { fieldOnMap, fireMap, squadOnMap } from "./map";

export interface CaptainPlan { plan: FirePlan; ai: boolean }
export type FirePlans = [CaptainPlan, CaptainPlan];

const WHEN: Record<SquadStep["when"], (v: number) => string> = {
  start: () => "At the start:", time: (v) => `After ${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, "0")}:`, arrived: () => "Once in place:", contact: () => "When the shooting starts:",
  enemy_pinned: () => "When the enemy is pinned:", flank_in: () => "When the side attack goes in:", enemy_breaks: () => "When an enemy squad breaks:", we_waver: () => "If we start to waver:",
};
const DO: Record<SquadStep["do"], string> = {
  hold: "hold here.", ambush: "stay hidden and hold fire until they are close.", move: "move up, one team covering the other.", support: "line the cover and keep up a steady fire.", assault: "attack, from one piece of cover to the next.", withdraw: "fall back.",
};

export function showFirePlans(companies: [Company, Company], field: FireField, holder: Holder, plans: FirePlans, onClose?: () => void): () => void {
  let marks = "";
  const cards = new Map<string, HTMLElement>();
  const columns = ([0, 1] as const).map((side) => {
    const c = companies[side], stance = stanceOf(side, holder), { plan, ai } = plans[side], places = compileFirePlan(plan, c, side, stance, field), ids = commandable(c);
    let company = -1;
    const list = allFireOrders(plan, c, stance).flatMap((o, k) => {
      const units = o.units.map((u) => ids[u - 1]), id = `${side}-${k}`, mine = units.map((i) => places[i]!);
      const mid = (ps: { x: number; z: number }[]) => ({ x: ps.reduce((n, p) => n + p.x, 0) / ps.length, z: ps.reduce((n, p) => n + p.z, 0) / ps.length });
      let at = mid(mine), legs = "";
      const color = SIDE_COLORS[side], start = onMap(at);
      mine[0].steps.forEach((s, i) => {
        const to = s.x !== null ? mid(mine.map((m) => ({ x: m.steps[i].x!, z: m.steps[i].z! }))) : s.do === "assault" ? { x: at.x * 0.7, z: at.z + (side ? -1 : 1) * 85 } : null;
        if (!to || Math.hypot(to.x - at.x, to.z - at.z) < 8) return;
        const p = onMap(at), q = onMap(to);
        legs += `<line class="${s.do === "assault" ? "p-attack" : "p-march"}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="${color}" marker-end="url(#ftip${side})"/>`;
        at = to;
      });
      marks += `<g class="p-group" data-id="${id}">${units.map((i) => squadOnMap(places[i]!, side, color, c.units[i].kind === "rifle")).join("")}${legs}<circle class="p-no" cx="${start.x}" cy="${start.y}" r="10" stroke="${color}"/><text class="p-num" x="${start.x}" y="${start.y + 5}">${k + 1}</text></g>`;
      const card = el("div", { class: "plan-card" },
        el("strong", {}, el("span", { class: "plan-no" }, String(k + 1)), groupName(units.map((i) => c.units[i].name))),
        o.why ? el("p", { class: "plan-why" }, `“${o.why}”`) : null,
        el("ul", {}, ...mine[0].steps.map((s) => el("li", {}, el("em", {}, WHEN[s.when](s.value)), ` ${DO[s.do]}`, s.note ? el("i", {}, ` “${s.note}”`) : null))));
      card.addEventListener("mouseenter", () => focus(id));
      card.addEventListener("mouseleave", () => focus(null));
      cards.set(id, card);
      const p = c.parts?.[(o.company ?? 0) - 1], first = !!c.parts && company !== (o.company ?? 0);
      company = o.company ?? 0;
      return first ? [el("h3", { class: "plan-company" }, p ? `${p.letter} COMPANY · ${p.captain.name}${o.reserve ? " · RESERVE" : ""}` : "THE BATTALION'S OWN"), card] : [card];
    });
    return el("div", { class: "plan-side", style: `--side:${SIDE_COLORS[side]}` },
      el("h2", {}, c.captain.name), el("p", { class: "plan-title" }, `“${plan.name}”`), el("p", { class: "plan-idea" }, plan.idea), ai ? null : el("p", { class: "meta" }, "Built-in plan, not an AI plan"), ...list);
  });
  const map = fireMap(field, `<defs>${SIDE_COLORS.map((c, s) => `<marker id="ftip${s}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join("")}</defs>${fieldOnMap(field)}${marks}`);
  function focus(id: string | null) {
    map.classList.toggle("focused", id !== null);
    map.querySelectorAll(".p-group").forEach((n) => n.classList.toggle("on", n.getAttribute("data-id") === id));
    cards.forEach((c, k) => c.classList.toggle("on", k === id));
  }
  map.querySelectorAll(".p-group").forEach((n) => {
    n.addEventListener("mouseenter", () => focus(n.getAttribute("data-id")));
    n.addEventListener("mouseleave", () => focus(null));
  });
  const shut = el("button", { class: "back" }, "✕ CLOSE");
  const box = el("div", { class: "plans-screen", role: "dialog", "aria-label": "Battle plans" },
    el("div", { class: "plans-head" }, el("h1", {}, "BATTLE PLANS"), shut),
    el("div", { class: "plans-row" }, columns[0], el("div", { class: "plans-map" }, map, el("p", { class: "meta" }, "SOLID LINE: MOVE · DASHED LINE: ATTACK · GREEN: HEDGE OR BAMBOO · GREY: LOW WALL · SAND: HOUSE · BROWN: DITCH OR TRENCH · SHADED: HIGH GROUND")), columns[1]));
  const close = () => {
    if (!box.isConnected) return;
    window.removeEventListener("keydown", onKey);
    box.remove();
    onClose?.();
  };
  const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
  window.addEventListener("keydown", onKey);
  shut.addEventListener("click", close);
  document.body.append(box);
  shut.focus();
  return close;
}

/** "2nd Platoon" instead of listing its three squads. */
function groupName(names: string[]): string {
  names = names.map((n) => n.replace(/, [^,]+ Company$/, ""));
  if (names.length > 3) {
    const kinds = new Map<string, number>();
    for (const n of names) {
      const kind = n.replace(/^\d+\w+ /, "").replace(/, \d+\w+ Platoon$/, "");
      kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    }
    return [...kinds].map(([kind, n]) => `${n} × ${kind}`).join(", ");
  }
  const platoons = new Set(names.map((n) => n.split(", ")[1]));
  if (names.length === 3 && platoons.size === 1 && ![...platoons][0]) return names.join(", ");
  return names.length === 3 && platoons.size === 1 ? [...platoons][0]! : names.join(", ").replace(/(\d\w+ Squad), (\d\w+ Platoon)/g, "$1 ($2)");
}
