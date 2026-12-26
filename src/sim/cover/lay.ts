/** Lays out the cover of one of the bigger maps, from the list in balance.ts. */
import { MAP_COVER, SQUAD, spreadOut } from "../balance";
import { between, type Rng } from "../rng";
import { gap, type Piece } from "./ground";
import { GROUPS, THINGS, type Group, type Look, type MapName, type Part } from "./things";

/** Room to walk between two things that don't belong together, and round the spots where the fighters start (metres). */
const ROOM = 1.5, START_ROOM = 2.2;
const TRIES = 60;

/**
 * Both ends get the same, turned half round. With a `lane`, everything keeps that many metres clear of the straight line
 * between the fighters: for a duel without guns, where these things are only scenery.
 */
export function layMap(map: MapName, distance: number, rng: Rng, lane = 0): Piece[] {
  const half = distance / 2, wide = SQUAD.HALF_WIDTH * spreadOut(distance), pieces: Piece[] = [];
  const list = Object.entries(MAP_COVER[map]) as [string, number][], singles = list.filter(([name]) => name in THINGS).flatMap(([name, n]) => Array<Look>(n).fill(name as Look));

  /** Put a group down at (x, z) if there is room, with its twin at the other end. */
  const put = (parts: Part[], x: number, z: number, twin: boolean): boolean => {
    const own = parts.map((p): Piece => ({ ...THINGS[p.look], look: p.look, x: x + p.x, z: z + p.z, ...(p.turn === undefined ? {} : { turn: p.turn }) }));
    const other = twin ? own.map((p): Piece => ({ ...p, x: -p.x, z: -p.z, ...(p.turn === undefined ? {} : { turn: p.turn + Math.PI }) })) : [];
    const free = (p: Piece, others: Piece[]) => others.every((q) => gap(p, q) > p.r + q.r + ROOM) && [-half, half].every((s) => Math.hypot(p.x - s, p.z) > p.r + START_ROOM) && (!lane || Math.abs(p.z) - p.r >= lane);
    if (!own.every((p) => free(p, [...pieces, ...other]))) return false;
    pieces.push(...own, ...other);
    return true;
  };
  /** Try spots between two shares of the way from the middle to a fighter, on the side `hand` for as long as there is a chance there. */
  const place = (make: (hand: number) => Part[], [near, far]: [number, number], hand: number, across: boolean) => {
    for (let k = 0; k < TRIES; k++) {
      const side = k < TRIES / 2 ? hand : -hand, parts = make(side), reach = Math.max(...parts.map((p) => Math.abs(p.z) + THINGS[p.look].r));
      const least = lane ? lane + reach : 1.2 + reach * 0.4, most = Math.max(least, wide - reach + 0.6) + (lane ? 3 : 0);
      if (put(parts, half * between(rng, near, far), across && !lane ? 0 : side * between(rng, least, most), true)) return;
    }
  };

  let hand = rng() < 0.5 ? 1 : -1;
  for (const [name, n] of list) {
    const group = (GROUPS as Record<string, Group>)[name];
    if (!group) continue;
    for (let i = 0; i < n; i++) {
      const parts = (side: number): Part[] => group.parts(rng).map((p) => {
        // Beside a duel without guns, rows run along the way the fighters come instead of across it.
        if (group.across) return lane ? { ...p, x: p.z, z: p.x, turn: Math.PI / 2 } : p;
        return { ...p, z: p.z * side, ...(p.turn === undefined ? {} : { turn: side > 0 ? p.turn : Math.PI - p.turn }) };
      });
      // (Several of a kind are spread out between the middle and the ends.)
      const [a, b] = group.from, step = (b - a) / n;
      if (group.single) put(parts(1), 0, lane ? -(lane + 2) : 0, false);
      else place(parts, [a + step * i, a + step * (i + 1)], hand, !!group.across);
      hand = -hand;
    }
  }
  // The rest one by one, from the ends (so that nobody has far to run at the start) to the middle, in no order of kind.
  for (let i = singles.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [singles[i], singles[k]] = [singles[k], singles[i]];
  }
  singles.forEach((look, i) => {
    const far = 0.9 - (i * 0.85) / singles.length;
    place(() => [{ look, x: 0, z: 0 }], [far - 0.8 / singles.length, far], hand, false);
    hand = -hand;
  });
  return pieces;
}
