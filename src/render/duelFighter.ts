/**
 * One fighter on stage: his figure, his weapons, and the acting that turns the fight plan
 * into movement (stance, strikes, reactions, footwork, death or victory).
 */
import * as THREE from "three";
import type { Warrior } from "../data/schemas";
import { Figure, type Pose } from "./duelFigure";
import type { Beat, Choreo, Stance } from "./duelChoreo";
import { lookFor, TWO_HANDED, weaponKind, type Look, type WeaponKind } from "./duelLook";
import { ATTACKS, DEATH, FALL, FEINTS, FLINCH, FLOURISH, guardPose, isStopped, LANDED, mix, playClip, REACTIONS, STAND, STOPPED, VICTORY } from "./duelPose";
import { SHIELD_SIZE } from "./duelShields";
import { buildWeapon, type WeaponModel } from "./duelWeapons";

interface Foot {
  x: number;
  z: number;
  // A step in progress: from → to over `dur` seconds, started at `t0`.
  fx: number;
  fz: number;
  tx: number;
  tz: number;
  t0: number;
  dur: number;
  stepping: boolean;
}
const smooth = (v: number) => THREE.MathUtils.smoothstep(v, 0, 1);
const newFoot = (): Foot => ({ x: 0, z: 0, fx: 0, fz: 0, tx: 0, tz: 0, t0: 0, dur: 0.2, stepping: false });

/** Where the feet want to be, relative to the body: left foot leading. [sideways, forwards] */
const STANCE_L = [0.17, 0.2], STANCE_R = [-0.17, -0.22];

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
  private thrown = false;
  private feet: [Foot, Foot] = [newFoot(), newFoot()]; // left, right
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
  /** True when the left hand should be holding the weapon's shaft this frame. */
  private bothHands = false;
  /** Where on the weapon the left hand is (metres from the right hand). */
  private leftAt = 0;
  /** Archery: how far the bow is raised to aim, and how far the string is pulled (0 to 1). */
  private aim = 0;
  private pull = 0;

  constructor(readonly who: 0 | 1, readonly warrior: Warrior, sideColor: string, private choreo: Choreo, look?: Look) {
    this.look = look ?? lookFor(warrior);
    const twoHands = this.look.shield !== "none" || warrior.weapons.some((w) => weaponKind(w.name, w.range) === "bow" || this.usesBothHands(weaponKind(w.name, w.range), w.name));
    this.figure = new Figure(this.look, sideColor, warrior.stats.strength, warrior.id, twoHands);
    for (const w of warrior.weapons) this.models.set(w.name, buildWeapon(weaponKind(w.name, w.range), w.name));
    // Start with something in hand even before the fight plan says which weapon.
    this.arm((warrior.weapons.find((w) => weaponKind(w.name, w.range) !== "shield") ?? warrior.weapons[0]).name);
    this.current = "";
  }

  reset() {
    this.snap = true;
  }

  private arm(name: string) {
    if (name === this.current) return;
    this.current = name;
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
    if (this.weapon) this.weapon.object.removeFromParent();
    this.weapon = model;
    this.kind = kind;
    const fig = this.figure;
    this.twoHanded = this.usesBothHands(kind, name);
    if (kind === "bow") {
      model.object.rotation.set(0, Math.PI / 2, 0);
      fig.gripL.add(model.object);
    } else {
      model.object.rotation.set(0, 0, 0);
      fig.gripR.add(model.object);
    }
  }

  private usesBothHands(kind: WeaponKind, name: string) {
    return this.look.shield === "none" && kind !== "bow" && (TWO_HANDED.includes(kind) || /katana|longsword|claymore|two-hand|nodachi|zweih/i.test(name));
  }

  /** The blade's two ends in world space (for the trail). */
  edge(base: THREE.Vector3, tip: THREE.Vector3) {
    const o = this.weapon.object;
    o.localToWorld(base.set(0, this.weapon.edge[0], 0));
    o.localToWorld(tip.set(0, this.weapon.edge[1], 0));
  }

  /** A point on the weapon in world space: 0 = where the striking part starts, 1 = the very tip. */
  strikePoint(out: THREE.Vector3, along = 1) {
    const [from, to] = this.weapon.edge;
    return this.weapon.object.localToWorld(out.set(0, from + (to - from) * along, 0));
  }
  /** Halfway up the weapon from the hand: where a parry catches a blow. */
  parryPoint(out: THREE.Vector3) {
    return this.weapon.object.localToWorld(out.set(0, this.weapon.edge[1] * 0.5, 0));
  }
  /** World position of the weapon hand. */
  hand(out: THREE.Vector3) {
    return this.figure.gripR.getWorldPosition(out);
  }
  /** True when the weapon is in the right hand and can be steered (a bow sits in the left). */
  get steerable() {
    return this.kind !== "bow" && !this.thrown;
  }
  /** A point on the face of his shield (x, y measured across the face from its centre). False if he has none. */
  shieldPoint(out: THREE.Vector3, x = 0, y = 0): boolean {
    const sh = this.figure.shieldObject;
    if (!sh || this.look.shield === "none") return false;
    sh.localToWorld(out.set(x, y, SHIELD_SIZE[this.look.shield].front + 0.02));
    return true;
  }

  /** Shift the weapon hand by `delta` (world metres), bending the arm to suit; the weapon keeps pointing the same way. */
  moveWeapon(delta: THREE.Vector3) {
    const fig = this.figure;
    fig.gripR.getWorldQuaternion(this.q1);
    fig.reach(fig.armR, fig.armR.end.getWorldPosition(this.tmp).add(delta));
    fig.armR.upper.updateMatrixWorld(true);
    fig.gripR.quaternion.copy(fig.armR.end.getWorldQuaternion(this.q2).invert().multiply(this.q1));
    fig.gripR.updateMatrixWorld(true);
  }
  /** Turn the weapon in the hand by a world-space rotation (the hand stays where it is). */
  turnWeapon(turn: THREE.Quaternion) {
    const fig = this.figure;
    fig.gripR.getWorldQuaternion(this.q1).premultiply(turn);
    fig.gripR.quaternion.copy(fig.armR.end.getWorldQuaternion(this.q2).invert().multiply(this.q1));
    fig.gripR.updateMatrixWorld(true);
  }
  /** After the weapon has been moved: put the second hand back on a two-handed weapon. */
  regrip() {
    if (!this.bothHands) return;
    this.leftHandOn();
    this.figure.armL.upper.updateMatrixWorld(true);
  }
  /** Slide the left hand along the shaft to the spot nearest its usual grip that the arm can actually reach. */
  private leftHandOn() {
    const usual = this.weapon.offhand, least = Math.sign(usual) * Math.min(Math.abs(usual), 0.13);
    let best = Infinity;
    for (let i = 0; i <= 12; i++) {
      const at = usual + ((least - usual) * i) / 12, short = this.figure.shortOf(this.figure.armL, this.weapon.object.localToWorld(this.tmp.set(0, at, 0)));
      if (short < best - 1e-4) {
        best = short;
        this.leftAt = at;
      }
      if (short <= 0) break;
    }
    this.figure.reachLeft(this.weapon.object.localToWorld(this.tmp.set(0, this.leftAt, 0)));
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
    const shield = this.look.shield !== "none";
    this.arm(ch.weaponAt(this.who, time + 0.5));

    // How fast is he actually moving over the ground?
    if (this.snap) {
      this.px = stance.x;
      this.pz = stance.z;
      this.speed = 0;
    } else if (dt > 0) {
      const v = Math.hypot(stance.x - this.px, stance.z - this.pz) / dt;
      this.speed += (v - this.speed) * Math.min(1, dt * 8);
    }
    const vx = dt > 0 ? (stance.x - this.px) / dt : 0, vz = dt > 0 ? (stance.z - this.pz) / dt : 0;
    this.px = stance.x;
    this.pz = stance.z;
    fig.root.position.set(stance.x, 0, stance.z);
    fig.root.rotation.y = stance.yaw;

    // ── Base stance: standing tall before the fight, guard once it starts, a forward lean when running ──
    const pose = this.pose;
    const guard = guardPose(this.kind, shield, style);
    const ready = time < 0 ? Math.max(0, 1 + time / 0.5) : 1; // drop into guard over the last half second of the intro
    mix(STAND, guard, ready * ready * (3 - 2 * ready), pose);
    let showing = time < 0 && introFlourish >= 0 && introFlourish < 1.8; // arms are busy with a flourish or a victory pose
    if (showing) playClip(FLOURISH[style], introFlourish, { ...pose }, pose);
    const run = Math.max(0, Math.min(1, (this.speed - 1.6) / 2.5)) * (1 - ch.closeness(time));
    const beatRate = style === "agile" ? 5.2 : style === "wild" ? 3.4 : 2.6;
    const tired = 1 - stamina, hurt = 1 - hp;
    if (run > 0) {
      const swing = Math.sin(time * 11 + this.who * 3);
      pose.lean += 0.3 * run;
      pose.rRaise += (0.2 + swing * 0.35 - pose.rRaise * 0.5) * run;
      pose.lRaise += (0.3 - swing * 0.45 - pose.lRaise * 0.4) * run;
      pose.hipsY += 0.04 * run;
    }
    // Breathing and readiness: lighter fighters bounce, tired ones heave, wounded ones hunch.
    const breath = Math.sin(time * (2 + tired * 3) + this.who);
    pose.hipsY += Math.sin(time * beatRate + this.who * 1.7) * (style === "agile" ? 0.022 : 0.01) * ready - hurt * 0.05 - tired * 0.02;
    pose.lean += breath * (0.012 + tired * 0.05) + hurt * 0.16 + tired * 0.06;
    pose.blade += Math.sin(time * 1.7 + this.who * 2) * 0.05 + tired * 0.25;
    pose.rRaise -= tired * 0.12;
    pose.bend += hurt * 0.08 * (this.who ? 1 : -1);
    pose.headPitch += hurt * 0.1;
    // Between exchanges he straightens up a little and lets the guard ease, then sinks back in to engage.
    const rest = time > 0 ? ch.rest(time) : 0;
    pose.hipsY += 0.035 * rest;
    pose.lean -= 0.05 * rest;
    pose.lRaise -= (shield ? 0.12 : 0.08) * rest;
    pose.rElbow -= 0.1 * rest;

    // ── Moves from the fight plan ──
    this.swinging = false;
    this.aim = this.pull = 0;
    let dead = false, fall = 0, hidden = false, flush = 0;
    const base = this.a, out = this.b;
    for (const beat of ch.beats) {
      if (beat.actor === this.who) {
        const at = time - beat.release;
        if (at > -0.8 && at < 0.8) {
          Object.assign(base, pose);
          // A blow that is blocked or parried bounces off instead of following through.
          const stopped = !beat.hit && !beat.ranged && isStopped(beat.reaction);
          // One that lands bites and is pulled back. Only a clean miss swings all the way through.
          if (playClip((stopped ? STOPPED : beat.hit ? LANDED : ATTACKS)[beat.clip], at, base, out)) Object.assign(pose, out);
          if (!beat.ranged && at > -0.1 && at < 0.12) this.swinging = true;
          if (beat.clip === "shoot") {
            this.aim = Math.max(this.aim, smooth((at + 0.6) / 0.22) * (1 - smooth((at - 0.22) / 0.35)));
            this.pull = at < 0 ? smooth((at + 0.5) / 0.38) : 0;
          }
          if (beat.clip === "throw" && at > 0 && at < 0.7) hidden = true; // the javelin has left his hand
        }
        if (beat.kill && time - beat.impact > 0.5) {
          this.victory(time - beat.impact, pose, base, out);
          showing = true;
        }
      } else {
        const at = time - beat.impact;
        if (beat.kill && at >= 0) {
          dead = true;
          Object.assign(base, pose);
          playClip(DEATH, at, base, pose);
          fall = Math.max(0, Math.min(1, (at - FALL[0]) / (FALL[1] - FALL[0])));
          flush = Math.max(flush, 1 - at / 0.4);
        } else if (at > -0.4 && at < 0.8) {
          Object.assign(base, pose);
          if (playClip(REACTIONS[beat.reaction], at, base, out)) {
            // Mirror dodges so he doesn't always lean the same way; hit harder on a critical.
            const side = beat.pick % 2 ? 1 : -1;
            if (beat.reaction === "sidestep" || beat.reaction === "wound") {
              out.bend *= side;
              out.hipsX *= side;
              if (beat.reaction === "wound") out.twist = pose.twist + (out.twist - pose.twist) * side;
            }
            if (beat.hit && beat.crit) mix(pose, out, 1.35, out);
            Object.assign(pose, out);
          }
          if (beat.hit && at >= 0) flush = Math.max(flush, 1 - at / 0.35);
        }
        if (beat.hit && shield && !beat.ranged && at > -0.26 && at < 0.75) {
          // The blow that lands is the one that got past his shield: it is caught wide of the body, a moment late,
          // and stays wide until the weapon has been pulled back out.
          const open = at < -0.03 ? (at + 0.26) / 0.23 : at < 0.33 ? 1 : 1 - (at - 0.33) / 0.42;
          const wide = open * open * (3 - 2 * open);
          pose.lOut += 0.8 * wide;
          pose.lRaise -= 0.25 * wide;
          pose.shieldTurn += 1.0 * wide;
        }
      }
    }
    // Feints and flinches during the breathers (never while a real move is playing nearby).
    if (!dead) {
      for (const f of ch.feints) {
        const at = time - f.at;
        if (at < -0.45 || at > 0.7) continue;
        Object.assign(base, pose);
        const thrusts = this.kind === "spear" || this.kind === "shortspear" || this.kind === "polearm" || (this.kind === "shortsword" && f.pick % 2 === 0);
        const clip = f.actor === this.who ? FEINTS[thrusts ? "jab" : "cut"] : FLINCH[shield ? "shield" : "blade"];
        if (playClip(clip, at, base, out)) Object.assign(pose, out);
      }
    }
    if (dead) this.aim = this.pull = 0;
    fig.setFlush(Math.max(0, flush));
    this.thrown = hidden;
    (this.weapon.missile ?? this.weapon.object).visible = !hidden;
    fig.setPose(pose);

    // ── Going down: tip the whole body over once the knees have given way ──
    const tip = fall * fall * (3 - 2 * fall);
    const backwards = (this.choreo.beats.find((b) => b.kill)?.pick ?? 0) % 2 === 0;
    fig.body.rotation.x = (backwards ? -1 : 1) * tip * 1.42;
    fig.body.position.y = tip * 0.06;

    // ── Footwork ──
    this.stepFeet(time, dt, stance, vx, vz, dead ? 0 : 1);
    const lift = (f: Foot) => (f.stepping ? Math.sin(Math.min(1, (time - f.t0) / f.dur) * Math.PI) : 0);
    const stepHeight = 0.07 + run * 0.14;
    const cos = Math.cos(stance.yaw), sin = Math.sin(stance.yaw);
    [fig.legL, fig.legR].forEach((leg, i) => {
      const f = this.feet[i];
      const dx = f.x - stance.x, dz = f.z - stance.z;
      const up = lift(f);
      fig.placeFoot(leg, dx * cos - dz * sin, fig.ankle + up * stepHeight, dx * sin + dz * cos, up * 0.35, (i ? -0.6 : 0.12) * (1 - run));
      if (tip > 0) fig.limpLeg(leg, i ? 0.15 : 0.5, i ? 0.3 : 0.9, tip);
    });

    // ── Two-handed weapons: the left hand finds the shaft; the bow hand is already set by the pose ──
    this.bothHands = this.twoHanded && !dead && !showing && !this.thrown;
    if (this.bothHands) {
      fig.root.updateMatrixWorld(true);
      this.leftHandOn();
    }
    fig.root.updateMatrixWorld(true);
    fig.slingShield(this.kind === "bow");
    if (this.kind !== "bow") fig.faceShield(stance.yaw, tip, pose.shieldTilt, pose.shieldTurn);
    {
      const target = 0.08 + Math.min(0.85, this.speed * 0.17) + Math.sin(time * 2.2 + this.who) * 0.03 - pose.lean * 0.5;
      this.capeSwing += (target - this.capeSwing) * Math.min(1, dt * 6 + (this.snap ? 1 : 0));
      fig.setCape(this.capeSwing, time);
    }
    fig.root.updateMatrixWorld(true);
    this.snap = false;
  }

  /** Last step of each frame, once blows have been steered onto their targets: hands close round what they hold. */
  finish(dt: number) {
    const shield = this.look.shield !== "none";
    this.figure.finish({
      nock: this.kind === "bow" ? this.drawBow() : null,
      dt, weapon: this.weapon.object, speed: this.speed, along: this.leftAt,
      kind: this.kind === "bow" ? "bow" : this.kind === "spear" || this.kind === "javelin" || this.kind === "polearm" || this.kind === "shortspear" ? "spear" : "normal",
      left: this.kind === "bow" ? "bow" : this.bothHands ? "weapon" : shield ? "shield" : "free",
    });
  }

  /**
   * Aim the bow: the arrow lies on a line from the corner of his mouth towards the enemy, the bow arm is straight
   * along it, and the string hand draws back down it. Returns where the string is held (null when it isn't).
   */
  private drawBow(): THREE.Vector3 | null {
    const fig = this.figure, bow = this.weapon.object;
    if (this.aim <= 0) {
      this.weapon.draw?.(null);
      return null;
    }
    const yaw = fig.root.rotation.y, ahead = new THREE.Vector3(Math.sin(yaw), 0.04, Math.cos(yaw)).normalize();
    const cheek = fig.head.getWorldPosition(new THREE.Vector3()).addScaledVector(ahead, 0.1);
    cheek.x -= Math.cos(yaw) * 0.075;
    cheek.z += Math.sin(yaw) * 0.075;
    // How far along that line can the bow arm reach?
    const arm = fig.armL, off = cheek.clone().sub(arm.upper.getWorldPosition(this.tmp)), b = off.dot(ahead), r = (arm.a + arm.b) * 1.02;
    const reach = -b + Math.sqrt(Math.max(0, b * b - off.lengthSq() + r * r));
    const at = fig.gripL.getWorldPosition(new THREE.Vector3()).lerp(cheek.clone().addScaledVector(ahead, reach), this.aim);
    fig.reachLeft(at);
    arm.upper.updateMatrixWorld(true);
    // The bow stands upright, leaning a touch, square to the arrow.
    const back = ahead.clone().negate(), down = new THREE.Vector3(Math.cos(yaw) * 0.12, -1, -Math.sin(yaw) * 0.12);
    down.addScaledVector(back, -down.dot(back)).normalize();
    const upright = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(down, back, new THREE.Vector3().crossVectors(down, back)));
    upright.multiply(this.q1.copy(bow.quaternion).invert());
    fig.gripL.quaternion.slerp(arm.end.getWorldQuaternion(this.q2).invert().multiply(upright), this.aim);
    fig.gripL.updateMatrixWorld(true);
    if (this.pull <= 0) {
      this.weapon.draw?.(null);
      return null;
    }
    const rest = bow.localToWorld(new THREE.Vector3(0, 0.12, 0)), nock = rest.lerp(cheek, this.pull);
    this.weapon.draw?.(bow.worldToLocal(nock.clone()));
    return nock;
  }

  private victory(since: number, pose: Pose, base: Pose, out: Pose) {
    if (since < 0.5) return;
    Object.assign(base, pose);
    if (playClip(VICTORY[this.look.style], since, base, out)) Object.assign(pose, out);
  }

  /**
   * Feet stay planted until the body has moved far enough from them, then step, one at a time.
   * That is what makes circling and lunging read as footwork rather than sliding.
   */
  private stepFeet(time: number, dt: number, stance: Stance, vx: number, vz: number, alive: number) {
    const cos = Math.cos(stance.yaw), sin = Math.sin(stance.yaw);
    const speed = Math.hypot(vx, vz);
    const dur = Math.max(0.11, Math.min(0.26, 0.26 - speed * 0.025));
    const reach = speed > 2 ? 0.42 : 0.2;
    this.feet.forEach((f, i) => {
      const [sx, sz] = i === 0 ? STANCE_L : STANCE_R;
      const ix = stance.x + sx * cos + sz * sin, iz = stance.z - sx * sin + sz * cos;
      if (this.snap) {
        f.x = ix;
        f.z = iz;
        f.stepping = false;
        return;
      }
      if (f.stepping) {
        const u = Math.min(1, (time - f.t0) / f.dur);
        const e = u * u * (3 - 2 * u);
        f.x = f.fx + (f.tx - f.fx) * e;
        f.z = f.fz + (f.tz - f.fz) * e;
        if (u >= 1 || u < 0) f.stepping = false;
        return;
      }
      if (dt <= 0 || !alive) return;
      const off = Math.hypot(ix - f.x, iz - f.z);
      const other = this.feet[1 - i];
      if (off > reach && (!other.stepping || off > 0.8)) {
        // Step to where the body will be by the time the foot lands.
        Object.assign(f, { fx: f.x, fz: f.z, tx: ix + vx * dur * 1.3, tz: iz + vz * dur * 1.3, t0: time, dur, stepping: true });
      }
    });
  }
}

export type { Beat };
