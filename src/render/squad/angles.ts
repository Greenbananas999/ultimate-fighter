/**
 * Where the camera of a squad duel stands: for each shot many places are tried, and the one that sees its men best, with
 * nothing in the way, wins. A shot is taken either from beside the men or over a marksman's shoulder towards his target.
 */
import type { Piece } from "../../sim/cover/ground";
import type { Solid } from "../town/solid";
import { hash } from "../duelTempo";
import type { SquadChoreo } from "./choreo";
import type { Shot } from "./shots";

// ── Knobs ──
/** The picture is this much wider than it is high at least, and the lens takes in this much from top to bottom (its tangent, half of it). */
const ASPECT = 1.6, LENS = Math.tan((19 * Math.PI) / 180);
/** In a broad view men stay this far inside the upper and lower edge (radians from the middle). */
const EDGE = 0.3;
/** Heights to try (metres): close to the men, and looking out over the whole field. */
const HEIGHTS = [1.15, 1.9, 3.1], WIDE_HEIGHTS = [2.4, 4, 6];
/** Never further away than this (metres), close by and for the whole field. */
const FAR = 17, WIDE_FAR = 28;
/** Over a marksman's shoulder: how far behind him, how far to the side of him (the closer, the more he hides), and how high (metres). */
const BEHIND = [2.6, 3.4, 4.4], BESIDE = [0.75, 1.1, 1.5], SHOULDER = [1.6, 2.1];

export type Spot = { x: number; z: number };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How near a spot is to the straight line between two others, and how far along (0 to 1). */
export function near(p: Spot, a: Spot, b: Spot): [number, number] {
  const ex = b.x - a.x, ez = b.z - a.z, u = Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.z - a.z) * ez) / (ex * ex + ez * ez || 1)));
  return [Math.hypot(a.x + ex * u - p.x, a.z + ez * u - p.z), u];
}

export class Angles {
  private all: number[];
  constructor(private choreo: SquadChoreo, private cover: Piece[], private solid: Solid | null) {
    this.all = choreo.men.map((_, i) => i);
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
  gap(a: number, b: number, t: number): number {
    const p = this.choreo.at(a, t), q = this.choreo.at(b, t);
    return Math.hypot(p.x - q.x, p.z - q.z);
  }

  /** The middle of the ground they cover: one man facing five is as important as the five. */
  private field(men: number[], t: number): Spot {
    let x = 0, z = 0;
    for (const at of [-0.8, -0.4, 0, 0.4, 0.8].map((k) => Math.max(0, t + k))) {
      const all = men.map((i) => this.choreo.at(i, at)), xs = all.map((m) => m.x), zs = all.map((m) => m.z);
      x += (Math.min(...xs) + Math.max(...xs)) / 10;
      z += (Math.min(...zs) + Math.max(...zs)) / 10;
    }
    return { x, z };
  }

  /** Where the camera is at this moment of a shot, and what it looks at. */
  view(s: Shot, t: number): { eye: Spot & { y: number }; look: Spot & { y: number } } {
    const m = s.kind === "wide" ? this.field(s.men, t) : this.middle(s.men, t), closer = 1 - 0.05 * Math.min(1, (t - s.from) / 5);
    if (s.target !== undefined) {
      // Behind the marksman, looking past him.
      const a = this.middle([s.target], t), d = Math.hypot(a.x - m.x, a.z - m.z) || 1, x = (a.x - m.x) / d, z = (a.z - m.z) / d, far = s.far * closer;
      return { eye: { x: m.x - x * far - z * s.angle, y: s.high, z: m.z - z * far + x * s.angle }, look: { x: m.x + x * d * 0.7, y: 1.1, z: m.z + z * d * 0.7 } };
    }
    const angle = s.angle + s.drift * (t - (s.from + s.to) / 2), far = s.far * closer;
    return { eye: { x: m.x + Math.sin(angle) * far, y: s.high, z: m.z + Math.cos(angle) * far }, look: { x: m.x, y: s.kind === "wide" ? 0.8 : 0.98, z: m.z } };
  }

  /** Over the shoulder of a marksman, with his target further off. Nothing if the target can't be seen well from there. */
  over(who: number, target: number, from: number, to: number): Shot | null {
    const ch = this.choreo, times = [0.15, 0.4, 0.65, 0.9].map((k) => from + (to - from) * k);
    let best: Shot | null = null, most = 0.55;
    for (const far of BEHIND) for (const side of BESIDE) for (const way of [-1, 1]) for (const high of SHOULDER) {
      const shot: Shot = { from, to, kind: "aim", men: [who], target, angle: side * way, far, high, drift: 0 };
      let worth = 1.2 - Math.abs(far - 3) * 0.1 - Math.abs(side - 1) * 0.15;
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
          if (!ch.seen(o, t) || o === target || ch.fallen(o, t)) continue;
          const m = ch.at(o, t);
          if (o !== who && Math.hypot(m.x - eye.x, m.z - eye.z) < 1.5) worth -= 0.3;
          const [d, u] = near(m, eye, foe);
          if (d < 0.35 && u < 0.97) worth -= 0.25;
        }
      }
      if (worth > most) [best, most] = [shot, worth];
    }
    return best;
  }

  /** The best place to film these men from. What matters most happens at `key`. */
  best(kind: Shot["kind"], men: number[], from: number, to: number, before: Shot, key = (from + to) / 2): Shot {
    const ch = this.choreo, wide = kind === "wide", looks = Math.max(3, Math.min(10, Math.ceil((to - from) / 0.6))), times = Array.from({ length: looks }, (_, k) => from + ((to - from) * (k + 0.5)) / looks);
    times.push(key, key, key);
    const spots = times.map((t) => ({ mid: wide ? this.field(men, t) : this.middle(men, t), men: this.all.filter((i) => ch.seen(i, t)).map((i) => ({ ...ch.at(i, t), i, down: ch.fallen(i, t) })) }));
    const pair = men.length > 1 && !wide ? Math.atan2(ch.at(men[1], key).x - ch.at(men[0], key).x, ch.at(men[1], key).z - ch.at(men[0], key).z) : null, facing = kind === "winners" && ch.fight.winner !== null ? (ch.team(men[0]) ? -Math.PI / 2 : Math.PI / 2) : ch.at(men[0], key).yaw;
    let best: Shot | null = null, most = -Infinity;
    for (let a = 0; a < 24; a++) for (const high of wide ? WIDE_HEIGHTS : HEIGHTS) {
      const angle = (a / 24) * 2 * Math.PI, sin = Math.sin(angle), cos = Math.cos(angle);
      // Far enough back to get them all in.
      let far = wide ? 9 : 4.3;
      for (const s of spots) for (const m of s.men) if (men.includes(m.i)) {
        const dx = m.x - s.mid.x, dz = m.z - s.mid.z;
        far = Math.max(far, (Math.abs(dx * cos - dz * sin) + 0.8) / (LENS * ASPECT) + dx * sin + dz * cos, dx * sin + dz * cos + 3);
      }
      far = Math.min(far, wide ? WIDE_FAR : FAR);
      const up = high + Math.max(0, far - 5) * 0.09;
      let seen = 0, bad = 0;
      for (const s of spots) {
        const eye = { x: s.mid.x + sin * far, z: s.mid.z + cos * far };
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
            const dx = m.x - s.mid.x, dz = m.z - s.mid.z, deep = far - dx * sin - dz * cos, tilt = Math.atan2(up - 0.8, far);
            if (deep < 2 || Math.atan2(up, deep) - tilt > EDGE || tilt - Math.atan2(up - 2.1, deep) > EDGE || Math.abs(dx * cos - dz * sin) > deep * LENS * ASPECT * 0.92) clear = 0.1;
            else clear = Math.min(1, 0.4 + 9 / deep);
            if (this.solid && this.solid.hit(m.x, 1.3, m.z, eye.x, up, eye.z) < 1) clear *= 0.15;
          }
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
      let worth = (seen / spots.length) * 5 - (bad / spots.length) * 6 + 5 / far - (wide ? Math.abs(high - 4) * 0.15 : high > 3 ? 0.7 : 0) - Math.max(0, far - (wide ? 18 : 12)) * 0.15;
      // Two men fighting are best seen from the side; a man alone, or a cheering one, from in front.
      if (pair !== null && kind !== "winners") worth += Math.abs(Math.sin(angle - pair)) * 0.9;
      else if (!wide) worth += Math.cos(wrap(angle - facing - 0.6)) * (kind === "winners" ? 1.6 : 0.7);
      // Stay on the same side of the field, so left stays left, and don't cut to nearly the same picture.
      if (before.kind !== "team" && before.target === undefined) {
        if (Math.sign(cos) === Math.sign(Math.cos(before.angle))) worth += 0.8;
        if (wide && before.kind === "wide" && Math.abs(wrap(angle - before.angle)) < 0.6) worth -= 1.2;
        if (Math.abs(wrap(angle - before.angle)) < 0.45 && men.some((m) => before.men.includes(m)) && Math.abs(far - before.far) < 2.5) worth -= 0.7;
      }
      if (worth > most) [best, most] = [{ from, to, kind, men, angle, far, high: up, drift: 0 }, worth];
    }
    best!.drift = (hash(Math.round(from * 100) + men[0]) % 2 ? 1 : -1) * Math.min(0.05, 0.2 / (to - from));
    return best!;
  }
}
