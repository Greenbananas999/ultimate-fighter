/** Two small helpers that keep a replay running evenly: a steady clock, and a picture that gets coarser when the computer can't keep up. */
import type * as THREE from "three";

// ── Knobs ──
/** Below this many pictures a second the replay is drawn a little coarser, down to one dot for every dot of the screen... */
const SMOOTH_FPS = 50;
/** ...and below this many, coarser still, but never coarser than this. */
const JERKY_FPS = 30, COARSEST = 0.6;
/** A picture never moves the fight on by more than this (seconds), however long the computer was busy with something else. */
const LONGEST = 0.1;

/**
 * The time from one picture to the next. A screen shows its pictures at an even beat, 60 a second say, but the browser reports
 * the moments a little early or late. Moving everything by those uneven times makes it tremble, so a time that is nearly one
 * beat (or nearly two or three, when pictures were skipped) is taken to be exactly that. What this adds or leaves out is
 * made up for little by little, so the clock never drifts.
 */
export class SteadyClock {
  private last: number | null = null;
  private lately: number[] = [];
  private beat = 0;
  private owed = 0;

  /** `now` is the moment the browser gives with each picture (milliseconds). Returns the seconds since the last one. */
  next(now: number): number {
    const real = this.last === null ? 0 : Math.max(0, (now - this.last) / 1000);
    this.last = now;
    if (real <= 0 || real >= LONGEST) {
      this.owed = 0;
      return Math.min(LONGEST, real);
    }
    // The beat is the middle one of the latest times, so a slow picture here and there makes no difference.
    this.lately.push(real);
    if (this.lately.length === 31) {
      this.beat = [...this.lately].sort((a, b) => a - b)[15];
      this.lately.length = 0;
    }
    const beats = this.beat ? Math.round(real / this.beat) : 0, even = beats * this.beat;
    if (!beats || Math.abs(real - even) > this.beat * 0.2) return real;
    this.owed += real - even;
    const back = Math.max(-0.02, Math.min(0.02, this.owed / even)) * even;
    this.owed -= back;
    return even + back;
  }
}

/** Slower computers get a coarser picture instead of a jerky one. */
export class Sharpness {
  /** Average real seconds per picture lately, and how many were drawn since the sharpness last changed. */
  private time = 1 / 60;
  private drawn = 0;

  constructor(private renderer: THREE.WebGLRenderer, private resize: () => void) {}

  keepUp(dt: number) {
    if (++this.drawn < 20) return; // the first few are always slow
    this.time += (dt - this.time) * 0.04;
    const sharp = this.renderer.getPixelRatio(), least = this.time > 1 / JERKY_FPS ? COARSEST : 1;
    if (this.drawn < 70 || this.time < 1 / SMOOTH_FPS || sharp <= least) return;
    this.renderer.setPixelRatio(Math.max(least, sharp * 0.8));
    this.resize();
    this.time = 1 / 60;
    this.drawn = 0;
  }
}
