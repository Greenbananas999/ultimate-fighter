/** Two small helpers that keep a replay running evenly: a steady clock, and a picture that gets coarser when the computer can't keep up. */
import type * as THREE from "three";
import { getDetail, plainFor, tooSlowInFull } from "./detail";

// ── Knobs ──
/** Below this many pictures a second the men are drawn plainly (if the Detail setting leaves that to us) and then, if that helps, the picture a little coarser... */
const SMOOTH_FPS = 50;
/** ...and below this many, coarser still, but never coarser than this. */
const JERKY_FPS = 30, COARSEST = 0.6;
/** Between the two, no coarser than this. */
const COARSE = 0.8;
/** A picture never moves the fight on by more than this (seconds), however long the computer was busy with something else. */
const LONGEST = 0.1;
/** A coarser picture is kept only if pictures then take less than this share of the time they took before. */
const HELPS = 0.93;
/** One look can be wrong, because the camera may just have turned to something harder to draw. So it is tried this often in a fight, with this many pictures in between. */
const TRIES = 3, REST = 240;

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

/**
 * Slower computers get a simpler picture instead of a jerky one. First all the men are drawn plainly (see detail.ts and
 * squad/lighter.ts), once and for the rest of the fight, and from the start in later fights as big. If that is not enough the
 * picture gets coarser, one step at a time, but only for as long as that helps: where it is the processor that can't keep up,
 * fewer dots change nothing, and they are given back.
 */
export class Sharpness {
  /** Are the men drawn plainly? (Asked every picture, so the Detail button works at once.) */
  get plain(): boolean {
    return plainFor(this.men);
  }
  /** Average real seconds per picture lately, and how many were drawn since anything last changed. */
  private time = 1 / 60;
  private drawn = 0;
  /** The last step to a coarser picture: how sharp it was before, and how long a picture took then. */
  private tried: { sharp: number; time: number } | null = null;
  /** How often a coarser picture was tried and made no difference, and how many pictures to wait before the next try. */
  private noUse = 0;
  private rest = 0;

  /** `men`: how many fight here. What is too much for this computer is remembered by that number. */
  constructor(private renderer: THREE.WebGLRenderer, private resize: () => void, private men: number) {}

  keepUp(dt: number) {
    this.renderer.domElement.dataset.plain = this.plain ? "1" : ""; // (for the speed readout)
    if (++this.drawn < 20) return; // the first few are always slow
    this.time += (dt - this.time) * 0.04;
    if (this.drawn < 70) return;
    const sharp = this.renderer.getPixelRatio();
    if (this.tried && this.time > this.tried.time * HELPS) {
      // That last step bought nothing: back to how it was.
      const { sharp: before } = this.tried;
      this.noUse++;
      this.rest = REST;
      this.tried = null;
      this.set(before);
      return;
    }
    this.tried = null;
    if (this.rest > 0) this.rest--;
    if (this.time < 1 / SMOOTH_FPS) return;
    if (getDetail() === "auto" && !this.plain) {
      tooSlowInFull(this.men);
      this.drawn = 20;
      return;
    }
    const least = this.time > 1 / JERKY_FPS ? COARSEST : COARSE;
    if (this.noUse >= TRIES || this.rest > 0 || sharp <= least) return;
    this.tried = { sharp, time: this.time };
    this.set(Math.max(least, sharp * 0.8));
  }

  private set(sharp: number) {
    const time = this.time;
    this.renderer.setPixelRatio(sharp);
    this.resize();
    this.drawn = 0;
    // (The average starts again from what it was, so that the next look at it compares like with like.)
    this.time = time;
  }
}
