/**
 * The rhythm of hand-to-hand fighting. Nobody can swing a sword flat out for an hour, so two lines clash
 * for a while, draw a few paces apart to get their breath back, then go in again. Tired regiments fight
 * worse, and swap places with fresh ones behind them if they are trained to. All numbers live in balance.ts.
 */
import * as B from "./balance";
import { active, attackAngle, dist, type BattleEvent, type Reg, type Side } from "./battle";
import { angleDiff, isFoot, overlap } from "./march";
import { between, type Rng } from "./rng";

type Log = (t: number, side: Side, kind: BattleEvent["kind"], text: string) => unknown;

/** Two regiments locked in a fight, face to face. */
interface Bout { a: Reg; b: Reg; clashing: boolean; until: number; dealtA: number; dealtB: number; drewApart: boolean }

/** A fresh regiment marching up through a tired one to take its place. */
export interface Passage { out: Reg; into: Reg; foe: Reg | null; ox: number; oz: number; ix: number; iz: number; facing: number; done: number; seconds: number }

const key = (a: Reg, b: Reg) => (a.i < b.i ? a.i * 1000 + b.i : b.i * 1000 + a.i);
const lost = (r: Reg) => 1 - r.alive / r.info.start;
const gapBetween = (a: Reg, b: Reg) => -overlap(a, b).depth;

/** How much worse a regiment fights for being tired (1 = fresh). */
export const vigour = (r: Reg) => 1 - B.TIRED_COST * r.tired;
/** Fiery troops hit harder than anyone in the first rush, and fade when the fight drags on. */
export const rush = (r: Reg) => 1 + (B.RUSH * (r.combat.aggression - 50) * (1 - 2 * r.tired)) / 100;
/** The best a regiment's spirits can recover to: worn-out, thinned ranks never feel like they did at breakfast. */
export const moraleCeiling = (r: Reg) => r.info.startMorale + 5 - B.TIRED_MORALE * r.tired - r.rallies * B.RALLIED_CEILING - B.LOSS_MORALE_CEILING * lost(r) * B.shakenBy(r.combat.grit);

export class Rhythm {
  private bouts = new Map<number, Bout>();
  private passages: Passage[] = [];
  private toldOf = new Set<number>();

  constructor(private regs: Reg[], private rng: Rng, private log: Log, private takeOver: (fresh: Reg) => void) {}

  bout(a: Reg, b: Reg): Bout | undefined {
    return this.bouts.get(key(a, b));
  }
  /** Lines that have drawn apart are still facing each other down, even though nobody is in reach. */
  stillLocked(a: Reg, b: Reg): boolean {
    const k = this.bout(a, b);
    return !!k && (!!a.passage || !!b.passage || gapBetween(a, b) < B.LULL_GAP + B.CONTACT_GAP + 4);
  }
  /** 0 = not in a face-to-face fight, 1 = clashing, 2 = catching breath. */
  phase(r: Reg): 0 | 1 | 2 {
    let any = false;
    for (const k of this.bouts.values()) if (k.a === r || k.b === r) {
      if (k.clashing) return 1;
      any = true;
    }
    return any ? 2 : 0;
  }
  /** How hard two regiments are going at it right now (1 = flat out). */
  heat(a: Reg, b: Reg): number {
    const k = this.bout(a, b);
    if (!k) return 1;
    if (a.passage || b.passage) return 0;
    if (!k.clashing) return B.STANDOFF_KILLING;
    return gapBetween(a, b) <= B.CONTACT_GAP ? 1 : B.STANDOFF_KILLING;
  }
  /** Note what a round of blows achieved, to decide who came off worse. */
  score(by: Reg, on: Reg, killed: number) {
    const k = this.bout(by, on);
    if (!k) return;
    if (k.a === by) k.dealtA += killed;
    else k.dealtB += killed;
  }

  /** Once per tick, after contacts are known: start, turn and end bouts. */
  update(contacts: Map<Reg, Reg[]>, t: number, dt: number) {
    for (const [r, foes] of contacts)
      for (const f of foes) {
        if (r.i > f.i || this.bout(r, f) || !faceToFace(r, f)) continue;
        this.bouts.set(key(r, f), { a: r, b: f, clashing: true, until: t + this.clashSeconds(r, f), dealtA: 0, dealtB: 0, drewApart: false });
      }
    for (const [id, k] of this.bouts) {
      const { a, b } = k;
      const swapping = !!a.passage || !!b.passage;
      if (!active(a) || !active(b) || (!swapping && (!contacts.get(a)!.includes(b) || !faceToFace(a, b)))) {
        this.bouts.delete(id);
        continue;
      }
      // Hit from the side or behind, there is no stepping back for a breather.
      const caught = [a, b].some((r) => contacts.get(r)!.some((f) => active(f) && attackAngle(f, r) !== "front"));
      if (t >= k.until && !swapping) {
        if (k.clashing && !caught) this.drawApart(k, t);
        else if (!k.clashing || caught) this.goIn(k, t);
      }
      if (!swapping) this.shuffle(k, contacts, dt);
    }
    this.stepPassages(contacts, t, dt);
  }

  private clashSeconds(a: Reg, b: Reg) {
    return ((B.clashSeconds(a.combat.aggression, a.tired) + B.clashSeconds(b.combat.aggression, b.tired)) / 2) * between(this.rng, 0.75, 1.25);
  }
  private goIn(k: Bout, t: number) {
    k.clashing = true;
    k.dealtA = k.dealtB = 0;
    k.until = t + this.clashSeconds(k.a, k.b);
  }
  private drawApart(k: Bout, t: number) {
    const { a, b } = k;
    // Who had the better of it? The losers lose heart as well as men.
    const edge = k.dealtA / Math.max(1e-6, k.dealtA + k.dealtB) - 0.5 + between(this.rng, -B.BOUT_LUCK, B.BOUT_LUCK);
    const loser = edge > 0 ? b : a, winner = edge > 0 ? a : b;
    loser.morale -= B.BOUT_MORALE * Math.min(1, Math.abs(edge) * 3) * B.shakenBy(loser.combat.grit);
    winner.morale = Math.min(Math.max(winner.morale, moraleCeiling(winner)), winner.morale + B.BOUT_CHEER);
    k.clashing = false;
    k.until = t + ((B.lullSeconds(a.combat.aggression, a.tired, isSteady(a)) + B.lullSeconds(b.combat.aggression, b.tired, isSteady(b))) / 2) * between(this.rng, 0.75, 1.25);
    if (!k.drewApart && !this.toldOf.has(loser.i)) {
      this.toldOf.add(loser.i);
      this.log(t, loser.info.side, "lull", `${loser.info.name} draw back from ${winner.info.name} to catch their breath.`);
    }
    k.drewApart = true;
    for (const r of [loser, winner]) if (!a.passage && !b.passage && this.wantsRelief(r)) this.relieve(r, t, r === a ? b : a);
  }

  /** Step back during a lull, step in again for the clash. Whoever came off worse gives the ground. */
  private shuffle(k: Bout, contacts: Map<Reg, Reg[]>, dt: number) {
    const { a, b } = k;
    // Locked with someone else as well? Then there is no room to step back.
    if (!k.clashing && [a, b].some((r) => contacts.get(r)!.some((f) => this.bout(r, f)?.clashing !== false))) return;
    const o = overlap(a, b), gap = -o.depth;
    const want = k.clashing ? 0 : isSteady(a) && isSteady(b) ? B.LULL_GAP_STEADY : B.LULL_GAP;
    const off = want - gap; // above 0 = still too close
    if (Math.abs(off) < 0.3) return;
    const step = Math.min(Math.abs(off), a.speed * B.SHUFFLE_PACE * dt * 2) * Math.sign(off);
    const shareB = k.clashing ? b.combat.aggression / Math.max(1, a.combat.aggression + b.combat.aggression) : k.dealtA > k.dealtB ? 0.8 : 0.2;
    a.x -= o.nx * step * (1 - shareB);
    a.z -= o.nz * step * (1 - shareB);
    b.x += o.nx * step * shareB;
    b.z += o.nz * step * shareB;
  }

  // ── Fresh troops taking over ──
  wantsRelief(r: Reg) {
    return isFoot(r) && r.combat.relief >= B.RELIEF_MIN && !r.passage && (r.tired > B.RELIEF_TIRED || lost(r) > B.RELIEF_LOSSES);
  }
  /** Look for a rested regiment close behind and start swapping places with it. */
  relieve(r: Reg, t: number, foe: Reg | null): boolean {
    const s = Math.sin(r.facing), c = Math.cos(r.facing);
    const fresh = this.regs
      .filter((f) => {
        if (f === r || f.info.side !== r.info.side || !active(f) || !isFoot(f) || f.passage || f.squareAt >= 0) return false;
        if ((f.state !== "idle" && f.state !== "moving") || f.combat.relief < B.RELIEF_MIN || f.tired > r.tired - 0.2 || lost(f) > lost(r) * 0.8) return false;
        const back = -((f.x - r.x) * s + (f.z - r.z) * c), across = Math.abs((f.x - r.x) * c - (f.z - r.z) * s);
        return back > 5 && back < B.RELIEF_REACH && across < r.info.width * 0.7;
      })
      .sort((p, q) => dist(r, p) - dist(r, q))[0];
    if (!fresh) return false;
    const seconds = Math.max(B.RELIEF_SECONDS, dist(r, fresh) / (Math.min(r.info.speed, fresh.info.speed) * 0.9));
    const p: Passage = { out: r, into: fresh, foe, ox: r.x, oz: r.z, ix: fresh.x, iz: fresh.z, facing: r.facing, done: 0, seconds };
    r.passage = fresh.passage = p;
    r.reform = fresh.reform = null;
    this.passages.push(p);
    this.log(t, r.info.side, "relief", `${fresh.info.name} move up through ${r.info.name} to take over the fight.`);
    return true;
  }
  private stepPassages(contacts: Map<Reg, Reg[]>, t: number, dt: number) {
    this.passages = this.passages.filter((p) => {
      const { out, into, foe } = p;
      const end = () => {
        out.passage = into.passage = null;
        return false;
      };
      if (!active(out) || !active(into)) return end();
      // Caught in the middle of it: two regiments tangled together.
      if ([out, into].some((r) => contacts.get(r)!.some((f) => f !== foe && active(f)))) {
        out.disorder = into.disorder = 1;
        return end();
      }
      p.done = Math.min(1, p.done + dt / p.seconds);
      out.x = p.ox + (p.ix - p.ox) * p.done;
      out.z = p.oz + (p.iz - p.oz) * p.done;
      into.x = p.ix + (p.ox - p.ix) * p.done;
      into.z = p.iz + (p.oz - p.iz) * p.done;
      out.state = into.state = "moving";
      const turn = angleDiff(p.facing, into.facing);
      into.facing += Math.max(-0.2 * dt, Math.min(0.2 * dt, turn));
      if (p.done < 1) return true;
      into.facing = p.facing;
      into.disorder = Math.max(into.disorder, 0.6 * (1 - (into.combat.relief + out.combat.relief) / 200));
      out.resting = true;
      this.takeOver(into);
      if (foe) {
        this.bouts.delete(key(out, foe));
        if (active(foe) && gapBetween(into, foe) < B.LULL_GAP + 12) {
          this.bouts.set(key(into, foe), { a: into, b: foe, clashing: false, until: t + 4, dealtA: 0, dealtB: 0, drewApart: true });
          into.state = "engaged";
          into.target = foe.i;
          foe.target = into.i;
        }
      }
      return end();
    });
  }
}

/** Pike and shield-wall blocks that can't split up keep a steady pressure instead of rushing in and out. */
const isSteady = (r: Reg) => r.data.type === "spear" && r.form.flexibility < 25;
const faceToFace = (a: Reg, b: Reg) => active(a) && active(b) && isFoot(a) && isFoot(b) && attackAngle(a, b) === "front" && attackAngle(b, a) === "front";

/** How one step of fighting, running or resting changes a regiment's tiredness (0 = fresh, 1 = spent). */
export function tire(r: Reg, phase: 0 | 1 | 2, dt: number, weather = 1) {
  const { stamina, relief } = r.combat;
  const horse = r.data.type === "cavalry" ? B.HORSE_TIRES : 1;
  let change: number;
  if (r.state === "engaged" && phase !== 2) change = horse / B.clashStamina(stamina, relief);
  else if (r.state === "engaged") change = -(0.6 + (0.8 * relief) / 100) / B.BREATHER_RECOVERY; // the rear ranks step forward, the front rank rests
  else if (r.state === "charging" || r.state === "routing" || r.state === "looting") change = horse / B.RUN_STAMINA;
  else if (r.state === "moving" || r.state === "withdrawing") change = r.passage ? 0 : 1 / B.MARCH_STAMINA;
  else if (r.state === "shooting" || r.state === "square") change = 1 / B.SHOOT_STAMINA;
  else change = -1 / B.REST_RECOVERY;
  change *= change > 0 ? weather : 1 / weather;
  r.tired = Math.max(0, Math.min(1, r.tired + change * dt));
}

/** Where the fallen lie, on a coarse grid, so that ground already fought over is hard to cross in good order. */
export class Fallen {
  private readonly size = 10;
  private readonly cols = Math.ceil((B.FIELD_HALF_WIDTH * 2) / 10) + 1;
  private readonly rows = Math.ceil((B.FIELD_HALF_DEPTH * 2) / 10) + 1;
  private cells = new Float32Array(this.cols * this.rows);
  private cell(x: number, z: number) {
    const c = Math.floor((x + B.FIELD_HALF_WIDTH) / this.size), r = Math.floor((z + B.FIELD_HALF_DEPTH) / this.size);
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c;
  }
  /** Men fall along the front of their regiment, or wherever it is if they were running. */
  add(r: Reg, dead: number) {
    const s = Math.sin(r.facing), c = Math.cos(r.facing), ahead = r.state === "routing" ? 0 : r.info.depth / 2;
    const spots = Math.max(1, Math.round(r.info.width / this.size));
    for (let n = 0; n < spots; n++) {
      const across = ((n + 0.5) / spots - 0.5) * r.info.width;
      const i = this.cell(r.x + across * c + ahead * s, r.z - across * s + ahead * c);
      if (i >= 0) this.cells[i] += dead / spots;
    }
  }
  /** 0 = clear ground, 1 = carpeted. */
  under(r: Reg) {
    const c = Math.cos(r.facing), s = Math.sin(r.facing);
    let sum = 0;
    for (const k of [-0.35, 0, 0.35]) {
      const i = this.cell(r.x + c * r.info.width * k, r.z - s * r.info.width * k);
      if (i >= 0) sum += Math.min(1, this.cells[i] / B.BODIES_THICK);
    }
    return sum / 3;
  }
}
