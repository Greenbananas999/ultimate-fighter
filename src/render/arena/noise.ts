/** Soft random bumps that repeat without a seam: used for uneven ground, craggy stone, flames and mist. */
import * as THREE from "three";
import { seeded } from "../battleWorld";

const N = 128;
/** Three independent layers, values 0-1. */
const layers = [11, 23, 37].map((seed) => {
  const out = new Float32Array(N * N), smooth = (t: number) => t * t * (3 - 2 * t);
  for (let cells = 4, power = 0.5; cells <= 32; cells *= 2, power /= 2) {
    const rand = seeded(seed * 7919 + cells), grid = Array.from({ length: cells * cells }, rand);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = (x / N) * cells, gy = (y / N) * cells, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = smooth(gx - x0), fy = smooth(gy - y0);
      const g = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)];
      out[y * N + x] += power * ((g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy);
    }
  }
  let low = 1, high = 0;
  for (const v of out) (low = Math.min(low, v)), (high = Math.max(high, v));
  return out.map((v) => (v - low) / (high - low));
});

/** One layer at a spot; the pattern repeats every 1 unit. */
export function noise(x: number, y: number, layer = 0): number {
  const gx = (x - Math.floor(x)) * N, gy = (y - Math.floor(y)) * N, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0, l = layers[layer];
  const g = (i: number, j: number) => l[(j % N) * N + (i % N)];
  return (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy;
}
/** Bumps in all three directions at once (about -1 to 1), for pushing the points of a stone about. */
export const noise3 = (x: number, y: number, z: number, layer = 0) => (noise(x + z * 0.31, y + 0.17, layer) + noise(y + 0.53 + x * 0.27, z, layer) + noise(z + 0.71 + y * 0.23, x, layer)) * 1.2 - 1.8;

/** The three layers as red, green and blue, for the graphics card. */
export function noiseTexture(): THREE.DataTexture {
  const data = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) data.set([layers[0][i] * 255, layers[1][i] * 255, layers[2][i] * 255, 255], i * 4);
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
