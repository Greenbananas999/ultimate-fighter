/**
 * The replay's own clock ("stage time"). Real fighters don't trade blows non-stop: they clash,
 * break apart, circle, and go again. The sim logs blows at a steady rate, so the replay stretches
 * a quiet gap every few blows into a breather. Nothing is added to or removed from the fight;
 * the same blows land in the same order, the film just lingers between exchanges.
 */

// ── Pacing knobs ──
/** How many blows the fighters trade before they break apart (picked per exchange, between these). */
const EXCHANGE_MIN = 2;
const EXCHANGE_MAX = 4;
/** Seconds a breather adds (picked per breather, between these). */
const BREATHER_MIN = 1.4;
const BREATHER_MAX = 2.2;
/** A gap between blows must be at least this long (fight seconds) before it can become a breather. */
const QUIET_GAP = 0.5;
/** Fight seconds left alone either side of a blow, so wind-ups and follow-throughs keep their speed. */
const MARGIN = 0.15;

export function hash(n: number): number {
  let h = (n ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** A quiet spell longer than this (fight seconds), with nobody moving, is shortened: both men reloading, say. */
export const LONG_WAIT = 4;
/** What is left of it: this many seconds, plus this share of the spell. */
const WAIT_BASE = 2.6;
const WAIT_SHARE = 0.28;

interface Stretch {
  /** The slice of fight time that is slowed down. */
  from: number;
  to: number;
  /** Seconds added to it (or, below zero, taken away). */
  add: number;
}

export class Tempo {
  private stretches: Stretch[] = [];

  /** `blows` are the fight-second times of every hand-to-hand attack, in order; `waits` the spells when nothing happens. */
  constructor(blows: number[], seed: number, waits: [from: number, to: number][] = []) {
    let inRow = 0;
    let want = EXCHANGE_MIN + (hash(seed) % (EXCHANGE_MAX - EXCHANGE_MIN + 1));
    for (let i = 0; i < blows.length - 1; i++) {
      inRow++;
      const gap = blows[i + 1] - blows[i];
      const left = blows.length - 1 - i; // keep at least two blows for the last exchange
      if (inRow < want || gap < QUIET_GAP || left < 2) continue;
      const pick = hash(seed + i * 131);
      this.stretches.push({ from: blows[i] + MARGIN, to: blows[i + 1] - MARGIN, add: BREATHER_MIN + ((pick % 100) / 100) * (BREATHER_MAX - BREATHER_MIN) });
      inRow = 0;
      want = EXCHANGE_MIN + ((pick >>> 8) % (EXCHANGE_MAX - EXCHANGE_MIN + 1));
    }
    for (const [from, to] of waits) {
      if (to - from < LONG_WAIT || this.stretches.some((s) => s.from < to && s.to > from)) continue;
      this.stretches.push({ from, to, add: WAIT_BASE + WAIT_SHARE * (to - from) - (to - from) });
    }
    this.stretches.sort((a, b) => a.from - b.from);
  }

  /** Fight seconds → stage seconds. */
  toStage(fight: number): number {
    let t = fight;
    for (const s of this.stretches) {
      if (fight <= s.from) break;
      t += s.add * Math.min(1, (fight - s.from) / (s.to - s.from));
    }
    return t;
  }

  /** Stage seconds → fight seconds. */
  toFight(stage: number): number {
    let added = 0;
    for (const s of this.stretches) {
      const start = s.from + added;
      if (stage <= start) break;
      const length = s.to - s.from + s.add;
      if (stage < start + length) return s.from + ((stage - start) / length) * (s.to - s.from);
      added += s.add;
    }
    return stage - added;
  }
}
