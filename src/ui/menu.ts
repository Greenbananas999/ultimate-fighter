import type { Roster } from "../data/loader";
import type { Warrior } from "../data/schemas";
import { el } from "./dom";

const MODES = [
  { label: "Duel", sub: "1v1 · 1,000-run simulation", ready: true },
  { label: "Battle", sub: "army vs army · 3D field", ready: true },
  { label: "Add a Warrior", sub: "run /add-warrior in Claude Code", ready: true },
  { label: "Archive", sub: "past results", ready: false },
];

function statBar(label: string, value: number) {
  const bar = el("div", { class: "bar" }, el("div", { class: "fill", style: `width:${value}%` }));
  return el("div", { class: "stat" }, el("span", { class: "stat-label" }, label), bar, el("span", { class: "stat-val" }, String(value)));
}

function warriorCard(w: Warrior) {
  const s = w.stats;
  return el(
    "article",
    { class: "card" },
    el("header", {}, el("h3", {}, w.name), el("span", { class: `badge conf-${w.confidence}` }, `CONF: ${w.confidence.toUpperCase()}`)),
    el("p", { class: "meta" }, `${w.era} · ${w.origin}`),
    el("p", { class: "blurb" }, w.blurb),
    el(
      "div",
      { class: "stats" },
      statBar("STR", s.strength),
      statBar("SPD", s.speed),
      statBar("END", s.endurance),
      statBar("TRN", s.training),
      statBar("ARM", s.armor),
    ),
    el("p", { class: "weapons" }, "ARSENAL: ", w.weapons.map((x) => `${x.name} [${x.range}]`).join(" · ")),
  );
}

function errorPanel(roster: Roster) {
  if (!roster.errors.length) return null;
  return el(
    "section",
    { class: "errors" },
    el("h2", {}, `⚠ ${roster.errors.length} DATA FILE(S) REJECTED`),
    ...roster.errors.map((e) =>
      el("div", { class: "error" }, el("code", {}, e.file), el("ul", {}, ...e.problems.map((p) => el("li", {}, p)))),
    ),
    el("p", { class: "hint" }, "Fix the file(s) above, or run `npm run validate` for details. Everything else still loaded."),
  );
}

export function renderMenu(root: HTMLElement, roster: Roster) {
  root.replaceChildren(
    el(
      "header",
      { class: "title" },
      el("h1", {}, "CLASH OF AGES"),
      el("p", {}, "// HISTORICAL COMBAT SIMULATION LAB · BUILD 0.1"),
    ),
    errorPanel(roster) ?? "",
    el(
      "nav",
      { class: "modes" },
      ...MODES.map((m) =>
        el(
          "button",
          { class: "mode", "data-mode": m.label, ...(m.ready ? {} : { disabled: "", title: "Coming in a later milestone" }) },
          el("strong", {}, m.label.toUpperCase()),
          el("span", {}, m.ready ? m.sub : `${m.sub} — offline`),
        ),
      ),
    ),
    el(
      "section",
      { class: "howto", hidden: "" },
      el("h2", {}, "ADD A WARRIOR"),
      el("p", {}, "Open this project in Claude Code and run:"),
      el("pre", {}, '/add-warrior Viking Berserker\n/add-army Hannibal\'s Carthaginians'),
      el("p", { class: "hint" }, "Claude researches the fighter, writes data/warriors/<id>.json, validates it and balance-checks it. Reload this page to see them."),
    ),
    el(
      "section",
      { class: "roster" },
      el("h2", {}, `COMBATANT REGISTRY · ${roster.warriors.length} WARRIORS · ${roster.armies.length} ARMIES`),
      el("div", { class: "grid" }, ...roster.warriors.map(warriorCard)),
    ),
  );
}

// Wire up the one live menu button.
export function bindMenu(root: HTMLElement, go: { duel: () => void; battle: () => void }) {
  root.querySelector('[data-mode="Battle"]')?.addEventListener("click", go.battle);
  root.querySelector('[data-mode="Duel"]')?.addEventListener("click", go.duel);
  const btn = root.querySelector<HTMLButtonElement>('[data-mode="Add a Warrior"]');
  const panel = root.querySelector<HTMLElement>(".howto");
  btn?.addEventListener("click", () => panel && (panel.hidden = !panel.hidden));
}
