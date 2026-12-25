/** Keeps the fighters out of the walls of a town. The fight already does; this is for the lunges and sidesteps the replay adds. */
import type { Spot } from "../../sim/cover/ground";
import type { Town } from "../../sim/town/plan";

/** Nobody's middle goes nearer to a wall, or to the surface of a cart or a tree, than this (metres). */
const CLEAR = 0.34;
/** The limit doesn't bite all at once, or he would jump as he passes the end of a wall: it comes on over this much (metres). */
const SOFT = 0.3;
/** A foot is put down no nearer to the middle of a wall, or to the surface of a thing, than this (metres). */
const FOOT_CLEAR = 0.2;

export class Footing {
  constructor(private town: Town) {}

  /** The walls that come within `d` metres of a spot, and perhaps a few more. (This is asked thousands of times before a replay starts.) */
  private *near(p: Spot, d: number) {
    for (const w of this.town.walls) {
      const { a, b } = w;
      if ((a.x > p.x + d && b.x > p.x + d) || (a.x < p.x - d && b.x < p.x - d) || (a.z > p.z + d && b.z > p.z + d) || (a.z < p.z - d && b.z < p.z - d)) continue;
      yield w;
    }
  }

  /** How far it is from here to the nearest wall or thing (metres, at most 4). */
  room(p: Spot): number {
    let near = 4;
    for (const w of this.near(p, near)) near = Math.min(near, off(p, w.a, w.b));
    for (const t of this.town.things) near = Math.min(near, apart(p, p, t, t) - t.r);
    return near;
  }

  /** Go from `from` (where the fight has him) towards `to`, but only as far as the walls leave room for. */
  reach(from: Spot, to: Spot, clear = CLEAR, soft = SOFT): Spot {
    const dx = to.x - from.x, dz = to.z - from.z, long = Math.hypot(dx, dz);
    if (long < 1e-4) return to;
    let share = 1;
    const mind = (now: number, on: number) => {
      // `now` = how far he is from it to begin with, `on` = the nearest he would come to it on the way.
      const least = Math.min(clear, now), free = Math.max(0, Math.min(1, (on - least + soft) / soft));
      if (free < 1) share = Math.min(share, free + (1 - free) * Math.min(1, (now - least) / long));
    };
    for (const { a, b } of this.near(from, long + clear)) {
      const now = apart(from, from, a, b);
      if (now < long + clear) mind(now, apart(from, to, a, b));
    }
    for (const t of this.town.things) mind(apart(from, from, t, t) - t.r, apart(from, to, t, t) - t.r);
    return { x: from.x + dx * share, z: from.z + dz * share };
  }
  /** Where a foot meant for `to` comes down, with his body at `body`. */
  foothold(body: Spot, to: Spot): Spot {
    return this.reach(body, to, FOOT_CLEAR, 0.01);
  }
}

const off = (p: Spot, a: Spot, b: Spot): number => {
  const dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u);
};
/** The shortest distance between two lines on the ground, a-b and c-d (0 if they cross). Either may be a single spot. */
function apart(a: Spot, b: Spot, c: Spot, d: Spot): number {
  const side = (p: Spot, q: Spot, r: Spot) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  return Math.min(off(a, c, d), off(b, c, d), off(c, a, b), off(d, a, b));
}
