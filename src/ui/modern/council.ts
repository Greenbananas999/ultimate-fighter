/**
 * The briefing before a firefight: each captain looks at the ground and makes his plan while his thoughts appear.
 * With AI set up the thoughts and the plan are really his; otherwise the built-in ones stand in.
 */
import { strength, type Company } from "../../data/companies";
import { SIDE_COLORS } from "../../render/battleScene";
import { readPlan, readThoughts } from "../../sim/brief";
import { battalionPlan, parseBattalionPlan } from "../../sim/modern/battalion";
import { localWords } from "../../sim/modern/places";
import { captainThoughts } from "../../sim/modern/captain";
import { standardPlan } from "../../sim/modern/firefight";
import type { FireField } from "../../sim/modern/ground";
import { parseFirePlan, stanceOf, type FirePlan, type Holder } from "../../sim/modern/orders";
import { aiEnabled, askGeneral } from "../ai";
import { el } from "../dom";
import { captainBrief } from "./brief";
import { fieldOnMap, fireMap } from "./map";
import { showFirePlans, type FirePlans } from "./plans";

const SHOW_MS = 9_000, SKIP_AFTER_MS = 4_000, THOUGHT_MS = 2_400, KEEP = 5;
const HEADLINES = ["PATROLS CRAWL OUT", "MAP SPREAD ON THE GROUND", "CHECKING AMMUNITION", "WALKING THE GROUND", "WHISTLES AT THE READY"];

export function briefCaptains(root: HTMLElement, companies: [Company, Company], field: FireField, holder: Holder, go: { back: () => void; ready: (plans: FirePlans) => void; /** What the way back is called. */ exit?: string }) {
  const stop = new AbortController(), start = performance.now();
  const headline = el("p", { class: "flavor" }, HEADLINES[0] + "…"), back = el("button", { class: "back" }, go.exit ?? "◀ COMPANY SELECT");
  const skip = el("button", { class: "mode run big", hidden: "" }, el("strong", {}, "ENOUGH TALK. GIVE THE ORDERS"));
  const fightBtn = el("button", { class: "mode run big" }, el("strong", {}, "⚔ START THE FIREFIGHT")), plansBtn = el("button", { class: "mode big" }, el("strong", {}, "SHOW BATTLE PLANS"));
  const ready = el("div", { class: "council-ready", hidden: "" }, plansBtn, fightBtn);
  const posts = ([0, 1] as const).map((s) => new Post(companies, s, field, holder));
  root.replaceChildren(el("section", { class: "council" }, back, el("h1", {}, "WAR COUNCIL"),
    el("p", { class: "meta" }, `THE GROUND: ${field.name.toUpperCase()} · ${holder === "nobody" ? "BOTH SIDES ATTACK" : `${companies[holder].captain.name.toUpperCase()} IS DUG IN`}`),
    el("div", { class: "council-row" }, posts[0].box, el("div", { class: "council-map" }, fireMap(field, fieldOnMap(field)), el("div", { class: "council-sweep" })), posts[1].box), headline, skip, ready));

  let over = false, beat = 0;
  const finish = () => {
    if (over) return false;
    over = true;
    clearInterval(tick);
    stop.abort();
    return true;
  };
  const seal = () => {
    if (!finish()) return;
    const plans: FirePlans = [posts[0].seal(), posts[1].seal()];
    headline.textContent = "THE ORDERS ARE GIVEN";
    skip.hidden = true;
    ready.hidden = false;
    fightBtn.addEventListener("click", () => go.ready(plans));
    plansBtn.addEventListener("click", () => showFirePlans(companies, field, holder, plans));
  };
  back.addEventListener("click", () => {
    finish();
    go.back();
  });
  skip.addEventListener("click", seal);
  const tick = setInterval(() => {
    const passed = performance.now() - start;
    posts[beat++ % 2].think();
    headline.textContent = HEADLINES[Math.floor(beat / 4) % HEADLINES.length] + "…";
    skip.hidden = passed < SKIP_AFTER_MS;
    if (passed > SHOW_MS && posts.every((p) => p.done)) seal();
  }, THOUGHT_MS / 2);
  aiEnabled().then((on) => posts.forEach((p) => (on && !over ? p.ask(stop.signal) : p.settle())));
}

/** One captain's side of the screen. */
class Post {
  readonly box: HTMLElement;
  private list = el("div", { class: "thoughts" });
  private status = el("p", { class: "council-status" }, "THINKING…");
  private idle: string[];
  private real: string[] = [];
  private shown = 0;
  private settled = false;
  private made: FirePlan | null = null;
  private trouble = "";
  private me: Company;

  constructor(private companies: [Company, Company], private side: 0 | 1, private field: FireField, private holder: Holder) {
    this.me = companies[side];
    this.idle = captainThoughts(this.me, stanceOf(side, holder)).map((t) => localWords(t, field));
    this.box = el("div", { class: "tent", style: `--side:${SIDE_COLORS[side]}` }, el("h2", {}, this.me.captain.name), el("p", { class: "meta" }, `${this.me.name} · ${strength(this.me)} men`), this.list, this.status);
  }
  get done() {
    return this.settled && this.shown >= Math.min(this.real.length, 6);
  }
  async ask(signal: AbortSignal) {
    try {
      const reply = await askGeneral(captainBrief(this.companies, this.side, this.field, this.holder), (sofar) => {
        this.real = readThoughts(sofar);
        if (sofar.includes("```")) this.status.textContent = "WRITING THE ORDERS…";
      }, signal, this.me.parts ? "colonel" : "captain");
      const raw = readPlan(reply), big = this.me.parts ? parseBattalionPlan(raw, this.me) : null, { plan, problem } = big ? { plan: big.plan && battalionPlan(this.me, this.side, stanceOf(this.side, this.holder), this.field, big.plan), problem: big.problem } : parseFirePlan(raw, this.me);
      if (!plan) throw new Error(`the plan couldn't be read (${problem})`);
      this.made = plan;
      this.settle();
    } catch (err) {
      if (signal.aborted) return;
      console.warn(`AI captain ${this.me.captain.name}:`, err);
      this.settle(`NO AI PLAN: ${err instanceof Error ? err.message : err} USING HIS BUILT-IN PLAN.`);
    }
  }
  settle(note = "") {
    this.settled = true;
    this.trouble = note;
    this.status.textContent = note || "PLAN READY";
    this.status.classList.toggle("bad", !!note);
  }
  /** Voice the next thought: his own if there is one, otherwise a stock one while we wait. */
  think() {
    const own = this.real[this.shown], line = own ?? (this.real.length ? undefined : this.idle.shift());
    if (own) this.shown++;
    if (!line) return;
    this.list.append(el("p", {}, `“${line}”`));
    while (this.list.children.length > KEEP) this.list.firstElementChild!.remove();
  }
  seal() {
    const plan = this.made ?? standardPlan(this.me, this.side, this.holder, this.field), ai = !!this.made;
    this.status.classList.remove("bad");
    this.status.textContent = `✔ ${plan.name.toUpperCase()}${ai ? "" : " (BUILT-IN PLAN)"}${this.trouble ? ` · ${this.trouble}` : ""}`;
    this.box.classList.add("sealed");
    return { plan, ai };
  }
}
