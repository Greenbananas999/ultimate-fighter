/**
 * Where the two men are in a gun duel with cover, and how they carry themselves: which way they face, how far they
 * crouch, how far they lean out. Worked out once from the finished fight, then smoothed so nobody jerks or snaps round.
 * Times in here are fight seconds.
 */
import { TICK_SECONDS } from "../sim/balance";
import type { ManNow } from "../sim/cover/fight";
import type { Piece } from "../sim/cover/ground";
import type { DuelResult } from "../sim/duel";
import { layTown } from "../sim/town/lay";
import { isPost } from "../sim/town/posts";
import { bulkOf, surface, type Bulk } from "./coverShapes";
import { Footing } from "./town/footing";

export interface Placed {
  x: number;
  z: number;
  yaw: number;
  /** 0 = upright, 1 = tucked right down. */
  crouch: number;
  /** 0 = square behind his cover, 1 = leaning out round it to his right, -1 = to his left. */
  lean: number;
  /** 1 = right up against his cover (so a long gun has to be held across). */
  tuck: number;
  running: boolean;
  /** Running low and quietly, like a spy. */
  creep: boolean;
}

/** How low he gets: tucked in behind low cover, shooting over it, caught in the open, creeping along. */
const TUCKED = 1, OVER = 0.66, CAUGHT = 0.75, CREEPING = 0.16;
/** How close his chest comes to what he hides behind (metres). */
const HUG = 0.58, HUG_TALL = 0.68;
/** How far past the edge of tall cover his chest is when he leans out. */
const PAST = 0.2;
/** Hand to hand they get this much room between the middle of the fight and any cover (metres), and drift there this fast (metres a second). */
const ELBOWS = 2.1, DRIFT = 2.4;
/** Nobody's middle is ever nearer to the surface of a piece than this (metres). */
const CLEAR = 0.32;
/** Radians a second he can turn, and how much of a change of height or lean he makes in a second. */
const TURN = 7, SINK = 3.2;
/** Extra pictures worked out between two of the fight's own. */
const FINE = 4;
export const FINE_STEP = TICK_SECONDS / FINE;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const towards = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, to - from));

/** How one man carries himself through the whole fight, a picture every `FINE_STEP`: `men` is where the fight has him every tick. */
export function carry(men: ManNow[], facing: number, pieces: Piece[], bulk: (p: Piece) => Bulk, footing: Footing | null = null): Placed[] {
  const raw: Placed[] = [];
  let yaw = facing, crouch = 0, lean = 0, tuck = 0, side = 1;
  for (let k = 0; k < (men.length - 1) * FINE + 1; k++) {
    const i = Math.floor(k / FINE), u = (k % FINE) / FINE, a = men[i], b = men[Math.min(men.length - 1, i + 1)], now = u < 0.5 ? a : b;
    let x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
    const running = a.pose === "run" && Math.hypot(b.x - a.x, b.z - a.z) > 0.3, p = now.behind >= 0 ? pieces[now.behind] : null;
    const towardsIt = running ? Math.atan2(b.x - a.x, b.z - a.z) : Math.atan2(now.look[0] - x, now.look[1] - z);
    yaw += Math.max(-TURN * FINE_STEP, Math.min(TURN * FINE_STEP, wrap(towardsIt - yaw)));
    const low = p && !p.tall, want = now.pose === "run" ? (now.creep ? CREEPING : 0) : now.pose === "down" ? (low ? TUCKED : 0) : now.pose === "up" ? (low ? OVER : 0) : now.pose === "crouch" ? CAUGHT : 0;
    crouch = towards(crouch, want, SINK * FINE_STEP);
    const out = p?.tall && now.pose === "up" ? 1 : 0;
    lean = towards(lean, out, SINK * FINE_STEP);
    tuck = towards(tuck, p && !running ? 1 : 0, SINK * FINE_STEP);
    if (p && isPost(p)) {
      // Beside a doorway, or at the corner of a house: he steps out past the edge to shoot.
      const dx = p.peek.x - p.x, dz = p.peek.z - p.z, ease = lean * lean * (3 - 2 * lean);
      if (dx || dz) side = dx * Math.cos(yaw) - dz * Math.sin(yaw) < 0 ? 1 : -1;
      x += dx * ease;
      z += dz * ease;
    } else if (p) {
      side = 1;
      // The fight treats cover as round. Bring him right up to the thing that is really standing there, and out past its edge to shoot.
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, size = bulk(p), ease = lean * lean * (3 - 2 * lean);
      const close = surface(size, dx, dz) + (p.tall ? HUG_TALL : HUG) - d, aside = (surface(size, dz, -dx) + PAST) * ease;
      x += (dx / d) * close + (dz / d) * aside;
      z += (dz / d) * close - (dx / d) * aside;
      // (A tree in a town may stand close to a house.)
      if (footing) ({ x, z } = footing.reach(now, { x, z }));
    }
    raw.push({ x, z, yaw, crouch, lean: lean * side, tuck, running, creep: !!a.creep });
  }
  // Rub off the corners of his path.
  const reach = 5;
  return raw.map((r, k) => {
    let x = 0, z = 0, n = 0;
    for (let j = -reach; j <= reach; j++) {
      const q = raw[Math.max(0, Math.min(raw.length - 1, k + j))], w = 1 + reach - Math.abs(j);
      x += q.x * w; z += q.z * w; n += w;
    }
    const eased = { x: x / n, z: z / n };
    return { ...r, ...(footing ? footing.reach(r, eased) : eased) };
  });
}

export class CoverStage {
  private tracks: [Placed[], Placed[]] = [[], []];
  private readonly step = FINE_STEP;
  /** Among houses: where the walls are. */
  private footing: Footing | null = null;

  constructor(private fight: DuelResult, private place: string) {
    const fr = fight.frames, pieces = fight.cover!;
    if (fight.town) this.footing = new Footing(layTown(fight.town, fight.seed));
    for (const who of [0, 1] as const) {
      this.tracks[who] = carry(fr.map((f) => f.men![who]), who ? -Math.PI / 2 : Math.PI / 2, pieces, (p) => this.bulk(p), this.footing);
    }
    if (!this.footing) this.giveRoom(pieces);
  }

  /** Two men with blades out don't fight round a tree trunk: move the pair together into the open beside it. */
  private giveRoom(pieces: Piece[]) {
    const [one, two] = this.tracks, n = one.length, wx: number[] = Array(n).fill(0), wz: number[] = Array(n).fill(0);
    // (Worked out from the end backwards, so they already come together on the side where they will fight.)
    for (let k = n - 1; k >= 0; k--) {
      const a = one[k], b = two[k], gap = Math.hypot(a.x - b.x, a.z - b.z), much = Math.max(0, Math.min(1, (4.6 - gap) / 1.6)), mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
      let x = mx + (wx[k + 1] ?? 0), z = mz + (wz[k + 1] ?? 0);
      if (much > 0) for (let i = 0; i < 6; i++) for (const p of pieces) {
        const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 0.01, need = p.r + ELBOWS;
        if (d < need) { x += (dx / d) * (need - d); z += (dz / d) * (need - d); }
      }
      wx[k] = much ? (x - mx) * much : 0;
      wz[k] = much ? (z - mz) * much : 0;
    }
    // They start drifting before they close, so nobody slides: spread the move over the time it takes to walk it.
    const most = DRIFT * this.step;
    for (const w of [wx, wz]) {
      for (let k = 1; k < n; k++) w[k] = towards(w[k - 1], w[k], most);
      for (let k = n - 2; k >= 0; k--) w[k] = towards(w[k + 1], w[k], most);
    }
    for (const track of this.tracks) track.forEach((m, k) => { m.x += wx[k]; m.z += wz[k]; });
  }

  /** What stands in a town is round, and as big as the fight says. */
  private bulk(p: Piece): Bulk {
    return this.footing ? { thick: p.r, wide: p.r, high: 1 } : bulkOf(p, this.place);
  }

  /** How much room there is round a spot: metres to the nearest cover or wall (at most 9). */
  room(x: number, z: number): number {
    return this.footing ? this.footing.room({ x, z }) : Math.min(9, ...this.fight.cover!.map((p) => Math.hypot(p.x - x, p.z - z) - p.r));
  }

  /** Is there room for two men to pace round each other? 1 = plenty, 0 = one of them has his back to a wall. (On open ground the cover is kept clear of them.) */
  elbows(a: { x: number; z: number }, b: { x: number; z: number }): number {
    return this.footing ? Math.max(0, Math.min(1, (Math.min(this.footing.room(a), this.footing.room(b)) - 0.4) / 0.9)) : 1;
  }

  /** The spot `m`, moved just clear of any cover it is inside. In a town he only gets as far as the walls allow, coming `from` where the fight has him. */
  outside(m: { x: number; z: number }, from: { x: number; z: number }): { x: number; z: number } {
    if (this.footing) return this.footing.reach(from, m);
    let { x, z } = m;
    for (const p of this.fight.cover!) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 0.01, need = surface(this.bulk(p), dx, dz) + CLEAR;
      if (d < need) { x = p.x + (dx / d) * need; z = p.z + (dz / d) * need; }
    }
    return { x, z };
  }

  /** Where he can put a foot down: not in a wall, nor on the far side of one. */
  foothold(body: { x: number; z: number }, foot: { x: number; z: number }): { x: number; z: number } {
    return this.footing ? this.footing.foothold(body, foot) : foot;
  }

  at(who: 0 | 1, t: number): Placed {
    const tr = this.tracks[who], f = Math.max(0, Math.min(tr.length - 1, t / this.step)), k = Math.floor(f), a = tr[k], b = tr[Math.min(tr.length - 1, k + 1)], u = f - k;
    const mix = (p: number, q: number) => p + (q - p) * u;
    return { x: mix(a.x, b.x), z: mix(a.z, b.z), yaw: mix(a.yaw, b.yaw), crouch: mix(a.crouch, b.crouch), lean: mix(a.lean, b.lean), tuck: mix(a.tuck, b.tuck), running: a.running, creep: a.creep };
  }
}
