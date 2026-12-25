/**
 * The film of a squad duel, planned before it plays: which men to look at when, and from where. Every death gets the
 * camera in time, the quiet in between goes to whichever knot of men is busiest, and now and then to everybody at once.
 * For each shot many places for the camera are tried, and the one that sees its men best wins.
 */
import type { Piece } from "../../sim/cover/ground";
import type { Team } from "../../sim/squad/types";
import type { Solid } from "../town/solid";
import { hash } from "../duelTempo";
import type { SquadChoreo } from "./choreo";

export interface Shot {
  from: number;
  to: number;
  kind: "team" | "kill" | "group" | "wide" | "winners";
  /** The men it is about. The camera looks at the middle of them and moves along with it. */
  men: number[];
  /** Where the camera is, seen from there: compass angle (radians), distance and height (metres), and how fast it circles (radians a second). */
  angle: number;
  far: number;
  high: number;
  drift: number;
}

// ── Knobs ──
/** How long a shot lasts when nothing calls it away (seconds), and the shortest one. */
const LONG = 5.5, SHORT = 2.2;
/** The camera is on a man at least this long before he falls, and stays this long after. */
const BEFORE = 1.7, AFTER = 1.5;
/** The last death of all gets longer, until the body is down. */
const AFTER_LAST = 2.4;
/** A marksman gets a look of his own if there are this many seconds left before he kills. */
const SHOOTER = 1.6;
/** Men this close together (metres) belong to the same knot. */
const KNOT = 3.4;
/** Everybody at once only makes a picture when they are no more spread out than this (metres). */
const WIDE_MOST = 15;
/** The picture is this much wider than it is high at least, and the lens takes in this much from top to bottom (its tangent, half of it). */
const ASPECT = 1.6, LENS = Math.tan((19 * Math.PI) / 180);
const HEIGHTS = [1.15, 1.9, 3.1];

type Spot = { x: number; z: number };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How near a spot is to the straight line between two others, and how far along (0 to 1). */
function near(p: Spot, a: Spot, b: Spot): [number, number] {
  const ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.z - a.z) * ez) / (ex * ex + ez * ez || 1)));
  return [Math.hypot(a.x + ex * u - p.x, a.z + ez * u - p.z), u];
}

export class Film {
  readonly shots: Shot[] = [];
  private all: number[];

  constructor(private choreo: SquadChoreo, private cover: Piece[], private solid: Solid | null, intro: number, private end: number) {
    this.all = choreo.men.map((_, i) => i);
    for (const team of [0, 1] as Team[]) this.shots.push({ from: -intro + (team * intro) / 2, to: -intro / 2 + (team * intro) / 2, kind: "team", men: this.all.filter((i) => choreo.team(i) === team), drift: 0, ...this.pastFaces(team) });
    this.plan();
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

  /** The middle of the men a shot is about. (Averaged over a second, so the camera doesn't follow every step.) */
  middle(men: number[], t: number): Spot {
    let x = 0, z = 0, n = 0;
    for (let k = -4; k <= 4; k++) for (const i of men) {
      const at = Math.max(0, t + k * 0.16), m = this.choreo.at(i, at), w = 5 - Math.abs(k);
      x += m.x * w;
      z += m.z * w;
      n += w;
    }
    return { x: x / n, z: z / n };
  }
  at(t: number): Shot {
    return this.shots.find((s) => t < s.to) ?? this.shots[this.shots.length - 1];
  }

  private plan() {
    const { choreo: ch, end } = this, winner = ch.fight.winner;
    // What must not be missed: every death, and a man taking to his heels unless somebody is dying just then.
    const deaths = ch.beats.filter((b) => b.kill).map((b) => (this.gap(b.actor, b.target, b.impact) < 6 ? { at: b.impact, men: [b.target, b.actor] } : { at: b.impact, men: [b.target], shooter: b.actor }));
    const flights = ch.fight.events.filter((e) => e.action === "flee" && deaths.every((d) => Math.abs(d.at - e.t) > 2.5)).map((e) => ({ at: e.t + 0.8, men: [e.actor] }));
    const marks: { at: number; men: number[]; shooter?: number }[] = [...deaths, ...flights].sort((a, b) => a.at - b.at), last = marks[marks.length - 1]?.at ?? 0;
    const winners = winner === null ? [] : this.all.filter((i) => ch.wonAt(i) !== null), finish = Math.min(end - 3, Math.max(last + AFTER_LAST, winners.length ? Math.min(...winners.map((i) => ch.wonAt(i)!)) + 0.2 : ch.end));
    /** Until the body is down. */
    const lasts = (m: { at: number; men: number[] }) => Math.max(m.at + (m.at === last ? AFTER_LAST : AFTER), ch.fallen(m.men[0], m.at) ? ch.down(m.men[0]) + 0.4 : 0);
    let t = 0, k = 0, quiet = 0;
    while (t < finish - 0.05) {
      while (marks[k] && marks[k].at < t + 0.2) k++;
      const next = marks[k], due = next ? next.at - (next.shooter === undefined ? BEFORE : SHOOTER + 0.6) : Infinity;
      if (next && due - t < SHORT) {
        // Shot from far off: first the man who fires, if there is time, and at the shot we are with the man he hits.
        if (next.shooter !== undefined && next.at - t >= SHOOTER) {
          this.add("group", this.all.filter((i) => ch.up(i, next.at) && this.gap(i, next.shooter!, next.at) < 2.2), t, next.at - 0.03, next.at - 0.1);
          t = next.at - 0.03;
        }
        // One death after another close by stays in the same shot.
        let to = lasts(next);
        const men = [...next.men];
        while (marks[k + 1] && marks[k + 1].at < Math.min(to + BEFORE, t + LONG) && marks[k + 1].men.every((m) => men.some((o) => this.gap(m, o, marks[k + 1].at) < KNOT && this.gap(m, o, t) < KNOT * 1.4))) {
          k++;
          for (const m of marks[k].men) if (!men.includes(m)) men.push(m);
          to = Math.max(to, lasts(marks[k]));
        }
        // (Another one elsewhere: go there in time, once this man is on his way down.)
        if (marks[k + 1]) to = Math.max(marks[k].at + 0.8, Math.min(to, marks[k + 1].at - 0.7));
        for (const m of [...men]) for (const o of this.all) if (men.length < 4 && !men.includes(o) && ch.up(o, next.at) && this.gap(m, o, next.at) < 2.4) men.push(o);
        this.add("kill", men, t, Math.min(to, finish), next.at);
        t = Math.min(to, finish);
        k++;
        continue;
      }
      let to = Math.min(t + LONG, due, finish);
      if (due - to < SHORT) to = Math.min(due, finish);
      const up = this.all.filter((i) => ch.up(i, t) && ch.up(i, to)), spread = Math.max(0, ...up.map((a) => Math.max(...up.map((b) => this.gap(a, b, to)))));
      if (quiet % 3 === 1 && spread < WIDE_MOST && up.length > 2) this.add("wide", up, t, to);
      else this.add("group", this.busiest(t, to), t, to);
      quiet++;
      t = to;
    }
    // And the men who are left, cheering.
    const best = [...winners].sort((a, b) => ch.fight.tally[b].kills - ch.fight.tally[a].kills)[0], cheer = best === undefined ? this.all.filter((i) => ch.up(i, finish)) : winners.filter((i) => this.gap(i, best, finish) < 5);
    this.add("winners", cheer.length ? cheer : this.all, finish, end);
  }

  private gap(a: number, b: number, t: number): number {
    const p = this.choreo.at(a, t), q = this.choreo.at(b, t);
    return Math.hypot(p.x - q.x, p.z - q.z);
  }

  /** The knot of men with the most going on, and rather not the one we have just been looking at. */
  private busiest(from: number, to: number): number[] {
    const ch = this.choreo, mid = (from + to) / 2, before = this.shots[this.shots.length - 1], up = this.all.filter((i) => ch.up(i, from) && ch.up(i, mid));
    let best = up.slice(0, 1), most = -Infinity;
    for (const i of up) {
      const men = up.filter((o) => this.gap(i, o, mid) < KNOT).sort((a, b) => this.gap(i, a, mid) - this.gap(i, b, mid)).slice(0, 4), busy = ch.beatsOf(i).filter((b) => b.release > from && b.release < to);
      const foes = men.some((m) => ch.team(m) !== ch.team(i)) ? 3 : 0, moves = ch.fight.events.filter((e) => e.actor === i && e.t > from && e.t < to && (e.action === "dash" || e.action === "charge" || e.action === "reload")).length;
      const worth = busy.length + busy.filter((b) => b.hit).length * 1.5 + foes + moves * 1.5 + men.length * 0.3 - (before.kind === "group" ? men.filter((m) => before.men.includes(m)).length * 0.9 : 0) + (hash(i * 31 + Math.round(from * 8)) % 10) / 10;
      if (worth > most) [best, most] = [men, worth];
    }
    return best.length ? best : this.all;
  }

  /** Find the best place to film these men from, and add the shot. */
  private add(kind: Shot["kind"], men: number[], from: number, to: number, key = (from + to) / 2) {
    if (to - from < 0.05) return;
    const ch = this.choreo, before = this.shots[this.shots.length - 1], looks = Math.max(3, Math.min(10, Math.ceil((to - from) / 0.6))), times = Array.from({ length: looks }, (_, k) => from + ((to - from) * (k + 0.5)) / looks);
    times.push(key, key, key);
    const spots = times.map((t) => ({ mid: this.middle(men, t), men: this.all.filter((i) => ch.seen(i, t)).map((i) => ({ ...ch.at(i, t), i, down: ch.fallen(i, t) })) }));
    const pair = men.length > 1 ? Math.atan2(ch.at(men[1], key).x - ch.at(men[0], key).x, ch.at(men[1], key).z - ch.at(men[0], key).z) : null, facing = kind === "winners" && ch.fight.winner !== null ? (ch.team(men[0]) ? -Math.PI / 2 : Math.PI / 2) : ch.at(men[0], key).yaw;
    let best: Shot | null = null, most = -Infinity;
    for (let a = 0; a < 24; a++) for (const high of HEIGHTS) {
      const angle = (a / 24) * 2 * Math.PI, sin = Math.sin(angle), cos = Math.cos(angle);
      // Far enough back to get them all in.
      let far = kind === "wide" ? 7 : 4.3;
      for (const s of spots) for (const m of s.men) if (men.includes(m.i)) {
        const dx = m.x - s.mid.x, dz = m.z - s.mid.z;
        far = Math.max(far, (Math.abs(dx * cos - dz * sin) + 0.8) / (LENS * ASPECT) + dx * sin + dz * cos, dx * sin + dz * cos + 3);
      }
      far = Math.min(far, 17);
      const up = high + Math.max(0, far - 5) * 0.09;
      let seen = 0, bad = 0;
      for (const s of spots) {
        const eye = { x: s.mid.x + sin * far, z: s.mid.z + cos * far };
        for (const p of this.cover) if (Math.hypot(p.x - eye.x, p.z - eye.z) < p.r + 0.7) bad += 1;
        for (const m of s.men) if (Math.hypot(m.x - eye.x, m.z - eye.z) < 1.4) bad += 0.7;
        if (this.solid && this.solid.hit(s.mid.x, 1.3, s.mid.z, eye.x, up, eye.z) < 1) bad += 2;
        for (const m of s.men) {
          if (!men.includes(m.i)) continue;
          const chest = m.down ? 0.4 : (kind === "winners" ? 0.8 : 1.15) - m.crouch * 0.4;
          let clear = 1;
          for (const o of s.men) {
            if (o.i === m.i || o.down) continue;
            const [d, u] = near(o, eye, m);
            if (u < 0.97 && d < 0.42 && up + (chest - up) * u < 1.75) clear *= men.includes(o.i) ? 0.35 : 0.2;
          }
          for (const p of this.cover) {
            const [d, u] = near(p, eye, m);
            if (u < 0.99 && d < p.r + 0.15 && (p.tall || up + (chest - up) * u < 1.05)) clear *= 0.15;
          }
          seen += clear / men.length;
        }
      }
      let worth = (seen / spots.length) * 5 - (bad / spots.length) * 6 + 5 / far - (high > 3 ? 0.7 : 0) - Math.max(0, far - 12) * 0.15;
      // Two men fighting are best seen from the side; a man alone, or a cheering one, from in front.
      if (pair !== null && kind !== "winners") worth += Math.abs(Math.sin(angle - pair)) * 0.9;
      else worth += Math.cos(wrap(angle - facing - 0.6)) * (kind === "winners" ? 1.6 : 0.7);
      // Stay on the same side of the field, so left stays left, and don't cut to nearly the same picture.
      if (before.kind !== "team") {
        if (Math.sign(cos) === Math.sign(Math.cos(before.angle))) worth += 0.8;
        if (Math.abs(wrap(angle - before.angle)) < 0.45 && men.some((m) => before.men.includes(m)) && Math.abs(far - before.far) < 2.5) worth -= 0.7;
      }
      if (worth > most) [best, most] = [{ from, to, kind, men, angle, far, high: up, drift: 0 }, worth];
    }
    best!.drift = (hash(Math.round(from * 100) + men[0]) % 2 ? 1 : -1) * Math.min(0.05, 0.2 / (to - from));
    this.shots.push(best!);
  }
}
