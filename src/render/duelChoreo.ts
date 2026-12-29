/**
 * Fight choreography. Reads a finished duel and plans how to act it out:
 *  - turns each attack in the log into a "beat" (wind-up, impact, and how the defender reacts),
 *  - groups the blows into exchanges with breathers in between (see duelTempo), where the two
 *    break apart, circle, and sometimes feint,
 *  - makes each fighter step in to strike and give ground when struck or shoved.
 * It only reads the result. Who hits whom, in what order, and for how much is exactly what the sim
 * decided; the distance between the fighters is the sim's distance plus acting room.
 * Every time in here is in "stage seconds" (the replay clock) unless it says fight seconds.
 */
import type { Warrior } from "../data/schemas";
import { TICK_SECONDS } from "../sim/balance";
import type { DuelResult } from "../sim/duel";
import { weaponKind, type Look, type WeaponKind } from "./duelLook";
import { planDeath, type Death } from "./duelDeath";
import { answer, attackFor, isStopped, type AttackClip, type Reaction } from "./duelPose";
import { CoverStage } from "./coverStage";
import type { Place } from "./arena/places";
import { Gunplay } from "./duelGunplay";
import { STEP_DT, Steps, weighty, type Track } from "./duelSteps";
import { hash, Tempo } from "./duelTempo";
import { buildWeapon } from "./duelWeapons";

export interface Beat {
  /** Who attacks, and whom. */
  actor: number;
  target: number;
  /** When the blow lands (or the arrow arrives), in fight seconds. */
  impact: number;
  /** When a missile leaves the hand; same as impact for hand-to-hand blows. */
  release: number;
  weapon: string;
  kind: WeaponKind;
  clip: AttackClip;
  ranged: boolean;
  /** Fired from a gun. */
  shot: boolean;
  /** Automatic guns: rounds in this burst, and how many of them hit (1 and 0 or 1 for everything else). */
  rounds: number;
  hits: number;
  hit: boolean;
  crit: boolean;
  kill: boolean;
  damage: number;
  reaction: Reaction;
  /** A steady pseudo-random number for this beat (which way to dodge, and so on). */
  pick: number;
  /**
   * How far apart the two must stand when this blow lands for the weapon's point to arrive on its
   * target (the body, the shield or the parrying blade) with the arm comfortably extended.
   * 0 = leave the distance alone (missiles, shield bashes, clean misses).
   */
  spacing: number;
  /** Gun duels with cover: the piece this shot struck or went through, and where it was aimed. */
  piece?: number;
  aimed?: [number, number];
}

/**
 * What a fighter needs from the plan of a fight, whether it is a duel or a squad duel. Men are numbered from 0.
 * All times are on the replay clock.
 */
export interface Script {
  readonly beats: Beat[];
  /** Only the blows he strikes or receives. */
  beatsOf(who: number): Beat[];
  readonly feints: Feint[];
  readonly guns: Gunplay | null;
  /** 0 while he is far from any enemy, 1 within striking distance; and how much of a breather he is taking. */
  closeness(time: number, who: number): number;
  rest(time: number, who: number): number;
  weaponAt(who: number, time: number): string;
  steps(who: number): Steps | null;
  /** When he has won and may celebrate (null if he never does). */
  wonAt(who: number): number | null;
  /** When the blow that kills him lands, and how he goes down (null if he lives). */
  dies(who: number): { at: number; death: Death } | null;
  /** The enemy his weapon has to be kept out of right now, if any. */
  rival(who: number, time: number): number | null;
  /** How the two stand as this blow lands, while the blows are being rehearsed; call `respace` after changing its `spacing`. */
  facing(beat: Beat): [attacker: Stance, defender: Stance];
  respace(): void;
  /** Blows with the same name are struck in the same way, so one rehearsal does for all of them. */
  alike?(beat: Beat): string;
}

/** A fake attack during a breather: a step in and a half-swing to test the other man. Purely for show. */
export interface Feint {
  actor: number;
  at: number;
  pick: number;
}

export interface Stance {
  x: number;
  z: number;
  /** Direction the fighter faces (radians, 0 = +Z). */
  yaw: number;
  /** Gun duels with cover: how far he crouches (0 to 1), leans out to his right (0 to 1, or to his left: 0 to -1), and whether he is running. */
  crouch?: number;
  lean?: number;
  running?: boolean;
  /** ...low and quietly. */
  creep?: boolean;
  /** 1 = close up against his cover, so a long gun is held across the body. */
  tuck?: number;
  /** Squad duels: how much he stands in a shield wall, shield up beside his neighbour's (0 to 1). */
  wall?: number;
}

/** Blows that go in at the belly or the ribs. */
export const LOW: AttackClip[] = ["thrust", "bash", "bodyhook", "sidekick"];

// ── Acting room (metres). None of this feeds back into the fight. ──
/** Extra space between the two so limbs and weapons don't overlap at the sim's 1 metre clinch. */
const ELBOW_ROOM = 0.5;
/** A little more when both carry shields, so the two shields don't end up inside each other. */
const SHIELD_ROOM = 0.2;
/** How far each fighter hangs back between blows. */
const HANG_BACK = 0.32;
/** How much further each backs off (on average) during a breather between exchanges. */
const REST_BACK = 0.5;
/** How far a feint steps in, and how far the other man gives way. */
const FEINT_STEP = 0.55;
const FLINCH_STEP = 0.22;
/** How far a blocked attacker is shoved back, and how far a shield-bearer steps into his block. */
const SHOVE = 0.28;
const BLOCK_STEP = 0.1;
/**
 * How fast a man goes sideways round the other (metres a second): the quickest of his restless shuffle while they trade
 * blows, and his steady prowl during a breather. A man stepping sideways on guard takes short steps, about two a second;
 * much over half a metre a second and he has to bound along, which looks like hopping.
 */
const SHUFFLE = 0.45, PROWL = 0.6;
/** Among cover, how far they pace to either side of a straight line between them (radians). */
const PACING = 0.7;
/** How far the attacker steps in past his waiting spot (hand weapons / long weapons). */
const STEP_IN = 0.3;
const STEP_IN_LONG = 0.5;
/**
 * How long these steps take (seconds). A body has weight: it goes in with one driving step and comes back out more
 * slowly, and even a man who is hit or leaps aside needs a quarter of a second to get going. Any quicker and his legs
 * can't keep up, so he seems to bounce over the ground.
 */
/** How long before and after a blow the two take to drift to the distance it needs, and back (seconds). */
const DRIFT_TAKES = 2;
const IN_TAKES = 0.45, OUT_TAKES = 0.8, KNOCKED_TAKES = 0.28, DODGE_TAKES = 0.3;
// Striking distance = how far a striking body carries the shoulder forward + a comfortably extended arm
// + the weapon from hand to point + how far in front of the other man the thing being hit is.
export const LUNGE = 0.42;
export const ARM = 0.45;
export const COVER_BODY = 0.22;
export const COVER_SHIELD = 0.55;
export const COVER_BLADE = 0.4;
/** Seconds a hand-to-hand blow takes to land after the sim logs it. */
export const BLOW_DELAY = 0.12;
/** Arrow and javelin speed, metres per second. */
export const MISSILE_SPEED = 30;
/** Bullets on screen: far slower than real ones, but still too quick to follow. */
export const BULLET_SPEED = 260;
/** Seconds either side of anything happening that are never hurried over. */
const WAIT_MARGIN = 1.1;

/** The sim moves men along at a steady pace and stops them dead. Their paths are eased over this long either side (fight seconds). */
const EASE = 0.3;
/** How long after the end of the fight they may still move about (seconds). */
const AFTER = 6;

export const smoothstep = (a: number, b: number, v: number) => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
/** A bump that rises from `start` to full at `peak`, then fades out by `end`. */
export const bump = (t: number, start: number, peak: number, end: number) => (t <= start || t >= end ? 0 : t < peak ? smoothstep(start, peak, t) : 1 - smoothstep(peak, end, t));

export class Choreo implements Script {
  readonly beats: Beat[] = [];
  readonly feints: Feint[] = [];
  /** When the killing blow lands, or null if nobody died. */
  readonly killTime: number | null = null;
  readonly loser: 0 | 1 | null = null;
  /** How the loser dies (see duelDeath). */
  readonly death: Death | null = null;
  /** When the replay clock reaches the end of the fight. */
  readonly end: number;
  private tempo: Tempo;
  /** Who is aiming, firing and loading, when either man has a gun. */
  readonly guns: Gunplay | null;
  /** When each hand-to-hand blow lands, in order. */
  private clashes: number[] = [];
  private angles: Float32Array;
  private origin: number;
  private phase: number;
  private room: number;
  /** In a gun duel with cover: where each man really is. */
  private stage: CoverStage | null = null;
  /** The blows that set their own striking distance, widest first. */
  private spaced: Beat[] = [];
  /** How much wider or closer than the fight's own distance each of those needs them to stand. */
  private drifts: { at: number; by: number }[] | null = null;
  /** Their paths and every step they take, once the distances of the blows are settled. */
  private walk: { tracks: [Track, Track]; steps: [Steps, Steps] } | null = null;

  constructor(private fight: DuelResult, private warriors: [Warrior, Warrior], looks: [Look, Look], place: Place["id"]) {
    this.room = ELBOW_ROOM + (looks[0].shield !== "none" && looks[1].shield !== "none" ? SHIELD_ROOM : 0);
    if (fight.cover) this.stage = new CoverStage(fight, place);
    const ev = fight.events;
    const isRanged = (actor: 0 | 1, weapon?: string) => warriors[actor].weapons.find((w) => w.name === weapon)?.range === "long";
    this.tempo = new Tempo(ev.filter((e) => e.action === "attack" && !isRanged(e.actor, e.weapon)).map((e) => e.t), fight.seed, warriors.some((w) => w.weapons.some((x) => x.firearm)) ? this.waits() : []);
    this.end = this.tempo.toStage(fight.duration);

    // How long each weapon is from the hand to its point (measured off the same model the fighter carries).
    const lengths = new Map<string, number>();
    const lengthOf = (kind: WeaponKind, name: string) => lengths.get(name) ?? lengths.set(name, buildWeapon(kind, name).edge[1]).get(name)!;

    ev.forEach((e, i) => {
      if (e.action !== "attack") return;
      const outcome = ev.slice(i + 1, i + 4).find((o) => o.actor === e.actor && o.t === e.t && (o.action === "hit" || o.action === "miss"));
      if (!outcome) return;
      const kill = ev.slice(i + 1, i + 5).some((o) => o.actor === e.actor && o.t === e.t && o.action === "kill");
      const def = warriors[e.actor].weapons.find((w) => w.name === e.weapon);
      const kind = weaponKind(e.weapon ?? "", def?.range ?? "short");
      const ranged = def?.range === "long", shot = !!def?.firearm;
      const pick = hash(fight.seed + i * 7919);
      const foe = e.actor === 0 ? 1 : 0;
      const shield = looks[foe].shield !== "none";
      const release = this.tempo.toStage(e.t) + (ranged ? 0 : BLOW_DELAY);
      const impact = shot ? release + Math.max(0.03, this.simGap(e.t) / BULLET_SPEED) : ranged ? release + Math.max(0.25, Math.min(1.1, this.simGap(e.t) / MISSILE_SPEED)) : release;
      const clip = attackFor(kind, looks[e.actor].shield !== "none", pick, e.weapon ?? "");
      // A blow coming down from above is met high; a thrust or a rising cut is met in front and knocked aside.
      const high = clip === "slash" || clip === "heavy" || clip === "overarm" || clip === "throw";
      const block: Reaction = high ? "blockHigh" : "block", parry: Reaction = high ? "parry" : "parrySide";
      let reaction: Reaction;
      if (outcome.action === "hit") reaction = LOW.includes(clip) ? "gut" : "wound";
      else if (shot) reaction = "flinch";
      else if (ranged) reaction = shield ? (pick % 3 ? block : "sidestep") : pick % 2 ? "sidestep" : "duck";
      else reaction = shield ? ([block, block, "dodge", parry] as Reaction[])[pick % 4] : ([parry, "dodge", "duck", "sidestep", parry] as Reaction[])[pick % 5];
      reaction = answer(reaction, kind, this.kindAt(foe, impact), shield, pick);
      let spacing = 0;
      if (!ranged && clip !== "bash" && (outcome.action === "hit" || isStopped(reaction))) {
        const length = lengthOf(kind, e.weapon ?? "");
        spacing = LUNGE + ARM + (outcome.action === "hit" ? length + COVER_BODY : reaction === parry ? length * 0.75 + COVER_BLADE : length + COVER_SHIELD);
      }
      this.beats.push({ actor: e.actor, target: foe, impact, release, weapon: e.weapon ?? "", kind, clip, ranged, shot, hit: outcome.action === "hit", crit: !!outcome.crit, kill, damage: outcome.damage ?? 0, rounds: e.rounds ?? 1, hits: outcome.action === "hit" ? (outcome.rounds ?? 1) : 0, reaction, pick, spacing, piece: outcome.piece, aimed: e.x === undefined ? undefined : [e.x, e.z!] });
    });
    // A defender who is busy striking can't also parry: he slips the blow instead.
    for (const b of this.beats) {
      if (b.hit || b.ranged) continue;
      const busy = this.beats.some((o) => o.actor !== b.actor && Math.abs(o.impact - b.impact) < 0.4);
      if (busy && isStopped(b.reaction)) {
        b.reaction = "dodge";
        b.spacing = 0;
      }
    }
    const killer = this.beats.find((b) => b.kill);
    if (killer) {
      this.killTime = killer.impact;
      this.loser = killer.actor === 0 ? 1 : 0;
      this.death = planDeath(killer, (this.stage?.at(this.loser, this.toFight(killer.impact)).crouch ?? 0) * (1 - this.closeness(killer.impact)));
    }
    this.guns = warriors.some((w) => w.weapons.some((x) => x.firearm)) ? new Gunplay(fight, warriors, (t) => this.toStage(t), (t) => this.toFight(t)) : null;
    this.respace();
    this.clashes = this.beats.filter((b) => !b.ranged).map((b) => b.impact).sort((x, y) => x - y);

    // Feints: in most of the longer breathers one fighter tests the other with a fake attack.
    for (let k = 0; k < this.clashes.length - 1; k++) {
      const span = this.clashes[k + 1] - this.clashes[k];
      const pick = hash(fight.seed + k * 977 + 5);
      if (span >= 2.3 && pick % 10 < 7) this.feints.push({ actor: (pick >>> 4) % 2 ? 1 : 0, at: this.clashes[k] + span * 0.5, pick });
    }

    // Centre the arena on where the fight ends up, so the close fighting happens in the middle.
    const last = fight.frames[fight.frames.length - 1];
    // (With cover standing about, the ground stays where it is.)
    this.origin = last && !this.stage ? (last.pos[0] + last.pos[1]) / 2 : 0;
    this.phase = (fight.seed % 1000) / 159;

    // Circling: work out, tick by tick, how far round the pair has turned. They only circle when close:
    // a restless shuffle while trading blows, a steady prowl in one direction during a breather.
    const n = Math.ceil(this.end / TICK_SECONDS) + 2;
    this.angles = new Float32Array(n);
    for (let k = 1; k < n; k++) {
      const t = k * TICK_SECONDS;
      const lull = this.lull(t);
      const shuffle = ((0.6 * Math.sin(t * 0.9 + this.phase) + 0.4 * Math.sin(t * 0.37 + this.phase * 2.1) + 0.25) / 1.25) * SHUFFLE;
      const roomy = this.clearAround(t);
      const prowl = (hash(fight.seed + lull.k * 613) % 2 ? 1 : -1) * PROWL;
      const alive = this.killTime === null || t < this.killTime ? 1 : 0;
      // The further apart they stand, the bigger the circle each walks, so the turning is slower: it is his speed over the ground that is set.
      const radius = (this.gap(t) + this.room) / 2 + HANG_BACK + REST_BACK * lull.rest;
      this.angles[k] = this.angles[k - 1] + ((this.closeness(t) * alive * roomy * (shuffle * (1 - 0.6 * lull.rest) + prowl * lull.rest)) / radius) * TICK_SECONDS;
    }
  }

  /** With cover about, they only circle where nothing stands in their way (1 = plenty of room, 0 = none). */
  private clearAround(time: number): number {
    if (!this.stage) return 1;
    const [a, b] = this.simSpots(this.toFight(time)), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    return smoothstep(2.2, 3.4, this.stage.room(x, z));
  }

  /** Spells when neither man moves, strikes or shoots (fight seconds). */
  private waits(): [number, number][] {
    const fr = this.fight.frames, busy = this.fight.events.filter((e) => e.action === "attack" || e.action === "misfire" || e.action === "advance" || e.action === "up" || e.action === "dash" || e.action === "rush" || e.action === "charge" || e.action === "reload" || e.action === "reloaded").map((e) => e.t), out: [number, number][] = [];
    let from: number | null = null;
    for (let k = 1; k <= fr.length; k++) {
      const still = k < fr.length && [0, 1].every((i) => (fr[k].men ? Math.hypot(fr[k].men![i].x - fr[k - 1].men![i].x, fr[k].men![i].z - fr[k - 1].men![i].z) < 0.05 : Math.abs(fr[k].pos[i] - fr[k - 1].pos[i]) < 0.005)) && !busy.some((t) => Math.abs(t - fr[k].t) < 0.01);
      if (still) from ??= fr[k].t;
      else if (from !== null) {
        out.push([from + WAIT_MARGIN, fr[k - 1].t - WAIT_MARGIN]);
        from = null;
      }
    }
    return out;
  }

  /** Replay clock → fight seconds (for the health bars, the play-by-play and the clock on screen). */
  toFight(time: number): number {
    return this.tempo.toFight(Math.max(0, time));
  }
  toStage(fightTime: number): number {
    return this.tempo.toStage(fightTime);
  }

  /** Both fighters' sim positions at a fight-seconds time (interpolated between ticks). */
  private simPos(fightTime: number): [number, number] {
    const fr = this.fight.frames;
    if (!fr.length) return [-2, 2];
    const f = Math.max(0, Math.min(fr.length - 1, fightTime / TICK_SECONDS));
    const k = Math.floor(f), k2 = Math.min(fr.length - 1, k + 1), u = f - k;
    return [fr[k].pos[0] + (fr[k2].pos[0] - fr[k].pos[0]) * u, fr[k].pos[1] + (fr[k2].pos[1] - fr[k].pos[1]) * u];
  }
  /** The same with the starts and stops softened. */
  private easedPos(fightTime: number): [number, number] {
    let a = 0, b = 0, all = 0;
    for (let k = -3; k <= 3; k++) {
      const p = this.simPos(fightTime + (k / 4) * EASE), w = 4 - Math.abs(k);
      a += p[0] * w;
      b += p[1] * w;
      all += w;
    }
    return [a / all, b / all];
  }
  /** The same on the ground, [x, z] each. */
  private simSpots(fightTime: number): [[number, number], [number, number]] {
    if (!this.stage) return this.simPos(fightTime).map((x) => [x, 0]) as [[number, number], [number, number]];
    const a = this.stage.at(0, fightTime), b = this.stage.at(1, fightTime);
    return [[a.x, a.z], [b.x, b.z]];
  }
  private simGap(fightTime: number): number {
    if (this.stage) {
      const [p, q] = this.simSpots(fightTime);
      return Math.hypot(p[0] - q[0], p[1] - q[1]);
    }
    const [a, b] = this.simPos(fightTime);
    return Math.abs(b - a);
  }
  /** How far from the centre of the arena the fighters start. */
  get startReach(): number {
    const [a, b] = this.simPos(0);
    return Math.max(Math.abs(a - this.origin), Math.abs(b - this.origin));
  }
  /** Distance between the fighters according to the sim. */
  gap(time: number): number {
    return this.simGap(this.toFight(time));
  }
  /** 0 while they are far apart, 1 once they are within striking distance. */
  closeness(time: number): number {
    return 1 - smoothstep(3.2, 6, this.gap(time));
  }
  /**
   * Are they trading blows or taking a breather? `rest` is 0 around every blow and rises to 1 when
   * the last blow is over a second old and the next is most of a second away. `k` numbers the breather.
   */
  private lull(time: number): { rest: number; k: number } {
    const c = this.clashes;
    let k = -1;
    while (k + 1 < c.length && c[k + 1] <= time) k++;
    if (this.killTime !== null && time >= this.killTime) return { rest: 0, k };
    const since = k >= 0 ? time - c[k] : 9, until = k + 1 < c.length ? c[k + 1] - time : 9;
    return { rest: Math.min(smoothstep(0.45, 1.05, since), smoothstep(0.35, 0.85, until)), k };
  }
  /** 0 while trading blows, 1 while broken apart between exchanges (and only once they have closed in). */
  rest(time: number): number {
    return this.lull(time).rest * this.closeness(time);
  }
  private angle(time: number): number {
    const f = Math.max(0, Math.min(this.angles.length - 1, time / TICK_SECONDS));
    const k = Math.floor(f), k2 = Math.min(this.angles.length - 1, k + 1);
    return this.angles[k] + (this.angles[k2] - this.angles[k]) * (f - k);
  }

  /** How far a fighter has stepped towards (+) or away from (-) his opponent, and sideways, right now. */
  private footwork(who: 0 | 1, time: number): { along: number; across: number } {
    const close = this.closeness(time);
    const lull = this.lull(time);
    // In each breather one of them gives more ground than the other (0.6 to 1.4 times the average).
    const share = 0.6 + (hash(this.fight.seed + lull.k * 977) % 100) / 125;
    // Hang back out of reach, with a restless in-and-out rhythm; further back during a breather.
    // Spear and polearm fights already stand well apart, so they back off less.
    const room = 1 - 0.45 * smoothstep(1.2, 2.4, this.gap(time));
    let along = -close * (HANG_BACK + 0.08 * Math.sin(time * 2.1 + this.phase + who * 2.4) + REST_BACK * room * lull.rest * (who === 0 ? share : 2 - share));
    let across = 0;
    for (const b of this.beats) {
      const dt = time - b.impact;
      if (dt < -0.6 || (dt > 1.3 && !b.kill)) continue;
      const stopped = !b.hit && !b.ranged && isStopped(b.reaction);
      if (b.actor === who) {
        if (!b.ranged) along += (HANG_BACK + (b.kind === "spear" || b.kind === "polearm" || b.kind === "bayonet" ? STEP_IN_LONG : STEP_IN)) * bump(time, b.impact - IN_TAKES, b.impact, b.impact + OUT_TAKES);
        if (stopped) along -= SHOVE * bump(time, b.impact, b.impact + KNOCKED_TAKES, b.impact + 1); // his blow is turned and he is shoved off
        if (b.kill) along -= 0.5 * smoothstep(b.impact + 0.7, b.impact + 2, time); // the winner steps back from the body
        continue;
      }
      const side = b.pick % 2 ? 1 : -1;
      if (b.kill) {
        // Knocked back at once, then stumbling, until his legs give way.
        const d = this.death!, u = Math.max(0, Math.min(1, dt / d.gives));
        along -= d.back * (0.35 * smoothstep(0, 0.3, u) + 0.65 * u);
        across += d.aside * smoothstep(0, 1, u);
      }
      else if (b.hit) along -= (b.crit ? 0.5 : 0.35) * bump(time, b.impact, b.impact + KNOCKED_TAKES, b.impact + 1.1);
      else if (b.reaction === "dodge") along -= 0.5 * bump(time, b.impact - DODGE_TAKES, b.impact, b.impact + 0.9);
      else if (b.reaction === "sidestep") across += side * 0.55 * bump(time, b.impact - DODGE_TAKES, b.impact, b.impact + 0.9);
      else if (b.reaction === "block" || b.reaction === "blockHigh") along += (b.ranged ? 0 : BLOCK_STEP) * bump(time, b.impact - 0.2, b.impact + 0.05, b.impact + 0.5); // meets the blow with the shield
      else if (stopped) along -= 0.12 * bump(time, b.impact, b.impact + 0.1, b.impact + 0.5);
    }
    for (const f of this.feints) {
      if (time < f.at - 0.5 || time > f.at + 0.9) continue;
      if (f.actor === who) along += FEINT_STEP * bump(time, f.at - 0.45, f.at, f.at + 0.7);
      else along -= FLINCH_STEP * bump(time, f.at - 0.12, f.at + 0.16, f.at + 0.8);
    }
    return { along, across };
  }

  beatsOf(): Beat[] {
    return this.beats;
  }
  wonAt(who: number): number | null {
    return who === this.loser ? null : this.killTime;
  }
  dies(who: number): { at: number; death: Death } | null {
    return who === this.loser ? { at: this.killTime!, death: this.death! } : null;
  }
  rival(who: number): number {
    return 1 - who;
  }
  facing(beat: Beat): [Stance, Stance] {
    const at = this.plan(beat.impact);
    return [at[beat.actor], at[beat.target]];
  }

  /** Call after changing any blow's `spacing`. */
  respace() {
    this.walk = null;
    this.drifts = null;
    this.spaced = this.beats.filter((b) => b.spacing > 0).sort((x, y) => y.spacing - x.spacing);
  }

  /** Where each fighter stands and which way he faces at a moment. */
  place(time: number): [Stance, Stance] {
    const { tracks } = (this.walk ??= this.workOutSteps()), plan = this.plan(time), f = Math.max(0, Math.min(tracks[0].x.length - 1, time / STEP_DT)), k = Math.floor(f), u = f - k;
    return plan.map((s, i) => {
      const at = (a: ArrayLike<number>) => a[k] + ((a[k + 1] ?? a[k]) - a[k]) * u;
      return { ...s, x: at(tracks[i].x), z: at(tracks[i].z), yaw: at(tracks[i].yaw) };
    }) as [Stance, Stance];
  }
  /** The steps a fighter takes (null while the blows are still being rehearsed). */
  steps(who: number): Steps | null {
    return this.walk?.steps[who] ?? null;
  }
  /** Go through the whole plan: give their paths some weight, then find the footsteps that carry them along. */
  private workOutSteps() {
    const n = Math.ceil((this.end + AFTER) / STEP_DT) + 1, tracks = [0, 1].map(() => ({ x: new Float64Array(n), z: new Float64Array(n), yaw: new Float64Array(n) }));
    const plans = Array.from({ length: n }, (_, k) => this.plan(k * STEP_DT)), stage = this.stage;
    for (let k = 0; k < n; k++) plans[k].forEach((s, i) => {
      const t = tracks[i], was = k ? t.yaw[k - 1] : s.yaw;
      t.x[k] = s.x;
      t.z[k] = s.z;
      t.yaw[k] = was + Math.atan2(Math.sin(s.yaw - was), Math.cos(s.yaw - was));
    });
    const pins = this.spaced.map((b) => b.impact), ease = (t: Track) => ({ x: weighty(t.x, pins), z: weighty(t.z, pins), yaw: weighty(t.yaw, pins) }), eased: [Track, Track] = [ease(tracks[0]), ease(tracks[1])];
    // (Cutting a corner must not take anyone through his cover.)
    if (stage) ([0, 1] as const).forEach((i) => {
      const { x, z } = eased[i];
      for (let k = 0; k < n; k++) ({ x: x[k], z: z[k] } = stage.outside({ x: x[k], z: z[k] }, stage.at(i, this.toFight(k * STEP_DT))));
    });
    // The moments a step has to be down by: every blow, and the end of being knocked or shoved back by one.
    const blows = (i: number) => this.beats.filter((b) => !b.ranged).flatMap((b) => ((b.target === i && b.hit && !b.kill) || (b.actor === i && !b.hit && isStopped(b.reaction)) ? [b.impact, b.impact + KNOCKED_TAKES] : [b.impact])).sort((x, y) => x - y);
    const steps = eased.map((t, i) => new Steps(t, (time) => plans[Math.max(0, Math.min(n - 1, Math.round(time / STEP_DT)))][i], blows(i), this.loser === i ? this.killTime! + this.death!.gives + 0.2 : Infinity, stage ? (body, foot) => stage.foothold(body, foot) : undefined)) as [Steps, Steps];
    return { tracks: eased, steps };
  }
  /** How far each man is from the middle between them, going by the fight and their footwork alone. */
  private reach(t: number) {
    const [a, b] = this.easedPos(this.toFight(t));
    const men = this.stage && ([0, 1] as const).map((i) => this.stage!.at(i, this.toFight(t)));
    const f0 = this.footwork(0, t), f1 = this.footwork(1, t);
    // Each fighter's own distance from the middle, so a lunge moves the man who lunges and nobody else.
    // (With cover the extra room between them only opens up once they are close.)
    const near = men ? this.closeness(t) : 1, apart = men ? Math.hypot(men[1].x - men[0].x, men[1].z - men[0].z) : Math.abs(b - a);
    const base = (apart + this.room * near) / 2;
    return { a, b, men, f0, f1, near, h0: base - f0.along, h1: base - f1.along };
  }
  /**
   * Their weapons decide how far apart they fight: two spearmen stand well back, a man with a dagger has to come close.
   * So around each blow both drift, unhurriedly, towards the distance that blow needs. This is how much wider (+) or
   * closer (-) than the fight's own distance they stand at a moment (metres).
   */
  private drift(t: number): number {
    this.drifts ??= this.spaced.map((b) => {
      const r = this.reach(b.impact);
      return { at: b.impact, by: b.spacing - (r.h0 + r.h1) };
    });
    let sum = 0, all = 0;
    for (const d of this.drifts) {
      const w = 1 - smoothstep(0, DRIFT_TAKES, Math.abs(t - d.at));
      sum += w * d.by;
      all += w;
    }
    return sum / Math.max(1, all);
  }
  /** The same straight from the plan, before the footwork is worked out (for rehearsing the blows). */
  plan(time: number): [Stance, Stance] {
    const t = Math.max(0, time);
    const { a, b, men, f0, f1, near, ...r } = this.reach(t), mid = (a + b) / 2 - this.origin, drift = this.drift(t) / 2;
    let h0 = r.h0 + drift, h1 = r.h1 + drift;
    // As a blow comes in, the attacker judges his distance so the point arrives on its target, not short of it or through it.
    // (When two blows land together the closer distance wins: a long weapon can be drawn back, a short one can't be stretched.)
    // (Among cover he may still be running up, so he starts sooner and closes the gap without a lurch.)
    const lead = men ? 0.75 : 0.6;
    for (const beat of this.spaced) {
      if (t < beat.impact - lead || t > beat.impact + 0.6) continue;
      const judged = smoothstep(beat.impact - lead, beat.impact - 0.03, t) * (1 - smoothstep(beat.impact + 0.12, beat.impact + 0.6, t));
      const shift = (beat.spacing - (h0 + h1)) * judged;
      if (beat.actor === 0) h0 += shift;
      else h1 += shift;
    }
    const squeeze = Math.max(0, 0.7 - (h0 + h1)) / 2; // never closer than chest to chest
    h0 += squeeze;
    h1 += squeeze;
    if (men) {
      const mx = (men[0].x + men[1].x) / 2, mz = (men[0].z + men[1].z) / 2, line = Math.atan2(men[1].z - men[0].z, men[1].x - men[0].x) + PACING * Math.sin(this.angle(t)) * near * this.stage!.elbows(men[0], men[1]), cx = Math.cos(line), cz = Math.sin(line);
      // (Among cover they pace to and fro round each other rather than right round, and nobody is pushed into a wall.)
      const at = [{ x: mx - cx * h0 - cz * f0.across, z: mz - cz * h0 + cx * f0.across }, { x: mx + cx * h1 + cz * f1.across, z: mz + cz * h1 - cx * f1.across }].map((p, i) => this.stage!.outside(p, men[i]));
      return at.map((p, i) => {
        // Face to face he watches his man; otherwise he looks where he believes him to be, or where he is running.
        const m = men[i], foe = Math.atan2(at[1 - i].x - p.x, at[1 - i].z - p.z), off = Math.atan2(Math.sin(foe - m.yaw), Math.cos(foe - m.yaw));
        return { ...p, yaw: m.yaw + off * near, crouch: m.crouch * (1 - near), lean: m.lean, running: m.running, creep: m.creep, tuck: m.tuck * (1 - near) };
      }) as [Stance, Stance];
    }
    const turn = this.angle(t);
    const ax = Math.cos(turn), az = Math.sin(turn); // the line from fighter 0 to fighter 1
    const dir = b >= a ? 1 : -1;
    const p0 = { x: mid - ax * h0 * dir - az * f0.across, z: -az * h0 * dir + ax * f0.across };
    const p1 = { x: mid + ax * h1 * dir + az * f1.across, z: az * h1 * dir - ax * f1.across };
    return [
      { ...p0, yaw: Math.atan2(p1.x - p0.x, p1.z - p0.z) },
      { ...p1, yaw: Math.atan2(p0.x - p1.x, p0.z - p1.z) },
    ];
  }

  private kindAt(who: 0 | 1, time: number): WeaponKind {
    const name = this.weaponAt(who, time), def = this.warriors[who].weapons.find((w) => w.name === name);
    return weaponKind(name, def?.range ?? "short");
  }
  /** The weapon a fighter has in hand at a moment. */
  weaponAt(who: number, time: number): string {
    const w = this.warriors[who].weapons;
    const fightTime = this.toFight(time);
    let name = (w.find((x) => x.range === "long") ?? w[0]).name;
    for (const e of this.fight.events) {
      if (e.t > fightTime) break;
      if (e.actor === who && e.action === "switchWeapon" && e.weapon) name = e.weapon;
    }
    return name;
  }
}
