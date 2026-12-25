/**
 * War council: the "loading screen" before a battle. Each general studies the field and makes his plan
 * while his passing thoughts appear on screen. With AI set up the thoughts are his real ones, live;
 * until they arrive (or without AI) built-in ones fill in, and a built-in plan stands ready.
 * Once both plans are sealed the player can look at them before giving the word.
 */
import type { HistoricalBattle } from "../../data/history";
import type { Army } from "../../data/schemas";
import { blindBriefing } from "../../sim/blind";
import { briefing, readPlan, readThoughts } from "../../sim/brief";
import { builtInPlan, idleThoughts } from "../../sim/doctrine";
import type { Field } from "../../sim/field";
import { compilePlan, parsePlan, type BattlePlan } from "../../sim/plan";
import { clockTime, WEATHER_NAMES } from "../../sim/weather";
import { formationFor } from "../../sim/formation";
import { SIDE_COLORS } from "../../render/battleScene";
import { aiEnabled, askGeneral } from "../ai";
import { el } from "../dom";
import { blockOnMap, groundOnMap, mapSvg, namesOnMap } from "./map";
import { showPlans } from "./plans";

export interface GeneralPlan { plan: BattlePlan; /** Written by the AI, taken from history, or his built-in standing orders? */ from: "ai" | "history" | "standing" }
/** Shown under a plan that the AI didn't write. */
export const PLAN_SOURCE = { ai: "", history: "His real orders, as the sources tell it", standing: "Standing orders, not an AI plan" };
export type Plans = [GeneralPlan, GeneralPlan];

/** The show lasts at least this long, even when the plans are instant. */
const SHOW_MS = 10_000;
/** The "start now" button appears after this. */
const SKIP_AFTER_MS = 6_000;
/** Each general has a new thought about this often. */
const THOUGHT_MS = 2_400;
const KEEP = 5;
const HEADLINES = ["SCOUTS RIDE OUT", "MAPS ON THE TABLE", "COUNTING CAMPFIRES", "READING THE GROUND", "ARGUING WITH THE OFFICERS", "SENDING FOR THE CAPTAINS"];

export function holdCouncil(root: HTMLElement, armies: [Army, Army], field: Field, go: { back: () => void; ready: (plans: Plans) => void }, history?: HistoricalBattle) {
  const stop = new AbortController();
  const start = performance.now();
  const headline = el("p", { class: "flavor" }, HEADLINES[0] + "…");
  const skip = el("button", { class: "mode run big", hidden: "" }, el("strong", {}, "ENOUGH TALK. SEAL THE PLANS"));
  const fightBtn = el("button", { class: "mode run big" }, el("strong", {}, "⚔ START THE BATTLE"));
  const plansBtn = el("button", { class: "mode big" }, el("strong", {}, "SHOW BATTLE PLANS"));
  const ready = el("div", { class: "council-ready", hidden: "" }, plansBtn, fightBtn);
  const back = el("button", { class: "back" }, history ? "◀ HISTORY LAB" : "◀ ARMY SELECT");
  const tents = ([0, 1] as const).map((side) => new Tent(armies, side, field, history));

  root.replaceChildren(
    el("section", { class: "council" },
      back,
      el("h1", {}, "WAR COUNCIL"),
      el("p", { class: "meta" }, `THE GROUND: ${field.name.toUpperCase()}${field.sky ? ` · ${WEATHER_NAMES[field.sky.weather].toUpperCase()} · ${clockTime(field.sky.start)}` : ""}`),
      el("div", { class: "council-row" }, tents[0].box, el("div", { class: "council-map" }, drawMap(armies, field), el("div", { class: "council-sweep" })), tents[1].box),
      headline,
      skip,
      ready),
  );

  let over = false;
  const finish = (go2: () => void) => {
    if (over) return;
    over = true;
    clearInterval(tick);
    stop.abort();
    go2();
  };
  const seal = () => finish(() => {
    tents.forEach((t) => t.seal());
    headline.textContent = "THE PLANS ARE SEALED";
    const plans: Plans = [tents[0].result(), tents[1].result()];
    skip.hidden = true;
    ready.hidden = false;
    fightBtn.addEventListener("click", () => go.ready(plans));
    plansBtn.addEventListener("click", () => showPlans(armies, field, plans));
  });
  back.addEventListener("click", () => (over ? go.back() : finish(go.back)));
  skip.addEventListener("click", seal);

  let beat = 0;
  const tick = setInterval(() => {
    const passed = performance.now() - start;
    // The two generals take turns, so the eye can follow.
    tents[beat % 2].think();
    beat++;
    headline.textContent = HEADLINES[Math.floor(beat / 4) % HEADLINES.length] + "…";
    skip.hidden = passed < SKIP_AFTER_MS || tents.every((t) => t.settled);
    if (passed > SHOW_MS && tents.every((t) => t.settled && t.saidEnough)) seal();
  }, THOUGHT_MS / 2);
  tents[0].think();

  aiEnabled().then((on) => tents.forEach((t) => (on && !over ? t.ask(stop.signal) : t.settle())));
}

/** One general's side of the screen. */
class Tent {
  readonly box: HTMLElement;
  settled = false;
  private list = el("div", { class: "thoughts" });
  private status = el("p", { class: "council-status" }, "THINKING…");
  private idle: string[];
  private real: string[] = [];
  private shownReal = 0;
  private made: BattlePlan | null = null;
  private army: Army;
  private trouble = "";

  constructor(private armies: [Army, Army], private side: 0 | 1, private field: Field, private history?: HistoricalBattle) {
    this.army = armies[side];
    this.idle = idleThoughts(this.army, armies[side ? 0 : 1], side, field);
    const men = this.army.regiments.reduce((s, r) => s + r.count, 0);
    this.box = el("div", { class: "tent", style: `--side:${SIDE_COLORS[side]}` },
      el("h2", {}, this.army.general.name),
      el("p", { class: "meta" }, `${this.army.era} · ${men.toLocaleString()} men`),
      this.list, this.status);
  }

  /** Has he voiced most of what he wrote? */
  get saidEnough() {
    return this.shownReal >= Math.min(this.real.length, 6);
  }

  async ask(signal: AbortSignal) {
    try {
      const reply = await askGeneral(this.history ? blindBriefing(this.history, this.side) : briefing(this.armies, this.side, this.field), (sofar) => {
        this.real = readThoughts(sofar);
        if (sofar.includes("```")) this.status.textContent = "WRITING THE ORDERS…";
      }, signal);
      const { plan, problem } = parsePlan(readPlan(reply), this.army);
      if (!plan) throw new Error(`the plan couldn't be read (${problem})`);
      this.made = plan;
      this.settle();
    } catch (err) {
      if (signal.aborted) return;
      console.warn(`AI general ${this.army.general.name}:`, err);
      this.settle(`NO AI PLAN: ${err instanceof Error ? err.message : err} USING HIS STANDING ORDERS.`);
    }
  }
  settle(note?: string) {
    this.settled = true;
    this.trouble = note ?? "";
    this.status.textContent = note ?? "PLAN READY";
    this.status.classList.toggle("bad", !!note);
  }

  /** Voice the next thought: his own if there is one, otherwise a stock one while we wait. */
  think() {
    const own = this.real[this.shownReal];
    const line = own ?? (this.real.length || (this.settled && this.made) ? undefined : this.idle.shift());
    if (own) this.shownReal++;
    if (!line) return;
    this.list.append(el("p", {}, `“${line}”`));
    while (this.list.children.length > KEEP) this.list.firstElementChild!.remove();
  }

  result(): GeneralPlan {
    return this.made ? { plan: this.made, from: "ai" } : { plan: builtInPlan(this.army, this.side, this.field, this.armies[this.side ? 0 : 1]), from: "standing" };
  }
  seal() {
    const { plan, from } = this.result();
    this.status.classList.remove("bad");
    this.status.textContent = `✔ ${plan.name.toUpperCase()}${from === "ai" ? "" : " (STANDING ORDERS)"}${this.trouble ? ` · ${this.trouble}` : ""}`;
    this.box.classList.add("sealed");
  }
}

/** The map on the table: rough camps only, a plain line of blocks, so no plans are given away. */
function drawMap(armies: [Army, Army], field: Field): SVGSVGElement {
  const camps = armies.map((army, side) => {
    const all = { name: "", idea: "", posture: "attack" as const, orders: [{ units: army.regiments.map((_, i) => i + 1), right: 0, forward: -300, steps: [{ when: "start" as const, do: "hold" as const }] }] };
    return compilePlan(all, army, side as 0 | 1).map((o, i) => blockOnMap(o, formationFor(army.regiments[i]), SIDE_COLORS[side])).join("");
  });
  return mapSvg(groundOnMap(field) + camps.join("") + namesOnMap(field));
}
