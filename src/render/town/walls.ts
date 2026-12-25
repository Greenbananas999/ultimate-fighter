/** Walls: a sheet of squares with some left out for doors, windows and shell holes, given a front, a back and edges. */
import { noise3 } from "../arena/noise";
import type { Opening } from "../../sim/town/plan";
import { HEAD, LOW, SILL, THICK, type Skin } from "./look";
import type { P3, Piles } from "./pile";

export interface WallJob {
  /** From where to where along the wall (metres from its middle), and how high. */
  from: number;
  to: number;
  high: number;
  openings: Opening[];
  /** Windows of the floor above, as places along the wall. */
  upper?: number[];
  outside: Skin;
  inside: Skin;
  core: Skin;
  /** Height of the wall at a place, where it has been knocked down. */
  top?: (x: number) => number;
  /** Sloping top under the end of a roof: how high the wall is at a place. */
  peak?: (x: number) => number;
  /** How wavy the old plaster is (metres). */
  wavy: number;
  /** Shifts the pictures and the waves, so no two walls are alike. */
  seed: number;
}

const UPPER: [number, number] = [3.55, 4.85], UPPER_WIDE = 1;

/** Places to cut the sheet: at every edge given, and often enough in between. */
function cuts(from: number, to: number, edges: number[], most: number): number[] {
  const at = [...new Set([from, to, ...edges.filter((e) => e > from + 0.02 && e < to - 0.02)].map((e) => +e.toFixed(3)))].sort((a, b) => a - b), out = [at[0]];
  for (let i = 1; i < at.length; i++) {
    const n = Math.max(1, Math.ceil((at[i] - at[i - 1]) / most));
    for (let k = 1; k <= n; k++) out.push(at[i - 1] + ((at[i] - at[i - 1]) * k) / n);
  }
  return out;
}

/** Builds it in the frame of `piles.at`: x along the wall, y up, z towards the outside. */
export function buildWall(piles: Piles, job: WallJob): void {
  const { from, to, high, openings, upper = [], top, peak, seed } = job, broken = !!top || openings.some((o) => o.kind === "low" || o.kind === "gap");
  const xs = cuts(from, to, [...openings.flatMap((o) => [o.at - o.wide / 2, o.at + o.wide / 2]), ...upper.flatMap((u) => [u - UPPER_WIDE / 2, u + UPPER_WIDE / 2])], broken ? 0.32 : 0.55);
  const ys = cuts(0, high, [SILL, HEAD, LOW, ...(upper.length ? UPPER : [])], broken ? 0.32 : 0.55);
  const nx = xs.length - 1, ny = ys.length - 1, solid = new Uint8Array(nx * ny), torn = new Uint8Array(nx * ny);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2, k = j * nx + i, o = openings.find((p) => Math.abs(p.at - x) < p.wide / 2);
    let gone = false;
    if (o?.kind === "door") gone = y < HEAD;
    else if (o?.kind === "window") gone = y > SILL && y < HEAD;
    if (!gone && upper.some((u) => Math.abs(u - x) < UPPER_WIDE / 2) && y > UPPER[0] && y < UPPER[1]) gone = true;
    const hit = (o?.kind === "low" && y > LOW && y < 2.7) || (o?.kind === "gap" && y < 2.5) || (!!top && y > top(x));
    solid[k] = gone || hit ? 0 : 1;
    torn[k] = hit && !gone ? 1 : 0;
  }
  const has = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && solid[j * nx + i] === 1;
  const ragged = (i: number, j: number) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => i + a >= 0 && j + b >= 0 && i + a < nx && j + b < ny && torn[(j + b) * nx + i + a]);
  const T = THICK / 2;
  /** A corner of the sheet on one of its faces. Broken edges are ragged, old plaster is wavy. */
  const point = (i: number, j: number, z: number): P3 => {
    let x = xs[i], y = ys[j], out = z * T;
    if (peak && j === ny) y = Math.max(high, peak(x));
    if (j > 0 && i > 0 && i < nx && ragged(i, j)) {
      x += noise3(i * 0.37 + seed * 0.13, j * 0.29, z * 0.05, 0) * 0.17;
      y += noise3(j * 0.31, i * 0.41 + seed * 0.17, z * 0.05, 1) * 0.2;
      out += noise3(i * 0.33, j * 0.43, seed * 0.11, 2) * 0.05;
    } else out += noise3(x * 0.11 + seed * 0.07, y * 0.13, seed * 0.03, 1) * job.wavy;
    return [x, y, out];
  };
  const shift = (seed * 0.37) % 1;
  const lay = (skin: Skin, p: P3): [number, number] => [p[0] / skin.tile + shift, p[1] / skin.tile];
  /** Splashed with mud at the foot, streaked under the sills, blackened round the holes. */
  const dirt = (x: number, y: number, i: number, j: number) => {
    let s = 0.62 + 0.38 * Math.min(1, y / 0.7 + noise3(x * 0.2, seed * 0.1, 0, 2) * 0.25);
    if (broken && ragged(i, j)) s *= 0.72;
    return Math.max(0.35, s + noise3(x * 0.09 + seed, y * 0.1, 0, 0) * 0.1);
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    if (!has(i, j)) continue;
    const a = point(i, j, 1), b = point(i + 1, j, 1), c = point(i + 1, j + 1, 1), d = point(i, j + 1, 1), e = point(i, j, -1), f = point(i + 1, j, -1), g = point(i + 1, j + 1, -1), h = point(i, j + 1, -1);
    const shade = [dirt(xs[i], ys[j], i, j), dirt(xs[i + 1], ys[j], i + 1, j), dirt(xs[i + 1], ys[j + 1], i + 1, j + 1), dirt(xs[i], ys[j + 1], i, j + 1)];
    piles.face(job.outside, [a, b, c, d], [a, b, c, d].map((p) => lay(job.outside, p)), shade);
    piles.face(job.inside, [f, e, h, g], [f, e, h, g].map((p) => lay(job.inside, p)), [shade[1], shade[0], shade[3], shade[2]]);
    // The edges: the reveals of doors and windows, and the broken ends.
    const edge = (skin: Skin, p: P3[], along: 0 | 1) => piles.face(skin, p, p.map((q) => [q[along] / skin.tile, q[2] / skin.tile + 0.3]), [0.85, 0.85, 0.85, 0.85]);
    const skin = (i2: number, j2: number) => (i2 >= 0 && j2 >= 0 && i2 < nx && j2 < ny && torn[j2 * nx + i2] ? job.core : job.outside);
    if (!has(i + 1, j)) edge(skin(i + 1, j), [b, f, g, c], 1);
    if (!has(i - 1, j)) edge(skin(i - 1, j), [e, a, d, h], 1);
    if (!has(i, j + 1)) edge(top || j === ny - 1 ? job.core : skin(i, j + 1), [d, c, g, h], 0);
    if (j > 0 && !has(i, j - 1)) edge(skin(i, j - 1), [e, f, b, a], 0);
  }
}
