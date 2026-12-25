/**
 * Keeping the army together. Foot soldiers fight as one long line, not as separate regiments that each go hunting:
 * they keep their place beside their neighbours, go straight ahead, wait for stragglers, close gaps, and come back
 * to the line when their own enemy is gone. The rules follow docs/how-armies-move.md; the numbers are in balance.ts
 * under KEEPING TOGETHER.
 */
import * as B from "./balance";
import { active, dist, isRanged, type Reg, type Side } from "./battle";
import type { Command } from "./command";
import { fitLine } from "./plan";
import { angleDiff, isFoot, marchTo, overlap, shuffleTo, turnTo, wayPast } from "./march";

/** Where a regiment stands in its army's line, worked out afresh every tick. */
export interface Place {
  /** Which way the army faces. */
  heading: number;
  /** The nearest friends to its left and right in the same line, if any. */
  left: Reg | null;
  right: Reg | null;
  /** The friend whose back it is behind, when it is in the second line. */
  front: Reg | null;
  /** Is any foot of its army in the fight? */
  joined: boolean;
}

const fighting = (r: Reg) => r.state === "engaged" || r.state === "square" || (r.data.type === "line" && (r.state === "shooting" || r.state === "charging"));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class Ranks {
  private heading: [number, number] = [0, Math.PI];
  private places = new Map<Reg, Place>();
  /** How far each regiment formed up in front of (or behind) the others: an army told to attack at a slant keeps its slant. */
  private stagger = new Map<Reg, number>();
  /** Seconds each regiment has stood unused while others fight. */
  private spare = new Map<Reg, number>();
  /** How far forward each regiment may go, worked out at most once a tick. */
  private limits = new Map<Reg, number>();

  constructor(private regs: Reg[], private command: Command) {
    command.inSecondLine = (r) => !!this.places.get(r)?.front;
  }

  /** Regiments that have been in a fight, so a flanking column's errand is done. */
  private fought = new Set<Reg>();

  /** Call once per tick, before anyone moves. */
  update(dt: number) {
    this.places.clear();
    this.limits.clear();
    for (const s of [0, 1] as Side[]) {
      const own = this.regs.filter((r) => r.info.side === s && active(r) && !r.away && isFoot(r));
      const foes = this.regs.filter((r) => r.info.side !== s && active(r) && !r.away);
      const joined = own.some(fighting);
      this.faceTheEnemy(s, own, foes, joined);
      for (const r of own) {
        this.places.set(r, this.placeOf(r, own, joined));
      }
      if (own.some((r) => !this.stagger.has(r))) this.formLine(own);
      for (const r of own) {
        if (fighting(r)) this.fought.add(r);
        this.spare.set(r, joined && !fighting(r) && !r.marched ? (this.spare.get(r) ?? 0) + dt : fighting(r) ? 0 : this.spare.get(r) ?? 0);
      }
    }
  }

  /** At the start: how far forward each regiment of the first line belongs, on one straight line (level or at a slant). */
  private formLine(own: Reg[]) {
    const first = own.filter((r) => !this.places.get(r)!.front), zero = own[0];
    const at = fitLine(first.map((r) => ({ right: this.across(zero, r.x, r.z), forward: this.ahead(r, r.x, r.z), w: r.info.width })));
    for (const r of own) this.stagger.set(r, at ? at(this.across(zero, r.x, r.z)) : 0);
  }

  // ── How far forward anyone may go ──
  /** How far forward the front of its own army is near this regiment: the foremost of the two nearest regiments of the first line. */
  private ownFront(r: Reg): number | null {
    const line = [...this.places].filter(([f, p]) => f !== r && f.info.side === r.info.side && !p.front && !this.isColumn(f)).map(([f]) => f);
    if (!line.length) return null;
    const near = line.sort((a, b) => Math.abs(this.across(r, a.x, a.z)) - Math.abs(this.across(r, b.x, b.z))).slice(0, 2);
    return Math.max(...near.map((f) => this.ahead(r, f.x, f.z)));
  }
  /** How far forward the enemy's front line is, near this regiment. Null when it has no enemy foot near it. */
  private enemyFront(r: Reg): number | null {
    const near = [...this.places.keys()].filter((f) => f.info.side !== r.info.side && Math.abs(this.across(r, f.x, f.z)) < B.FRONT_NEAR + f.info.width / 2);
    return near.length ? Math.min(...near.map((f) => this.ahead(r, f.x, f.z))) : null;
  }
  /** The same for the enemy's whole army, for horse out on the wings. */
  private foremost(r: Reg): number | null {
    const line = [...this.places.keys()].filter((f) => f.info.side !== r.info.side);
    return line.length ? Math.min(...line.map((f) => this.ahead(r, f.x, f.z))) : null;
  }
  /** The furthest forward this regiment may go. Nobody is sent deep behind the enemy's front line on his own. */
  private limit(r: Reg): number {
    let at = this.limits.get(r);
    if (at === undefined) this.limits.set(r, (at = this.workOutLimit(r)));
    return at;
  }
  private workOutLimit(r: Reg): number {
    const own = this.ownFront(r);
    if (own === null) return Infinity; // an army without foot has no front to keep to
    if (!isFoot(r) && !this.regs.some((f) => f.info.side !== r.info.side && active(f))) return Infinity; // the battle is won: ride them down
    const joined = [...this.places].some(([f, p]) => f.info.side === r.info.side && p.joined);
    const foe = this.enemyFront(r);
    if (isFoot(r)) return this.isColumn(r) ? Math.max(own, foe ?? own) + B.PAST_FRONT_HORSE : joined ? Math.max(own + B.PAST_FRONT_FOOT, foe ?? -Infinity) : Infinity;
    if (r.data.type === "cavalry" && !isRanged(r) && this.wingWon(r)) {
      // Nothing left to fear from their horse: ride round behind the line that is busy with our foot.
      const busy = [...this.places.keys()].filter((f) => f.info.side !== r.info.side && f.state === "engaged").map((f) => this.ahead(r, f.x, f.z));
      if (busy.length) return Math.max(own, ...busy) + B.PAST_FRONT_REAR;
    }
    if (r.data.type === "cavalry" && !isRanged(r)) return foe === null ? Math.max(own + B.PAST_FRONT_WING, (this.foremost(r) ?? own) + B.PAST_FRONT_HORSE) : Math.max(own, foe) + B.PAST_FRONT_HORSE;
    return joined ? own + B.PAST_FRONT_LIGHT : (foe ?? Infinity);
  }
  /** Is this horse in good heart, with no enemy horse left to deal with and no fresh foot standing guard over the flank? */
  private wingWon(r: Reg): boolean {
    return r.morale > B.RIDE_ROUND_MORALE && !this.regs.some((f) => f.info.side !== r.info.side && active(f) && !f.away && dist(r, f) - f.info.width / 2 < (f.data.type === "cavalry" ? B.WING_WON : isFoot(f) && !fighting(f) ? B.FLANK_GUARD : 0));
  }
  /** For horse in front of a line it wants to strike from behind: the way out past the end of that line. Null once it is clear of it. */
  roundTheEnd(r: Reg): { x: number; z: number } | null {
    const line = [...this.places.keys()].filter((f) => f.info.side !== r.info.side && this.ahead(r, f.x, f.z) > this.ahead(r, r.x, r.z)).map((f) => ({ at: this.across(r, f.x, f.z), w: f.info.width / 2 }));
    if (!line.length) return null;
    const right = line.reduce((s, f) => s + f.at, 0) < 0, room = r.info.width / 2 + B.RIDE_ROUND_ROOM; // it goes round the end it is nearer to
    const off = right ? Math.max(...line.map((f) => f.at + f.w)) + room : Math.min(...line.map((f) => f.at - f.w)) - room;
    if (right ? off < 10 : off > -10) return null;
    const h = this.heading[r.info.side];
    return { x: r.x - Math.cos(h) * off, z: r.z + Math.sin(h) * off };
  }
  /** Would going for that enemy take it too far past the front? One who is almost on top of us is always fair game. */
  tooFar(r: Reg, foe: Reg): boolean {
    return -overlap(r, foe).depth > B.THREAT && this.ahead(r, foe.x, foe.z) - foe.info.depth / 2 > this.limit(r) + this.forHorse(r, foe);
  }
  /** Is it already too far out, past what its general would allow? `extra` is for men chasing a beaten enemy. */
  tooDeep(r: Reg, extra = 0): boolean {
    return this.ahead(r, r.x, r.z) > this.limit(r) + B.TOO_DEEP + extra + this.forHorse(r, r.target >= 0 ? this.regs[r.target] : null);
  }
  /** Horse may ride on further to fight the enemy's horse, which often stands a little back from its own front, and always to help friends already fighting it. */
  private forHorse(r: Reg, foe: Reg | null) {
    if (!foe || !active(foe) || foe.info.side === r.info.side || foe.data.type !== "cavalry" || r.data.type !== "cavalry" || isRanged(r)) return 0;
    return foe.state === "engaged" ? Infinity : B.PAST_FRONT_WING - B.PAST_FRONT_HORSE;
  }
  /** Come back to the line. */
  comeBack(r: Reg, friends: Reg[], dt: number) {
    const back = this.ownFront(r)! - this.ahead(r, r.x, r.z) - (isFoot(r) ? 0 : B.TOO_DEEP), h = this.heading[r.info.side];
    const x = r.x + Math.sin(h) * back, z = r.z + Math.cos(h) * back;
    const blocks = [...friends, ...this.regs.filter((f) => f.info.side !== r.info.side && active(f))].filter((f) => f.still > B.STANDING_SECONDS);
    const next = wayPast(r, x, z, blocks, friends) ?? { x, z };
    r.target = -1;
    r.state = "moving";
    marchTo(r, next.x, next.z, dt);
  }

  /** How far this regiment stands ahead of (or behind, below 0) the friends fighting beside it. */
  private outBy(r: Reg): number {
    const p = this.places.get(r);
    if (!p || p.front || this.isColumn(r) || r.lined || r.squareAt >= 0) return 0;
    const mates = [p.left, p.right].filter((f): f is Reg => !!f && fighting(f) && f.squareAt < 0 && Math.cos(f.facing - p.heading) > 0.7);
    return mates.length ? this.ahead(r, r.x, r.z) - mates.reduce((n, f) => n + this.ahead(r, f.x, f.z), 0) / mates.length : 0;
  }
  /** May a regiment that is winning push its enemy further back, or would that leave its neighbours behind? */
  mayPush(r: Reg): boolean {
    return this.outBy(r) < B.PUSH_AHEAD;
  }
  /** Men look to their neighbours as they fight, so a bent line slowly pulls itself straight. */
  straighten(dt: number) {
    const moves: [Reg, number][] = [];
    for (const [r, p] of this.places) {
      if (!fighting(r) || r.state === "charging" || Math.cos(r.facing - p.heading) < 0.7) continue;
      const out = this.outBy(r);
      if (Math.abs(out) < B.LEVEL) continue;
      const step = -Math.sign(out) * Math.min(Math.abs(out) - B.LEVEL, B.STRAIGHTEN * dt);
      moves.push([r, step]);
      const foe = r.state === "engaged" && r.target >= 0 ? this.regs[r.target] : null;
      if (foe && foe.state === "engaged" && foe.target === r.i) moves.push([foe, -step]) /* he faces the other way */;
    }
    for (const [r, step] of moves) {
      const h = this.heading[r.info.side];
      r.x += Math.sin(h) * step;
      r.z += Math.cos(h) * step;
    }
  }

  /** Is it part of the first line, with friends beside it? Taking it away would leave a hole. */
  holdsLine(r: Reg): boolean {
    const p = this.places.get(r);
    return !!p && !p.front && !!(p.left || p.right);
  }

  private isColumn(r: Reg) {
    return !this.fought.has(r) && this.command.isColumn(r);
  }

  /** The enemies this regiment may go for. Whoever is in front comes first; it only looks to the side when its own front is clear. */
  choose(r: Reg, foes: Reg[]): Reg[] {
    const may = foes.filter((f) => this.reaches(r, f)), p = this.places.get(r);
    if (!p?.joined || this.isColumn(r) || may.some((f) => f.i === r.order?.target)) return may;
    const front = may.filter((f) => this.sideways(r, f) < 0 && Math.abs(angleDiff(Math.atan2(f.x - r.x, f.z - r.z), p.heading)) < Math.PI / 2);
    return front.length ? front : may;
  }
  /** Can a musket line fire on that enemy at an angle, without leaving its place or shooting through friends? */
  bearsOn(r: Reg, foe: Reg): boolean {
    const p = this.places.get(r);
    return !!p && !p.front && Math.abs(angleDiff(Math.atan2(foe.x - r.x, foe.z - r.z), p.heading)) < B.OBLIQUE_FIRE && !this.covered(r, foe);
  }
  /** Metres to the side before their outlines would line up (below 0 = he is in front of us, or behind). */
  private sideways(r: Reg, foe: Reg) {
    return Math.abs(this.across(r, foe.x, foe.z)) - (r.info.width + foe.info.width) / 2;
  }
  /** May this regiment go for that enemy, or would it have to leave the line to do it? */
  private reaches(r: Reg, foe: Reg): boolean {
    const p = this.places.get(r);
    if (!p) return true;
    if (this.tooFar(r, foe)) return false;
    if (this.isColumn(r)) return true;
    if (r.order?.target === foe.i) return true; // the general sent it there himself
    const gap = -overlap(r, foe).depth;
    if (gap < B.THREAT) return true;
    // Nobody on foot breaks the line to run after horsemen or archers, unless that is all the enemy has left.
    if (!isFoot(foe) && foe.data.type !== "elephant" && foe.data.type !== "artillery" && gap > B.CATCH && this.regs.some((f) => f.info.side !== r.info.side && active(f) && !f.away && isFoot(f))) return false;
    if (this.alone(r)) return gap < B.LONE_REACH;
    if (!p.joined) return !p.front || !this.covered(r, foe);
    const side = this.sideways(r, foe);
    if (p.front) return !this.covered(r, foe) && side < this.patience(r) - B.TURN_IN;
    // Straight ahead, but not so far that the rest of the line is left behind.
    if (side < 0) return gap < B.LEASH + this.patience(r) || !this.tied(p);
    // Its own front is clear: turn in on the side of the enemy next door, and a little further as time goes on.
    return gap < B.LEASH + this.patience(r) && side < (foe.state === "engaged" || foe.state === "shooting" ? this.patience(r) : 0);
  }
  /** Is a neighbour locked in a fight, so that marching on would open a gap beside him? */
  private tied(p: Place) {
    return [p.left, p.right].some((f) => f && fighting(f));
  }
  /** How far to the side it may look for work: the longer it stands unused, the further. */
  private patience(r: Reg) {
    return Math.min(B.TURN_IN_MOST, B.TURN_IN + Math.max(0, (this.spare.get(r) ?? 0) - B.STAND_READY) * B.TURN_IN_GROWS);
  }
  /** Cut off from every friend on foot. */
  private alone(r: Reg): boolean {
    return ![...this.places.keys()].some((f) => f !== r && f.info.side === r.info.side && dist(f, r) - (f.info.width + r.info.width) / 2 < B.DETACHED);
  }
  /** Does a friend in the first line already stand between it and that enemy? */
  private covered(r: Reg, foe: Reg) {
    const me = this.ahead(r, r.x, r.z), him = this.ahead(r, foe.x, foe.z);
    return this.regs.some((f) => {
      if (f === r || f.info.side !== r.info.side || !active(f) || f.away || !(isFoot(f) || f.data.type === "artillery")) return false;
      const at = this.ahead(r, f.x, f.z);
      return at > me + 5 && at < him && Math.abs(this.across(f, foe.x, foe.z)) < (f.info.width + foe.info.width) / 2;
    });
  }
  /** Foot soldiers told to wait, and horsemen on the wings, still keep up with the line as it moves on. Returns true while on the move. */
  follow(r: Reg, dt: number): boolean {
    const own = [...this.places.keys()].filter((f) => f !== r && f.info.side === r.info.side && (f.state === "engaged" || f.state === "shooting" || f.state === "moving"));
    if (!own.length) return false;
    const near = own.sort((a, b) => Math.abs(this.across(r, a.x, a.z)) - Math.abs(this.across(r, b.x, b.z)))[0];
    const on = this.ahead(r, near.x, near.z) - B.FOLLOW - this.ahead(r, r.x, r.z);
    if (on < (r.marched || r.state === "moving" ? 5 : 25)) return false;
    const h = this.heading[r.info.side];
    r.state = "moving";
    marchTo(r, r.x + Math.sin(h) * on, r.z + Math.cos(h) * on, dt);
    const post = this.command.post(r);
    if (post) Object.assign(post, { x: r.x, z: r.z }); // this is where he waits from now on
    return true;
  }

  /** The point to march to so that the line stays whole on the way to `goal`. */
  steer(r: Reg, goal: { x: number; z: number }): { x: number; z: number } {
    const p = this.places.get(r);
    if (!p || this.alone(r) || this.isColumn(r)) return goal;
    const h = p.heading, on = this.ahead(r, goal.x, goal.z) - this.ahead(r, r.x, r.z);
    if (on < B.LAST_RUSH) return goal;
    // Men edge to the right, behind the next man's shield, and close up on neighbours who have drifted off.
    let side = clamp(this.across(r, goal.x, goal.z), -on * B.SLANT, on * B.SLANT);
    if (r.data.type !== "line") side += on * B.shieldDrift(r.form.cohesion);
    side += clamp(this.closing(r, p), -on * B.SLANT, on * B.SLANT);
    return { x: r.x + Math.sin(h) * on - Math.cos(h) * side, z: r.z + Math.cos(h) * on + Math.sin(h) * side };
  }
  /** How far to shift to the right (or left, below 0) to close the gap to the neighbour nearer the middle. */
  private closing(r: Reg, p: Place): number {
    const gapR = p.right ? this.across(r, p.right.x, p.right.z) - (r.info.width + p.right.info.width) / 2 : Infinity;
    const gapL = p.left ? -this.across(r, p.left.x, p.left.z) - (r.info.width + p.left.info.width) / 2 : Infinity;
    const want = B.interval(r.form.flexibility);
    if (gapR === Infinity && gapL === Infinity) return 0;
    if (gapR < Infinity && gapL < Infinity) return gapR > want || gapL > want ? (gapR - gapL) / 2 : 0;
    return gapR < Infinity ? Math.max(0, gapR - want) : -Math.max(0, gapL - want);
  }

  /** Marching pace that keeps the line level: 1 = normal, 0 = stand and let the others come up. */
  pace(r: Reg, d: number): number {
    const p = this.places.get(r);
    if (!p || d < B.LAST_RUSH || this.isColumn(r)) return 1;
    let lead = 0;
    for (const [f, q] of this.places) {
      // Fighting, halted or told to wait: don't hang about for them. The same goes for the second line and columns.
      if (f === r || f.info.side !== r.info.side || f.state !== "moving" || q.front || p.front || this.isColumn(f)) continue;
      const apart = Math.abs(this.across(r, f.x, f.z)) - (r.info.width + f.info.width) / 2;
      const slant = this.stagger.get(r)! - this.stagger.get(f)!, on = this.ahead(r, r.x, r.z) - this.ahead(r, f.x, f.z) - slant;
      if (apart < B.LINE_REACH && on < B.LINE_BAND * 1.5) lead = Math.max(lead, on);
    }
    return clamp(1 - (lead - B.LEVEL) / (B.HALT_AHEAD - B.LEVEL), 0, 1);
  }

  /** Nothing in front to fight: come back level with the line, close up to it and face the front. */
  keepPlace(r: Reg, friends: Reg[], dt: number) {
    const p = this.places.get(r);
    r.target = -1;
    if (!p) {
      r.state = "idle";
      return;
    }
    const mates = [p.left, p.right].filter((f): f is Reg => !!f);
    let on = 0, side = 0;
    if (p.front) {
      // The second line follows the first, far enough back not to be mixed up in its fight.
      on = this.ahead(r, p.front.x, p.front.z) - B.SECOND_LINE - (r.info.depth + p.front.info.depth) / 2 - this.ahead(r, r.x, r.z);
      if (Math.abs(on) < B.SECOND_LINE / 3 || (on < 0 && !fighting(p.front))) on = 0;
    } else if (!mates.length) {
      // Cut off: fall back on the nearest friends.
      const home = friends.filter((f) => f !== r && isFoot(f)).sort((a, b) => dist(a, r) - dist(b, r))[0];
      if (home) {
        on = this.ahead(r, home.x, home.z) - this.ahead(r, r.x, r.z);
        const off = this.across(r, home.x, home.z), beside = (home.info.width + r.info.width) / 2 + B.interval(r.form.flexibility);
        side = Math.sign(off) * Math.max(0, Math.abs(off) - beside);
      }
    } else {
      on = mates.reduce((s, f) => s + this.ahead(r, f.x, f.z), 0) / mates.length - this.ahead(r, r.x, r.z);
      side = this.closing(r, p);
    }
    const h = p.heading;
    if (Math.abs(on) < B.LEVEL && Math.abs(side) < B.LEVEL) {
      r.state = "idle";
      turnTo(r, h, dt);
      return;
    }
    const x = r.x + Math.sin(h) * on - Math.cos(h) * side, z = r.z + Math.cos(h) * on + Math.sin(h) * side;
    r.state = "moving";
    if (Math.hypot(on, side) > B.LAST_RUSH) {
      const next = wayPast(r, x, z, friends.filter((f) => f !== p.front && f.still > B.STANDING_SECONDS), friends);
      if (next) return marchTo(r, next.x, next.z, dt);
      r.state = "idle";
      return;
    }
    shuffleTo(r, x, z, h, dt);
  }

  /** Which way to look: at the enemy, but no further round than keeps the front of the line unbroken. */
  face(r: Reg, way: number, foe: Reg): number {
    const p = this.places.get(r);
    if (!p || this.isColumn(r) || (p.joined && this.alone(r))) return way;
    const off = angleDiff(way, p.heading);
    if (Math.abs(off) > B.FLANK_THREAT && -overlap(r, foe).depth < B.THREAT) return way; // he really is on our flank
    const bend = r.data.type === "line" ? B.FRONT_BEND / 2 : B.FRONT_BEND;
    return this.sideways(r, foe) > 0 && r.data.type !== "line" && foe.state === "engaged" ? way : p.heading + clamp(off, -bend, bend);
  }

  // ── The army's own compass ──
  private ahead(r: Reg, x: number, z: number) {
    const h = this.heading[r.info.side];
    return x * Math.sin(h) + z * Math.cos(h);
  }
  /** How far to the regiment's right a point lies. */
  private across(r: Reg, x: number, z: number) {
    const h = this.heading[r.info.side];
    return -(x - r.x) * Math.cos(h) + (z - r.z) * Math.sin(h);
  }

  private placeOf(r: Reg, own: Reg[], joined: boolean): Place {
    const p: Place = { heading: this.heading[r.info.side], left: null, right: null, front: null, joined };
    const me = this.ahead(r, r.x, r.z);
    let gapL = B.DETACHED, gapR = B.DETACHED, near = B.SECOND_LINE_MOST;
    for (const f of own) {
      if (f === r) continue;
      const side = this.across(r, f.x, f.z), wide = (r.info.width + f.info.width) / 2, on = this.ahead(r, f.x, f.z) - me;
      if (on > (r.info.depth + f.info.depth) / 2 + 2 && on < near && Math.abs(side) < wide * 0.6) {
        p.front = f;
        near = on;
      }
      if (Math.abs(on) > B.SAME_LINE || Math.abs(side) < wide * 0.6) continue;
      const gap = Math.abs(side) - wide;
      if (side > 0 && gap < gapR) [p.right, gapR] = [f, gap];
      if (side < 0 && gap < gapL) [p.left, gapL] = [f, gap];
    }
    return p;
  }

  /** Between fights the whole army turns to wherever the enemy now is. */
  private faceTheEnemy(s: Side, own: Reg[], foes: Reg[], joined: boolean) {
    if (joined || !own.length || !foes.length) return;
    const mid = (rs: Reg[], k: "x" | "z") => rs.reduce((n, r) => n + r[k] * r.alive, 0) / rs.reduce((n, r) => n + r.alive, 1e-6);
    const targets = foes.some(isFoot) ? foes.filter(isFoot) : foes;
    const way = Math.atan2(mid(targets, "x") - mid(own, "x"), mid(targets, "z") - mid(own, "z"));
    if (Math.abs(angleDiff(way, this.heading[s])) < B.NEW_FRONT) return;
    // Still in front of some part of the line? Then the line already faces him; being off to one side is no reason to swing the whole army round.
    const span = (rs: Reg[]) => rs.map((r) => this.across(own[0], r.x, r.z)), a = span(own), b = span(targets);
    if (Math.min(...b) < Math.max(...a) && Math.max(...b) > Math.min(...a) && mid(targets, "x") * Math.sin(this.heading[s]) + mid(targets, "z") * Math.cos(this.heading[s]) > mid(own, "x") * Math.sin(this.heading[s]) + mid(own, "z") * Math.cos(this.heading[s])) return;
    this.heading[s] = way;
    for (const r of own) this.stagger.set(r, 0); // the old slant means nothing on a new front
  }
}
