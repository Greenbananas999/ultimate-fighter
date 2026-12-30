/**
 * Footwork. The fight plan says where each man has to be; this works out the steps that carry him there, for the
 * whole fight and before it is played. Three rules keep it looking like a man on his legs and not one on wheels:
 *  1. A foot on the ground does not move or swivel until it is picked up again.
 *  2. A foot comes down where his body is about to be, so his weight passes over it and he is never dragged along.
 *  3. One foot goes after the other. Only at a run are both off the ground at once.
 * Pure numbers, no 3D objects. In his own frame x is to his left and z is ahead of him.
 */
import type { Stance } from "./duelChoreo";
import { CREEP_GROUND, creepFoot, RUN_GROUND, runFoot, strideLength } from "./duelRun";

// ── Knobs ──
/** Where the feet want to be when he stands on guard, left foot leading. [to his left, ahead] */
const HOME = [[0.17, 0.2], [-0.17, -0.22]] as const;
/** How far the toes point out on guard, and at a walk (radians, + is to his left). */
const TOES_OUT = [0.12, -0.6] as const, TOES_WALK = 0.08;
/** From the ankle to the ball of the foot, which stays on the ground while the heel comes up (metres). */
export const BALL = 0.13;
/** Walking straight ahead, each foot lands this far to its own side of the middle. */
const NARROW = 0.09;
/** Never closer together than this, side to side (metres), so his legs don't cross or go through one another. */
const APART = 0.15;
/** A foot is moved once it is this far from where it wants to be (metres). Smaller = busier feet. */
const FIDGET = 0.15;
/** He looks this far ahead (seconds) to decide whether to step. */
const AHEAD = 0.24;
/** Seconds from one footfall to the next, standing about and at 3 metres a second. */
const BEAT_SLOW = 0.4, BEAT_FAST = 0.28;
/** The share of that a foot is in the air. The rest of the time both are down. */
const IN_AIR = 0.76;
/** Going straight ahead faster than this (metres a second) for this long (seconds), he runs. */
const RUN_FROM = 2.5, RUN_LASTS = 0.6;
/** Nothing steadies a man further than this from his foot (metres): he has to pick it up, even if the other is in the air. */
const TOO_FAR = 0.62;
/**
 * A lunge or a leap back that carries him further than this (metres) is one big step, planned to come down just as the
 * blow lands: how long that foot is in the air, how soon before the blow it is down, and how far beyond him it reaches.
 */
const LUNGE_FROM = 0.2, LUNGE_AIR = 0.25, LUNGE_EARLY = 0.03, LUNGE_REACH = 0.1;
/**
 * Before a long lunge he gathers himself: the back foot is brought up under him first (this many seconds in the air), if
 * the lunge would otherwise leave it further behind than this (metres). Then the back leg has something to push from.
 */
const GATHER = 0.2, GATHER_FROM = 0.55;
/** A foot hurried to the ground, because the other is being left behind, is still in the air this long (seconds). */
const HURRY = 0.14;

export const STEP_DT = 1 / 60;

/** One spell of a foot on the ground. */
interface Plant {
  x: number;
  z: number;
  yaw: number;
  /** When it comes down and when it leaves again. */
  on: number;
  off: number;
  /** The run or creep he was in when it came down. */
  dash: Dash | null;
  /** How far he rolls up on his toes as he leaves it (radians). */
  roll: number;
}
/** A spell of running (or creeping). `phase[k]` counts strides from its first picture on. */
interface Dash {
  from: number;
  to: number;
  creep: boolean;
  phase: number[];
}
export interface FootAt {
  x: number;
  z: number;
  /** Which way the foot points. */
  yaw: number;
  /** How far the ball of the foot is off the ground, and how far the toes point down. */
  up: number;
  toe: number;
  down: boolean;
  /** How much of his weight is on it, or about to be (0 to 1). */
  bears: number;
}
export interface Track {
  x: Float64Array;
  z: Float64Array;
  yaw: Float64Array;
}

interface Spot {
  x: number;
  z: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (v: number) => { const u = clamp(v, 0, 1); return u * u * (3 - 2 * u); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Steps {
  private plants: [Plant[], Plant[]] = [[], []];
  private dashes: Dash[] = [];
  private n: number;

  /** `stance` tells how he carries himself at a moment, `blows` when he strikes, is struck at or has been knocked back; after `last` he takes no more steps (he is going down); `foothold` keeps his feet out of walls; `gait` is his own rhythm (above 1 = slower, longer steps), so that men side by side don't walk in step. */
  constructor(private track: Track, private stance: (time: number) => Stance, private blows: number[], last = Infinity, private foothold = (_body: Spot, foot: Spot): Spot => foot, private gait = 1) {
    this.n = track.x.length;
    this.findDashes();
    this.plan(Math.min(last, (this.n - 1) * STEP_DT));
  }

  private at(t: number) {
    const f = clamp(t / STEP_DT, 0, this.n - 1), k = Math.floor(f), j = Math.min(this.n - 1, k + 1), u = f - k, { x, z, yaw } = this.track;
    return { x: x[k] + (x[j] - x[k]) * u, z: z[k] + (z[j] - z[k]) * u, yaw: yaw[k] + (yaw[j] - yaw[k]) * u };
  }
  /** His speed over the ground between two moments, ahead and to his left. */
  private going(from: number, to: number) {
    const a = this.at(from), b = this.at(to), dt = Math.max(0.01, to - from), vx = (b.x - a.x) / dt, vz = (b.z - a.z) / dt, sin = Math.sin(a.yaw), cos = Math.cos(a.yaw);
    return { vx, vz, speed: Math.hypot(vx, vz), ahead: vx * sin + vz * cos, left: vx * cos - vz * sin };
  }

  // ── Running ──
  private findDashes() {
    let open: Dash | null = null;
    const close = (k: number) => {
      if (open && k * STEP_DT - open.from >= (open.creep ? 0.3 : RUN_LASTS * 0.6)) {
        open.to = k * STEP_DT;
        this.dashes.push(open);
      }
      open = null;
    };
    for (let k = 0; k < this.n; k++) {
      const t = k * STEP_DT, s = this.stance(t), g = this.going(t - 0.05, t + 0.05), sprint = !!s.running && g.speed > 1.8, creep = sprint && !!s.creep;
      const charge = !sprint && g.ahead > RUN_FROM && Math.abs(g.left) < g.ahead * 0.5 && !(s.crouch! > 0.3);
      if (open && (!(sprint || charge) || open.creep !== creep)) close(k);
      if (sprint || charge) open ??= { from: t, to: t, creep, phase: [] };
    }
    close(this.n - 1);
    for (const d of this.dashes) {
      let p = 0;
      for (let t = d.from; t <= d.to + STEP_DT; t += STEP_DT) {
        const { speed } = this.going(t - 0.05, t + 0.05);
        d.phase.push(p);
        p += (speed * STEP_DT) / stride(speed, d.creep);
      }
    }
  }
  private phase(d: Dash, t: number) {
    const f = clamp((t - d.from) / STEP_DT, 0, d.phase.length - 1), k = Math.floor(f);
    return d.phase[k] + ((d.phase[k + 1] ?? d.phase[k]) - d.phase[k]) * (f - k);
  }
  /** When in this dash the count of strides reaches p (or Infinity). */
  private when(d: Dash, p: number) {
    const k = d.phase.findIndex((q) => q >= p);
    return k < 0 ? Infinity : k === 0 ? d.from : d.from + (k - 1 + (p - d.phase[k - 1]) / Math.max(1e-6, d.phase[k] - d.phase[k - 1])) * STEP_DT;
  }
  /** Where a foot is in a dash, `p` of the way through its stride. */
  private dashFoot(d: Dash, foot: number, t: number, p: number) {
    const b = this.at(t), g = this.going(t - 0.05, t + 0.05), long = stride(g.speed, d.creep), f = (d.creep ? creepFoot : runFoot)(p, long), ux = g.vx / (g.speed || 1), uz = g.vz / (g.speed || 1), side = foot ? -0.07 : 0.07;
    return { x: b.x + ux * f.ahead + uz * side, z: b.z + uz * f.ahead - ux * side, up: f.up, toe: f.toe, yaw: (g.speed > 0.5 ? b.yaw + wrap(Math.atan2(ux, uz) - b.yaw) : b.yaw) + (foot ? -TOES_WALK : TOES_WALK) };
  }

  // ── Planning ──
  /** Where a foot wants to be at time t, given how fast he is going. */
  private home(foot: number, t: number, g = this.going(t - 0.15, t + 0.15)) {
    const b = this.at(t), wide = 1 + (this.stance(t).crouch ?? 0) * 0.55, walk = smooth((g.speed - 0.9) / 1.1), straight = walk * smooth((Math.abs(g.ahead) / (g.speed || 1) - 0.5) / 0.4);
    // Walking, one foot passes the other; on guard, or going sideways, the left one stays in front.
    const side = HOME[foot][0] * wide + ((foot ? -NARROW : NARROW) - HOME[foot][0] * wide) * straight, ahead = HOME[foot][1] * wide * (1 - walk * 0.9);
    return { ...this.out(b, side, ahead), yaw: b.yaw + TOES_OUT[foot] + ((foot ? -TOES_WALK : TOES_WALK) - TOES_OUT[foot]) * straight };
  }
  private out(b: { x: number; z: number; yaw: number }, left: number, ahead: number) {
    const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw);
    return { x: b.x + left * cos + ahead * sin, z: b.z - left * sin + ahead * cos };
  }

  private plan(end: number) {
    const now = [0, 1].map((i) => this.plants[i][0] = { ...this.home(i, 0), ...this.foothold(this.at(0), this.home(i, 0)), on: -Infinity, off: Infinity, dash: null, roll: 0 }) as [Plant, Plant];
    const put = (i: number, p: Plant) => { this.plants[i].push(p); now[i] = p; };
    let busyTill = 0, dash = 0, blow = 0, gathered = -1;
    for (let t = 0; t < end; t += STEP_DT) {
      const d = this.dashes[dash];
      if (d && t >= d.from - 1e-6) {
        this.runPlants(d, now, put);
        dash++;
        t = d.to;
        busyTill = t;
        // A foot that is in the air when he stops running comes down where he is going to stand.
        for (const i of [0, 1]) if (now[i].off < t) {
          const land = Math.max(t + 0.1, now[i].off + 0.3);
          put(i, this.landing(i, now[i], land, 0.1, now[1 - i]));
          busyTill = Math.max(busyTill, land);
        }
        continue;
      }
      const g = this.going(t, t + 0.35), beat = this.gait * (BEAT_SLOW + (BEAT_FAST - BEAT_SLOW) * clamp(g.speed / 3, 0, 1)), air = beat * IN_AIR;
      const here = this.at(t), far = [0, 1].map((i) => {
        const h = this.home(i, t + AHEAD), turned = Math.abs(wrap(h.yaw - now[i].yaw));
        return Math.hypot(h.x - now[i].x, h.z - now[i].z) + Math.max(0, turned - 0.3) * 0.35;
      });
      // A blow coming up: be ready for the step that goes with it, and take it on time.
      while (this.blows[blow] !== undefined && this.blows[blow] - LUNGE_EARLY - LUNGE_AIR < t - STEP_DT) blow++;
      const lunge = this.lunge(this.blows[blow]), go = (this.blows[blow] ?? Infinity) - LUNGE_EARLY - LUNGE_AIR;
      if (lunge && gathered !== blow && t >= go - GATHER && t < go - 0.08 && now[0].on <= t && now[1].on <= t) {
        gathered = blow;
        const back = (now[0].x - now[1].x) * lunge.x + (now[0].z - now[1].z) * lunge.z > 0 ? 1 : 0, then = this.at(this.blows[blow]);
        if (Math.hypot(then.x - now[back].x, then.z - now[back].z) > GATHER_FROM) {
          this.lift(back, now, t);
          put(back, this.landing(back, now[back], go - 0.01, LUNGE_AIR / 2, now[1 - back], true));
          busyTill = go - 0.01;
          continue;
        }
      }
      if (lunge && t >= go) {
        blow++;
        // The leading foot goes, as a fencer's does. But if the other is already so far behind that it would be left
        // there, that one comes through instead, as in walking.
        const front = (now[0].x - now[1].x) * lunge.x + (now[0].z - now[1].z) * lunge.z > 0 ? 0 : 1, then = this.at(this.blows[blow - 1]), land = t + LUNGE_AIR;
        const i = now[1 - front].on <= t && now[front].on <= t && Math.hypot(then.x - now[1 - front].x, then.z - now[1 - front].z) > GATHER_FROM + 0.1 ? 1 - front : front;
        if (now[1 - i].on <= t + 0.08) {
          // (If that foot was on its way somewhere else it goes here instead.)
          if (now[i].on > t) {
            this.plants[i].pop();
            now[i] = this.plants[i][this.plants[i].length - 1];
          } else {
            this.lift(i, now, t);
            now[i].roll = 0.15; // (picked up flat and thrown forwards)
          }
          const p = this.landing(i, now[i], land, LUNGE_EARLY, now[1 - i], true);
          put(i, { ...p, ...this.foothold(this.at(land), { x: p.x + lunge.x * LUNGE_REACH, z: p.z + lunge.z * LUNGE_REACH }) });
          busyTill = land + 0.02;
          continue;
        }
      }
      const inAir = [0, 1].map((i) => t < now[i].on);
      if (t < busyTill) {
        // Thrown further than his standing leg reaches: the foot in the air comes down at once, so that this one can
        // follow. (He never has both off the ground unless he is running.)
        const i = inAir[0] ? 1 : 0, j = 1 - i;
        if (inAir[i] || !inAir[j] || t - now[i].on < 0.1 || Math.hypot(here.x - now[i].x, here.z - now[i].z) < TOO_FAR) continue;
        const from = this.plants[j][this.plants[j].length - 2], land = Math.max(t + 0.05, from.off + HURRY);
        if (land > now[j].on - 0.03) continue;
        this.plants[j].pop();
        now[j] = from;
        put(j, this.landing(j, from, land, 0.08, now[i]));
        busyTill = land;
        continue;
      }
      if (Math.max(...far) < FIDGET * this.gait || (lunge && t + air > go + 0.03 - (lunge.far > GATHER_FROM - 0.15 ? GATHER : 0))) continue;
      // Which foot? The one further out of place. If there is little in it, the one on the side he is going to,
      // for a short step, or else the one that is left behind.
      let i = far[0] > far[1] ? 0 : 1;
      if (Math.abs(far[0] - far[1]) < 0.12) {
        const way = this.going(t, t + 0.8), dist = way.speed * 0.8, lead = (now[0].x - now[1].x) * way.vx + (now[0].z - now[1].z) * way.vz > 0 ? 0 : 1;
        i = dist < 0.7 ? lead : 1 - lead;
      }
      const land = t + air, stays = 2 * beat - air;
      this.lift(i, now, t);
      put(i, this.landing(i, now[i], land, stays / 2, now[1 - i]));
      busyTill = t + beat;
    }
  }

  /** Which way he is thrown by the blow at `at`, if it carries him far. */
  private lunge(at: number | undefined) {
    if (at === undefined) return null;
    const a = this.at(at - LUNGE_EARLY - LUNGE_AIR), b = this.at(at), x = b.x - a.x, z = b.z - a.z, d = Math.hypot(x, z);
    return d > LUNGE_FROM ? { x: x / d, z: z / d, far: d } : null;
  }

  private lift(i: number, now: [Plant, Plant], t: number) {
    now[i].off = t;
    const g = this.going(t - 0.05, t + 0.15);
    now[i].roll = clamp(0.12 + 0.35 * g.ahead, 0.12, 0.75);
  }

  /** A foot coming down at `on`, to stand in the middle of everywhere he goes until twice `wait` seconds later. */
  private landing(i: number, from: Plant, on: number, wait: number, other: Plant, onGuard = false): Plant {
    const mid = on + wait, b = this.at(mid), still = { vx: 0, vz: 0, speed: 0, ahead: 0, left: 0 }, home = (t: number) => (onGuard ? this.home(i, t, still) : this.home(i, t)), h = home(mid);
    const spots = [0, 0.5, 1, 1.5, 2].map((k) => home(on + wait * k)), middle = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
    let x = middle(spots.map((s) => s.x)), z = middle(spots.map((s) => s.z));
    // Clear of the other foot, and not passing across it.
    const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw), gap = ((x - other.x) * cos - (z - other.z) * sin) * (i ? -1 : 1);
    if (gap < APART) {
      const push = (APART - gap) * (i ? -1 : 1);
      x += push * cos;
      z -= push * sin;
    }
    // Within a leg's reach of where he is when it lands.
    const at = this.at(on), dx = x - at.x, dz = z - at.z, d = Math.hypot(dx, dz), most = 0.52 * (1 + (this.stance(on).crouch ?? 0) * 0.2);
    if (d > most) {
      x = at.x + (dx / d) * most;
      z = at.z + (dz / d) * most;
    }
    return { ...this.foothold(at, { x, z }), yaw: from.yaw + wrap(h.yaw - from.yaw), on, off: Infinity, dash: null, roll: 0 };
  }

  /** The footfalls of a run, worked out from the count of strides. */
  private runPlants(d: Dash, now: [Plant, Plant], put: (i: number, p: Plant) => void) {
    const g = this.going(d.from, d.from + 0.3), ground = d.creep ? CREEP_GROUND : RUN_GROUND;
    // The foot that is behind (or already in the air) comes through first. The other pushes off after it.
    const air = [0, 1].find((i) => now[i].on > d.from), behind = (now[0].x - now[1].x) * g.vx + (now[0].z - now[1].z) * g.vz > 0 ? 1 : 0, first = air ?? behind;
    const start = air !== undefined ? now[air].on : d.from + 0.24, p0 = this.phase(d, start);
    const shift = (i: number) => (i === first ? -p0 : -p0 + 0.5); // (count + shift is whole when that foot lands)
    for (const i of [first, 1 - first]) {
      let p = i === first ? p0 : p0 + 0.5;
      if (now[i].on > d.from) p = p0 + (i === first ? 0 : 0.5);
      let from = now[i];
      if (i === first && air !== undefined) {
        // Already on its way down: that footfall is the first of the run.
        from.off = Math.min(d.to, this.when(d, p0 + ground));
        from.roll = 0.7;
        p = p0 + 1;
      } else if (from.off === Infinity) {
        from.off = i === first ? d.from : Math.max(d.from + 0.06, start - 0.04, from.on + 0.08);
        from.roll = 0.6;
      }
      for (; ; p++) {
        const on = this.when(d, p);
        if (on >= d.to - 0.02 || on === Infinity) break;
        const f = this.dashFoot(d, i, on, 0), off = this.when(d, p + ground);
        const plant: Plant = { ...this.foothold(this.at(on), f), yaw: from.yaw + wrap(f.yaw - from.yaw), on, off, dash: d, roll: runFoot(RUN_GROUND, 3).toe };
        put(i, plant);
        from = plant;
      }
    }
    d.phase = d.phase.map((q) => q + shift(0));
  }

  // ── Playing ──
  /** How the run stands: his place in the stride (0 = the left foot lands), or null when he isn't running. */
  running(t: number): { stride: number; creep: boolean } | null {
    const d = this.dashes.find((q) => t >= q.from && t <= q.to);
    if (!d) return null;
    const p = this.phase(d, t);
    return { stride: p - Math.floor(p), creep: d.creep };
  }

  /** Every time a foot comes down: when, where, and how hard (0 to 1). */
  footfalls(): { at: number; x: number; z: number; hard: number }[] {
    return this.plants.flatMap((list) => list.slice(1).map((p, i) => ({ at: p.on, x: p.x, z: p.z, hard: p.dash ? (p.dash.creep ? 0.3 : 1) : clamp(0.25 + Math.hypot(p.x - list[i].x, p.z - list[i].z) * 0.5, 0.25, 0.7) }))).sort((a, b) => a.at - b.at);
  }

  /** Where his body is. */
  body(t: number): { x: number; z: number } {
    return this.at(t);
  }

  /** Where a foot is (0 = left, 1 = right). */
  foot(i: 0 | 1, t: number): FootAt {
    const list = this.plants[i];
    let k = list.length - 1;
    while (k > 0 && list[k - 1].off > t) k--;
    // `k` is the footfall he is standing on or on his way to.
    const to = list[k], from = list[k - 1];
    if (!from || t >= to.on) {
      // Down flat, then up on the toes as his weight goes over it.
      const left = to.off - t, lasts = Math.min(0.3, (to.off - to.on) * 0.6), settle = from ? strike(from, to) * (1 - smooth((t - to.on) / 0.07)) : 0;
      return { x: to.x, z: to.z, yaw: to.yaw, up: 0, toe: left < lasts ? to.roll * (1 - left / lasts) ** 2 : settle, down: true, bears: 1 };
    }
    const u = clamp((t - from.off) / (to.on - from.off), 0, 1), bears = smooth((u - 0.45) / 0.55), e = smooth(u), long = Math.hypot(to.x - from.x, to.z - from.z), yaw = from.yaw + (to.yaw - from.yaw) * e;
    if (from.dash && from.dash === to.dash) {
      // Mid-run: the shape of the stride, fitted to the two footfalls.
      const d = from.dash, ground = d.creep ? CREEP_GROUND : RUN_GROUND, p = ground + u * (1 - ground), f = this.dashFoot(d, i, t, p), a = this.dashFoot(d, i, from.off, ground), b = this.dashFoot(d, i, to.on, 1);
      return { x: f.x + (from.x - a.x) * (1 - u) + (to.x - b.x) * u, z: f.z + (from.z - a.z) * (1 - u) + (to.z - b.z) * u, yaw, up: Math.max(0, f.up - BALL * Math.sin(Math.max(0, f.toe))), toe: f.toe, down: false, bears };
    }
    const lift = 0.035 + 0.075 * Math.min(1.6, long), heel = strike(from, to);
    return { x: from.x + (to.x - from.x) * e, z: from.z + (to.z - from.z) * e, yaw, up: lift * Math.sin(Math.PI * u ** 0.85), toe: from.roll * (1 - smooth(u / 0.75)) + heel * smooth((u - 0.6) / 0.4) + 0.12 * Math.sin(Math.PI * u), down: false, bears };
  }
}

const stride = (speed: number, creep: boolean) => (creep ? 1.3 + 0.2 * speed : strideLength(speed));
/** A long step forwards comes down on the heel. */
const strike = (from: Plant, to: Plant) => -0.28 * clamp(((to.x - from.x) * Math.sin(to.yaw) + (to.z - from.z) * Math.cos(to.yaw) - 0.35) / 0.6, 0, 1);

/**
 * Rub the jerks off a path (a body has weight: it can't start, stop or turn in an instant), but still be exactly where
 * the plan says at the moments in `pins`, when a blow has to land.
 */
export function weighty(raw: ArrayLike<number>, pins: number[], spread = 0.11): Float64Array {
  const n = raw.length, out = new Float64Array(n), r = Math.round((spread * 3) / STEP_DT), w = Array.from({ length: r + 1 }, (_, j) => Math.exp(-0.5 * ((j * STEP_DT) / spread) ** 2));
  for (let k = 0; k < n; k++) {
    let sum = raw[k], all = 1;
    for (let j = 1; j <= r; j++) {
      sum += (raw[Math.max(0, k - j)] + raw[Math.min(n - 1, k + j)]) * w[j];
      all += 2 * w[j];
    }
    out[k] = sum / all;
  }
  const at = (a: ArrayLike<number>, t: number) => { const f = clamp(t / STEP_DT, 0, n - 1), k = Math.floor(f); return a[k] + (a[Math.min(n - 1, k + 1)] - a[k]) * (f - k); };
  const times = [...new Set(pins)].sort((a, b) => a - b), off = times.map((t) => at(raw, t) - at(out, t));
  times.forEach((t, i) => {
    // (Each correction has died away by the time of the next pin.)
    const before = Math.min(0.5, t - (times[i - 1] ?? -9)), after = Math.min(0.5, (times[i + 1] ?? 1e9) - t);
    for (let k = Math.max(0, Math.ceil((t - before) / STEP_DT)); k < n && k * STEP_DT < t + after; k++) {
      const d = k * STEP_DT - t;
      out[k] += off[i] * (1 - smooth(Math.abs(d) / (d < 0 ? before : after)));
    }
  });
  return out;
}
