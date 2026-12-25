/** Training ground for one general: all his real battles, his habits, and the AI coach. */
import type { HistoricalBattle } from "../../data/history";
import { SIGNATURES, type General, type Habits } from "../../data/schemas";
import { builtInPlan } from "../../sim/doctrine";
import { describeHabits, PLAN_WORDS } from "../../sim/habits";
import { battlesOf, withGeneral } from "../../sim/lab";
import { runLab } from "../../sim/runLab";
import { learned, type Case, type CaseMark } from "../../sim/train";
import { saveGeneral } from "../ai";
import type { GeneralPlan, Plans } from "../battle/council";
import { showPlans } from "../battle/plans";
import { el } from "../dom";
import { button, progressBar, realPlans } from "./battle";
import { coachPanel } from "./coach";
import { rememberGeneral } from "./flow";

const RUNS = 10;
type Slider = "boldness" | "patience" | "reserve" | "refuse" | "horse" | "reach";
const SLIDERS: { key: Slider; name: string; low: string; high: string }[] = [
  { key: "boldness", name: "Boldness", low: "waits", high: "attacks" },
  { key: "patience", name: "Patience of the main blow", low: "at once", high: "enemy breaking" },
  { key: "reserve", name: "Reserve", low: "none", high: "half the foot" },
  { key: "refuse", name: "Weak end held back", low: "level", high: "far back" },
  { key: "horse", name: "Cavalry on the striking side", low: "none", high: "all" },
  { key: "reach", name: "Reach of the wings", low: "close in", high: "very wide" },
];
const average = (ms: CaseMark[], k: "plan" | "battle" | "mark") => ms.reduce((s, m) => s + m[k], 0) / ms.length;

export function renderGeneralPage(root: HTMLElement, g: General, all: HistoricalBattle[], go: { back: () => void; battle: (b: HistoricalBattle) => void }, signal: AbortSignal) {
  const cases = battlesOf(g.id, all);
  let habits: Habits = { ...g.habits }, saved: CaseMark[] | null = null, now: CaseMark[] | null = null;
  /** Set by training, and only good for the habits it found. */
  let training: General["training"];
  const table = el("div", {}), status = el("div", { class: "lab-out" }), knobs = el("div", { class: "lab-knobs" }), words = el("ul", { class: "lab-facts" });

  /** His plan with the habits on screen, against the enemy's real orders. */
  const hisPlans = (c: Case): Plans => {
    const mine: GeneralPlan = { plan: builtInPlan(withGeneral(c.battle, c.side, { habits }).armies[c.side], c.side, c.battle.field, c.battle.armies[c.side ? 0 : 1]), from: "standing" };
    return c.side ? [realPlans(c.battle)[0], mine] : [mine, realPlans(c.battle)[1]];
  };
  const drawTable = () => {
    const cell = (k: "plan" | "battle", i: number) => {
      const a = saved?.[i][k], b = now?.[i][k];
      const text = a === undefined ? "…" : b === undefined || Math.round(a) === Math.round(b) ? `${Math.round(a)}` : `${Math.round(a)} → ${Math.round(b)}`;
      return el("td", { class: b === undefined || a === undefined || Math.round(a) === Math.round(b) ? "" : b > a ? "good" : "poor" }, text);
    };
    const total = saved && `HIS MARK: ${Math.round(average(saved, "mark"))}${now ? ` → ${Math.round(average(now, "mark"))}` : ""} OUT OF 100`;
    table.replaceChildren(
      el("p", { class: "lab-mark" }, total || "MARKING HIS BATTLES…"),
      el("div", { class: "lab-scroll" }, el("table", { class: "lab-table" },
        el("thead", {}, el("tr", {}, ...["Battle", "Plans like the real man", "Battle went like history", ""].map((h) => el("th", { scope: "col" }, h)))),
        el("tbody", {}, ...cases.map((c, i) => el("tr", {},
          el("th", { scope: "row" }, button(c.battle.name, () => go.battle(c.battle), "lab-link")),
          cell("plan", i), cell("battle", i),
          el("td", {}, button("HIS PLAN", () => showPlans(c.battle.armies, c.battle.field, hisPlans(c)), "lab-link"), " ", button("REAL PLAN", () => showPlans(c.battle.armies, c.battle.field, realPlans(c.battle)), "lab-link"))))))));
  };
  const changed = () => {
    training = undefined;
    now = null;
    drawTable();
    drawWords();
  };
  const drawWords = () => words.replaceChildren(...(describeHabits(habits).length ? describeHabits(habits) : ["Nothing changed: he follows the usual plan for a man of his kind."]).map((w) => el("li", {}, w)));

  const drawKnobs = () => {
    const pick = (label: string, value: string | undefined, options: [string, string][], set: (v: string | undefined) => void) => {
      const s = el("select", {}, el("option", { value: "" }, "As usual"), ...options.map(([v, t]) => el("option", { value: v }, t)));
      s.value = value ?? "";
      s.addEventListener("change", () => {
        set(s.value || undefined);
        changed();
      });
      return el("label", { class: "field" }, label, s);
    };
    const put = <K extends keyof Habits>(k: K, v: Habits[K] | undefined) => {
      habits = { ...habits, [k]: v };
      if (v === undefined) delete habits[k];
    };
    knobs.replaceChildren(
      pick("WAY OF FIGHTING", habits.plan, SIGNATURES.map((s) => [s, PLAN_WORDS[s]]), (v) => put("plan", v as Habits["plan"])),
      pick("STRIKES WITH", habits.strike, [["left", "His left wing"], ["right", "His right wing"]], (v) => put("strike", v as Habits["strike"])),
      ...SLIDERS.map(({ key, name, low, high }) => {
        const range = el("input", { type: "range", min: "0", max: "100", step: "5", "aria-label": name });
        const usual = el("input", { type: "checkbox" });
        const read = el("output", {});
        const show = () => {
          usual.checked = habits[key] === undefined;
          range.disabled = usual.checked;
          range.value = String(habits[key] ?? 50);
          read.textContent = usual.checked ? "usual" : range.value;
        };
        range.addEventListener("input", () => {
          put(key, Number(range.value));
          show();
          changed();
        });
        usual.addEventListener("change", () => {
          put(key, usual.checked ? undefined : 50);
          show();
          changed();
        });
        show();
        return el("div", { class: "field" }, name.toUpperCase(), el("div", { class: "range" }, range, read), el("small", {}, `${low} ◂ ▸ ${high}`), el("label", { class: "lab-usual" }, usual, " as usual"));
      }),
    );
    drawWords();
  };

  const buttons: HTMLButtonElement[] = [];
  /** Run something slow with the buttons off and any failure shown on the page. */
  const work = async (job: () => Promise<void>) => {
    buttons.forEach((b) => (b.disabled = true));
    try {
      await job();
    } catch (err) {
      if (!signal.aborted) status.replaceChildren(el("p", { class: "council-status bad" }, `That didn't work: ${(err as Error).message}`));
    }
    buttons.forEach((b) => (b.disabled = false));
  };
  const mark = (h: Habits, what: string) => runLab("mark", { cases, habits: h, runs: RUNS }, progressBar(status, what), signal);
  const save = (h: Habits | null) => work(async () => {
    await saveGeneral({ id: g.id, habits: h && Object.keys(h).length ? h : null, training: (h && training) || null });
    rememberGeneral(g.id);
    location.reload();
  });
  const trainBtn = button("⚙ TRAIN HIM ON HIS REAL BATTLES", () => work(async () => {
    const t = await runLab("train", { cases, runs: RUNS }, progressBar(status, "TRYING OUT HABITS AND FIGHTING HIS BATTLES…"), signal);
    habits = t.habits;
    saved ??= t.before;
    now = t.after;
    const r = Math.round;
    training = { battles: cases.map((c) => c.battle.id), before: r(average(t.before, "mark")), after: r(average(t.after, "mark")), unseenBefore: t.unseen && r(t.unseen.before), unseenAfter: t.unseen && r(t.unseen.after) };
    drawTable();
    drawKnobs();
    const verdict = !Object.keys(t.habits).length
      ? "No single habit helps across all his battles, so nothing changed. His usual plan is already the best fit."
      : !t.unseen
        ? "He only has one battle here, so this copies what he did that day. Treat it as a guess about his other battles."
        : learned(t)
          ? `Worth keeping. As a test, each battle was hidden in turn while he trained on the others. His plans for the hidden battle went from ${r(t.unseen.before)} to ${r(t.unseen.after)} out of 100.`
          : `Probably not worth keeping. The habits fit the battles he trained on, but they don't carry over: with each battle hidden in turn, his plans for the hidden one went from ${r(t.unseen.before)} to ${r(t.unseen.after)} out of 100. You can still save them if you like.`;
    status.replaceChildren(el("p", { class: "lab-verdict" }, verdict));
  }));
  const testBtn = button("⚔ TEST THE HABITS BELOW", () => work(async () => {
    now = await mark(habits, "FIGHTING HIS BATTLES WITH THESE HABITS…");
    status.replaceChildren();
    drawTable();
  }));
  const saveBtn = button("✔ SAVE THESE HABITS", () => save(habits));
  const forget = button("✕ FORGET ALL HABITS", () => save(null));
  buttons.push(trainBtn, testBtn, saveBtn, forget);

  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, g.name.toUpperCase()), el("p", {}, `// ${cases.length} REAL BATTLE${cases.length > 1 ? "S" : ""} ON FILE`)),
    button("◀ HISTORY LAB", go.back),
    el("section", { class: "lab-panel" },
      el("p", { class: "lab-lead" }, g.style?.character ?? ""),
      table,
      el("p", { class: "hint" }, "He plans each battle himself, against the orders his enemy really gave. The first number compares his plan with what he really ordered. The second compares the result with history."),
      el("div", { class: "actions" }, trainBtn, testBtn, saveBtn, forget),
      status),
    el("section", { class: "lab-panel" }, el("h2", {}, "HIS HABITS"), el("p", { class: "hint" }, "Used in every battle when no AI plan is available, and told to the AI general before he plans."), knobs, words),
    coachPanel(g, cases, signal),
  );
  drawTable();
  drawKnobs();
  work(async () => {
    saved = await mark(g.habits ?? {}, "MARKING HIS BATTLES…");
    status.replaceChildren();
    drawTable();
  });
}
