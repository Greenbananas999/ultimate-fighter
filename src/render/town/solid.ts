/**
 * What stands in the way in a town, in three dimensions: walls with holes in them, roofs, and the things in the street.
 * Used for the soft daylight in the rooms, for where bullets strike, and to keep the camera out of the walls.
 */
import type { Vector3 } from "three";
import { onGround, SIDES, sideLength, sideOut, stretches, type Opening, type Town } from "../../sim/town/plan";
import { HEAD, lookOf, LOW, SILL, TALL } from "./look";

/** Solid parts of an upright strip: from and to, in metres above the ground. */
const SPANS: Record<"wall" | Opening["kind"], (high: number) => number[]> = {
  wall: (h) => [0, h],
  door: (h) => [HEAD, h],
  window: (h) => [0, SILL, HEAD, h],
  low: () => [0, LOW],
  gap: () => [],
};

/** Half the thickness of a wall (metres). */
const WALL = 0.13;

export class Solid {
  /** Eight numbers for each strip of wall: where it starts, how far it goes, and two solid spans. */
  private walls: number[] = [];
  private lids: { x: number; z: number; c: number; s: number; wide: number; deep: number; y: number }[] = [];
  private rooms: { x: number; z: number; c: number; s: number; wide: number; deep: number }[] = [];

  constructor(private town: Town) {
    for (const h of town.houses) {
      const look = lookOf(town.id, h), high = h.ruin > 0.55 ? Math.min(look.high, 3.1) : look.high;
      const add = (long: number, openings: Opening[], at: (k: number) => { x: number; z: number }) => {
        for (const [from, to, kind] of stretches(long, openings)) this.strip(at(from), at(to), SPANS[kind](high));
      };
      h.sides.forEach((o, i) => add(sideLength(h, i), o, (k) => onGround(h, SIDES[i].n.x * sideOut(h, i) + SIDES[i].t.x * k, SIDES[i].n.z * sideOut(h, i) + SIDES[i].t.z * k)));
      if (h.inner) add(h.deep, [h.inner.door], (k) => onGround(h, h.inner!.x, k));
      const y = look.ceiling || look.high, place = { x: h.x, z: h.z, c: Math.cos(h.turn), s: Math.sin(h.turn) };
      this.rooms.push({ ...place, wide: h.wide / 2, deep: h.deep / 2 });
      if (h.ruin <= 0.75) this.lids.push({ ...place, wide: h.wide / 2 + look.cover[1], deep: h.deep / 2 + look.cover[1], y });
    }
    for (const f of town.fences) this.strip(f.a, f.b, [0, f.tall ? TALL : LOW]);
  }
  private strip(a: { x: number; z: number }, b: { x: number; z: number }, [y0 = 0, y1 = 0, y2 = 0, y3 = 0]: number[]) {
    if (y1) this.walls.push(a.x, a.z, b.x - a.x, b.z - a.z, y0, y1, y2, y3);
  }

  /** How far along the way from one point to the other something solid is struck: 0 to 1, where 1 = nothing is. `things` counts carts, trees and so on as well. */
  hit(ax: number, ay: number, az: number, bx: number, by: number, bz: number, things = false): number {
    const dx = bx - ax, dy = by - ay, dz = bz - az, w = this.walls;
    let first = 1;
    for (let i = 0; i < w.length; i += 8) {
      const wx = w[i] - ax, wz = w[i + 1] - az, ex = w[i + 2], ez = w[i + 3], p = dx * wz - dz * wx, q = p + dx * ez - dz * ex;
      if (p > 0 === q > 0) continue;
      const u = (wx * ez - wz * ex) / (dx * ez - dz * ex);
      if (u <= 0 || u >= first) continue;
      const y = ay + dy * u;
      if ((y >= w[i + 4] && y < w[i + 5]) || (y >= w[i + 6] && y < w[i + 7])) first = u;
    }
    for (const l of this.lids) {
      if (ay > l.y === by > l.y) continue;
      const u = (l.y - ay) / dy, x = ax + dx * u - l.x, z = az + dz * u - l.z;
      if (u < first && u > 0 && Math.abs(x * l.c - z * l.s) < l.wide && Math.abs(x * l.s + z * l.c) < l.deep) first = u;
    }
    if (things) for (const t of this.town.things) {
      // An upright drum: where does the line enter it?
      const ox = ax - t.x, oz = az - t.z, a = dx * dx + dz * dz, b = ox * dx + oz * dz, c = ox * ox + oz * oz - t.r * t.r * 0.72, d = b * b - a * c;
      if (d <= 0) continue;
      const u = (-b - Math.sqrt(d)) / a, y = ay + dy * u;
      if (u > 0 && u < first && y < (t.tall ? 5 : LOW)) first = u;
    }
    if (things) for (const t of this.town.things) if (t.what === "tree") {
      // Its leaves: a big ball on top of the trunk.
      const ox = ax - t.x, oy = ay - 4.9, oz = az - t.z, a = dx * dx + dy * dy + dz * dz, b = ox * dx + oy * dy + oz * dz, d = b * b - a * (ox * ox + oy * oy + oz * oz - 6.8);
      if (d > 0 && -b + Math.sqrt(d) > 0) first = Math.max(0, Math.min(first, (-b - Math.sqrt(d)) / a));
    }
    return first;
  }
  /** Is this spot in a doorway, a window or right up against a wall: within `d` metres of the middle of one? */
  inWall(x: number, z: number, d: number): boolean {
    const w = this.walls;
    for (let i = 0; i < w.length; i += 8) {
      const ex = w[i + 2], ez = w[i + 3], px = x - w[i], pz = z - w[i + 1], u = Math.max(0, Math.min(1, (px * ex + pz * ez) / (ex * ex + ez * ez || 1)));
      if ((px - ex * u) ** 2 + (pz - ez * u) ** 2 < d * d) return true;
    }
    return false;
  }
  /** Push a ball out of any wall or thing it has gone into (`at` is its centre, `r` its radius). */
  keepOut(at: { x: number; y: number; z: number }, r: number) {
    const w = this.walls, need = r + WALL;
    for (let i = 0; i < w.length; i += 8) {
      if (!((at.y >= w[i + 4] && at.y < w[i + 5]) || (at.y >= w[i + 6] && at.y < w[i + 7]))) continue;
      const ex = w[i + 2], ez = w[i + 3], px = at.x - w[i], pz = at.z - w[i + 1], u = Math.max(0, Math.min(1, (px * ex + pz * ez) / (ex * ex + ez * ez || 1))), dx = px - ex * u, dz = pz - ez * u, d = Math.hypot(dx, dz);
      if (d < need && d > 1e-4) (at.x += (dx / d) * (need - d)), (at.z += (dz / d) * (need - d));
    }
    for (const t of this.town.things) {
      const dx = at.x - t.x, dz = at.z - t.z, d = Math.hypot(dx, dz) || 1e-3, far = t.r * 0.85 + r;
      if (d < far && at.y < (t.tall ? 5 : LOW)) (at.x = t.x + (dx / d) * far), (at.z = t.z + (dz / d) * far);
    }
  }
  between(a: Vector3, b: Vector3, things = false): number {
    return this.hit(a.x, a.y, a.z, b.x, b.y, b.z, things);
  }
  /** Is this spot inside a house (or within `more` metres of one)? */
  indoors(x: number, z: number, more = 0): boolean {
    return this.rooms.some((l) => Math.abs((x - l.x) * l.c - (z - l.z) * l.s) < l.wide + more && Math.abs((x - l.x) * l.s + (z - l.z) * l.c) < l.deep + more);
  }
}

/** Directions spread over the whole sky. */
const RAYS = Array.from({ length: 40 }, (_, i) => {
  const y = 1 - ((i + 0.5) / 40) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
});
/** How much light a wall or the ground throws back, and how much there is even in the darkest corner. */
const BOUNCE = 0.46, LEAST = 0.24, REACH = 13;

/** How much of the soft light from the sky reaches a spot that looks in the direction (nx, ny, nz): 0 to 1. */
export function daylight(solid: Solid, x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  let got = 0, all = 0;
  const ox = x + nx * 0.04, oy = Math.max(0.03, y + ny * 0.04), oz = z + nz * 0.04;
  for (const [dx, dy, dz] of RAYS) {
    const facing = dx * nx + dy * ny + dz * nz;
    if (facing <= 0.05) continue;
    all += facing;
    // Downwards it meets the ground, which is lit if the sky is open above it.
    const down = dy < 0 ? Math.min(REACH, oy / -dy) : REACH, u = solid.hit(ox, oy, oz, ox + dx * down, oy + dy * down, oz + dz * down);
    if (u === 1) got += dy < 0 ? facing * BOUNCE * 1.4 : facing;
    else got += facing * BOUNCE * 0.45 * Math.min(1, (u * down) / 3);
  }
  return LEAST + (1 - LEAST) * Math.min(1, (got / all) * 1.15);
}
