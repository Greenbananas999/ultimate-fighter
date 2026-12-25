/** A town as a place to fight: what can be seen from where, which corner hides a man, and how he gets to the next house. */
import { DUEL_COVER as C, DUEL_TOWN as T } from "../balance";
import { ALL, behind, gap, NONE, offLine, roundTheSide, shareOf, type Body, type Ground, type Piece, type Showing, type Spot } from "../cover/ground";
import type { Thing, Town } from "./plan";
import { isPost, postsOf } from "./posts";
import { Ways } from "./ways";

const made = new WeakMap<Town, { ways: Ways; pieces: Piece[]; rows: Rows }>();

const NOTHING: number[] = [];
/** The walls as plain rows of numbers, which is much quicker to go through: where each starts, how far it goes, and whether it is a full wall. */
type Rows = Float64Array;
const rowsOf = (town: Town): Rows => Float64Array.from(town.walls.flatMap(({ a, b, kind }) => [a.x, a.z, b.x - a.x, b.z - a.z, kind === "wall" ? 1 : 0]));

/** Yard walls, window sills and low things that a line crosses (how far along, 0 to 1), or null if a wall or tree blocks it. */
function line(rows: Rows, things: Thing[], a: Spot, b: Spot, but: Piece | null = null): number[] | null {
  const ax = a.x, az = a.z, dx = b.x - ax, dz = b.z - az;
  let low = NOTHING;
  for (let i = 0; i < rows.length; i += 5) {
    const wx = rows[i] - ax, wz = rows[i + 1] - az, ex = rows[i + 2], ez = rows[i + 3];
    // Which side of the line are its two ends? If both on the same side, it isn't crossed.
    const p = dx * wz - dz * wx, q = p + dx * ez - dz * ex;
    if (p > 0 === q > 0) continue;
    const u = (wx * ez - wz * ex) / (dx * ez - dz * ex);
    if (u <= 0 || u >= 1) continue;
    if (rows[i + 4]) return null;
    low = [...low, u];
  }
  for (const t of things) {
    const px = t.x - ax, pz = t.z - az, long = dx * dx + dz * dz, u = (px * dx + pz * dz) / long;
    if (u <= 0 || u >= 1 || t === but || (px - dx * u) ** 2 + (pz - dz * u) ** 2 > t.r * t.r) continue;
    if (t.tall) return null;
    low = [...low, u];
  }
  return low;
}

export function townGround(town: Town): Ground {
  let known = made.get(town);
  if (!known) {
    const ways = new Ways(town);
    made.set(town, (known = { ways, pieces: [...town.things, ...postsOf(town, ways)], rows: rowsOf(town) }));
  }
  const { ways, pieces, rows } = known, see = (a: Spot, b: Spot, but?: Piece | null) => line(rows, town.things, a, b, but), on = new Map<Spot, { goal: Spot; by: Spot[] }>();
  const at = (m: Body): Spot => (m.behind && m.pose === "up" && isPost(m.behind) ? m.behind.peek : m);
  /** The thing he looks round or over (posts are handled by where his head is). */
  const own = (m: Body) => (m.pose === "up" ? m.behind : null);

  return {
    pieces, town: true, best: T.INDOORS, at,
    showing(from, m) {
      const a = at(from), b = at(m), long = gap(a, b), hidden = { parts: NONE, share: 0, by: m.behind }, up = m.pose === "up", low = m.pose === "crouch" || m.pose === "down";
      const crossed = see(a, b, own(from) ?? own(m)), mine = m.behind;
      if (!crossed) return hidden;
      let parts: Showing = low ? C.SHOWS.crouched : ALL, by: Piece | null = null;
      // Leaning out: only what is past the edge shows, unless the other man has come round to his side of the wall.
      if (up && mine?.tall && (isPost(mine) ? !see(a, mine) : offLine(mine, a, b) <= mine.r)) [parts, by] = [C.SHOWS.roundTall, mine];
      for (const u of crossed) {
        if (u * long < T.AT_THE_SILL && from.pose !== "crouch" && from.pose !== "down") continue; // he is looking out over it
        by = mine;
        if ((1 - u) * long < T.AT_THE_SILL) {
          if (low) return hidden;
          parts = up ? C.SHOWS.overLow : C.SHOWS.farLow;
        } else if (parts === ALL) parts = C.SHOWS.farLow;
      }
      return { parts, share: shareOf(parts), by };
    },
    views: (m, spot) => see(at(m), spot, own(m)) !== null,
    clear: (a, b) => ways.clear(a, b),
    behind: (p, threat) => (isPost(p) ? p : behind(p, threat)),
    hides(p, threat) {
      if (!isPost(p)) return true;
      const crossed = see(threat, p), long = gap(threat, p);
      return !crossed || (!p.tall && crossed.some((u) => (1 - u) * long < T.AT_THE_SILL));
    },
    against(p, me, threat, gun) {
      const to = isPost(p) ? p.peek : behind(p, threat);
      let cost = isPost(p) && p.inside >= 0 ? -T.INDOORS : 0;
      if (gun && !see(to, threat, p)) cost += T.BLIND;
      for (const u of [0.35, 0.65, 0.95]) if (see({ x: me.x + (to.x - me.x) * u, z: me.z + (to.z - me.z) * u }, threat)) cost += T.IN_SIGHT / 3;
      return cost;
    },
    runs(me) {
      const far = ways.distances(me);
      return (p, to) => (gap(me, to) > C.LONGEST_DASH ? Infinity : isPost(p) ? far(p) : ways.route(me, to).long);
    },
    flank(me, target, most) {
      const run = ways.distances(me);
      let best: Spot | null = null, cost = Infinity;
      for (const p of pieces) {
        if (!isPost(p)) continue;
        const d = gap(p.peek, target);
        if (d < T.FLANK_FROM[0] || d > T.FLANK_FROM[1] || gap(p, me) > most || !see(p.peek, target)) continue;
        const long = run(p), c = long + Math.abs(d - C.SURE_SHOT) * 0.5 - roundTheSide(p.peek, me, target) * 7;
        if (long <= most && c < cost) [best, cost] = [p.peek, c];
      }
      return best;
    },
    walk(m, to, step) {
      // (A copy: the goal may be the enemy himself, who goes on walking.)
      const goal = ways.beside({ x: to.x, z: to.z }, m);
      if (Math.abs(m.x - goal.x) < 0.01 && Math.abs(m.z - goal.z) < 0.01) return true;
      let way = on.get(m);
      if (!way || gap(way.goal, goal) > 0.6 || !way.by.length) on.set(m, (way = { goal: { x: goal.x, z: goal.z }, by: ways.route(m, goal).by }));
      while (way.by.length) {
        const last = way.by.length === 1, end = way.by[0], next = last && gap(end, goal) > 0.02 && ways.clear(m, goal) ? goal : end, d = gap(m, next);
        if (d > step) {
          m.x += ((next.x - m.x) / d) * step;
          m.z += ((next.z - m.z) / d) * step;
          return false;
        }
        m.x = next.x;
        m.z = next.z;
        step -= d;
        way.by.shift();
        if (last) return true;
      }
      return false;
    },
    giveGround(m, goal, step) {
      const d = gap(m, goal) || 1, to = { x: m.x + ((goal.x - m.x) / d) * step, z: m.z + ((goal.z - m.z) / d) * step };
      if (ways.free(to) && ways.clear(m, to)) { m.x = to.x; m.z = to.z; }
    },
  };
}
