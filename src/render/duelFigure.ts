/**
 * The fighter's skeleton: hips, spine, chest, neck, head, arms and legs, with a real body, clothes and
 * armour hung on it (see src/render/human). The figure faces +Z; its right hand is on the -X side.
 * Poses are plain numbers (see Pose). Appearance comes from a Look; nothing here knows about the sim.
 */
import * as THREE from "three";
import { Grip, seatOf, type ArmPlace, type ArmShape, type GripTask, type HandJob, type Pin } from "./duelGrip";
import type { Look } from "./duelLook";
import { SHIELD_HOLD } from "./duelShields";
import { SIDES, type Body, type BodySpec, type Side } from "./human/body";
import { dress, type Outfit } from "./human/outfit";

const EULER = new THREE.Euler();

/** Every number that describes a body position. Angles are radians. */
export interface Pose {
  /** Hip height above the ground (standing tall is about 0.93). */
  hipsY: number;
  /** Hips shifted forward (+) or back (-), and sideways. */
  hipsZ: number;
  hipsX: number;
  /** The whole man, hips and all, turned to his right (+) so that he stands side-on. His feet stay where they are. */
  turn: number;
  /** Spine: bend forward (+), tilt sideways, and turn the chest (+ brings the right shoulder forward). */
  lean: number;
  bend: number;
  twist: number;
  headPitch: number;
  headYaw: number;
  /** Right arm: raise forward, roll the forearm in across the body, lift out sideways, bend the elbow. */
  rRaise: number;
  rSweep: number;
  rOut: number;
  rElbow: number;
  /** Left arm, same again. */
  lRaise: number;
  lSweep: number;
  lOut: number;
  lElbow: number;
  /** Which way the weapon points: 0 straight up, 1.57 level at the enemy, 3.14 at the ground. */
  blade: number;
  /** Weapon tipped over sideways: to his right (+) or across to his left (-). */
  bladeRoll: number;
  /** How far the weapon is steered to point at the enemy however the body is turned (0 to 1). */
  aim: number;
  /** Shield tipped back to face upwards (+), and swung round to the fighter's left (+) to knock a blow aside. */
  shieldTilt: number;
  shieldTurn: number;
  /** Right foot off the ground in a kick (0 to 1), and how high and how far towards the enemy it is then. */
  kick: number;
  kickY: number;
  kickZ: number;
}

export const POSE_KEYS: (keyof Pose)[] = ["hipsY", "hipsZ", "hipsX", "turn", "lean", "bend", "twist", "headPitch", "headYaw", "rRaise", "rSweep", "rOut", "rElbow", "lRaise", "lSweep", "lOut", "lElbow", "blade", "bladeRoll", "aim", "shieldTilt", "shieldTurn", "kick", "kickY", "kickZ"];

interface Limb {
  side: Side;
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  end: THREE.Object3D;
  /** Lengths of the two bones. */
  a: number;
  b: number;
}

/** How a weapon is held (worked out once per weapon by the Fighter). */
export interface GripStyle {
  seat: THREE.Quaternion;
  seatLeft: THREE.Quaternion;
  /** How the right hand sits when he aims (a gun's stock is gripped more slantwise then). */
  seatAiming: THREE.Quaternion;
  /** How freely each hand turns round the handle (radians). */
  turn: number;
  turnLeft: number;
  /** How far the left hand may slide down or up from its usual place (metres). */
  slide: [number, number];
  /** Where the left hand holds, off the line through the right hand (weapon's frame). */
  aside?: THREE.Vector3;
  /** How far the left wrist bends back to carry it on the palm (radians). */
  cock: number;
  /** Can be held thumb-backwards (a spear raised over the shoulder). */
  flips: boolean;
  /** Where the weapon starts and ends along itself, and whether it is held right up against him (a gun, a bow). */
  ends: [number, number];
  close: boolean;
}
/** What the hands are doing this instant. */
export interface Holding {
  dt: number;
  weapon: THREE.Object3D;
  grip: GripStyle;
  /** "bow": the weapon is in the left hand. */
  kind: "normal" | "bow";
  /** Nothing in either hand: the arms stay just as the pose has them. */
  bare?: boolean;
  /** The left hand is on the weapon too, this far along it (metres from the right). */
  both: boolean;
  along: number;
  /** How exactly the weapon has to stay where it is: 1 for a levelled gun or a drawn bow. */
  firm: number;
  /** How far a gun is up at his shoulder, 0 to 1. */
  aiming: number;
  /** Where the weapon is touching something, or about to. */
  pin: Pin | null;
  /** Where an elbow should be (a point in the world) and how much that matters, 0 to 1. Otherwise the pose decides. */
  elbows: Partial<Record<Side, { at: THREE.Vector3; pull: number }>>;
  /** The right hand is somewhere else: at a point, closed round something running along `axis`, knuckles facing `front`. */
  right: { at: THREE.Vector3; axis: THREE.Vector3; front?: THREE.Vector3 } | null;
  /** The same for the left hand, when it lets go of a gun to load it. */
  left?: { at: THREE.Vector3; axis: THREE.Vector3 } | null;
}
/** How far a held thing gives way before it matters: metres, radians of tilt, radians of roll. */
const LOOSE = { move: 0.07, tilt: 0.16, roll: 0.5 }, PINNED = { move: 0.1, tilt: 0.3, roll: 0.5 }, FIRM = { move: 0.006, tilt: 0.02, roll: 0.03 };
const CARRY = { move: 0.035, tilt: 0.25, roll: 0.3 }, REACHING = { move: 0.012, tilt: 0.6, roll: 9 }, STRING = { move: 0.004, tilt: 0.25, roll: 0.25 };
const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), SQUARE = seatOf(UP, new THREE.Vector3(0, 0, 1));
/** What an arm is busy with, how much of the move over to it is left (1 to 0), and how it was bent in this picture and the last. */
const newHabit = () => ({ doing: "", left: 0, now: [0, 1, 2].map(() => new THREE.Quaternion()), was: [0, 1, 2].map(() => new THREE.Quaternion()) });
const newPlace = (): ArmPlace => ({ elbow: new THREE.Vector3(), wrist: new THREE.Vector3(), hinge: new THREE.Vector3(), hand: new THREE.Quaternion() });

const bone = (parent: THREE.Object3D, name: string, p: THREE.Vector3) => {
  const g = new THREE.Bone();
  g.name = name;
  g.position.copy(p);
  parent.add(g);
  return g;
};
/** From the wrist to the knuckles of a fist (metres). */
const KNUCKLES = 0.1;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class Figure {
  readonly root = new THREE.Group();
  /** Holds the skeleton. */
  readonly body = new THREE.Group();
  readonly hips: THREE.Object3D;
  readonly spine: THREE.Object3D;
  readonly chest: THREE.Object3D;
  readonly neck: THREE.Object3D;
  readonly head: THREE.Object3D;
  readonly armR: Limb;
  readonly armL: Limb;
  readonly legR: Limb;
  readonly legL: Limb;
  /** Weapons are attached here. */
  readonly gripR = new THREE.Group();
  readonly gripL = new THREE.Group();
  /** How high the ankle joint sits above the sole. */
  readonly ankle: number;
  readonly outfit: Outfit;
  /** The hard things on each bone (helmets, buckles, quivers). */
  readonly fixtures = new Map<THREE.Bone, THREE.Object3D[]>();
  private readonly human: Body;
  private bones = new Map<string, THREE.Bone>();
  private shield: THREE.Group | null = null;
  private q1 = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private m1 = new THREE.Matrix4();
  private m2 = new THREE.Matrix4();

  /** `seed` gives each warrior his own face; `grip` is what his hands are shaped to hold. */
  constructor(readonly look: Look, sideColor: string, strength: number, seed: string, grip: BodySpec["grip"]) {
    this.outfit = dress(look, sideColor, strength, seed, grip);
    const h = (this.human = this.outfit.body), at = (n: string) => h.at(n).clone();
    this.root.add(this.body);
    // The skeleton, with the same joints as the body that was just shaped.
    const hipsAt = new THREE.Vector3().setFromMatrixPosition(h.frames.get("hips")!);
    const add = (parent: THREE.Object3D, name: string, p: THREE.Vector3) => {
      const b = bone(parent, name, p);
      this.bones.set(name, b);
      return b;
    };
    this.hips = add(this.body, "hips", hipsAt);
    this.spine = add(this.hips, "spine", at("spine").sub(hipsAt));
    this.chest = add(this.spine, "chest", at("chest").sub(at("spine")));
    this.neck = add(this.chest, "neck", at("neck").sub(at("chest")));
    this.head = add(this.neck, "head", at("head").sub(at("neck")));
    const down = (len: number) => new THREE.Vector3(0, -len, 0);
    const limb = (s: Side, parent: THREE.Object3D, from: THREE.Vector3, names: [string, string, string]): Limb => {
      const [u, l, e] = names.map((n) => `${n}.${s}`), a = h.length(u, l), b = h.length(l, e);
      const upper = add(parent, u, at(u).sub(from)), lower = add(upper, l, down(a));
      if (names[2] === "foot") return { side: s, upper, lower, end: add(lower, e, down(b)), a, b };
      const end = new THREE.Group();
      end.position.copy(down(b));
      lower.add(end);
      add(end, e, new THREE.Vector3());
      add(lower, `twist.${s}`, new THREE.Vector3());
      add(parent, `shoulder.${s}`, at(u).sub(from));
      return { side: s, upper, lower, end, a, b };
    };
    this.armR = limb("R", this.chest, at("chest"), ["upper", "fore", "hand"]);
    this.armL = limb("L", this.chest, at("chest"), ["upper", "fore", "hand"]);
    this.legR = limb("R", this.hips, hipsAt, ["thigh", "shin", "foot"]);
    this.legL = limb("L", this.hips, hipsAt, ["thigh", "shin", "foot"]);
    for (const s of SIDES) for (const f of ["skirtF", "skirtB"]) add(this.hips, `${f}.${s}`, at(`thigh.${s}`).sub(hipsAt));
    this.ankle = h.at("foot.L").y;
    this.armR.end.add(this.gripR);
    this.armL.end.add(this.gripL);

    // Hang everything that bends on the skeleton.
    const names = h.data.bones, bones = names.map((n) => this.bones.get(n) ?? this.bones.get("hips")!);
    const rest = names.map((n) => {
      const frame = h.frames.get(n) ?? h.frames.get(n.replace(/skirt[FB]/, "thigh"));
      const m = frame ? frame.clone() : new THREE.Matrix4();
      if (n.startsWith("skirt")) m.makeTranslation(h.at(n.replace(/skirt[FB]/, "thigh")));
      return m.invert();
    });
    const skeleton = new THREE.Skeleton(bones, rest);
    for (const piece of this.outfit.pieces) {
      const m = new THREE.SkinnedMesh(piece.geometry, piece.material);
      m.name = piece.name;
      m.castShadow = piece.shadow !== false;
      m.receiveShadow = true;
      m.frustumCulled = false;
      this.root.add(m);
      m.bind(skeleton, new THREE.Matrix4());
    }
    // Hard things that ride on one bone: helmets, buckles, quivers. They are modelled around the resting body.
    for (const { bone: name, object } of this.outfit.fixed) {
      const holder = new THREE.Group();
      holder.applyMatrix4(h.frames.get(name)!.clone().invert());
      holder.add(object);
      this.bones.get(name)!.add(holder);
      this.fixtures.set(this.bones.get(name)!, [...(this.fixtures.get(this.bones.get(name)!) ?? []), holder]);
    }
    if (this.outfit.shield) {
      this.shield = this.outfit.shield;
      this.armL.lower.add(this.shield);
    }
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh)) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  /** Put the body in a pose. Legs are placed separately with placeFoot. */
  setPose(p: Pose) {
    this.hips.position.set(p.hipsX, p.hipsY, p.hipsZ);
    this.spine.rotation.set(p.lean * 0.5, p.twist * 0.35, p.bend * 0.5);
    this.chest.rotation.set(p.lean * 0.5, p.twist * 0.65, p.bend * 0.5);
    const nod = p.headPitch - p.lean * 0.6, turn = p.headYaw - p.twist * 0.8 + p.turn, tilt = -p.bend * 0.6;
    this.neck.rotation.set(nod * 0.45, turn * 0.45, tilt * 0.45);
    this.head.rotation.set(nod * 0.55, turn * 0.55, tilt * 0.55);
    this.armR.upper.rotation.set(-p.rRaise, p.rSweep, -p.rOut);
    this.armR.lower.rotation.set(-p.rElbow, 0, 0);
    this.armL.upper.rotation.set(-p.lRaise, -p.lSweep, p.lOut);
    this.armL.lower.rotation.set(-p.lElbow, 0, 0);
    // Shoulders lift as the arm goes up past level.
    for (const [arm, raise, out] of [[this.armR, p.rRaise, p.rOut], [this.armL, p.lRaise, p.lOut]] as const) {
      const up = THREE.MathUtils.smoothstep(Math.max(raise, out), 0.9, 2.6), rest = this.human.at(`upper.${arm.side}`), c = this.human.at("chest");
      arm.upper.position.set((rest.x - c.x) * (1 - up * 0.12), rest.y - c.y + up * 0.055, rest.z - c.z + THREE.MathUtils.smoothstep(raise, 0.4, 1.5) * 0.02);
      this.bones.get(`shoulder.${arm.side}`)!.position.copy(arm.upper.position);
    }
    // Turn the wrist so the weapon points where the pose asks, whatever the arm is doing.
    this.gripR.position.set(0, -0.085, 0);
    this.gripL.position.set(0, -0.085, 0);
    this.gripR.rotation.set(p.blade + p.rRaise + p.rElbow - p.lean, 0, p.bladeRoll);
    this.gripL.rotation.set(0, 0, 0);
    this.shield?.position.set(0.07, -0.16, 0);
  }

  /**
   * Bend one leg so its ankle lands on a point given in the fighter's own frame
   * (x sideways, y up, z forward, measured from the spot on the ground under him).
   * `turnOut` points the toes, and the knee with them, away from straight ahead.
   */
  placeFoot(leg: Limb, x: number, y: number, z: number, toePitch: number, turnOut = 0, roll = 0) {
    const to = this.tmp.set(x, y, z).sub(this.hips.position).sub(leg.upper.position);
    const d = clamp(to.length(), 0.2, leg.a + leg.b - 0.002), dir = to.normalize();
    const pole = new THREE.Vector3(Math.sin(turnOut * 0.7), 0, Math.cos(turnOut * 0.7));
    const side = new THREE.Vector3().crossVectors(dir, pole).negate().normalize();
    const inner = Math.acos(clamp((leg.a * leg.a + d * d - leg.b * leg.b) / (2 * leg.a * d), -1, 1));
    const knee = Math.PI - Math.acos(clamp((leg.a * leg.a + leg.b * leg.b - d * d) / (2 * leg.a * leg.b), -1, 1));
    const yAxis = dir.clone().negate();
    this.q1.setFromRotationMatrix(this.m1.makeBasis(side, yAxis, new THREE.Vector3().crossVectors(side, yAxis)));
    leg.upper.quaternion.copy(this.q1).multiply(this.q2.setFromEuler(EULER.set(-inner, 0, 0)));
    leg.lower.rotation.set(knee, 0, 0);
    // The sole stays flat on the ground (or tips onto the toes), whatever the leg is doing.
    this.q1.copy(leg.upper.quaternion).multiply(leg.lower.quaternion).invert();
    leg.end.quaternion.copy(this.q1.multiply(this.q2.setFromEuler(EULER.set(toePitch, turnOut, roll, "YXZ"))));
    EULER.order = "XYZ";
  }

  /**
   * How far his head, hair and headgear stick out to his right between two heights (metres, measured from the
   * joint at the top of his neck). An archer draws the string back beside this, not through it.
   */
  headRoom(low: number, high: number): number {
    const joint = this.human.at("head"), head = this.human.data.bones.indexOf("head"), p = this.tmp;
    let out = 0;
    const look = (pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, counts: (i: number) => boolean, at?: THREE.Matrix4) => {
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i);
        if (at) p.applyMatrix4(at);
        p.sub(joint);
        if (p.y > low && p.y < high && Math.abs(p.z) < 0.14 && -p.x > out && counts(i)) out = -p.x;
      }
    };
    for (const { geometry: g } of this.outfit.pieces) {
      const index = g.getAttribute("skinIndex"), weight = g.getAttribute("skinWeight");
      look(g.getAttribute("position"), (i) => [0, 1, 2, 3].some((k) => index.getComponent(i, k) === head && weight.getComponent(i, k) > 0.5));
    }
    for (const holder of this.fixtures.get(this.head as THREE.Bone) ?? []) {
      holder.updateMatrixWorld(true);
      const from = this.m1.copy(holder.matrixWorld).invert().clone();
      holder.traverse((m) => m instanceof THREE.Mesh && look(m.geometry.getAttribute("position"), () => true, from.clone().multiply(m.matrixWorld)));
    }
    return out;
  }

  /** Where his right eye is, in the world. */
  eye(out: THREE.Vector3): THREE.Vector3 {
    this.head.updateWorldMatrix(true, false);
    return this.head.localToWorld(out.copy(this.human.at("eye.R")).sub(this.human.at("head")));
  }
  /** Cheek down on the stock of a gun pointing `ahead`: neck forward, chin up again, head over to the right. */
  cheekDown(ahead: THREE.Vector3, amount: number) {
    const left = new THREE.Vector3(0, 1, 0).cross(ahead).normalize();
    for (const [part, nod, tilt] of [[this.neck, 0.62, 0.18], [this.head, -0.52, 0.2]] as const) {
      part.updateWorldMatrix(true, false);
      // A turn about a direction in the world, made by this joint.
      const holder = part.parent!.getWorldQuaternion(new THREE.Quaternion()), turn = new THREE.Quaternion().setFromAxisAngle(ahead, tilt * amount).multiply(this.q1.setFromAxisAngle(left, nod * amount));
      part.quaternion.premultiply(holder.clone().invert().multiply(turn).multiply(holder));
    }
  }

  /** The shield on his arm, if he carries one (for collision checks). */
  get shieldObject(): THREE.Object3D | null {
    return this.shield;
  }

  /**
   * Keep the shield upright and facing the enemy however the arm holding it is bent
   * (`yaw` is the way the fighter faces; `slack` lets it hang with the arm of a dying man;
   * `tilt` and `turn` angle it to catch a high blow or sweep one aside).
   */
  faceShield(yaw: number, slack: number, tilt = 0, turn = 0) {
    if (!this.shield) return;
    this.armL.lower.getWorldQuaternion(this.q1).invert();
    this.q2.setFromEuler(EULER.set(0.08 - tilt, yaw + 0.3 + turn, 0, "YXZ"));
    EULER.order = "XYZ";
    this.shield.quaternion.slerp(this.q1.multiply(this.q2), 1 - slack);
  }

  /** While he shoots, his shield hangs on his back. */
  slingShield(slung: boolean) {
    if (!this.shield) return;
    this.shieldRest ??= this.shield.position.clone();
    if (!slung) return void this.shield.position.copy(this.shieldRest);
    const back = new THREE.Matrix4().compose(new THREE.Vector3(0, 0.0, -0.26), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, Math.PI, 0.25)), new THREE.Vector3(1, 1, 1));
    this.m1.copy(this.shield.parent!.matrixWorld).invert().multiply(this.chest.matrixWorld).multiply(back).decompose(this.shield.position, this.shield.quaternion, this.shield.scale);
  }
  private shieldRest: THREE.Vector3 | null = null;

  // ── Hands ──
  private solvers = { main: new Grip(), left: new Grip(), right: new Grip() };
  /** He is out of the picture, so his hands needn't be worked out afresh for every one. */
  unseen = false;
  /** He is small in the picture and drawn plainly (see squad/lighter.ts). */
  small = false;
  private places: [ArmPlace, ArmPlace] = [newPlace(), newPlace()];
  /** What each arm did last, so that letting go and taking hold are movements and not jumps. */
  private habits = { R: newHabit(), L: newHabit() };
  /** True when the right hand last came back to a weapon that the left had kept hold of. */
  private comesBack = false;
  /** How far the right hand has turned round to hold a spear thumb-backwards (0 to 1; below 0 = not known yet), now and a picture ago. */
  private flip = -1;
  private flipWas = -1;

  /** Forget what the arms were doing (after a jump in time). */
  forget() {
    this.letGo();
    this.habits.R.doing = this.habits.L.doing = "";
  }
  /** He is about to hold something else: the arms move over to it from where they are. */
  letGo() {
    for (const s of Object.values(this.solvers)) s.forget();
    this.flip = -1;
  }

  /**
   * Close the hands round what they hold. The pose has put the weapon (and shield) roughly where the move wants
   * them; this finds how real arms would hold them there (see duelGrip) and moves arms, weapon and shield to suit.
   * `again` = a second go at the same picture, after something has pushed the weapon.
   */
  settle(o: Holding, again: boolean) {
    this.root.updateMatrixWorld(true);
    if (again) this.flip = this.flipWas;
    else this.flipWas = this.flip;
    const solvers = this.solvers, [right, left] = this.places;
    for (const g of Object.values(solvers)) (g.unseen = this.unseen), (g.small = this.small);
    const inChest = (m: THREE.Matrix4, at: THREE.Vector3, turn: THREE.Quaternion) => this.m2.copy(this.chest.matrixWorld).invert().multiply(m).decompose(at, turn, this.tmp);
    const task: GripTask = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), give: LOOSE, pin: null, ends: null, hands: [] };
    const job = (arm: Limb, seat: THREE.Quaternion, turn: number, at = 0, slide: [number, number] = [0, 0], flip = 0): HandJob => ({ arm: this.shape(arm), seat, turn, at, slide, flip, hinge: new THREE.Vector3(1, 0, 0).applyQuaternion(arm.upper.quaternion) });
    const lean = (hand: HandJob, at: THREE.Vector3) => {
      const elbow = o.elbows[hand.arm.side > 0 ? "R" : "L"];
      if (!elbow) return hand;
      const from = this.chest.worldToLocal(elbow.at.clone()).sub(hand.arm.shoulder), hinge = at.clone().sub(hand.arm.shoulder).cross(from).normalize();
      if (hinge.dot(hand.hinge) < -0.9) hand.hinge.negate();
      hand.hinge.lerp(hinge, elbow.pull).normalize();
      hand.wring = 0.6 * elbow.pull;
      return hand;
    };
    const world = () => new THREE.Matrix4().compose(task.at, task.turn, ONE).premultiply(this.chest.matrixWorld);
    const shieldAt = this.shield ? this.shield.matrixWorld.clone() : null, gripR = this.gripR.matrixWorld.clone(), gripL = this.gripL.matrixWorld.clone();
    let leftDoes = "free", rightDoes = "free";

    // The weapon, in one hand or both.
    const { weapon, grip } = o, inHand = o.kind === "bow" ? gripL : gripR, holder = o.kind === "bow" ? this.gripL : this.gripR;
    inChest(weapon.matrixWorld, task.at, task.turn);
    const held = o.pin?.hold ?? 0, blend = (part: "move" | "tilt" | "roll") => {
      const loose = LOOSE[part] + (PINNED[part] - LOOSE[part]) * held;
      return loose * (FIRM[part] / loose) ** o.firm;
    };
    task.give = { move: blend("move"), tilt: blend("tilt"), roll: blend("roll") };
    task.pin = o.pin;
    task.ends = grip.close ? null : grip.ends;
    task.byFace = o.firm > 0;
    if (o.kind === "bow") task.hands.push(job(this.armL, grip.seat, 0.35));
    else if (!o.right) {
      if (grip.flips) {
        // A spear pointing away behind the crook of his elbow is held thumb-backwards.
        const crook = this.tmp.set(0, 0, 1).applyQuaternion(this.armR.lower.quaternion).applyQuaternion(this.armR.upper.quaternion).dot(new THREE.Vector3(0, 1, 0).applyQuaternion(task.turn));
        // Once turned over it stays so while his hand is up: he doesn't keep changing his grip in the middle of a throw.
        const raised = this.flip > 0 && task.at.y > this.armR.upper.position.y + 0.1;
        const want = !o.both && (raised || crook < (this.flip > 0.5 ? 0.15 : -0.25)) ? 1 : 0;
        this.flip = this.flip < 0 || o.dt <= 0 ? want : this.flip + clamp(want - this.flip, -o.dt * 6, o.dt * 6);
      } else this.flip = 0;
      task.hands.push(lean(job(this.armR, grip.seat.clone().slerp(grip.seatAiming, o.aiming), grip.turn, 0, [0, 0], this.flip), task.at));
    }
    if (o.both) {
      const under = lean(job(this.armL, grip.seatLeft, grip.turnLeft, o.along, grip.slide), this.tmp.set(0, o.along, 0).applyQuaternion(task.turn).add(task.at));
      under.cock = grip.cock;
      under.aside = grip.aside;
      task.hands.push(under);
    }
    if (o.bare) {
      this.makeFist(this.armR);
      if (!o.left) this.makeFist(this.armL);
      rightDoes = leftDoes = "fist";
    } else if (task.hands.length) {
      const list = o.kind === "bow" ? [left] : o.right ? [left] : [right, left];
      solvers.main.solve(task, list, o.dt, again);
      if (o.kind !== "bow" && !o.right) {
        this.bendTo(this.armR, right);
        rightDoes = weapon.uuid;
      }
      if (o.both || o.kind === "bow") {
        this.bendTo(this.armL, left);
        leftDoes = weapon.uuid;
      }
      inHand.copy(world().multiply(weapon.matrix.clone().invert()));
    }
    // The right hand busy with something else: loading, or drawing a bowstring.
    if (o.right) {
      this.m1.compose(o.right.at, this.q1.setFromUnitVectors(UP, o.right.axis), ONE);
      const other: GripTask = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), give: o.right.front ? STRING : REACHING, pin: null, ends: null, byFace: true, hands: [job(this.armR, SQUARE, o.right.front ? 0.6 : 9)] };
      if (o.right.front) this.m1.makeBasis(new THREE.Vector3().crossVectors(o.right.axis, o.right.front), o.right.axis, o.right.front).setPosition(o.right.at);
      inChest(this.m1, other.at, other.turn);
      lean(other.hands[0], other.at);
      solvers.right.solve(other, [right], o.dt, again);
      this.bendTo(this.armR, right);
      rightDoes = "busy";
    } else solvers.right.forget();
    if (o.kind === "bow" && !o.right) this.relax(this.armR);
    // The shield.
    if (o.kind !== "bow" && !o.both && shieldAt && this.look.shield !== "none") {
      const hold = SHIELD_HOLD[this.look.shield];
      inChest(shieldAt, task.at, task.turn);
      const at = new THREE.Vector3(...hold.fist), carry: GripTask = { at: at.applyQuaternion(task.turn).add(task.at), turn: task.turn, give: CARRY, pin: null, ends: null, hands: [job(this.armL, seatOf(new THREE.Vector3(...hold.axis), new THREE.Vector3(...hold.fingers)), 0.35)] };
      solvers.left.solve(carry, [left], o.dt, again);
      this.bendTo(this.armL, left);
      task.at.copy(carry.at).sub(this.tmp.set(...hold.fist).applyQuaternion(carry.turn));
      shieldAt.copy(world());
      leftDoes = "shield";
    } else if (o.left && !o.both) {
      const other: GripTask = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), give: REACHING, pin: null, ends: null, byFace: true, hands: [job(this.armL, SQUARE, 9)] };
      inChest(this.m1.compose(o.left.at, this.q1.setFromUnitVectors(UP, o.left.axis), ONE), other.at, other.turn);
      solvers.left.solve(other, [left], o.dt, again);
      this.bendTo(this.armL, left);
      leftDoes = "busy";
    } else solvers.left.forget();
    if (leftDoes === "free") this.relax(this.armL);
    // Moving over to something new, a hand takes what it holds along with it. Not if the other hand has it already, though: a
    // rifle stays where it is while his right hand comes back to it from the bolt.
    if (!again && this.habits.R.doing !== rightDoes) this.comesBack = this.habits.L.doing === weapon.uuid;
    const carried = rightDoes === weapon.uuid && !this.comesBack ? this.bones.get("hand.R")! : null, inFist = carried && this.palm(carried).invert().multiply(inHand);
    this.easeArm(this.armR, rightDoes, o.dt, again);
    this.easeArm(this.armL, leftDoes, o.dt, again);
    if (carried && this.habits.R.left > 0) inHand.copy(this.palm(carried)).multiply(inFist!);
    // The arms have moved: put what they hold where it belongs.
    const put = (g: THREE.Object3D, at: THREE.Matrix4) => {
      this.m1.copy(g.parent!.matrixWorld).invert().multiply(at).decompose(g.position, g.quaternion, g.scale);
      g.updateMatrixWorld(true);
    };
    this.chest.updateMatrixWorld(true);
    put(this.gripR, holder === this.gripR ? inHand : gripR);
    put(this.gripL, holder === this.gripL ? inHand : gripL);
    if (shieldAt) put(this.shield!, shieldAt);
  }

  private shape(arm: Limb): ArmShape {
    return { side: arm.side === "R" ? 1 : -1, shoulder: arm.upper.position, a: arm.a, b: arm.b, fist: this.human.fist[arm.side] };
  }

  /** Put an arm where the solver says: elbow, wrist, and the twist the hand puts into the forearm. */
  private bendTo(arm: Limb, to: ArmPlace) {
    const frame = (from: THREE.Vector3, end: THREE.Vector3, q: THREE.Quaternion) => {
      const y = this.tmp.copy(from).sub(end).normalize();
      return q.setFromRotationMatrix(this.m2.makeBasis(to.hinge, y, this.tmp2.crossVectors(to.hinge, y)));
    };
    frame(arm.upper.position, to.elbow, arm.upper.quaternion);
    frame(to.elbow, to.wrist, this.q1);
    arm.lower.quaternion.copy(arm.upper.quaternion).invert().multiply(this.q1);
    this.setHand(arm, this.q2.copy(this.q1).invert().multiply(to.hand));
  }
  private setHand(arm: Limb, turn: THREE.Quaternion) {
    this.bones.get(`hand.${arm.side}`)!.quaternion.copy(turn);
    const twist = 2 * Math.atan2(turn.y, turn.w);
    this.bones.get(`twist.${arm.side}`)!.rotation.set(0, Math.atan2(Math.sin(twist), Math.cos(twist)), 0);
  }

  /** An empty hand hangs in line with the forearm. */
  private relax(arm: Limb) {
    this.setHand(arm, this.q1.setFromEuler(EULER.set(0.12, 0, 0)));
  }

  /** A bare fist, in line with the forearm. The straighter the arm, the more the back of the hand is turned up. */
  private makeFist(arm: Limb) {
    const bent = Math.acos(clamp(arm.lower.quaternion.w, -1, 1)) * 2, over = (arm.side === "R" ? 1 : -1) * 1.1 * (1 - clamp(bent / 1.5, 0, 1));
    this.setHand(arm, this.q1.setFromEuler(EULER.set(0.04, over, 0)));
  }
  /** Bend one arm so that its knuckles come to a point in the world. The elbow stays on the side where it is. */
  punchTo(arm: Limb, knuckles: THREE.Vector3) {
    this.chest.updateWorldMatrix(true, false);
    const to = this.chest.worldToLocal(knuckles.clone()).sub(arm.upper.position), b = arm.b + KNUCKLES, d = clamp(to.length(), 0.25, arm.a + b - 0.004), dir = to.normalize();
    const elbow = new THREE.Vector3(0, -1, 0).applyQuaternion(arm.upper.quaternion), out = elbow.addScaledVector(dir, -elbow.dot(dir));
    if (out.lengthSq() < 1e-6) out.set(0, -1, 0);
    out.normalize();
    const cos = clamp((arm.a * arm.a + d * d - b * b) / (2 * arm.a * d), -1, 1), at = dir.clone().multiplyScalar(cos * arm.a).addScaledVector(out, Math.sqrt(1 - cos * cos) * arm.a);
    const y = at.clone().normalize().negate(), fore = dir.multiplyScalar(d).sub(at).normalize(), z = fore.clone().addScaledVector(y, -fore.dot(y));
    if (z.lengthSq() < 1e-6) z.copy(out).negate();
    z.normalize();
    arm.upper.quaternion.setFromRotationMatrix(this.m1.makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
    arm.lower.rotation.set(-Math.acos(clamp(-fore.dot(y), -1, 1)), 0, 0);
    this.makeFist(arm);
    arm.upper.updateMatrixWorld(true);
  }
  /** Where the knuckles of a fist, or the sole of the foot, are in the world. */
  striker(limb: "L" | "R" | "foot", out: THREE.Vector3) {
    if (limb === "foot") return this.legR.end.localToWorld(out.set(0, -this.ankle, 0.03));
    const arm = limb === "R" ? this.armR : this.armL;
    return arm.lower.localToWorld(out.set(0, -arm.b - KNUCKLES, 0));
  }
  /** A second weapon for his left hand (null = nothing). */
  leftHand(object: THREE.Object3D | null) {
    const hand = this.bones.get("hand.L")!;
    if (object?.parent === hand) return;
    hand.getObjectByName("second")?.removeFromParent();
    if (!object) return;
    object.name = "second";
    object.position.copy(this.human.fist.L);
    object.quaternion.copy(seatOf(UP, new THREE.Vector3(0, 0, 1))).invert();
    hand.add(object);
  }

  /** Both hands go from however they are to hanging limp (`amount` 0 to 1). */
  openHands(amount: number) {
    for (const arm of [this.armR, this.armL]) {
      const hand = this.bones.get(`hand.${arm.side}`)!, limp = this.q2.setFromEuler(EULER.set(0.25, 0, 0));
      this.setHand(arm, this.q1.copy(hand.quaternion).slerp(limp, amount));
    }
  }

  /** A hand bone's place in the world right now. */
  private palm(hand: THREE.Object3D) {
    hand.updateWorldMatrix(true, false);
    return hand.matrixWorld.clone();
  }

  /** When a hand lets go or takes hold of something else, it moves there over a fifth of a second. */
  private easeArm(arm: Limb, doing: string, dt: number, again: boolean) {
    const habit = this.habits[arm.side], hand = this.bones.get(`hand.${arm.side}`)!, parts = [arm.upper, arm.lower, hand];
    if (!again) {
      if (habit.doing && habit.doing !== doing) habit.left = 1;
      habit.doing = doing;
      habit.left = dt > 0 ? Math.max(0, habit.left - dt * 5) : 0;
      habit.now.forEach((q, i) => habit.was[i].copy(q));
    }
    if (habit.left > 0) {
      // (Each step covers the same share of what is left of the way, so it ends exactly on the new hold.)
      const share = Math.min(1, (dt * 5) / (habit.left + dt * 5));
      parts.forEach((part, i) => part.quaternion.copy(this.q1.copy(habit.was[i]).slerp(part.quaternion, share)));
      this.setHand(arm, this.q1.copy(hand.quaternion));
    }
    parts.forEach((part, i) => habit.now[i].copy(part.quaternion));
  }

  /** The caps of the shoulders and the skirts follow the limbs. */
  finish(speed: number) {
    // The caps of the shoulders turn half as far as the arms.
    for (const s of SIDES) this.bones.get(`shoulder.${s}`)!.quaternion.identity().slerp(this.bones.get(`upper.${s}`)!.quaternion, 0.5);
    // Skirts: the front is pushed by whichever part of the leg is furthest forward, the back by the furthest back.
    for (const leg of [this.legR, this.legL]) {
      const knee = this.tmp.set(0, -leg.a, 0).applyQuaternion(leg.upper.quaternion), kneeAngle = Math.atan2(knee.z, -knee.y), out = Math.atan2(knee.x, -knee.y);
      const foot = new THREE.Vector3(0, -leg.b, 0).applyQuaternion(leg.lower.quaternion).applyQuaternion(leg.upper.quaternion).add(knee), footAngle = Math.atan2(foot.z, -foot.y);
      const drift = clamp(speed * 0.035, 0, 0.16);
      this.bones.get(`skirtF.${leg.side}`)!.rotation.set(-Math.max(0, kneeAngle * 0.92, footAngle * 0.6) + drift * 0.3, 0, out * 0.8);
      this.bones.get(`skirtB.${leg.side}`)!.rotation.set(-Math.min(0.05, kneeAngle * 0.92, footAngle * 0.8) + drift, 0, out * 0.8);
    }
  }

  /** Flash the skin red for an instant when wounded. */
  setFlush(amount: number) {
    for (const m of this.outfit.skin) m.emissive.setRGB(amount * 0.022, 0, 0);
  }

  /** Cloaks stream behind: 0 = straight down the back, 1 = flying. */
  setCape(swing: number, time: number) {
    this.outfit.cape?.(swing, time);
  }
}
