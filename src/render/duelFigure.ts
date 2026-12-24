/**
 * The fighter's skeleton: hips, spine, chest, neck, head, arms and legs, with a real body, clothes and
 * armour hung on it (see src/render/human). The figure faces +Z; its right hand is on the -X side.
 * Poses are plain numbers (see Pose). Appearance comes from a Look; nothing here knows about the sim.
 */
import * as THREE from "three";
import type { Look } from "./duelLook";
import { SHIELD_HOLD } from "./duelShields";
import { SIDES, type Body, type Side } from "./human/body";
import { dress, type Outfit } from "./human/outfit";

const EULER = new THREE.Euler();

/** Every number that describes a body position. Angles are radians. */
export interface Pose {
  /** Hip height above the ground (standing tall is about 0.93). */
  hipsY: number;
  /** Hips shifted forward (+) or back (-), and sideways. */
  hipsZ: number;
  hipsX: number;
  /** Spine: bend forward (+), tilt sideways, and turn the chest (+ brings the right shoulder forward). */
  lean: number;
  bend: number;
  twist: number;
  headPitch: number;
  headYaw: number;
  /** Right arm: raise forward, sweep around, lift out sideways, bend the elbow. */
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
  /** Weapon rolled over sideways (for flat, horizontal cuts). */
  bladeRoll: number;
  /** Shield tipped back to face upwards (+), and swung round to the fighter's left (+) to knock a blow aside. */
  shieldTilt: number;
  shieldTurn: number;
}

export const POSE_KEYS: (keyof Pose)[] = ["hipsY", "hipsZ", "hipsX", "lean", "bend", "twist", "headPitch", "headYaw", "rRaise", "rSweep", "rOut", "rElbow", "lRaise", "lSweep", "lOut", "lElbow", "blade", "bladeRoll", "shieldTilt", "shieldTurn"];

interface Limb {
  side: Side;
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  end: THREE.Object3D;
  /** Lengths of the two bones. */
  a: number;
  b: number;
}

const bone = (parent: THREE.Object3D, name: string, p: THREE.Vector3) => {
  const g = new THREE.Bone();
  g.name = name;
  g.position.copy(p);
  parent.add(g);
  return g;
};
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export class Figure {
  readonly root = new THREE.Group();
  /** Tilts the whole body (used when a fighter falls). */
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
  private readonly human: Body;
  private bones = new Map<string, THREE.Bone>();
  private shield: THREE.Group | null = null;
  /** Which way round each fist holds its handle: 0 = thumb towards the point, PI = little finger towards it. */
  private roll = { R: 0, L: 0 };
  private q1 = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private tmp = new THREE.Vector3();
  private tmp2 = new THREE.Vector3();
  private m1 = new THREE.Matrix4();
  private m2 = new THREE.Matrix4();

  /** `seed` gives each warrior his own face; `bothHands` closes the left hand round something too. */
  constructor(readonly look: Look, sideColor: string, strength: number, seed: string, bothHands: boolean) {
    this.outfit = dress(look, sideColor, strength, seed, bothHands);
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
    const nod = p.headPitch - p.lean * 0.6, turn = p.headYaw - p.twist * 0.8, tilt = -p.bend * 0.6;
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
  placeFoot(leg: Limb, x: number, y: number, z: number, toePitch: number, turnOut = 0) {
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
    leg.end.quaternion.copy(this.q1.multiply(this.q2.setFromEuler(EULER.set(toePitch, turnOut, 0, "YXZ"))));
    EULER.order = "XYZ";
  }

  /** Let a leg go limp at given angles (used once a fighter is down). */
  limpLeg(leg: Limb, thigh: number, knee: number, blend: number) {
    this.q1.setFromEuler(EULER.set(-thigh, 0, 0));
    leg.upper.quaternion.slerp(this.q1, blend);
    leg.lower.rotation.x += (knee - leg.lower.rotation.x) * blend;
    this.q1.setFromEuler(EULER.set(0.5, 0, 0));
    leg.end.quaternion.slerp(this.q1, blend);
  }

  /** How far out of reach a point in the world is for the fist of this arm (0 or less = he can hold it). */
  shortOf(arm: Limb, world: THREE.Vector3) {
    return arm.upper.getWorldPosition(this.tmp2).distanceTo(world) - (arm.a + arm.b + 0.035);
  }

  /** Bring the left hand onto a point in the world (the shaft of a two-handed weapon). */
  reachLeft(world: THREE.Vector3) {
    this.reach(this.armL, world);
  }

  /** Bend an arm so its hand lands on a point in the world (or as near as the arm can stretch). */
  reach(arm: Limb, world: THREE.Vector3) {
    const p = this.chest.worldToLocal(this.tmp.copy(world)).sub(arm.upper.position);
    const d = clamp(p.length(), 0.12, arm.a + arm.b - 0.002);
    const forward = Math.atan2(p.z, -p.y);
    const inner = Math.acos(clamp((arm.a * arm.a + d * d - arm.b * arm.b) / (2 * arm.a * d), -1, 1));
    const elbow = Math.PI - Math.acos(clamp((arm.a * arm.a + arm.b * arm.b - d * d) / (2 * arm.a * arm.b), -1, 1));
    arm.upper.rotation.set(-(forward - inner), 0, Math.asin(clamp(p.x / d, -1, 1)));
    arm.lower.rotation.set(-elbow, 0, 0);
  }

  /** The shield on his arm, if he carries one (for collision checks). */
  get shieldObject(): THREE.Object3D | null {
    return this.shield;
  }

  /**
   * Keep the shield upright and facing the enemy however the arm holding it is bent
   * (`yaw` is the way the fighter faces; `slack` lets it hang with the arm once he is down;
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

  // ── Finishing touches ──
  /**
   * Once weapons and shields are where the fight wants them, close the hands round them: turn each wrist
   * to the handle, bend the arm to suit, and let shoulders and skirts follow. Weapons and shields don't move.
   * `right`: the weapon is in the right hand. `left`: what the left hand holds. `along` is the spot on the
   * weapon (metres from the right hand) that the left hand grips; `nock` is where the right hand holds a bowstring.
   * `handle` is the way the grip runs through the fist if it isn't straight along the weapon (guns), and `right` is
   * somewhere else entirely for the right hand to be while the left holds the weapon (loading). `cradle`: a levelled gun lies across the left palm, with the forearm underneath it.
   */
  finish(o: { dt: number; weapon: THREE.Object3D; kind: "normal" | "spear" | "bow"; left: "weapon" | "shield" | "bow" | "free"; along: number; speed: number; nock?: THREE.Vector3 | null; handle?: THREE.Vector3; right?: { at: THREE.Vector3; axis: THREE.Vector3 } | null; cradle?: boolean }) {
    this.root.updateMatrixWorld(true);
    const ease = o.dt > 0 ? 1 - Math.exp(-o.dt * 14) : 1;
    const axis = new THREE.Vector3(), point = new THREE.Vector3();
    const shieldAt = this.shield ? this.shield.matrixWorld.clone() : null;
    const keepR = this.gripR.matrixWorld.clone(), keepL = this.gripL.matrixWorld.clone();
    // Where the left hand belongs, noted before the right hand moves anything.
    const shaft = o.weapon.localToWorld(new THREE.Vector3(0, o.along, 0)), along = new THREE.Vector3(0, 1, 0).transformDirection(o.weapon.matrixWorld);
    if (o.right) this.hold(this.armR, o.right.at, o.right.axis, false, 1);
    else if (o.kind !== "bow") {
      axis.copy(o.handle ?? this.tmp.set(0, 1, 0)).transformDirection(o.weapon.matrixWorld);
      this.hold(this.armR, this.gripR.getWorldPosition(point), axis, o.kind === "spear", ease);
    } else if (o.nock) {
      // Drawing a bow: fingers hooked round the string, elbow high and behind.
      axis.set(-1, 0, 0).transformDirection(o.weapon.matrixWorld);
      const back = new THREE.Vector3(0, 1, 0).transformDirection(o.weapon.matrixWorld);
      this.hold(this.armR, o.nock, axis, false, 1, o.nock.clone().addScaledVector(back, 0.3).add(this.tmp.set(0, 0.06, 0)));
    } else this.relax(this.armR);
    if (o.left === "weapon") {
      // Reaching across: the elbow swings out in front, so the arm goes round the chest and not through it.
      const elbow = this.armL.lower.getWorldPosition(new THREE.Vector3()).add(this.tmp.set(0.12, -0.05, 0.4).transformDirection(this.chest.matrixWorld).multiplyScalar(0.4));
      let fingers: THREE.Vector3 | undefined;
      const under = o.cradle ? 1 - THREE.MathUtils.smoothstep(Math.abs(along.y), 0.5, 0.78) : 0;
      if (under > 0) {
        const across = new THREE.Vector3(-1, 0, 0).transformDirection(o.weapon.matrixWorld), top = new THREE.Vector3(0, 0, -1).transformDirection(o.weapon.matrixWorld);
        elbow.lerp(shaft.clone().addScaledVector(along, -0.16).addScaledVector(top, -0.26).addScaledVector(across, -0.07), under);
        fingers = shaft.clone().sub(elbow).normalize().lerp(across.multiplyScalar(0.62).addScaledVector(along, 0.78), under).normalize();
      }
      this.hold(this.armL, shaft, along, o.kind === "spear", ease, elbow, fingers);
    } else if (o.left === "bow") {
      axis.set(0, 0, 1).transformDirection(this.gripL.matrixWorld);
      this.hold(this.armL, this.gripL.getWorldPosition(point), axis, false, ease);
    } else if (o.left === "shield" && shieldAt && this.look.shield !== "none") {
      const h = SHIELD_HOLD[this.look.shield];
      const elbow = new THREE.Vector3(...h.elbow).applyMatrix4(shieldAt);
      const fingers = new THREE.Vector3(...h.fingers).transformDirection(shieldAt);
      this.hold(this.armL, point.set(...h.fist).applyMatrix4(shieldAt), axis.set(...h.axis).transformDirection(shieldAt), false, 1, elbow, fingers);
    } else this.relax(this.armL);
    // Put weapons and shield back exactly where they were.
    const restore = (g: THREE.Object3D, world: THREE.Matrix4) => {
      this.m1.copy(g.parent!.matrixWorld).invert().multiply(world).decompose(g.position, g.quaternion, g.scale);
      g.updateMatrixWorld(true);
    };
    restore(this.gripR, keepR);
    restore(this.gripL, keepL);
    if (shieldAt) restore(this.shield!, shieldAt);
    // The caps of the shoulders turn half as far as the arms.
    for (const s of SIDES) this.bones.get(`shoulder.${s}`)!.quaternion.identity().slerp(this.bones.get(`upper.${s}`)!.quaternion, 0.5);
    // Skirts: the front is pushed by whichever part of the leg is furthest forward, the back by the furthest back.
    for (const leg of [this.legR, this.legL]) {
      const knee = this.tmp.set(0, -leg.a, 0).applyQuaternion(leg.upper.quaternion), kneeAngle = Math.atan2(knee.z, -knee.y), out = Math.atan2(knee.x, -knee.y);
      const foot = new THREE.Vector3(0, -leg.b, 0).applyQuaternion(leg.lower.quaternion).applyQuaternion(leg.upper.quaternion).add(knee), footAngle = Math.atan2(foot.z, -foot.y);
      const drift = clamp(o.speed * 0.035, 0, 0.16);
      this.bones.get(`skirtF.${leg.side}`)!.rotation.set(-Math.max(0, kneeAngle * 0.92, footAngle * 0.6) + drift * 0.3, 0, out * 0.8);
      this.bones.get(`skirtB.${leg.side}`)!.rotation.set(-Math.min(0.05, kneeAngle * 0.92, footAngle * 0.8) + drift, 0, out * 0.8);
    }
  }

  /** Close a hand round a handle at `at` running along `axis`, and bend the arm to reach it. */
  private hold(arm: Limb, at: THREE.Vector3, axis: THREE.Vector3, eitherWay: boolean, ease: number, elbowNear?: THREE.Vector3, fingers?: THREE.Vector3) {
    const shoulder = arm.upper.getWorldPosition(new THREE.Vector3()), elbow = elbowNear ?? arm.lower.getWorldPosition(new THREE.Vector3());
    const fore = fingers ?? at.clone().sub(elbow).normalize();
    // Knuckles point on from the forearm, square to the handle. If the two nearly line up, borrow the elbow's plane.
    const slant = fore.dot(axis);
    const knuckles = fore.clone().addScaledVector(axis, -slant);
    const spare = new THREE.Vector3(0, 0, 1).transformDirection(arm.lower.matrixWorld).multiplyScalar(-Math.sign(slant) * 0.35 * THREE.MathUtils.smoothstep(Math.abs(slant), 0.75, 1));
    knuckles.add(spare.addScaledVector(axis, -spare.dot(axis))).normalize();
    // A wrist only bends so far; past that the handle slants across the palm instead.
    const y = knuckles.clone().negate(), x = new THREE.Vector3().crossVectors(y, axis).normalize();
    const over = Math.asin(clamp(Math.abs(slant), 0, 1)) - 0.8;
    const turn = new THREE.Quaternion().setFromRotationMatrix(this.m1.makeBasis(x, y, axis));
    if (over > 0) turn.premultiply(this.q1.setFromAxisAngle(x, -Math.sign(slant) * over * 0.75));
    // A spear may be held either way round; use whichever twists the forearm less, and re-grip smoothly.
    const twistOf = (q: THREE.Quaternion) => {
      const local = arm.lower.getWorldQuaternion(this.q1).invert().multiply(q);
      return 2 * Math.atan2(local.y, local.w);
    };
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    let want = 0;
    if (eitherWay) {
      const now = Math.abs(wrap(twistOf(turn)));
      want = now > Math.PI / 2 + (this.roll[arm.side] > 1.5 ? -0.4 : 0.4) ? Math.PI : 0;
    }
    this.roll[arm.side] += (want - this.roll[arm.side]) * ease;
    if (this.roll[arm.side] > 0.001) turn.multiply(this.q1.setFromAxisAngle(this.tmp.set(0, 1, 0), this.roll[arm.side]));
    const wrist = at.clone().sub(this.human.fist[arm.side].clone().applyQuaternion(turn));
    this.bend(arm, shoulder, wrist, elbow);
    // Hand, and the twist it puts into the forearm.
    const hand = this.bones.get(`hand.${arm.side}`)!;
    arm.lower.getWorldQuaternion(this.q1).invert().multiply(turn);
    hand.quaternion.copy(this.q1);
    this.bones.get(`twist.${arm.side}`)!.rotation.set(0, wrap(2 * Math.atan2(this.q1.y, this.q1.w)), 0);
  }

  /** Bend an arm so the wrist is at a point, with the elbow as near as possible to where it is wanted. */
  private bend(arm: Limb, shoulder: THREE.Vector3, wrist: THREE.Vector3, elbowNear: THREE.Vector3) {
    const line = wrist.clone().sub(shoulder), d = clamp(line.length(), 0.1, arm.a + arm.b - 0.002);
    line.normalize();
    const along = (arm.a * arm.a + d * d - arm.b * arm.b) / (2 * d), off = Math.sqrt(Math.max(0, arm.a * arm.a - along * along));
    const out = elbowNear.clone().sub(shoulder);
    out.addScaledVector(line, -out.dot(line));
    if (out.lengthSq() < 1e-6) out.set(0, -1, 0).addScaledVector(line, line.y);
    out.normalize();
    const elbow = shoulder.clone().addScaledVector(line, along).addScaledVector(out, off), end = shoulder.clone().addScaledVector(line, d);
    const hinge = new THREE.Vector3().crossVectors(line, out).normalize(); // so the forearm folds away from the elbow's side
    const frame = (o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) => {
      const y = a.clone().sub(b).normalize();
      this.q2.setFromRotationMatrix(this.m2.makeBasis(hinge, y, new THREE.Vector3().crossVectors(hinge, y)));
      o.parent!.getWorldQuaternion(o.quaternion).invert().multiply(this.q2);
      o.updateMatrixWorld(true);
    };
    frame(arm.upper, shoulder, elbow);
    frame(arm.lower, elbow, end);
  }

  /** An empty hand hangs in line with the forearm. */
  private relax(arm: Limb) {
    this.bones.get(`hand.${arm.side}`)!.rotation.set(0.12, 0, 0);
    this.bones.get(`twist.${arm.side}`)!.rotation.set(0, 0, 0);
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
