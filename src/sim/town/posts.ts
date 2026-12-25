/** The places in a town worth fighting from: beside doors, under windows, at the corners of houses, behind broken walls. */
import type { Piece, Spot } from "../cover/ground";
import { onGround, SIDES, sideLength, sideOut, type Fence, type House, type Town } from "./plan";
import type { Ways } from "./ways";

/**
 * A place to fight from. Here `x`, `z` is where the man himself stands when he is out of sight. `peek` is where he
 * steps to look and shoot. Posts that aren't `tall` are behind something low (a window sill, a yard wall): there he ducks.
 */
export interface Post extends Piece {
  peek: Spot;
  /** The wall he hides behind runs through here, and the enemy is on the side `out` points to. */
  at: Spot;
  out: Spot;
  /** Which house he is inside, or -1. */
  inside: number;
}
export const isPost = (p: Piece): p is Post => "peek" in p;

/** How far his middle is from the wall, how far from the edge he hides, and how far past it he steps to shoot (metres). */
const HUG = 0.55, BACK = 0.5, PAST = 0.24;
/** One place behind a yard wall every so many metres. */
const ALONG = 2.4;

const plus = (p: Spot, a: Spot, k: number, b: Spot = p, l = 0): Spot => ({ x: p.x + a.x * k + (l ? b.x * l : 0), z: p.z + a.z * k + (l ? b.z * l : 0) });
const minus = (a: Spot): Spot => ({ x: -a.x, z: -a.z });

export function postsOf(town: Town, ways: Ways): Post[] {
  const out: Post[] = [], stuff = (h?: House) => (h && (town.wooden || h.kind === "barn") ? "wood" as const : "stone" as const);
  const add = (p: Post) => { if (ways.free(p, 0.4) && ways.free(p.peek, 0.2) && ways.clear(p, p.peek) && out.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 0.25 || Math.hypot(q.peek.x - p.peek.x, q.peek.z - p.peek.z) > 0.25)) out.push(p); };
  /** Behind something low, looking over it towards `n`. */
  const low = (at: Spot, n: Spot, inside: number, h?: House) => {
    const me = plus(at, n, -HUG);
    add({ ...me, r: 0, tall: false, stuff: stuff(h), peek: me, at, out: n, inside });
  };
  /** Beside the edge of a wall at `edge` that goes on in the direction `t`, looking round it towards `n`. */
  const round = (edge: Spot, t: Spot, n: Spot, inside: number, h?: House) => {
    add({ ...plus(edge, t, BACK, n, -HUG), r: 0, tall: true, stuff: stuff(h), peek: plus(edge, t, -PAST, n, -HUG), at: edge, out: n, inside });
  };
  town.houses.forEach((h, k) => {
    const dir = (d: Spot) => onGround({ x: 0, z: 0, turn: h.turn }, d.x, d.z);
    h.sides.forEach((openings, i) => {
      const n = dir(SIDES[i].n), t = dir(SIDES[i].t), d = sideOut(h, i), on = (along: number) => onGround(h, SIDES[i].n.x * d + SIDES[i].t.x * along, SIDES[i].n.z * d + SIDES[i].t.z * along);
      for (const o of openings) {
        if (o.kind === "window" || o.kind === "low") {
          low(on(o.at), n, k, h);
          low(on(o.at), minus(n), -1, h);
        } else for (const s of [-1, 1]) {
          round(on(o.at + (s * o.wide) / 2), s > 0 ? t : minus(t), n, k, h);
          round(on(o.at + (s * o.wide) / 2), s > 0 ? t : minus(t), minus(n), -1, h);
        }
      }
      // Outside, at each end of the wall: round the corner of the house.
      const long = sideLength(h, i) / 2;
      for (const s of [-1, 1]) round(on(s * long), s > 0 ? minus(t) : t, minus(n), -1, h);
    });
    if (h.inner) for (const s of [-1, 1]) for (const face of [-1, 1]) {
      const { x, door } = h.inner;
      round(onGround(h, x, door.at + (s * door.wide) / 2), dir({ x: 0, z: s }), dir({ x: face, z: 0 }), k, h);
    }
  });
  for (const f of town.fences) fence(f, low, round);
  return out;
}

function fence({ a, b, tall }: Fence, low: (at: Spot, n: Spot, inside: number) => void, round: (edge: Spot, t: Spot, n: Spot, inside: number) => void) {
  const long = Math.hypot(b.x - a.x, b.z - a.z), t = { x: (b.x - a.x) / long, z: (b.z - a.z) / long }, n = { x: -t.z, z: t.x };
  if (tall) return [n, minus(n)].forEach((side) => { round(a, t, side, -1); round(b, minus(t), side, -1); });
  const many = Math.max(1, Math.round(long / ALONG));
  for (let i = 0; i < many; i++) for (const side of [n, minus(n)]) low(plus(a, t, ((i + 0.5) / many) * long), side, -1);
}
