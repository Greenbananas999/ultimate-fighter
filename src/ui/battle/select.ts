import { fieldOf, type Battlefield } from "../../data/mapSchema";
import type { Army } from "../../data/schemas";
import { battleOddsEntry } from "../../log/entries";
import { writeDown } from "../../log/send";
import { mergeOdds, type BattleOdds } from "../../sim/battleBatch";
import type { OddsMessage, OddsRequest } from "../../sim/battleWorker";
import { FIELD_CHOICES, type FieldChoice } from "../../sim/field";
import { HOUR_CHOICES, WEATHER_CHOICES, type SkyChoice } from "../../sim/weather";
import { el } from "../dom";
import { ARMY_GROUPINGS, groupedCards } from "../grouping";
import { randomPair, randomRow, styleOf } from "../random";
import { rollUp } from "../rollUp";
import { mapCard, mapMaker } from "./maps";
import { byGeneral, tellApart } from "./names";
import { unitTable } from "./units";

export interface BattlePick { a: Army | null; b: Army | null; ground: FieldChoice; sky: SkyChoice; /** A real battlefield. Used instead of `ground` when set. */ map: Battlefield | null }

function armyCard(army: Army) {
  const men = army.regiments.reduce((s, r) => s + r.count, 0);
  const cav = army.regiments.filter((r) => r.type === "cavalry").reduce((s, r) => s + r.count, 0);
  return el(
    "button",
    { class: "pick-card army-card" },
    el("strong", {}, army.general.name),
    ...(army.campaign ? [el("span", { class: "campaign" }, army.campaign)] : []),
    el("span", { class: "meta" }, army.era),
    el("span", { class: "pick-origin" }, army.name),
    el("span", { class: "pick-origin" }, `${men.toLocaleString()} men · ${army.regiments.length} regiments · ${Math.round((cav / men) * 100)}% cavalry`),
    el("span", { class: "pick-origin" }, `LEADERSHIP ${army.general.leadership} · TACTICS ${army.general.tactics}`),
    el("span", { class: `badge conf-${army.confidence}` }, `CONF: ${army.confidence.toUpperCase()}`),
  );
}

/** Share the battles out over a few processor cores. The result is the same however many there are. */
async function runOdds(req: Omit<OddsRequest, "first">, onProgress: (n: number) => void): Promise<BattleOdds> {
  const crew = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 1, req.runs));
  const done = new Array<number>(crew).fill(0);
  const share = (k: number) => Math.floor((req.runs * k) / crew);
  return mergeOdds(await Promise.all(done.map((_, k) => runBatch({ ...req, first: share(k), runs: share(k + 1) - share(k) }, (n) => {
    done[k] = n;
    onProgress(done.reduce((a, b) => a + b, 0));
  }))));
}

function runBatch(req: OddsRequest, onProgress: (n: number) => void): Promise<BattleOdds> {
  const w = new Worker(new URL("../../sim/battleWorker.ts", import.meta.url), { type: "module" });
  return new Promise((resolve, reject) => {
    w.onmessage = (e: MessageEvent<OddsMessage>) => {
      if (e.data.type === "progress") onProgress(e.data.done);
      else {
        resolve(e.data.odds);
        w.terminate();
      }
    };
    w.onerror = (err) => {
      reject(err);
      w.terminate();
    };
    w.postMessage(req);
  });
}

export function renderBattleSelect(root: HTMLElement, armies: Army[], maps: Battlefield[], pick: BattlePick, go: { back: () => void; fight: () => void }) {
  const slotA = el("div", { class: "slot slot-a" });
  const slotB = el("div", { class: "slot slot-b" });
  const fight = el("button", { class: "mode run big" }, el("strong", {}, "⚔ DEPLOY ARMIES"));
  const quickFight = el("button", { class: "start" }, "⚔ DEPLOY ARMIES");
  const oddsBtn = el("button", { class: "back" }, "⚄ RUN 100 BATTLES FOR THE ODDS");
  const oddsOut = el("div", { class: "odds" });
  const units = el("div", { class: "unit-tables" });
  const unitList = rollUp("THE UNITS IN EACH ARMY", "unit-roll", units);
  const cards = new Map<string, HTMLElement>();
  armies = [...armies].sort(byGeneral);

  const ground = el("div", { class: "ground-pick" }, el("span", { class: "meta" }, "BATTLEFIELD:"));
  const real = el("div", { class: "ground-pick" }, el("span", { class: "meta" }, "REAL BATTLEFIELDS:"));
  const mapInfo = el("div", {});
  const showGround = () => {
    for (const x of [...ground.querySelectorAll("button"), ...real.querySelectorAll("button")]) x.classList.toggle("on", x.dataset.id === (pick.map ? `map:${pick.map.id}` : pick.ground));
    // A real battlefield whose weather is known offers that day's instead of a random one.
    for (const x of [weather, hour]) x.querySelector("button")!.textContent = pick.map?.sky ? "AS IT WAS" : "RANDOM";
    mapInfo.replaceChildren(...(pick.map ? [mapCard(pick.map)] : []));
    oddsOut.replaceChildren();
  };
  const choice = (box: HTMLElement, id: string, label: string, choose: () => void) => {
    const btn = el("button", { "data-id": id }, label);
    btn.addEventListener("click", () => {
      choose();
      showGround();
    });
    box.append(btn);
  };
  for (const c of FIELD_CHOICES) choice(ground, c.id, c.label, () => ([pick.ground, pick.map] = [c.id, null]));
  for (const m of maps) choice(real, `map:${m.id}`, m.name.toUpperCase(), () => (pick.map = m));

  // Weather and the hour of the day: one row of buttons each.
  const skyRow = <K extends keyof SkyChoice>(label: string, key: K, choices: { id: SkyChoice[K]; label: string }[]) => {
    const row = el("div", { class: "ground-pick" }, el("span", { class: "meta" }, label));
    for (const c of choices) {
      const btn = el("button", { class: c.id === pick.sky[key] ? "on" : "" }, c.label);
      btn.addEventListener("click", () => {
        pick.sky[key] = c.id;
        row.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === btn));
        oddsOut.replaceChildren();
      });
      row.append(btn);
    }
    return row;
  };
  const weather = skyRow("WEATHER:", "weather", WEATHER_CHOICES), hour = skyRow("STARTS:", "hour", HOUR_CHOICES);

  const refresh = () => {
    const slot = (label: string, x: Army | null) => [el("span", {}, label), el("strong", {}, x?.general.name ?? "— select —"), ...(x?.campaign ? [el("span", { class: "campaign" }, x.campaign)] : [])];
    slotA.replaceChildren(...slot("BLUE ARMY", pick.a));
    slotB.replaceChildren(...slot("RED ARMY", pick.b));
    for (const [id, c] of cards) {
      c.classList.toggle("picked-a", pick.a?.id === id);
      c.classList.toggle("picked-b", pick.b?.id === id);
    }
    fight.disabled = quickFight.disabled = oddsBtn.disabled = !(pick.a && pick.b);
    oddsOut.replaceChildren();
    unitList.hidden = !pick.a && !pick.b;
    units.replaceChildren(...[pick.a, pick.b].filter((x) => x !== null).map(unitTable));
  };
  for (const army of armies) {
    const c = armyCard(army);
    c.addEventListener("click", () => {
      if (pick.a?.id === army.id) pick.a = null;
      else if (pick.b?.id === army.id) pick.b = null;
      else if (!pick.a) pick.a = army;
      else pick.b = army;
      refresh();
    });
    cards.set(army.id, c);
  }

  const roll = (kind?: (x: Army) => string | undefined) => () => {
    [pick.a, pick.b] = randomPair(armies, kind, pick.a) ?? [pick.a, pick.b];
    refresh();
  };
  const random = randomRow([
    { label: "SAME TYPE", hint: "Two armies with the same main troops: muskets and rifles, horsemen, archers, spearmen or other foot soldiers", roll: roll(styleOf(ARMY_GROUPINGS)) },
    { label: "ANYONE V ANYONE", hint: "Any two armies at all", roll: roll() },
  ], quickFight);

  oddsBtn.addEventListener("click", async () => {
    const [a, b] = tellApart(pick.a!, pick.b!), seed = (Math.random() * 2 ** 32) >>> 0, place = pick.map?.id ?? pick.ground;
    oddsBtn.disabled = true;
    const bar = el("div", { class: "fill" });
    const label = el("span", { class: "counter" }, "0 / 100");
    oddsOut.replaceChildren(el("div", { class: "progress" }, el("div", { class: "bar" }, bar), label));
    const odds = await runOdds({ a, b, ground: pick.map ? fieldOf(pick.map) : pick.ground, sky: pick.sky, runs: 100, seed }, (n) => {
      bar.style.width = `${n}%`;
      label.textContent = `${n} / 100`;
    });
    writeDown(() => battleOddsEntry([a, b], odds, place, seed));
    oddsBtn.disabled = false;
    oddsOut.replaceChildren(
      el("div", { class: "split" },
        el("div", { class: "split-a", style: `width:${odds.wins[0]}%` }),
        el("div", { class: "split-d", style: `width:${odds.draws}%` }),
        el("div", { class: "split-b", style: `width:${odds.wins[1]}%` })),
      el("div", { class: "split-labels" },
        el("span", { class: "side-a-text" }, `${a.general.name} ${odds.wins[0]}%`),
        el("span", {}, odds.draws ? `draws ${odds.draws}%` : ""),
        el("span", { class: "side-b-text" }, `${odds.wins[1]}% ${b.general.name}`)),
      el("p", { class: "meta" }, `AVERAGE BATTLE ${Math.round(odds.avgDuration / 60)} MIN · AVERAGE LOSSES ${Math.round(odds.avgCasualties[0]).toLocaleString()} vs ${Math.round(odds.avgCasualties[1]).toLocaleString()} · BOTH GENERALS ON THEIR STANDING ORDERS`),
    );
  });

  const back = el("button", { class: "back" }, "◀ MAIN MENU");
  back.addEventListener("click", go.back);
  for (const b of [fight, quickFight]) b.addEventListener("click", go.fight);
  root.replaceChildren(
    el("header", { class: "title" }, el("h1", {}, "BATTLE"), el("p", {}, "// SELECT TWO ARMIES. CLICK AGAIN TO REMOVE.")),
    back,
    el("div", { class: "versus slots" }, slotA, el("span", { class: "vs" }, "VS"), slotB),
    random,
    groupedCards("battle", armies, cards, ARMY_GROUPINGS),
    ground,
    real,
    mapInfo,
    mapMaker(maps, () => ({ a: pick.a?.id, b: pick.b?.id })),
    weather,
    hour,
    oddsBtn,
    oddsOut,
    fight,
    unitList,
  );
  refresh();
  showGround();
}
