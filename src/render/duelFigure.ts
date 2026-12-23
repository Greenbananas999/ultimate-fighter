/**
 * A jointed fighter built from simple shapes: hips, spine, chest, head, two-part arms and legs.
 * The figure faces +Z; its right hand is on the -X side. Poses are plain numbers (see Pose).
 * Appearance comes from a Look (armour, helmet, shield, colours); nothing here knows about the sim.
 */
import * as THREE from "three";
import type { Look } from "./duelLook";
import { buildShield } from "./duelWeapons";

export const THIGH = 0.46;
export const SHIN = 0.45;
const UPPER_ARM = 0.3;
const FOREARM = 0.27;
/** How high the ankle joint sits above the sole. */
export const ANKLE = 0.07;
const HIP_WIDTH = 0.1;
const CAPE_LENGTH = 0.95;
const CAPE_ROWS = 5;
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
  upper: THREE.Group;
  lower: THREE.Group;
  end: THREE.Group;
}

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
/** A limb segment hanging down from its joint. */
const segment = (len: number, r1: number, r2: number) => new THREE.CylinderGeometry(r1, r2, len, 8).translate(0, -len / 2, 0);

export class Figure {
  readonly root = new THREE.Group();
  /** Tilts the whole body (used when a fighter falls). */
  readonly body: THREE.Group;
  readonly hips: THREE.Group;
  readonly spine: THREE.Group;
  readonly chest: THREE.Group;
  readonly head: THREE.Group;
  readonly armR: Limb;
  readonly armL: Limb;
  readonly legR: Limb;
  readonly legL: Limb;
  /** Weapons are attached here. */
  readonly gripR: THREE.Group;
  readonly gripL: THREE.Group;
  readonly cape: THREE.Group | null = null;
  private capeMesh: THREE.Mesh | null = null;
  private shield: THREE.Group | null = null;
  private q1 = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  private skinMats: THREE.MeshLambertMaterial[] = [];
  private tmp = new THREE.Vector3();

  constructor(readonly look: Look, sideColor: string, strength: number) {
    const cloth = new THREE.MeshLambertMaterial({ color: look.cloth });
    const trim = new THREE.MeshLambertMaterial({ color: look.trim });
    const skin = new THREE.MeshLambertMaterial({ color: look.skin });
    const hair = new THREE.MeshLambertMaterial({ color: look.hair });
    const metal = new THREE.MeshPhongMaterial({ color: look.metal, specular: "#ffffff", shininess: 70 });
    const side = new THREE.MeshLambertMaterial({ color: sideColor, emissive: sideColor, emissiveIntensity: 0.25 });
    this.skinMats = [skin];
    const heavy = look.armor === "heavy", medium = look.armor === "medium", bare = look.armor === "none";
    const bulk = 0.94 + strength * 0.0012; // stronger warriors are a little broader

    this.body = group(this.root);
    this.hips = group(this.body, 0, 0.9, 0);
    // Pelvis, belt in the side's colour (so you can tell the two apart), and a skirt or tassets.
    mesh(this.hips, new THREE.CylinderGeometry(0.15 * bulk, 0.14 * bulk, 0.16, 10).scale(1, 1, 0.72), heavy ? metal : cloth, 0, 0.02, 0);
    mesh(this.hips, new THREE.TorusGeometry(0.155 * bulk, 0.022, 6, 16).rotateX(Math.PI / 2).scale(1, 1, 0.74), side, 0, 0.09, 0);
    mesh(this.hips, new THREE.CylinderGeometry(0.155 * bulk, heavy ? 0.2 : 0.23, heavy ? 0.2 : 0.3, 12, 1, true).scale(1, 1, 0.8), heavy || !medium ? cloth : trim, 0, heavy ? -0.08 : -0.13, 0).material.side = THREE.DoubleSide;

    this.spine = group(this.hips, 0, 0.1, 0);
    mesh(this.spine, new THREE.CylinderGeometry(0.16 * bulk, 0.145 * bulk, 0.24, 10).scale(1, 1, 0.7), heavy ? metal : bare ? skin : cloth, 0, 0.12, 0);
    this.chest = group(this.spine, 0, 0.24, 0);
    const chestMat = heavy || medium ? metal : bare ? skin : cloth;
    mesh(this.chest, new THREE.CylinderGeometry(0.2 * bulk, 0.165 * bulk, 0.32, 10).scale(1, 1, 0.72), chestMat, 0, 0.16, 0);
    mesh(this.chest, new THREE.SphereGeometry(0.2 * bulk, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 0.72), chestMat, 0, 0.32, 0);
    if (medium) for (const y of [0.06, 0.15, 0.24]) mesh(this.chest, new THREE.TorusGeometry(0.19 * bulk, 0.012, 4, 16).rotateX(Math.PI / 2).scale(1, 1, 0.74), trim, 0, y, 0); // banded armour
    if (look.armor === "light") mesh(this.chest, new THREE.BoxGeometry(0.07, 0.42, 0.3 * bulk).rotateZ(0.6), trim, 0, 0.12, 0); // a strap across the chest
    if (heavy) {
      // A cloth surcoat over the plate, so a knight reads as a knight and not a tin man.
      mesh(this.chest, new THREE.BoxGeometry(0.27 * bulk, 0.4, 0.31 * bulk), cloth, 0, 0.13, 0);
      mesh(this.chest, new THREE.BoxGeometry(0.05, 0.3, 0.32 * bulk), trim, 0, 0.14, 0);
      mesh(this.chest, new THREE.BoxGeometry(0.2 * bulk, 0.05, 0.32 * bulk), trim, 0, 0.2, 0);
      mesh(this.spine, new THREE.BoxGeometry(0.25 * bulk, 0.26, 0.26 * bulk), cloth, 0, 0.11, 0);
    }
    mesh(this.chest, new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), heavy ? metal : skin, 0, 0.4, 0);

    // Head and whatever is worn on it.
    this.head = group(this.chest, 0, 0.44, 0);
    mesh(this.head, new THREE.SphereGeometry(0.115, 14, 12).scale(0.92, 1.12, 1), skin, 0, 0.1, 0);
    mesh(this.head, new THREE.BoxGeometry(0.03, 0.04, 0.03), skin, 0, 0.09, 0.115); // nose, so you can read where he looks
    const eye = new THREE.MeshBasicMaterial({ color: "#15100c" });
    for (const s of [-1, 1]) mesh(this.head, new THREE.BoxGeometry(0.028, 0.012, 0.01), eye, s * 0.042, 0.125, 0.1);
    this.buildHeadgear(look, metal, hair, trim);

    // Arms.
    const shoulderX = 0.21 * bulk;
    const upperMat = heavy ? metal : bare || look.armor === "light" ? skin : cloth;
    const foreMat = heavy || medium ? metal : skin;
    const arm = (sign: number): Limb => {
      const upper = group(this.chest, sign * shoulderX, 0.3, 0);
      mesh(upper, new THREE.SphereGeometry(heavy ? 0.11 : 0.085, 10, 8), heavy || medium ? metal : upperMat);
      if (look.helmet === "kabuto") mesh(upper, new THREE.BoxGeometry(0.05, 0.24, 0.24), cloth, sign * 0.07, -0.08, 0).rotation.z = sign * 0.25; // samurai shoulder plates
      mesh(upper, segment(UPPER_ARM, 0.068, 0.055), upperMat);
      const lower = group(upper, 0, -UPPER_ARM, 0);
      mesh(lower, new THREE.SphereGeometry(0.05, 8, 6), upperMat);
      mesh(lower, segment(FOREARM, 0.056, 0.042), foreMat);
      const end = group(lower, 0, -FOREARM, 0);
      mesh(end, new THREE.SphereGeometry(0.05, 8, 6).scale(0.8, 1.1, 1), heavy ? metal : skin, 0, -0.03, 0);
      return { upper, lower, end };
    };
    this.armR = arm(-1);
    this.armL = arm(1);
    this.gripR = group(this.armR.end, 0, -0.04, 0);
    this.gripL = group(this.armL.end, 0, -0.04, 0);
    if (look.shield !== "none") {
      // Strapped to the left forearm, face outwards.
      this.shield = buildShield(look.shield, look.shieldColor, look.trim);
      if (look.shield === "round" && look.helmet !== "crested") this.shield.scale.setScalar(0.78); // only the hoplite carries the big one
      this.shield.position.set(0.07, -0.16, 0);
      this.armL.lower.add(this.shield);
    }

    // Legs.
    const thighMat = heavy ? metal : look.trousers ? cloth : skin;
    const shinMat = heavy || medium ? metal : look.trousers ? cloth : skin;
    const leg = (sign: number): Limb => {
      const upper = group(this.hips, sign * HIP_WIDTH, 0, 0);
      mesh(upper, segment(THIGH, 0.098, 0.07), thighMat);
      const lower = group(upper, 0, -THIGH, 0);
      mesh(lower, new THREE.SphereGeometry(0.07, 8, 6), heavy ? metal : thighMat);
      mesh(lower, segment(SHIN, 0.068, 0.048), shinMat);
      const end = group(lower, 0, -SHIN, 0);
      mesh(end, new THREE.BoxGeometry(0.09, 0.07, 0.25), heavy ? metal : new THREE.MeshLambertMaterial({ color: "#2e221a" }), 0, -0.035, 0.06);
      return { upper, lower, end };
    };
    this.legR = leg(-1);
    this.legL = leg(1);

    if (look.cape) {
      this.cape = group(this.chest, 0, 0.36, -0.13);
      this.capeMesh = mesh(this.cape, new THREE.PlaneGeometry(0.52 * bulk, CAPE_LENGTH, 2, CAPE_ROWS), new THREE.MeshLambertMaterial({ color: look.cape, side: THREE.DoubleSide }));
      this.setCape(0.1);
    }
  }

  private buildHeadgear(look: Look, metal: THREE.Material, hair: THREE.Material, trim: THREE.Material) {
    const h = this.head;
    const crest = look.crest ? new THREE.MeshLambertMaterial({ color: look.crest, side: THREE.DoubleSide }) : trim;
    const bowl = (r = 0.128, cover = 0.55) => new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI * cover).scale(0.95, 1.1, 1.04);
    switch (look.helmet) {
      case "none":
        mesh(h, bowl(0.122, 0.46), hair, 0, 0.115, -0.025).rotation.x = -0.45;
        mesh(h, new THREE.BoxGeometry(0.16, 0.2, 0.06), hair, 0, 0.02, -0.1); // long hair down the neck
        break;
      case "headband":
        mesh(h, bowl(0.12, 0.42), hair, 0, 0.115, -0.02).rotation.x = -0.4;
        mesh(h, new THREE.TorusGeometry(0.112, 0.016, 5, 16).rotateX(Math.PI / 2), trim, 0, 0.15, 0);
        for (const a of [-0.5, 0, 0.5]) mesh(h, new THREE.ConeGeometry(0.02, 0.22, 4), crest, Math.sin(a) * 0.1, 0.3, -0.06).rotation.z = -a * 0.5;
        break;
      case "cap":
        mesh(h, bowl(), metal, 0, 0.11, 0);
        break;
      case "nasal":
        mesh(h, bowl(), metal, 0, 0.11, 0);
        mesh(h, new THREE.BoxGeometry(0.025, 0.12, 0.02), metal, 0, 0.11, 0.125);
        break;
      case "crested":
        mesh(h, bowl(0.13, 0.62), metal, 0, 0.11, 0);
        for (const s of [-1, 1]) mesh(h, new THREE.BoxGeometry(0.02, 0.13, 0.1), metal, s * 0.108, 0.04, 0.05); // cheek guards
        mesh(h, new THREE.CylinderGeometry(0.2, 0.2, 0.035, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-0.25), crest, 0, 0.19, -0.02);
        break;
      case "kabuto":
        mesh(h, bowl(0.13, 0.5), metal, 0, 0.12, 0);
        mesh(h, new THREE.CylinderGeometry(0.135, 0.24, 0.14, 12, 1, true, Math.PI * 0.75, Math.PI * 1.5), metal, 0, 0.07, -0.02).material.side = THREE.DoubleSide; // neck guard
        mesh(h, new THREE.TorusGeometry(0.13, 0.012, 4, 14, Math.PI).rotateZ(Math.PI), crest, 0, 0.34, 0.1); // crescent
        break;
      case "greathelm":
        mesh(h, new THREE.CylinderGeometry(0.118, 0.135, 0.27, 12), metal, 0, 0.1, 0.005);
        mesh(h, new THREE.SphereGeometry(0.118, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.3, 1), metal, 0, 0.235, 0.005);
        mesh(h, new THREE.BoxGeometry(0.19, 0.014, 0.02), new THREE.MeshBasicMaterial({ color: "#050505" }), 0, 0.14, 0.125); // eye slit
        mesh(h, new THREE.BoxGeometry(0.016, 0.2, 0.02), trim, 0, 0.1, 0.13); // the cross-shaped brace down the face
        mesh(h, new THREE.ConeGeometry(0.035, 0.3, 5), crest, 0, 0.38, -0.05).rotation.x = -0.4; // plume
        break;
      case "furcap":
        mesh(h, new THREE.ConeGeometry(0.13, 0.2, 12), metal, 0, 0.26, 0);
        mesh(h, new THREE.TorusGeometry(0.118, 0.035, 6, 16).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#4a3626" }), 0, 0.17, 0);
        mesh(h, new THREE.BoxGeometry(0.2, 0.16, 0.05), new THREE.MeshLambertMaterial({ color: "#4a3626" }), 0, 0.06, -0.1);
        break;
      case "headdress": {
        // An animal-head hood with ears and a fan of feathers.
        const pelt = new THREE.MeshLambertMaterial({ color: look.cloth });
        mesh(h, bowl(0.14, 0.58), pelt, 0, 0.12, -0.01);
        mesh(h, new THREE.BoxGeometry(0.13, 0.05, 0.1), pelt, 0, 0.2, 0.1); // muzzle above the brow
        for (const s of [-1, 1]) mesh(h, new THREE.ConeGeometry(0.035, 0.08, 4), pelt, s * 0.08, 0.27, 0);
        for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) mesh(h, new THREE.BoxGeometry(0.035, 0.3, 0.006), crest, Math.sin(a) * 0.16, 0.22 + Math.cos(a) * 0.16, -0.12).rotation.z = -a;
        break;
      }
    }
    if (look.beard) mesh(h, new THREE.ConeGeometry(0.075, 0.15, 6).rotateX(Math.PI), hair, 0, -0.02, 0.065);
  }

  /** Hang the cape: 0 = straight down the back, 1 = streaming out behind. It curves more towards the hem. */
  setCape(swing: number) {
    if (!this.capeMesh) return;
    const pos = this.capeMesh.geometry.attributes.position;
    let y = 0, z = 0;
    for (let r = 0; r <= CAPE_ROWS; r++) {
      for (let c = 0; c < 3; c++) pos.setXYZ(r * 3 + c, pos.getX(r * 3 + c), y, z - (c === 1 ? 0 : 0.03));
      const a = swing * (0.35 + (0.9 * r) / CAPE_ROWS);
      y -= (CAPE_LENGTH / CAPE_ROWS) * Math.cos(a);
      z -= (CAPE_LENGTH / CAPE_ROWS) * Math.sin(a);
    }
    pos.needsUpdate = true;
    this.capeMesh.geometry.computeVertexNormals();
  }

  /** Put the body in a pose. Legs are placed separately with placeFoot. */
  setPose(p: Pose) {
    this.hips.position.set(p.hipsX, p.hipsY, p.hipsZ);
    this.spine.rotation.set(p.lean * 0.5, p.twist * 0.35, p.bend * 0.5);
    this.chest.rotation.set(p.lean * 0.5, p.twist * 0.65, p.bend * 0.5);
    this.head.rotation.set(p.headPitch - p.lean * 0.6, p.headYaw - p.twist * 0.8, -p.bend * 0.6);
    this.armR.upper.rotation.set(-p.rRaise, p.rSweep, -p.rOut);
    this.armR.lower.rotation.set(-p.rElbow, 0, 0);
    this.armL.upper.rotation.set(-p.lRaise, -p.lSweep, p.lOut);
    this.armL.lower.rotation.set(-p.lElbow, 0, 0);
    // Turn the wrist so the weapon points where the pose asks, whatever the arm is doing.
    this.gripR.rotation.set(p.blade + p.rRaise + p.rElbow - p.lean, 0, p.bladeRoll);
  }

  /**
   * Bend one leg so its ankle lands on a point given in the fighter's own frame
   * (x sideways, y up, z forward, measured from the spot on the ground under him).
   */
  placeFoot(leg: Limb, x: number, y: number, z: number, toePitch: number) {
    const hip = leg.upper.position;
    const dx = x - (hip.x + this.hips.position.x), dy = y - this.hips.position.y, dz = z - this.hips.position.z;
    const d = Math.max(0.2, Math.min(THIGH + SHIN - 0.002, Math.hypot(dx, dy, dz)));
    const forward = Math.atan2(dz, -dy);
    const inner = Math.acos((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d));
    const knee = Math.PI - Math.acos((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN));
    leg.upper.rotation.set(-(forward + inner), 0, Math.asin(Math.max(-1, Math.min(1, dx / d))));
    leg.lower.rotation.set(knee, 0, 0);
    leg.end.rotation.set(forward + inner - knee + toePitch, 0, 0);
  }

  /** Let a leg go limp at given angles (used once a fighter is down). */
  limpLeg(leg: Limb, thigh: number, knee: number, blend: number) {
    leg.upper.rotation.x += (-thigh - leg.upper.rotation.x) * blend;
    leg.upper.rotation.z *= 1 - blend;
    leg.lower.rotation.x += (knee - leg.lower.rotation.x) * blend;
  }

  /** Bring the left hand onto a point in the world (the shaft of a two-handed weapon). */
  reachLeft(world: THREE.Vector3) {
    this.reach(this.armL, world);
  }

  /** Bend an arm so its hand lands on a point in the world (or as near as the arm can stretch). */
  reach(arm: Limb, world: THREE.Vector3) {
    const p = this.chest.worldToLocal(this.tmp.copy(world)).sub(arm.upper.position);
    const d = Math.max(0.12, Math.min(UPPER_ARM + FOREARM - 0.002, p.length()));
    const forward = Math.atan2(p.z, -p.y);
    const inner = Math.acos((UPPER_ARM * UPPER_ARM + d * d - FOREARM * FOREARM) / (2 * UPPER_ARM * d));
    const elbow = Math.PI - Math.acos((UPPER_ARM * UPPER_ARM + FOREARM * FOREARM - d * d) / (2 * UPPER_ARM * FOREARM));
    arm.upper.rotation.set(-(forward - inner), 0, Math.asin(Math.max(-1, Math.min(1, p.x / d))));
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
    this.shield.quaternion.slerp(this.q1.multiply(this.q2), 1 - slack);
  }

  /** Flash the skin red for an instant when wounded. */
  setFlush(amount: number) {
    for (const m of this.skinMats) m.emissive.setRGB(amount * 0.07, 0, 0);
  }
}
