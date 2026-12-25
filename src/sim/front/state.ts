/** Everything that changes during a battle in Front mode, and the picture of it that each hour starts from. */
import { unitId, type Front, type FrontOrder, type Side, type Task, type UnitKind } from "../../data/fronts";
import { FRONT as F } from "../balance";
import { around, findSpot, type World } from "./world";

/** On the way = not on the map yet. */
export type Status = "coming" | "ready" | "marching" | "attacking" | "defending" | "spent" | "broken" | "gone";
export const STATUSES: Status[] = ["coming", "ready", "marching", "attacking", "defending", "spent", "broken", "gone"];

export interface Unit {
  i: number; side: Side; id: string; division: string; short: string; name: string; kind: UnitKind;
  men: number; men0: number; tanks: number; tanks0: number; worth: number;
  /** Knocked-out tanks in the workshops. */
  shop: number;
  quality: number; nerve: number; nerve0: number; tired: number; supply: number; dug: number;
  hex: number; status: Status; arrives: number;
  /** What it was told, and which of the two places it is going for now. */
  order: FrontOrder | null; leg: number;
  /** The cell it wants to be in, or -1 = not worked out yet. */
  goal: number;
  /** A stretch of the front it was sent to watch, before its general's order. -1 = none. */
  post: number;
  /** The next cell on its way, hours already spent getting there and hours it takes. */
  next: number; gone: number; needs: number;
  spentUntil: number; brokenUntil: number; waited: number; cut: boolean; quietAt: number;
  fights: string;
}
/** A tug of war for one cell. push: 1 = the attacker takes it, -1 = he gives up. */
export interface Clash { hex: number; side: Side; push: number; /** The push it takes: more than 1 against men told to stand to the last. */ limit: number; since: number; seen: number; attackers: number[]; defenders: number[]; odds: number; night: boolean }
export interface FrontEvent { hour: number; side: Side; kind: "take" | "arrive" | "break" | "surrender" | "cut" | "freed" | "through" | "stop" | "watched"; text: string; hex: number; big: boolean }

export interface State {
  hour: number;
  units: Unit[];
  owner: Int8Array;
  clashes: Clash[];
  /** Men killed, wounded or missing, and prisoners among them; and tanks lost for good. */
  lost: [number, number]; captured: [number, number]; wrecked: [number, number];
}
export const copyState = (s: State): State => ({
  hour: s.hour, units: s.units.map((u) => ({ ...u })), owner: s.owner.slice(), clashes: s.clashes.map((c) => ({ ...c, attackers: [...c.attackers], defenders: [...c.defenders] })), lost: [...s.lost], captured: [...s.captured], wrecked: [...s.wrecked],
});

export function muster(w: World): State {
  const f = w.front, units: Unit[] = [];
  f.sides.forEach((s, side) => s.divisions.forEach((d) => d.units.forEach((u) => {
    const nerve = u.nerve ?? d.nerve;
    units.push({
      i: units.length, side: side as Side, id: unitId(d.id, u.name), division: d.id, short: d.short, name: u.name, kind: u.kind, men: u.men, men0: u.men, tanks: u.tanks, tanks0: u.tanks, worth: u.worth, shop: 0,
      quality: u.quality ?? d.quality, nerve, nerve0: nerve, tired: 10, supply: 1, dug: u.arrives ? 0 : 0.5, hex: findSpot(w, u.at), status: u.arrives ? "coming" : "ready", arrives: u.arrives ?? 0, order: null, leg: 0, goal: -1, post: -1, next: -1, gone: 0, needs: 0,
      spentUntil: 0, brokenUntil: 0, waited: 0, cut: false, quietAt: 0, fights: u.fights ?? s.fights[u.kind]!,
    });
  })));
  const s: State = { hour: 0, units, owner: w.owner.slice(), clashes: [], lost: [0, 0], captured: [0, 0], wrecked: [0, 0] };
  // Units stand on their own side of the line even if the map's cells are coarser than the real front.
  const full = new Map<number, number[]>();
  for (const u of units) {
    if (u.status === "coming") continue;
    const fits = (h: number) => !w.sea[h] && w.owner[h] === u.side && (full.get(h)?.length ?? 0) < f.stack;
    u.hex = nearest(w, u.hex, fits) ?? u.hex;
    full.set(u.hex, [...(full.get(u.hex) ?? []), u.i]);
  }
  return s;
}
/** The closest cell that will do, searching outward. */
export function nearest(w: World, from: number, ok: (h: number) => boolean, reach = 14): number | null {
  const seen = new Set([from]);
  let ring = [from];
  for (let k = 0; k <= reach && ring.length; k++) {
    const hit = ring.find(ok);
    if (hit !== undefined) return hit;
    ring = ring.flatMap((h) => around(w, h).filter((o) => !seen.has(o) && seen.add(o)));
  }
  return null;
}

export const onMap = (u: Unit) => u.status !== "coming" && u.status !== "gone";
export const canFight = (u: Unit) => onMap(u) && u.status !== "broken";
export const isDay = (f: Front, hour: number) => {
  const t = (Number(f.start.slice(11, 13)) + hour) % 24, month = Number(f.start.slice(5, 7)), long = month >= 4 && month <= 9;
  return t >= (long ? 4 : 7) && t < (long ? 21 : 17);
};
export const weatherAt = (f: Front, hour: number) => {
  const day = Math.floor((Number(f.start.slice(11, 13)) + hour) / 24);
  return [...f.weather].reverse().find((w) => w.day <= day) ?? f.weather[0];
};

/** Who stands where, and which cells are under the enemy's guns. Rebuilt every hour. */
export interface Picture { at: Map<number, Unit[]>; /** By side: cells next to one of its fighting units. */ near: [Uint8Array, Uint8Array] }
export function look(w: World, s: State): Picture {
  const p: Picture = { at: new Map(), near: [new Uint8Array(w.n), new Uint8Array(w.n)] };
  for (const u of s.units) if (onMap(u)) place(w, p, u);
  return p;
}
export function place(w: World, p: Picture, u: Unit) {
  const there = p.at.get(u.hex);
  there ? there.push(u) : p.at.set(u.hex, [u]);
  if (u.status !== "broken") for (const h of around(w, u.hex)) p.near[u.side][h] = 1;
}
export const foesAt = (p: Picture, h: number, side: Side) => (p.at.get(h) ?? []).filter((u) => u.side !== side);
export const friendsAt = (p: Picture, h: number, side: Side) => (p.at.get(h) ?? []).filter((u) => u.side === side);

/** How much a unit's weight counts for right now, from 0 to a bit over 1. */
export function vigour(u: Unit): number {
  const nerve = F.NO_NERVE + (1 - F.NO_NERVE) * Math.min(1, u.nerve / 60), rested = 1 - (1 - F.EXHAUSTED) * (u.tired / 100), fed = u.supply > 0.35 ? 1 : F.NO_SUPPLY + (1 - F.NO_SUPPLY) * (u.supply / 0.35);
  return (Math.pow(1.17, (u.quality - F.QUALITY) / 10) * nerve * rested * fed) * (u.status === "broken" ? 0.3 : 1);
}
/** Its men and tanks as a single weight, on this kind of ground. */
export function weight(w: World, u: Unit, h: number): number {
  const close = Math.min(1, w.wood[h] + w.town[h]);
  return (u.men / 1000 + u.tanks * u.worth * F.TANK * (1 - (1 - F.TANK_CLOSE) * close)) * vigour(u);
}
export const taskOf = (u: Unit): Task => u.order?.do ?? "hold";
