/**
 * Where the camera of a squad duel stands: for each shot many places are tried, and the one that sees its men best, with
 * nothing in the way, wins. A shot is taken either from beside the men or over a marksman's shoulder towards his target.
 */
import type { Piece } from "../../sim/cover/ground";
import type { Solid } from "../town/solid";
import { hash } from "../duelTempo";
import type { SquadChoreo } from "./choreo";
import type { Plan, Shot } from "./shots";

// ── Knobs ──
/** The picture is this much wider than it is high at least. The usual lens (degrees from top to bottom), and the longest, for men far apart. */
const ASPECT = 1.6, LONG = 19;
export const LENS = 38;
/** Over a shoulder the lens gets longer between these distances (metres), so that the enemy is more than a dot. */
const LONG_FROM = 9, LONG_TO = 30;
/** ...and on the big maps, where they start further apart, longer still up to this distance (metres). */
const FAR_LENS = 11, FAR_TO = 60;
/** Men further apart than this (metres) begin to leave a hole in the middle of a close picture. */
const APART = 3.5;
/** The camera stays this far from a house, because of its eaves (metres). */
const HOUSE = 0.9;
/** After a killing blow the camera turns this much from the middle to the man who falls, over this time (seconds). */
const FALLS = 0.3, TURNS_TO = 1;
/** A broad view looks at this height above the middle of the field (metres): the higher, the more sky and the less bare ground. */
const HORIZON = 1.5;
/** The upper edge of a close picture is never lower than this (metres above the ground, where the men are). */
const TOP = 2.35;
/** In a broad view men stay inside this share of the way from the middle to the upper and lower edge. */
const EDGE = 0.9;
/** A close shot is as wide as its men need within this many seconds of the moment that matters. */
const FITS = 0.9;
/** Never further away than this (metres, with the usual lens; a longer one may stand further back, and so may a broad view on a big map). */
const FAR = 9, WIDE_FAR = 28;
/** Over a marksman's shoulder: how far behind him, how far to the side of him (the closer, the more he hides), and how high (metres). */
const BEHIND = [2.6, 3.4, 4.4], BESIDE = [0.75, 1.1, 1.5], SHOULDER = [1.6, 2.1];
/** The tightening on a blow begins this long before it, stays this long, and is over this long after (seconds). */
const SNAP_IN = 0.4, SNAP_HOLD = 0.15, SNAP_OUT = 1.1;
/** A camera travelling from one shot to the next takes this long (seconds). */
export const GLIDE = 1.3;
/** Where a man stands and where his body falls are worked out apart, and don't quite meet. The camera goes from one to the other over this time (seconds). */
const PASSES = 1;
/** What it costs to swap left and right, and to cut to nearly the same picture. A cut needs a turn of this much (radians, 30 degrees) or men this many times as large. */
const SWAPPED = 1.6, JUMP = 2.2, TURN = Math.PI / 6, SIZE = 1.5;

/** Repeating the lens or the height of the last broad view, or the height of the last close shot, costs this much: variety keeps the eye awake. */
const AGAIN = 0.5;

/** How a kind of shot is taken: lenses and heights to try, how many metres from top to bottom fit in the picture at least, and how the camera moves. */
export interface Style {
  lenses: number[];
  heights: number[];
  tall: number;
  /** How much a low camera is liked. */
  low: number;
  drift: number;
  push: number;
  rise: number;
}

/** Half the picture's height, a metre away. */
const half = (lens: number) => Math.tan((lens * Math.PI) / 360);
const HALF = half(LENS);
const ease = (u: number) => {
  const v = Math.max(0, Math.min(1, u));
  return v * v * (3 - 2 * v);
};
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

export type Spot = { x: number; z: number };
export interface View {
  eye: Spot & { y: number };
  look: Spot & { y: number };
  lens: number;
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How near a spot is to the straight line between two others, and how far along (0 to 1). */
export function near(p: Spot, a: Spot, b: Spot): [number, number] {
  const ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.z - a.z) * ez) / (ex * ex + ez * ez || 1)));
  return [Math.hypot(a.x + ex * u - p.x, a.z + ez * u - p.z), u];
}

export class Angles {
  private all: number[];
  /** For everyone who dies: when his body takes over, and how far that is from where he stood (metres). */
  private leaps: ({ at: number; x: number; z: number } | null)[];
  constructor(private choreo: SquadChoreo, private cover: Piece[], private solid: Solid | null, private reach = 30, private big = 1) {
    this.all = choreo.men.map((_, i) => i);
    this.leaps = this.all.map((i) => this.leap(i));
  }

  /** Finds the moment, soon after the blow that kills him, at which he is suddenly somewhere else. */
  private leap(who: number) {
    const death = this.choreo.dies(who), step = 1 / 240;
    if (!death) return null;
    let most = 0.02, found: { at: number; x: number; z: number } | null = null, a = this.choreo.at(who, death.at);
    for (let t = death.at + step; t < death.at + 2; t += step) {
      const b = this.choreo.at(who, t), far = Math.hypot(b.x - a.x, b.z - a.z);
      if (far > most) [most, found] = [far, { at: t, x: b.x - a.x, z: b.z - a.z }];
      a = b;
    }
    if (!found) return null;
    // Now exactly when: halve the time in which it happens, over and over.
    let before = found.at - step, after = found.at;
    const from = this.choreo.at(who, before), half = Math.hypot(found.x, found.z) / 2;
    for (let i = 0; i < 40; i++) {
      const mid = (before + after) / 2, m = this.choreo.at(who, mid);
      if (Math.hypot(m.x - from.x, m.z - from.z) > half) after = mid;
      else before = mid;
    }
    return { ...found, at: before };
  }
  /** Where a man is as the camera sees it: without the leap when he falls, which would jolt the picture. */
  private seen(who: number, t: number): Spot {
    const m = this.choreo.at(who, t), l = this.leaps[who];
    if (!l || Math.abs(t - l.at) >= PASSES / 2) return m;
    const u = ease((t - l.at) / PASSES + 0.5) - (t > l.at ? 1 : 0);
    return { x: m.x + l.x * u, z: m.z + l.z * u };
  }

  /** The middle of the men a shot is about. (Averaged over a second, so the camera doesn't follow every step.) */
  middle(men: number[], t: number): Spot {
    let x = 0, z = 0, n = 0;
    for (let k = -4; k <= 4; k++) for (const i of men) {
      const at = Math.max(0, t + k * 0.16), m = this.seen(i, at), w = 5 - Math.abs(k);
      x += m.x * w;
      z += m.z * w;
      n += w;
    }
    return { x: x / n, z: z / n };
  }
  /** What a shot is centred on. Men who are far apart don't leave it empty in the middle: then it goes with the first of them until the others are near. */
  private centre(kind: Shot["kind"], men: number[], t: number): Spot {
    if (kind === "wide") return this.field(men, t);
    const all = this.middle(men, t);
    if (men.length < 2 || (kind !== "group" && kind !== "kill")) return all;
    const first = this.middle([men[0]], t), apart = Math.max(...men.slice(1).map((i) => ((m) => Math.hypot(m.x - first.x, m.z - first.z))(this.middle([i], t)))), alone = ease((apart - APART) / APART) * 0.85;
    return { x: mix(all.x, first.x, alone), z: mix(all.z, first.z, alone) };
  }
  gap(a: number, b: number, t: number): number {
    const p = this.choreo.at(a, t), q = this.choreo.at(b, t);
    return Math.hypot(p.x - q.x, p.z - q.z);
  }

  /** The middle of the ground they cover: one man facing five is as important as the five. */
  private field(men: number[], t: number): Spot {
    let x = 0, z = 0;
    for (const at of [-0.8, -0.4, 0, 0.4, 0.8].map((k) => Math.max(0, t + k))) {
      const all = men.map((i) => this.seen(i, at)), xs = all.map((m) => m.x), zs = all.map((m) => m.z);
      x += (Math.min(...xs) + Math.max(...xs)) / 10;
      z += (Math.min(...zs) + Math.max(...zs)) / 10;
    }
    return { x, z };
  }

  /** Where the camera is at this moment of a shot, what it looks at and through which lens. */
  view(s: Shot, t: number): View {
    const v = this.plain(s, t);
    if (s.snap) {
      // Tighter on the blow as it lands, then wide again.
      const d = t - s.snap.at, k = d < 0 ? ease(1 + d / SNAP_IN) : 1 - ease((d - SNAP_HOLD) / (SNAP_OUT - SNAP_HOLD)), on = this.middle(s.snap.men, t);
      v.lens *= 1 - s.snap.by * k;
      v.look.x = mix(v.look.x, on.x, k * 0.7);
      v.look.z = mix(v.look.z, on.z, k * 0.7);
      const dying = this.middle([s.snap.men[0]], t), f = FALLS * ease(d / TURNS_TO);
      v.look.x = mix(v.look.x, dying.x, f);
      v.look.z = mix(v.look.z, dying.z, f);
    }
    // (In a tight picture look a little higher, so that no head goes under the names along the upper edge.)
    if (s.kind !== "wide" && s.target === undefined) v.look.y = Math.max(v.look.y, TOP - Math.hypot(v.eye.x - v.look.x, v.eye.z - v.look.z) * half(v.lens));
    if (!s.glides || t >= s.from + GLIDE) return v;
    const u = ease((t - s.from) / GLIDE), b = this.view(s.glides, t), blend = (p: View["eye"], q: View["eye"]) => ({ x: mix(p.x, q.x, u), y: mix(p.y, q.y, u), z: mix(p.z, q.z, u) });
    return { eye: blend(b.eye, v.eye), look: blend(b.look, v.look), lens: mix(b.lens, v.lens, u) };
  }
  private plain(s: Shot, t: number): View {
    const m = this.centre(s.kind, s.men, t), u = (t - s.from) / Math.max(1, s.to - s.from), along = Math.max(-0.2, Math.min(1.3, u)), far = s.far * (1 - s.push * along), y = Math.max(0.5, s.high + s.rise * along);
    if (s.target !== undefined) {
      // Behind the marksman, looking past him.
      const a = this.middle([s.target], t), d = Math.hypot(a.x - m.x, a.z - m.z) || 1, x = (a.x - m.x) / d, z = (a.z - m.z) / d;
      return { eye: { x: m.x - x * far - z * s.angle, y, z: m.z - z * far + x * s.angle }, look: { x: m.x + x * d * 0.7, y: 1.1, z: m.z + z * d * 0.7 }, lens: s.lens };
    }
    const angle = s.angle + s.drift * (t - (s.from + s.to) / 2);
    return { eye: { x: m.x + Math.sin(angle) * far, y, z: m.z + Math.cos(angle) * far }, look: { x: m.x, y: s.kind === "wide" ? HORIZON : s.kind === "face" ? 1.3 : 0.98, z: m.z }, lens: s.lens };
  }

  /** How much the camera, moving through its shot, runs into: houses, trees and stones, or a wall between it and the men. */
  private bumps(s: Shot): number {
    let bad = 0;
    for (const u of [0, 0.5, 1]) {
      const { eye, look } = this.plain(s, s.from + (s.to - s.from) * u);
      if (Math.hypot(eye.x, eye.z) > this.reach) bad += 5;
      if (this.cover.some((p) => Math.hypot(p.x - eye.x, p.z - eye.z) < p.r + 0.5)) bad += 2;
      if (this.solid && (this.solid.indoors(eye.x, eye.z, HOUSE) || this.solid.hit(look.x, 1.3, look.z, eye.x, eye.y, eye.z) < 1)) bad += 4;
      // (A roof is higher than the walls it stands on, so no house at all in front of the men.)
      if (this.solid) for (const i of s.men) {
        const m = this.choreo.at(i, s.from + (s.to - s.from) * u);
        if ([0.2, 0.4, 0.6, 0.8].some((k) => this.solid!.indoors(mix(eye.x, m.x, k), mix(eye.z, m.z, k), 0.4))) bad += 3 / s.men.length;
      }
    }
    return bad;
  }
  /** Can the camera travel straight from one place to another at this moment, without going through anything or anybody? */
  open(a: Spot, b: Spot, t: number): boolean {
    if (this.solid && this.solid.hit(a.x, 1.3, a.z, b.x, 1.3, b.z) < 1) return false;
    return this.cover.every((p) => near(p, a, b)[0] > p.r + 0.4) && this.all.every((i) => near(this.choreo.at(i, t), a, b)[0] > 0.9);
  }

  /** The direction the camera looks from (compass angle), whatever kind of shot it is. */
  bearing(s: Shot, t: number): number {
    const { eye, look } = this.plain(s, t);
    return Math.atan2(eye.x - look.x, eye.z - look.z);
  }
  /** How many metres from top to bottom fit in the picture, where its men are. */
  private size(s: Shot): number {
    return s.far * half(s.lens) * 2;
  }

  /** How badly a cut from one shot to a camera looking from `bearing` would confuse: men who swap left and right, or a picture that only jumps a little. */
  private confuses(before: Shot, men: number[], bearing: number, size: number, t: number): number {
    if (before.kind === "team") return 0;
    const old = this.bearing(before, t), shown = before.target === undefined ? before.men : [...before.men, before.target], both = shown.filter((i) => men.includes(i)), side = (a: number, i: number) => this.choreo.at(i, t).x * Math.cos(a) - this.choreo.at(i, t).z * Math.sin(a);
    let bad = 0;
    // (Always on the same side of the field, so one team stays on the left and the other on the right...)
    if (Math.cos(old) * Math.cos(bearing) < 0) bad += SWAPPED * Math.min(1, Math.abs(Math.cos(bearing)) * 2);
    // (...and above all, two men seen in both shots mustn't change places.)
    let swaps = 0;
    for (const i of both) for (const j of both) if (i < j && this.choreo.team(i) !== this.choreo.team(j)) {
      const was = side(old, i) - side(old, j), is = side(bearing, i) - side(bearing, j);
      if (was * is < 0 && Math.min(Math.abs(was), Math.abs(is)) > 0.4) swaps++;
    }
    bad += Math.min(SWAPPED, swaps * 0.8);
    const ratio = size / this.size(before);
    if (both.length && Math.abs(wrap(bearing - old)) < TURN && Math.max(ratio, 1 / ratio) < SIZE) bad += JUMP;
    return bad;
  }

  /** Over the shoulder of a marksman, with his target further off. Nothing if the target can't be seen well from there. */
  over(who: number, target: number, from: number, to: number, before?: Shot): Shot | null {
    const apart = this.gap(who, target, (from + to) / 2), up = (a: number, b: number) => Math.max(0, Math.min(1, (apart - a) / (b - a)));
    const lens = LENS + (LONG - LENS) * up(LONG_FROM, LONG_TO) + (FAR_LENS - LONG) * up(LONG_TO, FAR_TO), back = HALF / half(lens);
    const ch = this.choreo, times = [0.15, 0.4, 0.65, 0.9].map((k) => from + (to - from) * k);
    let best: Shot | null = null, most = -Infinity;
    for (const steps of BEHIND) for (const side of BESIDE) for (const way of [-1, 1]) for (const high of SHOULDER) {
      const shot: Shot = { from, to, kind: "aim", men: [who], target, angle: side * way, far: steps * back, high, drift: 0, lens, push: 0.12, rise: 0 };
      let worth = 1.2 - Math.abs(steps - 3) * 0.1 - Math.abs(side - 1) * 0.15;
      for (const t of times) {
        const { eye } = this.view(shot, t), me = ch.at(who, t), foe = ch.at(target, t);
        if (this.solid && (this.solid.hit(me.x, 1.3, me.z, eye.x, high, eye.z) < 1 || this.solid.hit(foe.x, 1.3, foe.z, eye.x, high, eye.z) < 1)) worth -= 0.3;
        for (const p of this.cover) {
          if (Math.hypot(p.x - eye.x, p.z - eye.z) < p.r + 0.7) worth -= 0.3;
          for (const m of [me, foe]) {
            const [d, u] = near(p, eye, m);
            if (u < 0.99 && d < p.r + 0.15 && (p.tall || high + (1.2 - high) * u < 1.05)) worth -= 0.25;
          }
        }
        for (const o of this.all) {
          if (o === target || ch.fallen(o, t)) continue;
          const m = ch.at(o, t);
          if (o !== who && Math.hypot(m.x - eye.x, m.z - eye.z) < 1.5) worth -= 0.3;
          const [d, u] = near(m, eye, foe);
          if (d < 0.35 && u < 0.97) worth -= 0.25;
        }
      }
      // (A clear view first; among those, the side of the field we are on.)
      const rank = worth - (before ? this.confuses(before, [who, target], this.bearing(shot, from), this.size(shot), from) * 0.4 : 0);
      if (worth > 0.55 && rank > most) [best, most] = [shot, rank];
    }
    return best;
  }

  /** The best place to film these men from. What matters most happens at `key`. `last` is the last shot of the same size; the place may be limited to those `within` reach. */
  best({ kind, men, from, to, key = (from + to) / 2 }: Plan, before: Shot | null, style: Style, last?: Shot, within?: (s: Shot) => boolean): { shot: Shot; worth: number } | null {
    const ch = this.choreo, wide = kind === "wide", count = Math.max(3, Math.min(10, Math.ceil((to - from) / 0.6))), times = Array.from({ length: count }, (_, k) => from + ((to - from) * (k + 0.5)) / count);
    times.push(key, key, key);
    const spots = times.map((t) => ({ along: (t - from) / Math.max(1, to - from), mid: this.centre(kind, men, t), men: this.all.map((i) => ({ ...ch.at(i, t), i, down: ch.fallen(i, t) })), fits: wide || kind === "track" || Math.abs(t - key) < FITS }));
    const pair = men.length > 1 && !wide && kind !== "track" && kind !== "volley" ? Math.atan2(ch.at(men[1], key).x - ch.at(men[0], key).x, ch.at(men[1], key).z - ch.at(men[0], key).z) : null, facing = kind === "winners" && ch.fight.winner !== null ? (ch.team(men[0]) ? -Math.PI / 2 : Math.PI / 2) : ch.at(men[0], key).yaw;
    let best: Shot | null = null, most = -Infinity;
    for (const lens of style.lenses) for (let a = 0; a < 24; a++) for (const high of style.heights) {
      const tan = half(lens), longer = HALF / tan;
      const angle = (a / 24) * 2 * Math.PI, sin = Math.sin(angle), cos = Math.cos(angle);
      // Far enough back to get them all in. (Close by, around the moment that matters: until then they may still be on their way into the picture.)
      let away = style.tall / (2 * tan);
      for (const s of spots) if (s.fits) for (const m of s.men) if (men.includes(m.i)) {
        const dx = m.x - s.mid.x, dz = m.z - s.mid.z;
        away = Math.max(away, (Math.abs(dx * cos - dz * sin) + 0.8) / (tan * ASPECT) + dx * sin + dz * cos, dx * sin + dz * cos + 3);
      }
      away = Math.min(away, (wide ? WIDE_FAR * this.big : FAR) * longer);
      // (As far off as it looks through the usual lens.)
      const looks = away / longer, start = high + Math.max(0, looks - 5) * (wide ? 0.06 : 0.09);
      let seen = 0, bad = 0;
      for (const s of spots) {
        // (The camera moves during the shot.)
        const far = away * (1 - style.push * s.along), up = Math.max(0.5, start + style.rise * s.along);
        const eye = { x: s.mid.x + sin * far, z: s.mid.z + cos * far };
        if (Math.hypot(eye.x, eye.z) > this.reach) bad += 2;
        for (const p of this.cover) if (Math.hypot(p.x - eye.x, p.z - eye.z) < p.r + 0.7) bad += 1;
        // No tree trunk right in front of the broad view.
        if (wide) for (const p of this.cover) if (p.tall && Math.hypot(p.x - eye.x, p.z - eye.z) < 9 && Math.cos(Math.atan2(eye.x - p.x, eye.z - p.z) - angle) > 0.88) bad += 0.35;
        for (const m of s.men) if (Math.hypot(m.x - eye.x, m.z - eye.z) < 1.4) bad += 0.7;
        if (this.solid && this.solid.hit(s.mid.x, 1.3, s.mid.z, eye.x, up, eye.z) < 1) bad += 2;
        for (const m of s.men) {
          if (!men.includes(m.i)) continue;
          const chest = m.down ? 0.4 : (kind === "winners" ? 0.8 : 1.15) - m.crouch * 0.4;
          let clear = 1;
          if (wide) {
            // Head and feet must be in the picture, and he should not be a speck.
            const dx = m.x - s.mid.x, dz = m.z - s.mid.z, deep = far - dx * sin - dz * cos, tilt = Math.atan2(up - HORIZON, far), edge = Math.atan(tan) * EDGE;
            if (deep < 2 || Math.atan2(up, deep) - tilt > edge || tilt - Math.atan2(up - 2.1, deep) > edge || Math.abs(dx * cos - dz * sin) > deep * tan * ASPECT * 0.92) clear = -0.8;
            else clear = Math.min(1, 0.3 + (8 * longer) / deep);
            if (clear > 0 && this.solid && this.solid.hit(m.x, 1.3, m.z, eye.x, up, eye.z) < 1) clear *= 0.15;
          } else if (Math.abs((m.x - s.mid.x) * cos - (m.z - s.mid.z) * sin) > (far - (m.x - s.mid.x) * sin - (m.z - s.mid.z) * cos) * tan * ASPECT) clear = 0.3;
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
      let worth = (seen / spots.length) * 5 - (bad / spots.length) * 6 + 5 / looks - (wide ? Math.abs(high - 2.4) * 0.15 : high > 3 ? 1.4 : high < 1 ? -style.low : 0) - Math.max(0, looks - (wide ? 18 * this.big : 8)) * 0.15;
      // Two men fighting are best seen from the side; a man alone, or a cheering one, from in front.
      if (kind === "track") worth += Math.abs(Math.sin(angle - facing)) * 0.9 + Math.cos(angle - facing) * 0.4;
      else if (pair !== null && kind !== "winners") worth += Math.abs(Math.sin(angle - pair)) * 0.9;
      else if (!wide) worth += Math.cos(wrap(angle - facing - 0.6)) * (kind === "winners" ? 1.6 : 0.7);
      if (before) {
        worth -= this.confuses(before, men, angle, away * tan * 2, from);
        if (wide && before.kind === "wide" && Math.abs(wrap(angle - before.angle)) < 0.6) worth -= 1.2;
      }
      if (last && wide && last.lens === lens) worth -= AGAIN;
      if (last && Math.abs(last.high - start) < 0.35) worth -= AGAIN;
      if (worth <= most) continue;
      const shot = { from, to, kind, men, key, angle, far: away, high: start, drift: 0, lens, push: style.push, rise: style.rise };
      worth -= this.bumps(shot);
      if (worth > most && (!within || within(shot))) [best, most] = [shot, worth];
    }
    if (!best) return null;
    best.drift = (hash(Math.round(from * 100) + men[0]) % 2 ? 1 : -1) * Math.min(style.drift, (style.drift * 5) / (to - from));
    return { shot: best, worth: most };
  }
}
