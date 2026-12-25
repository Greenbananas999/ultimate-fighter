import type { Warrior } from "../../data/schemas";
import type { BatchSummary } from "../../sim/batch";
import type { DuelEvent } from "../../sim/duel";
import { aiEnabled, getCommentary, showLoading } from "../ai";
import { el } from "../dom";

const pct = (n: number, runs: number) => `${((n / runs) * 100).toFixed(1)}%`;
const SVG = "http://www.w3.org/2000/svg";

function killChart(w: Warrior, kills: Record<string, number>, runs: number, side: 0 | 1) {
  const rows = Object.entries(kills).sort((x, y) => y[1] - x[1]);
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return el(
    "div",
    { class: "kills" },
    el("h3", {}, `${w.name.toUpperCase()} · KILLS BY WEAPON`),
    ...(rows.length
      ? rows.map(([name, n]) =>
          el(
            "div",
            { class: "stat kill-row" },
            el("span", { class: "stat-label" }, name),
            el("div", { class: "bar" }, el("div", { class: `fill side-${side}`, style: `width:${(n / max) * 100}%` })),
            el("span", { class: "stat-val" }, `${n} (${pct(n, runs)})`),
          ),
        )
      : [el("p", { class: "hint" }, "No kills recorded.")]),
  );
}

/** Bar chart of how long fights lasted, in 10-second buckets. */
function lengthChart(all: number[]) {
  // Drop empty buckets at the long end so the bars fill the chart.
  let last = all.length - 1;
  while (last > 3 && all[last] === 0) last--;
  const buckets = all.slice(0, Math.min(all.length, last + 2));
  const isLastBucket = (i: number) => i === all.length - 1;
  const max = Math.max(1, ...buckets);
  const w = 600, h = 140, pad = 20, bw = (w - pad) / buckets.length;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${h + 20}`);
  svg.setAttribute("class", "length-chart");
  buckets.forEach((n, i) => {
    const bh = (n / max) * h;
    const r = document.createElementNS(SVG, "rect");
    r.setAttribute("x", String(pad + i * bw + 2));
    r.setAttribute("y", String(h - bh));
    r.setAttribute("width", String(bw - 4));
    r.setAttribute("height", String(bh));
    const tip = document.createElementNS(SVG, "title");
    tip.textContent = `${i * 10}–${isLastBucket(i) ? "120" : (i + 1) * 10} s: ${n} fights`;
    r.append(tip);
    const t = document.createElementNS(SVG, "text");
    t.setAttribute("x", String(pad + i * bw + bw / 2));
    t.setAttribute("y", String(h + 14));
    t.setAttribute("text-anchor", "middle");
    t.textContent = isLastBucket(i) ? "110+" : `${i * 10}–${(i + 1) * 10}s`;
    svg.append(r, t);
  });
  return svg;
}

function describe(e: DuelEvent, names: [string, string]): string | null {
  const who = names[e.actor];
  const foe = names[e.actor === 0 ? 1 : 0];
  const t = `[${e.t.toFixed(2).padStart(6)}s]`;
  switch (e.action) {
    case "advance": return `${t} ${who} advances.`;
    case "dash": return `${t} ${who} ${e.creep ? "slips" : "runs"} to cover.`;
    case "rush": return `${t} ${who} ${e.creep ? "creeps" : "runs"} round the side of ${foe}'s cover.`;
    case "charge": return `${t} ${who} charges.`;
    case "retreat": return `${t} ${who} backs off to keep the spear point between them.`;
    case "switchWeapon": return `${t} ${who} readies the ${e.weapon}.`;
    case "hit": return `${t} ${who} hits ${foe} ${e.rounds && e.rounds > 1 ? `${e.rounds} times ` : ""}with the ${e.weapon} for ${e.damage}${e.crit ? " — CRITICAL!" : ""}`;
    case "miss": return `${t} ${who}'s ${e.weapon} misses.`;
    case "kill": return `${t} ☠ ${who.toUpperCase()} KILLS ${foe.toUpperCase()} WITH THE ${e.weapon!.toUpperCase()}.`;
    default: return null;
  }
}

/** Plain-text summary of the batch for the AI commentator. */
function aiSummary(s: BatchSummary, a: Warrior, b: Warrior, log: string[]): string {
  const side = (w: Warrior, i: 0 | 1) =>
    `${w.name} (${w.era}, ${w.origin}): wins ${pct(s.wins[i], s.runs)}. Stats STR ${w.stats.strength} SPD ${w.stats.speed} END ${w.stats.endurance} TRN ${w.stats.training} ARM ${w.stats.armor}. ` +
    `Weapons: ${w.weapons.map((x) => `${x.name} [${x.range}]`).join(", ")}. Kills by weapon: ${JSON.stringify(s.killsByWeapon[i])}.`;
  return [
    `${s.runs} simulated duels. Draws ${pct(s.draws, s.runs)}. Average fight ${s.avgDuration.toFixed(1)} s.`,
    side(a, 0),
    side(b, 1),
    `Representative fight log:`,
    ...log,
  ].join("\n");
}

function commentaryPanel(s: BatchSummary, a: Warrior, b: Warrior, log: string[]) {
  const out = el("div", { class: "ai-text" });
  const button = el("button", { class: "back" }, "🎙 AI COMMENTARY");
  const panel = el("section", { class: "ai", hidden: "" }, el("h2", {}, "RINGSIDE COMMENTARY"), button, out);
  button.addEventListener("click", async () => {
    button.disabled = true;
    const stop = showLoading(out, [
      "The commentator is reviewing the tape…",
      "Counting the wounds…",
      "Checking the replay from every angle…",
      "Warming up the microphone…",
    ]);
    try {
      out.textContent = await getCommentary(aiSummary(s, a, b, log)).finally(stop);
      button.remove();
    } catch (err) {
      out.textContent = `Commentary failed: ${(err as Error).message}`;
      button.disabled = false;
    }
  });
  aiEnabled().then((on) => (panel.hidden = !on));
  return panel;
}

export function renderResults(
  root: HTMLElement,
  s: BatchSummary,
  a: Warrior,
  b: Warrior,
  go: { rematch: () => void; settings: () => void; newMatch: () => void; menu: () => void; watch: () => void },
  /** Why the 3D fight could not be shown, if it couldn't. */
  problem?: string,
) {
  const names: [string, string] = [a.name, b.name];
  const winner = s.wins[0] === s.wins[1] ? null : s.wins[0] > s.wins[1] ? 0 : 1;
  const winPct = winner === null ? "" : pct(s.wins[winner], s.runs);
  const rep = s.representative;
  const log = rep.events.map((e) => describe(e, names)).filter((x): x is string => !!x);

  const btn = (label: string, fn: () => void, cls = "back") => {
    const x = el("button", { class: cls }, label);
    x.addEventListener("click", fn);
    return x;
  };
  const watch = btn("▶ WATCH THE FIGHT AGAIN", go.watch, "back watch");

  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "FINAL STATS"), el("p", {}, `// ${s.runs.toLocaleString()} SIMULATIONS COMPLETE · ${s.ms.toFixed(0)} MS COMPUTE`)),
    problem ? el("p", { class: "hint" }, problem) : "",
    el(
      "section",
      { class: "verdict" },
      el("p", { class: "meta" }, "AFTER " + s.runs.toLocaleString() + " FIGHTS, THE DEADLIER FIGHTER IS"),
      el("div", { class: `banner ${winner === 1 ? "amber" : "green"}` }, winner === null ? "DEAD HEAT" : names[winner].toUpperCase()),
      el("p", { class: "verdict-pct" }, winner === null ? "Neither side could pull ahead." : `WINS ${winPct} OF FIGHTS`),
    ),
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
      el("span", { class: "side-a-text" }, `${a.name} ${pct(s.wins[0], s.runs)}`),
      el("span", {}, s.draws ? `draws ${pct(s.draws, s.runs)}` : ""),
      el("span", { class: "side-b-text" }, `${pct(s.wins[1], s.runs)} ${b.name}`),
    ),
    el("div", { class: "kill-grid" }, killChart(a, s.killsByWeapon[0], s.runs, 0), killChart(b, s.killsByWeapon[1], s.runs, 1)),
    el(
      "section",
      { class: "length" },
      el("h2", {}, `FIGHT LENGTH · AVERAGE ${s.avgDuration.toFixed(1)} S`),
      lengthChart(s.durationBuckets),
    ),
    el("div", { class: "actions" }, watch, btn("↻ REMATCH", go.rematch), btn("⚙ CHANGE CONDITIONS", go.settings), btn("⇄ NEW MATCHUP", go.newMatch), btn("◀ MAIN MENU", go.menu)),
    commentaryPanel(s, a, b, log),
    el("h2", {}, `REPRESENTATIVE FIGHT · SEED ${rep.seed} · ${rep.duration.toFixed(1)} S`),
    el("p", { class: "hint" }, `A typical win for ${winner === null ? "the leading side" : names[winner]}, using their most common killing weapon.`),
    el("pre", { class: "log" }, log.join("\n")),
  );
}
