import type { Company } from "../../data/companies";
import { SIDE_COLORS } from "../../render/battleScene";
import { FirefightScene } from "../../render/modern/firefightScene";
import { SQUAD_FIELDS, type FireEvent, type FireResult } from "../../sim/modern/firefight";
import type { FireField } from "../../sim/modern/ground";
import type { SquadState } from "../../sim/modern/men";
import type { Holder } from "../../sim/modern/orders";
import { el } from "../dom";
import { rollUp } from "../rollUp";
import { showFirePlans, type FirePlans } from "./plans";

const STATE: Record<SquadState, string> = {
  holding: "HOLDING", hiding: "LYING LOW", moving: "MOVING UP", bounding: "ADVANCING", firing: "FIRING", pinned: "PINNED", rushing: "RUSHING!", fallingBack: "FALLING BACK", rallying: "RALLYING", out: "OUT OF IT", riding: "RIDING",
};
const SPEEDS = [0, 1, 2, 4, 8];
/** Only the moments that matter get words on screen, and only for a few seconds. */
const CAPTIONS = new Set(["tank", "ambush", "rush", "surrender", "leader"]);
/** With a battalion only the big decisions and losses get words. */
const BIG_CAPTIONS = new Set(["reserve", "halt", "tank", "surrender"]);
const CAPTION_SECONDS = 5, CAPTION_GAP = 14;
const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/** Full-screen 3D firefight with HUD. */
export function renderFireView(root: HTMLElement, companies: [Company, Company], result: FireResult, setup: { field: FireField; holder: Holder; plans: FirePlans }, go: { back: () => void; /** Left out when the fight is part of a bigger battle and happens only once. */ again?: () => void; replan?: () => void; /** What the way out is called. */ exit?: string }) {
  const captions: FireEvent[] = [], big = !!(companies[0].parts || companies[1].parts), worth = big ? BIG_CAPTIONS : CAPTIONS;
  for (const e of result.events) if (worth.has(e.kind) && (e.kind === "reserve" || e.kind === "halt" || e.t - (captions.at(-1)?.t ?? -99) > CAPTION_GAP)) captions.push(e);
  const stage = el("div", { class: "stage" }), clock = el("span", { class: "clock" }, "0:00"), caption = el("div", { class: "moment-caption" }), endBox = el("div", { class: "end-box", hidden: "" });
  const strength = [0, 1].map((s) => el("div", { class: "fill", style: `background:${SIDE_COLORS[s]}` })), strengthText = [0, 1].map(() => el("span", {}));
  const panels = [0, 1].map(() => el("div", { class: "reg-list" }));
  let speed = 1, resume = 1, time = 0, closePlans: (() => void) | null = null;

  const button = (label: string, fn: () => void, title = "") => {
    const b = el("button", { title }, label);
    b.addEventListener("click", fn);
    return b;
  };
  const setSpeed = (s: number) => {
    speed = s;
    if (s) resume = s;
    speedBtns.forEach((b, i) => b.classList.toggle("on", SPEEDS[i] === s));
  };
  const speedBtns = SPEEDS.map((s) => button(s ? `${s}×` : "❚❚", () => setSpeed(s)));
  const replay = () => {
    time = 0;
    scene.reset();
    endBox.hidden = true;
  };
  const leave = (then: () => void) => () => {
    cleanup();
    then();
  };
  const follow = button("◎ FOLLOW", () => (scene.rig.follow ? scene.rig.setFollow(false) : scene.watch(-1)), "Camera follows the shooting. Moving it yourself (W A S D or right-drag) turns this off.");
  follow.classList.add("on");
  // The fight waits while the plans are open.
  const openPlans = () => {
    const before = speed;
    speed = 0;
    closePlans = showFirePlans(companies, setup.field, setup.holder, setup.plans, () => {
      speed = before;
      closePlans = null;
    });
  };
  // A battalion has too many squads to list at once: each company is a heading that opens when clicked.
  const groups = new Map<string, HTMLElement>(), heads: { side: 0 | 1; company: number; men: HTMLElement; bar: HTMLElement }[] = [];
  companies.forEach((c, side) => c.parts && [...c.parts.map((p, k) => ({ k: k + 1, name: `${p.letter} COMPANY`, who: p.captain.name })), { k: 0, name: "BATTALION", who: c.captain.name }].forEach(({ k, name, who }) => {
    const men = el("span", { class: "reg-men" }), fill = el("div", { class: "fill" }), head = el("div", { class: "reg-card co-head", title: "Click to follow this company and list its squads" }, el("div", { class: "reg-top" }, el("strong", {}, name), men), el("div", { class: "bar thin" }, fill), el("span", { class: "reg-state" }, who)), box = el("div", { class: "co-squads", hidden: "" });
    head.addEventListener("click", () => {
      const open = box.hidden;
      groups.forEach((g, key) => key.startsWith(String(side)) && (g.hidden = true));
      box.hidden = !open;
      scene.watchCompany(open ? (side as 0 | 1) : null, k);
    });
    panels[side].append(head, box);
    groups.set(`${side}${k}`, box);
    heads.push({ side: side as 0 | 1, company: k, men, bar: fill });
  }));
  const cards = result.squads.map((s, i) => {
    const nerve = el("div", { class: "fill" }), men = el("span", { class: "reg-men" }), state = el("span", { class: "reg-state" });
    const card = el("div", { class: "reg-card", title: "Click to follow this squad" }, el("div", { class: "reg-top" }, el("strong", {}, s.name.replace(/, [^,]+ Company$/, "").replace(/^(.+ Squad), (.+ Platoon)$/, "$2, $1").replace(" Platoon,", " Plt,")), state), el("div", { class: "bar thin" }, nerve), men);
    card.addEventListener("click", () => scene.watch(i));
    card.addEventListener("mouseenter", () => scene.setHighlight(i));
    card.addEventListener("mouseleave", () => scene.setHighlight(-1));
    if (s.kind === "tank") card.style.order = "-1"; // tanks at the top of the list, trucks at the bottom
    if (s.kind === "carrier") card.style.order = "1";
    (groups.get(`${s.side}${s.company}`) ?? panels[s.side]).append(card);
    return { card, nerve, men, state };
  });
  const bar = (s: 0 | 1) => el("div", { class: `army-bar${s ? " right" : ""}` }, el("strong", { style: `color:${SIDE_COLORS[s]}` }, companies[s].captain.name), el("div", { class: "bar" }, strength[s]), strengthText[s], el("span", { class: "plan-name", title: setup.plans[s].plan.idea }, `“${setup.plans[s].plan.name}”`));
  root.replaceChildren(el("div", { class: "battle-wrap" }, stage,
    el("div", { class: "hud-top" }, bar(0),
      el("div", { class: "hud-mid" }, clock, el("div", { class: "speed" }, ...speedBtns, button("↺", replay, "Replay from the start"), button("◀ EXIT", leave(go.back))), el("div", { class: "speed" }, follow, button("⤢ WHOLE FIELD", () => scene.overview()), button("☰ BATTLE PLANS", openPlans))),
      bar(1)),
    rollUp("BLUE SQUADS", "reg-panel left", panels[0]), rollUp("RED SQUADS", "reg-panel right", panels[1]), caption,
    el("p", { class: "hud-hint" }, "W A S D TO MOVE · Q E OR DRAG TO ROTATE · SCROLL TO ZOOM · OPEN A SQUAD LIST AND CLICK A SQUAD TO FOLLOW IT · BAR = NERVE LEFT · SPACE TO PAUSE"), endBox));
  const scene = new FirefightScene(stage, result, companies, setup.field);
  scene.rig.onFollowChange = (on) => follow.classList.toggle("on", on);
  setSpeed(1);
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== "Space" || closePlans) return;
    e.preventDefault();
    setSpeed(speed ? 0 : resume);
  };
  window.addEventListener("keydown", onKey);

  function showEnd() {
    const w = result.winner, big = (label: string, fn: () => void) => {
      const b = button(label, fn);
      b.className = "back";
      return b;
    };
    endBox.replaceChildren(el("h2", {}, "THE FIRING STOPS"),
      el("div", { class: "banner", style: w === null ? "" : `color:${SIDE_COLORS[w]}` }, w === null ? "STALEMATE" : `${companies[w].captain.name.toUpperCase()} WINS`),
      el("p", {}, `${result.ending} (${fmt(result.duration)})`),
      ...([0, 1] as const).map((s) => el("p", {}, `${companies[s].captain.name}: ${result.starting[s]} men, ${result.killed[s]} killed, ${result.wounded[s]} wounded, ${result.captured[s]} captured`)),
      el("div", { class: "actions" }, big("☰ BATTLE PLANS", openPlans), big("↺ WATCH AGAIN", replay), go.again ? big("⚔ SAME PLANS, NEW LUCK", leave(go.again)) : null, go.replan ? big("✎ NEW PLANS", leave(go.replan)) : null, big(go.exit ?? "◀ CHOOSE UNITS", leave(go.back))));
    endBox.hidden = false;
  }
  function hud() {
    clock.textContent = fmt(time);
    const left = [0, 0];
    scene.frames.forEach((f, i) => {
      const c = cards[i], s = result.squads[i];
      left[s.side] += f.ok;
      const nerve = Math.max(0, Math.min(100, (f.nerve / result.squadSnaps[0][i * SQUAD_FIELDS + 1]) * 100));
      c.nerve.style.width = `${nerve}%`;
      c.nerve.style.background = nerve > 65 ? "var(--green)" : nerve > 35 ? "var(--amber)" : "var(--red)";
      c.men.textContent = `${f.ok} / ${s.start}`;
      c.state.textContent = STATE[f.state];
      c.card.className = `reg-card fs-${f.state}`;
    });
    for (const h of heads) {
      const mine = result.squads.flatMap((s, i) => (s.side === h.side && s.company === h.company ? [i] : [])), start = mine.reduce((n, i) => n + result.squads[i].start, 0), ok = mine.reduce((n, i) => n + (scene.frames[i].state === "out" ? 0 : scene.frames[i].ok), 0);
      h.men.textContent = `${ok} / ${start}`;
      h.bar.style.width = `${(ok / (start || 1)) * 100}%`;
      h.bar.style.background = SIDE_COLORS[h.side];
    }
    [0, 1].forEach((s) => {
      strength[s].style.width = `${(left[s] / result.starting[s]) * 100}%`;
      strengthText[s].textContent = `${left[s]} / ${result.starting[s]}`;
    });
    const say = [...captions].reverse().find((e) => time >= e.t && time < e.t + CAPTION_SECONDS * Math.max(1, speed));
    if (say) caption.textContent = say.text;
    caption.classList.toggle("show", !!say);
  }
  let last = performance.now(), hudAt = 0, frameId = requestAnimationFrame(frame);
  function frame(now: number) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)), ended = time >= result.duration;
    last = now;
    time = Math.min(result.duration, time + dt * speed);
    scene.render(time);
    if (now - hudAt > 150) {
      hudAt = now;
      hud();
    }
    if (!ended && time >= result.duration) {
      hud();
      showEnd();
    }
    frameId = requestAnimationFrame(frame);
  }
  function cleanup() {
    cancelAnimationFrame(frameId);
    window.removeEventListener("keydown", onKey);
    closePlans?.();
    scene.dispose();
  }
}
