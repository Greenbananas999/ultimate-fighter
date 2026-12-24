/** The real battlefields on the battle setup screen: pick one, look at it, or have the AI survey a new one. */
import { fieldOf, type Battlefield } from "../../data/mapSchema";
import { clockTime, WEATHER_NAMES } from "../../sim/weather";
import { aiEnabled, showLoading, surveyMap } from "../ai";
import { el } from "../dom";
import { groundOnMap, mapSvg, namesOnMap } from "./map";

const POINTS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const compass = (deg: number) => POINTS[Math.round(deg / 45) % 8];
const km = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);

/** Everything known about one battlefield, with its map. */
export function mapCard(map: Battlefield): HTMLElement {
  const s = map.survey, [blue, red] = s.sides, field = fieldOf(map);
  const svg = mapSvg(groundOnMap(field) + namesOnMap(field));
  // The blue army looks to the right on the map, so north is turned by that much.
  const needle = el("span", { class: "north", style: `transform:rotate(${90 - s.facing}deg)`, title: "North" }, "▲");
  const link = (u: string) => {
    const url = u.match(/https?:\/\/\S+/)?.[0];
    return el("li", {}, url ? el("a", { href: url, target: "_blank", rel: "noreferrer" }, u) : u);
  };
  return el(
    "div",
    { class: "map-card" },
    el("div", { class: "council-map real-map" }, svg, needle),
    el(
      "div",
      { class: "map-facts" },
      el("header", {}, el("strong", {}, s.battle.toUpperCase()), el("span", { class: `badge conf-${s.confidence}` }, `CONF: ${s.confidence.toUpperCase()}`)),
      el("p", { class: "meta" }, `${s.date} · ${s.place} · ${km(s.metres)} WIDE${map.sky ? ` · ${WEATHER_NAMES[map.sky.weather].toUpperCase()}, ${clockTime(map.sky.start)}` : ""}`),
      el("p", {}, el("span", { class: "side-a-text" }, "BLUE SIDE: "), `${blue.army}, ${blue.stood}. Facing ${compass(s.facing)}.`),
      el("p", {}, el("span", { class: "side-b-text" }, "RED SIDE: "), `${red.army}, ${red.stood}.`),
      el("p", { class: "blurb" }, s.notes),
      el("details", {}, el("summary", {}, "SOURCES AND CHECKS"), el("ul", {}, ...map.checks.map((c) => el("li", {}, c)), ...s.sources.map(link))),
    ),
  );
}

// ── Asking the AI for a new one ─────────────────────────────────────────
// Saving a new data file makes the dev server reload the page, so what was going on is remembered across that.
const PENDING = "map-pending";
interface Pending { known: string[]; a?: string; b?: string }

/** After such a reload: which armies were picked, and the id of the new map if it has arrived. */
export function takePending(maps: Battlefield[]): { a?: string; b?: string; fresh: Battlefield | null } | null {
  const raw = sessionStorage.getItem(PENDING);
  if (!raw) return null;
  sessionStorage.removeItem(PENDING);
  try {
    const p = JSON.parse(raw) as Pending;
    return { a: p.a, b: p.b, fresh: maps.find((m) => !p.known.includes(m.id)) ?? null };
  } catch {
    return null;
  }
}

export function mapMaker(maps: Battlefield[], armies: () => { a?: string; b?: string }): HTMLElement {
  const input = el("input", { name: "battle", placeholder: "e.g. Battle of Hastings, or describe the battle and the day", maxlength: "1500" });
  const button = el("button", { class: "back", type: "submit" }, "🗺 SURVEY IT");
  const status = el("p", { class: "ai-text" });
  const form = el("form", {}, input, button);
  const box = el("div", { class: "scout map-maker" }, el("p", { class: "meta" }, "ADD A REAL BATTLEFIELD: the AI looks up the site, and the hills come from measured heights. Takes a few minutes."), form, status);
  aiEnabled().then((on) => {
    if (!on) box.replaceChildren(el("p", { class: "hint" }, "Adding a real battlefield needs Claude Code installed and `npm run dev` running."));
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const request = input.value.trim();
    if (!request) return;
    button.disabled = true;
    sessionStorage.setItem(PENDING, JSON.stringify({ known: maps.map((m) => m.id), ...armies() } satisfies Pending));
    const stop = showLoading(status, ["Finding where it was fought…", "Reading accounts of the battle…", "Working out who stood where…", "Marking rivers, woods and roads…", "Checking the coordinates…", "Measuring the hills…"]);
    try {
      const r = await surveyMap(request).finally(stop);
      status.textContent = `✔ Added ${r.name} (confidence ${r.confidence}). Loading it…`;
      setTimeout(() => location.reload(), 1500);
    } catch (err) {
      sessionStorage.removeItem(PENDING);
      status.textContent = `The survey failed: ${(err as Error).message}`;
      button.disabled = false;
    }
  });
  return box;
}
