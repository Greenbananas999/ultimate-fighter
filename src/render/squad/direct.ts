/**
 * The film craft of a squad duel. It takes the plan of what to show (shots.ts) and decides, by the rules of thumb of people
 * who film fights: the moment of each cut, the size of the men, the lens, how high the camera is and how it moves. The rules
 * and where they come from are in docs/how-fights-are-filmed.md.
 */
import type { Beat } from "../duelChoreo";
import { GLIDE, type Angles, type Style } from "./angles";
import type { SquadChoreo } from "./choreo";
import type { Plan, Shot } from "./shots";

// ── Knobs ──
/** A cut may be moved this far (seconds) to a better moment, as long as no shot gets shorter than this. */
const MOVE = 0.6, SHORTEST = 1.6;
/** A blow must not be cut in two: no cut from this long before it lands until this long after (seconds). */
const WHOLE = [0.22, 0.4];
/** The best moment for a cut: a man in the new shot has just begun his swing (seconds before it lands). The movement hides the cut. */
const SWING = [0.55, 0.25];
/** A dying man is in the picture at least this long before he is hit (seconds). */
const KILL_LEAD = 1.3;
/** First the marksman's face, then the cut to what he hits, this long after a shot and after an arrow has left (seconds). */
const FLASH = 0.3, LOOSE = 0.12;
/** How much the picture tightens on a killing blow, and on the last one of all. */
const SNAP = 0.1, SNAP_LAST = 0.26;
/** Instead of a cut the camera travels on to the next fight if it is no further than this (metres) and it turns no more than this (radians). One travelling shot lasts this long at most (seconds). */
const TRAVEL = 5, TURNS = 0.6, LONGEST = 9;
/** A cut must be this much better than travelling on. */
const WORTH = 0.6;
/** The best man at the end from close by this long (seconds), then the camera rises over the field. */
const PROUD = 2.6;

const FIELD: Style = { lenses: [38, 28, 21], heights: [2.4, 4, 6], tall: 6.2, low: 0, drift: 0.05, push: 0.08, rise: 0 };
const STYLES: Record<"master" | "field" | "group" | "duel" | "kill" | "last" | "face" | "track" | "volley" | "winners" | "farewell", Style> = {
  // The whole field: first of all from above, coming down to the men.
  master: { ...FIELD, push: 0.16, rise: -1.4 },
  field: FIELD,
  // (Never lower than this: the grass is in the way.)
  // A knot of men head to foot; two men alone closer, through a longer lens, which makes the blows look nearer and faster.
  group: { lenses: [34], heights: [0.95, 1.4, 2.1, 3.1], tall: 2.9, low: 0.1, drift: 0.05, push: 0.06, rise: 0 },
  duel: { lenses: [27], heights: [0.95, 1.3, 1.7], tall: 2.35, low: 0.1, drift: 0.06, push: 0.08, rise: 0 },
  // A death needs room to fall in. The last one is seen from low down, with the camera going round.
  kill: { lenses: [32], heights: [0.95, 1.4, 2.1, 3.1], tall: 2.9, low: 0.2, drift: 0.06, push: 0.04, rise: 0 },
  last: { lenses: [32], heights: [0.95, 1.4, 1.9], tall: 2.9, low: 0.5, drift: 0.11, push: 0, rise: 0 },
  face: { lenses: [27], heights: [1.15, 1.6], tall: 1.7, low: 0, drift: 0.03, push: 0.1, rise: 0 },
  track: { lenses: [27], heights: [0.75, 1.15], tall: 2.9, low: 0.3, drift: 0.03, push: 0, rise: 0 },
  // A line of muskets from in front, from the side a little: all the faces, and then all the flashes.
  volley: { lenses: [30], heights: [1.15, 1.6, 2.1], tall: 2.7, low: 0, drift: 0.03, push: 0.08, rise: 0 },
  winners: { lenses: [32], heights: [0.85, 1.2], tall: 2.5, low: 0.8, drift: 0.05, push: 0.1, rise: 0 },
  farewell: { ...FIELD, push: -0.22, rise: 2 },
};

export function direct(plans: Plan[], ch: SquadChoreo, angles: Angles): Shot[] {
  const cuts = split(plans, ch);
  retime(cuts, ch);
  const shots: Shot[] = [], kills = ch.beats.filter((b) => b.kill), last = kills[kills.length - 1];
  let since = 0;
  cuts.forEach((p, k) => {
    const before = shots[k - 1] ?? null, over = p.target === undefined ? null : angles.over(p.men[0], p.target, p.from, p.to, before ?? undefined);
    let shot = over;
    if (!shot) {
      const plan: Plan = { ...p, target: undefined, kind: p.kind === "aim" ? "group" : p.kind }, style = styleOf(p, k, cuts, last), same = [...shots].reverse().find((s) => s.target === undefined && (s.kind === "wide") === (p.kind === "wide")), cut = angles.best(plan, before, style, same)!;
      // Rather no cut at all, if the camera can get there from where it is and sees nearly as well.
      const ride = before && since + LONGEST > p.to ? angles.best(plan, null, style, undefined, (s) => glides(before, s, kills.find((b) => mine(b, s)), angles)) : null;
      shot = (ride && ride.worth > cut.worth - WORTH ? ride : cut).shot;
      if (shot === ride?.shot) shot.glides = { ...before!, glides: undefined };
      else since = shot.from;
    } else since = shot.from;
    if (p.kind === "kill") {
      const blow = kills.filter((b) => mine(b, p)).pop(), end = blow && blow === last;
      if (blow) shot.snap = { at: blow.impact, men: p.men.includes(blow.actor) ? [blow.target, blow.actor] : [blow.target], by: end ? SNAP_LAST : SNAP };
    }
    shots.push(shot);
  });
  return shots;
}

function styleOf(p: Plan, k: number, cuts: Plan[], last: Beat | undefined): Style {
  if (p.kind === "wide") return k === 0 ? STYLES.master : k === cuts.length - 1 ? STYLES.farewell : STYLES.field;
  if (p.kind === "kill") return last && p.men.includes(last.target) && last.impact < p.to ? STYLES.last : STYLES.kill;
  if (p.kind === "face" || p.kind === "track" || p.kind === "volley" || p.kind === "winners") return STYLES[p.kind];
  return p.men.length === 2 ? STYLES.duel : STYLES.group;
}

/** Some of what is planned is better told in two shots: a marksman (his face, then what he hits) and the end (the best man, then the field). */
function split(plans: Plan[], ch: SquadChoreo): Plan[] {
  return plans.flatMap((p, k) => {
    if (p.kind === "aim") {
      // (Not two marksmen's faces in a row: once is enough to know who it is.)
      const shot = ch.beats.find((b) => b.actor === p.men[0] && b.ranged && b.release > p.from + 1.2 && b.release < p.to - SHORTEST), at = shot ? Math.max(p.from + SHORTEST, shot.release + (shot.shot ? FLASH : LOOSE)) : Infinity;
      if (at < p.to - SHORTEST && plans[k - 1]?.kind !== "aim") return [{ ...p, kind: "face" as const, target: undefined, to: at, key: shot!.release }, { ...p, from: at }];
    }
    const field = ch.men.map((_, i) => i).filter((i) => ch.fallen(i, p.to) || ch.wonAt(i) !== null);
    if (p.kind === "winners" && field.length && p.to - p.from > PROUD + 2) return [{ ...p, to: p.from + PROUD }, { kind: "wide" as const, men: field, from: p.from + PROUD, to: p.to }];
    return [p];
  });
}

/** Move each cut a little, off the blows and onto the beginning of a swing. */
function retime(cuts: Plan[], ch: SquadChoreo) {
  for (let k = 1; k < cuts.length; k++) {
    const a = cuts[k - 1], b = cuts[k], at = b.from;
    // (These cuts were made to fit the shot that is fired, or the end.)
    if (a.kind === "face" || a.kind === "volley" || a.kind === "winners" || b.kind === "winners" || (a.kind === "aim" && b.kind === "kill")) continue;
    const has = (p: Plan, o: Beat) => p.kind === "wide" || p.men.includes(o.actor) || p.men.includes(o.target), close = ch.beats.filter((o) => Math.abs(o.impact - at) < 2 && (has(a, o) || has(b, o)));
    const kill = b.kind === "kill" ? Math.min(...ch.beats.filter((o) => o.kill && b.men.includes(o.target) && o.impact > at).map((o) => o.impact)) - KILL_LEAD : Infinity;
    let best = at, most = -Infinity;
    for (let by = -MOVE; by <= MOVE + 0.001; by += 0.05) {
      const t = at + by;
      if (by && (t - a.from < Math.min(SHORTEST, at - a.from) || b.to - t < Math.min(SHORTEST, b.to - at) || (by > 0 && t > kill))) continue;
      let worth = -Math.abs(by) * 0.8;
      for (const o of close) {
        if (t > o.impact - WHOLE[0] && t < o.impact + (o.kill ? 1 : WHOLE[1])) worth -= o.kill ? 3 : 1.5;
      }
      if (close.some((o) => !o.ranged && has(b, o) && t > o.impact - SWING[0] && t < o.impact - SWING[1])) worth += 1;
      if (worth > most) [best, most] = [t, worth];
    }
    a.to = b.from = best;
  }
}

/** Is this blow struck, on one of its men, during a shot? */
const mine = (b: Beat, p: Plan) => b.impact > p.from && b.impact < p.to && p.men.includes(b.target);

/** Is the next shot so near that the camera can simply travel there, before anybody dies in it? */
function glides(a: Shot, b: Shot, blow: Beat | undefined, angles: Angles): boolean {
  const close = (s: Shot) => s.kind === "group" || s.kind === "kill";
  if (!close(a) || !close(b) || b.to - b.from < GLIDE + 0.4 || (blow && blow.impact < b.from + GLIDE * 0.7)) return false;
  const p = angles.view(a, b.from), q = angles.view(b, b.from), turn = angles.bearing(a, b.from) - angles.bearing(b, b.from);
  return angles.open(p.eye, q.eye, b.from + GLIDE / 2) && Math.hypot(p.eye.x - q.eye.x, p.eye.z - q.eye.z) < TRAVEL && Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < TURNS;
}
