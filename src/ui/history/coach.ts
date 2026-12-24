/**
 * Coaching the AI general. He plans all his real battles blind (see blind.ts), a coach compares that with what he
 * really ordered and writes lessons, and he plans them all again. The lessons are only kept if the plans got better.
 */
import type { General } from "../../data/schemas";
import { blindBriefing } from "../../sim/blind";
import { readPlan } from "../../sim/brief";
import { coachBrief, readLessons, type Attempt } from "../../sim/coach";
import { likeness, withGeneral } from "../../sim/lab";
import { parsePlan } from "../../sim/plan";
import type { Case } from "../../sim/train";
import { aiEnabled, askCoach, askGeneral, saveGeneral } from "../ai";
import { showPlans } from "../battle/plans";
import { el } from "../dom";
import { button, progressBar, realPlans } from "./battle";
import { rememberGeneral } from "./flow";

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length);
const mark = (a: Attempt) => likeness(a.battle, a.side, a.plan).mark;

/** One blind plan for each battle, two at a time. */
async function planAll(cases: Case[], lessons: string[] | undefined, onDone: () => void, signal: AbortSignal): Promise<Attempt[]> {
  const out: Attempt[] = [], queue = cases.map((c, i) => ({ c, i }));
  const one = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { c, i } = next, b = withGeneral(c.battle, c.side, { lessons });
      const reply = await askGeneral(blindBriefing(b, c.side), () => {}, signal);
      const { plan, problem } = parsePlan(readPlan(reply), b.armies[c.side]);
      if (!plan) throw new Error(`his plan for ${c.battle.name} couldn't be read (${problem})`);
      out[i] = { ...c, plan };
      onDone();
    }
  };
  await Promise.all([one(), one()]);
  return out;
}

export function coachPanel(g: General, cases: Case[], signal: AbortSignal): HTMLElement {
  const out = el("div", { class: "lab-out" }), list = el("ul", { class: "lab-facts" });
  const drawLessons = (lessons: string[] | undefined) => list.replaceChildren(...(lessons?.length ? lessons : ["No lessons yet."]).map((l) => el("li", {}, l)));
  const store = async (lessons: string[] | null) => {
    try {
      await saveGeneral({ id: g.id, lessons });
      rememberGeneral(g.id);
      location.reload();
    } catch (err) {
      out.append(el("p", { class: "council-status bad" }, `Not saved: ${(err as Error).message}`));
    }
  };
  const calls = cases.length * 2 + 1;
  const start = button("🎓 COACH THE AI GENERAL", async () => {
    start.disabled = true;
    let done = 0;
    const move = progressBar(out, "HE PLANS HIS OLD BATTLES WITHOUT KNOWING WHICH THEY ARE. THE COACH TAKES NOTES…");
    const step = () => move(++done / calls);
    try {
      const before = await planAll(cases, g.lessons, step, signal);
      const lessons = readLessons(await askCoach(coachBrief(g, before), signal));
      if (!lessons.length) throw new Error("the coach's lessons couldn't be read");
      step();
      const after = await planAll(cases, lessons, step, signal);
      const was = mean(before.map(mark)), is = mean(after.map(mark)), better = is > was;
      drawLessons(lessons);
      const compare = (a: Attempt) => showPlans(a.battle.armies, a.battle.field, a.side ? [realPlans(a.battle)[0], { plan: a.plan, from: "ai" }] : [{ plan: a.plan, from: "ai" }, realPlans(a.battle)[1]]);
      out.replaceChildren(
        el("p", { class: "lab-verdict" }, `His AI plans went from ${Math.round(was)} to ${Math.round(is)} out of 100 for likeness to the real man. ${better ? "These lessons help." : "These lessons don't help, so it's best to leave them."}`),
        el("div", { class: "lab-scroll" }, el("table", { class: "lab-table" },
          el("thead", {}, el("tr", {}, ...["Battle", "Before", "After"].map((h) => el("th", { scope: "col" }, h)))),
          el("tbody", {}, ...before.map((a, i) => el("tr", {}, el("th", { scope: "row" }, a.battle.name),
            ...[a, after[i]].map((x) => el("td", {}, button(`${Math.round(mark(x))} · SEE PLAN`, () => compare(x), "lab-link")))))))),
        el("div", { class: "actions" }, button(better ? "✔ SAVE THESE LESSONS" : "SAVE THEM ANYWAY", () => store(lessons)), button("✕ DROP THEM", () => {
          drawLessons(g.lessons);
          out.replaceChildren();
        })));
    } catch (err) {
      if (!signal.aborted) out.replaceChildren(el("p", { class: "council-status bad" }, `Coaching stopped: ${(err as Error).message}`));
    }
    start.disabled = false;
  });
  const off = el("p", { class: "hint", hidden: "" }, "Coaching needs Claude Code installed and `npm run dev` running.");
  start.disabled = true;
  aiEnabled().then((on) => {
    start.disabled = !on;
    off.hidden = on;
  });
  const forget = g.lessons?.length ? button("✕ FORGET THE LESSONS", () => store(null)) : null;
  drawLessons(g.lessons);
  return el("section", { class: "lab-panel" },
    el("h2", {}, "AI COACH"),
    el("p", { class: "hint" }, `This trains the AI general himself. He plans each battle blind, a coach compares it with what he really ordered and writes a few lessons, then he tries again. It makes ${calls} AI requests, so give it several minutes.`),
    list, el("div", { class: "actions" }, start, forget), off, out);
}
