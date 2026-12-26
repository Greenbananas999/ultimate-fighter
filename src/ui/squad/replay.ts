import { loadArena } from "../../render/arena/load";
import type { Place } from "../../render/arena/places";
import { FIGHTER_COLORS } from "../../render/duelScene";
import { loadHuman } from "../../render/human/data";
import { INTRO_SECONDS, SquadScene } from "../../render/squad/scene";
import { teamOf, type SquadEvent, type SquadResult, type Team } from "../../sim/squad/types";
import type { Loading } from "../duel/loading";
import { el } from "../dom";
import { soundButton } from "../soundButton";
import { bestOf, namesOf, TEAMS, teamLine, type SquadState } from "./state";
import { killTable } from "./table";

const PART = { head: "head", torso: "body", arms: "arm", legs: "leg" };
function line(e: SquadEvent, names: string[]): string | null {
  const who = names[e.actor], foe = names[e.target ?? 0];
  switch (e.action) {
    case "hit": return `${who} hits ${foe} ${e.rounds && e.rounds > 1 ? `${e.rounds} times ` : ""}${e.part ? `in the ${PART[e.part]} ` : e.from === "behind" ? "from behind " : ""}with the ${e.weapon} for ${e.damage}${e.crit ? " — CRITICAL!" : ""}`;
    case "kill": return `☠ ${who.toUpperCase()} KILLS ${foe.toUpperCase()}!`;
    case "misfire": return `Click! ${who}'s ${e.weapon} misfires.`;
    case "charge": return `${who} charges!`;
    default: return null;
  }
}

/** A match in a bracket: the teams have names, the fight begins without the introduction, and at the end there is a result to show and a bar with the way on. */
export interface BracketMatch {
  labels: string[];
  onStart: () => void;
  ending: (close: () => void) => { result: HTMLElement; bar: HTMLElement; main: HTMLButtonElement };
}

/** One squad duel in full-screen 3D. It is put together behind the loading screen. `onDone` gets the reason if it couldn't be shown. */
export function renderReplay(root: HTMLElement, fight: SquadResult, teams: SquadState["teams"], place: Place, loading: Loading, onDone: (problem?: string) => void, match?: BracketMatch) {
  document.body.classList.add("battle-mode");
  const labels = match?.labels ?? TEAMS, begin = match ? -0.3 : -INTRO_SECONDS;
  const men = teams.flat(), names = namesOf(teams), stage = el("div", { class: "stage" }), popups = el("div", { class: "popups" }), clock = el("span", { class: "clock" }, "0.0 s"), feed = el("div", { class: "feed-box duel-feed" }), endBox = el("div", { class: "end-box squad-end", hidden: "" });
  const cardName = el("div", { class: "card-name" }), cardSub = el("div", { class: "card-sub" }), card = el("div", { class: "name-card" }, cardName, cardSub);
  // One line for every man: his name, his kills and his health.
  const rows = men.map((_, i) => {
    const fill = el("div", { class: "fill", style: `background:${FIGHTER_COLORS[teamOf(i, teams)]}` }), kills = el("span", { class: "squad-kills" });
    return { fill, kills, row: el("div", { class: "squad-row" }, el("span", { class: "squad-name" }, names[i]), kills, el("div", { class: "bar" }, fill)) };
  });
  const side = (t: Team) => el("div", { class: `fighter-bar squad-bar ${t ? "right" : ""}` }, match ? el("strong", { class: `squad-title side-${t ? "b" : "a"}-text` }, labels[t]) : "", ...rows.filter((_, i) => teamOf(i, teams) === t).map((r) => r.row));
  const button = (label: string, fn: () => void, title = "", cls = "") => {
    const b = el("button", { title, class: cls }, label);
    b.addEventListener("click", fn);
    return b;
  };
  const SPEEDS = [0, 0.5, 1, 2];
  let ending: ReturnType<BracketMatch["ending"]> | null = null, speed = 1, resume = 1, time = begin, scene: SquadScene | null = null, closed = false, frameId = 0, last = 0, shown = -1;
  const setSpeed = (v: number) => {
    if (v > 0) resume = v;
    speed = v;
    speedBtns.forEach((b, i) => b.classList.toggle("on", SPEEDS[i] === v));
  };
  const speedBtns = SPEEDS.map((v) => button(v === 0 ? "❚❚" : `${v}×`, () => setSpeed(v), "", v === 1 ? "on" : ""));
  const again = () => {
    time = begin;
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
    el("div", { class: "battle-wrap" }, stage, el("div", { class: "vignette" }), popups, card,
      el("div", { class: "hud-top" }, side(0),
        el("div", { class: "hud-mid" }, el("span", { class: "meta" }, `SEED ${fight.seed}`), clock, el("div", { class: "speed" }, ...speedBtns, button("↺", again, "Replay from the start"), ...(match ? [button("TO THE END ▶", toEnd), button("BRACKET", () => close())] : [button("FINAL STATS ▶", () => close())])), el("div", { class: "speed" }, director, slow, soundButton(), skip)),
        side(1)),
      feed, el("p", { class: "hud-hint" }, "DRAG TO TAKE THE CAMERA · SCROLL TO ZOOM · SPACE TO PAUSE"), endBox));

  const step = (share: number, doing: string) => {
    loading.step(share, doing);
    return new Promise((done) => setTimeout(done, 50));
  };
  loading.onSkip(() => close());
  const start = async () => {
    try {
      await step(0.25, "CALLING THE FIGHTERS");
      await loadHuman();
      await step(0.5, "FINDING THE GROUND");
      await loadArena(place);
      await step(0.7, "PUTTING ON THE ARMOR");
      if (closed) return;
      const ready = (scene = new SquadScene(stage, fight, teams, place));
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
      match?.onStart();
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
      feed.replaceChildren(...events.map((e) => ({ e, text: line(e, names) })).filter((x) => x.text).slice(-5).map(({ e, text }) => el("div", { class: `feed-line ${e.action === "kill" ? "k-rout" : e.crit ? "k-charge" : ""}`, style: `border-color:${FIGHTER_COLORS[teamOf(e.actor, teams)]}` }, `${e.t.toFixed(1).padStart(5)}s  ${text}`)));
    }
    if (before < end && time >= end) finish();
    frameId = requestAnimationFrame((next) => frame(next, scene));
  };
  /** Who won, and what every man did. It stays until a button is pressed, because there is something to read. */
  const finish = () => {
    const w = fight.winner, best = bestOf(fight.tally);
    if (match) ending ??= match.ending(() => close());
    endBox.replaceChildren(
      el("h2", {}, "FIGHT OVER"),
      el("div", { class: "banner", style: w === null ? "" : `color:${FIGHTER_COLORS[w]}` }, w === null ? "DRAW" : `${labels[w].toUpperCase()} ${labels === TEAMS ? "WINS" : "WIN"}`),
      ending?.result ?? "",
      el("p", {}, `Best fighter: ${names[best]}, ${fight.tally[best].kills} ${fight.tally[best].kills === 1 ? "kill" : "kills"}`),
      killTable(fight, teams, labels),
      el("div", { class: "actions" }, ...(match ? [] : [button("FINAL STATS ▶", () => close(), "", "back")]), button("↺ WATCH AGAIN", again, "", "back")));
    endBox.hidden = false;
    if (!ending) return;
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
