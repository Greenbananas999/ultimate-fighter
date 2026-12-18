import type { Warrior } from "../data/schemas";
import type { BatchSummary } from "../sim/batch";
import type { DuelEvent } from "../sim/duel";
import { runInWorker } from "../sim/runInWorker";
import { DEFAULT_SLIDERS, type DuelSliders, type Terrain, type Weather } from "../sim/sliders";
import { el } from "./dom";

function select(name: string, options: [string, string][], value: string) {
  const s = el("select", { name });
  for (const [v, label] of options) {
    const o = el("option", { value: v }, label);
    if (v === value) o.selected = true;
    s.append(o);
  }
  return s;
}

function field(label: string, control: HTMLElement) {
  return el("label", { class: "field" }, el("span", {}, label), control);
}

function range(name: string, min: number, max: number, step: number, value: number, fmt: (v: number) => string) {
  const input = el("input", { type: "range", name, min: String(min), max: String(max), step: String(step), value: String(value) });
  const out = el("output", {}, fmt(value));
  input.addEventListener("input", () => (out.textContent = fmt(Number(input.value))));
  return el("div", { class: "range" }, input, out);
}

function pct(n: number, runs: number) {
  return `${((n / runs) * 100).toFixed(1)}%`;
}

function killChart(name: string, kills: Record<string, number>, runs: number, side: 0 | 1) {
  const rows = Object.entries(kills).sort((x, y) => y[1] - x[1]);
  if (!rows.length) return el("div", { class: "kills" }, el("h3", {}, name), el("p", { class: "hint" }, "No kills."));
  return el(
    "div",
    { class: "kills" },
    el("h3", {}, `${name} · KILLS BY WEAPON`),
    ...rows.map(([w, n]) =>
      el(
        "div",
        { class: "stat kill-row" },
        el("span", { class: "stat-label" }, w),
        el("div", { class: "bar" }, el("div", { class: `fill side-${side}`, style: `width:${(n / runs) * 100}%` })),
        el("span", { class: "stat-val" }, String(n)),
      ),
    ),
  );
}

function describe(e: DuelEvent, names: [string, string]): string | null {
  const who = names[e.actor];
  const foe = names[e.actor === 0 ? 1 : 0];
  const t = `[${e.t.toFixed(2).padStart(6)}s]`;
  switch (e.action) {
    case "advance": return `${t} ${who} advances.`;
    case "retreat": return `${t} ${who} backs off to keep distance.`;
    case "switchWeapon": return `${t} ${who} readies the ${e.weapon}.`;
    case "hit": return `${t} ${who} hits ${foe} with the ${e.weapon} for ${e.damage}${e.crit ? " — CRITICAL!" : ""}`;
    case "miss": return `${t} ${who}'s ${e.weapon} misses.`;
    case "kill": return `${t} ☠ ${who} KILLS ${foe} with the ${e.weapon}.`;
    default: return null;
  }
}

function results(s: BatchSummary, a: Warrior, b: Warrior) {
  const names: [string, string] = [a.name, b.name];
  const winnerSide = s.wins[0] === s.wins[1] ? null : s.wins[0] > s.wins[1] ? 0 : 1;
  const banner = winnerSide === null ? "DEAD HEAT" : `${names[winnerSide].toUpperCase()} WINS`;
  const rep = s.representative;
  const lines = rep.events.map((e) => describe(e, names)).filter((x): x is string => !!x);
  return el(
    "section",
    { class: "results" },
    el("h2", {}, `RESULTS · ${s.runs.toLocaleString()} SIMULATIONS · ${s.ms.toFixed(0)} MS`),
    el("div", { class: "banner" }, banner),
    el(
      "div",
      { class: "split" },
      el("div", { class: "split-a", style: `width:${(s.wins[0] / s.runs) * 100}%` }),
      el("div", { class: "split-d", style: `width:${(s.draws / s.runs) * 100}%` }),
      el("div", { class: "split-b", style: `width:${(s.wins[1] / s.runs) * 100}%` }),
    ),
    el(
      "div",
      { class: "split-labels" },
      el("span", {}, `${a.name} ${pct(s.wins[0], s.runs)}`),
      el("span", {}, s.draws ? `draws ${pct(s.draws, s.runs)}` : ""),
      el("span", {}, `${pct(s.wins[1], s.runs)} ${b.name}`),
    ),
    el("p", { class: "meta" }, `AVERAGE FIGHT LENGTH: ${s.avgDuration.toFixed(1)} s`),
    el("div", { class: "kill-grid" }, killChart(a.name, s.killsByWeapon[0], s.runs, 0), killChart(b.name, s.killsByWeapon[1], s.runs, 1)),
    el("h2", {}, `REPRESENTATIVE FIGHT · SEED ${rep.seed} · ${rep.duration.toFixed(1)} s`),
    el("pre", { class: "log" }, lines.join("\n")),
  );
}

export function renderDuel(root: HTMLElement, warriors: Warrior[], onBack: () => void) {
  const opts = warriors.map((w) => [w.id, w.name] as [string, string]);
  const pickA = select("a", opts, warriors[0]?.id ?? "");
  const pickB = select("b", opts, warriors[1]?.id ?? "");
  const terrain = select("terrain", [["open", "Open field"], ["forest", "Forest"], ["hills", "Hills"], ["mud", "Mud"]], DEFAULT_SLIDERS.terrain);
  const weather = select("weather", [["clear", "Clear"], ["rain", "Rain"], ["fog", "Fog"], ["heat", "Heat"]], DEFAULT_SLIDERS.weather);
  const distance = range("distance", 5, 45, 1, DEFAULT_SLIDERS.distance, (v) => `${v} m`);
  const randomness = range("randomness", 0, 100, 5, DEFAULT_SLIDERS.randomness, (v) => `${v}`);
  const xWeight = range("xweight", 0, 2, 0.1, DEFAULT_SLIDERS.xFactorWeight, (v) => `×${v.toFixed(1)}`);
  const runs = select("runs", [["100", "100"], ["1000", "1,000"], ["5000", "5,000"]], "1000");
  const runBtn = el("button", { class: "mode run" }, el("strong", {}, "▶ RUN SIMULATION"));
  const progress = el("div", { class: "progress", hidden: "" }, el("div", { class: "bar" }, el("div", { class: "fill" })), el("span", { class: "counter" }, "0"));
  const out = el("div", {});

  runBtn.addEventListener("click", async () => {
    const a = warriors.find((w) => w.id === pickA.value)!;
    const b = warriors.find((w) => w.id === pickB.value)!;
    const n = Number(runs.value);
    const sliders: DuelSliders = {
      terrain: terrain.value as Terrain,
      weather: weather.value as Weather,
      distance: Number(distance.querySelector("input")!.value),
      randomness: Number(randomness.querySelector("input")!.value),
      xFactorWeight: Number(xWeight.querySelector("input")!.value),
    };
    runBtn.disabled = true;
    progress.hidden = false;
    out.replaceChildren();
    const fill = progress.querySelector<HTMLElement>(".fill")!;
    const counter = progress.querySelector<HTMLElement>(".counter")!;
    const update = (done: number) => {
      fill.style.width = `${(done / n) * 100}%`;
      counter.textContent = `${done.toLocaleString()} / ${n.toLocaleString()}`;
    };
    update(0);
    try {
      const summary = await runInWorker({ a, b, sliders, runs: n, seed: (Math.random() * 2 ** 32) >>> 0 }, update);
      update(n);
      out.replaceChildren(results(summary, a, b));
    } catch (err) {
      out.replaceChildren(el("section", { class: "errors" }, el("h2", {}, "⚠ SIMULATION FAILED"), el("p", {}, String(err))));
    } finally {
      runBtn.disabled = false;
    }
  });

  const back = el("button", { class: "back" }, "◀ MAIN MENU");
  back.addEventListener("click", onBack);

  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "DUEL"), el("p", {}, "// 1V1 COMBAT SIMULATION")),
    back,
    el(
      "section",
      { class: "setup" },
      el("div", { class: "versus" }, field("FIGHTER A", pickA), el("span", { class: "vs" }, "VS"), field("FIGHTER B", pickB)),
      el(
        "div",
        { class: "sliders" },
        field("TERRAIN", terrain),
        field("WEATHER", weather),
        field("START DISTANCE", distance),
        field("RANDOMNESS", randomness),
        field("X-FACTOR WEIGHT", xWeight),
        field("RUNS", runs),
      ),
      runBtn,
      progress,
    ),
    out,
  );
}
