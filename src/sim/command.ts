/**
 * The chain of command during a battle: works out which step of the plan each regiment is on.
 * The general made his plan beforehand; this only carries it out, plus a little common sense
 * (nobody waits forever, and everyone joins in to finish a beaten enemy).
 */
import * as B from "./balance";
import { active, dist, isRanged, type BattleEvent, type Reg, type Side } from "./battle";
import { advanceTo, isFoot, isStanding, marchTo, shuffleTo, wayPast } from "./march";
import { threatens } from "./line";
import { compilePlan, type BattlePlan, type RegStep } from "./plan";
import type { Army } from "../data/schemas";
import { behindWall, type Field } from "./field";
import type { Sight } from "./sight";

interface Post { steps: RegStep[]; at: number; since: number; lead: boolean; /** Where to stand while holding. */ x: number; z: number; /** How far away that was when the order came. */ far: number; free: boolean; /** Lined up behind a wall. */ walled?: boolean; /** When it last got a new order in mid-battle. */ told: number; /** A rider is on his way with the next order, or with a new one, and gets there at `due`. */ due: number; fresh: RegStep | null }
/** A messenger's ride, for the 3D view. */
export interface Ride { from: number; to: number; leaves: number; arrives: number }
type Log = (t: number, side: Side, kind: BattleEvent["kind"], text: string) => unknown;

export class Command {
  private posts = new Map<Reg, Post>();
  private fallen = 0;
  private quietSince = 0;
  private freed: [boolean, boolean] = [false, false];
  readonly rides: Ride[] = [];
  private leaderless: [boolean, boolean] = [false, false];
  /** Since when each army's main line has been in the fight, or -1. */
  private joined: [number, number] = [-1, -1];
  /** Is this regiment standing behind another one? Set once the ranks are known (see ranks.ts). */
  inSecondLine: (r: Reg) => boolean = () => false;

  constructor(private armies: Army[], private plans: (BattlePlan | undefined)[], private regs: Reg[], private field: Field, private sight: Sight, private log: Log) {
    for (const side of [0, 1] as Side[]) {
      const plan = plans[side];
      if (!plan) continue;
      const orders = compilePlan(plan, armies[side], side);
      const own = regs.filter((r) => r.info.side === side);
      own.forEach((r, k) => {
        const o = orders[k];
        r.x = o.x;
        r.z = o.z;
        // The plan numbers enemy regiments from 1; the sim numbers everyone from 0.
        const foeFirst = side ? 0 : armies[0].regiments.length, foes = armies[1 - side].regiments.length;
        const steps = o.steps.map((s) => ({ ...s, target: s.target >= 1 && s.target <= foes ? foeFirst + s.target - 1 : -1 }));
        this.posts.set(r, { steps, at: -1, since: 0, lead: o.lead, x: o.x, z: o.z, far: 0, free: false, told: -999, due: -1, fresh: null });
      });
    }
  }

  /** What this regiment should be doing right now, or null to use its own judgement. */
  order(r: Reg): RegStep | null {
    const p = this.posts.get(r);
    return !p || p.free || p.at < 0 ? null : p.steps[p.at];
  }
  /** The spot a holding regiment should stand on. */
  /** Is it in its place behind a wall it was told to hold? */
  onWall(r: Reg): boolean {
    const p = this.posts.get(r);
    return !!p?.walled && this.order(r)?.do === "hold" && Math.hypot(p.x - r.x, p.z - r.z) < B.ARRIVED + 6;
  }
  post(r: Reg) {
    return this.posts.get(r)!;
  }

  /** Sent off on its own round the flank: marched to a place first, and attacks from there. */
  isColumn(r: Reg): boolean {
    const p = this.posts.get(r);
    return !!p && p.at > 0 && p.steps[p.at].do === "attack" && p.steps[p.at - 1].do === "move";
  }

  /** Stop following the plan (for example after taking over another regiment's fight). */
  release(r: Reg) {
    const p = this.posts.get(r);
    if (p) p.free = true;
  }

  // ── Riders ──
  /** The general has fallen: his deputy needs longer for everything. */
  loseGeneral(side: Side) {
    this.leaderless[side] = true;
  }
  /** Is a rider already on his way to this regiment, or has one only just been? */
  expecting(r: Reg, t: number) {
    const p = this.posts.get(r);
    return !!p && (p.due >= 0 || t - p.told < B.LEAVE_ALONE);
  }
  /** Seconds before an order decided now is carried out by this regiment. */
  private ride(r: Reg, t: number, show: boolean): number {
    const s = r.info.side, deputy = this.leaderless[s];
    const from = this.regs.find((g) => g.info.side === s && g.info.isGeneral)!, head = active(from) ? from : r;
    const wits = deputy ? B.DEPUTY_TACTICS : this.armies[s].general.tactics;
    const far = dist(head, r);
    if (head === r && !deputy) return 1;
    const think = B.ORDER_SECONDS * (far < B.VOICE ? 0.3 : 1) + B.ORDER_FUMBLE * (1 - wits / 100) + (deputy ? B.DEPUTY_SECONDS : 0);
    const road = far < B.VOICE ? 0 : far / B.RIDER_SPEED;
    if (show && road && head !== r) this.rides.push({ from: head.i, to: r.i, leaves: t + think, arrives: t + think + road });
    return think + road;
  }
  /** Send a regiment a new order in the middle of the battle. It replaces whatever it was told before. */
  send(r: Reg, step: RegStep, t: number) {
    let p = this.posts.get(r);
    if (!p) this.posts.set(r, (p = { steps: [], at: -1, since: t, lead: true, x: r.x, z: r.z, far: 0, free: true, told: -999, due: -1, fresh: null }));
    p.fresh = step;
    p.due = t + this.ride(r, t, true);
  }

  /** Call once per tick, before anyone moves. */
  update(t: number, dt: number) {
    if (!this.posts.size) return;
    const news = [0, 1].map((s) => this.situation(s as Side));
    this.watchTheClock(t, news);
    for (const s of [0, 1]) if (this.joined[s] < 0 && news[s].fighting > 0) this.joined[s] = t;
    for (const [r, p] of this.posts) {
      if (!active(r) || r.away) continue;
      if (p.fresh) {
        if (t < p.due) continue;
        const note = p.fresh.note;
        Object.assign(p, { steps: [p.fresh], at: 0, since: t, told: t, free: false, due: -1, fresh: null, x: r.x, z: r.z, far: 0 });
        r.lastLogged = -1;
        this.log(t, r.info.side, "order", `New orders for ${r.info.name}: “${note}”`);
      }
      if (p.free) continue;
      const own = news[r.info.side], foe = news[1 - r.info.side];
      if (foe.share < B.FINISH_THEM) {
        p.free = true;
        continue;
      }
      const next = p.steps[p.at + 1];
      if (next && p.due < 0 && this.ready(r, p, next, t, own, foe)) {
        // What a regiment can judge for itself it does at once. For anything else it waits for the general's rider.
        p.due = next.when === "battle_joined" || next.when === "lines_locked" || next.when === "enemy_shaken" || next.when === "we_waver" ? t + this.ride(r, t, p.lead) : t;
      }
      if (next && p.due >= 0 && t >= p.due) {
        p.due = -1;
        p.at++;
        p.since = t;
        // A hold or attack without a place of its own means "from where you are now".
        p.x = next.x ?? r.x;
        p.z = next.z ?? r.z;
        // Told to hold near a wall or a trench? Then hold behind it.
        const spot = next.do === "hold" && isFoot(r) ? behindWall(this.field, p.x, p.z, r.info.depth, r.info.side) : null;
        // One regiment per stretch of wall; the rest keep their places behind.
        const taken = spot && [...this.posts].some(([o, q]) => o !== r && q.walled && active(o) && o.info.side === r.info.side && Math.abs(q.z - spot.z) < 30 && Math.abs(q.x - spot.x) < (o.info.width + r.info.width) * 0.45);
        const cover = taken ? null : spot;
        p.walled = !!cover;
        if (cover) Object.assign(p, cover);
        p.steps[p.at] = cover ? { ...next, ...cover } : next;
        p.far = Math.hypot(p.x - r.x, p.z - r.z);
        r.lastLogged = -1;
        if (p.lead && next.note && t > dt) this.log(t, r.info.side, "order", `${this.armies[r.info.side].general.name}: ${next.note}`);
      }
      const now = p.steps[p.at];
      // The moment it was waiting for never came, and an attacker can't sit out the whole battle.
      if (now?.do === "hold" && t - p.since > B.WAIT_LIMIT_SECONDS && this.plans[r.info.side]!.posture === "attack" && own.fighting) p.free = true;
      // The lines have met. Nobody stands and watches for the rest of the day.
      if (now?.do === "hold" && !p.walled && this.dueIn(r, t)) p.free = true;
      // Being shot to pieces while standing still: go and get them. A line does that together or not at all.
      if (now?.do === "hold" && !p.walled && r.state !== "engaged" && r.state !== "shooting" && !isRanged(r) && this.shotUp(r)) p.free = true;
    }
  }

  /** Has the battle gone on long enough for this waiting regiment to be sent in? */
  private dueIn(r: Reg, t: number): boolean {
    const s = r.info.side, since = this.joined[s];
    if (since < 0 || r.data.type === "artillery") return false;
    return t - since > (isFoot(r) && this.inSecondLine(r) ? B.COMMIT_RESERVE_SECONDS : B.COMMIT_SECONDS) * (this.plans[s]!.posture === "defend" ? B.COMMIT_DEFENDER : 1);
  }

  /** Has this regiment, or for foot any regiment of its waiting line, lost too many men to go on standing there? */
  private shotUp(r: Reg): boolean {
    const line = isFoot(r) ? this.regs.filter((f) => f.info.side === r.info.side && active(f) && isFoot(f) && this.order(f)?.do === "hold" && Math.abs(f.z - r.z) < B.SAME_LINE) : [r];
    return line.some((f) => f.alive < f.info.start * (1 - B.STAND_UNDER_FIRE));
  }

  private ready(r: Reg, p: Post, s: RegStep, t: number, own: News, foe: News): boolean {
    switch (s.when) {
      case "start": return true;
      case "time": return t >= s.value;
      case "arrived": {
        const d = Math.hypot(p.x - r.x, p.z - r.z);
        // Blocked or slowed down? Don't keep trying for ever.
        return d < B.ARRIVED + 6 || t - p.since > B.MARCH_GRACE_SECONDS + (p.far / r.info.speed) * B.MARCH_PATIENCE;
      }
      case "enemy_near": return this.regs.some((f) => f.info.side !== r.info.side && active(f) && this.sight.known(r, f) && dist(r, f) - f.info.depth / 2 < s.value + r.info.depth / 2);
      case "battle_joined": return own.fighting > 0;
      case "lines_locked": return own.locked >= B.LOCKED_SHARE;
      case "enemy_shaken": return foe.broken > 0;
      case "we_waver": return own.broken > 0;
    }
  }

  private situation(side: Side): News {
    const all = this.regs.filter((r) => r.info.side === side), up = all.filter(active);
    const foot = up.filter(isFoot), line = foot.length ? foot : up;
    const busy = (r: Reg) => r.state === "engaged" || (r.data.type === "line" && r.state === "shooting");
    const men = (rs: Reg[]) => rs.reduce((s, r) => s + r.alive, 0);
    return {
      fighting: line.filter(busy).length,
      locked: line.length ? line.filter(busy).length / line.length : 0,
      // Light troops are expected to fall back once their job is done, so nobody takes heart (or fright) from that.
      broken: all.filter((r) => !active(r) && r.data.type !== "archer" && r.data.type !== "skirmisher").length,
      share: men(up) / all.reduce((s, r) => s + r.info.start, 0),
      men: men(up),
    };
  }

  /** Two armies waiting for each other would stand there till dark: after a while, one of them goes. */
  private watchTheClock(t: number, news: News[]) {
    const fallen = this.regs.reduce((s, r) => s + r.info.start - r.alive, 0);
    // Archers and cannon at long range only open a battle; it is the main lines that must meet.
    if (fallen > this.fallen + 60 && news.some((n) => n.fighting > 0)) {
      this.fallen = fallen;
      this.quietSince = t;
    }
    if (t - this.quietSince < B.PATIENCE_SECONDS || (this.freed[0] && this.freed[1])) return;
    // Troops still marching to their places are not wasting time (up to a point).
    const marching = [...this.posts].some(([r, p]) => active(r) && !p.free && r.state === "moving");
    if (marching && t - this.quietSince < B.PATIENCE_SECONDS * 2) return;
    const keen = (s: number) => (this.freed[s] || !this.plans[s] ? -1 : (this.plans[s]!.posture === "attack" ? 1e6 : 0) + news[s].men);
    const side: Side = keen(0) >= keen(1) ? 0 : 1;
    this.freed[side] = true;
    this.quietSince = t;
    for (const [r, p] of this.posts) if (r.info.side === side) p.free = true;
    this.log(t, side, "order", `${this.armies[side].general.name} is done waiting and orders a general advance!`);
  }
}
interface News { fighting: number; locked: number; broken: number; share: number; men: number }

/**
 * Carry out the marching part of an order. Returns true if that took care of this tick;
 * false means "use your own judgement now" (shoot, hold or fight).
 */
export function obey(r: Reg, order: RegStep, post: { x: number; z: number }, foes: Reg[], regs: Reg[], dt: number): boolean {
  if (order.do === "attack" || r.squareAt >= 0 || r.bayonet >= 0) return false;
  const away = Math.hypot(post.x - r.x, post.z - r.z);
  const near = Math.min(...foes.map((f) => dist(r, f) - (r.info.depth + f.info.depth) / 2));
  const horse = r.data.type === "cavalry";

  if (order.do === "withdraw") {
    if (away < B.ARRIVED + 6) return false;
    r.state = "moving";
    marchTo(r, post.x, post.z, dt, horse || isRanged(r) ? B.CHARGE_SPEED : 1);
    return true;
  }
  if (order.do === "hold" && order.x === null) {
    // Hold where you are; drift back if a skirmish has pulled you away.
    if (away < 25 || near < 150) return false;
  } else {
    if (away < B.ARRIVED + 1) return false;
    // Trouble on the way: deal with it first.
    const line = r.data.type === "line";
    if (line && foes.some((f) => f.data.type === "cavalry" && threatens(f, r))) return false;
    const alarm = line ? B.openFireDistance(r.data.ranged!.weapon!, r.drill) : horse || isRanged(r) ? 0 : B.COUNTER_CHARGE;
    if (near < alarm) return false;
  }
  if (away < B.LAST_RUSH && order.do === "hold") {
    r.state = "moving";
    shuffleTo(r, post.x, post.z, r.info.side ? Math.PI : 0, dt);
    return true;
  }
  const friends = regs.filter((f) => f.info.side === r.info.side && active(f));
  if (horse) {
    // Riders pick their way round the enemy's foot as well as their own.
    const blocks = [...friends.filter(isStanding), ...foes.filter(isFoot)];
    const next = wayPast(r, post.x, post.z, blocks, friends) ?? post;
    r.state = "moving";
    marchTo(r, next.x, next.z, dt);
    return true;
  }
  r.state = advanceTo(r, post.x, post.z, friends, dt, 1, r.info.side ? Math.PI : 0) ? "moving" : "idle";
  return true;
}
