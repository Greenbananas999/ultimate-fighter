/** Cosmetic hills. They only change how the field looks; the sim treats the ground as flat. */
const HILLS = [
  { x: -420, z: 260, r: 140, h: 14 },
  { x: 380, z: -300, r: 170, h: 18 },
  { x: 520, z: 220, r: 110, h: 10 },
  { x: -560, z: -180, r: 130, h: 12 },
  { x: 60, z: 380, r: 120, h: 8 },
];

export function groundHeight(x: number, z: number): number {
  let h = 0;
  for (const hill of HILLS) {
    const d2 = ((x - hill.x) ** 2 + (z - hill.z) ** 2) / (hill.r * hill.r);
    h += hill.h * Math.exp(-d2 * 2);
  }
  return h;
}
