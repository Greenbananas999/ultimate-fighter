/** Hills on a firefight map: shaded areas that get brighter with height, worked out from the ground itself, so hills that run together show as one ridge. */
import { heightAt, type Field } from "../../sim/field";

/** Metres above the plain where each shade begins. */
const LEVELS = [2.5, 6, 10, 15, 20, 26], STEP = 10;
/** The map can show a little more than the field, so the shading goes on past its edge. */
const EDGE = 80;

export function hillsOnMap(field: Field, half: { width: number; depth: number }): string {
  if (!field.features.some((f) => f.kind === "hill")) return "";
  const cols = Math.ceil(((half.width + EDGE) * 2) / STEP) + 1, rows = Math.ceil(((half.depth + EDGE) * 2) / STEP) + 1, x0 = -half.width - EDGE, z0 = -half.depth - EDGE;
  // The outermost ring counts as flat, so that every outline closes outside the map.
  const h = Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => (i && j && i < cols - 1 && j < rows - 1 ? heightAt(field, x0 + i * STEP, z0 + j * STEP) : -1)));
  return LEVELS.map((level) => {
    const d = outlines(h, level).map((loop) => `M${loop.map(([i, j]) => `${(z0 + j * STEP).toFixed(1)} ${(-(x0 + i * STEP)).toFixed(1)}`).join("L")}Z`).join("");
    return d && `<path class="f-hill" d="${d}"/>`;
  }).join("");
}

/** Closed loops around everything higher than `level`, in grid squares. */
function outlines(h: number[][], level: number): [number, number][][] {
  // Every edge of the grid that an outline crosses knows the next edge it goes to.
  const next = new Map<string, string>(), at = new Map<string, [number, number]>();
  const up = (i: number, j: number) => h[j][i] >= level;
  for (let j = 0; j + 1 < h.length; j++)
    for (let i = 0; i + 1 < h[0].length; i++) {
      const corner = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], ins: string[] = [], outs: string[] = [];
      corner.forEach(([ai, aj], k) => {
        const [bi, bj] = corner[(k + 1) % 4];
        if (up(ai, aj) === up(bi, bj)) return;
        const key = `${Math.min(ai, bi)},${Math.min(aj, bj)},${ai === bi}`, t = (level - h[aj][ai]) / (h[bj][bi] - h[aj][ai]);
        at.set(key, [ai + (bi - ai) * t, aj + (bj - aj) * t]);
        (up(ai, aj) ? outs : ins).push(key);
      });
      // Walking round the square, going down leads to the next way up.
      outs.forEach((key, k) => next.set(key, ins[k]));
    }
  const loops: [number, number][][] = [];
  for (const start of [...next.keys()]) {
    const loop: [number, number][] = [];
    for (let key: string | undefined = start; key !== undefined && next.has(key); ) {
      loop.push(at.get(key)!);
      const to: string = next.get(key)!;
      next.delete(key);
      key = to;
    }
    if (loop.length > 2) loops.push(loop);
  }
  return loops;
}
