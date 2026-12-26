import type { HistoricalBattle } from "../../data/history";
import type { Army } from "../../data/schemas";
import { simulateBattle, type BattleResult, type RegState } from "../../sim/battle";
import { battleEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { BattleScene, regimentAt, SIDE_COLORS } from "../../render/battleScene";
import { AMMO_LOW, BATTLE_TICK } from "../../sim/balance";
import type { Field } from "../../sim/field";
import { clockTime, hourAt, WEATHER_NAMES } from "../../sim/weather";
import { el } from "../dom";
import { rollUp } from "../rollUp";
import { PLAN_SOURCE, type Plans } from "./council";
import { showPlans } from "./plans";
import { compareOne } from "../history/compare";

const STATE_LABEL: Record<RegState, string> = {
  idle: "HOLDING", moving: "ADVANCING", charging: "CHARGING!", engaged: "ENGAGED", shooting: "SHOOTING",
  routing: "ROUTING", destroyed: "DESTROYED", fled: "FLED", square: "IN SQUARE",
  withdrawing: "WITHDRAWING", withdrawn: "GOT AWAY", rallying: "FORMING UP AGAIN", looting: "LOOTING THE CAMP",
};
const SPEEDS = [0, 1, 2, 4, 8, 16];
const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/** Full-screen 3D battle with HUD. Returns a cleanup function. */
export function renderBattleView(root: HTMLElement, a: Army, b: Army, setup: { field: Field; plans: Plans; history?: HistoricalBattle }, go: { back: () => void; again: () => void; replan: () => void }) {
  const seed = (Math.random() * 2 ** 32) >>> 0;
  const result: BattleResult = simulateBattle(a, b, seed, true, { field: setup.field, plans: [setup.plans[0].plan, setup.plans[1].plan] });
  writeDown(() => battleEntry([a, b], result, setup.field, setup.plans, setup.history));
  const armies = [a, b];
  const endTime = (result.snapshots.length - 1) * BATTLE_TICK;

  const stage = el("div", { class: "stage" });
  const clock = el("span", { class: "clock" }, "0:00");
  const sky = setup.field.sky;
  const day = el("span", { class: "day-clock" });
  const strength = [0, 1].map((s) => el("div", { class: "fill", style: `background:${SIDE_COLORS[s]}` }));
  const strengthText = [0, 1].map(() => el("span", {}));
  const panels = [0, 1].map(() => el("div", { class: "reg-list" }));
  const endBox = el("div", { class: "end-box", hidden: "" });
  const caption = el("div", { class: "moment-caption" });
  let speed = 1;
  let time = 0;

  const speedBtns = SPEEDS.map((s) => {
    const btn = el("button", { class: s === 1 ? "on" : "" }, s === 0 ? "❚❚" : `${s}×`);
    btn.addEventListener("click", () => {
      speed = s;
      speedBtns.forEach((x) => x.classList.toggle("on", x === btn));
    });
    return btn;
  });
  const restart = el("button", {}, "↺");
  restart.title = "Replay from the start";
  restart.addEventListener("click", () => {
    time = 0;
    scene.reset();
    endBox.hidden = true;
  });
  // Camera buttons: follow the fighting, slow-motion highlights, and a pull-back to see everything.
  const followBtn = el("button", { class: "on" }, "◎ FOLLOW");
  followBtn.title = "Camera follows the fighting. Moving it yourself (W A S D or right-drag) turns this off.";
  followBtn.addEventListener("click", () => {
    if (scene.rig.follow) scene.rig.setFollow(false);
    else scene.watch(-1);
  });
  const cineBtn = el("button", { class: "on" }, "★ HIGHLIGHTS");
  cineBtn.title = "Slow motion and close-ups on the big moments (at 1× and 2× speed).";
  cineBtn.addEventListener("click", () => {
    scene.cinematic = !scene.cinematic;
    cineBtn.classList.toggle("on", scene.cinematic);
  });
  const wideBtn = el("button", {}, "⤢ WHOLE FIELD");
  wideBtn.addEventListener("click", () => scene.overview());
  // The battle waits while the plans are open.
  let closePlans: (() => void) | null = null;
  const plansBtn = el("button", {}, "☰ BATTLE PLANS");
  plansBtn.addEventListener("click", () => {
    const before = speed;
    speed = 0;
    closePlans = showPlans([a, b], setup.field, setup.plans, () => {
      speed = before;
      closePlans = null;
    });
  });
  const backBtn = el("button", {}, "◀ EXIT");
  backBtn.addEventListener("click", () => {
    cleanup();
    go.back();
  });

  // Regiment cards (one per regiment, updated each frame).
  const records = [...a.regiments, ...b.regiments].map((r) => r.combat?.record);
  const cards = result.regiments.map((r, i) => {
    const morale = el("div", { class: "fill" });
    const wind = el("div", { class: "fill wind" });
    const men = el("span", { class: "reg-men" });
    const state = el("span", { class: "reg-state" });
    const card = el("div", { class: "reg-card", title: `Click to follow this regiment\nWalk ${r.speed.toFixed(1)} m/s · turning ${r.formation.turning} · flexibility ${r.formation.flexibility} · cohesion ${r.formation.cohesion}\nStamina ${r.combat.stamina} · aggression ${r.combat.aggression} · relief ${r.combat.relief} · grit ${r.combat.grit}${records[i] ? `\n${records[i]}` : ""}` }, el("div", { class: "reg-top" }, el("strong", {}, `${r.isGeneral ? "★ " : ""}${r.name}`), state), el("div", { class: "bar thin" }, morale), el("div", { class: "bar thin wind-bar" }, wind), men);
    panels[r.side].append(card);
    return { card, morale, wind, men, state };
  });
  cards.forEach((c, i) => {
    c.card.addEventListener("click", () => scene.watch(i));
    c.card.addEventListener("mouseenter", () => scene.setHighlight(i));
    c.card.addEventListener("mouseleave", () => scene.setHighlight(-1));
  });

  root.replaceChildren(
    el(
      "div",
      { class: "battle-wrap" },
      stage,
      el(
        "div",
        { class: "hud-top" },
        el("div", { class: "army-bar" }, el("strong", { style: `color:${SIDE_COLORS[0]}` }, a.general.name), el("div", { class: "bar" }, strength[0]), strengthText[0], planName(0)),
        el("div", { class: "hud-mid" }, clock, day, el("div", { class: "speed" }, ...speedBtns, restart, backBtn), el("div", { class: "speed" }, followBtn, cineBtn, wideBtn, plansBtn)),
        el("div", { class: "army-bar right" }, el("strong", { style: `color:${SIDE_COLORS[1]}` }, b.general.name), el("div", { class: "bar" }, strength[1]), strengthText[1], planName(1)),
      ),
      rollUp("BLUE UNITS", "reg-panel left", panels[0]),
      rollUp("RED UNITS", "reg-panel right", panels[1]),
      caption,
      el("p", { class: "hud-hint" }, "W A S D TO MOVE · Q E OR DRAG TO ROTATE · SCROLL TO ZOOM · OPEN A UNIT LIST AND CLICK A REGIMENT TO FOLLOW IT · TOP BAR = MORALE, BLUE BAR = ENERGY LEFT · SPACE TO PAUSE"),
      endBox,
    ),
  );

  const scene = new BattleScene(stage, result, setup.field, [a, b]);
  scene.rig.onFollowChange = (on) => followBtn.classList.toggle("on", on);
  // Space pauses and un-pauses.
  let resumeSpeed = 1;
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== "Space" || closePlans) return;
    e.preventDefault();
    if (speed > 0) resumeSpeed = speed;
    speedBtns[SPEEDS.indexOf(speed > 0 ? 0 : resumeSpeed)].click();
  };
  window.addEventListener("keydown", onKey);
  let last = performance.now();
  let frameId = 0;
  let fpsFrames = 0, fpsT = last, renderMs = 0;
  const fpsEl = el("span", { class: "fps" });
  root.querySelector(".hud-mid")!.append(fpsEl);

  function planName(side: 0 | 1) {
    const { plan } = setup.plans[side];
    return el("span", { class: "plan-name", title: plan.idea }, `“${plan.name}”`);
  }
  function planCard(side: 0 | 1) {
    const { plan, from } = setup.plans[side];
    return el("div", {}, el("strong", { style: `color:${SIDE_COLORS[side]}` }, `${armies[side].general.name}: “${plan.name}”`), el("p", {}, plan.idea), from === "ai" ? null : el("p", { class: "meta" }, PLAN_SOURCE[from]));
  }

  function howItEnded(): string {
    const name = (s: number) => armies[s].general.name;
    switch (result.ending) {
      case "broken": return result.winner === null ? "Both armies fell apart." : `${name(1 - result.winner)}'s army broke and ran.`;
      case "withdrew": return result.winner === null ? `${name(result.left!)} marched off in good order, and nobody can claim the day.` : `${name(result.left!)} pulled his army off the field. ${name(result.winner)} holds the ground.`;
      case "both left": return "Both armies had had enough and left the field.";
      case "nightfall": return "Night fell with both armies still standing.";
      case "time": return "Neither army would give way.";
    }
  }
  /** A handful of moments that shaped the battle, in order. */
  function turningPoints(): HTMLElement {
    const RANK: Partial<Record<string, number>> = { general: 5, retreat: 5, night: 5, loot: 4, ambush: 4, rally: 2, chase: 2, supply: 1 };
    const seen = new Map<string, number>();
    const best = result.events
      .filter((e) => RANK[e.kind] && (seen.set(e.kind, (seen.get(e.kind) ?? 0) + 1), seen.get(e.kind)! <= 3))
      .sort((p, q) => RANK[q.kind]! - RANK[p.kind]!).slice(0, 7).sort((p, q) => p.t - q.t);
    const extra = [0, 1].flatMap((s) => [
      result.rallied[s] ? `${result.rallied[s]} of ${armies[s].general.name}'s regiments ran and came back` : "",
      result.heat[s] > 9 ? `${result.heat[s].toLocaleString()} of his men collapsed from the heat`.replace("his", `${armies[s].general.name}'s`) : "",
    ]).filter(Boolean);
    return el("div", { class: "turning" }, el("h3", {}, "TURNING POINTS"),
      ...best.map((e) => el("p", {}, el("em", { style: e.kind === "night" ? "" : `color:${SIDE_COLORS[e.side]}` }, fmtTime(e.t)), ` ${e.text}`)),
      extra.length ? el("p", { class: "meta" }, extra.join(" · ")) : null);
  }

  function showEnd() {
    const w = result.winner;
    const title = w === null ? "NO WINNER" : `${armies[w].general.name.toUpperCase()} WINS`;
    endBox.replaceChildren(
      el("h2", {}, "BATTLE OVER"),
      el("div", { class: `banner ${w === 1 ? "amber" : "green"}`, style: w === null ? "" : `color:${SIDE_COLORS[w]}` }, title),
      el("p", { class: "ending" }, howItEnded()),
      el("p", {}, `${fmtTime(result.duration)} of fighting · seed ${result.seed}`),
      el("p", {}, `${a.general.name}: ${result.casualties[0].toLocaleString()} of ${result.starting[0].toLocaleString()} out of action (${result.dead[0].toLocaleString()} dead) · ${result.routed[0]} regiments routed${result.generalFell[0] ? " · general lost" : ""}`),
      el("p", {}, `${b.general.name}: ${result.casualties[1].toLocaleString()} of ${result.starting[1].toLocaleString()} out of action (${result.dead[1].toLocaleString()} dead) · ${result.routed[1]} regiments routed${result.generalFell[1] ? " · general lost" : ""}`),
      ...(setup.history ? [compareOne(setup.history, result)] : []),
      turningPoints(),
      el("div", { class: "end-plans" }, planCard(0), planCard(1)),
      el("div", { class: "actions" }, btn("☰ BATTLE PLANS", () => plansBtn.click()), btn("↺ WATCH AGAIN", () => restart.click()), btn("⚔ SAME PLANS, NEW LUCK", () => { cleanup(); go.again(); }), btn("✎ NEW PLANS", () => { cleanup(); go.replan(); }), btn(setup.history ? "◀ HISTORY LAB" : "◀ ARMY SELECT", () => { cleanup(); go.back(); })),
    );
    endBox.hidden = false;
  }
  function btn(label: string, fn: () => void) {
    const x = el("button", { class: "back" }, label);
    x.addEventListener("click", fn);
    return x;
  }

  let hudTimer = 0;
  function frame(now: number) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    const wasEnded = time >= endTime;
    // Highlights ease into slow motion at watching speeds; fast-forward skips straight through them.
    const highlights = speed > 0 && speed <= 2;
    time = Math.min(endTime, time + dt * speed * (highlights ? scene.pace(time) : 1));
    const line = highlights ? scene.caption(time) : null;
    if (line && line !== caption.textContent) caption.textContent = line;
    caption.classList.toggle("show", !!line);
    const t0 = performance.now();
    scene.render(time);
    renderMs += performance.now() - t0;

    hudTimer += dt;
    if (hudTimer > 0.15) {
      hudTimer = 0;
      clock.textContent = fmtTime(time);
      if (sky) day.textContent = `${clockTime(hourAt(sky, time))} · ${WEATHER_NAMES[sky.weather].toUpperCase()}`;
      const alive = [0, 0];
      result.regiments.forEach((r, i) => {
        const s = regimentAt(result, i, time);
        alive[r.side] += s.state === "destroyed" ? 0 : s.alive;
        const c = cards[i];
        c.morale.style.width = `${Math.max(0, Math.min(100, s.morale))}%`;
        c.morale.style.background = s.morale > 50 ? "var(--green)" : s.morale > 25 ? "var(--amber)" : "var(--red)";
        c.wind.style.width = `${(1 - s.tired) * 100}%`;
        c.men.textContent = `${Math.round(s.alive).toLocaleString()} / ${r.start.toLocaleString()}${s.ammo < AMMO_LOW && s.state !== "destroyed" && s.state !== "fled" ? (s.ammo <= 0 ? " · NO AMMO" : " · LOW AMMO") : ""}`;
        c.state.textContent = s.reform > 0 ? "CHANGING FRONT" : s.disorder > 0.35 && ["idle", "moving", "charging", "engaged", "shooting"].includes(s.state) ? "DISORDERED" : s.state === "engaged" && s.phase === 2 ? "CATCHING BREATH" : STATE_LABEL[s.state];
        c.card.className = `reg-card st-${s.state}`;
      });
      [0, 1].forEach((s) => {
        strength[s].style.width = `${(alive[s] / result.starting[s]) * 100}%`;
        strengthText[s].textContent = `${Math.round(alive[s]).toLocaleString()} / ${result.starting[s].toLocaleString()}`;
      });
    }
    if (!wasEnded && time >= endTime) showEnd();

    fpsFrames++;
    if (now - fpsT > 1000) {
      fpsEl.textContent = `${fpsFrames} FPS · ${(renderMs / Math.max(1, fpsFrames)).toFixed(1)} MS/FRAME`;
      fpsFrames = 0;
      renderMs = 0;
      fpsT = now;
    }
    frameId = requestAnimationFrame(frame);
  }
  frameId = requestAnimationFrame(frame);

  function cleanup() {
    cancelAnimationFrame(frameId);
    window.removeEventListener("keydown", onKey);
    closePlans?.();
    scene.dispose();
  }
  return cleanup;
}
