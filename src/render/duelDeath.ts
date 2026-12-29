/**
 * How a man dies. The blow that killed him decides: a heavy one throws him off his feet, a cut spins him round, a
 * thrust doubles him over until his knees go, an arrow sends him reeling, a bullet may drop him where he stands.
 * First he acts (a few key poses while he is still on his feet, `clip`), then his strength goes and he falls
 * as a real body would (`fall`, see duelRagdoll). Only for show: who dies, and when, is the fight's business.
 */
import type { Beat } from "./duelChoreo";
import type { Clip } from "./duelPose";
import type { FallPlan } from "./duelRagdoll";

export type DeathStyle = "thrown" | "spun" | "knees" | "reeling" | "dropped" | "slumped";
export interface Death {
  style: DeathStyle;
  /** Seconds after the blow that his legs give way: until then he is on his feet, afterwards he falls. */
  gives: number;
  /** How far the blow and his own stumbling carry him back before that (metres), and to one side. */
  back: number;
  aside: number;
  /** His left hand goes to the wound (0 = no, 1 = yes) before he falls. */
  clutch: number;
  clip: Clip;
  fall: FallPlan;
}

/** Struck in the body: he folds over the blow, then sways upright again with nothing left in him. */
const STRUCK: Clip = [
  [0, {}],
  [0.11, { lean: 0.62, headPitch: 0.35, twist: 0.25, hipsY: 0.8, hipsZ: -0.2, rRaise: 0.55, rOut: 0.5, rElbow: 0.8, lRaise: 0.7, lOut: 0.3, lElbow: 1.2, blade: 1.5, aim: 0 }],
  [0.4, { lean: 0.55, headPitch: -0.2, twist: 0.1, hipsY: 0.82, hipsZ: -0.1, rRaise: 0.25, rOut: 0.4, rElbow: 0.5, lRaise: 0.55, lSweep: 0.7, lOut: 0.05, lElbow: 1.75, blade: 2.0, aim: 0 }],
  [0.85, { lean: 0.12, bend: 0.14, headPitch: -0.32, twist: -0.12, hipsY: 0.85, hipsZ: 0, rRaise: 0.12, rOut: 0.3, rElbow: 0.35, lRaise: 0.55, lSweep: 0.7, lOut: 0.05, lElbow: 1.75, blade: 2.35, aim: 0 }],
];
/** Rocked back, arms flying, fighting for his balance as he staggers away. */
const REELING: Clip = [
  [0, {}],
  [0.12, { lean: -0.38, headPitch: -0.45, twist: 0.6, hipsY: 0.88, hipsZ: 0.06, rRaise: 0.5, rOut: 1.0, rElbow: 0.7, lRaise: 0.6, lOut: 1.0, lElbow: 0.7, blade: 0.9, aim: 0 }],
  [0.38, { lean: 0.5, bend: -0.28, headPitch: 0.4, twist: -0.45, hipsY: 0.76, rRaise: 0.7, rOut: 0.7, rElbow: 0.9, lRaise: 0.5, lSweep: 0.6, lOut: 0.15, lElbow: 1.6, blade: 1.4, aim: 0 }],
  [0.72, { lean: 0.02, bend: 0.32, headPitch: -0.1, twist: 0.4, hipsY: 0.82, rRaise: 0.3, rOut: 1.0, rElbow: 0.5, lRaise: 0.35, lSweep: 0.6, lOut: 0.1, lElbow: 1.6, blade: 2.0, aim: 0 }],
  [1.1, { lean: -0.42, bend: 0.1, headPitch: -0.55, twist: 0.05, hipsY: 0.77, rRaise: 0.35, rOut: 0.9, rElbow: 0.35, lRaise: 0.3, lOut: 0.7, lElbow: 0.9, blade: 2.1, aim: 0 }],
];
/** The very first jolt, before a man who is thrown or spun leaves his feet. */
const JOLT: Clip = [[0, {}], [0.12, { lean: -0.3, headPitch: 0.35, twist: 0.5, hipsY: 0.86, rOut: 0.8, lOut: 0.8, aim: 0 }]];
const SPUN: Clip = [[0, {}], [0.16, { lean: 0.15, headPitch: 0.2, headYaw: 0.4, twist: 0.95, bend: 0.2, hipsY: 0.85, rRaise: 0.7, rOut: 0.9, rElbow: 0.6, lOut: 0.9, lElbow: 0.7, blade: 1.2, aim: 0 }]];
const NOTHING: Clip = [[0, {}], [0.1, { lean: 0.1, headPitch: 0.35, aim: 0 }]];

/** Which death suits a blow. `crouch` is how far down he is behind his cover (0 to 1). */
function styleOf(b: Beat, crouch: number): DeathStyle {
  if (crouch > 0.35) return "slumped";
  const choose = (...of: DeathStyle[]) => of[(b.pick >>> 5) % of.length];
  if (b.shot) return b.kind === "longgun" ? choose("thrown", "dropped", "spun", "knees", "reeling") : choose("reeling", "knees", "dropped", "spun");
  if (b.ranged) return b.kind === "javelin" ? choose("thrown", "reeling", "knees") : choose("reeling", "knees", "reeling", "dropped");
  if (b.clip === "uppercut" || b.clip === "sidekick") return choose("thrown", "thrown", "reeling");
  if (b.clip === "hook") return choose("spun", "dropped", "spun");
  if (b.clip === "jab" || b.clip === "cross") return choose("reeling", "dropped", "thrown");
  if (b.clip === "heavy" || b.clip === "bash" || b.clip === "butt") return choose("thrown", "spun", "thrown", "reeling");
  if (b.clip === "slash" || b.clip === "backhand") return b.crit ? choose("spun", "thrown") : choose("spun", "knees", "reeling");
  return b.crit ? choose("thrown", "knees") : choose("knees", "reeling", "knees");
}

export function planDeath(b: Beat, crouch: number): Death {
  // Small differences, so that two deaths of the same sort are not twins: numbers from -1 to 1 out of the blow's own dice.
  const dice = (k: number) => (((b.pick >>> (k * 3)) % 17) / 8) - 1, side = (b.pick >>> 9) % 2 ? 1 : -1, style = styleOf(b, crouch);
  switch (style) {
    case "thrown":
      return {
        style, gives: 0.07, back: 0, aside: 0, clutch: 0, clip: JOLT,
        fall: { chest: [3.2 + 0.4 * dice(1), 0.3 * side, 0.4], hips: [2.7 + 0.3 * dice(2), 0.2 * side, 0.9], feet: [2.1, 0, 1.0 + 0.3 * dice(1)], spin: 0.8 * side + 0.6 * dice(3), legs: [0.2, 0.25], uneven: 0.6, upright: 0, arms: "wide", armsUntil: 0.7, topple: [0, 0] },
      };
    case "spun": {
      // A cut from his left turns him to his right, and the other way about.
      const way = b.clip === "backhand" || b.clip === "hook" ? 1 : b.clip === "slash" || b.clip === "heavy" ? -1 : side;
      return {
        style, gives: 0.17, back: 0.12, aside: 0, clutch: 0, clip: way > 0 ? SPUN : mirrored(SPUN),
        fall: { chest: [1.5 + 0.3 * dice(1), 0.9 * way, 0.8], hips: [1.0, 0.4 * way, 0.9], feet: [0.2, 0, 0.3], spin: (7.5 + dice(2)) * way, legs: [0.9, 0.75], uneven: 0.6, upright: 0.15, arms: "wide", armsUntil: 0.5, topple: [0.9, 0.3 * way] },
      };
    }
    case "knees":
      return {
        style, gives: 0.7 + 0.08 * dice(1), back: 0.6, aside: 0.1 * side, clutch: 1, clip: STRUCK,
        fall: { chest: [-0.6, 0, 0], hips: [-0.8, 0, 0], spin: 0.3 * side, legs: [0.75, 0.42], uneven: 0.75, upright: 1.5 + 0.2 * dice(2), arms: "wound", armsUntil: 1.5, topple: (b.pick >>> 11) % 3 ? [1.5, 0.5 * side] : [0.5, 1.4 * side] },
      };
    case "reeling":
      return {
        style, gives: 1.02 + 0.06 * dice(1), back: 1.4 + 0.15 * dice(2), aside: 0.3 * side, clutch: 1, clip: REELING,
        fall: { chest: [0.9, 0.3 * side, 0], hips: [0.2, 0, 0], spin: 0.8 * side, legs: [0.8, 0.55], uneven: 0.5, upright: 0.05, arms: "wide", armsUntil: 0.5, topple: [-0.5, 0.3 * side] },
      };
    case "slumped":
      return {
        style, gives: 0.08, back: 0, aside: 0, clutch: 0, clip: NOTHING,
        fall: { chest: [1.9 + 0.4 * dice(1), 0.6 * side, 0.7], hips: [0.8, 0.2 * side, 0.3], spin: 1.2 * side, legs: [0, 0.1], uneven: 1, upright: 0, arms: "wide", armsUntil: 0.35, topple: [0, 0] },
      };
    default:
      return {
        style: "dropped", gives: 0.08, back: 0, aside: 0, clutch: 0, clip: NOTHING,
        fall: { chest: [0.7 + 0.3 * dice(1), 0.35 * side, 0], hips: [0.2, 0.1 * side, 0], spin: 1.4 * side, legs: [0.35, 0.2], uneven: 0.5, upright: 0.05, arms: "loose", armsUntil: 0, topple: [0.5 * dice(2), 0.6 * side] },
      };
  }
}

/** The same move turned the other way. */
const mirrored = (clip: Clip): Clip => clip.map(([t, p]) => [t, { ...p, ...(p.twist !== undefined && { twist: -p.twist }), ...(p.bend !== undefined && { bend: -p.bend }), ...(p.headYaw !== undefined && { headYaw: -p.headYaw }) }]);
