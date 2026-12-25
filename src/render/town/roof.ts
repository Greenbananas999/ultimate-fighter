/** Roofs: thatch, tiles with their rafters (and what a shell leaves of them), and flat roofs with a parapet. */
import { noise3 } from "../arena/noise";
import type { House } from "../../sim/town/plan";
import { THICK, type Look, type Skin } from "./look";
import type { P3, Piles } from "./pile";

/** `stands` says whether the wall under the front (1) or back (-1) eaves is still up at a place along it. */
export function buildRoof(piles: Piles, look: Look, h: House, beam: Skin, stands: (x: number, side: number) => boolean): void {
  if (!look.pitch) return flat(piles, look, h, beam);
  const [thick, over] = look.cover, slope = Math.hypot(1, look.pitch), run = h.deep / 2 + over, long = run * slope, ends = h.wide / 2 + over, step = look.roof.pic === "thatch" ? 0.4 : 0.45;
  const nx = Math.ceil((ends * 2) / step), ns = Math.ceil(long / step), a = h.seed * 0.01, soft = look.roof.pic === "thatch" ? 0.1 : 0.025;
  // Some of the tiles are gone from a house that has been shelled, then all of them, then the rafters.
  const bays = Math.round(h.wide / 0.85), apart = (h.wide - 0.3) / bays, first = -h.wide / 2 + 0.15;
  // (Rafters lean on each other, so they stand in pairs, and only where both walls are still up under them.)
  const pair = (k: number) => k >= 0 && k <= bays && [1, -1].every((side) => stands(first + k * apart, side));
  const rafter = (k: number) => pair(k) && (pair(k - 1) || pair(k + 1));
  const held = (i: number) => h.ruin < 0.3 || rafter(Math.max(0, Math.min(bays, Math.round((-ends + ((i + 0.5) * 2 * ends) / nx - first) / apart))));
  const there = (i: number, s: number, side: number) => i >= 0 && i < nx && s >= 0 && s < ns && held(i) && (h.ruin < 0.3 || noise3(i * 0.083 + a, s * 0.083, side * 0.7 + a, 0) > h.ruin * 2.6 - 1.75);
  const boards: Skin = { pic: "planks", tile: 1.5, tint: look.roof.pic === "thatch" ? "#a58a6b" : "#b09a80" };
  for (const side of [1, -1]) {
    /** A point of the roof: i along the ridge, s down the slope, and how high above the rafters. */
    const at = (i: number, s: number, up: number): P3 => {
      const x = -ends + (2 * ends * i) / nx, along = (long * s) / ns, bend = noise3(x * 0.1 + a, along * 0.12, side + a, 1) * soft * (up ? 1 : 0.3), out = along / slope, sag = -Math.sin((i / nx) * Math.PI) * 0.07 * (1 - s / ns);
      // (Thatch is rounded off at the eaves and heaped up along the ridge.)
      const lift = up * thick * (soft > 0.05 && (s === ns || i === 0 || i === nx) ? 0.72 : 1) + (up && soft > 0.05 && s === 0 ? 0.1 : 0);
      return [x, look.high + (run - over - out) * look.pitch + sag + (lift + bend) / slope + 0.02, side * (out + ((lift + bend) * look.pitch) / slope)];
    };
    const face = (skin: Skin, p: P3[], uv: [number, number][], shade: number) => (side > 0 ? piles.face(skin, p, uv, [shade, shade, shade, shade]) : piles.face(skin, [p[1], p[0], p[3], p[2]], [uv[1], uv[0], uv[3], uv[2]], [shade, shade, shade, shade]));
    for (let i = 0; i < nx; i++) for (let s = 0; s < ns; s++) {
      if (!there(i, s, side)) continue;
      const t = look.roof.tile, u0 = (i * 2 * ends) / nx / t, u1 = ((i + 1) * 2 * ends) / nx / t, v0 = 1 - (s * long) / ns / t, v1 = 1 - ((s + 1) * long) / ns / t, shade = 0.92 + noise3(i * 0.05, s * 0.07, a, 2) * 0.16;
      face(look.roof, [at(i, s + 1, 1), at(i + 1, s + 1, 1), at(i + 1, s, 1), at(i, s, 1)], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], shade);
      face(boards, [at(i + 1, s + 1, 0), at(i, s + 1, 0), at(i, s, 0), at(i + 1, s, 0)], [[u1 * 1.6, v1 * 1.6], [u0 * 1.6, v1 * 1.6], [u0 * 1.6, v0 * 1.6], [u1 * 1.6, v0 * 1.6]], 0.85);
      // Edges: the eaves, the ends, and round any hole.
      const lip = thick / t + 0.02;
      if (!there(i, s + 1, side)) face(look.roof, [at(i, s + 1, 0), at(i + 1, s + 1, 0), at(i + 1, s + 1, 1), at(i, s + 1, 1)], [[u0, v1 - lip], [u1, v1 - lip], [u1, v1], [u0, v1]], 0.8);
      if (!there(i - 1, s, side)) face(look.roof, [at(i, s, 0), at(i, s + 1, 0), at(i, s + 1, 1), at(i, s, 1)], [[v0, u0], [v1, u0], [v1, u0 + lip], [v0, u0 + lip]], 0.8);
      if (!there(i + 1, s, side)) face(look.roof, [at(i + 1, s + 1, 0), at(i + 1, s, 0), at(i + 1, s, 1), at(i + 1, s + 1, 1)], [[v1, u1], [v0, u1], [v0, u1 + lip], [v1, u1 + lip]], 0.8);
    }
    const angle = Math.atan(look.pitch);
    for (let k = 0; k <= bays; k++) {
      if (!rafter(k)) continue;
      const x = first + k * apart;
      piles.box(beam, [x, look.high + (h.deep / 4) * look.pitch - 0.07, (side * h.deep) / 4], [0.11, 0.14, (h.deep / 2) * slope + 0.1], [side * angle, 0, 0], 0.8, true);
    }
  }
  // The ridge beam, as far as there are rafters to carry it.
  for (let k = 0; k < bays; k++) if (rafter(k) && rafter(k + 1)) piles.box(beam, [first + (k + 0.5) * apart, look.high + (h.deep / 2) * look.pitch - 0.12, 0], [apart + 0.02, 0.18, 0.14], [0, 0, 0], 0.8, true);
  if (h.ruin < 0.3) {
    // Tie beams across the room, from wall to wall.
    if (!look.ceiling) for (const x of [-h.wide / 4, h.wide / 4]) piles.box(beam, [x, look.high - 0.02, 0], [0.18, 0.2, h.deep], [0, 0, 0], 0.8, true);
    if (look.roof.pic === "tiles") for (let x = -ends + 0.2; x < ends; x += 0.36) piles.box(look.roof, [x, look.high + (h.deep / 2) * look.pitch + 0.13, 0], [0.38, 0.1, 0.24], [0, 0, noise3(x, a, 0, 0) * 0.04], 0.85 + noise3(x * 0.7, a, 0, 1) * 0.2);
  }
  chimney(piles, look, h);
}

function chimney(piles: Piles, look: Look, h: House) {
  if (h.kind === "barn" || look.roof.pic === "thatch" || (h.ruin > 0.6 && h.seed % 3)) return;
  // (In a shelled house it stands on the floor above, by itself, and is shorter the worse it has been hit.)
  const hit = h.ruin >= 0.3, side = h.seed % 2 ? 1 : -1, foot = hit ? look.ceiling : look.high - 0.3, top = look.high + (h.deep / 2) * look.pitch + 0.75 - (hit ? h.ruin * 4 : 0), x = side * (h.wide / 2 - 0.45), skin = look.core;
  // (In short lengths, so the courses of brick lie flat.)
  const high = top - foot, n = Math.ceil(high / 0.6);
  for (let i = 0; i < n; i++) piles.box(skin, [x, foot + ((i + 0.5) * high) / n, 0], [0.62, high / n, 0.62], [0, 0, 0], 0.94 + ((i * 7) % 5) * 0.03);
  if (h.ruin > 0.45) return;
  piles.box(skin, [x, top + 0.04, 0], [0.76, 0.12, 0.76], [0, 0, 0], 0.85);
  for (const z of [-0.14, 0.14]) piles.box({ ...look.roof, pic: "tiles" }, [x, top + 0.24, z], [0.18, 0.32, 0.18], [0, 0, 0], 0.8);
}

/** A flat roof of beams and mud plaster. The walls go on up past it as a parapet. */
function flat(piles: Piles, look: Look, h: House, beam: Skin) {
  const w = h.wide / 2, d = h.deep / 2, y = look.ceiling + look.cover[0], n = 6;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x0 = -w + (2 * w * i) / n, x1 = -w + (2 * w * (i + 1)) / n, z0 = -d + (2 * d * j) / n, z1 = -d + (2 * d * (j + 1)) / n, c: P3[] = [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]];
    piles.face(look.roof, c, c.map(([x, , z]) => [x / look.roof.tile, z / look.roof.tile]));
  }
  // The ends of the roof beams stick out of the front wall.
  if (h.seed % 3) for (let x = -w + 0.6; x < w - 0.3; x += 0.8) piles.box(beam, [x, look.ceiling + 0.02, d + THICK / 2 + 0.12], [0.12, 0.12, 0.3], [0, 0, 0], 0.8, true);
}
