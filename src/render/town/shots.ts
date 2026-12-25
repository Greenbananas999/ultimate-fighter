/**
 * The camera plan for a fight from house to house. Walls would be in the way of a camera that simply follows the men,
 * so the whole film is laid out beforehand, the way a crew would: for each stretch of the fight, who is worth watching,
 * and then the spot with the best clear view of him for as long as possible: behind him in the room, outside his
 * window, or down the street he runs along.
 */
import type { Choreo, Stance } from "../duelChoreo";
import type { FilmEdit } from "../duelEdit";
import type { Solid } from "./solid";

type Kind = "hero" | "wide" | "shoulder" | "run" | "load" | "fight" | "kill" | "struck" | "fallen" | "aftermath";
type Spot3 = [number, number, number];
export interface Shot {
  kind: Kind;
  /** Whom it is about (null = both). */
  on: 0 | 1 | null;
  /** Replay seconds. */
  from: number;
  to: number;
  /** Where the camera is at the start, how far it drifts by the end, and whether it runs along with the man. */
  at: Spot3;
  drift: Spot3;
  rides: boolean;
  /** Where the man was when the shot began (for shots that run along). */
  origin: Spot3;
  /** How wide the lens is (degrees). */
  lens: number;
}

/** Shots last between these times (seconds). Only a man shot dead from a distance is worth cutting away for sooner. */
const HOLD = 2, LONGEST = 7;
/** The last cut before a killing blow comes at least this long before it (seconds), so the blow itself is seen from one place. */
const SETTLED = 1.4;
/** This close, with nothing between them, it is a fight man to man (metres). */
const HAND_TO_HAND = 5;
/** The camera stays on a dying man this long, until he is down, and on one who is only hit this long (seconds). */
const FALLEN = 2.6, STRUCK = 1.2;
/** The cut to a man shot from a distance comes this long before the bullet does (seconds). */
const CUT_BEFORE = 0.04;
/** How far the camera's own place has to be from any wall, and from the man (metres). */
const BODY = 0.4, CLOSEST = 1.25;
/** The usual lens, and the widest, used in small rooms (degrees). */
const LENS = 38, WIDEST = 54;
const AROUND = [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]].map(([x, z]) => [x * BODY, z * BODY]);
const STEP = 0.1;

/** For each kind of shot: the best distance (metres), height, how far round from where he looks (radians), and how much that matters. */
const FRAMING: Record<Kind, { far: number; high: number; round: number[]; strict: number }> = {
  hero: { far: 2.9, high: 0.95, round: [0.6], strict: 3 },
  wide: { far: 16, high: 6.5, round: [2.9], strict: 1 },
  shoulder: { far: 2.7, high: 1.65, round: [2.75, 0.75], strict: 1.6 },
  run: { far: 5.2, high: 1.15, round: [0.8, 2.3], strict: 0.7 },
  load: { far: 2.6, high: 1.3, round: [1.3], strict: 1 },
  fight: { far: 4.4, high: 1.2, round: [Math.PI / 2], strict: 1.8 },
  kill: { far: 3.9, high: 0.85, round: [Math.PI / 2], strict: 1.8 },
  struck: { far: 3.4, high: 1.2, round: [0.8], strict: 1 },
  fallen: { far: 3.6, high: 0.95, round: [0.75], strict: 0.8 },
  aftermath: { far: 4.6, high: 0.8, round: [0.5], strict: 1.2 },
};
const ANGLES = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2), NEARNESS = [1, 0.78, 0.6, 1.3, 1.75, 0.46], HEIGHTS = [0, 0.5, 1.2];

/** Lines of sight to either side of the man (radians), and what it costs if something close by is in the way. */
const EDGES = [[-0.09, 1.4], [0.09, 1.4], [-0.2, 1.2], [0.2, 1.2], [-0.42, 0.7], [0.42, 0.7]];
/** Half the width of a man (metres), and what it costs if a door post or a corner hides part of him all the time. */
const SHOULDER = 0.22, PARTLY = 5;
/** Half the thickness of a wall (metres): the view has to pass its corners by this much. */
const THICK = 0.17;
/** What it costs to stand in a doorway, where the frame fills the picture, and how near that is (metres). */
const DOORWAY = 6, IN_FRAME = 0.55;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
interface Moment { t: number; men: [Stance, Stance]; heads: [number, number] }

/** `place` says where both men are at a moment, and `down` when the dying man's body has come to the ground. */
export function planShots(choreo: Choreo, place: (time: number) => [Stance, Stance], down: number | null, edit: FilmEdit, solid: Solid, intro: number, end: number, seed: number): Shot[] {
  const { killTime, loser } = choreo, winner = loser === null ? null : loser === 0 ? 1 : 0, lasts = down === null || killTime === null ? FALLEN : Math.max(FALLEN, down - killTime + 0.55);
  const moments: Moment[] = [];
  for (let k = 0; k * STEP <= intro + end + 0.5; k++) {
    const t = -intro + k * STEP, men = place(t);
    // How high each head is: lower when he ducks, and on the ground once he is down.
    moments.push({ t, men, heads: men.map((m, i) => (i === loser && t > (down ?? killTime! + 1) - 0.3 ? 0.45 : 1.6 - 0.62 * (m.crouch ?? 0))) as [number, number] });
  }
  const at = (t: number) => moments[Math.max(0, Math.min(moments.length - 1, Math.round((t + intro) / STEP)))];
  const gap = ({ men: [a, b] }: Moment) => Math.hypot(a.x - b.x, a.z - b.z);
  const face = ({ men: [a, b] }: Moment) => [0.6, 1.3].every((y) => solid.hit(a.x, y, a.z, b.x, y, b.z) === 1);
  const shots: Shot[] = [];
  const hits = choreo.beats.filter((b) => b.ranged && b.hit && !b.kill);

  /** Who or what is worth watching right now? */
  function wanted(t: number, last: Shot | undefined): [Kind, 0 | 1 | null] {
    if (t < -0.05) return ["hero", t < -intro / 2 - 0.05 ? 0 : 1];
    const m = at(t), near = gap(m) < HAND_TO_HAND && face(m);
    if (killTime !== null && loser !== null && t > killTime - SETTLED - 0.2) {
      if (t > killTime + lasts) return ["aftermath", winner];
      const blow = at(killTime);
      if (gap(blow) < HAND_TO_HAND && face(blow)) return ["kill", null];
      if (t > killTime - CUT_BEFORE - STEP / 2) return ["fallen", loser];
    }
    if (near) return ["fight", null];
    if (t < 1.8 && gap(m) > 9 && !shots.some((s) => s.kind === "wide")) return ["wide", null];
    // (Too late for it once he has been hit.)
    const hit = hits.find((b) => t >= b.release - 0.02 && t < b.impact + (last?.kind === "struck" ? STRUCK : 0.1));
    if (hit) return ["struck", hit.actor === 0 ? 1 : 0];
    const loading = ([0, 1] as const).filter((i) => choreo.guns?.loading(i, t)), runner = edit.runner(t, last?.kind === "run" ? last.on : null), same = (kind: Kind, who: (0 | 1)[]): [Kind, 0 | 1] => [kind, last?.kind === kind && who.includes(last.on as 0) && who.length > 1 ? last.on! : who[0]];
    if (runner !== null) return ["run", runner];
    if (loading.length) return same("load", loading);
    return ["shoulder", choreo.beats.find((b) => b.release > t - 0.4)?.actor ? 1 : 0];
  }

  let t = -intro;
  while (t < end) {
    const [kind, on] = wanted(t, shots[shots.length - 1]);
    // It lasts until something else is worth more.
    let to = t + STEP;
    for (; to < Math.min(end, t + LONGEST); to += STEP) {
      const [next, whom] = wanted(to, { kind, on } as Shot);
      if (next === kind && whom === on) continue;
      if (next === "fallen" || kind === "hero") break;
      if (to - t >= HOLD && !(killTime !== null && to > killTime - SETTLED && to < killTime + lasts)) break;
    }
    if (kind === "aftermath") to = end + 1;
    const shot = stand(kind, on, t, to, shots[shots.length - 1]);
    // (To the moment, because the slow motion starts with the cut.)
    if (wanted(shot.to, shot)[0] === "fallen" && kind !== "fallen") shot.to = killTime! - CUT_BEFORE;
    shots.push(shot);
    t = shot.to;
  }
  return shots;

  /** Find the best place for the camera. */
  function stand(kind: Kind, on: 0 | 1 | null, from: number, to: number, before: Shot | undefined): Shot {
    const f = FRAMING[kind], film: Moment[] = [], every = Math.max(1, Math.round((Math.min(to, end) - from) / STEP / 18));
    for (let k = 0, n = Math.round((Math.min(to, end) - from) / STEP); k <= n; k += every) film.push(at(from + k * STEP));
    const middle = film[film.length >> 1], centre = (m: Moment): Spot3 => (on === null ? [(m.men[0].x + m.men[1].x) / 2, (m.heads[0] + m.heads[1]) / 2 - 0.3, (m.men[0].z + m.men[1].z) / 2] : [m.men[on].x, m.heads[on] - 0.3, m.men[on].z]);
    const path = film.map(centre), start = path[0], hub = kind === "run" ? path[path.length >> 1] : start, seen = on === null ? [0, 1] : [on];
    const me = film[0].men[on ?? 0], foe = film[0].men[on === null ? 1 : 1 - on], last = film[film.length - 1].men[on ?? 0], ahead = Math.atan2(foe.x - me.x, foe.z - me.z);
    const looks = kind === "run" && Math.hypot(last.x - me.x, last.z - me.z) > 0.5 ? Math.atan2(last.x - me.x, last.z - me.z) : on === null || kind === "shoulder" ? ahead : me.yaw;
    const wide = on === null ? gap(middle) : 0, best = kind === "wide" ? wide / 2 + 11 : kind === "fight" || kind === "kill" ? Math.max(f.far, wide * 0.8 + 2.9) : f.far;
    const enough = Math.min(to - from, 3.5);

    /** How long the view stays clear from here (seconds), drifting by `d`. */
    const clear = (c: Spot3, rides: boolean, d: Spot3 = [0, 0, 0]): number => {
      let lost = 0, px = 0, py = 0, pz = 0;
      for (let k = 0; k < film.length; k++) {
        const u = k / Math.max(1, film.length - 1), x = c[0] + d[0] * u + (rides ? path[k][0] - start[0] : 0), y = c[1] + d[1] * u, z = c[2] + d[2] * u + (rides ? path[k][2] - start[2] : 0);
        if ((k === 0 || rides) && !roomy(x, y, z)) return film[k].t - from;
        if (k && rides && solid.hit(px, py, pz, x, y, z, true) < 1) return film[k].t - from;
        [px, py, pz] = [x, y, z];
        const ok = seen.every((i) => {
          const m = film[k].men[i], h = film[k].heads[i];
          return Math.hypot(m.x - x, m.z - z) > CLOSEST && solid.hit(x, y, z, m.x, h, m.z, true) === 1 && solid.hit(x, y, z, m.x, h - 0.38, m.z, true) === 1;
        });
        lost = ok ? 0 : lost + 1;
        // (A post that he passes behind for a moment doesn't matter.)
        if (lost * every * STEP > 0.25 || (lost && k === 0)) return film[k].t - from - (lost - 1) * every * STEP;
      }
      return to - from;
    };
    /** How much of that time a shoulder or the top of his head is hidden (0 to 1). */
    const partly = (c: Spot3, rides: boolean, long: number, d: Spot3 = [0, 0, 0]): number => {
      const shown = film.slice(0, Math.max(1, Math.ceil((film.length * long) / Math.max(STEP, to - from)))), few = [...new Set([0, 0.33, 0.67, 1].map((u) => Math.round(u * (shown.length - 1))))];
      const bad = few.filter((k) => seen.some((i) => {
        const u = k / Math.max(1, film.length - 1), m = film[k].men[i], h = film[k].heads[i], x = c[0] + d[0] * u + (rides ? path[k][0] - start[0] : 0), y = c[1] + d[1] * u, z = c[2] + d[2] * u + (rides ? path[k][2] - start[2] : 0);
        const dx = m.x - x, dz = m.z - z, far = Math.hypot(dx, dz) || 1, px = -dz / far, pz = dx / far;
        return [[1, -0.38], [-1, -0.38], [0, 0.2]].some(([p, q]) => solid.hit(x + px * p * THICK, y, z + pz * p * THICK, m.x + px * p * SHOULDER, h + q, m.z + pz * p * SHOULDER, true) < 1);
      }));
      return bad.length / few.length;
    };
    const roomy = (x: number, y: number, z: number) => AROUND.every(([p, q]) => solid.hit(x - p, y, z - q, x + p, y, z + q, true) === 1) && solid.hit(x, y - BODY, z, x, y + BODY, z) === 1;

    let top = -Infinity, choice: { at: Spot3; rides: boolean; long: number } | null = null;
    const favourite = f.round[(seed + shots.length) % f.round.length], rounds = [...new Set([...f.round.flatMap((r) => [r, -r]), ...ANGLES.map(wrap)])];
    for (const rides of kind === "run" ? [true, false] : [false]) for (const round of rounds) for (const k of NEARNESS) for (const up of HEIGHTS) {
      const far = best * k, high = f.high + up * (kind === "wide" ? 1.6 : 1), a = looks + round;
      if (far < CLOSEST + 0.1) continue;
      // How good a picture would it be?
      let score = -f.strict * Math.min(...f.round.map((r) => Math.abs(wrap(Math.abs(round) - r)) + (r === favourite ? 0 : 0.35))) - 1.6 * Math.abs(Math.log(k)) - up * 0.55 + (rides ? 0.5 : 0);
      const c: Spot3 = [hub[0] + Math.sin(a) * far, high, hub[2] + Math.cos(a) * far];
      if (rides) { c[0] += start[0] - hub[0]; c[2] += start[2] - hub[2]; }
      // Two pictures of one man from nearly the same side look like a jump.
      if (before && before.on === on && Math.abs(wrap(Math.atan2(before.at[0] - start[0], before.at[2] - start[2]) - Math.atan2(c[0] - start[0], c[2] - start[2]))) < 0.6) score -= 2.4;
      // The enemy in the same picture is worth a lot.
      if (kind === "shoulder" && Math.abs(wrap(Math.atan2(foe.x - c[0], foe.z - c[2]) - Math.atan2(me.x - c[0], me.z - c[2]))) < 0.6 && solid.hit(c[0], c[1], c[2], foe.x, 1.4, foe.z, true) === 1) score += 1.5;
      // Two men have to fit in the picture together.
      if (on === null) for (const m of [me, foe]) {
        const flat = Math.hypot(m.x - c[0], m.z - c[2]), side = Math.abs(wrap(Math.atan2(m.x - c[0], m.z - c[2]) - Math.atan2(start[0] - c[0], start[2] - c[2]))), down = Math.atan2(high - 0.9, flat) - Math.atan2(high - start[1], Math.hypot(start[0] - c[0], start[2] - c[2]));
        if (side > 0.42 || down > 0.24) score -= 5;
      }
      if (score + 10 <= top) continue;
      if (solid.inWall(c[0], c[2], IN_FRAME)) score -= DOORWAY;
      if (score + 10 <= top) continue;
      // A wall close by at the edge of the picture hides half of it.
      const to = Math.atan2(start[0] - c[0], start[2] - c[2]), away = Math.hypot(start[0] - c[0], start[2] - c[2]);
      for (const [side, worth] of EDGES) {
        const open = Math.abs(side) < 0.1 ? away * 0.92 : Math.min(2.6, away * 0.8);
        if (solid.hit(...c, c[0] + Math.sin(to + side) * open, c[1], c[2] + Math.cos(to + side) * open, true) < 1) score -= worth;
      }
      const long = clear(c, rides);
      score += 10 * Math.min(1, long / enough);
      if (score > top) score -= PARTLY * partly(c, rides, long);
      if (score > top) [top, choice] = [score, { at: c, rides, long }];
    }
    const c = choice!, base = { kind, on, from, rides: c.rides, origin: start, at: c.at };
    // The camera is never quite still: it drifts round him, if there is room.
    const dx = c.at[0] - hub[0], dz = c.at[2] - hub[2], swing = kind === "hero" ? 0 : (kind === "fight" || kind === "kill" || kind === "aftermath" ? 0.32 : 0.14) * Math.min(1, (Math.min(to, end) - from) / 4), nearer = kind === "aftermath" ? 1.35 : kind === "hero" ? 0.84 : kind === "wide" ? 0.8 : 0.94;
    let drift: Spot3 = [0, 0, 0];
    for (const s of (seed + shots.length) % 2 ? [swing, -swing] : [-swing, swing]) {
      const cos = Math.cos(s), sin = Math.sin(s), d: Spot3 = [(dx * cos + dz * sin) * nearer - dx, kind === "wide" ? -1.5 : 0, (dz * cos - dx * sin) * nearer - dz];
      if (solid.hit(...c.at, c.at[0] + d[0], c.at[1] + d[1], c.at[2] + d[2], true) === 1 && roomy(c.at[0] + d[0], c.at[1] + d[1], c.at[2] + d[2]) && clear(c.at, c.rides, d) >= c.long && partly(c.at, c.rides, c.long, d) <= partly(c.at, c.rides, c.long)) { drift = d; break; }
    }
    // Leave when he goes out of sight.
    const until = kind === "aftermath" ? to : Math.max(Math.min(to, from + c.long), Math.min(to, from + HOLD)), far = Math.hypot(dx, dz);
    return { ...base, to: until, drift, lens: kind === "wide" ? 46 : Math.min(WIDEST, Math.max(LENS, LENS + (2.9 - far) * 14)) };
  }
}
