/**
 * War council: the "loading screen" before a battle. Each general studies the field and makes his plan
 * while his passing thoughts appear on screen. With AI set up the thoughts are his real ones, live;
 * until they arrive (or without AI) built-in ones fill in, and a built-in plan stands ready.
 */
import type { Army } from "../../data/schemas";
import { briefing, readPlan, readThoughts } from "../../sim/brief";
import { builtInPlan, idleThoughts } from "../../sim/doctrine";
import { riverLine, type Field } from "../../sim/field";
import { compilePlan, parsePlan, type BattlePlan } from "../../sim/plan";
import { formationFor } from "../../sim/formation";
import { FIELD_HALF_DEPTH, FIELD_HALF_WIDTH } from "../../sim/balance";
import { SIDE_COLORS } from "../../render/battleScene";
import { aiEnabled, askGeneral } from "../ai";
import { el } from "../dom";

export interface GeneralPlan { plan: BattlePlan; /** Written by the AI, or the built-in one? */ ai: boolean }
export type Plans = [GeneralPlan, GeneralPlan];

/** The show lasts at least this long, even when the plans are instant. */
const SHOW_MS = 10_000;
/** The "start now" button appears after this. */
const SKIP_AFTER_MS = 6_000;
/** Each general has a new thought about this often. */
const THOUGHT_MS = 2_400;
const SEALED_MS = 1_600;
const KEEP = 5;
const HEADLINES = ["SCOUTS RIDE OUT", "MAPS ON THE TABLE", "COUNTING CAMPFIRES", "READING THE GROUND", "ARGUING WITH THE OFFICERS", "SENDING FOR THE CAPTAINS"];

export function holdCouncil(root: HTMLElement, armies: [Army, Army], field: Field, go: { back: () => void; ready: (plans: Plans) => void }) {
  const stop = new AbortController();
  const start = performance.now();
  const headline = el("p", { class: "flavor" }, HEADLINES[0] + "…");
  const skip = el("button", { class: "mode run big", hidden: "" }, el("strong", {}, "⚔ SOUND THE HORNS NOW"));
  const back = el("button", { class: "back" }, "◀ ARMY SELECT");
  const tents = ([0, 1] as const).map((side) => new Tent(armies, side, field));

  root.replaceChildren(
    el("section", { class: "council" },
      back,
      el("h1", {}, "WAR COUNCIL"),
      el("p", { class: "meta" }, `THE GROUND: ${field.name.toUpperCase()}`),
      el("div", { class: "council-row" }, tents[0].box, el("div", { class: "council-map" }, drawMap(armies, field), el("div", { class: "council-sweep" })), tents[1].box),
      headline,
      skip),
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
    skip.hidden = back.hidden = true;
    setTimeout(() => go.ready([tents[0].result(), tents[1].result()]), SEALED_MS);
  });
  back.addEventListener("click", () => finish(go.back));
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

  constructor(private armies: [Army, Army], private side: 0 | 1, private field: Field) {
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
      const reply = await askGeneral(briefing(this.armies, this.side, this.field), (sofar) => {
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
    return this.made ? { plan: this.made, ai: true } : { plan: builtInPlan(this.army, this.side, this.field), ai: false };
  }
  seal() {
    const { plan, ai } = this.result();
    this.status.classList.remove("bad");
    this.status.textContent = `✔ ${plan.name.toUpperCase()}${ai ? "" : " (STANDING ORDERS)"}`;
    this.box.classList.add("sealed");
  }
}

/** The map on the table: blue on the left, red on the right, no plans given away. */
function drawMap(armies: [Army, Army], field: Field): SVGSVGElement {
  const W = FIELD_HALF_DEPTH, H = FIELD_HALF_WIDTH, parts: string[] = [];
  for (const f of field.features) {
    // On this map across = the field's z, down = the field's -x.
    if (f.kind === "hill") for (const k of [1, 0.7, 0.4]) parts.push(`<circle class="m-hill" cx="${f.z}" cy="${-f.x}" r="${f.r * k}"/>`);
    else if (f.kind === "wood") parts.push(`<circle class="m-wood" cx="${f.z}" cy="${-f.x}" r="${f.r}"/>`);
    else {
      const half = f.run === "across" ? H : W, pts: string[] = [];
      for (let a = -half; a <= half; a += 25) pts.push(f.run === "across" ? `${riverLine(f, a)},${-a}` : `${a},${-riverLine(f, a)}`);
      parts.push(`<polyline class="m-river" stroke-width="${f.width}" points="${pts.join(" ")}"/>`);
      for (const q of f.fords) {
        const [x, y] = f.run === "across" ? [riverLine(f, q), -q] : [q, -riverLine(f, q)];
        parts.push(`<circle class="m-ford" cx="${x}" cy="${y}" r="16"/>`);
      }
    }
  }
  armies.forEach((army, side) => {
    // Rough camps only: a plain line of blocks, not the real deployment.
    const all = { name: "", idea: "", posture: "attack" as const, orders: [{ units: army.regiments.map((_, i) => i + 1), right: 0, forward: -300, steps: [{ when: "start" as const, do: "hold" as const }] }] };
    compilePlan(all, army, side as 0 | 1).forEach((o, i) => {
      const s = formationFor(army.regiments[i]);
      parts.push(`<rect x="${o.z - 9}" y="${-o.x - s.width / 2}" width="18" height="${s.width}" fill="${SIDE_COLORS[side]}"/>`);
    });
  });
  for (const f of field.features) {
    const [x, y] = f.kind === "river" ? (f.run === "across" ? [riverLine(f, 0) + 24, -20] : [-W + 20, -riverLine(f, -W) - 30]) : [f.z - 60, -f.x];
    parts.push(`<text x="${x}" y="${y}">${f.name.toUpperCase()}</text>`);
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `${-W} ${-H} ${W * 2} ${H * 2}`);
  svg.innerHTML = parts.join("");
  return svg;
}
