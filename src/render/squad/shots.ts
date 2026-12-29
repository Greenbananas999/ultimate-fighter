/**
 * The film of a squad duel, planned before it plays: which men to look at when, and from where. Every death gets the
 * camera in time. In between, close shots of whoever is trading blows or firing take turns with broad views of the whole field,
 * and when nobody is fighting there is only the broad view. That plan then gets its film craft in direct.ts: where exactly to
 * cut, which lens, how the camera moves. (Where it stands for each shot is worked out in angles.ts; the research behind the
 * rules is in docs/how-fights-are-filmed.md.)
 */
import type { Piece } from "../../sim/cover/ground";
import type { Team } from "../../sim/squad/types";
import type { Solid } from "../town/solid";
import { Angles, LENS, near, type Spot } from "./angles";
import type { SquadChoreo } from "./choreo";
import { direct } from "./direct";

/** What to show from when to when. */
export interface Plan {
  from: number;
  to: number;
  /** "track" runs alongside men on the move, "face" is a marksman from in front, "volley" is a whole line of muskets as it fires. */
  kind: "team" | "kill" | "group" | "aim" | "face" | "track" | "volley" | "wide" | "winners";
  /** The men it is about. The camera looks at the middle of them and moves along with it. */
  men: number[];
  /** What matters most happens at this moment. */
  key?: number;
  /** Over the first man's shoulder towards this one. */
  target?: number;
}

/** A planned shot with a place for the camera. */
export interface Shot extends Plan {
  /** Where the camera is, seen from there: compass angle (radians), distance and height (metres), and how fast it circles (radians a second). */
  angle: number;
  far: number;
  high: number;
  drift: number;
  /** The lens (degrees from top to bottom of the picture; a smaller number magnifies), the share of the distance the camera closes in during the shot, and the metres it climbs. */
  lens: number;
  push: number;
  rise: number;
  /** The picture tightens on these men by this share as the blow lands. */
  snap?: { at: number; men: number[]; by: number };
  /** No cut: the camera travels here from the shot before. */
  glides?: Shot;
}
// (Over a shoulder, with a `target`, `far` is how far behind the man, and `angle` how many metres to the side.)

// ── Knobs ──
/** The shortest shot, and how long a close one and a broad one may last (seconds). */
const SHORT = 2.2, CLOSE = 4.6, BROAD = 4.2;
/** After this long close by (seconds) it is time for a broad view of the field. */
const CLOSE_MOST = 7;
/** No cut sooner than this after the last one (seconds), if it can be helped. */
const HURRY = 1.6;
/** Two men falling at once fit in one closer picture if they are no further apart than this (metres). */
const BOTH = 9;
/** A man is on the move if he gets this far each second (metres). */
const RUNS = 0.7;
/** The camera is on a man at least this long before he falls, and stays this long after. */
const BEFORE = 1.7, AFTER = 1.5;
/** The last death of all gets longer, until the body is down. */
const AFTER_LAST = 2.4;
/** A marksman gets a look of his own if there are this many seconds left before he kills. */
const SHOOTER = 1.6;
/** A line of muskets is in the picture this long before it fires, at least this long if something else comes first, and this long after the first shot, until the last man has fired (seconds). */
const PRESENT = 2, PRESENT_LEAST = 1, SMOKE = 0.75;
/** Men this close together (metres) belong to the same knot. */
const KNOT = 3.4;
/** Further apart than this (metres) the attacker and his target don't fit in one close picture. */
const TOGETHER = 6;
/** The cutting speeds up: shots are this many times as long at the start of the fight, and this many at the end. */
const PACE_FIRST = 1.15, PACE_LAST = 0.8;
/** The man who will do the most gets this much extra worth, so there is somebody to follow through the crowd. */
const HERO = 0.8;
/** How much there is to see in a blow that hurts, one that doesn't, and a shot. */
const HIT = 2.5, BLOW = 1.4, FIRED = 1;
/** A close shot needs at least this much going on. With less, the camera shows the field: nobody is watched while he only loads or waits. */
const ENOUGH = 1.4;

export class Film {
  shots: Shot[] = [];
  private plans: Plan[] = [];
  private all: number[];
  /** The best fighter of the day. */
  private hero: number;
  readonly angles: Angles;

  constructor(private choreo: SquadChoreo, private cover: Piece[], solid: Solid | null, intro: number, private end: number, reach?: number, big = 1) {
    this.angles = new Angles(choreo, cover, solid, reach, big);
    this.all = choreo.men.map((_, i) => i);
    const { tally } = choreo.fight;
    this.hero = [...this.all].sort((a, b) => tally[b].kills - tally[a].kills || tally[b].damage - tally[a].damage)[0];
    for (const team of [0, 1] as Team[]) this.shots.push({ from: -intro + (team * intro) / 2, to: -intro / 2 + (team * intro) / 2, kind: "team", men: this.all.filter((i) => choreo.team(i) === team), drift: 0, lens: LENS, push: 0, rise: 0, ...this.pastFaces(team) });
    this.plan();
    this.shots.push(...direct(this.plans, choreo, this.angles));
  }

  /** The faces of one team as they wait, seen from straight ahead or from an angle. */
  line(team: Team, far: number, angle: number, u: number): { eye: Spot; look: Spot } {
    const men = this.all.filter((i) => this.choreo.team(i) === team).map((i) => this.choreo.at(i, 0)), way = team ? -1 : 1, front = Math.max(...men.map((m) => m.x * way)) * way, zs = men.map((m) => m.z), low = Math.min(...zs), high = Math.max(...zs), e = u * u * (3 - 2 * u);
    const z = (low + high) / 2 + way * (e - 0.5) * Math.max(0.8, (high - low) * 1.25 - far * 0.55), dx = way * far, dz = way * 0.9, c = Math.cos(angle), s = Math.sin(angle);
    return { eye: { x: front + dx * c - dz * s, z: z + dx * s + dz * c }, look: { x: front, z } };
  }
  /** From how far off, how high and at what angle to go past them, so that no tree or wall is in the way and few men are hidden. */
  private pastFaces(team: Team): { far: number; high: number; angle: number } {
    let best = { far: 4, high: 1.3, angle: 0 }, least = Infinity;
    const men = this.all.filter((i) => this.choreo.team(i) === team).map((i) => this.choreo.at(i, 0));
    for (const far of [2.7, 3.2, 3.8, 4.5, 5.4]) for (const high of [1.3, 2.1]) for (const angle of [0, 0.35, -0.35, 0.7, -0.7, 1, -1]) {
      let bad = Math.abs(far - (2.8 + men.length * 0.45)) * 0.4 + (high > 2 ? 0.5 : 0) + Math.abs(angle) * 0.6;
      for (let k = 0; k <= 8; k++) {
        const { eye, look } = this.line(team, far, angle, k / 8);
        for (const p of this.cover) {
          if (Math.hypot(p.x - eye.x, p.z - eye.z) < p.r + 0.8) bad += 3;
          for (const spot of [look, ...men]) {
            const [d, u] = near(p, eye, spot);
            if (d < p.r + 0.35 && u > 0 && u < 0.98 && (p.tall || high + (0.8 - high) * u < 1.1)) bad += 0.6;
          }
        }
        for (const m of men) if (men.some((o) => o !== m && ((n) => n[0] < 0.4 && n[1] > 0 && n[1] < 0.95)(near(o, eye, m)))) bad += 0.12;
      }
      if (bad < least) [best, least] = [{ far, high, angle }, bad];
    }
    return best;
  }

  at(t: number): Shot {
    return this.shots.find((s) => t < s.to) ?? this.shots[this.shots.length - 1];
  }

  private plan() {
    const { choreo: ch, end } = this, winner = ch.fight.winner, gap = (a: number, b: number, t: number) => this.angles.gap(a, b, t);
    // What must not be missed: every death.
    const marks = ch.beats.filter((b) => b.kill).map((b) => (gap(b.actor, b.target, b.impact) < TOGETHER ? { at: b.impact, men: [b.target, b.actor] } : { at: b.impact, men: [b.target], shooter: b.actor }));
    const last = marks[marks.length - 1]?.at ?? 0;
    const winners = winner === null ? [] : this.all.filter((i) => ch.wonAt(i) !== null), finish = Math.min(end - 3, Math.max(last + AFTER_LAST, winners.length ? Math.min(...winners.map((i) => ch.wonAt(i)!)) + 0.2 : ch.end));
    /** Until the body is down. */
    const lasts = (m: { at: number; men: number[] }) => Math.max(m.at + (m.at === last ? AFTER_LAST : AFTER), ch.fallen(m.men[0], m.at) ? ch.down(m.men[0]) + 0.4 : 0);
    const volleys = this.volleys();
    let t = 0, k = 0, broad = 0;
    while (t < finish - 0.05) {
      while (marks[k] && marks[k].at < t + 0.2) k++;
      const next = marks[k];
      while (volleys[0] && volleys[0].at < t + PRESENT_LEAST) volleys.shift();
      // The whole line as it fires, and then everybody it brought down.
      const volley = volleys[0] && !(next && next.at < volleys[0].at - 0.1) ? volleys[0] : null;
      if (volley && volley.at - PRESENT - t < SHORT) {
        if (t === 0 && volley.at - PRESENT > HURRY) this.wide(0, (t = broad = volley.at - PRESENT));
        this.add("volley", volley.men, t, volley.at + SMOKE, volley.at);
        t = volley.at + SMOKE;
        const fell = marks.filter((m) => m.at >= volley.at - 0.1 && m.at < t + 0.2);
        if (fell.length) {
          const men = [...new Set(fell.flatMap((m) => m.men))], to = Math.min(finish, Math.max(...fell.map(lasts)));
          if (men.some((m) => gap(m, men[0], t) > BOTH)) this.wide(t, (broad = to));
          else this.add("kill", men, t, to, t + 0.2);
          t = to;
        }
        continue;
      }
      const due = volley ? volley.at - PRESENT : next ? next.at - (next.shooter === undefined ? BEFORE : SHOOTER + 0.6) : Infinity;
      if (next && !volley && due - t < SHORT) {
        // Shot from far off: first over the shoulder of the man who fires, if there is time, and at the shot we are with the man he hits.
        if (next.shooter !== undefined && next.at - t >= SHOOTER) {
          const cut = next.at - 0.03;
          // (The fight always opens with the whole field.)
          if (t === 0 && cut > SHOOTER * 2) this.wide(0, (t = broad = cut - SHOOTER));
          if (t - broad < CLOSE_MOST) this.fires(next.shooter, next.men[0], t, cut);
          else this.wide(t, (broad = cut));
          t = cut;
        }
        // One death after another close by stays in the same shot.
        let to = lasts(next);
        const men = [...next.men];
        while (marks[k + 1] && marks[k + 1].at < Math.min(to + BEFORE, t + CLOSE + 1) && marks[k + 1].men.every((m) => men.some((o) => gap(m, o, marks[k + 1].at) < KNOT && gap(m, o, t) < KNOT * 1.4))) {
          k++;
          for (const m of marks[k].men) if (!men.includes(m)) men.push(m);
          to = Math.max(to, lasts(marks[k]));
        }
        // (Another one elsewhere: go there in time, once this man is on his way down.)
        if (marks[k + 1]) to = Math.max(marks[k].at + 0.8, Math.min(to, marks[k + 1].at - 0.7));
        for (const m of [...men]) for (const o of this.all) if (men.length < 3 && !men.includes(o) && ch.up(o, next.at) && gap(m, o, next.at) < 2.4) men.push(o);
        // (Two at once in different places: no hurried cut, but both in one picture, from afar if need be.)
        let afar = false;
        if (marks[k + 1] && to - t < HURRY && marks[k + 1].at - marks[k].at < AFTER + BEFORE && marks[k + 1].at !== last) {
          to = lasts(marks[++k]);
          afar = gap(marks[k].men[0], men[0], next.at) > BOTH;
          men.push(...marks[k].men.filter((m) => !men.includes(m)));
        }
        to = Math.min(to, finish);
        // When many fall in a row, one of them is seen from afar, so that the whole field isn't lost from sight.
        if (afar || (t - broad > CLOSE_MOST * 1.3 && marks[k].at !== last && next.shooter === undefined)) this.wide(t, (broad = to), next.at);
        else this.add("kill", men, t, to, next.at);
        t = to;
        k++;
        continue;
      }
      const limit = Math.min(due, finish), stop = (long: number) => (limit - t - long < SHORT ? Math.min(limit, t + long + SHORT) : t + long), busy = this.busiest(t, limit);
      const wasBroad = this.plans[this.plans.length - 1]?.kind === "wide";
      if (busy && (wasBroad || (t > 0 && t - broad < CLOSE_MOST))) {
        const to = limit - busy.to < SHORT ? Math.min(limit, busy.to + SHORT) : busy.to;
        if (busy.target === undefined) this.add("group", busy.men, t, to, busy.key);
        else this.fires(busy.men[0], busy.target, t, to);
        t = to;
      } else {
        // The whole field, until there is something to see close by again. In a long lull, now and then, a man on the move.
        const from = t;
        t = stop(BROAD * this.pace(t));
        const runner = wasBroad ? this.runner(from, t) : null;
        if (runner) {
          this.plans.push(runner);
          continue;
        }
        // (In a longer lull: past the man who will strike next, at the enemy he is watching.)
        const waits = wasBroad ? this.stares(from, t) : null;
        if (waits) {
          this.plans.push(waits);
          continue;
        }
        this.wide(from, t);
        broad = t;
      }
    }
    // And the men who are left, cheering.
    const best = [...winners].sort((a, b) => ch.fight.tally[b].kills - ch.fight.tally[a].kills)[0], cheer = best === undefined ? this.all.filter((i) => ch.up(i, finish)) : winners.filter((i) => gap(i, best, finish) < 5);
    this.add("winners", cheer.length ? cheer : this.all, finish, end);
  }

  /** Each time a line of muskets fires together: when, and the men who fire. */
  private volleys(): { at: number; men: number[] }[] {
    const ch = this.choreo;
    return ch.fight.events.filter((e) => e.action === "tactic" && e.what === "volley").map((e) => ({ at: e.t, men: this.all.filter((i) => ch.team(i) === ch.team(e.actor) && ch.drill(i, e.t) === e.tactic && ch.up(i, e.t)) }));
  }

  private add(kind: Plan["kind"], men: number[], from: number, to: number, key?: number) {
    if (to - from > 0.05) this.plans.push({ kind, men, from, to, key });
  }
  private pace(t: number): number {
    return PACE_FIRST + (PACE_LAST - PACE_FIRST) * Math.min(1, t / this.choreo.end);
  }
  /** Everybody who is still in the fight. */
  private wide(from: number, to: number, key?: number) {
    const ch = this.choreo, up = this.all.filter((i) => ch.up(i, from));
    this.add("wide", up.length ? up : this.all, from, to, key);
  }
  /** A man firing at another far off: over his shoulder, or from beside him if the view is blocked. */
  private fires(who: number, target: number, from: number, to: number) {
    const over = this.angles.over(who, target, from, to);
    if (over) this.plans.push({ from, to, kind: "aim", men: [who], target });
    else this.add("group", this.all.filter((i) => this.choreo.up(i, to) && this.angles.gap(i, who, to) < 2.2), from, to, to - 0.1);
  }

  /** Whoever covers the most ground: alongside him if friends run with him, or else over his shoulder towards the nearest enemy. Nothing if nobody goes anywhere. */
  private runner(from: number, to: number): Plan | null {
    const ch = this.choreo, up = this.all.filter((i) => ch.up(i, from) && ch.up(i, to)), way = (i: number) => Math.hypot(ch.at(i, to).x - ch.at(i, from).x, ch.at(i, to).z - ch.at(i, from).z);
    const moving = up.filter((m) => way(m) > (to - from) * RUNS).sort((a, b) => way(b) - way(a));
    for (const i of moving) {
      const pack = moving.filter((o) => ch.team(o) === ch.team(i) && this.angles.gap(i, o, from) < KNOT && this.angles.gap(i, o, to) < KNOT);
      if (pack.length > 1) return { kind: "track", men: pack, from, to };
      const foe = up.filter((o) => ch.team(o) !== ch.team(i)).sort((a, b) => this.angles.gap(i, a, to) - this.angles.gap(i, b, to))[0];
      if (foe !== undefined && this.angles.over(i, foe, from, to)) return { kind: "aim", men: [i], target: foe, from, to };
    }
    return moving.length ? { kind: "track", men: [moving[0]], from, to } : null;
  }

  /** Over the shoulder of the next man to strike, towards his victim: the wait before the blow. Not while he only loads. */
  private stares(from: number, to: number): Plan | null {
    const ch = this.choreo, next = ch.beats.filter((b) => b.release > from).slice(0, 4), loads = (i: number) => [0.2, 0.5, 0.8].some((k) => ch.guns?.loading(i, from + (to - from) * k));
    const b = next.find((o) => !loads(o.actor) && ch.up(o.target, to) && this.angles.over(o.actor, o.target, from, to));
    return b ? { kind: "aim", men: [b.actor], target: b.target, from, to } : null;
  }

  /** Where the most is going on from now on, if it is enough for a close shot, and until when it is worth watching. */
  private busiest(from: number, limit: number): { men: number[]; target?: number; to: number; key: number } | null {
    const ch = this.choreo, before = this.plans[this.plans.length - 1], most = Math.min(from + CLOSE * this.pace(from), limit);
    const soon = ch.beats.filter((b) => b.release > from + 0.2 && b.release < most);
    let best: ReturnType<Film["busiest"]> = null, top = ENOUGH;
    for (const b of soon) {
      const far = this.angles.gap(b.actor, b.target, b.release) > TOGETHER, men = far ? [b.actor] : [b.actor, b.target];
      if (!far) for (const o of this.all) if (men.length < 4 && !men.includes(o) && ch.up(o, b.release) && men.slice(0, 2).some((m) => this.angles.gap(m, o, b.release) < 2.4)) men.push(o);
      const own = soon.filter((o) => men.includes(o.actor) && (far || men.includes(o.target))), first = own[0].release, end = Math.max(...own.map((o) => Math.min(o.impact, o.release + 0.6)));
      let worth = own.reduce((sum, o) => sum + (o.ranged ? FIRED : o.hit ? HIT : BLOW), 0) + (far ? 0 : 1);
      // Waiting for it to begin is dull, and so are the same men again.
      worth -= Math.max(0, first - from - 1.2) * 1.2;
      if (men.includes(this.hero)) worth += HERO;
      if (before && before.kind !== "wide") worth -= men.filter((m) => before.men.includes(m)).length * 0.5;
      // One marksman after another: rather one from the other side.
      if (far && before?.target !== undefined && ch.team(before.men[0]) === ch.team(b.actor)) worth -= this.angles.gap(before.men[0], b.actor, from) < 4 ? 3 : 1;
      if (worth > top) [best, top] = [{ men, target: far ? b.target : undefined, to: Math.max(from + SHORT, Math.min(end + 0.9, limit)), key: b.impact }, worth];
    }
    return best;
  }
}
