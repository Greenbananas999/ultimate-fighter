import { holdsStill, speedCard } from "../speedCard";
import type { Warrior } from "../../data/schemas";
import type { Piece } from "../../sim/cover/ground";
import type { DuelEvent, DuelResult } from "../../sim/duel";
import { isPost } from "../../sim/town/posts";
import { loadArena } from "../../render/arena/load";
import type { Place } from "../../render/arena/places";
import { DuelScene, FIGHTER_COLORS, INTRO_SECONDS } from "../../render/duelScene";
import { SteadyClock } from "../../render/smoothRun";
import { loadHuman } from "../../render/human/data";
import { el, say } from "../dom";
import { soundButton } from "../soundButton";
import { detailButton } from "../detailButton";
import type { Loading } from "./loading";

/** What a replay needs to know about the match it shows: what the teams are called, what the button that leaves early says, and, for the end, a result to show and a bar with the way on. */
export interface MatchEnds {
  labels: [string, string];
  exit: string;
  onStart: () => void;
  ending: (close: () => void) => { result: HTMLElement; bar: HTMLElement; main: HTMLButtonElement };
}

const PART = { head: "head", torso: "body", arms: "arm", legs: "leg" };
function line(e: DuelEvent, names: [string, string], cover: Piece[] = []): string | null {
  const who = names[e.actor], foe = names[e.actor === 0 ? 1 : 0];
  switch (e.action) {
    case "switchWeapon": return `${who} readies the ${e.weapon}.`;
    case "hit": return `${who} hits ${foe} ${e.rounds && e.rounds > 1 ? `${e.rounds} times ` : ""}with the ${e.weapon} ${e.part ? `in the ${PART[e.part]} ` : ""}for ${e.damage}${e.crit ? " — CRITICAL!" : ""}`;
    case "miss": return e.piece === undefined ? `${who}'s ${e.weapon} misses.` : `${who}'s ${e.weapon} strikes the ${isPost(cover[e.piece]) ? "wall" : "cover"}.`;
    case "kill": return `☠ ${who.toUpperCase()} KILLS ${foe.toUpperCase()}!`;
    case "reload": return `${who} starts reloading the ${e.weapon}.`;
    case "reloaded": return `${who} has the ${e.weapon} loaded again.`;
    case "misfire": return `Click! ${who}'s ${e.weapon} misfires.`;
    case "dash": return `${who} ${e.creep ? "slips" : "runs"} to cover.`;
    case "rush": return `${who} ${e.creep ? "creeps" : "runs"} round the side to catch ${foe} in the open.`;
    case "charge": return `${who} charges!`;
    case "retreat": return `${who} backs off to keep the spear point out front.`;
    default: return null;
  }
}

/** One duel in full-screen 3D, fought at `place`. It is put together behind the loading screen. `onDone` gets the reason if it couldn't be shown. */
export function renderReplay(root: HTMLElement, fight: DuelResult, a: Warrior, b: Warrior, place: Place, loading: Loading, onDone: (problem?: string) => void, match: MatchEnds) {
  document.body.classList.add("battle-mode");
  const names = match.labels;
  const stage = el("div", { class: "stage" });
  const popups = el("div", { class: "popups" });
  const hp = [0, 1].map((s) => el("div", { class: "fill", style: `background:${FIGHTER_COLORS[s]}` }));
  const st = [0, 1].map(() => el("div", { class: "fill stam" }));
  const hpText = [0, 1].map(() => el("span", {}));
  const clock = el("span", { class: "clock" }, "0.0 s");
  const pbp = el("div", { class: "feed-box duel-feed" });
  const endBox = el("div", { class: "end-box", hidden: "" });
  // Name card shown while the intro presents each fighter.
  const cardName = el("div", { class: "card-name" });
  const cardSub = el("div", { class: "card-sub" });
  const card = el("div", { class: "name-card" }, cardName, cardSub);
  let speed = 1, time = -INTRO_SECONDS;

  const fighterBar = (s: 0 | 1) =>
    el("div", { class: `fighter-bar ${s ? "right" : ""}` },
      el("strong", { style: `color:${FIGHTER_COLORS[s]}` }, names[s]),
      el("div", { class: "bar" }, hp[s]),
      el("div", { class: "bar thin" }, st[s]),
      hpText[s]);

  const speedBtns = [0, 0.5, 1, 2].map((v) => {
    const btn = el("button", { class: v === 1 ? "on" : "" }, v === 0 ? "❚❚" : `${v}×`);
    btn.addEventListener("click", () => {
      speed = v;
      speedBtns.forEach((x) => x.classList.toggle("on", x === btn));
    });
    return btn;
  });
  const restart = el("button", {}, "↺");
  restart.title = "Replay from the start";
  restart.addEventListener("click", () => {
    time = -INTRO_SECONDS;
    endBox.hidden = true;
    ending?.bar.remove();
    popups.replaceChildren();
  });
  // Director camera (film-style shots) and slow motion on the big blows. Dragging the view turns the director off.
  const directorBtn = el("button", { class: "on" }, "🎬 DIRECTOR");
  directorBtn.title = "The camera picks film-style shots by itself. Drag the view to take over.";
  directorBtn.addEventListener("click", () => scene?.cam.setAuto(!scene.cam.auto));
  const slowBtn = el("button", { class: "on" }, "◷ SLOW-MO");
  slowBtn.title = "Slow motion on heavy hits and the killing blow.";
  slowBtn.addEventListener("click", () => {
    if (!scene) return;
    scene.slowMotion = !scene.slowMotion;
    slowBtn.classList.toggle("on", scene.slowMotion);
  });
  const skipBtn = el("button", {}, "SKIP INTRO ▶");
  skipBtn.addEventListener("click", () => {
    time = Math.max(time, -0.3);
  });
  const toEnd = el("button", {}, "TO THE END ▶");
  toEnd.addEventListener("click", () => {
    if (!scene || !endBox.hidden) return;
    time = scene.endTime;
    finish();
  });
  const back = el("button", {}, match.exit);
  back.addEventListener("click", () => close());

  root.replaceChildren(
    el("div", { class: "battle-wrap" },
      stage,
      el("div", { class: "vignette" }),
      popups,
      card,
      el("div", { class: "hud-top" },
        fighterBar(0),
        el("div", { class: "hud-mid" }, el("span", { class: "meta" }, `SEED ${fight.seed}`), clock, el("div", { class: "speed" }, ...speedBtns, restart, toEnd, back), el("div", { class: "speed" }, directorBtn, slowBtn, soundButton(), detailButton(), skipBtn)),
        fighterBar(1)),
      pbp,
      el("p", { class: "hud-hint" }, "DRAG TO TAKE THE CAMERA · SCROLL TO ZOOM · SPACE TO PAUSE"),
      endBox),
  );

  let scene: DuelScene | null = null, closed = false, ending: ReturnType<MatchEnds["ending"]> | null = null;
  /** Say what comes next, and give the browser a moment to draw it. */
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
      const ready = new DuelScene(stage, fight, a, b, place);
      scene = ready;
      ready.cam.onAutoChange = (on) => directorBtn.classList.toggle("on", on);
      ready.onPopup = (pos, text, crit) => {
        const p = ready.project(pos);
        const n = el("div", { class: `popup ${crit ? "crit" : ""}`, style: `left:${p.x}px;top:${p.y}px` }, text);
        popups.append(n);
        setTimeout(() => n.remove(), 1200);
      };
      await step(0.85, "TUNING THE EARS");
      await ready.sound.load();
      await step(0.9, "TAKING THEIR PLACES");
      if (closed) return;
      ready.render(time); // the first picture is the slowest, so draw it before lifting the curtain
      await loading.seen;
      if (closed) return;
      loading.close();
      match.onStart();
      frameId = requestAnimationFrame((now) => frame(now, ready));
    } catch (e) {
      console.error(e);
      if (!closed) close(`The 3D fight could not be shown: ${e instanceof Error ? e.message : String(e)} The stats are not affected.`);
    }
  };
  let resumeSpeed = 1;
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== "Space") return;
    e.preventDefault();
    if (speed > 0) resumeSpeed = speed;
    speedBtns[[0, 0.5, 1, 2].indexOf(speed > 0 ? 0 : resumeSpeed)].click();
  };
  window.addEventListener("keydown", onKey);

  const steady = new SteadyClock();
  let frameId = 0, shownEvents = -1;
  const frame = (now: number, scene: DuelScene) => {
    const began = performance.now(), dt = steady.next(now), still = holdsStill();
    const end = scene.endTime;
    const wasEnd = time >= end;
    time = Math.min(end, time + (still ? 0 : dt * speed * scene.pace(time)));
    scene.render(time, still ? 0 : dt);
    speedCard(now, began, scene.renderer);
    say(clock, `${scene.fightClock(time).toFixed(1)} s`);
    // Intro name cards.
    const who = scene.presenting(time);
    if (who !== null) {
      const w = who ? b : a;
      say(cardName, names[who]);
      cardName.style.color = FIGHTER_COLORS[who];
      say(cardSub, `${w.origin} · ${w.era}`);
    }
    card.classList.toggle("show", who !== null);
    if (who !== null) card.classList.toggle("right", who === 1);
    skipBtn.hidden = time >= 0;
    const v = scene.vitals(time);
    [0, 1].forEach((s) => {
      const max = s ? b.stats.health : a.stats.health;
      hp[s].style.width = `${(v.hp[s] / max) * 100}%`;
      st[s].style.width = `${v.stamina[s]}%`;
      say(hpText[s], `HP ${Math.ceil(v.hp[s])} · STAMINA ${v.stamina[s]}`);
    });
    const evs = scene.eventsUntil(time);
    if (evs.length !== shownEvents) {
      shownEvents = evs.length;
      const lines = evs.map((e) => ({ e, text: line(e, names, fight.cover) })).filter((x) => x.text).slice(-5);
      pbp.replaceChildren(...lines.map(({ e, text }) => el("div", { class: `feed-line ${e.action === "kill" ? "k-rout" : e.crit ? "k-charge" : ""}`, style: `border-color:${FIGHTER_COLORS[e.actor]}` }, `${e.t.toFixed(1).padStart(5)}s  ${text}`)));
    }
    if (!wasEnd && time >= end) finish();
    frameId = requestAnimationFrame((next) => frame(next, scene));
  };
  /** Who won, and with what. It stays until a button is pressed. */
  const finish = () => {
    const w = fight.winner;
    ending ??= match.ending(() => close());
    endBox.replaceChildren(
      el("h2", {}, "FIGHT OVER"),
      el("div", { class: "banner", style: w === null ? "" : `color:${FIGHTER_COLORS[w]}` }, w === null ? "DRAW" : `${names[w].toUpperCase()} WINS`),
      ending.result,
      el("p", {}, w === null ? "Time ran out with both still standing." : `Killing blow: ${fight.killWeapon} after ${fight.duration.toFixed(1)} s`),
      el("div", { class: "actions" }, btnEl("↺ WATCH AGAIN", () => restart.click())),
    );
    endBox.hidden = false;
    root.querySelector(".battle-wrap")?.append(ending.bar);
    ending.main.focus({ preventScroll: true }); // Enter goes on, too
  };
  void start();

  function btnEl(label: string, fn: () => void) {
    const x = el("button", { class: "back" }, label);
    x.addEventListener("click", fn);
    return x;
  }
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
