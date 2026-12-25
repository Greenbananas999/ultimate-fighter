/**
 * The duel's film editor. It reads the finished choreography once, before the replay starts, and
 * decides which few blows deserve slow motion and when there is something worth cutting to.
 * Knowing what is coming is the point: slow motion eases in before the blow instead of snapping on,
 * and only a handful of blows get it, so the fight keeps its rhythm. It never changes the fight.
 */
import type { Beat, Choreo } from "./duelChoreo";

// ── Slow-motion knobs ──
interface Slow {
  /** Playback speed at the heart of it (1 = full speed). */
  speed: number;
  /** Seconds before the blow that it starts to slow, and how long it stays at its slowest afterwards. */
  before: number;
  hold: number;
  /** Seconds after the blow by which it is back at full speed. */
  after: number;
}
export const KILL: Slow = { speed: 0.2, before: 0.34, hold: 0.1, after: 0.85 };
export const CRIT: Slow = { speed: 0.38, before: 0.22, hold: 0.05, after: 0.5 };
const HIT: Slow = { speed: 0.55, before: 0.18, hold: 0.03, after: 0.36 };
/** One slowed-down moment. */
export interface SlowMoment {
  at: number;
  slow: Slow;
}
/** A killing shot from far off: the camera cuts to the man who is hit, so the change of speed hides in the cut. */
const CUT_IN = 0.03;
/** At least this long (seconds) between two slow-downs, and before the slow-down of the killing blow. */
const APART = 5;
const APART_CRIT = 3;
const BEFORE_KILL = 3;
/** Further apart than this (metres) a shot cuts to the man it kills (see "fallen" in duelCamera). */
const FAR = 8.5;

// ── What to look at ──
/** Runs shorter than this (seconds) aren't worth a shot of their own. */
const RUN_WORTH = 0.9;
/** The camera is on the runner this long before he sets off, and stays this long after he arrives. */
const RUN_LEAD = 0.25;
const RUN_TAIL = 0.5;
/** A change of angle in the middle of a fight needs this much peace since the last blow and before the next. */
const CALM_SINCE = 0.45;
const CALM_UNTIL = 1;

const ease = (u: number) => {
  const v = Math.max(0, Math.min(1, u));
  return v * v * (3 - 2 * v);
};

/** Playback speed at this moment, given all the slow ones. */
export function paceAt(slows: SlowMoment[], time: number): number {
  let pace = 1;
  for (const { at, slow } of slows) {
    const dt = time - at;
    if (dt <= -slow.before || dt >= slow.after) continue;
    const deep = dt < 0 ? ease(1 + dt / slow.before) : 1 - ease((dt - slow.hold) / (slow.after - slow.hold));
    // Halving the speed always takes the same share of the ease, so the eye sees one steady change.
    pace = Math.min(pace, slow.speed ** deep);
  }
  return pace;
}

export class FilmEdit {
  private slows: SlowMoment[] = [];
  private runs: { who: 0 | 1; from: number; to: number }[] = [];
  private blows: number[];

  constructor(private choreo: Choreo) {
    this.blows = choreo.beats.map((b) => b.impact).sort((a, b) => a - b);
    this.pickSlows();
    this.findRuns();
  }

  /** The kill always; then critical hits; then a plain hit here and there where nothing else is near. */
  private pickSlows() {
    const add = (b: Beat, slow: Slow) => this.slows.push({ at: b.impact, slow });
    const free = (b: Beat, apart: number) => this.slows.every((s) => Math.abs(s.at - b.impact) >= (s.at === this.choreo.killTime ? Math.min(apart, BEFORE_KILL) : apart));
    const kill = this.choreo.beats.find((b) => b.kill);
    if (kill) add(kill, kill.shot && this.choreo.gap(kill.impact) > FAR ? { ...KILL, before: CUT_IN } : KILL);
    // (Arrows and bullets that don't kill stay at full speed: the camera is with the man who let fly.)
    const landed = this.choreo.beats.filter((b) => b.hit && !b.kill && !b.ranged).sort((a, b) => b.damage - a.damage);
    for (const b of landed) if (b.crit && free(b, APART_CRIT)) add(b, CRIT);
    for (const b of landed) if (!b.crit && free(b, APART)) add(b, HIT);
  }

  /** The camera cuts to the man who is killed just as he is hit (a camera planned beforehand decides that for itself). */
  cutsToKill() {
    const kill = this.slows.find((s) => s.at === this.choreo.killTime);
    if (kill) kill.slow = { ...KILL, before: CUT_IN };
  }

  /** Playback speed at this moment. */
  pace(time: number): number {
    return paceAt(this.slows, time);
  }

  private findRuns() {
    if (!this.choreo.guns) return;
    const step = 0.1;
    for (const who of [0, 1] as const) {
      let from: number | null = null;
      for (let t = 0; t <= this.choreo.end + step; t += step) {
        const running = t <= this.choreo.end && !!this.choreo.place(t)[who].running;
        if (running) from ??= t;
        else if (from !== null) {
          if (t - from >= RUN_WORTH) this.runs.push({ who, from, to: t });
          from = null;
        }
      }
    }
    this.runs.sort((a, b) => a.from - b.from);
  }

  /** Who is on a run worth following, if anyone. `now` is the man the camera is already with. */
  runner(time: number, now: 0 | 1 | null): 0 | 1 | null {
    const on = this.runs.filter((r) => time >= r.from - RUN_LEAD && time <= r.to + (r.who === now ? RUN_TAIL : -RUN_WORTH));
    return (on.find((r) => r.who === now) ?? on[0])?.who ?? null;
  }

  /** True in the quiet between two exchanges: a good moment to change the angle. */
  calm(time: number): boolean {
    return this.blows.every((b) => time - b > CALM_SINCE || b - time > CALM_UNTIL);
  }
}
