/** Finding the way through a town: out by the door, round the corner, in at the back. */
import { gap, type Spot } from "../cover/ground";
import { onGround, SIDES, sideLength, sideOut, type Town } from "./plan";

/** The middle of a man keeps this far from the middle of a wall, and this far from the surface of a thing (metres). */
export const ROOM = 0.42;
const ROUND = 0.32;
/** He looks for a corner or doorway to make for within this distance (metres). */
const NEAR = 11;
/** The nearest few are enough. */
const ENOUGH = 12;

// (Thousands of these are worked out in every fight, so they avoid the slower Math.hypot and compare squares.)
/** The square of the distance from a spot to a line. */
function off(px: number, pz: number, a: Spot, b: Spot): number {
  const dx = b.x - a.x, dz = b.z - a.z, wx = px - a.x, wz = pz - a.z, u = (wx * dx + wz * dz) / (dx * dx + dz * dz || 1), v = u < 0 ? 0 : u > 1 ? 1 : u;
  const ex = wx - dx * v, ez = wz - dz * v;
  return ex * ex + ez * ez;
}
function crosses(a: Spot, b: Spot, c: Spot, d: Spot): boolean {
  const ux = b.x - a.x, uz = b.z - a.z, vx = d.x - c.x, vz = d.z - c.z, wx = c.x - a.x, wz = c.z - a.z, cross = ux * vz - uz * vx;
  if (cross < 1e-9 && cross > -1e-9) return false;
  const s = (wx * vz - wz * vx) / cross, t = (wx * uz - wz * ux) / cross;
  return s >= 0 && s <= 1 && t >= 0 && t <= 1;
}
/** Someone pressed up against a wall may still step away from it: the room he needs is never more than he already has (as a square). */
const needs = (room: number, has: number) => Math.min(room, Math.max(0, Math.sqrt(has) - 0.01)) ** 2;

export class Ways {
  /** Doorways, house corners and the like: the spots where a path can bend. */
  private nodes: Spot[] = [];
  /** Shortest distance between any two of them, and which one comes next on the way. */
  private far: Float32Array;
  private next: Int16Array;
  /** The corners of the box round each wall, to pass over most of them quickly. */
  private boxes: Float64Array;

  constructor(private town: Town) {
    this.boxes = Float64Array.from(town.walls.flatMap(({ a, b }) => [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z)]));
    for (const s of bends(town)) if (this.free(s)) this.nodes.push(s);
    const n = this.nodes.length, far = (this.far = new Float32Array(n * n).fill(Infinity)), next = (this.next = new Int16Array(n * n).fill(-1));
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
      const d = gap(this.nodes[i], this.nodes[j]);
      if (d > 26 || !this.clear(this.nodes[i], this.nodes[j])) continue;
      far[i * n + j] = far[j * n + i] = d;
      next[i * n + j] = j;
      next[j * n + i] = i;
    }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const ik = far[i * n + k];
      if (ik === Infinity) continue;
      for (let j = 0; j < n; j++) {
        const d = ik + far[k * n + j];
        if (d < far[i * n + j]) { far[i * n + j] = d; next[i * n + j] = next[i * n + k]; }
      }
    }
  }

  /** Can a man stand here? */
  free(p: Spot, room = ROOM - 0.02): boolean {
    const { walls, things } = this.town, k = this.boxes, { x, z } = p;
    for (let i = 0, j = 0; i < walls.length; i++, j += 4) {
      if (k[j] > x + room || k[j + 1] < x - room || k[j + 2] > z + room || k[j + 3] < z - room) continue;
      if (off(x, z, walls[i].a, walls[i].b) < room * room) return false;
    }
    return things.every((t) => gap(p, t) >= t.r + ROUND - 0.02);
  }
  /** The same spot, or if that is inside a wall or a thing (he only guesses where the enemy is), the one next to it on his own side. */
  beside(p: Spot, me: Spot): Spot {
    if (this.free(p, ROOM - 0.1)) return p;
    let best = p, near = Infinity;
    for (const r of [0.5, 0.9, 1.5]) {
      for (let i = 0; i < 8; i++) {
        const q = { x: p.x + Math.cos(i * 0.785) * r, z: p.z + Math.sin(i * 0.785) * r }, d = gap(q, me);
        if (d < near && this.free(q)) [best, near] = [q, d];
      }
      if (near < Infinity) break;
    }
    return best;
  }
  /** Can he walk straight from one spot to the other? */
  clear(a: Spot, b: Spot): boolean {
    const x0 = Math.min(a.x, b.x) - 0.5, x1 = Math.max(a.x, b.x) + 0.5, z0 = Math.min(a.z, b.z) - 0.5, z1 = Math.max(a.z, b.z) + 0.5, room = ROOM - 0.04;
    const { walls } = this.town, k = this.boxes;
    for (let i = 0, j = 0; i < walls.length; i++, j += 4) {
      if (k[j + 1] < x0 || k[j] > x1 || k[j + 3] < z0 || k[j + 2] > z1) continue;
      const c = walls[i].a, d = walls[i].b;
      if (crosses(a, b, c, d)) return false;
      const fromA = off(a.x, a.z, c, d), fromB = off(b.x, b.z, c, d), need = needs(room, Math.min(fromA, fromB));
      if (off(c.x, c.z, a, b) < need || off(d.x, d.z, a, b) < need) return false;
    }
    for (const t of this.town.things) {
      if (t.x + 1.5 < x0 || t.x - 1.5 > x1 || t.z + 1.5 < z0 || t.z - 1.5 > z1) continue;
      const fromA = (a.x - t.x) ** 2 + (a.z - t.z) ** 2, fromB = (b.x - t.x) ** 2 + (b.z - t.z) ** 2;
      if (off(t.x, t.z, a, b) < needs(t.r + ROUND - 0.04, Math.min(fromA, fromB))) return false;
    }
    return true;
  }

  /** The bends he can walk straight to from here, with how far each is. */
  private from(p: Spot): [number, number][] {
    const out: [number, number][] = [], close: [number, number][] = [];
    for (let i = 0; i < this.nodes.length; i++) {
      const s = this.nodes[i], d = (p.x - s.x) ** 2 + (p.z - s.z) ** 2;
      if (d < NEAR * NEAR) close.push([i, d]);
    }
    close.sort((x, y) => x[1] - y[1]);
    for (const [i, d] of close) {
      if (this.clear(p, this.nodes[i])) out.push([i, Math.sqrt(d)]);
      if (out.length === ENOUGH) break;
    }
    return out;
  }
  private gates = new WeakMap<Spot, [number, number][]>();
  /** The same for a spot that never moves: worked out once. */
  private fixed(p: Spot): [number, number][] {
    return this.gates.get(p) ?? this.gates.set(p, this.from(p)).get(p)!;
  }

  /** How far it is on foot from here to each of many fixed spots. */
  distances(a: Spot): (to: Spot) => number {
    const n = this.nodes.length, to = new Float32Array(n).fill(Infinity);
    for (const [i, d] of this.from(a)) for (let j = 0; j < n; j++) to[j] = Math.min(to[j], d + (i === j ? 0 : this.far[i * n + j]));
    return (b) => {
      let best = Infinity;
      for (const [j, d] of this.fixed(b)) best = Math.min(best, to[j] + d);
      // (Straight there, if that is much shorter than by way of any corner.)
      const d = gap(a, b);
      return best > d + 0.6 && this.clear(a, b) ? d : best;
    };
  }

  /** The way from one spot to another: where to turn, and how long it is. `still` = the goal is a fixed place. */
  route(a: Spot, b: Spot, still = false): { by: Spot[]; long: number } {
    if (this.clear(a, b)) return { by: [b], long: gap(a, b) };
    const n = this.nodes.length, out = still ? this.fixed(b) : this.from(b);
    let best = Infinity, i0 = -1, j0 = -1;
    for (const [i, di] of this.from(a)) for (const [j, dj] of out) {
      const d = di + (i === j ? 0 : this.far[i * n + j]) + dj;
      if (d < best) [best, i0, j0] = [d, i, j];
    }
    if (best === Infinity) return { by: [], long: Infinity };
    const by = [this.nodes[i0]];
    while (i0 !== j0) by.push(this.nodes[(i0 = this.next[i0 * n + j0])]);
    by.push(b);
    return { by, long: best };
  }
}

/** Everywhere a path may need to turn. */
function bends(town: Town): Spot[] {
  const out: Spot[] = [], k = ROOM + 0.08;
  for (const h of town.houses) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(onGround(h, sx * (h.wide / 2 + k), sz * (h.deep / 2 + k)));
    h.sides.forEach((openings, i) => {
      const { n, t } = SIDES[i], d = sideOut(h, i);
      for (const o of openings) if ((o.kind === "door" || o.kind === "gap") && Math.abs(o.at) < sideLength(h, i) / 2) for (const s of [-k, k]) out.push(onGround(h, n.x * (d + s) + t.x * o.at, n.z * (d + s) + t.z * o.at));
    });
    if (h.inner) for (const s of [-k, k]) out.push(onGround(h, h.inner.x + s, h.inner.door.at));
  }
  // The ends of yard walls: either side of a gate, and the corners.
  for (const { a, b } of town.fences) {
    const d = gap(a, b) || 1, x = (b.x - a.x) / d, z = (b.z - a.z) / d;
    for (const [p, s] of [[a, -1], [b, 1]] as const) for (const w of [-k, k]) out.push({ x: p.x + x * s * k + z * w, z: p.z + z * s * k - x * w }, { x: p.x - x * s * k + z * w, z: p.z - z * s * k - x * w });
  }
  for (const t of town.things) for (let i = 0; i < 6; i++) out.push({ x: t.x + Math.cos(i * 1.047 + 0.3) * (t.r + ROUND + 0.08), z: t.z + Math.sin(i * 1.047 + 0.3) * (t.r + ROUND + 0.08) });
  return out;
}
