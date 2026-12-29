/**
 * Fighting with nothing in the hands: the guard, punches and a side kick. Same rules as the move library in duelPose
 * (key poses, times measured from the blow), but nothing is held, so each arm is given as two directions:
 * which way the upper arm points and which way the forearm points, as [out to his side, up, ahead], seen from his own chest.
 */
import * as THREE from "three";
import type { Pose } from "./duelFigure";
import type { AttackClip, Clip } from "./duelPose";

type Way = [out: number, up: number, ahead: number];
export type Punch = "jab" | "cross" | "hook" | "uppercut" | "bodyhook" | "sidekick";
/** What strikes: his left fist, his right fist or his right foot. */
export type Limb = "L" | "R" | "foot";
const LIMB: Record<Punch, Limb> = { jab: "L", cross: "R", hook: "L", uppercut: "R", bodyhook: "R", sidekick: "foot" };
export const limbOf = (clip: AttackClip): Limb | null => LIMB[clip as Punch] ?? null;

/** Turns the two directions into the four numbers of a pose. (Worked out for the right arm; the left is its mirror image.) */
function arm(side: "l" | "r", upper: Way, fore: Way): Partial<Pose> {
  const v = ([o, u, a]: Way) => new THREE.Vector3(-o, u, a).normalize(), u = v(upper), f = v(fore), along = f.dot(u);
  const z = f.clone().addScaledVector(u, -along).normalize(), y = u.clone().negate();
  const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
  return { [`${side}Raise`]: -e.x, [`${side}Sweep`]: e.y, [`${side}Out`]: -e.z, [`${side}Elbow`]: Math.acos(THREE.MathUtils.clamp(along, -1, 1)) };
}
const L = (upper: Way, fore: Way) => arm("l", upper, fore), R = (upper: Way, fore: Way) => arm("r", upper, fore);

/** Hands up by the cheeks, elbows in over the ribs, chin down. */
export const HIGH_GUARD: Partial<Pose> = { twist: -0.25, headPitch: 0.16, ...L([0.2, -0.75, 0.55], [-0.28, 1, 0.12]), ...R([0.25, -0.85, 0.4], [-0.35, 1, 0.08]) };
/** Looser: the leading hand held out low to feel for the distance, the other by the chin. */
export const LOW_GUARD: Partial<Pose> = { twist: -0.4, headPitch: 0.06, ...L([0.15, -0.75, 0.65], [-0.15, 0.35, 0.9]), ...R([0.25, -0.9, 0.3], [-0.4, 0.75, 0.5]) };

const CLIPS: Record<Punch, Clip> = {
  jab: [
    [-0.26, {}],
    [-0.1, { twist: -0.1, ...L([0.3, -0.85, 0.35], [-0.2, 0.7, 0.7]) }],
    [0, { twist: -0.75, lean: 0.24, hipsY: 0.81, hipsZ: 0.2, ...L([-0.05, 0.28, 1], [-0.08, 0.36, 1]) }],
    [0.06, { twist: -0.75, lean: 0.24, hipsY: 0.81, hipsZ: 0.2, ...L([-0.05, 0.28, 1], [-0.08, 0.36, 1]) }],
    [0.3, {}],
  ],
  cross: [
    [-0.32, {}],
    [-0.13, { twist: -0.6, hipsZ: -0.08, ...R([0.5, -0.85, 0.05], [-0.2, 0.55, 0.8]) }],
    [0, { twist: 0.85, lean: 0.32, hipsY: 0.79, hipsZ: 0.26, ...R([-0.08, 0.3, 1], [-0.12, 0.42, 1]) }],
    [0.07, { twist: 0.92, lean: 0.34, hipsY: 0.79, hipsZ: 0.27, ...R([-0.15, 0.3, 1], [-0.2, 0.36, 1]) }],
    [0.42, {}],
  ],
  hook: [
    [-0.36, {}],
    [-0.14, { twist: 0.5, lean: 0.2, hipsY: 0.76, hipsZ: -0.04, bend: 0.08, ...L([0.75, -0.6, 0.15], [-0.05, 0.45, 0.85]) }],
    [0, { twist: -0.75, lean: 0.16, hipsY: 0.85, hipsZ: 0.22, ...L([0.6, 0.15, 0.8], [-0.85, 0.3, 0.5]) }],
    [0.1, { twist: -1.05, lean: 0.14, hipsY: 0.86, hipsZ: 0.22, ...L([0.3, 0.15, 0.95], [-1, 0.2, 0.1]) }],
    [0.46, {}],
  ],
  uppercut: [
    [-0.4, {}],
    [-0.15, { twist: -0.55, lean: 0.34, bend: -0.12, hipsY: 0.7, hipsZ: 0.02, ...R([0.35, -0.9, -0.05], [-0.1, 0.1, 1]) }],
    [0, { twist: 0.6, lean: 0.02, hipsY: 0.89, hipsZ: 0.26, ...R([0, -0.3, 0.9], [-0.2, 1, 0.2]) }],
    [0.1, { twist: 0.7, lean: -0.08, hipsY: 0.92, hipsZ: 0.25, ...R([-0.05, 0.1, 1], [-0.3, 1, 0.1]) }],
    [0.48, {}],
  ],
  bodyhook: [
    [-0.36, {}],
    [-0.14, { twist: -0.6, lean: 0.36, bend: -0.1, hipsY: 0.72, ...R([0.7, -0.7, -0.15], [-0.1, 0.05, 1]) }],
    [0, { twist: 0.65, lean: 0.4, hipsY: 0.7, hipsZ: 0.24, ...R([0.45, -0.55, 0.75], [-0.6, 0.05, 0.8]) }],
    [0.08, { twist: 0.85, lean: 0.4, hipsY: 0.71, hipsZ: 0.24, ...R([0.25, -0.5, 0.85], [-0.8, 0.05, 0.6]) }],
    [0.44, {}],
  ],
  sidekick: [
    [-0.46, {}],
    [-0.17, { kick: 1, kickY: 0.72, kickZ: 0.28, turn: -1.2, twist: 0, bend: -0.12, lean: 0.06, hipsY: 0.88, hipsZ: 0, hipsX: 0 }],
    [0, { kick: 1, kickY: 1.05, kickZ: 0.98, turn: -1.45, twist: 0, bend: -0.62, lean: 0, hipsY: 0.89, hipsZ: 0, hipsX: -0.12, ...R([0.4, -0.85, 0.1], [0.1, 0.5, 0.6]) }],
    [0.07, { kick: 1, kickY: 1.05, kickZ: 0.98, turn: -1.45, twist: 0, bend: -0.62, lean: 0, hipsY: 0.89, hipsZ: 0, hipsX: -0.12 }],
    [0.24, { kick: 1, kickY: 0.62, kickZ: 0.32, turn: -1.1, twist: 0, bend: -0.15, hipsY: 0.87 }],
    [0.56, {}],
  ],
};
/** One that lands (or is stopped) is snapped straight back instead of swinging on through. */
const snapped = (clip: Clip): Clip => {
  const upTo = clip.filter(([t]) => t <= 0), hit = upTo[upTo.length - 1][1];
  return [...upTo, [0.05, hit], [0.4, {}]];
};
const LANDED = Object.fromEntries(Object.entries(CLIPS).map(([k, c]) => [k, k === "sidekick" ? c : snapped(c)])) as Record<Punch, Clip>;
export const punchMoves = (name: Punch, missed: boolean): Clip => (missed ? CLIPS : LANDED)[name];

/** Which punch. A weapon called a hook is always the hook; only someone who kicks can kick. */
export function punchFor(name: string, pick: number): Punch {
  if (/hook/i.test(name)) return "hook";
  const all: Punch[] = /kick/i.test(name) ? ["sidekick", "jab", "cross", "sidekick", "hook", "jab", "cross"] : ["jab", "cross", "uppercut", "bodyhook", "cross", "hook", "jab"];
  return all[pick % all.length];
}

/** Half a jab, pulled back. */
export const FIST_FEINT: Clip = [[-0.3, {}], [-0.1, { twist: -0.1 }], [0.03, { twist: -0.45, lean: 0.2, hipsZ: 0.12, ...L([0, -0.35, 0.9], [-0.1, 0.25, 0.95]) }], [0.36, {}]];
/** Both forearms come together in front of the face. */
export const COVER_UP: Clip = [[-0.14, {}], [0.1, { twist: 0, lean: 0.12, hipsY: 0.79, hipsZ: -0.1, headPitch: 0.3, ...L([0.05, -0.55, 0.85], [-0.3, 0.95, 0.15]), ...R([0.05, -0.55, 0.85], [-0.3, 0.95, 0.15]) }], [0.3, { headPitch: 0.24, hipsZ: -0.06 }], [0.65, {}]];
/** Before the fight he loosens up with a quick one-two at the air. */
export const SHADOWBOX: Clip = [
  [0, {}],
  [0.35, { hipsY: 0.88, lean: 0.1, ...HIGH_GUARD }],
  [0.6, { hipsY: 0.87, lean: 0.12, ...HIGH_GUARD }],
  [0.72, { hipsY: 0.87, lean: 0.14, twist: -0.6, ...L([-0.05, -0.02, 1], [-0.05, 0.05, 1]), ...R([0.25, -0.9, 0.35], [-0.4, 0.85, 0.35]) }],
  [0.88, { hipsY: 0.87, lean: 0.12, ...HIGH_GUARD }],
  [1.0, { hipsY: 0.87, lean: 0.16, twist: 0.6, ...R([-0.05, -0.02, 1], [-0.1, 0.05, 1]), ...L([0.15, -0.8, 0.6], [-0.3, 0.85, 0.45]) }],
  [1.25, { hipsY: 0.88, lean: 0.1, ...HIGH_GUARD }],
  [1.8, {}],
];
/** Both fists up over his head. */
export const ARMS_UP: Partial<Pose> = { ...L([0.55, 0.8, 0.1], [0.05, 1, 0.1]), ...R([0.55, 0.8, 0.1], [0.05, 1, 0.1]) };
