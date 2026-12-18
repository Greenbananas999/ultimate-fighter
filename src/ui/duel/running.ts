import type { BatchSummary, RunSample } from "../../sim/batch";
import { runInWorker } from "../../sim/runInWorker";
import { el } from "../dom";
import type { DuelState } from "./state";

const FLAVOR = [
  "CLOSING DISTANCE",
  "MEASURING REACH",
  "TESTING ARMOR SEAMS",
  "COUNTING STAMINA",
  "ROLLING FOR CRITICAL HITS",
  "TALLYING KILLS",
  "CONSULTING HISTORIANS (IGNORING THEM)",
  "REPLAYING THE BLOODIEST ONES",
];
/** The sim takes ~0.1 s; we stretch the show to this long so it feels like something happened. */
const SHOW_MS = 3200;

export async function renderRunning(root: HTMLElement, state: DuelState): Promise<BatchSummary> {
  const counter = el("div", { class: "big-counter" }, "0");
  const fill = el("div", { class: "fill" });
  const flavor = el("p", { class: "flavor" }, FLAVOR[0]);
  const feed = el("pre", { class: "feed" });
  root.replaceChildren(
    el(
      "section",
      { class: "running" },
      el("p", { class: "meta" }, `${state.a!.name.toUpperCase()}  VS  ${state.b!.name.toUpperCase()}`),
      el("h2", {}, "SIMULATION IN PROGRESS"),
      counter,
      el("div", { class: "bar huge" }, fill),
      flavor,
      feed,
    ),
  );

  let realDone = 0;
  const samples: RunSample[] = [];
  const start = performance.now();
  const work = runInWorker(
    { a: state.a!, b: state.b!, sliders: state.sliders, runs: state.runs, seed: (Math.random() * 2 ** 32) >>> 0 },
    (d, sample) => {
      realDone = d;
      samples.push(sample);
    },
  ).then((s) => {
    realDone = state.runs;
    return s;
  });

  // Animate: the counter can't run ahead of the real sim, and never finishes before SHOW_MS.
  const names = [state.a!.name, state.b!.name];
  await new Promise<void>((resolve) => {
    let fed = 0;
    const frame = () => {
      const elapsed = performance.now() - start;
      const shown = Math.min(realDone, Math.floor((elapsed / SHOW_MS) * state.runs));
      counter.textContent = shown.toLocaleString();
      fill.style.width = `${(shown / state.runs) * 100}%`;
      flavor.textContent = FLAVOR[Math.min(FLAVOR.length - 1, Math.floor((elapsed / SHOW_MS) * FLAVOR.length))] + "…";
      // Real results from the worker, revealed as the counter passes them.
      const ready = samples.filter((x) => x.run <= shown);
      if (ready.length > fed) {
        fed = ready.length;
        feed.textContent = ready
          .slice(-6)
          .reverse()
          .map((x) =>
            x.winner === null
              ? `RUN #${String(x.run).padStart(5, "0")} ... DRAW AFTER ${x.duration.toFixed(0)} s`
              : `RUN #${String(x.run).padStart(5, "0")} ... ${names[x.winner].toUpperCase()} WINS · ${x.killWeapon} · ${x.duration.toFixed(0)} s`,
          )
          .join("\n");
      }
      if (shown >= state.runs) resolve();
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  return work;
}
