/**
 * The move library: stances, strikes, blocks, dodges, wounds and victory (deaths are in duelDeath).
 * Each move is a short list of key poses with times measured from the moment of impact
 * (negative = wind-up, positive = follow-through). Only the body parts a move changes are
 * listed; everything else stays in the fighter's guard. Pure numbers, no 3D objects.
 */
import { POSE_KEYS, type Pose } from "./duelFigure";
import { ARMS_UP, HIGH_GUARD, limbOf, LOW_GUARD, punchFor, punchMoves, type Punch } from "./duelFists";
import type { FightStyle, WeaponKind } from "./duelLook";

type Part = Partial<Pose>;
/** [seconds from impact, what changes]. */
export type Clip = [number, Part][];
/** Moves that begin with a jolt (he is struck, or his gun kicks): they start at full speed instead of gathering way. */
const JOLTS = new Set<Clip>();
/** How suddenly: the speed they start with, compared with the average speed to the first key pose. */
const JOLT = 0.8;

/*
 * Holding a weapon. A closed hand holds a handle roughly square to the forearm, never in line with it: the smallest
 * angle a wrist allows between forearm and blade is about 30 degrees, the most about 120. So the arm and the `blade`
 * number of each pose go together. `duelGrip` corrects what is slightly off, but a pose that asks for the impossible
 * comes out looking strained. The forearm points rRaise + rElbow - lean round from straight down; the blade points
 * 3.14 - blade round. Keep the second 0.6 to 1.6 bigger than the first (for a spear held overarm: 6.28 - blade).
 */
export const STAND: Pose = {
  hipsY: 0.93, hipsZ: 0, hipsX: 0, turn: 0, lean: 0, bend: 0, twist: 0, headPitch: 0, headYaw: 0,
  rRaise: 0.08, rSweep: 0, rOut: 0.16, rElbow: 0.3, lRaise: 0.1, lSweep: 0, lOut: 0.14, lElbow: 0.3, blade: 2.1, bladeRoll: 0, aim: 0, shieldTilt: 0, shieldTurn: 0, kick: 0, kickY: 0.15, kickZ: 0,
};
/** How a weapon is held: in one hand, over the shoulder in one hand, in both close together, or in both spread along a shaft. */
export type Hold = "one" | "over" | "two" | "pole";
export function holdOf(kind: WeaponKind, bothHands: boolean): Hold {
  if (kind === "javelin") return "over";
  if (kind === "spear") return bothHands ? "pole" : "over";
  if (!bothHands || kind === "longgun") return "one";
  return kind === "polearm" || kind === "bayonet" || kind === "butt" ? "pole" : "two";
}
const LONG: WeaponKind[] = ["spear", "polearm", "javelin"];

/** Waiting before the fight. A long shaft stands upright beside him. */
export function standPose(kind: WeaponKind): Pose {
  return LONG.includes(kind) ? { ...STAND, rRaise: 0.12, rOut: 0.32, rElbow: 1.35, blade: 0.06 } : STAND;
}

/** The ready stance for each kind of weapon. */
export function guardPose(kind: WeaponKind, shield: boolean, style: FightStyle, hold: Hold = "one"): Pose {
  // Shield side forward, elbow by the ribs, weapon up in front of the shoulder.
  let p: Pose = { ...STAND, hipsY: 0.84, lean: 0.14, twist: -0.4, rRaise: 0.3, rOut: 0.32, rElbow: 1.4, lRaise: 0.95, lOut: 0.05, lElbow: 1.35, blade: 0.6, aim: 0.6 };
  if (!shield) p = { ...p, twist: -0.2, lRaise: 0.7, lOut: 0.3, lElbow: 1.5 };
  if (hold === "two") p = { ...p, twist: -0.15, rRaise: 0.3, rOut: 0.2, rSweep: 0.45, rElbow: 1.25, blade: 0.75, aim: 0.9 }; // hilt in front of the belly
  if (kind === "spear" || (kind === "polearm" && !shield)) {
    p = shield
      ? { ...p, rRaise: 1.45, rOut: 0.85, rElbow: 1.75, blade: 1.75, aim: 0.85 } // overarm, point angled down at the enemy
      : { ...p, twist: -0.6, rRaise: -0.42, rOut: 0.3, rSweep: 0, rElbow: 1.45, blade: 1.42, aim: 0.9 }; // couched at the hip in both hands
  } else if (kind === "polearm") p = { ...p, rRaise: 0.1, rElbow: 1.3, blade: 0.95 };
  else if (kind === "shortspear") p = { ...p, rRaise: 0.15, rElbow: 1.15, blade: 1.2, aim: 0.85 };
  else if (kind === "greataxe") p = { ...p, twist: -0.3, rRaise: 0.4, rOut: 0.25, rSweep: 0.35, rElbow: 1.4, blade: 0.3, aim: 0.4 };
  else if (kind === "bow") p = { ...p, hipsY: 0.9, lean: 0.03, twist: -0.3, rRaise: 0.3, rElbow: 0.9, lRaise: 0.7, lOut: 0.1, lElbow: 0.5 };
  else if (kind === "javelin") p = { ...p, rRaise: 1.45, rOut: 0.75, rElbow: 1.85, blade: 1.35, aim: 0.85 };
  else if (kind === "longgun") p = { ...p, hipsY: 0.89, lean: 0.06, twist: -0.35, rRaise: -0.12, rOut: 0.22, rSweep: 0, rElbow: 1.35, blade: 0.75, bladeRoll: -0.45, aim: 0 }; // held ready across the body
  else if (kind === "bayonet" || kind === "butt") p = { ...p, twist: -0.62, rRaise: -0.5, rOut: 0.12, rSweep: 0, rElbow: 1.5, blade: 1.36, bladeRoll: -0.35, aim: kind === "butt" ? 0 : 0.85 }; // on guard: point at the enemy's chest
  else if (kind === "pistol") p = { ...p, hipsY: 0.88, twist: 0.1, rRaise: 0.35, rOut: 0.15, rElbow: 1.5, blade: 0.5, aim: 0, lRaise: 0.25, lOut: 0.35, lElbow: 0.7 };
  else if (kind === "fists") p = { ...p, hipsY: 0.85, aim: 0, ...(style === "agile" ? LOW_GUARD : HIGH_GUARD) };
  else if (kind === "saber" && !shield) p = { ...p, twist: -0.05, blade: 0.85 }; // point towards the enemy's eyes
  // Temperament shows in the stance.
  if (style === "wild") p = { ...p, hipsY: p.hipsY - 0.03, lean: p.lean + 0.1, rOut: p.rOut + 0.15 };
  if (style === "agile") p = { ...p, hipsY: p.hipsY - 0.05, lean: p.lean + 0.04 };
  return p;
}

/** Shield arm and shoulders of a man in a shield wall. */
export const WALL: Partial<Pose> = { lRaise: 1.2, lOut: -0.05, lElbow: 1.2, twist: -0.3, headPitch: 0.1 };

const SLASH: Clip = [
  [-0.4, {}],
  [-0.15, { rRaise: 1.75, rOut: 0.75, rSweep: 0, rElbow: 1.2, blade: -0.75, aim: 0, twist: -0.8, lean: -0.08, hipsY: 0.88, hipsZ: -0.06 }],
  [0, { rRaise: 1.12, rOut: -0.05, rSweep: 0, rElbow: 0.25, blade: 1.5, aim: 0.3, twist: 0.7, lean: 0.36, hipsY: 0.8, hipsZ: 0.18 }],
  [0.13, { rRaise: 0.55, rOut: -0.35, rSweep: 0.2, rElbow: 0.35, blade: 2.05, aim: 0, twist: 0.95, lean: 0.44, hipsY: 0.79, hipsZ: 0.2 }],
  [0.5, {}],
];
const SLASH_TWO: Clip = [
  [-0.4, {}],
  [-0.15, { rRaise: 1.5, rOut: 0.5, rSweep: 0.2, rElbow: 1.45, blade: -0.65, aim: 0, twist: -0.6, lean: -0.08, hipsY: 0.88, hipsZ: -0.06 }],
  [0, { rRaise: 0.98, rOut: 0, rSweep: 0.2, rElbow: 0.4, blade: 1.42, aim: 0.3, twist: 0.32, lean: 0.36, hipsY: 0.8, hipsZ: 0.2 }],
  [0.13, { rRaise: 0.45, rOut: -0.2, rSweep: 0.35, rElbow: 0.5, blade: 1.95, aim: 0, twist: 0.65, lean: 0.44, hipsY: 0.79, hipsZ: 0.22 }],
  [0.5, {}],
];
/** A backhand cut from over his left shoulder, for variety. */
const BACKHAND: Clip = [
  [-0.4, {}],
  [-0.15, { rRaise: 0.95, rOut: -0.15, rSweep: 0.95, rElbow: 1.4, blade: 0.2, aim: 0, twist: 0.75, lean: 0.2, hipsY: 0.8 }],
  [0, { rRaise: 1.15, rOut: 0.25, rSweep: 0, rElbow: 0.3, blade: 1.35, aim: 0.3, twist: -0.45, lean: 0.25, hipsY: 0.82, hipsZ: 0.16 }],
  [0.13, { rRaise: 1.3, rOut: 0.85, rSweep: 0, rElbow: 0.45, blade: 0.75, aim: 0, twist: -0.75, lean: 0.12, hipsZ: 0.16 }],
  [0.5, {}],
];
const BACKHAND_TWO: Clip = [
  [-0.4, {}],
  [-0.15, { rRaise: 1.15, rOut: -0.1, rSweep: 0.7, rElbow: 1.25, blade: 0.05, aim: 0, twist: 0.6, lean: 0.12, hipsY: 0.8 }],
  [0, { rRaise: 0.98, rOut: 0.1, rSweep: 0.2, rElbow: 0.45, blade: 1.4, aim: 0.3, twist: -0.1, lean: 0.3, hipsY: 0.82, hipsZ: 0.18 }],
  [0.13, { rRaise: 0.85, rOut: 0.4, rSweep: 0.1, rElbow: 0.75, blade: 0.95, aim: 0, twist: -0.55, lean: 0.18, hipsZ: 0.18 }],
  [0.5, {}],
];
const HEAVY: Clip = [
  [-0.5, {}],
  [-0.18, { rRaise: 1.85, rOut: 0.45, rSweep: 0.1, rElbow: 1.2, blade: -0.75, bladeRoll: 0, aim: 0, twist: -0.55, lean: -0.18, hipsY: 0.9, hipsZ: -0.1 }],
  [0, { rRaise: 1.1, rOut: 0, rSweep: 0.1, rElbow: 0.35, blade: 1.55, aim: 0.5, twist: 0.35, lean: 0.5, hipsY: 0.74, hipsZ: 0.22 }],
  [0.15, { rRaise: 0.55, rOut: -0.1, rSweep: 0.2, rElbow: 0.35, blade: 2.1, aim: 0.3, twist: 0.5, lean: 0.6, hipsY: 0.7, hipsZ: 0.24 }],
  [0.62, {}],
];
const THRUST: Clip = [
  [-0.36, {}],
  [-0.13, { rRaise: -0.35, rOut: 0.25, rSweep: 0, rElbow: 1.4, blade: 1.5, aim: 0.9, twist: -0.75, lean: 0.05, hipsZ: -0.12 }],
  [0, { rRaise: 1.28, rOut: 0, rSweep: 0, rElbow: 0.15, blade: 1.55, aim: 0.9, twist: 0.7, lean: 0.4, hipsY: 0.77, hipsZ: 0.28 }],
  [0.12, { rRaise: 1.26, rOut: 0, rSweep: 0, rElbow: 0.18, blade: 1.55, aim: 0.9, twist: 0.7, lean: 0.4, hipsY: 0.77, hipsZ: 0.28 }],
  [0.45, {}],
];
const THRUST_TWO: Clip = [
  [-0.36, {}],
  [-0.13, { rRaise: -0.1, rOut: 0.3, rSweep: 0.35, rElbow: 1.35, blade: 1.35, aim: 0.95, twist: -0.55, lean: 0.05, hipsZ: -0.12 }],
  [0, { rRaise: 1.05, rOut: 0, rSweep: 0.2, rElbow: 0.4, blade: 1.5, aim: 0.95, twist: 0.25, lean: 0.4, hipsY: 0.77, hipsZ: 0.3 }],
  [0.12, { rRaise: 1.05, rOut: 0, rSweep: 0.2, rElbow: 0.42, blade: 1.5, aim: 0.95, twist: 0.25, lean: 0.4, hipsY: 0.77, hipsZ: 0.3 }],
  [0.45, {}],
];
/** A shaft in both hands: the back hand drives it forwards through the front one. */
const THRUST_POLE: Clip = [
  [-0.36, {}],
  [-0.13, { rRaise: -0.65, rOut: 0.3, rElbow: 1.35, blade: 1.45, aim: 0.95, twist: -0.8, lean: 0.05, hipsZ: -0.12 }],
  [0, { rRaise: 0.35, rOut: 0.15, rElbow: 1.15, blade: 1.48, aim: 0.95, twist: -0.25, lean: 0.36, hipsY: 0.77, hipsZ: 0.34 }],
  [0.12, { rRaise: 0.35, rOut: 0.15, rElbow: 1.15, blade: 1.48, aim: 0.95, twist: -0.25, lean: 0.36, hipsY: 0.77, hipsZ: 0.34 }],
  [0.45, {}],
];
/** Chopping with a polearm: the head goes up over the shoulder, then the front hand drives it down and out. */
const HEAVY_POLE: Clip = [
  [-0.5, {}],
  [-0.18, { rRaise: 0.15, rOut: 0.5, rElbow: 1.7, blade: 0.0, bladeRoll: 0, aim: 0, twist: -0.65, lean: -0.12, hipsY: 0.9, hipsZ: -0.1 }],
  [0, { rRaise: 0.35, rOut: 0.12, rElbow: 1.2, blade: 1.42, aim: 0.8, twist: -0.1, lean: 0.42, hipsY: 0.76, hipsZ: 0.28 }],
  [0.15, { rRaise: 0.2, rOut: 0.15, rElbow: 1.15, blade: 1.8, aim: 0.6, twist: 0.05, lean: 0.5, hipsY: 0.72, hipsZ: 0.28 }],
  [0.62, {}],
];
/**
 * A stab from over the shoulder. The fist starts back by his ear and is driven forward past his face, level with the top
 * of his head, with the elbow coming through underneath it. (It does not go up: the spear is held like an ice pick, so
 * the forearm stays upright and the whole arm travels forward behind the point.)
 */
const OVERARM_HIT: Part = { rRaise: 1.7, rOut: 0.75, rSweep: -0.2, rElbow: 1.55, blade: 1.7, aim: 0.95, twist: 0.6, lean: 0.36, hipsY: 0.79, hipsZ: 0.26 };
const OVERARM: Clip = [
  [-0.36, {}],
  [-0.13, { rRaise: 1.6, rOut: 1.0, rSweep: 0, rElbow: 1.95, blade: 1.75, aim: 0.85, twist: -0.75, lean: -0.05, hipsZ: -0.1 }],
  [0, OVERARM_HIT],
  [0.12, OVERARM_HIT],
  [0.45, {}],
];
const BASH: Clip = [
  [-0.34, {}],
  [-0.12, { lRaise: 0.8, lElbow: 2.0, twist: 0.35, lean: 0.1, hipsZ: -0.12, hipsY: 0.8 }],
  [0, { lRaise: 1.35, lElbow: 0.55, lOut: -0.1, twist: -0.95, lean: 0.42, hipsZ: 0.36, hipsY: 0.78 }],
  [0.14, { lRaise: 1.3, lElbow: 0.7, twist: -0.9, lean: 0.4, hipsZ: 0.34 }],
  [0.5, {}],
];
const SHOOT: Clip = [
  [-0.75, {}],
  // (duelFighter puts the bow on the enemy and the string hand beside the jaw. The arms here only show which way the elbows go.)
  [-0.45, { hipsY: 0.9, turn: 0.45, lean: 0, twist: -0.65, lRaise: 1.5, lOut: 0.5, lElbow: 0.05, rRaise: 1.2, rOut: 0.3, rElbow: 1.2 }],
  [-0.08, { hipsY: 0.9, turn: 0.55, lean: -0.02, twist: -0.8, lRaise: 1.5, lOut: 0.7, lElbow: 0.03, rRaise: 1.0, rOut: 1.2, rElbow: 2.3 }],
  [0, { hipsY: 0.9, turn: 0.55, lean: -0.02, twist: -0.8, lRaise: 1.5, lOut: 0.7, lElbow: 0.03, rRaise: 1.0, rOut: 1.2, rElbow: 2.2 }],
  [0.3, { hipsY: 0.9, turn: 0.45, twist: -0.65, lRaise: 1.4, lOut: 0.5, lElbow: 0.1, rRaise: 0.15, rOut: 0.6, rElbow: 1.6 }],
  [0.7, {}],
];
/** The kick of a gun into the shoulder. He is already aiming, so this only adds the jolt. */
const FIRE: Clip = [[-0.05, {}], [0, {}], [0.06, { lean: -0.1, hipsZ: -0.05, headPitch: -0.05 }], [0.45, {}]];
/** Up from the hip with the butt of a musket: the muzzle swings back over his shoulder. */
const BUTT: Clip = [
  [-0.42, {}],
  [-0.16, { rRaise: -0.3, rOut: 0.45, rElbow: 1.4, blade: 0.45, bladeRoll: -0.2, twist: -0.85, lean: 0.12, hipsY: 0.8, hipsZ: -0.1 }],
  [0, { rRaise: 0.95, rOut: 0.1, rElbow: 1.45, blade: -0.65, bladeRoll: -0.3, twist: 0.45, lean: 0.3, hipsY: 0.8, hipsZ: 0.24 }],
  [0.13, { rRaise: 1.15, rOut: 0, rElbow: 1.4, blade: -0.7, bladeRoll: -0.3, twist: 0.6, lean: 0.32, hipsZ: 0.24 }],
  [0.5, {}],
];
/** How the body stands behind a levelled gun: side-on for a long one, arm out for a pistol. */
export const AIMING: Record<"longgun" | "pistol", Partial<Pose>> = {
  longgun: { hipsY: 0.9, turn: 0.5, lean: 0.08, twist: -0.6, headPitch: 0.03, rRaise: 1.0, rOut: 2.0, rElbow: 1.9, lRaise: 1.35, lOut: 0.1, lElbow: 0.6 },
  pistol: { hipsY: 0.91, lean: 0.02, twist: 0.6, headPitch: 0.03, rRaise: 1.5, rOut: 0.12, rElbow: 0.14, blade: 1.57, lRaise: -0.2, lOut: 0.45, lElbow: 1.5 },
};
/** And while his hands are busy loading: feet planted, head down over the lock. */
export const LOADING: Partial<Pose> = { hipsY: 0.91, lean: 0.12, twist: -0.12, headPitch: 0.32, bladeRoll: 0 };
const THROW: Clip = [
  [-0.45, {}],
  [-0.16, { rRaise: 1.6, rOut: 0.65, rSweep: 0, rElbow: 1.75, blade: 1.4, aim: 1, twist: -0.9, lean: -0.25, hipsZ: -0.16, lRaise: 1.3, lElbow: 0.3 }],
  [0, { rRaise: 2.2, rOut: 0.2, rSweep: 0, rElbow: 0.95, blade: 1.55, aim: 1, twist: 0.8, lean: 0.42, hipsZ: 0.26, hipsY: 0.8 }],
  [0.16, { rRaise: 0.7, rOut: -0.3, rElbow: 0.3, blade: 4, aim: 0, twist: 1.0, lean: 0.5, hipsZ: 0.28 }], // (the javelin has gone)
  [0.6, {}],
];

export type AttackClip = "slash" | "backhand" | "heavy" | "thrust" | "overarm" | "bash" | "shoot" | "throw" | "fire" | "butt" | Punch;
const ATTACKS: Record<Exclude<AttackClip, Punch>, Clip> = { slash: SLASH, backhand: BACKHAND, heavy: HEAVY, thrust: THRUST, overarm: OVERARM, bash: BASH, shoot: SHOOT, throw: THROW, fire: FIRE, butt: BUTT };

/** The same moves for weapons held in both hands, where the shoulders have to stay squarer to reach. */
const TWO: Partial<Record<AttackClip, Clip>> = { slash: SLASH_TWO, thrust: THRUST_TWO, backhand: BACKHAND_TWO };
const POLE: Partial<Record<AttackClip, Clip>> = { thrust: THRUST_POLE, heavy: HEAVY_POLE };

/** Which move a weapon uses. `pick` is a steady number from the fight seed so the same fight replays the same way. */
export function attackFor(kind: WeaponKind, shield: boolean, pick: number, name: string): AttackClip {
  switch (kind) {
    case "fists": return punchFor(name, pick);
    case "bow": return "shoot";
    case "longgun": case "pistol": return "fire";
    case "bayonet": return "thrust";
    case "butt": return "butt";
    case "javelin": return "throw";
    case "shield": return "bash";
    case "spear": return shield ? "overarm" : "thrust";
    case "shortspear": return pick % 3 === 0 ? "overarm" : "thrust";
    case "polearm": return pick % 2 ? "heavy" : "thrust";
    case "greataxe": return "heavy";
    case "club": case "axe": return pick % 3 === 0 ? "backhand" : "slash";
    case "shortsword": return pick % 2 ? "thrust" : "slash";
    default: return pick % 3 === 0 ? "backhand" : pick % 3 === 1 ? "thrust" : "slash";
  }
}

/**
 * The same strikes, but stopped dead by a shield or a blade: the wind-up and the blow are identical,
 * then the weapon bounces up and off line and the attacker rocks back instead of following through.
 */
function stoppedVersion(clip: Clip): Clip {
  const upToImpact = clip.filter(([t]) => t <= 0);
  const hit = upToImpact[upToImpact.length - 1][1];
  if (hit.rRaise === undefined) return clip; // a shield bash has no blade to bounce
  const rocked: Part = { ...hit, twist: (hit.twist ?? 0) * 0.3, lean: 0.12, hipsZ: 0.04 }, elbow = hit.rElbow ?? 0.3;
  const bounce: Part = clip === OVERARM
    ? { ...rocked, rRaise: 1.6, rOut: 0.75, rSweep: 0, rElbow: 1.5, blade: 1.6 } // the point is knocked up and wide
    : clip === THRUST_POLE
      ? { ...rocked, rRaise: 0.1, rOut: 0.35, rElbow: 1.1, blade: 1.1, bladeRoll: -0.3, aim: 0.5 }
      : (hit.aim ?? 0) > 0.85
        ? { ...rocked, rRaise: hit.rRaise - 0.5, rOut: 0.5, rElbow: 0.9, blade: 0.9, bladeRoll: -0.4, aim: 0.3 }
        : { ...rocked, rRaise: hit.rRaise + 0.12, rOut: (hit.rOut ?? 0) + 0.4, rElbow: elbow + 0.6, blade: (hit.blade ?? 1.6) - 0.95, aim: 0 }; // the edge skips up off the guard
  // (Overarm his whole weight is behind the point: he stays on it for an instant, and only then rocks back.)
  if (clip === OVERARM) return [...upToImpact, [0.06, hit], [0.2, bounce], [0.32, { ...bounce, lean: 0.02, hipsZ: -0.06, hipsY: 0.86 }], [0.66, {}]];
  return [...upToImpact, [0.11, bounce], [0.26, { ...bounce, lean: 0.02, hipsZ: -0.06, hipsY: 0.86 }], [0.62, {}]];
}
const STOPPED = new Map([...Object.values(ATTACKS), ...Object.values(TWO), ...Object.values(POLE)].map((clip) => [clip, stoppedVersion(clip)]));

/**
 * And the same strikes when they land on the man: the weapon bites, sticks for an instant and is
 * dragged back out, rather than sweeping on through him as if he were not there.
 */
function landedVersion(clip: Clip): Clip {
  const upToImpact = clip.filter(([t]) => t <= 0);
  const hit = upToImpact[upToImpact.length - 1][1];
  if (hit.rRaise === undefined) return clip;
  // (Overarm the fist comes back the way it went: up beside his head again, not down.)
  if (clip === OVERARM) return [...upToImpact, [0.1, { ...hit }], [0.24, { ...hit, rRaise: 1.8, rOut: 0.9, rSweep: -0.2, rElbow: 1.9, blade: 1.6, hipsZ: 0.18, lean: 0.24 }], [0.62, {}]];
  return [...upToImpact, [0.1, { ...hit }], [0.24, { ...hit, rRaise: hit.rRaise - 0.4, rElbow: (hit.rElbow ?? 0.2) + 0.6, hipsZ: (hit.hipsZ ?? 0) - 0.08, lean: (hit.lean ?? 0.3) - 0.12 }], [0.62, {}]];
}
const LANDED = new Map([...STOPPED.keys()].map((clip) => [clip, landedVersion(clip)]));

/** The moves of a blow: missed (swings right through), stopped by a shield or a blade, or landed on the man. */
export function attackMoves(name: AttackClip, hold: Hold, outcome: "missed" | "stopped" | "landed"): Clip {
  if (limbOf(name)) return punchMoves(name as Punch, outcome === "missed");
  // (A short stabbing spear is never turned over in the hand: from above it chops.)
  const clip = (hold === "two" ? TWO[name] : hold === "pole" ? POLE[name] : hold === "one" && name === "overarm" ? SLASH : null) ?? ATTACKS[name as Exclude<AttackClip, Punch>];
  return outcome === "missed" ? clip : (outcome === "stopped" ? STOPPED : LANDED).get(clip)!;
}

export type Reaction = "wound" | "gut" | "parry" | "parrySide" | "block" | "blockHigh" | "dodge" | "duck" | "sidestep" | "flinch";
/** True when the defender stops the blow with shield or steel (as opposed to getting out of its way). */
export const isStopped = (r: Reaction) => r === "block" || r === "blockHigh" || r === "parry" || r === "parrySide";

const REACTIONS: Record<Reaction, Clip> = {
  wound: [[-0.02, {}], [0.08, { lean: -0.42, twist: 0.5, headPitch: -0.4, hipsY: 0.87, hipsZ: -0.14, rOut: 0.7, lOut: 0.7, rElbow: 0.8, lElbow: 0.8 }], [0.3, { lean: 0.2, twist: 0.25, headPitch: 0.25, hipsY: 0.8 }], [0.7, {}]],
  gut: [[-0.02, {}], [0.08, { lean: 0.6, headPitch: 0.35, hipsY: 0.78, hipsZ: -0.24, rElbow: 1.3, lElbow: 1.6, lRaise: 0.5, lOut: -0.2 }], [0.35, { lean: 0.4, hipsY: 0.76, hipsZ: -0.12 }], [0.75, {}]],
  // Blade against blade. High: the sword goes up flat over the head, catches the cut and throws it off to the side.
  parry: [
    [-0.3, {}],
    [-0.16, { rRaise: 0.75, rOut: 0.4, rSweep: 0.1, rElbow: 1.35, blade: 0.35, bladeRoll: -0.3, aim: 0, hipsY: 0.8, lean: 0.08 }],
    [0, { rRaise: 1.65, rOut: 0.55, rSweep: 0, rElbow: 1.15, blade: 0.25, bladeRoll: -1.1, aim: 0, twist: 0.1, lean: -0.08, hipsY: 0.8, headPitch: -0.12 }],
    [0.16, { rRaise: 1.2, rOut: 0.75, rSweep: 0, rElbow: 1.15, blade: 0.3, bladeRoll: -0.2, aim: 0, twist: 0.35, lean: 0.06, hipsY: 0.82 }],
    [0.5, {}],
  ],
  // Low: the blade drops across the body and beats the thrust out to one side.
  parrySide: [
    [-0.3, {}],
    [-0.14, { rRaise: 0.4, rOut: 0.5, rSweep: 0, rElbow: 1.35, blade: 0.6, aim: 0.3, twist: -0.45, hipsY: 0.82 }],
    [0, { rRaise: 0.75, rOut: -0.1, rSweep: 0.35, rElbow: 1.0, blade: 0.75, bladeRoll: -0.4, aim: 0, twist: 0.45, lean: 0.1, hipsY: 0.8, hipsX: 0.05 }],
    [0.16, { rRaise: 0.7, rOut: -0.2, rSweep: 0.6, rElbow: 1.0, blade: 0.85, bladeRoll: -0.55, aim: 0, twist: 0.65, lean: 0.12, hipsY: 0.8, hipsX: 0.06 }],
    [0.5, {}],
  ],
  // Shield work. Mid: tuck in behind it, punch it out to meet the blow, then sweep the weapon away to the left.
  block: [
    [-0.34, {}],
    [-0.15, { lRaise: 0.9, lOut: 0.0, lElbow: 1.75, twist: -0.3, lean: 0.2, hipsY: 0.78, hipsZ: -0.05, headPitch: 0.15 }],
    [0, { lRaise: 1.3, lOut: -0.25, lElbow: 0.65, twist: -0.85, lean: 0.3, hipsY: 0.77, hipsZ: 0.12, headPitch: 0.12 }],
    [0.17, { lRaise: 1.25, lOut: 0.45, lElbow: 0.8, twist: -0.25, lean: 0.2, hipsY: 0.79, hipsZ: 0.08, shieldTurn: 0.85 }],
    [0.55, {}],
  ],
  // High: crouch, throw the shield up over the head to catch the cut on its face, then heave it off.
  blockHigh: [
    [-0.34, {}],
    [-0.15, { lRaise: 1.2, lOut: 0.0, lElbow: 1.8, twist: -0.4, lean: 0.16, hipsY: 0.76, headPitch: 0.2 }],
    [0, { lRaise: 2.05, lOut: -0.2, lElbow: 1.15, twist: -0.6, lean: 0.12, hipsY: 0.72, headPitch: 0.25, shieldTilt: 0.85 }],
    [0.17, { lRaise: 2.3, lOut: 0.35, lElbow: 0.7, twist: -0.3, lean: 0.0, hipsY: 0.82, headPitch: 0.05, shieldTilt: 0.6, shieldTurn: 0.6 }],
    [0.55, {}],
  ],
  /** A bullet has gone past: he ducks his head, too late for it to matter. */
  flinch: [[0, {}], [0.09, { lean: 0.22, headPitch: 0.35, hipsY: 0.83, bend: 0.1 }], [0.24, { lean: 0.14, headPitch: 0.2 }], [0.6, {}]],
  dodge: [[-0.2, {}], [0, { lean: -0.5, hipsZ: -0.24, hipsY: 0.88, rOut: 0.55, lOut: 0.75, lRaise: 0.5, headPitch: -0.12 }], [0.14, { lean: -0.35, hipsZ: -0.2 }], [0.5, {}]],
  duck: [[-0.18, {}], [0, { hipsY: 0.56, lean: 0.6, headPitch: -0.35, lRaise: 1.0, lElbow: 1.6 }], [0.14, { hipsY: 0.6, lean: 0.5, headPitch: -0.3 }], [0.5, {}]],
  sidestep: [[-0.22, {}], [0, { bend: 0.32, hipsX: 0.08, hipsY: 0.8, twist: -0.3 }], [0.15, { bend: 0.2 }], [0.5, {}]],
};

/** Struck with both hands on the weapon: he holds on to it. */
const WOUND_HELD: Clip = [[-0.02, {}], [0.08, { lean: -0.4, twist: 0.25, headPitch: -0.4, hipsY: 0.87, hipsZ: -0.14, rOut: 0.4 }], [0.3, { lean: 0.2, twist: 0.1, headPitch: 0.25, hipsY: 0.8 }], [0.7, {}]];
/** With a sword in both hands: high, the hands go up before the face and the blade slants across to his left. */
const TWO_REACTIONS: Partial<Record<Reaction, Clip>> = {
  wound: WOUND_HELD,
  parry: [
    [-0.3, {}],
    [-0.16, { rRaise: 0.7, rOut: 0.2, rSweep: 0.3, rElbow: 1.35, blade: 0.35, bladeRoll: -0.2, aim: 0, hipsY: 0.8, lean: 0.08 }],
    [0, { rRaise: 1.45, rOut: 0.2, rSweep: 0.1, rElbow: 1.2, lRaise: 1.4, lOut: 0.1, lElbow: 1.4, blade: 0.2, bladeRoll: -0.75, aim: 0, twist: -0.25, lean: -0.08, hipsY: 0.8, headPitch: -0.12 }],
    [0.16, { rRaise: 1.1, rOut: 0.4, rSweep: 0.1, rElbow: 1.25, blade: 0.3, bladeRoll: -0.1, aim: 0, twist: -0.15, lean: 0.06, hipsY: 0.82 }],
    [0.5, {}],
  ],
};
/** With a spear over the shoulder: the shaft beats the blow up, or down and across. */
const OVER_REACTIONS: Partial<Record<Reaction, Clip>> = {
  parry: [
    [-0.3, {}],
    [0, { rRaise: 1.7, rOut: 0.7, rElbow: 1.5, blade: 1.2, bladeRoll: -0.4, aim: 0.3, twist: 0.05, lean: -0.06, hipsY: 0.8 }],
    [0.16, { rRaise: 1.65, rOut: 0.9, rElbow: 1.55, blade: 1.05, bladeRoll: -0.1, aim: 0, twist: 0.1, hipsY: 0.82 }],
    [0.5, {}],
  ],
  parrySide: [
    [-0.3, {}],
    [0, { rRaise: 1.45, rOut: 0.55, rElbow: 1.5, blade: 1.95, bladeRoll: -0.2, aim: 0.3, twist: 0.15, lean: 0.16, hipsY: 0.8 }],
    [0.16, { rRaise: 1.35, rOut: 0.4, rElbow: 1.5, blade: 2.0, bladeRoll: -0.35, aim: 0, twist: 0.3, lean: 0.16, hipsY: 0.8 }],
    [0.5, {}],
  ],
};
/** With a shaft in both hands: high, it goes up crosswise over the head; low, it sweeps the blow aside. */
const POLE_REACTIONS: Partial<Record<Reaction, Clip>> = {
  wound: WOUND_HELD,
  parry: [
    [-0.3, {}],
    [-0.16, { rRaise: 0.35, rOut: 0.45, rElbow: 1.4, blade: 0.9, bladeRoll: -0.5, aim: 0, twist: -0.2, hipsY: 0.8 }],
    [0, { rRaise: 1.75, rOut: 0.55, rElbow: 0.9, lRaise: 1.8, lOut: 0.4, lElbow: 0.9, blade: 0.35, bladeRoll: -1.35, aim: 0, twist: 0, lean: -0.06, hipsY: 0.8, headPitch: -0.12 }],
    [0.16, { rRaise: 1.45, rOut: 0.6, rElbow: 1.1, lRaise: 1.5, lOut: 0.4, lElbow: 1.0, blade: 0.4, bladeRoll: -1.1, aim: 0, twist: 0.2, lean: 0.06, hipsY: 0.82 }],
    [0.5, {}],
  ],
  parrySide: [
    [-0.3, {}],
    [-0.14, { rRaise: -0.2, rOut: 0.4, rElbow: 1.45, blade: 1.1, aim: 0.5, twist: -0.7, hipsY: 0.82 }],
    [0, { rRaise: 0.2, rOut: 0.2, rElbow: 1.35, blade: 0.85, bladeRoll: -0.35, aim: 0, twist: -0.05, lean: 0.1, hipsY: 0.8, hipsX: 0.05 }],
    [0.16, { rRaise: 0.25, rOut: 0.15, rElbow: 1.35, blade: 0.85, bladeRoll: -0.6, aim: 0, twist: 0.15, lean: 0.12, hipsY: 0.8, hipsX: 0.06 }],
    [0.5, {}],
  ],
};
for (const clip of [REACTIONS.wound, REACTIONS.gut, REACTIONS.flinch, WOUND_HELD, FIRE]) JOLTS.add(clip);
export const reactionMoves = (name: Reaction, hold: Hold): Clip => ({ one: null, over: OVER_REACTIONS, two: TWO_REACTIONS, pole: POLE_REACTIONS })[hold]?.[name] ?? REACTIONS[name];

/**
 * Feints: a step in and half a blow, pulled before it commits. Times are from the moment he checks it.
 * "cut" lifts the weapon as if to chop; "jab" pokes the point halfway out; "over" does so from above the shoulder.
 */
export const FEINTS: Record<"cut" | "jab" | "pole" | "over", Clip> = {
  cut: [[-0.4, {}], [-0.08, { rRaise: 1.6, rOut: 0.6, rSweep: 0, rElbow: 1.2, blade: -0.35, aim: 0, twist: -0.6, lean: 0.02, hipsY: 0.86 }], [0.06, { rRaise: 1.25, rOut: 0.25, rSweep: 0, rElbow: 0.95, blade: 0.5, aim: 0.3, twist: 0.1, lean: 0.24, hipsY: 0.8, hipsZ: 0.12 }], [0.5, {}]],
  jab: [[-0.36, {}], [-0.12, { rRaise: -0.2, rOut: 0.25, rSweep: 0, rElbow: 1.4, blade: 1.45, aim: 0.9, twist: -0.6, hipsZ: -0.08 }], [0.04, { rRaise: 0.85, rOut: 0.05, rSweep: 0, rElbow: 0.6, blade: 1.5, aim: 0.9, twist: 0.35, lean: 0.3, hipsY: 0.78, hipsZ: 0.18 }], [0.45, {}]],
  pole: [[-0.36, {}], [-0.12, { rRaise: -0.55, rElbow: 1.4, blade: 1.45, twist: -0.7, hipsZ: -0.08 }], [0.04, { rRaise: 0.15, rOut: 0.15, rElbow: 1.05, blade: 1.48, twist: -0.25, lean: 0.3, hipsY: 0.78, hipsZ: 0.2 }], [0.45, {}]],
  over: [[-0.36, {}], [-0.12, { rRaise: 1.55, rOut: 1.0, rElbow: 1.9, blade: 1.75, twist: -0.65, hipsZ: -0.08 }], [0.04, { rRaise: 1.8, rOut: 0.9, rSweep: -0.2, rElbow: 1.9, blade: 1.6, twist: 0.25, lean: 0.3, hipsY: 0.78, hipsZ: 0.18 }], [0.45, {}]],
};
/** How the other man answers a feint: the shield (or the blade) jerks up and he rocks back half a step. */
export const FLINCH: Record<"shield" | "blade" | "pole", Clip> = {
  shield: [[-0.14, {}], [0.1, { lRaise: 1.25, lOut: -0.15, lElbow: 1.05, twist: -0.6, lean: 0.06, hipsY: 0.79, hipsZ: -0.1, headPitch: 0.12 }], [0.3, { lRaise: 1.15, lElbow: 1.15, twist: -0.5, hipsZ: -0.06 }], [0.65, {}]],
  blade: [[-0.14, {}], [0.1, { rRaise: 0.75, rOut: 0.35, rElbow: 1.3, blade: 0.35, bladeRoll: -0.3, lean: -0.14, hipsY: 0.84, hipsZ: -0.12 }], [0.3, { rRaise: 0.6, rElbow: 1.35, blade: 0.45, lean: -0.08, hipsZ: -0.06 }], [0.65, {}]],
  pole: [[-0.14, {}], [0.1, { rRaise: 0, rElbow: 1.45, blade: 1.05, bladeRoll: -0.25, lean: -0.12, hipsY: 0.84, hipsZ: -0.12 }], [0.3, { rRaise: -0.15, rElbow: 1.45, blade: 1.2, lean: -0.06, hipsZ: -0.06 }], [0.65, {}]],
};

/** How the winner carries the moment, by temperament. Times are from the killing blow. */
export const VICTORY: Record<FightStyle, Clip> = {
  wild: [[0.5, {}], [1.5, { hipsY: 0.9, lean: 0.1, twist: 0 }], [2.3, { hipsY: 0.93, lean: -0.22, twist: 0, headPitch: -0.5, rRaise: 2.4, rOut: 0.35, rSweep: 0, rElbow: 0.2, blade: -0.25, aim: 0, lRaise: 2.6, lOut: 0.6, lElbow: 0.35 }]],
  disciplined: [[0.5, {}], [1.5, { hipsY: 0.92, lean: 0.03, twist: 0, rRaise: 0.65, rOut: 0.5, rSweep: 0.6, rElbow: 1.6, blade: 0, aim: 0, lRaise: 0.15, lOut: 0.1, lElbow: 0.3 }], [2.6, { hipsY: 0.93, lean: 0.08, twist: 0, headPitch: 0.3, rRaise: 0.08, rOut: 0.18, rSweep: 0, rElbow: 0.3, blade: 2.15, aim: 0, lRaise: 0.1, lOut: 0.12, lElbow: 0.3 }]],
  agile: [[0.5, {}], [1.4, { hipsY: 0.88, lean: 0.1, twist: 0.2 }], [2.2, { hipsY: 0.93, lean: -0.08, twist: 0.25, headPitch: -0.25, rRaise: 2.4, rOut: 0.25, rSweep: 0, rElbow: 0.15, blade: -0.2, aim: 0, lRaise: 0.3, lOut: 0.5, lElbow: 1.5 }]],
};

/** A little ritual before the fight, by temperament. Times run 0 to 1.8 seconds. */
export const FLOURISH: Record<FightStyle, Clip> = {
  disciplined: [[0, {}], [0.6, { rRaise: 0.65, rOut: 0.5, rSweep: 0.6, rElbow: 1.6, blade: 0, headPitch: 0.05 }], [1.2, { rRaise: 0.65, rOut: 0.5, rSweep: 0.6, rElbow: 1.6, blade: 0, headPitch: 0.12 }], [1.8, {}]],
  wild: [[0, {}], [0.6, { lean: -0.2, headPitch: -0.45, rRaise: 0.6, rOut: 1.1, rElbow: 0.5, lRaise: 0.6, lOut: 1.1, lElbow: 0.5, blade: 0.6 }], [1.2, { lean: -0.25, headPitch: -0.5, rRaise: 0.7, rOut: 1.2, rElbow: 0.4, lRaise: 0.7, lOut: 1.2, lElbow: 0.4, blade: 0.5 }], [1.8, {}]],
  agile: [[0, {}], [0.5, { hipsY: 0.8, lean: 0.15, rRaise: 1.0, rOut: 0.7, rElbow: 0.4, blade: 1.3 }], [1.1, { hipsY: 0.86, lean: 0.1, twist: 0.4, rRaise: 0.7, rOut: 0.2, rElbow: 1.2, blade: 0.4 }], [1.8, {}]],
};

export function mix(a: Pose, b: Pose, t: number, out: Pose): Pose {
  for (const k of POSE_KEYS) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

/** The parts of a pose that carry his weight. Arms and weapon are the rest. */
const BODY = new Set<keyof Pose>(["hipsY", "hipsZ", "hipsX", "turn", "lean", "bend", "twist", "headPitch", "headYaw"]);

/**
 * Play a clip over a base pose. Returns false if the clip isn't running at this time.
 * He passes through the key poses without stopping at each one: a body has weight, so it only comes to rest where
 * the move turns back or holds still. Two things are sudden on purpose. The weapon (not the body behind it) speeds
 * up into the moment of impact (time 0) and stops dead there when it hits something. And a man who is struck is
 * thrown into his reaction at once.
 */
export function playClip(clip: Clip, at: number, base: Pose, out: Pose): boolean {
  if (at < clip[0][0]) return false;
  const n = clip.length, jolt = JOLTS.has(clip);
  if (at >= clip[n - 1][0]) {
    const end = clip[n - 1][1];
    for (const key of POSE_KEYS) out[key] = end[key] ?? base[key];
    return true;
  }
  let k = 0;
  while (clip[k + 1][0] <= at) k++;
  const t0 = clip[k][0], t1 = clip[k + 1][0], T = t1 - t0, u = (at - t0) / T, u2 = u * u, u3 = u2 * u;
  // (The usual curve through two points that also sets how fast it leaves the first and arrives at the second.)
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = 3 * u2 - 2 * u3, h11 = u3 - u2;
  const before = k > 0 ? clip[k - 1] : null, after = k + 2 < n ? clip[k + 2] : null, a = clip[k][1], b = clip[k + 1][1];
  for (const key of POSE_KEYS) {
    const p0 = a[key] ?? base[key], p1 = b[key] ?? base[key], slope = (p1 - p0) / T, arm = !BODY.has(key);
    // How fast it is going at each end (0 = it stops there).
    let v0 = before ? through((p0 - (before[1][key] ?? base[key])) / (t0 - before[0]), slope, t0 - before[0], T) : 0;
    let v1 = after ? through(slope, ((after[1][key] ?? base[key]) - p1) / (after[0] - t1), T, after[0] - t1) : 0;
    if (jolt && t0 > -0.03 && t0 < 0.01) v0 = JOLT * slope;
    if (arm && t1 === 0 && v1 === 0) v1 = 3 * slope; // (the snap of a blow that is stopped, or turns back)
    // (Never past the next pose and back.)
    const size = slope ? Math.hypot(v0 / slope, v1 / slope) : 0;
    if (size > 3) {
      v0 *= 3 / size;
      v1 *= 3 / size;
    }
    out[key] = slope ? h00 * p0 + h10 * T * v0 + h01 * p1 + h11 * T * v1 : p0;
  }
  return true;
}
/** How fast a number passes a key pose, from how fast it changes before and after: 0 if it turns back or rests there. */
function through(before: number, after: number, took: number, takes: number): number {
  if (before * after <= 0) return 0;
  const v = (before * takes + after * took) / (took + takes), most = 3 * Math.min(Math.abs(before), Math.abs(after));
  return Math.abs(v) > most ? Math.sign(v) * most : v;
}

/** The victory pose of a man with nothing in his hands: both fists in the air. */
export const FIST_VICTORY: Clip = [[0.5, {}], [1.4, { hipsY: 0.9, lean: 0.05, twist: 0 }], [2.2, { hipsY: 0.93, lean: -0.14, twist: 0, headPitch: -0.3, ...ARMS_UP }]];

/** Nobody stops a fist with a sword, or a sword with a fist: with bare hands in it he slips the blow (or takes the fist on his shield). */
export function answer(r: Reaction, kind: WeaponKind, foe: WeaponKind, shield: boolean, pick: number): Reaction {
  if ((r !== "parry" && r !== "parrySide") || (kind !== "fists" && foe !== "fists")) return r;
  return shield ? "block" : (["duck", "sidestep", "dodge"] as Reaction[])[(pick >>> 4) % 3];
}
