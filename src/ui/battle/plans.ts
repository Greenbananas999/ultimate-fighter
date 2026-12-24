/**
 * The battle plans screen: a map with every group's planned moves as arrows, and beside it
 * what each group is told to do, when, and why. Point at a group to pick out its arrows.
 * This only explains the plan. What really happens depends on the battle.
 */
import type { Army } from "../../data/schemas";
import { FIELD_HALF_WIDTH } from "../../sim/balance";
import type { Field } from "../../sim/field";
import { formationFor } from "../../sim/formation";
import { allOrders, compilePlan, toOwn, type RegOrders, type RegStep } from "../../sim/plan";
import { SIDE_COLORS } from "../../render/battleScene";
import { el } from "../dom";
import { PLAN_SOURCE, type Plans } from "./council";
import { blockOnMap, groundOnMap, mapSvg, namesOnMap, onMap } from "./map";

interface Spot { x: number; z: number }
interface Leg { from: Spot; to: Spot; kind: "march" | "attack" }
interface Group { side: 0 | 1; no: number; units: number[]; start: Spot; legs: Leg[]; lines: { when: string; what: string; note: string }[]; why: string }

const TYPE_NAMES: Record<string, string> = { infantry: "infantry", spear: "spearmen", line: "musket infantry", cavalry: "cavalry", archer: "archers", skirmisher: "skirmishers", elephant: "elephants", artillery: "guns" };

/** Open the plans over whatever is on screen. Returns a function that closes them. */
export function showPlans(armies: [Army, Army], field: Field, plans: Plans, onClose?: () => void): () => void {
  const orders = ([0, 1] as const).map((s) => compilePlan(plans[s].plan, armies[s], s));
  const groups = ([0, 1] as const).map((s) => readGroups(armies, plans, orders, s));
  const all = groups.flat();
  const reach = Math.max(260, ...all.flatMap((g) => [g.start, ...g.legs.map((l) => l.to), ...g.units.map((u) => orders[g.side][u - 1])]).map((p) => Math.abs(p.x)));
  const map = mapSvg(
    `<defs>${SIDE_COLORS.map((c, s) => `<marker id="tip${s}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join("")}</defs>` +
      groundOnMap(field) + namesOnMap(field) + all.map((g) => drawGroup(g, armies[g.side], orders[g.side])).join(""),
    Math.min(FIELD_HALF_WIDTH, reach + 90),
  );
  const cards = new Map<string, HTMLElement>();
  const focus = (id: string | null) => {
    map.classList.toggle("focused", id !== null);
    map.querySelectorAll(".p-group").forEach((n) => n.classList.toggle("on", n.getAttribute("data-id") === id));
    cards.forEach((c, k) => c.classList.toggle("on", k === id));
  };
  const column = (s: 0 | 1) => {
    const { plan, from } = plans[s];
    return el("div", { class: "plan-side", style: `--side:${SIDE_COLORS[s]}` },
      el("h2", {}, armies[s].general.name),
      el("p", { class: "plan-title" }, `“${plan.name}”`),
      el("p", { class: "plan-idea" }, plan.idea),
      from === "ai" ? null : el("p", { class: "meta" }, PLAN_SOURCE[from]),
      ...groups[s].map((g) => {
        const names = g.units.map((u) => armies[s].regiments[u - 1].name);
        const card = el("div", { class: "plan-card", title: names.join("\n") },
          el("strong", {}, el("span", { class: "plan-no" }, String(g.no)), names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(", ")),
          g.why ? el("p", { class: "plan-why" }, `“${g.why}”`) : null,
          el("ul", {}, ...g.lines.map((l) => el("li", {}, el("em", {}, l.when), ` ${l.what}`, l.note ? el("i", {}, ` “${l.note}”`) : null))));
        card.addEventListener("mouseenter", () => focus(idOf(g)));
        card.addEventListener("mouseleave", () => focus(null));
        cards.set(idOf(g), card);
        return card;
      }));
  };

  const shut = el("button", { class: "back" }, "✕ CLOSE");
  const box = el("div", { class: "plans-screen", role: "dialog", "aria-label": "Battle plans" },
    el("div", { class: "plans-head" }, el("h1", {}, "BATTLE PLANS"), shut),
    el("div", { class: "plans-row" }, column(0),
      el("div", { class: "plans-map" }, map, el("p", { class: "meta" }, "SOLID LINE: MARCH · DASHED LINE: ATTACK · POINT AT A GROUP TO FOLLOW IT")),
      column(1)));
  map.querySelectorAll(".p-group").forEach((n) => {
    const id = n.getAttribute("data-id")!;
    n.addEventListener("mouseenter", () => focus(id));
    n.addEventListener("mouseleave", () => focus(null));
    n.addEventListener("click", () => cards.get(id)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  });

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

const idOf = (g: Group) => `${g.side}-${g.no}`;
const middle = (ps: Spot[]): Spot => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, z: ps.reduce((s, p) => s + p.z, 0) / ps.length });
const between = (a: Spot, b: Spot, k: number): Spot => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });

/** Turn one general's plan into groups with a path on the map and orders in plain words. */
function readGroups(armies: [Army, Army], plans: Plans, orders: RegOrders[][], side: 0 | 1): Group[] {
  const foeSide = side ? 0 : 1, foes = armies[foeSide];
  return allOrders(plans[side].plan, armies[side]).map((o, k) => {
    const mine = o.units.map((u) => orders[side][u - 1]);
    const start = middle(mine), legs: Leg[] = [], lines: Group["lines"] = [];
    let at = start;
    mine[0].steps.forEach((s, i) => {
      const to = s.x === null ? null : middle(mine.map((m) => ({ x: m.steps[i].x!, z: m.steps[i].z! })));
      if (s.do === "attack") {
        // Nobody knows where the enemy will be by then, so point at where he starts.
        const mark = likelyTarget(at, s, foes, orders[foeSide]);
        const end = between(at, mark, i === mine[0].steps.length - 1 ? 0.8 : 0.45);
        legs.push({ from: at, to: end, kind: "attack" });
        lines.push({ when: whenWords(s), what: attackWords(s, foes), note: s.note });
        at = end;
      } else {
        lines.push({ when: whenWords(s), what: to ? `${s.do === "withdraw" ? "fall back" : "march"} ${wayWords(side, at, to)}${s.do === "hold" ? " and hold there" : ""}.` : "hold position.", note: s.note });
        if (to) {
          legs.push({ from: at, to, kind: "march" });
          at = to;
        }
      }
    });
    return { side, no: k + 1, units: o.units, start, legs, lines, why: o.why ?? "" };
  });
}

/** Whom would this group most likely go for? The same leanings as the sim: named targets first, then whoever is in front. */
function likelyTarget(at: Spot, s: RegStep, foes: Army, places: RegOrders[]): Spot {
  if (places[s.target - 1]) return places[s.target - 1];
  const wanted = places.filter((_, i) => s.prefer.includes(foes.regiments[i].type));
  const cost = (p: Spot) => Math.hypot(p.x - at.x, p.z - at.z) + Math.abs(p.x - at.x) * 1.5;
  return [...(wanted.length ? wanted : places)].sort((a, b) => cost(a) - cost(b))[0];
}

function whenWords(s: RegStep): string {
  switch (s.when) {
    case "start": return "At the start:";
    case "time": return `After ${Math.floor(s.value / 60)}:${String(Math.round(s.value % 60)).padStart(2, "0")}:`;
    case "arrived": return "Once in place:";
    case "enemy_near": return `Enemy within ${Math.round(s.value)} m:`;
    case "battle_joined": return "When the infantry meets:";
    case "lines_locked": return "Once the lines are locked:";
    case "enemy_shaken": return "When an enemy regiment breaks:";
    case "we_waver": return "If one of ours breaks:";
  }
}
function attackWords(s: RegStep, foes: Army): string {
  const one = foes.regiments[s.target - 1];
  if (one) return `attack ${one.name}.`;
  return s.prefer.length ? `attack, going for ${s.prefer.map((t) => TYPE_NAMES[t]).join(", ").replace(/, ([^,]*)$/, " and $1")} first.` : "attack.";
}
/** "forward and to the right", from the general's own point of view. */
function wayWords(side: 0 | 1, a: Spot, b: Spot): string {
  const p = toOwn(side, a.x, a.z), q = toOwn(side, b.x, b.z);
  const ahead = q.forward - p.forward, right = q.right - p.right, far = Math.hypot(ahead, right);
  const ways = [Math.abs(ahead) > far * 0.4 ? (ahead > 0 ? "forward" : "to the rear") : "", Math.abs(right) > far * 0.4 ? `to the ${right > 0 ? "right" : "left"}` : ""];
  return `${Math.round(far / 10) * 10} m ${ways.filter(Boolean).join(" and ")}`;
}

function drawGroup(g: Group, army: Army, places: RegOrders[]): string {
  const color = SIDE_COLORS[g.side];
  const blocks = g.units.map((u) => blockOnMap(places[u - 1], formationFor(army.regiments[u - 1]), color)).join("");
  const legs = g.legs.map((l) => {
    const a = onMap(l.from), b = onMap(l.to);
    return `<line class="p-${l.kind}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${color}" marker-end="url(#tip${g.side})"/>`;
  }).join("");
  const c = onMap(g.start);
  return `<g class="p-group" data-id="${idOf(g)}">${blocks}${legs}<circle class="p-no" cx="${c.x}" cy="${c.y}" r="17" stroke="${color}"/><text class="p-num" x="${c.x}" y="${c.y + 8}">${g.no}</text></g>`;
}
