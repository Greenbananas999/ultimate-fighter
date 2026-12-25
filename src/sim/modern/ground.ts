/**
 * Norman farmland: small fields boxed in by hedgerows on earth banks, with gates, stone walls and ditches.
 * Knows what blocks sight, what stops bullets and where a squad can take cover.
 */
import { FIRE } from "../balance";
import { groundAt, type Field } from "../field";
import { between, makeRng } from "../rng";

/** "trench" is a dug fire trench, "wire" a belt of barbed wire: see trench.ts. */
export type LineStyle = "hedge" | "wall" | "ditch" | "trench" | "wire";
export interface CoverLine { style: LineStyle; ax: number; az: number; bx: number; bz: number }
export interface FireField { name: string; /** Woods and hills, in the same form as the older battlefields. */ base: Field; lines: CoverLine[]; /** Half its width and depth. Left out = the size for a single company. */ half?: { width: number; depth: number }; /** Goes up when a hedge is broken, so worked-out routes are looked at again. */ version?: number; /** Clouds from smoke bombs, while they last. */ smoke?: (Spot & { until: number })[];
  /** Shell holes, which give a man cover where there is nothing else. */
  craters?: (Spot & { r: number })[];
  /** Clouds of gas, while they last: see gas.ts. */
  gas?: Cloud[];
  /** Which way the wind carries gas and smoke, in metres a second. */
  wind?: { x: number; z: number } }
/** A cloud of gas: where it is now, how wide, how thick (1 = fresh) and when it is gone. */
export interface Cloud { x: number; z: number; r: number; thick: number; until: number }
/** A man standing in one of these is as sheltered as if he were dug in. */
export const SUNKEN: LineStyle[] = ["ditch", "trench"];
export const sizeOf = (f: FireField) => f.half ?? { width: FIRE.HALF_WIDTH, depth: FIRE.HALF_DEPTH };

export interface Spot { x: number; z: number }
const PLACES = ["Le Mesnil", "La Haye", "Les Forges", "Saint-Clair", "Le Carillon", "La Ferme Blanche"];

/** Cut a gate out of a line so carts (and squads) can get through. */
function withGate(l: CoverLine, at: number, width: number): CoverLine[] {
  const len = Math.hypot(l.bx - l.ax, l.bz - l.az), a = (at * len - width / 2) / len, b = (at * len + width / 2) / len;
  const p = (t: number) => ({ x: l.ax + (l.bx - l.ax) * t, z: l.az + (l.bz - l.az) * t });
  return [{ ...l, bx: p(a).x, bz: p(a).z }, { ...l, ax: p(b).x, az: p(b).z }];
}

/** `big` = room for two battalions. */
export function makeBocage(seed: number, big = false): FireField {
  const rng = makeRng(seed ^ 0x2f6e2b1);
  const lines: CoverLine[] = [];
  const style = (): LineStyle => (rng() < 0.76 ? "hedge" : rng() < 0.6 ? "wall" : "ditch");
  // Rows run from left to right, parallel to the front. Each bends a little at every corner.
  const half = big ? { width: FIRE.BIG_HALF_WIDTH, depth: FIRE.BIG_HALF_DEPTH } : undefined, side = big ? FIRE.BIG_HALF_WIDTH + 60 : 330;
  const rows = [...(big ? [-390, -303] : []), -215, -130, -48, 48, 130, 215, ...(big ? [303, 390] : [])].map((z) => {
    const row: Spot[] = [];
    for (let x = -side; x <= side; x += between(rng, 85, 125)) row.push({ x, z: z + between(rng, -9, 9) });
    row.push({ x: side + 5, z: z + between(rng, -9, 9) });
    return row;
  });
  const zOn = (row: Spot[], x: number) => {
    const i = Math.max(1, row.findIndex((p) => p.x >= x)), a = row[i - 1], b = row[i];
    return a.z + ((b.z - a.z) * (x - a.x)) / (b.x - a.x);
  };
  for (const row of rows)
    for (let i = 1; i < row.length; i++) {
      const a = row[i - 1], b = row[i], l = { style: style(), ax: a.x, az: a.z, bx: b.x, bz: b.z };
      lines.push(...(rng() < 0.6 ? withGate(l, between(rng, 0.25, 0.75), 6) : [l]));
    }
  // Side hedges join one row to the next and hide anyone moving up beside them.
  for (let r = 1; r < rows.length; r++)
    for (let x = 70 - side + between(rng, 0, 60); x < side - 30; x += between(rng, 95, 150)) {
      if (rng() < 0.1) continue;
      const l = { style: rng() < 0.88 ? ("hedge" as const) : ("wall" as const), ax: x, az: zOn(rows[r - 1], x), bx: x + between(rng, -8, 8), bz: 0 };
      l.bz = zOn(rows[r], l.bx);
      lines.push(...(rng() < 0.45 ? withGate(l, between(rng, 0.3, 0.7), 5) : [l]));
    }
  const place = PLACES[Math.floor(rng() * PLACES.length)];
  const reach = big ? 380 : 190;
  const features: Field["features"] = rng() < 0.6 ? [{ kind: "wood", name: "the orchard", x: between(rng, -reach, reach), z: between(rng, -15, 15), r: between(rng, 24, 38) }] : [];
  return { name: `Hedgerows near ${place}`, base: { name: place, features }, lines, ...(half && { half }) };
}

/** Where along a→b does it cross this line? Returns the share of the way, or -1. */
function crossing(l: CoverLine, ax: number, az: number, bx: number, bz: number): number {
  const rx = bx - ax, rz = bz - az, sx = l.bx - l.ax, sz = l.bz - l.az;
  const d = rx * sz - rz * sx;
  if (d === 0) return -1;
  const t = ((l.ax - ax) * sz - (l.az - az) * sx) / d;
  if (t < 0 || t > 1) return -1;
  const u = ((l.ax - ax) * rz - (l.az - az) * rx) / d;
  return u >= 0 && u <= 1 ? t : -1;
}

/** Each line with the box it fits in, worked out once, because sight lines are checked millions of times. */
interface Boxed { l: CoverLine; x0: number; x1: number; z0: number; z1: number; ditch: boolean }
const boxes = new WeakMap<FireField, { version: number; list: Boxed[] }>();
function boxed(f: FireField): Boxed[] {
  const version = f.version ?? 0, old = boxes.get(f);
  if (old && old.version === version) return old.list;
  const list = f.lines.map((l) => ({ l, x0: Math.min(l.ax, l.bx), x1: Math.max(l.ax, l.bx), z0: Math.min(l.az, l.bz), z1: Math.max(l.az, l.bz), ditch: SUNKEN.includes(l.style) }));
  boxes.set(f, { version, list });
  return list;
}

/** Can a man at a see a man at b, and what is the man at b hidden behind? */
export function sight(f: FireField, ax: number, az: number, bx: number, bz: number): { clear: boolean; cover: LineStyle | "wood" | null } {
  const len = Math.hypot(bx - ax, bz - az), reach = FIRE.COVER_REACH;
  let cover: LineStyle | "wood" | null = null;
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
  for (const { l, x0: lx0, x1: lx1, z0: lz0, z1: lz1, ditch } of boxed(f)) {
    // Down in a ditch or a trench you are covered from every side, unless the shooter is looking along it.
    if (ditch && bx > lx0 - 2 && bx < lx1 + 2 && bz > lz0 - 2 && bz < lz1 + 2 && inDitch(l, bx, bz) && !inDitch(l, ax, az)) cover = l.style;
    if (lx1 < x0 || lx0 > x1 || lz1 < z0 || lz0 > z1) continue;
    const t = crossing(l, ax, az, bx, bz);
    if (t < 0) continue;
    const toB = (1 - t) * len;
    // Wire is no shelter at all: a man lying in it is in the open.
    if (l.style === "wire") continue;
    if (toB <= reach) cover = cover === "hedge" || cover === "trench" ? cover : l.style;
    else if (l.style === "hedge" && t * len > reach) return { clear: false, cover: null };
  }
  // A shell hole is the only cover there is in the middle of no man's land.
  if (!cover && f.craters?.some((c) => (c.x - bx) ** 2 + (c.z - bz) ** 2 < c.r * c.r)) cover = "ditch";
  if (f.smoke?.length && len > 8 && smoked(f, ax, az, bx, bz)) return { clear: false, cover: null };
  if (f.gas?.length && len > 8 && f.gas.some((c) => thickEnough(c) && crosses(c, ax, az, bx, bz))) return { clear: false, cover: null };
  for (const w of f.base.features) {
    if (w.kind !== "wood") continue;
    // Length of the line that lies inside the trees.
    const dx = (bx - ax) / (len || 1), dz = (bz - az) / (len || 1), along = (w.x - ax) * dx + (w.z - az) * dz;
    const off2 = (w.x - ax) ** 2 + (w.z - az) ** 2 - along * along;
    if (off2 >= w.r * w.r) continue;
    const half = Math.sqrt(w.r * w.r - off2), inside = Math.min(len, along + half) - Math.max(0, along - half);
    if (inside > 38) return { clear: false, cover: null };
    if (!cover && groundAt(f.base, bx, bz) === "wood") cover = "wood";
  }
  return { clear: true, cover };
}

/** Does the line from a to b pass through a cloud of smoke? */
export function smoked(f: FireField, ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax, dz = bz - az, long = dx * dx + dz * dz || 1;
  return !!f.smoke?.some((c) => {
    const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / long));
    return (ax + dx * t - c.x) ** 2 + (az + dz * t - c.z) ** 2 < FIRE.SMOKE_RADIUS ** 2;
  });
}

/** A cloud thick enough to hide what is behind it. */
const thickEnough = (c: Cloud) => c.thick > 0.35;
/** Does the line from a to b pass through this cloud? */
function crosses(c: Cloud, ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax, dz = bz - az, long = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / long));
  return (ax + dx * t - c.x) ** 2 + (az + dz * t - c.z) ** 2 < c.r * c.r;
}

/** A parking place clear of the hedges at the sides of a field (and of every hedge, if `all`). */
export function clearOfHedges(f: FireField, p: Spot, all: boolean): Spot {
  let { x, z } = p;
  for (const l of f.lines) {
    if (l.style === "ditch" || (!all && Math.abs(l.bx - l.ax) > Math.abs(l.bz - l.az))) continue;
    const n = nearestOn(l, x, z), d = Math.hypot(x - n.x, z - n.z);
    if (d < FIRE.PARK_CLEAR && d > 0.01) (x += ((x - n.x) / d) * (FIRE.PARK_CLEAR - d)), (z += ((z - n.z) / d) * (FIRE.PARK_CLEAR - d));
  }
  return { x, z };
}

/** Break a gap in whatever line lies between a and b. The field changes for good. */
export function breakThrough(f: FireField, a: Spot, b: Spot, width: number): Spot | null {
  const i = f.lines.findIndex((l) => !SUNKEN.includes(l.style) && crossing(l, a.x, a.z, b.x, b.z) >= 0);
  if (i < 0) return null;
  const l = f.lines[i], len = Math.hypot(l.bx - l.ax, l.bz - l.az), t = crossing(l, a.x, a.z, b.x, b.z), at = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  const along = Math.hypot(at.x - l.ax, at.z - l.az);
  const [p, q] = withGate(l, along / len, width);
  f.version = (f.version ?? 0) + 1;
  f.lines.splice(i, 1, ...(along > width / 2 + 0.5 ? [p] : []), ...(len - along > width / 2 + 0.5 ? [q] : []));
  return at;
}

/** The line a man bumps into on his next step, if any. */
export function barrier(f: FireField, ax: number, az: number, bx: number, bz: number): LineStyle | null {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
  for (const { l, x0: lx0, x1: lx1, z0: lz0, z1: lz1 } of boxed(f)) {
    if (lx1 < x0 || lx0 > x1 || lz1 < z0 || lz0 > z1) continue;
    if (crossing(l, ax, az, bx, bz) >= 0) return l.style;
  }
  return null;
}

/**
 * Places for `n` men around `at`, facing `toward`. If there is a hedge, wall or ditch within `reach` lying
 * across their front they line it; otherwise they spread out in a loose line in the open.
 */
export function takeCover(f: FireField, at: Spot, toward: Spot, n: number, reach: number, spacing = FIRE.SPACING): { spots: Spot[]; covered: boolean } {
  const len = Math.hypot(toward.x - at.x, toward.z - at.z) || 1, dx = (toward.x - at.x) / len, dz = (toward.z - at.z) / len;
  let best: { x: number; z: number; d: number } | null = null;
  const facing = f.lines.filter((l) => {
    if (l.style === "wire") return false;
    const ll = Math.hypot(l.bx - l.ax, l.bz - l.az) || 1;
    return Math.abs(((l.bx - l.ax) * dx + (l.bz - l.az) * dz) / ll) < 0.6;
  });
  // A trench is worth walking a long way for, and men stand in it rather than behind it.
  const trench = pickTrench(f, at, reach * FIRE.TRENCH_PULL);
  if (trench) return { spots: alongLine(trench.l, trench.p, n, FIRE.TRENCH_SPACING), covered: true };
  for (const l of facing) {
    const p = nearestOn(l, at.x, at.z), d = Math.hypot(p.x - at.x, p.z - at.z);
    if (d <= reach && (!best || d < best.d)) best = { ...p, d };
  }
  const spots: Spot[] = [];
  if (!best) {
    // A ditch leading towards the enemy: file into it, one behind the other.
    const along = f.lines.filter((l) => l.style === "ditch").map((l) => ({ l, p: nearestOn(l, at.x, at.z) })).find(({ p }) => Math.hypot(p.x - at.x, p.z - at.z) < reach);
    if (along) return { spots: alongLine(along.l, along.p, n, 2.5), covered: true };
  }
  const mid = best ?? at;
  let hidden = 0;
  for (let k = 0; k < n; k++) {
    const off = (k - (n - 1) / 2) * spacing;
    let x = mid.x - dz * off, z = mid.z + dx * off, on = false;
    if (best) {
      let near = 7;
      for (const l of facing) {
        const p = nearestOn(l, x, z), d = Math.hypot(p.x - x, p.z - z);
        if (d < near) [near, x, z, on] = [d, p.x, p.z, true];
      }
    }
    // Lie just behind the bank, on our own side of it.
    if (on) hidden++;
    spots.push(on ? { x: x - dx * 1.3, z: z - dz * 1.3 } : { x: x - dx * 1.3 * (k % 2), z: z - dz * 1.3 * (k % 2) });
  }
  return { spots, covered: hidden > n / 2 };
}
function inDitch(l: CoverLine, x: number, z: number): boolean {
  const p = nearestOn(l, x, z);
  return Math.hypot(p.x - x, p.z - z) < 1.6;
}
function nearestOn(l: CoverLine, x: number, z: number): Spot {
  const dx = l.bx - l.ax, dz = l.bz - l.az, t = Math.max(0, Math.min(1, ((x - l.ax) * dx + (z - l.az) * dz) / (dx * dx + dz * dz || 1)));
  return { x: l.ax + dx * t, z: l.az + dz * t };
}

/** The next hedge, wall or ditch on the way from a to b that is at least `min` ahead and leaves `gap` to b. */
export function nextCover(f: FireField, a: Spot, b: Spot, min: number, gap: number): Spot | null {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  let best = Infinity;
  for (const l of f.lines) {
    const t = crossing(l, a.x, a.z, b.x, b.z);
    if (t >= 0 && t * len >= min && (1 - t) * len >= gap && t * len < best) best = t * len;
  }
  return best === Infinity ? null : { x: a.x + ((b.x - a.x) * best) / len, z: a.z + ((b.z - a.z) * best) / len };
}
