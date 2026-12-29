import type { Roster } from "../data/loader";
import type { Warrior } from "../data/schemas";
import { aiEnabled, scout, showLoading } from "./ai";
import { el } from "./dom";

const MODES = [
  { label: "Featured Fights", sub: "Ready-made match-ups and brackets · one click and they fight", ready: true },
  { label: "Duel", sub: "1 on 1 to 5 on 5 · one fight, or a bracket of up to 16 teams", ready: true },
  { label: "Battle", sub: "army vs army · 3D field", ready: true },
  { label: "History Lab", sub: "16 real battles · train the generals", ready: true },
  { label: "Firefight", sub: "Small units, the Great War to Iraq", ready: true },
  { label: "Front", sub: "Whole divisions on a real map", ready: true },
  { label: "Add a Warrior", sub: "AI scouts one from the web", ready: true },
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

export function renderMenu(root: HTMLElement, roster: Roster) {
  root.replaceChildren(
    el(
      "header",
      { class: "title" },
      el("h1", {}, "CLASH OF AGES"),
      el("p", {}, "// HISTORICAL COMBAT SIMULATION LAB · BUILD 0.1"),
    ),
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
      el("p", { class: "hint scout-off" }, "AI scouting needs Claude Code installed and `npm run dev` running."),
      el(
        "div",
        { class: "scout", hidden: "" },
        el("p", {}, "Type a warrior. The AI searches the web, fills in the stats and saves the file (about 1–2 minutes)."),
        el("form", {}, el("input", { name: "name", placeholder: "e.g. Persian Immortal", maxlength: "60" }), el("button", { class: "back", type: "submit" }, "🔍 SCOUT")),
        el("p", { class: "ai-text scout-status" }),
      ),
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
export function bindMenu(root: HTMLElement, go: { featured: () => void; duel: () => void; battle: () => void; firefight: () => void; front: () => void; history: () => void }) {
  root.querySelector('[data-mode="Featured Fights"]')?.addEventListener("click", go.featured);
  root.querySelector('[data-mode="Battle"]')?.addEventListener("click", go.battle);
  root.querySelector('[data-mode="History Lab"]')?.addEventListener("click", go.history);
  root.querySelector('[data-mode="Firefight"]')?.addEventListener("click", go.firefight);
  root.querySelector('[data-mode="Front"]')?.addEventListener("click", go.front);
  root.querySelector('[data-mode="Duel"]')?.addEventListener("click", go.duel);
  const btn = root.querySelector<HTMLButtonElement>('[data-mode="Add a Warrior"]');
  const panel = root.querySelector<HTMLElement>(".howto");
  btn?.addEventListener("click", () => panel && (panel.hidden = !panel.hidden));
  bindScout(root);
}

const SCOUTED = "scouted";
/** Is there news of a new warrior to read on the menu? */
export const justScouted = () => sessionStorage.getItem(SCOUTED) !== null;

function bindScout(root: HTMLElement) {
  const box = root.querySelector<HTMLElement>(".scout");
  const form = box?.querySelector("form");
  const status = box?.querySelector<HTMLElement>(".scout-status");
  if (!box || !form || !status) return;
  aiEnabled().then((on) => {
    box.hidden = !on;
    root.querySelector<HTMLElement>(".scout-off")!.hidden = on;
  });

  // A new data file makes the dev server reload the page, so the result is shown after that.
  const done = sessionStorage.getItem(SCOUTED);
  if (done) {
    sessionStorage.removeItem(SCOUTED);
    status.textContent = done;
    root.querySelector<HTMLElement>(".howto")!.hidden = false;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = form.querySelector("input")!;
    const submit = form.querySelector("button")!;
    const name = input.value.trim();
    if (!name) return;
    submit.disabled = true;
    const stop = showLoading(status, [
      `Scouting ${name}…`,
      "Searching historical sources…",
      "Reading up on weapons and armor…",
      "Comparing against the current roster…",
      "Guessing stats on the 0–100 scale…",
      "Writing and checking the data file…",
    ]);
    try {
      const r = await scout(name).finally(stop);
      const msg = `✔ Added ${r.warrior.name} (confidence ${r.warrior.confidence}) as ${r.file}. Check its numbers before trusting the results.`;
      sessionStorage.setItem(SCOUTED, msg);
      status.textContent = msg;
      setTimeout(() => location.reload(), 1500);
    } catch (err) {
      status.textContent = `Scouting failed: ${(err as Error).message}`;
      submit.disabled = false;
    }
  });
}
