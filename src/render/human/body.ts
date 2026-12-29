/**
 * Shapes one human body: mixes ancestry, age, muscle and face shapes, scales it to the fighters'
 * size, curls the fingers, and works out where every joint is and which way it bends.
 * The result is a body in its "tailor's dummy" pose (arms out at an angle); clothes and armour are
 * fitted to it in that pose and then everything is hung on the same skeleton.
 */
import * as THREE from "three";
import { humanData, type HumanData } from "./data";

export type Ancestry = "caucasian" | "african" | "asian";
export interface BodySpec {
  ancestry: Partial<Record<Ancestry, number>>;
  /** 0 = about 25 years old, 1 = old. 0.3 is a weathered veteran. */
  age: number;
  /** A woman (always young: age is left out). */
  woman?: boolean;
  /** 0 = ordinary, 1 = as muscular as people get. */
  muscle: number;
  /** -1 = lean, 0 = average, 1 = heavy. */
  weight: number;
  /** Extra face and body shapes by name, usually 0 to 1. */
  shapes: Record<string, number>;
  /** What each hand is shaped for. [right, left] */
  grip: [HandShape, HandShape];
}
/** "fist" closes round a handle; "cradle" is open under a gun's stock; "loose" is empty. */
export type HandShape = "fist" | "cradle" | "loose";

/** Height of the hip joint above the ground with straight legs. Fixes the size of every fighter. */
export const HIP_HEIGHT = 0.985;
const BUILD = 3000; // steps per MakeHuman decimetre in the packed file

export const SIDES = ["R", "L"] as const;
export type Side = (typeof SIDES)[number];

export class Body {
  readonly data: HumanData;
  /** Points in metres, feet on y = 0, facing +Z. Skin first, then helper points. */
  readonly pos: Float32Array;
  readonly normal: Float32Array;
  readonly joint = new Map<string, THREE.Vector3>();
  /** The resting frame of each bone: its origin and which way its axes point (limbs run along -Y). */
  readonly frames = new Map<string, THREE.Matrix4>();
  /** Where the middle of the closed fist is, in the hand's own frame, and the handle's radius it fits. */
  readonly fist: Record<Side, THREE.Vector3> = { R: new THREE.Vector3(), L: new THREE.Vector3() };
  readonly scale: number;

  constructor(spec: BodySpec) {
    const d = (this.data = humanData());
    const n = d.points + d.joints.length;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < p.length; i++) p[i] = d.base[i];
    const add = (name: string, amount: number) => {
      const s = d.shapes.get(name);
      if (!s || Math.abs(amount) < 1e-3) return;
      const m = s.i.length;
      for (let k = 0; k < m; k++) {
        const at = s.i[k] * 3;
        p[at] += s.d[k] * amount;
        p[at + 1] += s.d[m + k] * amount;
        p[at + 2] += s.d[2 * m + k] * amount;
      }
    };
    const total = Object.values(spec.ancestry).reduce((a, b) => a + (b ?? 0), 0) || 1;
    if (spec.woman) {
      for (const [race, share] of Object.entries(spec.ancestry)) add(`woman-${race}`, (share ?? 0) / total);
      const thin = Math.max(0, -spec.weight);
      add("woman-average", (1 - spec.muscle) * (1 - thin));
      add("woman-lean", (1 - spec.muscle) * thin);
      add("woman-strong", spec.muscle);
    } else for (const [race, share] of Object.entries(spec.ancestry)) {
      add(`${race}-young`, ((share ?? 0) / total) * (1 - spec.age));
      add(`${race}-old`, ((share ?? 0) / total) * spec.age);
    }
    if (!spec.woman) build(spec, add);
    for (const [name, amount] of Object.entries(spec.shapes)) add(name, amount);

    // Into metres: soles on the ground, hips over the origin, everyone's hips at the same height.
    let floor = Infinity;
    for (let i = 0; i < d.body; i++) floor = Math.min(floor, p[i * 3 + 1]);
    const jointAt = (name: string) => (d.points + d.joints.indexOf(name)) * 3;
    const hip = jointAt("thigh.L");
    const s = HIP_HEIGHT / (p[hip + 1] - floor), z0 = p[hip + 2];
    this.scale = s * BUILD; // metres per MakeHuman decimetre
    for (let i = 0; i < n; i++) {
      p[i * 3] *= s;
      p[i * 3 + 1] = (p[i * 3 + 1] - floor) * s;
      p[i * 3 + 2] = (p[i * 3 + 2] - z0) * s;
    }
    d.joints.forEach((name, k) => this.joint.set(name, new THREE.Vector3().fromArray(p, (d.points + k) * 3)));
    this.pos = p.subarray(0, d.points * 3);
    this.makeFrames();
    this.curl("R", spec.grip[0]);
    this.curl("L", spec.grip[1]);
    this.normal = this.computeNormals();
  }

  at(name: string): THREE.Vector3 {
    return this.joint.get(name)!;
  }

  /** How long a limb segment is. */
  length(from: string, to: string) {
    return this.at(from).distanceTo(this.at(to));
  }

  private makeFrames() {
    const j = (n: string) => this.at(n);
    const set = (name: string, o: THREE.Vector3, m = new THREE.Matrix4()) => this.frames.set(name, m.clone().setPosition(o));
    const hips = j("thigh.R").clone().add(j("thigh.L")).multiplyScalar(0.5);
    set("hips", hips);
    set("spine", j("spine"));
    set("chest", j("chest"));
    set("neck", j("neck"));
    set("head", j("head"));
    for (const s of SIDES) {
      // Legs: straight down the bone, knees bending forwards.
      const x = new THREE.Vector3(1, 0, 0);
      set(`thigh.${s}`, j(`thigh.${s}`), limbFrame(j(`thigh.${s}`), j(`shin.${s}`), x));
      set(`shin.${s}`, j(`shin.${s}`), limbFrame(j(`shin.${s}`), j(`foot.${s}`), x));
      set(`foot.${s}`, j(`foot.${s}`));
      // Arms: the elbow's hinge is square to the plane the slightly bent arm lies in.
      const upper = j(`fore.${s}`).clone().sub(j(`upper.${s}`)), fore = j(`hand.${s}`).clone().sub(j(`fore.${s}`));
      const hinge = new THREE.Vector3().crossVectors(fore, upper).normalize();
      const upperFrame = limbFrame(j(`upper.${s}`), j(`fore.${s}`), hinge);
      set(`upper.${s}`, j(`upper.${s}`), upperFrame);
      set(`fore.${s}`, j(`fore.${s}`), limbFrame(j(`fore.${s}`), j(`hand.${s}`), hinge));
      // The rounded cap of the shoulder turns half as far as the arm does.
      const half = new THREE.Quaternion().setFromRotationMatrix(upperFrame).slerp(new THREE.Quaternion(), 0.5);
      set(`shoulder.${s}`, j(`upper.${s}`), new THREE.Matrix4().makeRotationFromQuaternion(half));
      // Hand: -Y towards the knuckles, +Z out of the thumb side of the fist.
      const across = j(`finger2-1.${s}`).clone().sub(j(`finger5-1.${s}`));
      const knuckle = j(`finger3-1.${s}`);
      const palm = new THREE.Vector3().crossVectors(across, knuckle.clone().sub(j(`hand.${s}`))).normalize();
      set(`hand.${s}`, j(`hand.${s}`), limbFrame(j(`hand.${s}`), knuckle, palm));
      // Forearm skin near the wrist turns with the hand.
      const hz = new THREE.Vector3().setFromMatrixColumn(this.frames.get(`hand.${s}`)!, 2);
      const down = fore.clone().normalize();
      const z = hz.addScaledVector(down, -hz.dot(down)).normalize();
      set(`twist.${s}`, j(`fore.${s}`), new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(down.clone().negate(), z), down.clone().negate(), z));
    }
  }

  /** Close a hand: each finger joint folds in turn, taking the rest of the finger with it. */
  private curl(s: Side, shape: HandShape) {
    const d = this.data, frame = this.frames.get(`hand.${s}`)!;
    const wrist = this.at(`hand.${s}`);
    const palmX = new THREE.Vector3().setFromMatrixColumn(frame, 0).multiplyScalar(s === "R" ? 1 : -1); // out of the palm
    const thumbZ = new THREE.Vector3().setFromMatrixColumn(frame, 2);
    const knuckles = new THREE.Vector3().setFromMatrixColumn(frame, 1).negate();
    const moves = new Map<number, THREE.Matrix4>(), amount = shape === "loose" ? 0.55 : 1, open = shape === "cradle";
    for (let f = 1; f <= 5; f++) {
      const chain = [1, 2, 3, 4].map((k) => this.at(`finger${f}-${k}.${s}`).clone());
      const dir = chain[1].clone().sub(chain[0]).normalize();
      // Fingers fold about an axis across the palm, far enough to close round a handle as thick as a broomstick.
      const axis = new THREE.Vector3().crossVectors(dir, palmX).normalize();
      const bend = open ? [0.88 + (f - 2) * 0.04, 0.6, 0.35] : [1.12 + (f - 2) * 0.05, 1.25, 1.0];
      const m = new THREE.Matrix4();
      for (let k = 0; k < 3; k++) {
        const at = chain[k].clone().applyMatrix4(m), turn = new THREE.Quaternion();
        if (f === 1) {
          // The thumb comes round the other side of the handle and lies over the fingers.
          const [out, on, up] = (open ? THUMB_OPEN : THUMB)[k], now = chain[k + 1].clone().applyMatrix4(m).sub(at).normalize();
          turn.setFromUnitVectors(now, palmX.clone().multiplyScalar(out).addScaledVector(knuckles, on).addScaledVector(thumbZ, up).normalize());
          turn.slerp(new THREE.Quaternion(), 1 - amount);
        } else turn.setFromAxisAngle(axis, bend[k] * amount);
        const step = new THREE.Matrix4().makeTranslation(at).multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn)).multiply(new THREE.Matrix4().makeTranslation(at.clone().negate()));
        m.premultiply(step);
        moves.set(d.bones.indexOf(`finger${f}-${k + 1}.${s}`), m.clone());
      }
      for (let k = 0; k < 4; k++) this.at(`finger${f}-${k + 1}.${s}`).copy(chain[k]).applyMatrix4(moves.get(d.bones.indexOf(`finger${f}-${Math.min(3, Math.max(1, k))}.${s}`))!);
    }
    const v = new THREE.Vector3(), out = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i < d.body; i++) {
      let touched = false;
      out.set(0, 0, 0);
      v.fromArray(this.pos, i * 3);
      for (let k = 0; k < 4; k++) {
        const w = d.weight[i * 4 + k] / 255, m = moves.get(d.bone[i * 4 + k]);
        if (!w) continue;
        if (m) touched = true;
        out.addScaledVector(m ? t.copy(v).applyMatrix4(m) : v, w);
      }
      if (touched) out.toArray(this.pos, i * 3);
    }
    // The handle sits in the crook of the fingers: between the middle of the palm and the bent middle finger.
    const inPalm = this.at(`finger3-1.${s}`).clone().lerp(wrist, open ? 0.42 : 0.18).addScaledVector(palmX, open ? 0.042 : 0.028);
    this.fist[s].copy(inPalm).applyMatrix4(frame.clone().invert());
    this.fist[s].z = 0;
  }

  private computeNormals(): Float32Array {
    const { faces } = this.data, p = this.pos, n = new Float32Array(p.length);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let f = 0; f < faces.length; f += 4) {
      const [i, j, k, l] = [faces[f] * 3, faces[f + 1] * 3, faces[f + 2] * 3, faces[f + 3] * 3];
      a.set(p[k] - p[i], p[k + 1] - p[i + 1], p[k + 2] - p[i + 2]);
      b.set(p[l] - p[j], p[l + 1] - p[j + 1], p[l + 2] - p[j + 2]);
      a.cross(b);
      for (const v of [i, j, k, l]) {
        n[v] += a.x;
        n[v + 1] += a.y;
        n[v + 2] += a.z;
      }
    }
    for (let i = 0; i < n.length; i += 3) {
      const len = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= len;
      n[i + 1] /= len;
      n[i + 2] /= len;
    }
    return n;
  }
}

/** A man's muscle and weight, young and old. */
function build(spec: BodySpec, add: (name: string, amount: number) => void) {
  const lean = Math.max(0, -spec.weight), heavy = Math.max(0, spec.weight), mid = 1 - lean - heavy, y = 1 - spec.age;
  add("young-average", y * (1 - spec.muscle) * mid);
  add("young-lean", y * (1 - spec.muscle) * lean);
  add("young-heavy", y * (1 - spec.muscle) * heavy);
  add("young-strong", y * spec.muscle * mid);
  add("young-stronglean", y * spec.muscle * lean);
  add("young-strongheavy", y * spec.muscle * heavy);
  add("old-average", spec.age * (1 - spec.muscle));
  add("old-strong", spec.age * spec.muscle);
}

/** Which way each joint of a gripping thumb points: out from the palm, on towards the knuckles, up towards the thumb's side. */
const THUMB = [[2.6, 1.9, 1.2], [2.4, 1.9, -1.6], [-0.3, 2.4, -2.1]];
/** And of one that lies up the side of a gun's stock. */
const THUMB_OPEN = [[2.2, 0.6, 1.6], [2.2, 1.2, 1.4], [1.6, 1.4, 1.6]];

/** Axes for a limb: -Y runs from `a` to `b`, X is the hinge (as near to `hinge` as it can be). */
export function limbFrame(a: THREE.Vector3, b: THREE.Vector3, hinge: THREE.Vector3): THREE.Matrix4 {
  const y = a.clone().sub(b).normalize();
  const x = hinge.clone().addScaledVector(y, -hinge.dot(y)).normalize();
  return new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y));
}
