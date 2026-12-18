/**
 * Seeded random numbers (mulberry32). Same seed in = same numbers out,
 * which is what lets us replay any fight exactly from its seed.
 */
export type Rng = () => number;

export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random number between min and max. */
export function between(rng: Rng, min: number, max: number): number {
  return min + (max - min) * rng();
}
