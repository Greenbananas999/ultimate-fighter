import type { DuelFirearm, Warrior } from "../../data/schemas";
import { PLACES, startGap, type Place } from "../../render/arena/places";
import { START_DISTANCE } from "../../sim/balance";
import type { DuelSliders, Weather } from "../../sim/sliders";
import { el } from "../dom";
import { setTerrain, type Conditions, type DuelState } from "./state";

const STATS: [keyof Warrior["stats"], string][] = [
  ["strength", "STRENGTH"],
  ["speed", "SPEED"],
  ["endurance", "ENDURANCE"],
  ["training", "TRAINING"],
  ["armor", "ARMOR"],
  ["health", "HEALTH"],
];
const RANGES = ["long", "mid", "short", "special"] as const;

/** One row of the tape: A's bar grows left, B's grows right, winner of the row highlighted. */
function tapeRow(label: string, a: number, b: number) {
  const cls = (x: number, y: number) => (x > y ? "lead" : "");
  return el(
    "div",
    { class: "tape-row" },
    el("span", { class: `tape-val ${cls(a, b)}` }, String(a)),
    el("div", { class: "bar rev" }, el("div", { class: "fill side-0", style: `width:${a}%` })),
    el("span", { class: "tape-label" }, label),
    el("div", { class: "bar" }, el("div", { class: "fill side-1", style: `width:${b}%` })),
    el("span", { class: `tape-val ${cls(b, a)}` }, String(b)),
  );
}

/** "1 shot, 16 s to reload, good to 80 m" */
const gunLine = (g: DuelFirearm) => `${g.shots} ${g.shots === 1 ? "shot" : "shots"}${g.burst > 1 ? ` in bursts of ${g.burst}` : ""}, ${g.reloads ? `${g.reload} s to reload` : "no reloading"}, good to ${g.reach} m`;

function arsenal(w: Warrior) {
  return el(
    "div",
    { class: "arsenal" },
    ...RANGES.flatMap((r) => {
      const ws = w.weapons.filter((x) => x.range === r);
      if (!ws.length) return [];
      return [
        el("h4", {}, `${r.toUpperCase()} RANGE`),
        ...ws.map((x) =>
          el(
            "div",
            { class: "weapon", title: x.notes ?? "" },
            el("strong", {}, x.name),
            el("span", {}, `DMG ${x.damage} · ACC ${x.accuracy} · SPD ${x.speed} · AP ${x.armorPiercing}`),
            ...(x.firearm ? [el("span", {}, gunLine(x.firearm))] : []),
          ),
        ),
      ];
    }),
    el("h4", {}, "X-FACTORS"),
    ...(w.sneaks ? [el("div", { class: "weapon" }, el("strong", {}, "Moves like a shadow"), el("span", {}, "HARDER TO HIT WHILE CREEPING BETWEEN COVER"))] : []),
    ...(w.xFactors.length || w.sneaks
      ? w.xFactors.map((x) => el("div", { class: "weapon" }, el("strong", {}, x.name), el("span", {}, `${x.effect.toUpperCase()} ${x.value > 0 ? "+" : ""}${x.value}`)))
      : [el("div", { class: "weapon" }, el("span", {}, "none"))]),
    el("p", { class: "tape-notes" }, el("span", { class: `badge conf-${w.confidence}` }, `CONFIDENCE: ${w.confidence.toUpperCase()}`), " ", w.notes),
  );
}

type Option = [value: string, label: string];
/** `groups` come after the plain options, each under its own heading. */
function select(options: Option[], value: string, onChange: (v: string) => void, groups: [heading: string, options: Option[]][] = []) {
  const s = el("select", {});
  const add = (to: HTMLElement, list: Option[]) => {
    for (const [v, label] of list) {
      const o = el("option", { value: v }, label);
      if (v === value) o.selected = true;
      to.append(o);
    }
  };
  add(s, options);
  for (const [heading, list] of groups) {
    const group = el("optgroup", { label: heading });
    add(group, list);
    s.append(group);
  }
  s.addEventListener("change", () => onChange(s.value));
  return s;
}
function range(min: number, max: number, step: number, value: number, fmt: (v: number) => string, onChange: (v: number) => void) {
  const input = el("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(value) });
  const out = el("output", {}, fmt(value));
  input.addEventListener("input", () => {
    out.textContent = fmt(Number(input.value));
    onChange(Number(input.value));
  });
  return el("div", { class: "range" }, input, out);
}
const field = (label: string, control: HTMLElement, hint: string) =>
  el("label", { class: "field", title: hint }, el("span", {}, label), control, el("small", {}, hint));

/** Which map to fight on. Left alone, the duels are dealt one at random. */
function terrain(state: Conditions, towns: string, picked: () => void) {
  const maps = (fits: (p: Place) => boolean) => PLACES.filter(fits).map((p): Option => [p.id, p.title]), apart = (size: number) => `THEY START ${START_DISTANCE * size} M APART`;
  return select([["open", "Random map"]], state.place?.id ?? state.sliders.terrain, (v) => (setTerrain(state, v), picked()), [
    [towns, maps((p) => !!p.town)],
    ["OPEN GROUND", maps((p) => !p.town && !p.size)],
    [`BIG MAPS · ${apart(1.5)}`, maps((p) => p.size === 1.5)],
    [`HUGE MAPS · ${apart(2)}`, maps((p) => p.size === 2)],
    ["RANDOM MAP, ROUGH GROUND", [["forest", "Forest"], ["hills", "Hills"], ["mud", "Mud"]]],
  ]);
}

/** The panel with the map, the weather and so on. `simulations` are the numbers of fights on offer; a squad fights in the open middle of a town. */
export function sliders(state: Conditions, simulations = [100, 1000, 5000, 10000], squad = false) {
  const s: DuelSliders = state.sliders, start = el("output", { class: "fixed" }), showStart = () => void (start.textContent = state.place ? `${startGap(state.place)} m` : "Set by the map");
  showStart();
  return el(
    "section",
    { class: "sliders-panel" },
    el("h2", {}, "BATTLE CONDITIONS"),
    el(
      "div",
      { class: "sliders" },
      field("TERRAIN", terrain(state, squad ? "TOWNS" : "TOWNS, HOUSE TO HOUSE", showStart), `Pick a map, or leave it random. ${squad ? "In the towns they fight in the open square." : "In the towns, gunmen fight house to house."} Woods block shots; rough ground slows everyone.`),
      field("WEATHER", select([["clear", "Clear"], ["rain", "Rain"], ["fog", "Fog"], ["heat", "Heat"]], s.weather, (v) => (s.weather = v as Weather)), "Rain and fog hurt ranged weapons, and wet powder misfires; heat drains stamina."),
      field("START DISTANCE", start, `Every map has its own: ${[1, 1.5, 2].map((n) => START_DISTANCE * n).join(", ").replace(/, (\d+)$/, " or $1")} m. Further apart = more time for guns, bows and javelins.`),
      field("RANDOMNESS", range(0, 100, 5, s.randomness, String, (v) => (s.randomness = v)), "Higher = more upsets."),
      field("X-FACTOR WEIGHT", range(0, 2, 0.1, s.xFactorWeight, (v) => `×${v.toFixed(1)}`, (v) => (s.xFactorWeight = v)), "How much special traits count."),
      field("SIMULATIONS", select(simulations.map((n): Option => [String(n), n.toLocaleString("en-US")]), String(state.runs), (v) => (state.runs = Number(v))), "More runs = steadier odds."),
    ),
  );
}

export function renderTape(root: HTMLElement, state: DuelState, go: { back: () => void; run: () => void }) {
  const a = state.a!;
  const b = state.b!;
  const back = el("button", { class: "back" }, "◀ CHANGE FIGHTERS");
  back.addEventListener("click", go.back);
  const run = el("button", { class: "mode run big" }, el("strong", {}, "⚔ FIGHT"));
  run.addEventListener("click", go.run);

  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "TALE OF THE TAPE"), el("p", {}, "// SUBJECT COMPARISON")),
    back,
    el(
      "section",
      { class: "tape" },
      el(
        "div",
        { class: "tape-head" },
        el("div", { class: "tape-name side-a" }, el("strong", {}, a.name), el("span", {}, `${a.era} · ${a.origin}`)),
        el("span", { class: "vs" }, "VS"),
        el("div", { class: "tape-name side-b" }, el("strong", {}, b.name), el("span", {}, `${b.era} · ${b.origin}`)),
      ),
      ...STATS.map(([k, label]) => tapeRow(label, a.stats[k], b.stats[k])),
      el("div", { class: "tape-arsenals" }, arsenal(a), arsenal(b)),
    ),
    sliders(state),
    run,
  );
}
