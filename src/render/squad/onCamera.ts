/** Who the squad duel's camera is looking at, and what he is doing: read off the planned film (shots.ts), for the small card on the screen. */
import type { Beat, Stance } from "../duelChoreo";
import { GLIDE } from "./angles";
import type { SquadChoreo } from "./choreo";
import type { Film, Shot } from "./shots";

// ── Knobs ──
/** Blows this long before and after a shot still say who is fighting in it (seconds). */
const AROUND = 0.3;
/** With one death after another in the same shot, the card stays on a dead man this long before it goes on to the next (seconds). */
const MOURNS = 1.2;
/** A man counts as hidden if another passes this close to the line of sight (metres), and is then worth this share. */
const COVERS = 0.2, HIDDEN = 0.25;
/** Whoever is this near to a man in the fight is in it too (metres). */
const KNOT = 3.2;
/** Three or more in the picture for at least this share of a shot make a crowd. */
const CROWDED = 0.5;
/** In a crowd it is looked at this often who is in the picture, and a man who has gone out of it stays on the card this long. He comes on it if he will still be there after a moment (seconds). */
const LOOKS = 0.25, LINGERS = 1, STAYS = 0.5;
/** The height of his chest (metres). */
const CHEST = 1.3;
/** Width of the picture against its height. */
const SHAPE = 1.78;
/** He is said to be taking aim from this long before he shoots, and to be shooting until this long after (seconds). */
const AIMS = 3, SHOT = 0.8;
/** Shots at the same man no further apart than this are one long shooting (seconds). */
const KEEPS_ON = 2.5;
/** He is fighting hand to hand from this long before a blow lands until this long after (seconds). */
const FIGHTS = [1.5, 1];
/** But not while the two are further apart than this (metres). */
const REACH = 4;
/** From this pace on he is on the move, and from this one he runs (metres a second). */
const MOVES = 0.7, RUNS = 2.2;
/** Running at an enemy who is no further off than this is a charge (metres). */
const CHARGES = 9;

/** Who the card is about: one man, two who are fighting each other, or three and more in a knot. `more` is how many run along with him. */
export interface Watched { men: number[]; more: number; crowd?: true }
/** From this moment on it is about them. */
interface Part { from: number; on: Watched }

export class OnCamera {
  private known = new Map<Shot, Part[] | null>();
  /** Where everybody stood at the moment last asked about, steps in and out for the blows included. */
  private stood: { t: number; men: Stance[] } = { t: NaN, men: [] };

  constructor(private choreo: SquadChoreo, private film: Film, private names: string[]) {}

  /** Who the picture is about. Null when it shows the whole field. */
  at(t: number): Watched | null {
    let s = this.film.at(t);
    // (While the camera travels from one shot to the next, the first half still belongs to the one before.)
    if (s.glides && t < s.from + GLIDE / 2) s = this.film.at(s.from - 0.01);
    if (!this.known.has(s)) this.known.set(s, this.about(s));
    const parts = this.known.get(s)!;
    return parts && ([...parts].reverse().find((p) => t >= p.from) ?? parts[0]).on;
  }

  /** The same men for the whole shot, so that the card doesn't flicker. Only a death moves it on. */
  private about(s: Shot): Part[] | null {
    const ch = this.choreo, mid = (s.from + s.to) / 2, one = (men: number[], more = 0): Part[] => [{ from: s.from, on: { men, more } }];
    if (s.kind === "wide" || s.kind === "team") return null;
    if (s.kind === "aim" || s.kind === "face") return one([s.men[0]]);
    /** Whoever is seen best, all through the shot. */
    const best = (men: number[], worth = (_: number) => 1) => {
      const seen = men.map((i) => [0.15, 0.5, 0.85].reduce((sum, u) => sum + this.seen(s, i, s.from + (s.to - s.from) * u), 0) * worth(i));
      return men[seen.indexOf(Math.max(...seen))];
    };
    if (s.kind === "track") return one([best(s.men)], s.men.length - 1);
    if (s.kind === "winners") return one([best(s.men, (i) => 1 + ch.fight.tally[i].kills)]);
    const knot = this.knot(s);
    if (knot) return knot;
    const inIt = (b: Beat) => [b.actor, b.target].filter((i) => s.men.includes(i) && this.seen(s, i, b.impact) > 0).sort((a, b) => a - b);
    const kills = ch.beats.filter((b) => b.kill && b.impact > s.from && b.impact < s.to && inIt(b).includes(b.target));
    if (kills.length) return kills.map((b, k) => ({ from: k ? Math.min(b.impact - 0.1, kills[k - 1].impact + MOURNS) : s.from, on: { men: inIt(b), more: 0 } }));
    // The two who trade the most blows where we can see them.
    const worth = new Map<string, { men: number[]; sum: number }>();
    for (const b of ch.beats) {
      if (b.impact < s.from - AROUND || b.release > s.to + AROUND) continue;
      const men = inIt(b), pair = worth.get(men.join()) ?? { men, sum: 0 };
      if (!men.length) continue;
      // (A man alone, whose enemy isn't in the picture, comes second to two at blows.)
      pair.sum += (men.length > 1 ? Math.min(...men.map((i) => this.seen(s, i, b.impact))) : this.seen(s, men[0], b.impact) * 0.4) * (b.hit ? 1.5 : 1);
      worth.set(men.join(), pair);
    }
    const top = [...worth.values()].sort((a, b) => b.sum - a.sum)[0], up = s.men.filter((i) => ch.up(i, mid));
    return one(top?.men ?? [best(up.length ? up : s.men)]);
  }

  /** Three or more, of both teams, fighting close together: who of them is in the picture, moment by moment. Null if there is no such crowd. */
  private knot(s: Shot): Part[] | null {
    const ch = this.choreo, all = ch.men.map((_, i) => i), n = Math.ceil((s.to - s.from) / LOOKS), blows = ch.beats.filter((b) => !b.ranged && b.impact > s.from - AROUND && b.impact < s.to + AROUND);
    const last = new Map<number, number>(), parts: Part[] = [];
    let full = 0;
    for (let k = 0; k < n; k++) {
      const t = s.from + k * LOOKS, fights = all.filter((i) => blows.some((b) => (b.actor === i || b.target === i) && this.seen(s, i, t) > 0));
      // (Somebody hidden behind another isn't named: nobody could tell who is meant. A man who has died stays on.)
      for (const i of all) if (ch.up(i, t) ? this.seen(s, i, t, true) > 0 && (last.has(i) || this.seen(s, i, Math.min(t + STAYS, s.to), true) > 0) && fights.some((o) => this.film.angles.gap(i, o, t) < KNOT) : last.has(i) || (ch.up(i, s.from) && this.seen(s, i, t) > 0)) last.set(i, t);
      const men = all.filter((i) => t - (last.get(i) ?? -Infinity) <= LINGERS), before = parts[parts.length - 1]?.on.men;
      if (men.length > 2 && men.some((i) => ch.team(i) !== ch.team(men[0]))) full++;
      if (men.length && men.join() !== before?.join()) parts.push({ from: t, on: { men, more: 0, crowd: true } });
    }
    return full >= n * CROWDED ? parts : null;
  }

  /** How well a man is seen: more the nearer he is, less towards the edge or behind somebody else, 0 outside the picture (and with `clear`, behind somebody else). */
  private seen(s: Shot, who: number, t: number, clear = false): number {
    const ch = this.choreo, { eye, look, lens } = this.film.angles.view(s, t), long = Math.hypot(look.x - eye.x, look.z - eye.z) || 1, ux = (look.x - eye.x) / long, uz = (look.z - eye.z) / long, tilt = Math.atan2(look.y - eye.y, long), level = Math.cos(tilt), dip = (CHEST - eye.y) * Math.sin(tilt);
    if (this.stood.t !== t) this.stood = { t, men: ch.stances(Math.max(0, t)) };
    const spot = (i: number) => ((m) => ({ deep: ((m.x - eye.x) * ux + (m.z - eye.z) * uz) * level + dip, side: (m.x - eye.x) * uz - (m.z - eye.z) * ux }))(this.stood.men[i]), me = spot(who), wide = Math.tan((lens * Math.PI) / 360) * SHAPE, off = Math.abs(me.side / me.deep) / wide;
    if (me.deep < 0.4 || off > 1) return 0;
    const hidden = ch.men.some((_, i) => i !== who && ch.up(i, t) && ((o) => o.deep > 0.4 && o.deep < me.deep - 0.3 && Math.abs(me.side * (o.deep / me.deep) - o.side) < COVERS)(spot(i)));
    return ((1 - off * 0.5) / (me.deep * wide)) * (hidden ? (clear ? 0 : HIDDEN) : 1);
  }

  /** What a man is doing, in a few words. */
  doing(i: number, t: number): string {
    const ch = this.choreo, { names } = this, won = ch.wonAt(i), own = ch.beatsOf(i), drill = ch.drill(i, t);
    if (ch.fallen(i, t)) return `Killed by ${names[own.find((b) => b.kill && b.target === i)!.actor]}`;
    if (won !== null && t >= won) return "Victorious";
    const blow = own.find((b) => !b.ranged && t > b.impact - FIGHTS[0] && t < b.impact + FIGHTS[1]);
    if (blow && this.film.angles.gap(blow.actor, blow.target, t) < REACH) return `Fighting ${names[blow.actor === i ? blow.target : blow.actor]}`;
    const shots = own.filter((b) => b.ranged && b.actor === i), before = shots.filter((b) => b.release <= t).pop(), aimed = shots.find((b) => b.release > t && b.release < t + AIMS);
    const fired = before && (t < before.release + SHOT || (aimed?.target === before.target && aimed.release - before.release < KEEPS_ON)) ? before : null;
    if (fired) return `${fired.clip === "throw" ? "Throwing" : "Shooting"} at ${names[fired.target]}`;
    if (ch.guns?.at(i, t)?.busy?.what === "load") return "Reloading";
    const pace = this.pace(i, t), foe = this.nearest(i, t);
    if (aimed && pace < RUNS) return `Taking aim at ${names[aimed.target]}`;
    if (drill === "shieldwall") return "Holding the shield wall";
    if (drill === "charge") return "Coming on with the others";
    if (pace > MOVES) {
      if (ch.at(i, t).creep) return "Creeping forward";
      if (pace < RUNS) return "On the move";
      return foe && foe.far < CHARGES && this.nearest(i, t + 0.4, foe.who)!.far < foe.far - 0.4 ? `Charging ${names[foe.who]}` : "Running across the field";
    }
    if (ch.at(i, t).crouch > 0.5) return "Taking cover";
    if (drill) return drill === "arrows" ? "Waiting for the word" : "Holding fire";
    return foe ? `Watching ${names[foe.who]}` : "Catching breath";
  }

  /** How fast he goes just now (metres a second). */
  private pace(i: number, t: number): number {
    const a = this.choreo.at(i, Math.max(0, t - 0.4)), b = this.choreo.at(i, t + 0.4);
    return Math.hypot(b.x - a.x, b.z - a.z) / 0.8;
  }
  /** The nearest enemy still up, or how far off `only` is. */
  private nearest(i: number, t: number, only?: number): { who: number; far: number } | null {
    const ch = this.choreo, me = ch.at(i, t);
    return ch.men.map((_, who) => who).filter((o) => (only === undefined ? ch.team(o) !== ch.team(i) && ch.up(o, t) : o === only)).map((who) => ({ who, far: Math.hypot(ch.at(who, t).x - me.x, ch.at(who, t).z - me.z) })).sort((a, b) => a.far - b.far)[0] ?? null;
  }
}
