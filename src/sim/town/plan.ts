/**
 * What a town is made of: houses with doors, windows and holes in their walls, yard walls, and things standing about.
 * Both the fight and the picture are worked out from the same plan, so a wall that is seen is a wall that stops bullets.
 */
import type { Piece, Spot } from "../cover/ground";

export type TownId = "medieval" | "hamlet" | "ww2" | "iraq";

/**
 * An opening in a wall. Doors and gaps can be walked through. Windows and low (broken-down) stretches cannot, but can
 * be shot over. `at` is how far its middle is from the middle of the wall, in metres.
 */
export interface Opening { at: number; wide: number; kind: "door" | "window" | "gap" | "low" }
/** A wall as seen on the ground. "window" and "low" hide only what is below about a metre. */
export interface Wall { a: Spot; b: Spot; kind: "wall" | "window" | "low"; wood: boolean }

/** A house stands on `x`, `z`, turned by `turn`. In its own frame the front looks along +z. Sizes are in metres. */
export interface House {
  x: number;
  z: number;
  turn: number;
  wide: number;
  deep: number;
  /** Openings in the front, right-hand, back and left-hand wall. */
  sides: [Opening[], Opening[], Opening[], Opening[]];
  /** A wall inside from front to back: how far from the middle it stands, and its doorway. */
  inner: { x: number; door: Opening } | null;
  /** How badly it has been hit: 0 = whole, 1 = a roofless shell. */
  ruin: number;
  /** Any number: the picture uses it to make each house a little different. */
  seed: number;
  kind: "house" | "barn";
}
/** A length of yard wall. `tall` ones can't be seen over. */
export interface Fence { a: Spot; b: Spot; tall: boolean }
/** Something standing about: a cart, barrels, a heap of rubble. */
export interface Thing extends Piece { what: string; turn: number }

export interface Town { id: TownId; houses: House[]; fences: Fence[]; things: Thing[]; walls: Wall[]; /** Wattle, daub and boards, which a modern rifle bullet goes through. */ wooden: boolean }

/** Directions in a house's own frame: which way each side looks, and which way is "along" it. */
export const SIDES = [{ n: { x: 0, z: 1 }, t: { x: 1, z: 0 } }, { n: { x: 1, z: 0 }, t: { x: 0, z: -1 } }, { n: { x: 0, z: -1 }, t: { x: -1, z: 0 } }, { n: { x: -1, z: 0 }, t: { x: 0, z: 1 } }] as const;

/** From a house's own frame to the ground. */
export function onGround(h: { x: number; z: number; turn: number }, x: number, z: number): Spot {
  const c = Math.cos(h.turn), s = Math.sin(h.turn);
  return { x: h.x + x * c + z * s, z: h.z - x * s + z * c };
}
/** A direction, turned with the house. */
export const turned = (h: { turn: number }, d: Spot): Spot => onGround({ x: 0, z: 0, turn: h.turn }, d.x, d.z);

/** How long a side is, and how far it stands from the middle. */
export const sideLength = (h: House, side: number) => (side % 2 ? h.deep : h.wide);
export const sideOut = (h: House, side: number) => (side % 2 ? h.wide : h.deep) / 2;

/** The stretches a wall `long` metres long falls into: [from, to, what], measured from its middle. */
export function stretches(long: number, openings: Opening[]): [number, number, "wall" | Opening["kind"]][] {
  const out: [number, number, "wall" | Opening["kind"]][] = [];
  let at = -long / 2;
  for (const o of [...openings].sort((p, q) => p.at - q.at)) {
    if (o.at - o.wide / 2 > at) out.push([at, o.at - o.wide / 2, "wall"]);
    out.push([o.at - o.wide / 2, (at = o.at + o.wide / 2), o.kind]);
  }
  if (at < long / 2) out.push([at, long / 2, "wall"]);
  return out;
}

/** Every wall of a town, as lines on the ground. */
export function wallsOf(town: Omit<Town, "walls">): Wall[] {
  const walls: Wall[] = town.fences.map((f) => ({ a: f.a, b: f.b, kind: f.tall ? "wall" : "low", wood: false }));
  for (const h of town.houses) {
    const wood = town.wooden || h.kind === "barn";
    const add = (long: number, openings: Opening[], at: (along: number) => Spot) => {
      for (const [from, to, kind] of stretches(long, openings)) if (kind !== "door" && kind !== "gap") walls.push({ a: at(from), b: at(to), kind, wood });
    };
    h.sides.forEach((openings, i) => {
      const { n, t } = SIDES[i], out = sideOut(h, i);
      add(sideLength(h, i), openings, (k) => onGround(h, n.x * out + t.x * k, n.z * out + t.z * k));
    });
    const { inner } = h;
    if (inner) add(h.deep, [inner.door], (k) => onGround(h, inner.x, k));
  }
  return walls;
}
