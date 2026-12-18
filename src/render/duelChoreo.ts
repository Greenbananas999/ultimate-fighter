/**
 * Fight choreography. Reads a finished duel and plans how to act it out:
 *  - turns each attack in the log into a "beat" (wind-up, impact, and how the defender reacts),
 *  - makes the pair circle each other and step in and out instead of standing toe to toe.
 * It only reads the result. Who hits whom, when, and for how much is exactly what the sim decided;
 * the distance between the fighters is the sim's distance plus a little acting room.
 */
import type { Warrior } from "../data/schemas";
import { TICK_SECONDS } from "../sim/balance";
import type { DuelResult } from "../sim/duel";
import { weaponKind, type Look, type WeaponKind } from "./duelLook";
import { attackFor, type AttackClip, type Reaction } from "./duelPose";

export interface Beat {
  /** Who attacks. */
  actor: 0 | 1;
  /** When the blow lands (or the arrow arrives), in fight seconds. */
  impact: number;
  /** When a missile leaves the hand; same as impact for hand-to-hand blows. */
  release: number;
  weapon: string;
  kind: WeaponKind;
  clip: AttackClip;
  ranged: boolean;
  hit: boolean;
  crit: boolean;
  kill: boolean;
  damage: number;
  reaction: Reaction;
  /** A steady pseudo-random number for this beat (which way to dodge, and so on). */
  pick: number;
}

export interface Stance {
  x: number;
  z: number;
  /** Direction the fighter faces (radians, 0 = +Z). */
  yaw: number;
}

// ── Acting room (metres). None of this feeds back into the fight. ──
/** Extra space between the two so limbs and weapons don't overlap at the sim's 1 metre clinch. */
const ELBOW_ROOM = 0.5;
/** How far each fighter hangs back between exchanges. */
const HANG_BACK = 0.32;
/** How far the attacker steps in past his waiting spot (hand weapons / long weapons). */
const STEP_IN = 0.3;
const STEP_IN_LONG = 0.5;
/** Seconds a hand-to-hand blow takes to land after the sim logs it. */
export const BLOW_DELAY = 0.12;
/** Arrow and javelin speed, metres per second. */
const MISSILE_SPEED = 30;

const smoothstep = (a: number, b: number, v: number) => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
/** A bump that rises from `start` to full at `peak`, then fades out by `end`. */
const bump = (t: number, start: number, peak: number, end: number) => (t <= start || t >= end ? 0 : t < peak ? smoothstep(start, peak, t) : 1 - smoothstep(peak, end, t));

function hash(n: number): number {
  let h = (n ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export class Choreo {
  readonly beats: Beat[] = [];
  /** When the killing blow lands, or null if nobody died. */
  readonly killTime: number | null = null;
  readonly loser: 0 | 1 | null = null;
  private angles: Float32Array;
  private origin: number;
  private phase: number;

  constructor(private fight: DuelResult, private warriors: [Warrior, Warrior], looks: [Look, Look]) {
    const ev = fight.events;
    ev.forEach((e, i) => {
      if (e.action !== "attack") return;
      const outcome = ev.slice(i + 1, i + 4).find((o) => o.actor === e.actor && o.t === e.t && (o.action === "hit" || o.action === "miss"));
      if (!outcome) return;
      const kill = ev.slice(i + 1, i + 5).some((o) => o.actor === e.actor && o.t === e.t && o.action === "kill");
      const def = warriors[e.actor].weapons.find((w) => w.name === e.weapon);
      const kind = weaponKind(e.weapon ?? "", def?.range ?? "short");
      const ranged = def?.range === "long";
      const pick = hash(fight.seed + i * 7919);
      const foe = e.actor === 0 ? 1 : 0;
      const shield = looks[foe].shield !== "none";
      const release = ranged ? e.t : e.t + BLOW_DELAY;
      const impact = ranged ? e.t + Math.max(0.25, Math.min(1.1, this.gap(e.t) / MISSILE_SPEED)) : release;
      const clip = attackFor(kind, looks[e.actor].shield !== "none", pick);
      let reaction: Reaction;
      if (outcome.action === "hit") reaction = clip === "thrust" || clip === "bash" ? "gut" : "wound";
      else if (ranged) reaction = shield ? (pick % 3 ? "block" : "sidestep") : pick % 2 ? "sidestep" : "duck";
      else reaction = shield ? (["block", "block", "dodge", "parry"] as const)[pick % 4] : (["parry", "dodge", "duck", "sidestep", "parry"] as const)[pick % 5];
      this.beats.push({ actor: e.actor, impact, release, weapon: e.weapon ?? "", kind, clip, ranged, hit: outcome.action === "hit", crit: !!outcome.crit, kill, damage: outcome.damage ?? 0, reaction, pick });
    });
    // A defender who is busy striking can't also parry: he slips the blow instead.
    for (const b of this.beats) {
      if (b.hit || b.ranged) continue;
      const busy = this.beats.some((o) => o.actor !== b.actor && Math.abs(o.impact - b.impact) < 0.4);
      if (busy && (b.reaction === "parry" || b.reaction === "block")) b.reaction = "dodge";
    }
    const killer = this.beats.find((b) => b.kill);
    if (killer) {
      this.killTime = killer.impact;
      this.loser = killer.actor === 0 ? 1 : 0;
    }

    // Centre the arena on where the fight ends up, so the close fighting happens in the middle.
    const last = fight.frames[fight.frames.length - 1];
    this.origin = last ? (last.pos[0] + last.pos[1]) / 2 : 0;
    this.phase = (fight.seed % 1000) / 159;

    // Circling: work out, tick by tick, how far round the pair has turned. They only circle when close.
    const n = fight.frames.length + 1;
    this.angles = new Float32Array(n);
    for (let k = 1; k < n; k++) {
      const t = k * TICK_SECONDS;
      const close = this.closeness(t);
      const turnRate = 0.6 * Math.sin(t * 0.9 + this.phase) + 0.4 * Math.sin(t * 0.37 + this.phase * 2.1) + 0.25;
      const alive = this.killTime === null || t < this.killTime ? 1 : 0;
      this.angles[k] = this.angles[k - 1] + close * alive * turnRate * TICK_SECONDS;
    }
  }

  /** Both fighters' sim positions at a time (interpolated between ticks). */
  private simPos(time: number): [number, number] {
    const fr = this.fight.frames;
    if (!fr.length) return [-2, 2];
    const f = Math.max(0, Math.min(fr.length - 1, time / TICK_SECONDS));
    const k = Math.floor(f), k2 = Math.min(fr.length - 1, k + 1), u = f - k;
    return [fr[k].pos[0] + (fr[k2].pos[0] - fr[k].pos[0]) * u, fr[k].pos[1] + (fr[k2].pos[1] - fr[k].pos[1]) * u];
  }
  /** How far from the centre of the arena the fighters start. */
  get startReach(): number {
    const [a, b] = this.simPos(0);
    return Math.max(Math.abs(a - this.origin), Math.abs(b - this.origin));
  }
  /** Distance between the fighters according to the sim. */
  gap(time: number): number {
    const [a, b] = this.simPos(time);
    return Math.abs(b - a);
  }
  /** 0 while they are far apart, 1 once they are within striking distance. */
  closeness(time: number): number {
    return 1 - smoothstep(3.2, 6, this.gap(time));
  }
  private angle(time: number): number {
    const f = Math.max(0, Math.min(this.angles.length - 1, time / TICK_SECONDS));
    const k = Math.floor(f), k2 = Math.min(this.angles.length - 1, k + 1);
    return this.angles[k] + (this.angles[k2] - this.angles[k]) * (f - k);
  }

  /** How far a fighter has stepped towards (+) or away from (-) his opponent, and sideways, right now. */
  private footwork(who: 0 | 1, time: number): { along: number; across: number } {
    const close = this.closeness(time);
    // Hang back out of reach, with a restless in-and-out rhythm.
    let along = -close * (HANG_BACK + 0.1 * Math.sin(time * 2.1 + this.phase + who * 2.4));
    let across = 0;
    for (const b of this.beats) {
      const dt = time - b.impact;
      if (dt < -0.6 || (dt > 1.2 && !b.kill)) continue;
      if (b.actor === who) {
        if (!b.ranged) along += (HANG_BACK + (b.kind === "spear" || b.kind === "polearm" ? STEP_IN_LONG : STEP_IN)) * bump(time, b.impact - 0.34, b.impact, b.impact + 0.55);
        if (b.kill) along -= 0.5 * smoothstep(b.impact + 0.7, b.impact + 2, time); // the winner steps back from the body
        continue;
      }
      const side = b.pick % 2 ? 1 : -1;
      if (b.kill) along -= 0.45 * smoothstep(b.impact, b.impact + 0.5, time);
      else if (b.hit) along -= (b.crit ? 0.6 : 0.35) * bump(time, b.impact, b.impact + 0.16, b.impact + 0.95);
      else if (b.reaction === "dodge") along -= 0.5 * bump(time, b.impact - 0.22, b.impact, b.impact + 0.7);
      else if (b.reaction === "sidestep") across += side * 0.6 * bump(time, b.impact - 0.24, b.impact, b.impact + 0.8);
      else if (b.reaction === "block" || b.reaction === "parry") along -= 0.12 * bump(time, b.impact, b.impact + 0.1, b.impact + 0.5);
    }
    return { along, across };
  }

  /** Where each fighter stands and which way he faces at a moment. */
  place(time: number): [Stance, Stance] {
    const t = Math.max(0, time);
    const [a, b] = this.simPos(t);
    const mid = (a + b) / 2 - this.origin;
    const f0 = this.footwork(0, t), f1 = this.footwork(1, t);
    const half = Math.max(0.35, (Math.abs(b - a) + ELBOW_ROOM - f0.along - f1.along) / 2);
    const turn = this.angle(t);
    const ax = Math.cos(turn), az = Math.sin(turn); // the line from fighter 0 to fighter 1
    const dir = b >= a ? 1 : -1;
    const p0 = { x: mid - ax * half * dir - az * f0.across, z: -az * half * dir + ax * f0.across };
    const p1 = { x: mid + ax * half * dir + az * f1.across, z: az * half * dir - ax * f1.across };
    return [
      { ...p0, yaw: Math.atan2(p1.x - p0.x, p1.z - p0.z) },
      { ...p1, yaw: Math.atan2(p0.x - p1.x, p0.z - p1.z) },
    ];
  }

  /** The weapon a fighter has in hand at a moment. */
  weaponAt(who: 0 | 1, time: number): string {
    const w = this.warriors[who].weapons;
    let name = (w.find((x) => x.range === "long") ?? w[0]).name;
    for (const e of this.fight.events) {
      if (e.t > time) break;
      if (e.actor === who && e.action === "switchWeapon" && e.weapon) name = e.weapon;
    }
    return name;
  }
}
