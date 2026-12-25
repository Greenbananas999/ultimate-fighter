/**
 * The run: how the legs, the body and the arms go when a man runs for cover upright and as fast as he can.
 * (Fighters who sneak keep low instead; `creepFoot`.) Pure numbers, no 3D objects.
 */
import type { Pose } from "./duelFigure";
import type { Hold } from "./duelPose";

/** Metres covered in one full stride (a step with each foot) at a speed in metres a second. */
export const strideLength = (speed: number) => 1 + 0.46 * speed;
/** The share of a stride each foot spends on the ground. Less than half, so between steps both feet are in the air. */
export const RUN_GROUND = 0.26;
/** The same for a creeping man. */
export const CREEP_GROUND = 0.42;
/** The leg in the drawings below fits a stride this long; longer and shorter ones are stretched to match. */
const DRAWN = 3;

/** One foot: [share of the stride, metres ahead of the hips, height of the ankle above standing, how far the toes point down]. */
type Key = [number, number, number, number];
const LEG: Key[] = [
  [0, 0.28, 0, -0.08], // lands just ahead of him
  [0.13, -0.12, 0, 0.02],
  [RUN_GROUND, -0.5, 0.14, 0.75], // drives off the toes behind him
  [0.46, -0.42, 0.46, 1.35], // the heel kicks up
  [0.64, 0.06, 0.4, 0.6], // the knee comes through high
  [0.84, 0.46, 0.2, -0.12], // and the foot reaches out
  [1, 0.28, 0, -0.08],
];

/** Where a foot is at a point of its stride (0 = it lands). */
export function runFoot(phase: number, long: number): { ahead: number; up: number; toe: number } {
  const n = LEG.length - 1, at = (i: number): Key => (i < 0 ? [LEG[n - 1][0] - 1, ...LEG[n - 1].slice(1)] : i > n ? [LEG[1][0] + 1, ...LEG[1].slice(1)] : LEG[i]) as Key;
  let i = 0;
  while (i < n - 1 && LEG[i + 1][0] <= phase) i++;
  const [k0, k1, k2, k3] = [at(i - 1), at(i), at(i + 1), at(i + 2)], span = k2[0] - k1[0], u = (phase - k1[0]) / span;
  // A smooth curve through the drawings (straight along the ground, so the foot doesn't slide).
  const on = (c: 1 | 2 | 3) => {
    if (phase < RUN_GROUND && c === 1) return LEG[0][1] + ((LEG[2][1] - LEG[0][1]) * phase) / RUN_GROUND;
    const m1 = ((k2[c] - k0[c]) / (k2[0] - k0[0])) * span, m2 = ((k3[c] - k1[c]) / (k3[0] - k1[0])) * span, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * k1[c] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * k2[c] + (u3 - u2) * m2;
  };
  return { ahead: on(1) * (long / DRAWN), up: Math.max(0, on(2)) * Math.min(1, 0.4 + (0.6 * long) / DRAWN), toe: on(3) };
}

/** The same for a man creeping along bent double: short steps, one foot always on the ground. */
export function creepFoot(phase: number, long: number): { ahead: number; up: number; toe: number } {
  const ground = CREEP_GROUND, half = (ground * long) / 2, u = Math.max(0, (phase - ground) / (1 - ground));
  return {
    ahead: 0.08 + (phase < ground ? half - (phase / ground) * 2 * half : half * (2 * u * u * (3 - 2 * u) - 1)),
    up: 0.34 * Math.sin(Math.PI * Math.pow(u, 0.7)),
    toe: phase < ground ? Math.max(0, phase / ground - 0.6) * 1.2 : 0.5 + 0.6 * Math.sin(Math.PI * u) - u * 0.8,
  };
}

/** The body and arms at a point of the stride (0 = the left foot lands). */
export function runPose(guard: Pose, phase: number, hold: Hold, shield: boolean, longGun: boolean, bow: boolean): Partial<Pose> {
  // The right arm goes with the left leg, and he is highest while both feet are off the ground.
  const beat = Math.cos((phase - 0.06) * 2 * Math.PI), rise = Math.cos((phase - 0.38) * 4 * Math.PI);
  const body: Partial<Pose> = { hipsY: 0.9 + 0.035 * rise, hipsZ: 0, hipsX: 0, turn: 0, lean: 0.24, bend: -0.03 * beat, twist: 0.26 * beat, headPitch: 0.02, headYaw: 0, aim: 0, shieldTilt: 0, shieldTurn: 0 };
  // Both hands on a long gun, a shaft or a big sword: they stay on it, and the shoulders do the work.
  if (longGun) return { ...body, twist: 0.16 * beat };
  if (hold === "pole") return { ...body, twist: -0.4 + 0.12 * beat, turn: -0.1, blade: guard.blade + 0.05 * beat };
  if (hold === "two") return { ...body, twist: -0.1 + 0.14 * beat, rRaise: guard.rRaise + 0.12 * beat, blade: guard.blade - 0.12 * beat };
  // (A bow hangs upright from the left hand, so that arm swings only a little.)
  const left: Partial<Pose> = bow ? { lRaise: 0.3 - 0.2 * beat, lOut: 0.25, lSweep: 0, lElbow: 0.95 } : shield ? { lRaise: 0.45 - 0.22 * beat, lOut: 0.18, lSweep: 0.2, lElbow: 1.4 } : { lRaise: 0.02 - 0.72 * beat, lOut: 0.2, lSweep: 0.12, lElbow: 1.5 - 0.15 * beat };
  // A spear or javelin is carried level at his side.
  if (hold === "over") return { ...body, ...left, rRaise: -0.05 + 0.3 * beat, rOut: 0.24, rSweep: 0, rElbow: 0.55, blade: 1.55 };
  const pump = 0.05 + 0.6 * beat;
  return { ...body, ...left, rRaise: pump, rOut: 0.22, rSweep: 0.1, rElbow: 1.45, blade: 1.0 - 0.55 * beat };
}
