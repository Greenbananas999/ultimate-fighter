/** What an AI general is told before each round in Front mode, and how his orders are read back. He only knows about enemies his own troops or aircraft can see. */
import { FrontOrderSchema, type FrontOrder, type Side } from "../../data/fronts";
import { FRONT as F } from "../balance";
import { points } from "./result";
import { canFight, onMap, taskOf, weatherAt, type FrontEvent, type State, type Unit } from "./state";
import { apart, nameSpot, other, title, type World } from "./world";

const near = (v: number, to: number) => Math.round(v / to) * to;
export const dateAt = (w: World, hour: number) => {
  const d = new Date(`${w.front.start}:00Z`);
  d.setUTCHours(d.getUTCHours() + Math.floor(hour));
  return d;
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const sayDate = (w: World, hour: number) => { const d = dateAt(w, hour); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${String(d.getUTCHours()).padStart(2, "0")}:00`; };

/** Kilometres east and north of the south-west corner of the map. */
const spot = (w: World, h: number) => `(${Math.round(w.x[h])}, ${Math.round(w.region.km[1] - w.y[h])})`;
const mood = (u: Unit) => (u.nerve > 65 ? "steady" : u.nerve > 40 ? "strained" : u.nerve > 22 ? "shaky" : "close to breaking");
const orderText = (o: FrontOrder | null) => (o ? `${o.do}${[o.at, o.to && `to ${o.to}`, o.then && `then ${o.then}`].filter(Boolean).map((x) => ` ${x}`).join("")}` : "none");

/** Enemy units his men are close enough to notice. In flying weather aircraft see further. */
export function seen(w: World, s: State, side: Side): Unit[] {
  const reach = weatherAt(w.front, s.hour).air[side] > 0.3 ? F.SEEN_BY_AIR : F.SEEN, mine = s.units.filter((u) => u.side === side && onMap(u));
  return s.units.filter((u) => u.side !== side && onMap(u) && mine.some((m) => apart(w, m.hex, u.hex) * w.front.hexKm <= reach));
}

export function frontBrief(w: World, s: State, side: Side, news: FrontEvent[]): string {
  const f = w.front, me = f.sides[side], c = me.commander, foe = f.sides[other(side)], sky = weatherAt(f, s.hour), next = weatherAt(f, s.hour + f.roundHours), attacking = f.goal.side === side;
  const own = me.divisions.flatMap((d) => {
    const us = s.units.filter((u) => u.side === side && u.division === d.id && u.status !== "gone");
    if (!us.length) return [];
    const line = (u: Unit) => u.status === "coming" ? `  #${u.i} ${u.name}: ${u.kind}, ${u.men0} men${u.tanks0 ? `, ${u.tanks0} tanks` : ""}, arrives in ${u.arrives - s.hour} hours near ${nameSpot(w, u.hex)}`
      : `  #${u.i} ${u.name}: ${u.kind}, ${near(u.men, 50)} men (${Math.round((100 * u.men) / u.men0)}%)${u.tanks0 ? `, ${Math.round(u.tanks)} tanks` : ""}, ${mood(u)}, ${u.tired > 65 ? "exhausted" : u.tired > 35 ? "tired" : "fresh"}, supply ${Math.round(u.supply * 100)}%${u.cut ? " CUT OFF" : ""}, at ${spot(w, u.hex)} ${nameSpot(w, u.hex)}${u.status === "broken" ? ", BROKEN, won't obey for now" : ""}. Now: ${orderText(u.order)}`;
    return [`${d.id} = ${d.name} (quality ${d.quality}, ${d.guns} guns)`, ...us.map(line)];
  });
  const foes = seen(w, s, side).map((u) => `- ${title(w, u).replace(/,$/, "")}: ${u.kind}, about ${near(u.men, 500) || "a few hundred"} men${u.tanks >= 5 ? `, ${near(u.tanks, 10) || 5} tanks` : ""}, ${spot(w, u.hex)} ${nameSpot(w, u.hex)}${u.status === "broken" ? ", running" : u.dug > 0.6 ? ", dug in" : ""}`);
  const told = news.filter((e) => e.side === side || e.big).slice(-14).map((e) => `- ${sayDate(w, e.hour).replace(/^(\d+ \w+) \d+/, "$1")}: ${e.text}`);
  return [
    `You are ${c.name}, commanding ${me.army} (${me.nation}) against ${foe.army} (${foe.nation}). ${c.character}`,
    `THE BATTLE: ${f.name}, ${f.title}. It is ${sayDate(w, s.hour)}. ${f.hours - s.hour} hours are left. Your orders cover the next ${Math.min(f.roundHours, f.hours - s.hour)} hours, then you will be asked again.`,
    `YOUR TASK: ${me.task}`,
    `WHAT YOU KNEW BEFORE IT BEGAN: ${me.knows}`,
    `HOW IT IS JUDGED: the attacker (${f.sides[f.goal.side].nation}${attacking ? ", you" : ""}) wins by holding places worth ${f.goal.win} points at the end and loses with ${f.goal.lose} or fewer. He holds ${points(w, s, f.goal.side)} now. Losses so far: yours ${near(s.lost[side], 100)}, the enemy's about ${near(s.lost[other(side)], 500)}.`,
    `WEATHER: ${sky.sky}, roads at ${Math.round(sky.move * 100)}% of normal, your air support ${air(sky.air[side])}, the enemy's ${air(sky.air[other(side)])}. Next: ${next.sky}.`,
    `THE MAP is ${Math.round(w.region.km[0])} km from west to east and ${Math.round(w.region.km[1])} km from south to north. Spots are (km east, km north) from the south-west corner. Supplies reach you at ${me.supply.map((_, k) => `${spot(w, w.supply[side][k].hex)}`).join(", ")}.`,
    `PLACES (id: name, spot, points, who holds it):\n${w.places.map((p) => `${p.id}: ${p.name}, ${spot(w, p.hex)}${p.worth ? `, ${p.worth} points` : ""}, ${s.owner[p.hex] === side ? "YOURS" : "enemy"}`).join("\n")}`,
    `YOUR DIVISIONS AND THEIR UNITS:\n${own.join("\n")}`,
    `ENEMY UNITS YOU CAN SEE:\n${foes.length ? foes.join("\n") : "- None."}`,
    told.length ? `NEWS SINCE YOUR LAST ORDERS:\n${told.join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}
const air = (v: number) => (v > 0.6 ? "very strong" : v > 0.3 ? "strong" : v > 0.05 ? "weak" : "none");

export interface FrontPlan { idea: string; orders: FrontOrder[] }
/** Read an AI general's orders. Anything that makes no sense is left out, as a confused message would be; the units carry on with what they had. */
export function parseFrontPlan(w: World, s: State, side: Side, raw: unknown): { plan: FrontPlan | null; problem: string } {
  const all = raw as { idea?: unknown; orders?: unknown } | null;
  if (!all || !Array.isArray(all.orders)) return { plan: null, problem: "no list of orders" };
  const flat = (v: unknown) => String(v).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""), mine = s.units.filter((u) => u.side === side), divisions = w.front.sides[side].divisions;
  const place = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : w.places.find((p) => flat(p.id) === flat(v) || flat(p.name) === flat(v))?.id);
  const who = (v: unknown): string[] => {
    const text = String(v).trim(), number = text.match(/^#?(\d+)$/)?.[1], d = divisions.find((x) => [x.id, x.name, x.short].some((n) => flat(n) === flat(text)));
    if (d) return [d.id];
    const u = (number && mine.find((x) => x.i === Number(number))) || mine.find((x) => x.id === text || flat(x.name) === flat(text));
    return u ? [u.id] : [];
  };
  const orders: FrontOrder[] = [];
  for (const o of all.orders.slice(0, 60) as Record<string, unknown>[]) {
    if (!o || typeof o !== "object") continue;
    const ids = (Array.isArray(o.who) ? o.who : [o.who]).flatMap(who), at = place(o.at);
    if (!ids.length || (["attack", "surround", "withdraw", "delay"].includes(String(o.do)) && !at)) continue;
    const r = FrontOrderSchema.safeParse({ who: ids, do: o.do, at, to: place(o.to), then: place(o.then), effort: ["main", "normal", "probe"].includes(String(o.effort)) ? o.effort : "normal", stand: o.stand === true, why: typeof o.why === "string" ? o.why.slice(0, 220) : undefined });
    if (r.success) orders.push(r.data);
  }
  return orders.length ? { plan: { idea: typeof all.idea === "string" ? all.idea.slice(0, 300) : "", orders }, problem: "" } : { plan: null, problem: "none of the orders named real units and places" };
}

/** What the built-in general is heard to say this round. */
export function stockThoughts(w: World, s: State, side: Side, round: number): string[] {
  const m = w.front.sides[side].commander.musings, k = (round * 3) % m.length, spent = s.units.filter((u) => u.side === side && canFight(u) && taskOf(u) === "attack" && u.tired > 60).length;
  return [...m.slice(k), ...m.slice(0, k)].slice(0, 3).concat(spent > 3 ? ["The men are worn out."] : []);
}
