/**
 * One fighter on stage: his figure, his weapons, and the acting that turns the fight plan
 * into movement (stance, strikes, reactions, footwork, death or victory). Once a dying man's legs give way his body
 * falls by itself (see duelRagdoll).
 */
import * as THREE from "three";
import type { Warrior } from "../data/schemas";
import { Figure, type GripStyle, type Holding, type Pose } from "./duelFigure";
import type { Beat, Script, Stance } from "./duelChoreo";
import { between, boltStroke, drill, lettingGo, pointing, quickStroke, ready, recoilStroke, type GunMoment } from "./duelGunplay";
import { seatOf, type Pin } from "./duelGrip";
import { holdAs } from "./duelGuns";
import { lookFor, TWO_HANDED, weaponKind, type Look, type WeaponKind } from "./duelLook";
import { COVER_UP, FIST_FEINT, limbOf, SHADOWBOX, type Limb } from "./duelFists";
import { AIMING, attackMoves, FEINTS, FIST_VICTORY, FLINCH, FLOURISH, guardPose, holdOf, isStopped, LOADING, mix, playClip, reactionMoves, STAND, standPose, VICTORY, WALL } from "./duelPose";
import { FallenMan } from "./duelFallen";
import { drop, outline, type Dropped } from "./duelDropped";
import { jointsOf, Ragdoll, type Obstacles } from "./duelRagdoll";
import { runPose } from "./duelRun";
import { SHIELD_SIZE } from "./duelShields";
import { BALL } from "./duelSteps";
import { buildWeapon, type WeaponModel } from "./duelWeapons";

const smooth = (v: number) => THREE.MathUtils.smoothstep(v, 0, 1);
/** A man who is hit as he strikes shows it this long after his own blow has landed (seconds). */
const STRUCK_LATE = 0.1;
/** Holding a spear or javelin up by his head, how firmly his elbow is kept out to the side (0 = wherever is easiest, 1 = always), and how far below the shoulder it hangs (metres). */
const ELBOW_OUT = 1, ELBOW_HANGS = 0.08;
/**
 * Struck while his weight is still going forward behind his own blow, he has to be stopped before he can be thrown
 * back: it takes him this much longer (seconds), and his hips go only this share of the way.
 */
const STOPPING = 0.12, STOPPED_SHORT = 0.55;
/** A reaction whose first key pose (0.08 s after the blow) is reached `longer` seconds late; the rest follows on. */
const slower = (at: number, longer: number) => (at <= -0.02 ? at : at < 0.08 + longer ? -0.02 + ((at + 0.02) * 0.1) / (0.1 + longer) : at - longer);
/** The parts of a pose that place the weapon arm. */
const WEAPON_ARM = ["rRaise", "rSweep", "rOut", "rElbow", "blade", "bladeRoll", "aim"] as const;

/** Where a weapon starts and ends, measured along itself. */
function boxOf(object: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  object.updateWorldMatrix(true, true);
  const inverse = object.matrixWorld.clone().invert();
  object.traverse((m) => {
    if (m instanceof THREE.Mesh) box.union(new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position as THREE.BufferAttribute).applyMatrix4(inverse.clone().multiply(m.matrixWorld)));
  });
  return box;
}

/** How the hands go on each kind of weapon. Knuckles line up with a blade's edge; a round shaft can be held any way. */
function gripStyle(kind: WeaponKind, model: WeaponModel): GripStyle {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), box = boxOf(model.object);
  const gun = !!model.gun, bow = kind === "bow", shaft = kind === "spear" || kind === "polearm" || kind === "javelin" || kind === "shortspear";
  const handle = model.handle ?? V(0, 1, 0);
  // A long gun is carried with the right hand coming to it from above. To aim, the elbow drops and the hand comes from
  // the right, gripping slantwise with the thumb over the top.
  const seat = bow ? seatOf(V(-1, 0, 0), V(0, -1, 0)) : seatOf(handle, gun ? (model.gun!.butt ? V(-0.26, 0, 0.97) : V(0, 1, 0)) : V(0, 0, 1));
  return {
    seat,
    seatAiming: model.gun?.butt ? seatOf(V(0, 0.42, -0.91), V(0.5, 0, 0.87)) : seat,
    // It lies in the left palm from underneath.
    seatLeft: model.gun?.foregrip ? seatOf(V(0, 0, -1), V(0, 1, 0)) : seatOf(V(0, 1, 0), gun ? V(-0.7, 0, -0.7) : V(0, 0, 1)),
    aside: model.gun?.fore ? V(0, 0, model.gun.fore) : undefined,
    turn: gun ? (model.gun!.butt ? 0.9 : 0.35) : shaft ? 9 : 0.2,
    turnLeft: gun ? 0.8 : shaft ? 9 : 0.45,
    slide: model.gun?.foregrip ? [0, 0] : gun && model.gun!.load === "mag" ? [-0.05, 0.05] : gun ? [-0.18, 0.08] : model.offhand > 0 ? [-0.3, 0.15] : model.offhand < -0.2 ? [-0.05, 0.22] : [-0.03, 0.03],
    cock: gun && !model.gun!.foregrip ? 0.7 : 0,
    flips: kind === "spear" || kind === "javelin", // (never a short stabbing spear)
    ends: [box.min.y, box.max.y],
    close: gun || bow,
  };
}

/**
 * Where an archer's string hand stops, measured from the top of his neck: a little below his chin, just behind it,
 * and `hand` metres (half a fist and a finger's breadth) outside whatever is on his head at that height.
 */
const DRAW = { height: -0.115, ahead: 0, hand: 0.06 };
/**
 * How far from the shoulder a weapon can be pushed, compared with the length of the arm (metres). The fist adds a little,
 * but not over the shoulder, where the hand is bent up square to the arm: asked for more, the arm would twist to find it.
 */
const REACH = { over: -0.03, one: 0.03, other: 0.07 };
/** The lowest the middle of a weapon's shaft goes (metres off the ground). */
const FLOOR = 0.03;
/** How far his hips move over towards the foot that carries him (a share of the way, and at most so many metres). */
const SHIFT = 0.3, SHIFT_MOST = 0.055;
/** How far up on the toes a foot goes before his hips have to come down instead (radians). */
const TIPTOE = 0.6;
/** How far ahead he feels for the ground (seconds), how far his hips go down to reach it (metres), and how briskly. */
const SOON = [0.05, 0.1, 0.15], SINK_MOST = 0.22, SPRING = 16;

export class Fighter {
  readonly figure: Figure;
  readonly look: Look;
  /** What is in hand right now, for the swing trail and missiles. */
  weapon!: WeaponModel;
  kind: WeaponKind = "sword";
  /** True for the short moment a blade is actually cutting (the trail is drawn then). */
  swinging = false;
  private models = new Map<string, WeaponModel>();
  private current = "";
  private twoHanded = false;
  /** The stance he was in, and how much of the move over to a new weapon's stance is left (1 to 0). */
  private guard: Pose = { ...STAND };
  private changing = 0;
  private thrown = false;
  /** Fighting bare-handed: the fist or foot that strikes, and where his right foot was put last. */
  private limb: Limb = "R";
  private kicking = { x: 0, y: 0, z: 0, toe: 0, turn: 0, roll: 0 };
  /** How far his hips have moved over the foot that carries him, sideways and ahead, and how far he had to sink to reach. */
  private over = { x: 0, z: 0, sink: 0, sinking: 0 };
  private snap = true;
  private px = 0;
  private pz = 0;
  private speed = 0;
  private capeSwing = 0.1;
  private pose: Pose = { ...STAND };
  private a: Pose = { ...STAND };
  private b: Pose = { ...STAND };
  private tmp = new THREE.Vector3();
  private q1 = new THREE.Quaternion();
  private q2 = new THREE.Quaternion();
  /** How each weapon is held, and the one in hand now. */
  private grips = new Map<WeaponModel, GripStyle>();
  private grip!: GripStyle;
  /** Something has pushed the weapon since the arms were last fitted to it, or it is touching something. */
  private pushed = false;
  private pin: Pin | null = null;
  private lastDt = 0;
  /** True when the left hand should be holding the weapon's shaft this frame. */
  private bothHands = false;
  /** Where on the weapon the left hand is (metres from the right hand). */
  private leftAt = 0;
  /** Archery: how far the bow is raised to aim, and how far the string is pulled (0 to 1), and whether his hand is on it. */
  private aim = 0;
  private pull = 0;
  private nocked = false;
  /** How far the string hand has sprung back after letting go (0 to 1), and how far outside his head it draws. */
  private loosed = 0;
  private beside: number | null = null;
  /** The way the enemy is (his body may be turned side-on to it). */
  private yaw = 0;
  /** Guns: where the right hand is when it isn't on the grip, and whether the gun is being placed by the drill. */
  /** Flat-out running between cover: how much of it shows (0 to 1), and where he is in his stride. */
  private sprint = 0;
  /** How much of that is upright running rather than creeping. */
  private upright = 0;
  private stride = 0;
  /** How far his left foot is ahead of his right (metres). */
  private legsApart = 0;
  /** How far down he is behind his cover (0 to 1). */
  private crouch = 0;
  private tuck = 0;
  private loadHand: { at: THREE.Vector3; axis: THREE.Vector3 } | null = null;
  private loadLeft: { at: THREE.Vector3; axis: THREE.Vector3 } | null = null;
  private gunPlaced = false;
  /** Where the gun was in the last picture (measured from his chest), and how much of a move to a new place is left. */
  private gunWas = { at: new THREE.Matrix4(), placed: false, left: 0 };
  /** How exactly the gun has to stay where it was put (0 = carried, 1 = aimed or being loaded). */
  private firm = 0;
  /** What he was last doing with his gun as a gun, and when. */
  private lastGun: { now: GunMoment; time: number } | null = null;
  /** How far a gun is up at his shoulder (0 to 1). */
  private levelled = 0;
  /** The same for the way his hand sits on it, which changes no faster than a hand can. */
  private seated = 0;
  /** How he falls, once it has been worked out (only for the man who dies). */
  fallen: FallenMan | null = null;

  /** `face` gives him his own face; without it every one of these warriors looks the same. */
  constructor(readonly who: number, readonly warrior: Warrior, sideColor: string, private choreo: Script, look?: Look, face = warrior.id) {
    this.look = look ?? lookFor(warrior);
    const kinds = warrior.weapons.map((w) => weaponKind(w.name, w.range)), twoHands = this.look.shield !== "none" || warrior.weapons.some((w, i) => kinds[i] === "bow" || kinds[i] === "fists" || !!/one in each hand/i.test(w.name) || this.usesBothHands(kinds[i], w.name));
    // The bayonet and the butt belong to the gun he carries, so they share its model.
    const gun = warrior.weapons.find((w) => weaponKind(w.name, w.range) === "longgun"), gunModel = gun && buildWeapon("longgun", gun.name);
    // (A soldier's left hand lies open under his gun, unless it has an upright handle.)
    this.figure = new Figure(this.look, sideColor, warrior.stats.strength, face, ["fist", kinds.includes("longgun") && !gunModel?.gun?.foregrip ? "cradle" : twoHands ? "fist" : "loose"]);
    for (const w of warrior.weapons) {
      const kind = weaponKind(w.name, w.range);
      this.models.set(w.name, gunModel && (kind === "longgun" || kind === "bayonet" || kind === "butt") ? holdAs(kind, gunModel) : buildWeapon(kind, w.name));
    }
    // Start with something in hand even before the fight plan says which weapon.
    this.arm((warrior.weapons.find((w) => weaponKind(w.name, w.range) !== "shield") ?? warrior.weapons[0]).name);
    this.current = "";
  }

  /** The name of the weapon he is using now. */
  get using(): string {
    return this.current;
  }

  /** Every weapon he carries. */
  get arms(): WeaponModel[] {
    return [...this.models.values()];
  }

  reset() {
    this.snap = true;
    this.fallen?.pickUp();
    this.figure.forget();
  }

  private arm(name: string) {
    if (name === this.current) return;
    this.current = name;
    this.changing = 1;
    const def = this.warrior.weapons.find((w) => w.name === name);
    let kind = weaponKind(name, def?.range ?? "short");
    if (kind === "shield") {
      // A shield bash: keep the sword (or whatever) in the right hand.
      const other = this.warrior.weapons.find((w) => w.range === "short" && weaponKind(w.name, w.range) !== "shield");
      if (!other) return;
      name = other.name;
      kind = weaponKind(other.name, other.range);
    }
    const model = this.models.get(name);
    if (!model) return;
    const same = this.weapon?.object === model.object;
    if (this.weapon) this.weapon.object.removeFromParent();
    this.weapon = model;
    this.kind = kind;
    const fig = this.figure;
    this.twoHanded = this.usesBothHands(kind, name);
    let grip = this.grips.get(model);
    if (!grip) this.grips.set(model, (grip = gripStyle(kind, model)));
    this.grip = grip;
    if (same) this.gunWas.left = 1; // (from musket to bayonet he keeps hold of it, and only shifts it)
    else fig.letGo();
    if (kind === "bow") {
      model.object.rotation.set(0, Math.PI / 2, 0);
      fig.gripL.add(model.object);
    } else {
      model.object.rotation.set(0, 0, 0);
      fig.gripR.add(model.object);
    }
    fig.leftHand(model.left ?? null);
  }

  private usesBothHands(kind: WeaponKind, name: string) {
    return this.look.shield === "none" && kind !== "bow" && (TWO_HANDED.includes(kind) || (/katana|longsword|claymore|two-hand|nodachi|zweih|bokken/i.test(name) && !/one in each hand/i.test(name)));
  }

  /** The blade's two ends in world space (for the trail). */
  edge(base: THREE.Vector3, tip: THREE.Vector3) {
    const o = this.weapon.object;
    o.localToWorld(base.set(0, this.weapon.edge[0], 0));
    o.localToWorld(tip.set(0, this.weapon.edge[1], 0));
  }

  /** A gun's muzzle and pan in world space, and the way it points. */
  muzzle(): { at: THREE.Vector3; dir: THREE.Vector3; pan: THREE.Vector3 | null; smoke: number; quiet: boolean } | null {
    const gun = this.weapon.gun, o = this.weapon.object;
    if (!gun) return null;
    return { at: o.localToWorld(gun.muzzle.clone()), dir: new THREE.Vector3(0, 1, 0).transformDirection(o.matrixWorld), pan: gun.pan ? o.localToWorld(gun.lock.clone()) : null, smoke: gun.smoke, quiet: !!gun.quiet };
  }
  /** A point on the weapon in world space: 0 = where the striking part starts, 1 = the very tip. */
  strikePoint(out: THREE.Vector3, along = 1) {
    if (this.bare) return this.figure.striker(this.limb, out);
    const [from, to] = this.weapon.edge;
    return this.weapon.object.localToWorld(out.set(0, from + (to - from) * along, 0));
  }
  /** Halfway up the weapon from the hand: where a parry catches a blow. */
  parryPoint(out: THREE.Vector3) {
    return this.weapon.object.localToWorld(out.set(0, this.weapon.edge[1] * 0.5, 0));
  }
  /** World position of the weapon hand. */
  hand(out: THREE.Vector3) {
    // (With bare hands: where the limb that strikes is joined to him.)
    if (this.bare) return (this.limb === "foot" ? this.figure.legR : this.limb === "L" ? this.figure.armL : this.figure.armR).upper.getWorldPosition(out);
    return this.figure.gripR.getWorldPosition(out);
  }
  /** Nothing in his hands but his fists. */
  get bare() {
    return this.kind === "fists";
  }
  /** Which fist or foot this blow is struck with. */
  strikeWith(clip: Beat["clip"]) {
    this.limb = limbOf(clip) ?? "R";
  }
  /** True when the weapon is in the right hand and can be steered (a bow sits in the left). */
  get steerable() {
    return this.kind !== "bow" && !this.thrown && !this.gunPlaced && !this.fallen?.lying;
  }
  /** How he holds a spear in one hand: up over his shoulder, or low like a sword (a short one). Null for anything else. */
  get oneHandSpear(): "over" | "one" | null {
    if (this.kind === "shortspear") return this.twoHanded ? null : "one";
    return holdOf(this.kind, this.twoHanded) === "over" ? "over" : null;
  }
  /** A point on the face of his shield (x, y measured across the face from its centre). False if he has none. */
  shieldPoint(out: THREE.Vector3, x = 0, y = 0): boolean {
    const sh = this.figure.shieldObject;
    if (!sh || this.look.shield === "none") return false;
    sh.localToWorld(out.set(x, y, SHIELD_SIZE[this.look.shield].front + 0.02));
    return true;
  }

  /** Shift the weapon by `delta` (world metres); it keeps pointing the same way. The arm follows in `finish`. */
  moveWeapon(delta: THREE.Vector3) {
    const fig = this.figure, grip = fig.gripR, arm = fig.armR;
    if (this.bare) {
      const to = this.strikePoint(new THREE.Vector3()).add(delta);
      if (this.limb !== "foot") return fig.punchTo(this.limb === "L" ? fig.armL : fig.armR, to);
      const k = this.kicking, by = delta.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, -fig.root.rotation.y);
      fig.placeFoot(fig.legR, (k.x += by.x), (k.y += by.y), (k.z += by.z), k.toe, k.turn, k.roll);
      return fig.legR.upper.updateMatrixWorld(true);
    }
    // Not further than the arm can stretch.
    const at = grip.getWorldPosition(this.tmp).add(delta), shoulder = arm.upper.getWorldPosition(new THREE.Vector3()), far = at.distanceTo(shoulder), most = arm.a + arm.b + REACH[this.oneHandSpear ?? "other"];
    if (far > most) at.sub(shoulder).multiplyScalar(most / far).add(shoulder);
    grip.position.copy(grip.parent!.worldToLocal(at));
    grip.updateMatrixWorld(true);
    this.pushed = true;
  }
  /** Turn the weapon about the hand by a world-space rotation. */
  turnWeapon(turn: THREE.Quaternion) {
    if (this.bare) return;
    const fig = this.figure;
    fig.gripR.getWorldQuaternion(this.q1).premultiply(turn);
    fig.gripR.quaternion.copy(fig.gripR.parent!.getWorldQuaternion(this.q2).invert().multiply(this.q1));
    fig.gripR.updateMatrixWorld(true);
    this.pushed = true;
  }
  /** The weapon is meeting something at this point of it: keep it there while the arms are fitted. `firmly` runs 0 to 1. */
  hold(point: THREE.Vector3, firmly: number) {
    if (this.bare) return;
    if (!this.pin || firmly >= this.pin.hold) this.pin = { at: point.distanceTo(this.hand(this.tmp)), hold: firmly };
  }

  /** World position of the chest (camera target, popups, missile aim). */
  chest(out: THREE.Vector3) {
    return this.figure.chest.getWorldPosition(out);
  }

  /**
   * Act out this moment. `time` is the replay clock (negative during the intro), `dt` the seconds since
   * the last frame, `hp` and `stamina` run 0 to 1.
   */
  update(time: number, dt: number, stance: Stance, hp: number, stamina: number, introFlourish: number) {
    const fig = this.figure, ch = this.choreo, style = this.look.style;
    // His legs have gone: from here on the fall takes its course.
    if (this.fallen && time >= this.fallen.from) {
      this.thrown = this.gunPlaced = this.pushed = this.swinging = false;
      this.arm(this.fallen.weapon);
      (this.weapon.missile ?? this.weapon.object).visible = !this.fallen.unarmed;
      this.weapon.draw?.(null);
      this.fallen.show(time);
      fig.setFlush(Math.max(0, 1 - (time - ch.dies(this.who)!.at) / 0.4));
      this.capeSwing += (-0.3 - this.capeSwing) * Math.min(1, dt * 4);
      fig.setCape(this.capeSwing, this.fallen.from);
      this.speed = 0;
      this.snap = false;
      return;
    }
    const shield = this.look.shield !== "none";
    // He changes weapon in good time for the next blow, but not in the middle of this one (a gun is quicker done with).
    const beats = ch.beatsOf(this.who);
    let blow: Beat | undefined;
    for (const b of beats) if (b.actor === this.who && time > b.release - 0.5 && time < b.release + (b.shot ? 0.3 : 0.62)) blow = b;
    this.arm(blow?.weapon ?? ch.weaponAt(this.who, time + 0.5));

    // How fast is he actually moving over the ground?
    if (this.snap) {
      this.px = stance.x;
      this.pz = stance.z;
      this.speed = 0;
    } else if (dt > 0) {
      const v = Math.hypot(stance.x - this.px, stance.z - this.pz) / dt;
      this.speed += (v - this.speed) * Math.min(1, dt * 8);
    }
    this.px = stance.x;
    this.pz = stance.z;
    fig.root.position.set(stance.x, 0, stance.z);
    this.yaw = stance.yaw;

    // ── Base stance: standing tall before the fight, guard once it starts, a forward lean when running ──
    const pose = this.pose;
    const hold = holdOf(this.kind, this.twoHanded);
    this.changing = this.snap || dt <= 0 ? 0 : Math.max(0, this.changing - dt / 0.3);
    const guard = mix(guardPose(this.kind, shield, style, hold), this.guard, smooth(this.changing), this.guard);
    const ready = time < 0 ? Math.max(0, 1 + time / 0.5) : 1; // drop into guard over the last half second of the intro
    mix(standPose(this.kind), guard, ready * ready * (3 - 2 * ready), pose);
    let showing = time < 0 && introFlourish >= 0 && introFlourish < 1.8; // arms are busy with a flourish or a victory pose
    if (showing) playClip(this.bare ? SHADOWBOX : FLOURISH[style], introFlourish, { ...pose }, pose);
    // In a shield wall: square to the front, the shield high and flat towards the enemy, eyes over the rim. It walks, so nobody swings his arms.
    const wall = stance.wall ?? 0;
    if (wall > 0) {
      // (No two hold it quite alike: one a hand higher, one more bent, and none of them keeps perfectly still.)
      const own = (k: number, rate: number) => 0.6 * Math.sin(this.who * k + 1) + 0.4 * Math.sin(time * rate * (1 + 0.09 * (this.who % 5)) + this.who * k);
      const held = shield ? { ...WALL, lRaise: WALL.lRaise! + 0.11 * own(2.4, 0.9), lOut: WALL.lOut! + 0.09 * own(4.1, 0.7), twist: WALL.twist! + 0.12 * own(3.3, 0.6), headPitch: WALL.headPitch! + 0.05 * own(5.7, 1.1) } : {};
      mix(pose, { ...pose, ...held, lean: 0.18 + 0.07 * own(1.9, 0.8), hipsY: 0.82 + 0.02 * own(2.9, 0.5) }, wall, pose);
    }
    const run = Math.max(0, Math.min(1, (this.speed - 1.6) / 2.5)) * (1 - ch.closeness(time, this.who)) * (1 - wall);
    const beatRate = style === "agile" ? 5.2 : style === "wild" ? 3.4 : 2.6;
    const tired = 1 - stamina, hurt = 1 - hp;
    if (run > 0) {
      // The arms swing with the opposite legs, and he leans into it a little.
      const swing = THREE.MathUtils.clamp(this.legsApart / 0.8, -1, 1);
      pose.lean += 0.12 * run;
      pose.twist += 0.12 * swing * run;
      pose.rRaise += (0.2 + swing * 0.35 - pose.rRaise * 0.5) * run;
      pose.lRaise += (0.3 - swing * 0.45 - pose.lRaise * 0.4) * run;
      pose.hipsY += 0.04 * run;
    }
    // Running for cover (see duelRun.ts), or creeping there with short, low steps.
    const dash = stance.running ? (ch.steps(this.who)?.running(time) ?? null) : null, creeps = dash?.creep ? 0 : 1;
    if (dash) {
      this.upright = this.sprint <= 0 ? creeps : this.upright + THREE.MathUtils.clamp(creeps - this.upright, -dt * 5, dt * 5);
      this.stride = dash.stride;
    }
    this.sprint = this.snap ? 0 : this.sprint + THREE.MathUtils.clamp((dash ? 1 : 0) - this.sprint, -dt * 7, dt * 7);
    const upright = this.sprint * this.upright;
    if (upright > 0) mix(pose, { ...pose, ...runPose(guard, this.stride, hold, shield, !!this.weapon.gun?.butt && this.kind === "longgun", this.kind === "bow") }, upright, pose);
    // Breathing and readiness: lighter fighters bounce, tired ones heave, wounded ones hunch.
    const breath = Math.sin(time * (2 + tired * 3) + this.who);
    pose.hipsY += Math.sin(time * beatRate + this.who * 1.7) * (style === "agile" ? 0.022 : 0.01) * ready - hurt * 0.05 - tired * 0.02;
    pose.lean += breath * (0.012 + tired * 0.05) + hurt * 0.16 + tired * 0.06;
    pose.blade += Math.sin(time * 1.7 + this.who * 2) * 0.05 + tired * 0.25;
    pose.rRaise -= tired * 0.12;
    pose.bend += hurt * 0.08 * (this.who % 2 ? 1 : -1);
    pose.headPitch += hurt * 0.1;
    // Behind a gun he stands still and square to his work.
    const gunner = this.gunMoment(time);
    if (gunner) {
      if (gunner.aim > 0) mix(pose, { ...pose, ...AIMING[this.kind === "pistol" ? "pistol" : "longgun"] }, gunner.aim, pose);
      if (gunner.busy) mix(pose, { ...pose, ...LOADING }, gunner.busy.weight, pose);
    }
    const crouch = stance.crouch ?? 0, lean = stance.lean ?? 0;
    this.crouch = crouch;
    this.tuck = (stance.tuck ?? 0) * (1 - (gunner?.aim ?? 0));
    if (crouch > 0) {
      // Down on his haunches, back bent, head low (but still looking ahead when he aims).
      const aiming = gunner?.aim ?? 0;
      pose.hipsY -= crouch * 0.53;
      pose.hipsZ -= crouch * 0.1;
      pose.lean += crouch * (0.42 - 0.3 * aiming);
      pose.headPitch += crouch * 0.12 * (1 - aiming);
    }
    pose.bend += 0.16 * lean;
    // Between exchanges he straightens up a little and lets the guard ease, then sinks back in to engage.
    const rest = time > 0 ? ch.rest(time, this.who) : 0;
    pose.hipsY += 0.035 * rest;
    pose.lean -= 0.05 * rest;
    pose.lRaise -= (shield ? 0.12 : 0.08) * rest;
    pose.rElbow -= 0.1 * rest;

    // ── Moves from the fight plan ──
    this.swinging = false;
    this.aim = this.pull = this.loosed = 0;
    this.nocked = false;
    let dead = false, done = -1, hidden = false, flush = 0;
    const base = this.a, out = this.b;
    for (const beat of beats) {
      if (beat.actor === this.who) {
        const at = time - beat.release;
        if (at > -0.8 && at < 0.8) {
          Object.assign(base, pose);
          // A blow that is blocked or parried bounces off instead of following through.
          const stopped = !beat.hit && !beat.ranged && isStopped(beat.reaction);
          // One that lands bites and is pulled back. Only a clean miss swings all the way through, and so does his arm after a throw.
          if (playClip(attackMoves(beat.clip, hold, stopped ? "stopped" : beat.hit && !beat.ranged ? "landed" : "missed"), at, base, out)) Object.assign(pose, out);
          if (!beat.ranged && !this.bare && at > -0.1 && at < 0.12) this.swinging = true;
          if (beat.clip === "shoot") {
            this.aim = Math.max(this.aim, smooth((at + 0.72) / 0.24) * (1 - smooth((at - 0.22) / 0.35)));
            this.nocked = at > -0.72 && at < 0;
            this.pull = at < 0 ? smooth((at + 0.5) / 0.4) : 0;
            this.loosed = at >= 0 && at < 0.28 ? Math.max(0.01, smooth(at / 0.09)) : 0;
          }
          if (beat.clip === "throw" && at > 0 && at < 0.7) hidden = true; // the javelin has left his hand
        }
      } else if (beat.target === this.who) {
        const at = time - beat.impact;
        if (beat.kill && at >= 0) {
          dead = true;
          done = at;
          Object.assign(base, pose);
          playClip(ch.dies(this.who)!.death.clip, at, base, pose);
          flush = Math.max(flush, 1 - at / 0.4);
        } else if (!beat.kill && at > -0.4 && at < 0.8 + STRUCK_LATE + STOPPING) {
          Object.assign(base, pose);
          // Hit just as his own blow goes in, he finishes it first: the blow shows on him a moment late.
          const mine = beat.hit ? beats.find((o) => o.actor === this.who && !o.ranged && beat.impact > o.release - 0.15 && beat.impact < o.release + STRUCK_LATE) : undefined;
          // How far he still is into a blow of his own when it shows (1 = right behind it, 0 = back on guard).
          const shows = mine ? mine.release + STRUCK_LATE : beat.impact;
          const forward = beat.hit ? beats.reduce((most, o) => (o.actor === this.who && !o.ranged && shows > o.release ? Math.max(most, 1 - THREE.MathUtils.smoothstep(shows - o.release, 0.15, 0.5)) : most), 0) : 0;
          if (playClip(reactionMoves(beat.reaction, hold), forward > 0 ? slower(time - shows, STOPPING * forward) : time - shows, base, out)) {
            out.hipsZ += (pose.hipsZ - out.hipsZ) * (1 - STOPPED_SHORT) * forward;
            // Mirror dodges so he doesn't always lean the same way; hit harder on a critical.
            const side = beat.pick % 2 ? 1 : -1;
            if (beat.reaction === "sidestep" || beat.reaction === "wound") {
              out.bend *= side;
              out.hipsX *= side;
              if (beat.reaction === "wound") out.twist = pose.twist + (out.twist - pose.twist) * side;
            }
            if (beat.hit && beat.crit) mix(pose, out, 1.35, out);
            // Struck in the middle of his own blow, his weapon arm finishes what it was doing: only his body gives.
              // (If he was still parrying as he began it, the arm goes over from one to the other as he winds up.)
            const busy = beats.find((o) => o.actor === this.who && !o.ranged && time > o.release - 0.4 && time < o.release + 0.45);
            if (busy) {
              const since = time - busy.release, keeps = THREE.MathUtils.smoothstep(since, -0.4, -0.25) * (1 - THREE.MathUtils.smoothstep(since, 0.2, 0.45));
              for (const k of WEAPON_ARM) out[k] += (pose[k] - out[k]) * keeps;
              // (His arm hangs from his chest, so when the blow rocks him back the arm lifts by as much to stay on its line.)
              out.rRaise += (out.lean - pose.lean) * keeps;
            }
            Object.assign(pose, out);
          }
          if (beat.hit && at >= 0) flush = Math.max(flush, 1 - at / 0.35);
        }
        if (beat.hit && shield && !beat.ranged && at > -0.26 && at < 0.75) {
          // The blow that lands is the one that got past his shield: it is caught wide of the body, a moment late,
          // and stays wide until the weapon has been pulled back out.
          const open = at < -0.03 ? (at + 0.26) / 0.23 : at < 0.33 ? 1 : 1 - (at - 0.33) / 0.42;
          const wide = open * open * (3 - 2 * open);
          pose.lOut += 1.6 * wide;
          pose.lRaise += 0.2 * wide;
          pose.shieldTurn += 1.2 * wide;
        }
      }
    }
    const won = dead ? null : ch.wonAt(this.who);
    if (won !== null && time - won > 0.5) {
      this.victory(time - won, pose, base, out);
      showing = true;
      done = time - won - 0.5;
    }
    // Feints and flinches during the breathers (never while a real move is playing nearby).
    if (!dead) {
      for (const f of ch.feints) {
        const at = time - f.at;
        if (at < -0.45 || at > 0.7) continue;
        Object.assign(base, pose);
        const thrusts = this.kind === "spear" || this.kind === "bayonet" || this.kind === "shortspear" || this.kind === "polearm" || (this.kind === "shortsword" && f.pick % 2 === 0);
        const clip = this.bare ? (f.actor === this.who ? FIST_FEINT : COVER_UP) : f.actor === this.who ? FEINTS[!thrusts ? "cut" : hold === "over" ? "over" : hold === "pole" ? "pole" : "jab"] : FLINCH[shield ? "shield" : hold === "pole" ? "pole" : "blade"];
        if (playClip(clip, at, base, out)) Object.assign(pose, out);
      }
    }
    if (dead) this.aim = this.pull = this.loosed = 0;
    fig.setFlush(Math.max(0, flush));
    this.thrown = hidden;
    (this.weapon.missile ?? this.weapon.object).visible = !hidden;
    const facing = (fig.root.rotation.y = stance.yaw - pose.turn);
    const feet = this.stand(time, dt, stance, facing, pose);
    fig.setPose(pose);

    // ── Legs ──
    [fig.legL, fig.legR].forEach((leg, i) => {
      const f = feet[i];
      const k = i ? pose.kick : 0;
      if (k > 0) {
        // The kicking foot comes off the ground and goes out towards the enemy, sole first.
        const off = stance.yaw - facing, x = Math.sin(off) * pose.kickZ, z = Math.cos(off) * pose.kickZ, mix = THREE.MathUtils.lerp;
        this.kicking = { x: mix(f.x, x, k), y: mix(f.y, pose.kickY, k), z: mix(f.z, z, k), toe: mix(f.toe, 0, k), turn: mix(f.turn, off + 1.5, k), roll: -1.35 * k };
        const c = this.kicking;
        fig.placeFoot(leg, c.x, c.y, c.z, c.toe, c.turn, c.roll);
      } else fig.placeFoot(leg, f.x, f.y, f.z, f.toe, f.turn);
    });

    // ── Guns: level at the enemy, or go through the loading drill ──
    this.loadHand = this.loadLeft = null;
    this.gunPlaced = false;
    this.firm = this.levelled = 0;
    // (When it is over he doesn't let go at once, not even if he was hit while he aimed or loaded: his gun sinks with him.)
    const holding = done >= 0 ? 1 - smooth(done / 0.4) : showing ? 0 : time < 0 ? Math.max(0, 1 + time / 0.5) : 1;
    if (this.weapon.gun && (holding > 0 || !(dead || showing))) this.placeGun(gunner && done >= 0 ? lettingGo(gunner, holding) : gunner, stance.yaw, holding);

    if (dead && done > 0.12 && ch.dies(this.who)!.death.clutch && !shield && this.kind !== "bow") {
      // His free hand goes to the wound.
      fig.root.updateMatrixWorld(true);
      this.loadLeft = { at: this.wound(new THREE.Vector3()), axis: new THREE.Vector3(1, 0.35, 0).normalize().transformDirection(fig.chest.matrixWorld) };
    }

    if (this.weapon.gun) this.steadyGun(dt);
    this.seated = this.snap || dt <= 0 ? this.levelled : this.seated + THREE.MathUtils.clamp(this.levelled - this.seated, -dt * 5, dt * 5);

    if (!this.gunPlaced && pose.aim > 0) this.pointAhead(stance.yaw, pose.aim);

    // (Before the fight a sword or a spear waits in one hand.)
    this.bothHands = this.twoHanded && ((!dead && !showing) || (this.gunPlaced && done >= 0)) && !this.thrown && (time > -0.45 || !!this.weapon.gun);
    if (!this.gunPlaced) this.leftAt = this.weapon.offhand;
    fig.root.updateMatrixWorld(true);
    fig.slingShield(this.kind === "bow");
    if (this.kind !== "bow") fig.faceShield(stance.yaw, dead ? 0.35 * smooth(done / 0.5) : 0, pose.shieldTilt, pose.shieldTurn);
    {
      const target = 0.08 + Math.min(0.85, this.speed * 0.17) + Math.sin(time * 2.2 + this.who) * 0.03 - pose.lean * 0.5;
      this.capeSwing += (target - this.capeSwing) * Math.min(1, dt * 6 + (this.snap ? 1 : 0));
      fig.setCape(this.capeSwing, time);
    }
    if (this.kind !== "bow" && !this.gunPlaced && !this.bare) this.offGround();
    this.lastDt = dt;
    this.pin = null;
    this.settle(dt, this.kind === "bow" ? this.drawBow() : null, false);
    fig.root.updateMatrixWorld(true);
    this.weapon.swing?.(dt, this.swinging ? 1 : 0);
    this.snap = false;
  }

  /** Where a wounded man puts his hand: the front of his ribs, low down. */
  private wound(out: THREE.Vector3) {
    return this.figure.chest.localToWorld(out.set(0.03, 0, 0.15));
  }

  /**
   * Work out beforehand how he goes down. `act` plays him at a moment (as the replay will), `from` is where the
   * killing blow comes from, and `obstacles` keeps him out of walls and cover.
   */
  rehearseFall(act: (time: number, dt: number) => void, from: { x: number; z: number }, obstacles?: Obstacles) {
    const { at: killed, death: { gives, fall } } = this.choreo.dies(this.who)!, begins = killed + gives, dt = 1 / 60, fig = this.figure;
    this.fallen = null;
    this.reset();
    let before: THREE.Vector3[] = [], weaponWas = new THREE.Matrix4(), shieldWas = new THREE.Matrix4();
    const weapon = () => this.weapon.object.matrixWorld, shield = this.look.shield !== "none" ? fig.shieldObject : null;
    for (let k = -90; k <= 0; k++) {
      act(begins + k * dt - 1e-4, k === -90 ? 0 : dt);
      if (k !== -1) continue;
      before = jointsOf(fig);
      weaponWas = weapon().clone();
      if (shield) shieldWas = shield.matrixWorld.clone();
    }
    const root = { at: fig.root.position.clone(), turn: fig.root.rotation.y }, away = new THREE.Vector3(root.at.x - from.x, 0, root.at.z - from.z).normalize();
    const body = new Ragdoll(fig, before, dt, fall, away, this.wound(new THREE.Vector3()), obstacles), dropped: Dropped[] = [], left = new THREE.Vector3(away.z, 0, -away.x);
    if (!this.thrown && !this.bare) {
      const box = boxOf(this.weapon.object);
      dropped.push(drop(this.weapon.object, outline(box, false), weapon().clone(), weaponWas, dt, body.balls, left.clone().multiplyScalar(-1.5).setY(fall.spin * 0.4), obstacles));
    }
    if (shield && this.look.shield !== "none") {
      const size = SHIELD_SIZE[this.look.shield], box = new THREE.Box3(new THREE.Vector3(-size.hw, -size.hh, -0.03), new THREE.Vector3(size.hw, size.hh, size.front));
      dropped.push(drop(shield, outline(box, size.round), shield.matrixWorld.clone(), shieldWas, dt, body.balls, left.clone().multiplyScalar(-1).setY(1.5), obstacles));
    }
    const second = this.weapon.left;
    if (second) {
      second.updateWorldMatrix(true, false);
      second.userData.weapon = true;
      dropped.push(drop(second, outline(boxOf(second), false), second.matrixWorld.clone(), second.matrixWorld.clone(), dt, body.balls, left.clone().multiplyScalar(-1).setY(0.6), obstacles));
    }
    this.fallen = new FallenMan(fig, begins, root, body, dropped, this.current, this.thrown || this.bare);
    this.reset();
  }

  /** What he is doing with his gun. If he goes over to the bayonet while it is still at his shoulder, he brings it down first. */
  private gunMoment(time: number): GunMoment | null {
    const now = this.choreo.guns?.at(this.who, time) ?? null, last = this.lastGun;
    if (this.snap) this.lastGun = null;
    if (this.kind === "longgun" || this.kind === "pistol") {
      this.lastGun = now && { now, time };
      return now;
    }
    const left = last && this.weapon.gun ? 1 - smooth((time - last.time) / 0.3) : 0;
    return last && left > 0 && time >= last.time ? lettingGo(last.now, left) : null;
  }

  /** Close the hands round what they hold and bend the arms to suit. */
  private settle(dt: number, nock: THREE.Vector3 | null, again: boolean) {
    const bow = this.kind === "bow", o = this.weapon.object;
    const string = nock && { at: nock, axis: new THREE.Vector3(), front: new THREE.Vector3(0, -1, 0).transformDirection(o.matrixWorld) };
    // Reaching for the bowstring, the elbow is out to the side. Drawing, it goes up and back in line with the arrow; behind a levelled long gun one stands
    // out to the side and the other is under the gun.
    const shoulder = this.figure.armR.upper.getWorldPosition(new THREE.Vector3()), yaw = this.yaw, right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    // (He draws with his palm turned half down, thumb towards his neck.)
    string?.axis.copy(right).multiplyScalar(-0.85).setY(0.5).addScaledVector(string.front, -string.front.dot(string.axis)).normalize();
    const elbows: Holding["elbows"] = {};
    if (string) elbows.R = { at: shoulder.addScaledVector(right, 0.3).setY(shoulder.y - 0.1).lerp(nock!.clone().addScaledVector(string.front, -0.36).addScaledVector(right, 0.05), this.loosed > 0 ? 1 : this.pull), pull: 1 };
    else if (this.weapon.gun?.butt && this.firm > 0) {
      // (Working the bolt it comes up level with the shoulder, no higher.)
      if (!this.loadHand) elbows.R = { at: shoulder.add(right).setY(shoulder.y - 1.5), pull: this.firm };
      else if (this.levelled > 0.5) elbows.R = { at: shoulder.add(right).setY(shoulder.y - 0.3), pull: 1 };
      if (!this.loadLeft) elbows.L = { at: o.localToWorld(new THREE.Vector3(0, this.leftAt, 0)).setY(shoulder.y - 0.4), pull: this.firm };
    }
    else if (this.grip.flips && !this.bothHands && !this.thrown) {
      // A spear or javelin held up over the shoulder: the elbow stands out to the side, not folded in front of his chest.
      const up = THREE.MathUtils.smoothstep(this.hand(new THREE.Vector3()).y - shoulder.y, -0.12, 0.03);
      if (up > 0) elbows.R = { at: shoulder.addScaledVector(right, 0.3).setY(shoulder.y - ELBOW_HANGS), pull: ELBOW_OUT * up };
    }
    this.figure.settle({ dt, elbows, weapon: o, grip: this.grip, kind: bow ? "bow" : "normal", bare: this.bare, both: this.bothHands && !this.loadLeft, left: this.loadLeft, along: this.leftAt, firm: bow ? this.aim : this.firm, aiming: this.seated, pin: this.pin, right: string ?? this.loadHand }, again);
    this.pushed = false;
  }

  /** Last step of each frame, once blows have been steered onto their targets: the arms follow the weapon. */
  /**
   * For a man nobody can see: he is only moved to where he stands, as he was when last seen. The next `update` puts
   * him straight into what he is doing by then, with no easing in.
   */
  drift(stance: Stance) {
    this.figure.root.position.set(stance.x, 0, stance.z);
    this.px = stance.x;
    this.pz = stance.z;
    this.speed = 0;
    this.swinging = this.pushed = false;
    this.snap = true;
  }

  finish() {
    if (this.pushed) this.settle(this.lastDt, null, true);
    this.figure.finish(this.speed);
  }

  /** Bringing a gun up, or letting it drop, takes a quarter of a second: it never jumps from one place to another. */
  private steadyGun(dt: number) {
    const grip = this.figure.gripR, was = this.gunWas, chest = this.figure.chest;
    this.figure.root.updateMatrixWorld(true);
    if (this.snap || dt <= 0) was.left = 0;
    else if (was.placed !== this.gunPlaced) was.left = 1;
    if (was.left > 0) {
      const share = Math.min(1, (dt * 4) / was.left);
      grip.matrix.copy(grip.parent!.matrixWorld).invert().multiply(between(chest.matrixWorld.clone().multiply(was.at), grip.matrixWorld, share)).decompose(grip.position, grip.quaternion, grip.scale);
      grip.updateMatrixWorld(true);
      was.left = Math.max(0, was.left - dt * 4);
    }
    was.placed = this.gunPlaced;
    was.at.copy(chest.matrixWorld).invert().multiply(grip.matrixWorld);
  }

  /** However the body is turned, a levelled spear or bayonet points at the enemy. */
  private pointAhead(yaw: number, aim: number) {
    this.figure.root.updateMatrixWorld(true);
    const to = new THREE.Vector3(0, 1, 0).transformDirection(this.weapon.object.matrixWorld), level = Math.hypot(to.x, to.z), off = yaw - Math.atan2(to.x, to.z);
    // (Not when it points straight up or away behind him: then there is no such thing as "ahead".)
    const turn = Math.atan2(Math.sin(off), Math.cos(off)), sure = THREE.MathUtils.smoothstep(level, 0.15, 0.6) * (1 - THREE.MathUtils.smoothstep(Math.abs(turn), 1.8, 2.5));
    this.turnWeapon(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn * aim * sure));
  }

  /** A long weapon in the hand of a man on his knees rests on the ground instead of going into it. */
  private offGround() {
    const o = this.weapon.object, hand = this.hand(new THREE.Vector3()), axis = new THREE.Vector3(0, 1, 0).transformDirection(o.matrixWorld);
    const most = Math.max(0, hand.y - FLOOR), [butt, point] = this.grip.ends;
    // How steeply it can point up or down before an end goes into the ground.
    const lowest = -Math.min(1, most / Math.max(0.01, point)), highest = Math.min(1, most / Math.max(0.01, -butt));
    const rise = THREE.MathUtils.clamp(axis.y, lowest, highest);
    if (Math.abs(rise - axis.y) < 1e-4) return;
    // Tip it about the hand, keeping its heading.
    const along = Math.sqrt(Math.max(0, 1 - rise * rise)) / Math.max(1e-3, Math.hypot(axis.x, axis.z));
    this.turnWeapon(new THREE.Quaternion().setFromUnitVectors(axis, new THREE.Vector3(axis.x * along, rise, axis.z * along).normalize()));
  }

  /** Put the gun to the shoulder (or hold the pistol out), kick when it fires, work the bolt, or load it. */
  private placeGun(now: GunMoment | null, yaw: number, up: number) {
    const fig = this.figure, gun = this.weapon.gun!, object = this.weapon.object;
    if (gun.rod && gun.stowed) {
      gun.rod.visible = false;
      gun.stowed.visible = true;
    }
    if (gun.bolt) gun.bolt.position.y = 0;
    if (gun.breech) gun.breech.rotation.x = 0;
    if (gun.mag?.userData.rest) {
      gun.mag.position.copy(gun.mag.userData.rest as THREE.Vector3);
      gun.mag.visible = true;
    }
    const since = now?.sinceShot ?? 99, flick = recoilStroke(since);
    if (gun.slide) gun.slide.position.y = -0.03 * flick;
    if (gun.bolt && gun.load !== "clip") gun.bolt.position.y = -0.06 * flick;
    if (gun.cock) gun.cock.rotation.x = now && now.sinceShot < 1.2 ? -0.35 : 0.55;
    if (!now && this.kind !== "longgun") return;
    fig.root.updateMatrixWorld(true);
    let place = object.matrixWorld.clone();
    this.leftAt = this.weapon.offhand;
    if (this.kind === "longgun") {
      place = between(place, ready(fig.root.matrixWorld, gun, this.crouch, this.tuck, this.sprint * this.upright), up);
      this.leftAt = gun.load === "ram" || gun.load === "clip" ? 0.36 : this.weapon.offhand;
    }
    if (now && now.aim > 0) {
      const ahead = new THREE.Vector3(Math.sin(yaw), -0.015, Math.cos(yaw)), up = new THREE.Vector3(0, 1, 0), kick = now.sinceShot < 0.6 ? Math.min(1, now.sinceShot / 0.04) * Math.exp(-now.sinceShot * 9) : 0;
      ahead.y += kick * (gun.butt ? 0.07 : gun.quiet ? 0.1 : 0.32) * (gun.butt && gun.load === "mag" ? 0.4 : 1);
      ahead.normalize();
      let at = new THREE.Vector3().setFromMatrixPosition(place);
      if (gun.butt) {
        // The butt sits in the hollow of the shoulder and the barrel runs under the right eye.
        fig.cheekDown(new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), now.aim);
        const eye = fig.eye(new THREE.Vector3()), shoulder = fig.armR.upper.getWorldPosition(new THREE.Vector3());
        at = eye.clone().sub(ahead.clone().multiplyScalar(eye.clone().sub(shoulder).dot(ahead)));
        at.y = eye.y - (gun.sight ?? 0.02) + gun.muzzle.z; // (the sights stand 2 cm above the middle of the barrel, and the barrel above the hand)
        at.addScaledVector(ahead, 0.075 - gun.butt.y - kick * 0.05);
        at.addScaledVector(new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)), 0.015); // a little outside the eye, to reach the shoulder
      } else at.addScaledVector(ahead, -kick * 0.05);
      place = between(place, pointing(at, ahead, up), now.aim);
    }
    if (now?.busy && gun.load !== "none") {
      const d = drill(gun, now.busy, fig.root.matrixWorld, fig.head.getWorldPosition(new THREE.Vector3()), fig.hips.getWorldPosition(new THREE.Vector3()), this.crouch, this.tuck), w = now.busy.weight;
      place = between(place, d.gun, w);
      this.leftAt += (d.left - this.leftAt) * w;
      if (d.hand) {
        const home = new THREE.Vector3().setFromMatrixPosition(place), axis = this.weapon.handle!.clone().transformDirection(place);
        if (!d.byLeft) this.loadHand = { at: home.lerp(d.hand.at, w), axis: axis.lerp(d.hand.axis, w).normalize() };
        else if (w > 0.35) this.loadLeft = d.hand;
      }
    } else if (gun.bolt && now && now.aim > 0.5 && this.warrior.weapons.some((x) => x.name === this.current && x.speed < 60)) {
      // Bolt action: hand off the grip, bolt back and home again, without lowering the rifle.
      const s = boltStroke(now.sinceShot);
      gun.bolt.position.y = -0.075 * s.back;
      if (s.hand > 0) {
        const knob = new THREE.Vector3(-0.05, gun.lock.y - 0.085 - 0.075 * s.back, gun.lock.z + 0.03).applyMatrix4(place);
        this.loadHand = { at: new THREE.Vector3().setFromMatrixPosition(place).lerp(knob, s.hand), axis: this.weapon.handle!.clone().transformDirection(place) };
      }
    }
    if (!now?.busy && gun.lever) {
      // The lever swings down and forward with his fingers in it, and back.
      const turn = -0.95 * quickStroke(since), pivot = gun.lever.position;
      gun.lever.rotation.x = turn;
      if (turn < 0 && now) {
        const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), turn);
        this.loadHand = { at: pivot.clone().negate().applyQuaternion(spin).add(pivot).applyMatrix4(place), axis: this.weapon.handle!.clone().applyQuaternion(spin).transformDirection(place) };
      }
    } else if (gun.lever) gun.lever.rotation.x = 0;
    if (gun.pump) {
      const back = now && !now.busy ? 0.095 * quickStroke(since) : 0;
      gun.pump.position.y = -back;
      this.leftAt -= back;
    }
    // Hand the gun over: the grip goes wherever the gun has to be.
    const hold = place.multiply(object.matrix.clone().invert());
    fig.gripR.parent!.updateWorldMatrix(true, false);
    hold.premultiply(fig.gripR.parent!.matrixWorld.clone().invert()).decompose(fig.gripR.position, fig.gripR.quaternion, fig.gripR.scale);
    fig.root.updateMatrixWorld(true);
    this.gunPlaced = true;
    this.levelled = now?.aim ?? 0;
    this.firm = now ? Math.max(now.aim, now.busy?.weight ?? 0) : 0;
  }

  /**
   * Aim the bow. He stands side-on and draws past the outside of his face: the arrow runs level beside his jaw, the
   * bow arm is straight along it, and the string hand comes back under the ear with the elbow behind it.
   * Returns where the string hand is (null when it has nothing to do).
   */
  private drawBow(): THREE.Vector3 | null {
    const fig = this.figure, bow = this.weapon.object;
    if (this.aim <= 0) {
      this.weapon.draw?.(null);
      return null;
    }
    const yaw = this.yaw, ahead = new THREE.Vector3(Math.sin(yaw), 0.02, Math.cos(yaw)).normalize(), right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
    // Clear of his cheek, his hair and whatever he wears on his head, by the width of his hand.
    this.beside ??= fig.headRoom(DRAW.height - 0.05, DRAW.height + 0.05) + DRAW.hand;
    const anchor = fig.head.getWorldPosition(new THREE.Vector3()).addScaledVector(right, this.beside).addScaledVector(ahead, DRAW.ahead);
    anchor.y += DRAW.height;
    // How far along that line can the bow arm reach?
    const arm = fig.armL, off = anchor.clone().sub(arm.upper.getWorldPosition(this.tmp)), b = off.dot(ahead), r = arm.a + arm.b + 0.05; // a hand's breadth beyond the wrist
    const reach = -b + Math.sqrt(Math.max(0, b * b - off.lengthSq() + r * r));
    const at = fig.gripL.getWorldPosition(new THREE.Vector3()).lerp(anchor.clone().addScaledVector(ahead, reach), this.aim);
    fig.gripL.position.copy(fig.gripL.parent!.worldToLocal(at));
    // The bow stands upright, leaning a touch, square to the arrow.
    const back = ahead.clone().negate(), down = right.clone().multiplyScalar(-0.12).setY(-1);
    down.addScaledVector(back, -down.dot(back)).normalize();
    const upright = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(down, back, new THREE.Vector3().crossVectors(down, back)));
    upright.multiply(this.q1.copy(bow.quaternion).invert());
    fig.gripL.quaternion.slerp(arm.end.getWorldQuaternion(this.q2).invert().multiply(upright), this.aim);
    fig.gripL.updateMatrixWorld(true);
    if (this.loosed > 0) {
      // The string has gone: his hand springs back past his ear and stays there a moment.
      this.weapon.draw?.(null);
      return anchor.addScaledVector(ahead, -0.09 * this.loosed).addScaledVector(right, 0.05 * this.loosed);
    }
    // First his hand goes to the string, with an arrow in it, then he draws.
    const nock = bow.localToWorld(new THREE.Vector3(0, 0.12, 0)).lerp(anchor, this.pull);
    this.weapon.draw?.(this.pull > 0 ? bow.worldToLocal(nock.clone()) : null);
    return this.nocked ? nock : null;
  }

  /**
   * Stand him on his feet. They are where his steps have put them (see duelSteps); the body is what gives: the hips
   * come over the foot that carries him, a heel comes up when he leaves it behind, and if that is not enough he sinks.
   * Returns where each ankle goes, in his own frame.
   */
  private stand(time: number, dt: number, stance: Stance, facing: number, pose: Pose) {
    const fig = this.figure, steps = this.choreo.steps(this.who), cos = Math.cos(facing), sin = Math.sin(facing);
    const spots = (at: number) => {
      const body = at === time || !steps ? stance : steps.body(at);
      return ([0, 1] as const).map((i) => {
        // (While the blows are rehearsed he has no steps yet, and just stands on guard.)
        const f = steps?.foot(i, at);
        if (!f) return { x: i ? -0.17 : 0.17, z: i ? -0.22 : 0.2, up: 0, toe: 0, turn: i ? -0.6 : 0.12, y: fig.ankle, down: true, bears: 1 };
        const dx = f.x - body.x, dz = f.z - body.z;
        return { x: dx * cos - dz * sin, z: dx * sin + dz * cos, up: f.up, toe: f.toe, turn: Math.atan2(Math.sin(f.yaw - facing), Math.cos(f.yaw - facing)), y: 0, down: f.down, bears: f.bears };
      });
    };
    const feet = spots(time);
    this.legsApart = feet[0].z - feet[1].z;
    // His weight goes over the foot he stands on.
    const down = feet.filter((f) => f.down), over = this.over, soon = this.snap || dt <= 0 ? 1 : Math.min(1, dt * 9);
    const lean = (way: "x" | "z") => (down.length ? THREE.MathUtils.clamp((down.reduce((sum, f) => sum + f[way], 0) / down.length) * SHIFT, -SHIFT_MOST, SHIFT_MOST) : 0);
    over.x += (lean("x") - over.x) * soon;
    over.z += (lean("z") * 0.6 - over.z) * soon;
    pose.hipsX += over.x;
    pose.hipsZ += over.z;
    // Can both legs reach? First the heel comes up, then the hips go down.
    const reach = (feet: ReturnType<typeof spots>) => {
      let sink = 0;
      feet.forEach((f, i) => {
        const leg = i ? fig.legR : fig.legL, long = (leg.a + leg.b) * 0.992, hip = leg.upper.position;
        const raised = (toe: number) => {
          // (He turns about the ball of the foot, which stays where it is. Toes up, he is on his heel.)
          const sin = Math.sin(toe), cos = Math.cos(toe), up = toe > 0 ? sin * BALL - (1 - cos) * fig.ankle : 0, on = toe > 0 ? (1 - cos) * BALL + sin * fig.ankle : 0;
          return { x: f.x + Math.sin(f.turn) * on, y: fig.ankle + f.up + up, z: f.z + Math.cos(f.turn) * on };
        };
        const short = (p: { x: number; y: number; z: number }) => {
          const flat = Math.hypot(p.x - pose.hipsX - hip.x, p.z - pose.hipsZ - hip.z);
          return pose.hipsY + hip.y - p.y - Math.sqrt(Math.max(0, long * long - flat * flat));
        };
        let at = raised(f.toe);
        // (Only a foot he is leaving behind goes up on its toes. One in front of him stays flat.)
        const behind = (pose.hipsX + hip.x - f.x) * Math.sin(f.turn) + (pose.hipsZ + hip.z - f.z) * Math.cos(f.turn) > 0;
        if (behind) for (let toe = Math.max(0, f.toe); toe < TIPTOE && short(at) > 0; ) at = raised((f.toe = toe += 0.02));
        sink = Math.max(sink, short(at) * f.bears);
        Object.assign(f, at);
      });
      return sink;
    };
    // He bends his knees for a long step before the foot is down, so his hips dip and rise and never drop.
    let sink = 0;
    if (steps && dt > 0) for (const soon of SOON) sink = Math.max(sink, reach(spots(time + soon)));
    sink = Math.min(Math.max(sink, reach(feet)), SINK_MOST);
    if (!steps) over.sink = over.sinking = 0;
    else if (this.snap || dt <= 0) (over.sink = sink), (over.sinking = 0);
    else {
      // (A spring without any bounce.)
      const pull = (sink - over.sink) * SPRING * SPRING - 2 * SPRING * over.sinking;
      over.sinking += pull * Math.min(dt, 0.03);
      over.sink += over.sinking * dt;
    }
    pose.hipsY -= over.sink;
    return feet;
  }

  private victory(since: number, pose: Pose, base: Pose, out: Pose) {
    if (since < 0.5) return;
    Object.assign(base, pose);
    if (playClip(this.bare ? FIST_VICTORY : VICTORY[this.look.style], since, base, out)) Object.assign(pose, out);
  }
}

export type { Beat };
