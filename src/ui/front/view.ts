import type { FrontOrder, Side } from "../../data/fronts";
import { moment, WarMap } from "../../render/front/warMap";
import { sayDate } from "../../sim/front/brief";
import { verdict } from "../../sim/front/result";
import { UNIT_FIELDS, type Snap } from "../../sim/front/round";
import { isDay, STATUSES, weatherAt, type Clash } from "../../sim/front/state";
import { nameSpot, title } from "../../sim/front/world";
import { el } from "../dom";
import { leaders } from "./bridge";
import type { Campaign } from "./campaign";
import { GeneralPanel } from "./generalPanel";

/** Hours of battle for each second of watching, at 1×. A day takes half a minute. */
const PACE = 0.8, SPEEDS = [0, 1, 2, 4], CARD_SECONDS = 12, SKIP_AFTER_MS = 4_000, TICKER = 5;
const ASK = ["ASK", "ALWAYS", "NEVER"] as const;
type Ask = (typeof ASK)[number];
const SKY = { clear: "CLEAR", cloud: "CLOUDY", fog: "FOG", rain: "RAIN", snow: "SNOW", mud: "MUD", heat: "HOT", smoke: "SMOKE AND DUST" };
const NOW: Record<(typeof STATUSES)[number], string> = { coming: "on its way", ready: "in position", marching: "on the move", attacking: "attacking", defending: "under attack", spent: "getting its breath back", broken: "broken, falling back", gone: "destroyed" };

/** The war map with everything round it. Can be left for a Firefight and opened again: the battle itself lives in the campaign. */
export function renderWar(root: HTMLElement, c: Campaign, go: { back: () => void; again: () => void; fight: (clash: Clash, snap: Snap, hour: number) => void }) {
  const { world: w, front: f } = c, stage = el("div", { class: "stage" }), clock = el("span", { class: "clock front-clock" }), sky = el("span", { class: "front-sky" });
  const fills = [0, 1].map((k) => el("div", { class: "fill", style: `background:${f.sides[k].color}` })), texts = [0, 1].map(() => el("span", {}));
  const ticker = el("div", { class: "front-ticker" }), tip = el("div", { class: "front-tip", hidden: "" }), card = el("div", { class: "front-clash", hidden: "" }), wait = el("div", { class: "front-wait", hidden: "" }), end = el("div", { class: "end-box", hidden: "" });
  let speed = 1, resume = 1, hover = -1, marked: FrontOrder | null = null, offer: { clash: Clash; left: number | null } | null = null, waitingSince = 0, showing: "none" | "wait" | "end" = "none", newsAt = -1, planUntil = 0;
  let ask = (localStorage.getItem("front-ask") as Ask | null) ?? "ASK";
  const button = (label: string, fn: () => void, tipText = "") => {
    const b = el("button", { title: tipText }, label);
    b.addEventListener("click", fn);
    return b;
  };
  const setSpeed = (s: number) => {
    speed = s;
    if (s) resume = s;
    speedBtns.forEach((b, i) => b.classList.toggle("on", SPEEDS[i] === s));
  };
  const speedBtns = SPEEDS.map((s) => button(s ? `${s}×` : "❚❚", () => setSpeed(s)));
  const askBtn = button(`BIG FIREFIGHTS: ${ask}`, () => {
    ask = ASK[(ASK.indexOf(ask) + 1) % ASK.length];
    localStorage.setItem("front-ask", ask);
    askBtn.textContent = `BIG FIREFIGHTS: ${ask}`;
  }, "Once a day the most important clash can be watched as a Firefight. Ask me, always show it, or never stop for it.");
  const bar = (k: Side) => el("div", { class: `army-bar${k ? " right" : ""}` }, el("strong", { style: `color:${f.sides[k].color}` }, f.sides[k].nation), el("div", { class: "bar" }, fills[k]), texts[k]);
  const panels = ([0, 1] as const).map((k) => new GeneralPanel(w, k, (o) => (marked = o)));
  root.replaceChildren(el("div", { class: "battle-wrap front-wrap" }, stage,
    el("div", { class: "hud-top" }, bar(0), el("div", { class: "hud-mid" }, clock, sky, el("div", { class: "speed" }, ...speedBtns, button("⤢ WHOLE MAP", () => map.overview()), askBtn, button("◀ EXIT", () => leave(go.back)))), bar(1)),
    panels[0].box, panels[1].box, ticker, card, wait, tip, end,
    el("p", { class: "hud-hint front-hint" }, `DRAG TO MOVE · SCROLL TO ZOOM · CLICK A BURST TO WATCH THAT FIREFIGHT · SPACE TO PAUSE · MAP: ${w.region.credit}`)));
  const map = new WarMap(stage, w, 285);
  setSpeed(1);

  // Hovering tells who a counter is; clicking a burst offers that fight.
  map.onHover = (unit, clash, x, y) => {
    hover = unit;
    if (unit < 0 && !clash) return void (tip.hidden = true);
    const { b } = moment(c.round ?? opening, c.time);
    tip.replaceChildren(...(clash ? [el("strong", {}, `FIGHTING ${place(clash.hex)}`), el("span", {}, "Click to watch it as a Firefight.")] : about(unit, b)));
    tip.hidden = false;
    tip.style.left = `${Math.min(window.innerWidth - 300, x + 16)}px`;
    tip.style.top = `${Math.min(window.innerHeight - 190, y + 14)}px`;
  };
  map.onPick = (clash) => {
    if (!clash || !c.round || offer || showing !== "none") return;
    propose(clash, null);
  };
  const place = (hex: number) => { const n = nameSpot(w, hex); return (/km/.test(n) ? n : `AT ${n}`).toUpperCase(); };
  function about(i: number, s: Snap) {
    const u = units()[i], k = i * UNIT_FIELDS, d = f.sides[u.side].divisions.find((x) => x.id === u.division)!, v = s.units, o = [...(c.desks ?? c.coming)[u.side].orders].reverse().find((x) => x.who.includes(u.id) || x.who.includes(u.division)), nerve = v[k + 4];
    return [el("strong", { style: `color:${f.sides[u.side].color}` }, u.name), el("span", {}, d.name), el("span", {}, `${Math.round(v[k + 2]).toLocaleString("en-US")} of ${u.men0.toLocaleString("en-US")} men${u.tanks0 ? ` · ${Math.round(v[k + 3])} tanks` : ""}`),
      el("span", {}, `${NOW[STATUSES[v[k + 7]]]} · ${nerve > 65 ? "steady" : nerve > 40 ? "strained" : nerve > 22 ? "shaky" : "close to breaking"} · ${v[k + 6] > 65 ? "exhausted" : v[k + 6] > 35 ? "tired" : "fresh"}`), el("span", {}, v[k + 8] ? "CUT OFF from supplies" : `Supplies ${Math.round(v[k + 5] * 100)}%`), o?.why ? el("em", {}, `“${o.why}”`) : null].filter((x): x is HTMLElement => !!x);
  }
  // Before the first round there is only the starting picture.
  const opening = c.opening;
  const units = () => (c.round ?? opening).from.units;

  /** Offer to watch one clash. With a countdown the battle rolls on by itself if nobody answers. */
  function propose(clash: Clash, left: number | null) {
    const snap = moment(c.round!, c.time).b, { attacker, defender } = leaders(units(), snap, clash);
    offer = { clash, left };
    const line = (u: typeof attacker, does: string) => el("p", {}, el("strong", { style: `color:${f.sides[u.side].color}` }, title(w, u).replace(/,$/, "")), ` ${does}`);
    const yes = button("⚔ WATCH THE FIREFIGHT", () => begin(clash, snap)), no = button(left === null ? "NOT NOW" : `CARRY ON (${left})`, () => settle());
    yes.className = "mode run";
    no.className = "back front-no";
    card.replaceChildren(el("h2", {}, `FIREFIGHT ${place(clash.hex)}`), line(attacker, "is attacking"), line(defender, "is holding"), el("p", { class: "hint" }, "A battalion from each side fights it out. Whoever wins moves the front line."), el("div", { class: "actions" }, yes, no));
    card.hidden = false;
  }
  function settle() {
    offer = null;
    card.hidden = true;
  }
  function begin(clash: Clash, snap: Snap) {
    settle();
    leave(() => go.fight(clash, snap, snap.hour + 1));
  }

  function planning(now: number) {
    if (showing !== "wait") {
      showing = "wait";
      waitingSince = now;
      wait.hidden = false;
      const skip = button("DON'T WAIT", () => c.hurry());
      skip.className = "back";
      skip.hidden = true;
      wait.replaceChildren(el("strong", {}, c.round ? "THE GENERALS ARE WRITING NEW ORDERS" : "THE GENERALS STUDY THE MAP"), el("span", { class: "front-wait-text" }), skip);
    }
    const passed = now - waitingSince;
    wait.querySelector("span")!.textContent = c.trouble ? `The battle couldn't be worked out: ${c.trouble}` : `${Math.floor(passed / 1000)}s`;
    wait.querySelector("button")!.hidden = passed < SKIP_AFTER_MS;
    if (!c.ready) return;
    // Before the first shot, give people a moment to read the map.
    if (!c.round && passed < 3_500) return;
    c.advance();
    wait.hidden = true;
    showing = "none";
    planUntil = now + 7_000;
  }
  function news() {
    const r = c.round!, heard = r.events.filter((e) => e.hour <= c.time), key = c.past.length * 1e4 + heard.length;
    if (key === newsAt) return;
    newsAt = key;
    const all = [...c.past, ...heard].filter((e) => e.big || e.kind === "take" || e.kind === "break" || e.kind === "stop").slice(-TICKER);
    ticker.replaceChildren(...all.map((e) => el("p", { class: e.big ? "big" : "", style: `--side:${f.sides[e.side].color}` }, el("time", {}, sayDate(w, e.hour).replace(/^(\d+) (\w{3})\w* \d+, /, "$1 $2 ")), e.text)));
  }
  function hud(s: Snap) {
    clock.textContent = sayDate(w, c.time).toUpperCase();
    sky.textContent = `DAY ${Math.floor((c.time + Number(f.start.slice(11, 13))) / 24) + 1} · ${isDay(f, c.time) ? SKY[weatherAt(f, c.time).sky] : "NIGHT"} · ${f.sides[f.goal.side].adjective.toUpperCase()} OBJECTIVES ${w.places.reduce((n, p) => n + (p.worth && s.owner[p.hex] === f.goal.side ? p.worth : 0), 0)} OF ${w.places.reduce((n, p) => n + p.worth, 0)} (${f.goal.win} TO WIN)`;
    const men = [0, 0], first = [0, 0];
    for (const u of units()) {
      const st = STATUSES[s.units[u.i * UNIT_FIELDS + 7]];
      first[u.side] += u.men0;
      if (st !== "gone") men[u.side] += s.units[u.i * UNIT_FIELDS + 2];
    }
    for (const k of [0, 1]) (fills[k].style.width = `${(100 * men[k]) / first[k]}%`), (texts[k].textContent = `${Math.round(men[k] / 100) / 10}K MEN`);
  }
  function finish() {
    showing = "end";
    const v = verdict(w, c.round!.to), big = (label: string, fn: () => void) => {
      const b = button(label, fn);
      b.className = "back";
      return b;
    };
    const n = (x: number) => x.toLocaleString("en-US");
    end.replaceChildren(el("h2", {}, "THE BATTLE IS OVER"), el("div", { class: "banner", style: v.winner === null ? "" : `color:${f.sides[v.winner].color}` }, v.winner === null ? "NO DECISION" : `${f.sides[v.winner].adjective.toUpperCase()} VICTORY`), el("p", {}, `${v.text} (${v.points} of ${v.of} points, ${f.goal.win} to win)`),
      el("table", { class: "front-table" }, el("tr", {}, el("th", {}, ""), el("th", {}, "HERE"), el("th", {}, "IN HISTORY")),
        ...v.places.filter((p) => p.worth).map((p) => el("tr", {}, el("td", {}, p.name), el("td", { style: `color:${f.sides[p.holder].color}` }, f.sides[p.holder].adjective), el("td", { style: p.really === null ? "" : `color:${f.sides[p.really].color}` }, p.really === null ? "" : f.sides[p.really].adjective))),
        ...([0, 1] as const).map((k) => el("tr", {}, el("td", {}, `${f.sides[k].adjective} losses`), el("td", {}, `${n(Math.round(v.lost[k] / 100) * 100)}${v.captured[k] >= 100 ? ` (${n(Math.round(v.captured[k] / 100) * 100)} captured)` : ""}`), el("td", {}, `about ${n(f.history.losses[k])}`)))),
      el("p", { class: "hint" }, `What really happened: ${f.history.result}`),
      el("div", { class: "actions" }, big("⚔ FIGHT IT AGAIN", () => leave(go.again)), big("LOOK AT THE MAP", () => (end.hidden = true)), big("◀ CHOOSE A BATTLE", () => leave(go.back))));
    end.hidden = false;
  }

  let dead = false, last = performance.now(), hudAt = 0, id = requestAnimationFrame(frame);
  function frame(now: number) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)), r = c.round;
    last = now;
    if (!r || (c.time >= r.to.hour && !c.over)) planning(now);
    else if (c.over) showing !== "end" && finish();
    else if (offer?.left != null) {
      const before = Math.ceil(offer.left);
      offer.left -= dt;
      if (offer.left <= 0) settle();
      else if (Math.ceil(offer.left) !== before) card.querySelector(".front-no")!.textContent = `CARRY ON (${Math.ceil(offer.left)})`;
    } else if (!offer) {
      // The arrows get a few seconds to themselves at the start of a round.
      const slow = now < planUntil - 4_500 ? 0.15 : 1, next = Math.min(r.to.hour, c.time + dt * speed * PACE * slow), k = r.key;
      if (k && ask !== "NEVER" && c.time < k.hour && next >= k.hour && !c.offered.has(`${c.number}`)) {
        c.offered.add(`${c.number}`);
        c.time = k.hour;
        const snap = moment(r, k.hour - 0.001).b, clash = snap.clashes.find((x) => x.hex === k.hex && x.side === k.side);
        if (clash) ask === "ALWAYS" ? begin(clash, snap) : propose(clash, CARD_SECONDS);
      } else c.time = next;
    }
    if (dead) return;
    const round = c.round ?? opening, m = moment(round, c.time), waiting = showing === "wait", desks = waiting || !c.desks ? c.coming : c.desks, marks = new Set<number>();
    if (marked) for (const u of units()) if (marked.who.includes(u.id) || marked.who.includes(u.division)) marks.add(u.i);
    if (offer) for (const i of [...offer.clash.attackers, ...offer.clash.defenders]) marks.add(i);
    const alpha = marked ? 1 : Math.max(0, Math.min(1, (planUntil - now) / 1500)), side = marked && desks[1].orders.includes(marked) ? 1 : 0;
    map.draw({ units: units(), ...m, hour: c.time, hover, marked: marks, plans: { alpha, orders: marked ? (side ? [[], [marked]] : [[marked], []]) : [desks[0].orders, desks[1].orders] } }, now);
    panels.forEach((p, k) => p.update(desks[k], waiting, now));
    if (now - hudAt > 150) {
      hudAt = now;
      hud(m.b);
      if (c.round) news();
    }
    id = requestAnimationFrame(frame);
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== "Space") return;
    e.preventDefault();
    setSpeed(speed ? 0 : resume);
  };
  window.addEventListener("keydown", onKey);
  function leave(then: () => void) {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(id);
    window.removeEventListener("keydown", onKey);
    map.dispose();
    then();
  }
}
