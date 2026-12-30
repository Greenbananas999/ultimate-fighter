/**
 * Fight choreography for a squad duel. Reads the finished fight and plans how each man acts it out: his path over the
 * ground, the step in for every blow and the step back from it, and every footfall. Who hits whom, when and for how
 * much is exactly what the fight decided. The replay clock here runs with the fight's own.
 */
import type { Warrior } from "../../data/schemas";
import { SQUAD, TICK_SECONDS } from "../../sim/balance";
import type { ManNow } from "../../sim/cover/fight";
import type { Piece } from "../../sim/cover/ground";
import { teamOf, type SquadResult, type SquadSetup, type Team } from "../../sim/squad/types";
import { bulkOf, surface } from "../coverShapes";
import { carry, FINE_STEP, type Placed } from "../coverStage";
import { LOW, ARM, BLOW_DELAY, bump, BULLET_SPEED, COVER_BLADE, COVER_BODY, COVER_SHIELD, LUNGE, MISSILE_SPEED, smoothstep, type Beat, type Script, type Stance } from "../duelChoreo";
import { Gunplay } from "../duelGunplay";
import { weaponKind, type Look } from "../duelLook";
import { planDeath, type Death } from "../duelDeath";
import { answer, attackFor, isStopped, type Reaction } from "../duelPose";
import { STEP_DT, Steps, weighty, type Track } from "../duelSteps";
import { hash } from "../duelTempo";
import { buildWeapon } from "../duelWeapons";

/** How long after the end of the fight they may still move about (seconds). */
const AFTER = 6;
/** Nobody's middle comes nearer than this to a friend's, or an enemy's (metres). */
const FRIENDS_APART = 0.8, FOES_APART = 0.9;
/** Nor nearer to the surface of a piece of cover than this. */
const CLEAR = 0.32;
/** No man moves faster than this (metres a second), and he goes round a piece of cover that is in his way at this pace. */
const FASTEST = 7.5, AROUND = 5;
/** A shove lands this long after the fight has it (seconds). */
const SHOVE_LANDS = 0.25;
/** The step in for a blow starts this long before it lands, and he is back this long after (seconds). */
const STEP_IN = 0.55, STEP_OUT = 0.6;
/** Times the step in is worked out again, because the man he goes for is moving too. */
const PASSES = 5;
/** One man's steps are up to this share quicker or slower than another's (0.12 = 12%), so a line doesn't walk like one man. */
const GAIT = 0.12;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class SquadChoreo implements Script {
  readonly beats: Beat[] = [];
  readonly feints = [];
  readonly guns: Gunplay | null;
  readonly end: number;
  readonly men: Warrior[];
  private byMan: Beat[][];
  private placed: Placed[][];
  private switches: { t: number; weapon: string }[][];
  /** When each man falls. */
  private falls: number[];
  private deaths: ({ at: number; death: Death } | null)[];
  /** Once his fall has been worked out: when it begins, when he is down, and where his body is. */
  private lying: ({ from: number; down: number; spot(t: number): { x: number; z: number } } | null)[] = [];
  private walk: { tracks: Track[]; steps: Steps[] } | null = null;
  private wins: (number | null)[];
  /** How much each man stands in a shield wall, picture by picture of the fight. */
  private walls: number[][];

  constructor(readonly fight: SquadResult, readonly teams: SquadSetup["teams"], looks: Look[], private place: string) {
    this.men = teams.flat();
    this.end = fight.duration;
    this.placed = this.men.map((_, i) => carry(this.whereabouts(i), this.team(i) ? -Math.PI / 2 : Math.PI / 2, fight.cover, (p) => bulkOf(p, place)));
    this.falls = this.men.map((_, i) => (fight.events.find((e) => e.action === "kill" && e.target === i)?.t ?? Infinity));
    this.switches = this.men.map((w, i) => [{ t: -9, weapon: (w.weapons.find((x) => x.range === "long") ?? w.weapons[0]).name }, ...fight.events.filter((e) => e.actor === i && e.action === "switchWeapon").map((e) => ({ t: e.t, weapon: e.weapon! }))]);
    this.findBeats(looks);
    this.byMan = this.men.map((_, i) => this.beats.filter((b) => b.actor === i || b.target === i));
    this.falls = this.men.map((_, i) => this.beats.find((b) => b.kill && b.target === i)?.impact ?? Infinity);
    this.deaths = this.men.map((_, i) => {
      const b = this.beats.find((o) => o.kill && o.target === i);
      return b ? { at: b.impact, death: planDeath(b, this.at(i, b.impact).crouch * (1 - this.closeness(b.impact, i))) } : null;
    });
    this.guns = this.men.some((w) => w.weapons.some((x) => x.firearm)) ? new Gunplay(fight, this.men, (t) => t, (t) => t) : null;
    this.wins = this.men.map((_, i) => this.celebrates(i));
    this.walls = this.men.map((_, i) => {
      let w = 1;
      return fight.frames.map((f) => (w = Math.max(0, Math.min(1, w + (f.men[i].drill === "shieldwall" ? 1 : -1) * SQUAD.TICK * 2.5))));
    });
  }

  team(who: number): Team {
    return teamOf(who, this.teams);
  }

  /** Where the fight has him, tick by tick (at the pace of an ordinary duel's). */
  private whereabouts(i: number): ManNow[] {
    const every = Math.round(TICK_SECONDS / SQUAD.TICK), fr = this.fight.frames, out: ManNow[] = [], ticks = Math.ceil((this.fight.duration + AFTER) / TICK_SECONDS) + 2;
    for (let k = 0; k < ticks; k++) {
      const f = fr[Math.min(fr.length - 1, k * every)].men[i];
      out.push({ x: f.x, z: f.z, pose: f.pose, behind: f.behind, look: [f.x + Math.sin(f.yaw) * 5, f.z + Math.cos(f.yaw) * 5], ...(f.creep ? { creep: f.creep } : {}) });
    }
    return out;
  }

  /** The line he stands in, if it still holds. */
  drill(who: number, t: number) {
    const fr = this.fight.frames;
    return fr[Math.max(0, Math.min(fr.length - 1, Math.floor(t / SQUAD.TICK)))].men[who].drill;
  }
  /** How much he stands in a shield wall (0 to 1). */
  private wall(who: number, t: number): number {
    const w = this.walls[who], f = Math.max(0, Math.min(w.length - 1, t / SQUAD.TICK)), k = Math.floor(f);
    return w[k] + ((w[k + 1] ?? w[k]) - w[k]) * (f - k);
  }

  private findBeats(looks: Look[]) {
    const ev = this.fight.events, lengths = new Map<string, number>();
    ev.forEach((e, i) => {
      if (e.action === "shove") {
        // The whole wall drives its shields forward at once, and the man in front staggers.
        const release = e.t + SHOVE_LANDS, pick = hash(this.fight.seed + i * 7919);
        this.beats.push({ actor: e.actor, target: e.target!, impact: release, release, weapon: this.weaponAt(e.actor, e.t), kind: "shield", clip: "bash", ranged: false, shot: false, hit: false, crit: false, kill: false, damage: 0, rounds: 1, hits: 0, reaction: looks[e.target!].shield !== "none" ? "block" : "dodge", pick, spacing: 0 });
        return;
      }
      if (e.action !== "attack") return;
      const outcome = ev.slice(i + 1, i + 4).find((o) => o.actor === e.actor && o.t === e.t && (o.action === "hit" || o.action === "miss"));
      if (!outcome) return;
      const target = outcome.target!, def = this.men[e.actor].weapons.find((w) => w.name === e.weapon)!, kind = weaponKind(def.name, def.range), ranged = def.range === "long", shot = !!def.firearm;
      const pick = hash(this.fight.seed + i * 7919), hit = outcome.action === "hit", kill = ev.slice(i + 1, i + 6).some((o) => o.actor === e.actor && o.t === e.t && o.action === "kill" && o.target === target);
      const a = this.at(e.actor, e.t), b = this.at(target, e.t), gap = Math.hypot(a.x - b.x, a.z - b.z), release = e.t + (ranged ? 0 : BLOW_DELAY);
      const impact = shot ? release + Math.max(0.03, gap / BULLET_SPEED) : ranged ? release + Math.max(0.25, Math.min(1.1, gap / MISSILE_SPEED)) : release;
      const clip = attackFor(kind, looks[e.actor].shield !== "none", pick, def.name), shield = looks[target].shield !== "none";
      const high = clip === "slash" || clip === "heavy" || clip === "overarm" || clip === "throw", block: Reaction = high ? "blockHigh" : "block", parry: Reaction = high ? "parry" : "parrySide";
      // (A man struck at from behind, or running for his life, stops nothing with his shield or sword.)
      const unaware = !!e.from;
      let reaction: Reaction;
      if (hit) reaction = LOW.includes(clip) ? "gut" : "wound";
      else if (shot) reaction = "flinch";
      else if (unaware) reaction = pick % 2 ? "sidestep" : "dodge";
      else if (ranged) reaction = shield ? (pick % 3 ? block : "sidestep") : pick % 2 ? "sidestep" : "duck";
      else reaction = shield ? ([block, block, "dodge", parry] as Reaction[])[pick % 4] : ([parry, "dodge", "duck", "sidestep", parry] as Reaction[])[pick % 5];
      const theirs = this.men[target].weapons.find((w) => w.name === this.weaponAt(target, impact))!;
      reaction = answer(reaction, kind, weaponKind(theirs.name, theirs.range), shield, pick);
      let spacing = 0;
      if (!ranged && clip !== "bash" && (hit || isStopped(reaction))) {
        const long = lengths.get(def.name) ?? lengths.set(def.name, buildWeapon(kind, def.name).edge[1]).get(def.name)!;
        spacing = LUNGE + ARM + (hit ? long + COVER_BODY : reaction === parry ? long * 0.75 + COVER_BLADE : long + COVER_SHIELD);
      }
      this.beats.push({ actor: e.actor, target, impact, release, weapon: def.name, kind, clip, ranged, shot, hit, crit: !!outcome.crit, kill, damage: outcome.damage ?? 0, rounds: e.rounds ?? 1, hits: hit ? (outcome.rounds ?? 1) : 0, reaction, pick, spacing, piece: outcome.piece });
    });
    // A defender who is busy striking, or stopping somebody else's blow, can't also parry this one: he slips it.
    for (const b of this.beats) {
      if (b.hit || b.ranged || !isStopped(b.reaction)) continue;
      if (this.beats.some((o) => o !== b && Math.abs(o.impact - b.impact) < 0.4 && (o.actor === b.target || (o.target === b.target && o.impact <= b.impact && (o.hit || isStopped(o.reaction)))))) {
        b.reaction = "dodge";
        b.spacing = 0;
      }
    }
    this.beats.sort((p, q) => p.impact - q.impact);
  }

  /** The winners throw up their arms once it is over and they have come to a stop, one a moment after the other. */
  private celebrates(i: number): number | null {
    if (this.fight.winner !== this.team(i) || this.fight.tally[i].state !== "fighting") return null;
    let t = this.end;
    const last = this.at(i, this.end);
    while (t > this.fight.decided && Math.hypot(this.at(i, t).x - last.x, this.at(i, t).z - last.z) < 0.25) t -= 0.1;
    return Math.max(t + 0.3, ...this.byMan[i].map((b) => b.impact)) + (hash(this.fight.seed + i) % 60) / 100;
  }

  // ── What the fighters ask ──
  beatsOf(who: number): Beat[] {
    return this.byMan[who];
  }
  wonAt(who: number): number | null {
    return this.wins[who];
  }
  dies(who: number) {
    return this.deaths[who];
  }
  /** From now on a man who falls is where his body is, not where he stood. */
  lay(who: number, fall: { from: number; down: number; spot(t: number): { x: number; z: number } }) {
    this.lying[who] = fall;
  }
  /** When his body has come to the ground. */
  down(who: number): number {
    return this.lying[who]?.down ?? this.falls[who] + 1.5;
  }
  /** Is he still up? */
  up(who: number, t: number): boolean {
    return t < this.falls[who];
  }
  fallen(who: number, t: number): boolean {
    return t >= this.falls[who];
  }
  private nearestFoe(who: number, t: number): { who: number | null; far: number } {
    const me = this.at(who, t);
    let best: number | null = null, far = Infinity;
    for (let i = 0; i < this.men.length; i++) {
      if (this.team(i) === this.team(who) || !this.up(i, t)) continue;
      const m = this.at(i, t), d = Math.hypot(m.x - me.x, m.z - me.z);
      if (d < far) [best, far] = [i, d];
    }
    return { who: best, far };
  }
  closeness(t: number, who: number): number {
    return 1 - smoothstep(3.2, 6, this.nearestFoe(who, t).far);
  }
  rest(t: number, who: number): number {
    let since = 9, until = 9;
    for (const b of this.byMan[who]) {
      if (b.ranged) continue;
      if (b.impact <= t) since = t - b.impact;
      else {
        until = b.impact - t;
        break;
      }
    }
    return Math.min(smoothstep(0.45, 1.05, since), smoothstep(0.35, 0.85, until)) * this.closeness(t, who);
  }
  rival(who: number, t: number): number | null {
    if (!this.up(who, t)) return null;
    const near = this.nearestFoe(who, t);
    return near.far < 4 ? near.who : null;
  }
  weaponAt(who: number, t: number): string {
    let name = this.switches[who][0].weapon;
    for (const s of this.switches[who]) if (s.t <= t) name = s.weapon;
    return name;
  }
  steps(who: number): Steps | null {
    return this.walk?.steps[who] ?? null;
  }
  facing(beat: Beat): [Stance, Stance] {
    return [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: beat.spacing, yaw: Math.PI }];
  }
  respace() {
    this.walk = null;
  }
  alike(b: Beat): string {
    return `${b.actor} ${b.target} ${b.weapon} ${b.clip} ${b.reaction} ${b.hit}`;
  }

  // ── Where they are ──
  /** Where the fight has him, before the steps in and out for the blows. */
  at(who: number, t: number): Placed {
    const tr = this.placed[who], f = Math.max(0, Math.min(tr.length - 1, t / FINE_STEP)), k = Math.floor(f), a = tr[k], b = tr[Math.min(tr.length - 1, k + 1)], u = f - k, mix = (p: number, q: number) => p + (q - p) * u;
    return { x: mix(a.x, b.x), z: mix(a.z, b.z), yaw: mix(a.yaw, b.yaw), crouch: mix(a.crouch, b.crouch), lean: mix(a.lean, b.lean), tuck: mix(a.tuck, b.tuck), running: a.running, creep: a.creep, ...this.body(who, t) };
  }
  private body(who: number, t: number) {
    const l = this.lying[who];
    return l && t > l.from ? l.spot(t) : null;
  }
  /** How everyone stands at a moment. */
  stances(t: number): Stance[] {
    const { tracks } = (this.walk ??= this.workOutSteps()), f = Math.max(0, Math.min(tracks[0].x.length - 1, t / STEP_DT)), k = Math.floor(f), u = f - k, at = (a: Float64Array) => a[k] + ((a[k + 1] ?? a[k]) - a[k]) * u;
    return tracks.map((tr, i) => ({ ...this.at(i, t), x: at(tr.x), z: at(tr.z), yaw: at(tr.yaw), wall: this.wall(i, t), ...this.body(i, t) }));
  }

  /** The spot `m`, moved clear of any cover it is inside. */
  private outside(x: number, z: number, pieces: Piece[]): [number, number] {
    for (const p of pieces) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 0.01;
      if (d > 2) continue;
      const need = surface(bulkOf(p, this.place), dx, dz) + CLEAR;
      if (d < need) [x, z] = [p.x + (dx / d) * need, p.z + (dz / d) * need];
    }
    return [x, z];
  }

  /** Keep a path clear of the cover. Where it leads right through a tree he doesn't pop up on the far side: he stays on his own, or walks round. */
  private goRound(tr: Track, n: number) {
    let x = tr.x[0], z = tr.z[0];
    for (let k = 0; k < n; k++) {
      let [tx, tz] = this.outside(tr.x[k], tr.z[k], this.fight.cover);
      const dx = tx - x, dz = tz - z, far = Math.hypot(dx, dz);
      if (k && far > FASTEST * STEP_DT) {
        const by = (AROUND * STEP_DT) / far;
        [tx, tz] = this.outside(x + dx * by, z + dz * by, this.fight.cover);
      }
      tr.x[k] = x = tx;
      tr.z[k] = z = tz;
    }
  }

  private workOutSteps() {
    const n = Math.ceil((this.end + AFTER) / STEP_DT) + 1, index = (t: number) => Math.max(0, Math.min(n - 1, Math.round(t / STEP_DT)));
    const raw: Track[] = this.men.map((_, i) => {
      const x = new Float64Array(n), z = new Float64Array(n), yaw = new Float64Array(n);
      for (let k = 0; k < n; k++) ({ x: x[k], z: z[k], yaw: yaw[k] } = this.at(i, k * STEP_DT));
      return { x, z, yaw };
    });
    /** Add a bump to one man's path. */
    const shift = (tr: Track, from: number, to: number, dx: number, dz: number, share: (t: number) => number) => {
      for (let k = index(from); k <= index(to); k++) {
        const s = share(k * STEP_DT);
        tr.x[k] += dx * s;
        tr.z[k] += dz * s;
      }
    };
    // Given a knock, slipping a blow, shoved off a shield. (Away from the other man.)
    for (const b of this.beats) {
      const k = index(b.impact), a = raw[b.actor], d = raw[b.target], dx = d.x[k] - a.x[k], dz = d.z[k] - a.z[k], far = Math.hypot(dx, dz) || 1, ux = dx / far, uz = dz / far, t = b.impact;
      const back = (by: number, from: number, peak: number, to: number) => shift(d, t + from, t + to, ux * by, uz * by, (s) => bump(s, t + from, t + peak, t + to));
      if (b.kill) {
        // Knocked back at once, then stumbling, until his legs give way.
        const { gives, back: by, aside } = this.deaths[b.target]!.death, u = (s: number) => Math.max(0, Math.min(1, (s - t) / gives));
        shift(d, t, n * STEP_DT, ux * by, uz * by, (s) => 0.35 * smoothstep(0, 0.3, u(s)) + 0.65 * u(s));
        shift(d, t, n * STEP_DT, uz * aside, -ux * aside, (s) => smoothstep(0, 1, u(s)));
      }
      else if (b.hit) back(b.crit ? 0.6 : 0.35, 0, 0.16, 0.95);
      else if (b.reaction === "dodge") back(0.4, -0.22, 0, 0.7);
      else if (b.reaction === "sidestep") shift(d, t - 0.24, t + 0.8, -uz * (b.pick % 2 ? 0.5 : -0.5), ux * (b.pick % 2 ? 0.5 : -0.5), (s) => bump(s, t - 0.24, t, t + 0.8));
      if (!b.hit && !b.ranged && isStopped(b.reaction)) shift(a, t, t + 0.9, -ux * 0.28, -uz * 0.28, (s) => bump(s, t, t + 0.2, t + 0.9));
    }
    // Each blow is struck from the right distance: the attacker steps in, or takes half a step back, and turns to his man.
    const spaced = this.beats.filter((b) => b.spacing > 0);
    // (When two men strike each other at the same moment the shorter distance counts for both: a long weapon can be drawn back, a short one can't be stretched.)
    const spacing = new Map(spaced.map((b) => [b, Math.min(b.spacing, ...spaced.filter((o) => o.actor === b.target && o.target === b.actor && Math.abs(o.impact - b.impact) < STEP_OUT).map((o) => o.spacing))]));
    for (let pass = 0; pass < PASSES; pass++) {
      if (pass < PASSES - 1) this.keepApart(raw, n);
      for (const b of spaced) {
        const k = index(b.impact), a = raw[b.actor], d = raw[b.target], dx = a.x[k] - d.x[k], dz = a.z[k] - d.z[k], far = Math.hypot(dx, dz) || 0.01, by = spacing.get(b)! / far - 1, t = b.impact;
        shift(a, t - STEP_IN, t + STEP_OUT, dx * by, dz * by, (s) => smoothstep(t - STEP_IN, t - 0.03, s) * (1 - smoothstep(t + 0.12, t + STEP_OUT, s)));
      }
    }
    for (const b of this.beats) {
      const k = index(b.release), a = raw[b.actor], d = raw[b.target], off = wrap(Math.atan2(d.x[k] - a.x[k], d.z[k] - a.z[k]) - a.yaw[k]), t = b.release;
      for (let j = index(t - 0.5); j <= index(t + 0.6); j++) {
        const s = j * STEP_DT;
        a.yaw[j] += off * smoothstep(t - 0.5, t - 0.08, s) * (1 - smoothstep(t + 0.15, t + 0.6, s));
      }
    }
    // When it is won they all turn the way they came from the start, so they cheer side by side.
    raw.forEach((tr, i) => {
      const won = this.wins[i], way = this.team(i) ? -Math.PI / 2 : Math.PI / 2;
      if (won !== null) for (let k = index(won - 0.4); k < n; k++) tr.yaw[k] += wrap(way - tr.yaw[k]) * smoothstep(won - 0.4, won + 0.9, k * STEP_DT);
    });
    const tracks = raw.map((tr, i) => {
      const pins = spaced.filter((b) => b.actor === i || b.target === i).map((b) => b.impact), out: Track = { x: weighty(tr.x, pins), z: weighty(tr.z, pins), yaw: weighty(tr.yaw, pins) };
      if (this.fight.cover.length) this.goRound(out, n);
      return out;
    });
    const steps = tracks.map((tr, i) => {
      const stances = Array.from({ length: n }, (_, k) => this.at(i, k * STEP_DT)), blows = this.byMan[i].filter((b) => !b.ranged).map((b) => b.impact);
      return new Steps(tr, (t) => stances[index(t)], blows, this.deaths[i] ? this.falls[i] + this.deaths[i].death.gives + 0.2 : Infinity, undefined, 1 + GAIT * ((hash(this.fight.seed + i * 131) % 201) / 100 - 1));
    });
    return { tracks, steps };
  }

  /** The steps in and out must not put one man inside another. */
  private keepApart(raw: Track[], n: number) {
    for (let i = 0; i < raw.length; i++) for (let j = i + 1; j < raw.length; j++) {
      const a = raw[i], b = raw[j], room = this.team(i) === this.team(j) ? FRIENDS_APART : FOES_APART, until = Math.min(n, Math.ceil(Math.min(this.falls[i], this.falls[j]) / STEP_DT));
      for (let k = 0; k < until; k++) {
        const dx = a.x[k] - b.x[k], dz = a.z[k] - b.z[k];
        if (Math.abs(dx) > room || Math.abs(dz) > room) continue;
        const d = Math.hypot(dx, dz) || 0.01, push = (room - d) / 2;
        if (push <= 0) continue;
        a.x[k] += (dx / d) * push; a.z[k] += (dz / d) * push;
        b.x[k] -= (dx / d) * push; b.z[k] -= (dz / d) * push;
      }
    }
  }
}
