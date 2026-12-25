import type { Front } from "../../data/fronts";
import { hasRegion } from "../../data/frontFiles";
import { aiEnabled } from "../ai";
import { el } from "../dom";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Pick one of the big battles. */
export function renderFrontSelect(root: HTMLElement, fronts: Front[], go: { back: () => void; start: (f: Front) => void }) {
  const back = el("button", { class: "back" }, "◀ MAIN MENU"), who = el("p", { class: "hint" }, "");
  back.addEventListener("click", go.back);
  aiEnabled().then((on) => (who.textContent = on ? "AI generals command both sides and write new orders every day of the battle." : "Claude Code isn't connected, so both armies follow the orders their real generals gave."));
  root.replaceChildren(back, el("h1", {}, "THE FRONT"), el("p", { class: "flavor" }, "Whole divisions on a real map. The generals decide everything. You watch, and step into the firefights."), who,
    el("div", { class: "grid front-grid" }, ...[...fronts].filter((f) => hasRegion(f.id)).sort((a, b) => a.start.localeCompare(b.start)).map((f) => {
      const d = new Date(`${f.start}:00Z`), men = f.sides.map((s) => s.divisions.reduce((n, x) => n + x.units.reduce((m, u) => m + u.men, 0), 0)), tanks = f.sides.map((s) => s.divisions.reduce((n, x) => n + x.units.reduce((m, u) => m + u.tanks, 0), 0));
      const card = el("button", { class: "card front-card", "data-front": f.id }, el("header", {}, el("h3", {}, f.name), el("span", { class: "badge" }, `${Math.round(f.hours / 24)} DAYS`)),
        el("p", { class: "meta" }, `${f.title} · ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`), el("p", { class: "blurb" }, f.blurb),
        ...f.sides.map((s, k) => el("p", { class: "front-side", style: `--side:${s.color}` }, el("strong", {}, s.commander.name), ` ${s.army} · ${thousands(men[k])} men${tanks[k] ? ` · ${tanks[k].toLocaleString("en-US")} tanks` : ""}`)));
      card.addEventListener("click", () => go.start(f));
      return card;
    })));
}
const thousands = (n: number) => (Math.round(n / 1000) * 1000).toLocaleString("en-US");
