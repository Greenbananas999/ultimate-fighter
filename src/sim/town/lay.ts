/**
 * Lays out the four towns. The north side of the street is drawn from chance, and the south side is the same turned
 * half round, so whoever starts at the left end has exactly the same town in front of him as the man at the right end.
 */
import { gap, type Spot } from "../cover/ground";
import { between, makeRng, type Rng } from "../rng";
import { onGround, wallsOf, type Fence, type House, type Opening, type Thing, type Town, type TownId } from "./plan";

/** Every town comes in this many layouts. The fight's seed picks one. */
export const LAYOUTS = 8;

/** Sizes in metres, chances from 0 to 1. */
interface Style {
  /** From the middle of the street to the house fronts. */
  street: number;
  wide: [number, number];
  deep: [number, number];
  /** Between one house and the next, and how far some houses stand back from the street. */
  alley: [number, number];
  back: number;
  /** How far houses are turned out of line with the street, at most (radians). */
  twist: number;
  /** Chance that a place in a wall has a window. */
  windows: number;
  /** How hard the houses have been hit: least and most. */
  ruin: [number, number];
  barns: number;
  /** Chance that a house has a walled yard behind it, how deep the yard is, and whether its wall is too tall to see over. */
  yards: number;
  yard: [number, number];
  tallYards: boolean;
  /** Wattle, daub and boards, which a modern rifle bullet goes through. */
  wooden: boolean;
  /** What stands about in the street and the yards: [name, tall, wood, radius]. */
  things: [string, boolean, boolean, number][];
}

const STYLES: Record<TownId, Style> = {
  medieval: {
    street: 4.1, wide: [6, 8.2], deep: [5.2, 6.2], alley: [2.4, 3.6], back: 1.5, twist: 0.07, windows: 0.68, ruin: [0, 0], barns: 0.12, yards: 0.55, yard: [4, 5.5], tallYards: false, wooden: true,
    things: [["cart", false, true, 0.95], ["barrels", false, true, 0.8], ["woodpile", false, true, 0.95], ["well", false, false, 0.85], ["hay", false, true, 0.9], ["tree", true, true, 0.4]],
  },
  hamlet: {
    street: 4.3, wide: [6.4, 8.6], deep: [5.4, 6.4], alley: [2.8, 4.4], back: 1.8, twist: 0.05, windows: 0.72, ruin: [0, 0], barns: 0.34, yards: 0.8, yard: [4, 6], tallYards: false, wooden: false,
    things: [["bales", false, true, 0.95], ["trough", false, false, 0.85], ["woodpile", false, true, 0.95], ["cart", false, true, 0.95], ["churns", false, false, 0.7], ["tree", true, true, 0.4]],
  },
  ww2: {
    street: 4.2, wide: [6.6, 9], deep: [5.6, 6.6], alley: [2.2, 3.2], back: 0.8, twist: 0.02, windows: 0.8, ruin: [0.35, 1], barns: 0, yards: 0.5, yard: [4, 5.5], tallYards: false, wooden: false,
    things: [["rubble", false, false, 1], ["sandbags", false, false, 0.95], ["rubble", false, false, 1], ["hedgehog", false, false, 0.7], ["barrels", false, true, 0.75], ["lamp", true, false, 0.3]],
  },
  iraq: {
    street: 4.2, wide: [6.4, 8.8], deep: [5.6, 6.6], alley: [2.2, 3.4], back: 1, twist: 0.02, windows: 0.68, ruin: [0, 0.3], barns: 0, yards: 0.85, yard: [4, 5.5], tallYards: true, wooden: false,
    things: [["barrier", false, false, 0.95], ["drums", false, false, 0.75], ["rubble", false, false, 1], ["blocks", false, false, 0.9], ["pole", true, true, 0.3], ["palm", true, true, 0.35]],
  },
};

const DOOR = 1.15, WINDOW = 1.1, BARN_DOOR = 2.3, GATE = 1.5;
/** One place for a door or window every so many metres of wall, and bare wall left at each corner. */
const EVERY = 1.75, CORNER = 0.75;
/** The street is lined with houses this far each way from the middle, and nobody has business beyond the back lane. */
const REACH = 21;
/** In a town square (fights without guns), nothing stands nearer the middle than this. */
const SQUARE = 9.5;
/** The strip down the middle of the street where the fighters walk in is left clear: half its width. */
const LANE = 1.5;

const pickFrom = <T>(rng: Rng, list: T[]) => list[Math.floor(rng() * list.length)];

/** The places along a wall where a door or window can go. */
function places(long: number): number[] {
  const room = long - CORNER * 2, n = Math.max(1, Math.floor(room / EVERY));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * room);
}

function house(rng: Rng, s: Style, x: number, z: number, wide: number, deep: number): House {
  const barn = rng() < s.barns, ruin = between(rng, ...s.ruin), sideDoor = rng() < 0.4 ? (rng() < 0.5 ? 1 : 3) : 0;
  const sides = [wide, deep, wide, deep].map((long, side) => {
    // Every house can be entered from the street and from the back, and some from the alley too.
    const at = places(long), door = side % 2 === 0 || side === sideDoor ? Math.floor(rng() * at.length) : -1, out: Opening[] = [];
    at.forEach((k, i) => {
      const roll = rng(), hit = rng() < ruin * 0.45, wreck = rng();
      if (i === door) out.push(barn && side % 2 === 0 ? { at: Math.max(-1, Math.min(1, k)) * Math.max(0, long / 2 - BARN_DOOR / 2 - CORNER), wide: BARN_DOOR, kind: "door" } : { at: k, wide: DOOR, kind: "door" });
      else if (barn && door >= 0) return;
      else if (hit) out.push({ at: k, wide: between(rng, 1.2, 1.6), kind: wreck < 0.35 ? "gap" : "low" });
      else if (roll < s.windows * (side === 0 ? 1.25 : side === 2 ? 0.85 : 0.75) * (barn ? 0.4 : 1)) out.push({ at: k, wide: WINDOW, kind: "window" });
    });
    return out;
  }) as House["sides"];
  // A wall inside, where it doesn't run into a door or window.
  let inner: House["inner"] = null;
  if (!barn && wide > 6.6) {
    const taken = [...sides[0], ...sides[2].map((o) => ({ ...o, at: -o.at }))];
    const free = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2].filter((k) => taken.every((o) => Math.abs(o.at - k) > o.wide / 2 + 0.5));
    if (free.length) inner = { x: free[0], door: { at: (rng() < 0.5 ? 1 : -1) * between(rng, 0.2, deep / 2 - 1.3), wide: DOOR, kind: "door" } };
  }
  return { x, z, turn: (rng() - 0.5) * 2 * s.twist, wide, deep, sides, inner, ruin, seed: Math.floor(rng() * 1e6), kind: barn ? "barn" : "house" };
}

/** Walls round the ground behind a house, with a gate. */
function yard(rng: Rng, s: Style, h: House): Fence[] {
  const long = between(rng, ...s.yard), w = h.wide / 2 - 0.15, d = h.deep / 2, gate = between(rng, -w + 1.4, w - 1.4), side = rng() < 0.5 ? 1 : -1, tall = s.tallYards;
  const at = (x: number, z: number) => onGround(h, x, -d - z), line = (a: Spot, b: Spot): Fence => ({ a, b, tall });
  return [
    line(at(side * w, 0), at(side * w, long)), line(at(side * w, long), at(gate + (side * GATE) / 2, long)), line(at(gate - (side * GATE) / 2, long), at(-side * w, long)),
    // (The other side is open next to the house: a second way in.)
    line(at(-side * w, long), at(-side * w, GATE)),
  ];
}

function thing(rng: Rng, s: Style, x: number, z: number, only?: "low"): Thing {
  const [what, tall, wood, r] = pickFrom(rng, s.things.filter((t) => !only || !t[1]));
  return { x, z, r, tall, stuff: wood ? "wood" : "stone", what, turn: rng() * Math.PI * 2 };
}

/** The same thing turned half round the middle of the town. */
const across = <T extends Spot>(p: T): T => ({ ...p, x: -p.x, z: -p.z });

function build(id: TownId, layout: number, square: boolean): Town {
  const s = STYLES[id], rng = makeRng(layout * 7919 + id.length * 104729 + 17), houses: House[] = [], fences: Fence[] = [], things: Thing[] = [];
  const front = square ? SQUARE : s.street;
  for (let x = -REACH + between(rng, -1, 1); x < REACH - 4; ) {
    const wide = between(rng, ...s.wide), deep = between(rng, ...s.deep), middle = x + wide / 2;
    const h = house(rng, s, middle, -(front + deep / 2 + rng() * rng() * s.back), wide, deep), yards = rng() < s.yards;
    houses.push(h);
    if (yards) fences.push(...yard(rng, s, h));
    // Something in the yard or behind the house, now and then something at the mouth of the alley.
    if (rng() < 0.7) things.push(thing(rng, s, middle + between(rng, -1.5, 1.5), h.z - deep / 2 - between(rng, 2, 2.8), "low"));
    x += wide + between(rng, ...s.alley);
  }
  // Along the street itself.
  for (let x = -between(rng, 14, 17); x < 18; x += between(rng, 5, 8)) things.push(thing(rng, s, x, -between(rng, LANE + 1, front - 1.1), square ? "low" : undefined));
  const all = { id, houses: [...houses, ...houses.map((h) => ({ ...across(h), turn: h.turn + Math.PI }))], fences: [...fences, ...fences.map((f) => ({ ...f, a: across(f.a), b: across(f.b) }))], things: [] as Thing[], wooden: s.wooden };
  const walls = wallsOf(all);
  for (const t of things) {
    const twin = { ...across(t), turn: t.turn + Math.PI };
    const near = (w: { a: Spot; b: Spot }) => toWall(t, w.a, w.b) < t.r + 0.75;
    if (walls.some(near) || gap(t, twin) < t.r * 2 + 1.6 || all.things.some((o) => gap(o, t) < o.r + t.r + 1.4)) continue;
    if (square && Math.abs(t.z) < SQUARE - 2.5) continue;
    all.things.push(t, twin);
  }
  return { ...all, walls };
}

/** How far a spot is from a length of wall. */
export function toWall(p: Spot, a: Spot, b: Spot): number {
  const dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * u - p.x, a.z + dz * u - p.z);
}

const built = new Map<string, Town>();
/** `square` = houses round an open green instead of along a street, for fights without guns. */
export function layTown(id: TownId, layout: number, square = false): Town {
  const key = `${id} ${layout % LAYOUTS} ${square}`;
  return built.get(key) ?? built.set(key, build(id, layout % LAYOUTS, square)).get(key)!;
}
