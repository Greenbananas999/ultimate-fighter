import { loadArena } from "../../render/arena/load";
import type { Place } from "../../render/arena/places";
import { FIGHTER_COLORS } from "../../render/duelScene";
import { loadHuman } from "../../render/human/data";
import { INTRO_SECONDS, SquadScene } from "../../render/squad/scene";
import { teamOf, type SquadResult, type Team } from "../../sim/squad/types";
import type { Loading } from "../duel/loading";
import type { MatchEnds } from "../duel/replay";
import { el } from "../dom";
import { soundButton } from "../soundButton";
import { bestOf, namesOf, teamLine, type SquadState } from "./state";
import { killTable } from "./table";
import { announce } from "./tactic";
import { watchCard } from "./watchCard";

/** How long a tactic is called out (seconds of the fight). */
const CALL_SECONDS = 2;

/** One squad duel in full-screen 3D. It is put together behind the loading screen. `onDone` gets the reason if it couldn't be shown. */
export function renderReplay(root: HTMLElement, fight: SquadResult, teams: SquadState["teams"], place: Place, loading: Loading, onDone: (problem?: string) => void, match: MatchEnds) {
  document.body.classList.add("battle-mode");
  const { labels } = match;
  const men = teams.flat(), names = namesOf(teams), stage = el("div", { class: "stage" }), popups = el("div", { class: "popups" }), clock = el("span", { class: "clock" }, "0.0 s"), watch = watchCard(teams, labels), endBox = el("div", { class: "end-box squad-end", hidden: "" });
  const cardName = el("div", { class: "card-name" }), cardSub = el("div", { class: "card-sub" }), card = el("div", { class: "name-card" }, cardName, cardSub);
  // What a musket line, a phalanx or a shield wall does, for a moment, under the clock.
  const calls = [0, 1].map((t) => el("div", { class: "tactic-call", style: `color:${FIGHTER_COLORS[t as Team]}` })), said = fight.events.flatMap((e) => ((text) => (text ? [{ t: e.t, team: teamOf(e.actor, teams), text }] : []))(announce(e)));
  // One line for every man: his name, his kills and his health.
  const rows = men.map((_, i) => {
    const fill = el("div", { class: "fill", style: `background:${FIGHTER_COLORS[teamOf(i, teams)]}` }), kills = el("span", { class: "squad-kills" });
    return { fill, kills, row: el("div", { class: "squad-row" }, el("span", { class: "squad-name" }, names[i]), kills, el("div", { class: "bar" }, fill)) };
  });
  const side = (t: Team) => el("div", { class: `fighter-bar squad-bar ${t ? "right" : ""}` }, el("strong", { class: `squad-title side-${t ? "b" : "a"}-text` }, labels[t]), ...rows.filter((_, i) => teamOf(i, teams) === t).map((r) => r.row));
  const button = (label: string, fn: () => void, title = "", cls = "") => {
    const b = el("button", { title, class: cls }, label);
    b.addEventListener("click", fn);
    return b;
  };
  const SPEEDS = [0, 0.5, 1, 2];
  let ending: ReturnType<MatchEnds["ending"]> | null = null, speed = 1, resume = 1, time = -INTRO_SECONDS, scene: SquadScene | null = null, closed = false, frameId = 0, last = 0, shown = -1;
  const setSpeed = (v: number) => {
    if (v > 0) resume = v;
    speed = v;
    speedBtns.forEach((b, i) => b.classList.toggle("on", SPEEDS[i] === v));
  };
  const speedBtns = SPEEDS.map((v) => button(v === 0 ? "❚❚" : `${v}×`, () => setSpeed(v), "", v === 1 ? "on" : ""));
  const again = () => {
    time = -INTRO_SECONDS;
    endBox.hidden = true;
    ending?.bar.remove();
    popups.replaceChildren();
  };
  const toEnd = () => {
    if (!scene || !endBox.hidden) return;
    time = scene.endTime;
    finish();
  };
  const director = button("🎬 DIRECTOR", () => scene?.cam.setAuto(!scene.cam.auto), "The camera picks film-style shots by itself. Drag the view to take over.", "on");
  const slow = button("◷ SLOW-MO", () => scene && slow.classList.toggle("on", (scene.slowMotion = !scene.slowMotion)), "Slow motion on the biggest kills and the last one.", "on");
  const skip = button("SKIP INTRO ▶", () => (time = Math.max(time, -0.3)));
  root.replaceChildren(
    el("div", { class: "battle-wrap" }, stage, el("div", { class: "vignette" }), popups, card, el("div", { class: "tactic-calls" }, ...calls),
      el("div", { class: "hud-top" }, side(0),
        el("div", { class: "hud-mid" }, el("span", { class: "meta" }, `SEED ${fight.seed}`), clock, el("div", { class: "speed" }, ...speedBtns, button("↺", again, "Replay from the start"), button("TO THE END ▶", toEnd), button(match.exit, () => close())), el("div", { class: "speed" }, director, slow, soundButton(), skip)),
        side(1)),
      watch.box, el("p", { class: "hud-hint" }, "DRAG TO TAKE THE CAMERA · SCROLL TO ZOOM · SPACE TO PAUSE"), endBox));

  const step = (share: number, doing: string) => {
    loading.step(share, doing);
    return new Promise((done) => setTimeout(done, 50));
  };
  const start = async () => {
    try {
      await step(0.25, "CALLING THE FIGHTERS");
      await loadHuman();
      await step(0.5, "FINDING THE GROUND");
      await loadArena(place);
      await step(0.7, "PUTTING ON THE ARMOR");
      if (closed) return;
      const ready = (scene = new SquadScene(stage, fight, teams, place, names));
      ready.cam.onAutoChange = (on) => director.classList.toggle("on", on);
      ready.onPopup = (pos, text, crit) => {
        const p = ready.project(pos);
        if (!p) return;
        const n = el("div", { class: `popup ${crit ? "crit" : ""}`, style: `left:${p.x}px;top:${p.y}px` }, text);
        popups.append(n);
        setTimeout(() => n.remove(), 1200);
      };
      await step(0.85, "TUNING THE EARS");
      await ready.sound.load();
      await step(0.9, "TAKING THEIR PLACES");
      if (closed) return;
      ready.render(time); // the first picture is the slowest, so draw it before lifting the curtain
      loading.close();
      match.onStart();
      last = performance.now();
      frameId = requestAnimationFrame((now) => frame(now, ready));
    } catch (e) {
      console.error(e);
      if (!closed) close(`The 3D fight could not be shown: ${e instanceof Error ? e.message : String(e)} The stats are not affected.`);
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== "Space") return;
    e.preventDefault();
    setSpeed(speed > 0 ? 0 : resume);
  };
  window.addEventListener("keydown", onKey);

  const frame = (now: number, scene: SquadScene) => {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)), end = scene.endTime, before = time;
    last = now;
    time = Math.min(end, time + dt * speed * scene.pace(time));
    scene.render(time);
    clock.textContent = `${Math.max(0, Math.min(fight.duration, time)).toFixed(1)} s`;
    const team = scene.presenting(time);
    card.classList.toggle("show", team !== null);
    if (team !== null) {
      cardName.textContent = labels[team];
      cardName.style.color = FIGHTER_COLORS[team];
      cardSub.textContent = teamLine(teams[team]);
      card.classList.toggle("right", team === 1);
    }
    skip.hidden = time >= 0;
    calls.forEach((c, t) => {
      const now = said.filter((s) => s.team === t && s.t <= time && time < s.t + CALL_SECONDS).pop();
      if (now) c.textContent = now.text;
      c.classList.toggle("show", !!now);
    });
    const events = scene.eventsUntil(time);
    scene.vitals(time).forEach((m, i) => {
      rows[i].fill.style.width = `${(m.hp / men[i].stats.health) * 100}%`;
      rows[i].row.classList.toggle("out", m.state !== "fighting");
    });
    if (events.length !== shown) {
      shown = events.length;
      men.forEach((_, i) => {
        const kills = events.filter((e) => e.action === "kill" && e.actor === i).length;
        rows[i].kills.textContent = "☠".repeat(kills);
      });
    }
    if (before < end && time >= end) finish();
    watch.update(scene, time, !endBox.hidden);
    frameId = requestAnimationFrame((next) => frame(next, scene));
  };
  /** Who won, and what every man did. It stays until a button is pressed, because there is something to read. */
  const finish = () => {
    const w = fight.winner, best = bestOf(fight.tally);
    ending ??= match.ending(() => close());
    endBox.replaceChildren(
      el("h2", {}, "FIGHT OVER"),
      el("div", { class: "banner", style: w === null ? "" : `color:${FIGHTER_COLORS[w]}` }, w === null ? "DRAW" : `${labels[w].toUpperCase()} ${teams[w].length === 1 ? "WINS" : "WIN"}`),
      ending.result,
      el("p", {}, `Best fighter: ${names[best]}, ${fight.tally[best].kills} ${fight.tally[best].kills === 1 ? "kill" : "kills"}`),
      killTable(fight, teams, labels),
      el("div", { class: "actions" }, button("↺ WATCH AGAIN", again, "", "back")));
    endBox.hidden = false;
    root.querySelector(".battle-wrap")?.append(ending.bar);
    ending.main.focus({ preventScroll: true }); // Enter goes on, too
  };
  void start();

  function close(problem?: string) {
    if (closed) return;
    closed = true;
    loading.close();
    cancelAnimationFrame(frameId);
    window.removeEventListener("keydown", onKey);
    scene?.dispose();
    document.body.classList.remove("battle-mode");
    onDone(problem);
  }
}
