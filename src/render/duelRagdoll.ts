/**
 * A falling body. From the moment his legs give way a dying man is no longer posed: he is a set of joints with real
 * weight, tied together by bones, that drop, buckle, hit the ground and come to rest by themselves. What strength he
 * has left (in his legs, his back, his arms) fades away on a plan, which is what makes one death different from another.
 * The whole fall is worked out once, in small even steps, and then only played back, so it is the same every time.
 */
import * as THREE from "three";
import type { Figure } from "./duelFigure";

/** Pushes a ball (centre x, y, z and radius) out of whatever stands about. Writes the new x and z. */
export type Obstacles = (at: { x: number; y: number; z: number }, r: number) => void;

/** What is left of his strength, moment by moment, and the shove he goes down with. Times are seconds from the start of the fall. */
export interface FallPlan {
  /** Speed given to his chest, his hips and his feet (metres a second): away from the blow, to his left, and up. */
  chest: [number, number, number];
  hips: [number, number, number];
  feet?: [number, number, number];
  /** Spin about the upright (radians a second, + turns him to his left). */
  spin: number;
  /** His legs hold him this well at first (1 = standing, 0 = not at all), and are gone after so long. */
  legs: [number, number];
  /** One leg goes sooner than the other: this share of the time (1 = both together). */
  uneven: number;
  /** His back holds him upright until then; it fails over the last half second before. */
  upright: number;
  /** Where his arms go: thrown out wide, to the wound, or down to break the fall. Until when. */
  arms: "wide" | "wound" | "loose";
  armsUntil: number;
  /** The last nudge when his back gives way: which way he topples (ahead, to his left; metres a second). */
  topple: [number, number];
}

// ── Knobs ──
const GRAVITY = 9.81;
/** Small steps a second, how often the joints are put right in each, and how long the fall is followed (seconds). */
const RATE = 300, TIDY = 7, LONG = 5;
/** Pictures of the fall kept per second. */
export const FILM = 60;
/** How well things grip the ground, and how much of the speed a body keeps when it bounces. */
const GRIP = 0.75, BOUNCE = 0.06;
/** How stiffly his joints move: a body is heavy and loose, not made of string (share of the speed lost per second). */
const STIFF = 9;
/** How much of a joint's correction is a mere change of place, not of speed. */
const QUIET = 0.85;
/** The most a joint is turned back at a time (radians), so nothing snaps. */
const EASY = 0.012;
/** Hitting the ground faster than this (metres a second) counts as a thud. */
const THUD = 1.1;

// The joints. (Even = his left, odd = his right, where there are two.)
const HIP = 0, SHOULDER = 2, ELBOW = 4, WRIST = 6, KNEE = 8, ANKLE = 10, TOE = 12, WAIST = 14, NECK = 15, HEAD = 16, NOSE = 17, N = 18;
/** Kilograms, roughly, and how thick he is there (metres). */
const MASS = [9, 9, 8, 8, 2.4, 2.4, 1.6, 1.6, 6, 6, 2.5, 2.5, 1, 1, 9, 6, 5, 0.6];
const THICK = [0.1, 0.1, 0.075, 0.075, 0.045, 0.045, 0.04, 0.04, 0.06, 0.06, 0.05, 0.05, 0.03, 0.03, 0.11, 0.07, 0.115, 0.03];

/** Everything needed to draw one instant of the fall: where the hips are and how every joint is turned. */
export const JOINTS = ["hips", "spine", "chest", "neck", "head", "upperL", "foreL", "upperR", "foreR", "thighL", "shinL", "footL", "thighR", "shinR", "footR"] as const;
export interface Snapshot {
  hips: THREE.Vector3;
  turns: THREE.Quaternion[];
}
export interface Thud {
  /** Seconds from the start of the fall, where, and how hard (metres a second). */
  at: number;
  x: number;
  z: number;
  speed: number;
}

const V = () => new THREE.Vector3();
const Q = () => new THREE.Quaternion();
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const fade = (t: number, from: number, to: number) => 1 - THREE.MathUtils.smoothstep(t, from, to);

/** Where all his joints are right now, in the world. */
export function jointsOf(fig: Figure): THREE.Vector3[] {
  fig.root.updateMatrixWorld(true);
  const at = (o: THREE.Object3D, x = 0, y = 0, z = 0) => o.localToWorld(new THREE.Vector3(x, y, z)), out: THREE.Vector3[] = Array(N);
  [fig.legL, fig.legR].forEach((l, i) => {
    out[HIP + i] = at(l.upper);
    out[KNEE + i] = at(l.lower);
    out[ANKLE + i] = at(l.end);
    out[TOE + i] = at(l.end, 0, 0.03 - fig.ankle, 0.15);
  });
  [fig.armL, fig.armR].forEach((a, i) => {
    out[SHOULDER + i] = at(a.upper);
    out[ELBOW + i] = at(a.lower);
    out[WRIST + i] = at(a.end);
  });
  out[WAIST] = at(fig.spine);
  out[NECK] = at(fig.neck);
  out[HEAD] = at(fig.head, 0, 0.09, 0.01);
  out[NOSE] = at(fig.head, 0, 0.07, 0.13);
  return out;
}

/** A turn whose x runs along `x` as nearly as it can while y runs exactly along `y`. */
function frame(x: THREE.Vector3, y: THREE.Vector3, out = Q()) {
  const up = y.clone().normalize(), side = x.clone().addScaledVector(up, -x.dot(up)).normalize();
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, V().crossVectors(side, up)));
}

export class Ragdoll {
  readonly film: Snapshot[] = [];
  readonly thuds: Thud[] = [];
  /** When his body is down, and where every joint was at each picture (for whatever falls beside him). */
  down = LONG;
  readonly balls: Float32Array[] = [];
  static readonly thick = THICK;

  private p: THREE.Vector3[];
  private was: THREE.Vector3[];
  private v: THREE.Vector3[];
  private w = MASS.map((m) => 1 / m);
  /** Bones and other lengths that never change; and pairs that may only come so near or so far apart. */
  private bones: [number, number, number][] = [];
  private ranges: [number, number, number, number][] = [];
  private dampers: [number, number, number][] = [];
  /** The way each knee and elbow folds: the axis of the hinge, in the world. Left arm, right arm, left leg, right leg. */
  private hinges: THREE.Vector3[] = [];
  private touching = new Uint8Array(N);
  private legLong: number;
  private wound = V();
  // How the bones that are more than a line sit on the joints.
  private fit: { hips: THREE.Quaternion; chest: THREE.Quaternion; head: THREE.Quaternion; feet: THREE.Quaternion[]; hipsAt: THREE.Vector3 };
  private rootTurn: THREE.Quaternion;
  private rootAt: THREE.Vector3;

  /**
   * `fig` is posed as he is when the fall begins and `before` is where his joints were `dt` seconds earlier (that is how
   * fast he is moving). `away` is the way the blow drives him (on the ground), `wound` where it landed on his chest.
   */
  constructor(fig: Figure, before: THREE.Vector3[], dt: number, private plan: FallPlan, away: THREE.Vector3, wound: THREE.Vector3, private obstacles?: Obstacles) {
    const p = (this.p = jointsOf(fig)), left = V().set(away.z, 0, -away.x);
    this.was = p.map((q) => q.clone());
    const push = (s: [number, number, number], out: THREE.Vector3) => out.copy(away).multiplyScalar(s[0]).addScaledVector(left, s[1]).setY(s[2]);
    const chest = push(plan.chest, V()), hips = push(plan.hips, V()), feet = push(plan.feet ?? [0, 0, 0], V()), middle = p[HIP].clone().add(p[HIP + 1]).multiplyScalar(0.5);
    this.v = p.map((q, i) => {
      const v = q.clone().sub(before[i]).divideScalar(dt).clampLength(0, 2.5), leg = i >= KNEE && i < TOE + 2;
      const share = leg ? (i < ANKLE ? hips.clone().lerp(feet, 0.5) : feet) : i === HIP || i === HIP + 1 ? hips : i === WAIST ? hips.clone().lerp(chest, 0.4) : chest;
      v.setY(Math.min(v.y, 0.4)).add(share);
      // The spin turns him about his own middle, his feet the least.
      const turn = plan.spin * (leg ? (i < ANKLE ? 0.5 : 0) : 1);
      v.x += turn * (q.z - middle.z);
      v.z -= turn * (q.x - middle.x);
      return v;
    });

    const long = (a: number, b: number) => p[a].distanceTo(p[b]), bone = (a: number, b: number) => this.bones.push([a, b, long(a, b)]);
    for (const i of [0, 1]) {
      bone(HIP + i, KNEE + i); bone(KNEE + i, ANKLE + i); bone(ANKLE + i, TOE + i);
      bone(SHOULDER + i, ELBOW + i); bone(ELBOW + i, WRIST + i);
      bone(SHOULDER + i, NECK); bone(SHOULDER + i, WAIST); bone(HIP + i, WAIST);
    }
    bone(HIP, HIP + 1); bone(SHOULDER, SHOULDER + 1); bone(NECK, WAIST); bone(NECK, HEAD); bone(HEAD, NOSE);
    this.bones.push([NECK, NOSE, V().set(0, 0.07 + fig.head.position.length(), 0.13).length()]);
    this.legLong = fig.legL.a + fig.legL.b;
    // How far he can bend: his back, his neck, his ankles; and limbs don't go through each other.
    const back = Math.hypot(long(NECK, WAIST), 0.0) + 0.09, shin = fig.legL.b, foot = long(ANKLE, TOE);
    const apart = (a: number, b: number, min: number, max = 99) => this.ranges.push([a, b, min, max]);
    for (const i of [0, 1]) {
      apart(SHOULDER + i, HIP + i, back * 0.72, back * 1.06);
      apart(SHOULDER + i, HIP + 1 - i, back * 0.78, back * 1.22);
      apart(NOSE, SHOULDER + i, 0.15);
      apart(KNEE + i, TOE + i, Math.hypot(shin, foot) * 0.93, (shin + foot) * 0.985);
      apart(HEAD, KNEE + i, 0.24); apart(HEAD, WRIST + i, 0.17); apart(HEAD, ELBOW + i, 0.16);
      apart(KNEE + i, SHOULDER + i, 0.26); apart(WRIST + i, KNEE + i, 0.12); apart(WRIST + i, KNEE + 1 - i, 0.12);
      for (const h of [0, 1]) apart(ANKLE + i, HIP + h, 0.17);
      apart(KNEE + i, ANKLE + 1 - i, 0.13);
    }
    apart(KNEE, KNEE + 1, 0.15, 0.78); apart(ANKLE, ANKLE + 1, 0.13); apart(WRIST, WRIST + 1, 0.09); apart(TOE, TOE + 1, 0.1);
    for (const i of [0, 1]) for (const [a, b, c] of [[HIP + i, ANKLE + i, 1], [SHOULDER + i, WRIST + i, 0.8], [SHOULDER + i, HIP + i, 1.3], [SHOULDER + i, HIP + 1 - i, 1.3], [ELBOW + i, NECK, 0.7], [ELBOW + i, WAIST, 0.7], [ELBOW + i, SHOULDER + 1 - i, 0.7], [KNEE + i, WAIST, 1], [KNEE + i, HIP + 1 - i, 1], [HEAD, SHOULDER + i, 1.1], [HEAD, WAIST, 1], [NOSE, SHOULDER + i, 1], [KNEE + i, TOE + i, 1]]) this.dampers.push([a, b, c]);

    // The hinges, straight from the bones (their x is the axis they fold about).
    this.hinges = [fig.armL, fig.armR, fig.legL, fig.legR].map((l) => V().set(1, 0, 0).applyQuaternion(l.upper.getWorldQuaternion(Q())));
    const inv = (q: THREE.Quaternion) => q.clone().invert(), of = (o: THREE.Object3D) => o.getWorldQuaternion(Q());
    const pelvis = this.pelvis(), hipsTurn = of(fig.hips);
    this.fit = {
      hips: inv(pelvis).multiply(hipsTurn),
      chest: inv(this.ribs()).multiply(of(fig.chest)),
      head: inv(this.skull()).multiply(of(fig.head)),
      feet: [0, 1].map((i) => inv(this.sole(i)).multiply(of(i ? fig.legR.end : fig.legL.end))),
      hipsAt: fig.hips.getWorldPosition(V()).sub(middle).applyQuaternion(inv(hipsTurn)),
    };
    this.wound.copy(wound).sub(p[WAIST]).applyQuaternion(inv(this.ribs()));
    this.rootTurn = inv(of(fig.root));
    this.rootAt = fig.root.getWorldPosition(V());
    this.run();
  }

  // ── Which way the bigger parts of him are turned ──
  private pelvis() {
    const p = this.p;
    return frame(V().subVectors(p[HIP], p[HIP + 1]), V().copy(p[WAIST]).multiplyScalar(2).sub(p[HIP]).sub(p[HIP + 1]));
  }
  private ribs() {
    const p = this.p;
    return frame(V().subVectors(p[SHOULDER], p[SHOULDER + 1]), V().subVectors(p[NECK], p[WAIST]));
  }
  private skull() {
    const p = this.p, y = V().subVectors(p[HEAD], p[NECK]), z = V().subVectors(p[NOSE], p[HEAD]);
    return frame(V().crossVectors(y, z), y);
  }
  private sole(i: number) {
    return frame(this.hinges[2 + i], V().subVectors(this.p[TOE + i], this.p[ANKLE + i]));
  }

  // ── Putting joints right ──
  /** Move two joints along the line between them so that they are `share` of the way to `want` metres apart. */
  private pull(a: number, b: number, want: number, share = 1) {
    const p = this.p, dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, dz = p[b].z - p[a].z, d = Math.hypot(dx, dy, dz) || 1e-6, k = ((d - want) / d / (this.w[a] + this.w[b])) * share, ka = k * this.w[a], kb = k * this.w[b];
    p[a].x += dx * ka; p[a].y += dy * ka; p[a].z += dz * ka;
    p[b].x -= dx * kb; p[b].y -= dy * kb; p[b].z -= dz * kb;
  }
  /** Move joint `b` to a new place, and `a` the other way, by how heavy each is. */
  private shift(a: number, b: number, to: THREE.Vector3, share: number) {
    const d = to.sub(this.p[b]).multiplyScalar(share), all = this.w[a] + this.w[b];
    this.place(a, d, -this.w[a] / all);
    this.place(b, d, this.w[b] / all);
  }
  /** Put a joint right without giving it the speed of the correction (most of it), or stiff joints would kick. */
  private place(i: number, d: THREE.Vector3, k: number) {
    this.p[i].addScaledVector(d, k);
    this.was[i].addScaledVector(d, k * QUIET);
  }
  /** The bone from `a` to `b` may lean no further than `most` radians from `axis`. */
  private cone(a: number, b: number, axis: THREE.Vector3, most: number, share: number) {
    const dir = V().subVectors(this.p[b], this.p[a]), long = dir.length(), angle = dir.angleTo(axis);
    if (angle <= most) return;
    const about = V().crossVectors(dir, axis);
    if (about.lengthSq() < 1e-10) return;
    this.shift(a, b, dir.applyAxisAngle(about.normalize(), Math.min(EASY, angle - most)).setLength(long).add(this.p[a]), share);
  }
  /** Knees fold back and elbows fold forward, never the other way, and never flatter than flesh allows. */
  private fold(limb: number, tidy: boolean) {
    const arm = limb < 2, i = limb % 2, [a, b, c] = arm ? [SHOULDER + i, ELBOW + i, WRIST + i] : [HIP + i, KNEE + i, ANKLE + i], p = this.p, axis = this.hinges[limb], sign = arm ? -1 : 1;
    const u = V().subVectors(p[b], p[a]).normalize(), l = V().subVectors(p[c], p[b]), long = l.length();
    l.divideScalar(long);
    axis.addScaledVector(u, -axis.dot(u)).normalize();
    const n = V().crossVectors(u, l).multiplyScalar(sign), bent = n.length();
    if (tidy && bent > 1e-3) {
      // The whole limb rolls round in its socket to follow the way it is folded.
      n.divideScalar(bent);
      if (n.dot(axis) > 0) axis.lerp(n, Math.min(0.25, bent * bent * 0.5)).normalize();
      if (!arm) {
        const across = V().subVectors(p[HIP], p[HIP + 1]).normalize(), off = axis.angleTo(across);
        if (off > 0.7) axis.applyAxisAngle(V().crossVectors(axis, across).normalize(), off - 0.7);
      }
    }
    // (Folded up tight, it is folded the right way, whatever the axis says.)
    let angle = Math.atan2(V().crossVectors(u, l).dot(axis) * sign, u.dot(l));
    if (angle < -1.2) angle = Math.acos(clamp(u.dot(l), -1, 1));
    const right = angle + clamp(clamp(angle, 0.06, arm ? 2.45 : 2.5) - angle, -EASY, EASY);
    if (Math.abs(right - angle) < 1e-4) return;
    this.shift(b, c, l.applyAxisAngle(axis, (right - angle) * sign).multiplyScalar(long).add(p[b]), 0.5);
  }
  /** Arms lie beside his body or on it, not in it. */
  private outOfBody(j: number, r: number) {
    const p = this.p, lowX = (p[HIP].x + p[HIP + 1].x) / 2, lowY = (p[HIP].y + p[HIP + 1].y) / 2, lowZ = (p[HIP].z + p[HIP + 1].z) / 2;
    const ex = p[NECK].x - lowX, ey = p[NECK].y - lowY, ez = p[NECK].z - lowZ, u = clamp(((p[j].x - lowX) * ex + (p[j].y - lowY) * ey + (p[j].z - lowZ) * ez) / (ex * ex + ey * ey + ez * ez), 0, 0.92);
    const dx = p[j].x - lowX - ex * u, dy = p[j].y - lowY - ey * u, dz = p[j].z - lowZ - ez * u, d = Math.hypot(dx, dy, dz) || 1e-6;
    if (d < r) {
      const k = (r - d) / d;
      p[j].x += dx * k; p[j].y += dy * k; p[j].z += dz * k;
    }
  }
  /** The ground, for a spot between some joints. */
  private ground(ids: number[], r: number) {
    let y = 0;
    for (const i of ids) y += this.p[i].y / ids.length;
    if (y >= r) return;
    const up = r - y;
    for (const i of ids) {
      const q = this.p[i], from = this.was[i], dx = q.x - from.x, dz = q.z - from.z, slid = Math.hypot(dx, dz), most = GRIP * up;
      q.y += up;
      const k = slid <= most ? 1 : most / slid;
      q.x -= dx * k;
      q.z -= dz * k;
      this.touching[i] = 1;
    }
  }

  private run() {
    const { p, was, v, plan } = this, dt = 1 / RATE, every = RATE / FILM;
    this.keep();
    for (let n = 1; n <= LONG * RATE; n++) {
      const t = n * dt;
      // At the end he lies still.
      const calm = 1 + THREE.MathUtils.smoothstep(t, plan.upright + 1.1, plan.upright + 2.4) * 30;
      this.stiffen(dt * STIFF * Math.min(calm, 4));
      if (n === Math.round(plan.upright * RATE)) this.nudge(plan.topple);
      const falling = v.map((q) => q.y), energy = this.energy();
      for (let i = 0; i < N; i++) {
        v[i].multiplyScalar(1 - 0.35 * calm * dt);
        v[i].y -= GRAVITY * dt;
        was[i].copy(p[i]);
        p[i].addScaledVector(v[i], dt);
      }
      this.strength(t);
      this.touching.fill(0);
      for (let k = 0; k < TIDY; k++) this.solve(k === 0);
      for (let i = 0; i < N; i++) {
        v[i].subVectors(p[i], was[i]).divideScalar(dt);
        if (this.touching[i]) {
          if (falling[i] < -THUD) {
            v[i].y = Math.max(v[i].y, -falling[i] * BOUNCE);
            if (i < SHOULDER + 2 || (i >= WAIST && i < NOSE) || i === KNEE || i === KNEE + 1) this.thud(t, i, -falling[i]);
          } else v[i].y = Math.min(v[i].y, 0.3); // (being lifted out of the ground is not a jump)
        }
      }
      // Nothing he does on the way down gives him more life than he had: any extra is taken out of his speed.
      const [moving, high] = this.energy(), most = Math.max(0, energy[0] + energy[1] - high);
      if (moving > most) for (const q of v) q.multiplyScalar(Math.sqrt(most / moving));
      if (n % every === 0) this.keep();
    }
    // Down: from here on his hips, chest and head stay close to the ground, or to where they end up.
    let k = this.balls.length - 1;
    const end = this.balls[k], low = (b: Float32Array) => [HIP, HIP + 1, NECK, HEAD].every((i) => b[i * 3 + 1] < Math.max(0.3, end[i * 3 + 1] + 0.06));
    while (k > 0 && low(this.balls[k - 1])) k--;
    this.down = k / FILM;
  }

  /** What his weight carries: in its speed, and in its height. */
  private energy(): [number, number] {
    let moving = 0, high = 0;
    for (let i = 0; i < N; i++) {
      moving += 0.5 * MASS[i] * this.v[i].lengthSq();
      high += MASS[i] * GRAVITY * this.p[i].y;
    }
    return [moving, high];
  }

  private nudge([ahead, left]: [number, number]) {
    const face = V().set(0, 0, 1).applyQuaternion(this.pelvis()).setY(0).normalize(), side = V().set(face.z, 0, -face.x);
    for (const [i, k] of [[NECK, 1], [HEAD, 1], [SHOULDER, 1], [SHOULDER + 1, 1], [WAIST, 0.5]]) this.v[i].addScaledVector(face, ahead * k).addScaledVector(side, left * k);
  }

  /** Flesh and sinew: joints resist being moved quickly. */
  private stiffen(share: number) {
    const { p, v, w } = this;
    for (const [a, b, c] of this.dampers) {
      const dx = p[b].x - p[a].x, dy = p[b].y - p[a].y, dz = p[b].z - p[a].z, dd = dx * dx + dy * dy + dz * dz || 1, k = (((v[b].x - v[a].x) * dx + (v[b].y - v[a].y) * dy + (v[b].z - v[a].z) * dz) / dd / (w[a] + w[b])) * Math.min(0.9, share * c);
      v[a].x += dx * k * w[a]; v[a].y += dy * k * w[a]; v[a].z += dz * k * w[a];
      v[b].x -= dx * k * w[b]; v[b].y -= dy * k * w[b]; v[b].z -= dz * k * w[b];
    }
  }

  /** What his muscles still do. (Each share is per small step: 0.02 carries his weight, 0.002 lets him sink.) */
  private strength(t: number) {
    const { p, plan } = this, [firm, gone] = plan.legs;
    for (const i of [0, 1]) {
      const last = Math.max(0.05, gone * (i === (plan.topple[1] < 0 ? 1 : 0) ? plan.uneven : 1)), k = firm * fade(t, 0, last);
      const d = p[HIP + i].distanceTo(p[ANKLE + i]), want = this.legLong * 0.95;
      if (k > 0 && d < want && p[ANKLE + i].y < 0.2) this.pull(HIP + i, ANKLE + i, want, 0.03 * k * k);
    }
    // His back: chest over hips, head up.
    const back = fade(t, plan.upright - 0.45, plan.upright);
    if (back > 0) {
      const mx = (p[HIP].x + p[HIP + 1].x) / 2, mz = (p[HIP].z + p[HIP + 1].z) / 2, face = V().set(0, 0, 1).applyQuaternion(this.pelvis()).setY(0).normalize();
      // (He sways a little, and sags forward over the wound.)
      const sway = Math.sin(t * 4.3) * 0.035, sag = 0.07 + 0.06 * Math.min(1, t);
      const x = mx + face.x * sag + face.z * sway - p[NECK].x, z = mz + face.z * sag - face.x * sway - p[NECK].z;
      for (const i of [NECK, SHOULDER, SHOULDER + 1, HEAD]) {
        p[i].x += x * 0.004 * back;
        p[i].z += z * 0.004 * back;
      }
      p[HEAD].y += 0.00012 * back;
      // On his knees he sits up off his heels.
      for (const i of [0, 1]) if (p[HIP + i].distanceTo(p[ANKLE + i]) < this.legLong * 0.58) this.pull(HIP + i, ANKLE + i, this.legLong * 0.58, 0.012 * back);
      // He goes down over his toes, on to his knees, not back on to his seat.
      const fx = (p[ANKLE].x + p[ANKLE + 1].x) / 2 + face.x * 0.3 - mx, fz = (p[ANKLE].z + p[ANKLE + 1].z) / 2 + face.z * 0.3 - mz, ahead = Math.max(0, fx * face.x + fz * face.z) * 0.006 * back;
      for (const i of [HIP, HIP + 1, WAIST, NECK, SHOULDER, SHOULDER + 1, HEAD, KNEE, KNEE + 1]) {
        p[i].x += face.x * ahead;
        p[i].z += face.z * ahead;
      }
    } else if (t > 0.5) {
      // Nobody lies folded up with his seat in the air: he sinks flat.
      for (const i of [0, 1]) {
        if ((p[HIP].y + p[HIP + 1].y) / 2 > 0.2) this.pull(NECK, KNEE + i, 1.05, 0.004);
        if (p[KNEE + i].y > 0.2) this.pull(HIP + i, ANKLE + i, this.legLong * 0.93, 0.004);
      }
    }
    // His arms.
    const turn = this.ribs(), much = fade(t, plan.armsUntil, plan.armsUntil + 0.5), tipping = V().set(0, 1, 0).applyQuaternion(turn).y, to = V();
    for (const i of [0, 1]) {
      const side = i ? -1 : 1, wrist = p[WRIST + i], shoulder = p[SHOULDER + i];
      if (much > 0 && plan.arms === "wide") {
        to.set(side * 0.42, 0.24, 0.16).applyQuaternion(turn).add(shoulder);
        this.place(WRIST + i, to.sub(wrist), 0.012 * much);
      } else if (much > 0 && plan.arms === "wound") {
        to.copy(this.wound).add(V().set(side * 0.05, i ? -0.04 : 0.03, 0.07)).applyQuaternion(turn).add(p[WAIST]);
        this.place(WRIST + i, to.sub(wrist), 0.025 * much);
      }
      // Going down on his face with any life in him, his hands go out in front.
      if (plan.arms !== "loose" && back < 0.9 && tipping < 0.8 && p[NECK].y > 0.45) {
        to.set(side * 0.2, 0.1, 0.42).applyQuaternion(turn);
        if (to.y < 0.05) this.place(WRIST + i, to.add(shoulder).sub(wrist), 0.02);
      }
    }
  }

  private solve(first: boolean) {
    const p = this.p;
    for (let i = 0; i < 4; i++) this.fold(i, first);
    // Hips: a thigh swings well forward but hardly back. Neck: the head lolls, but stays on.
    const pelvis = this.pelvis(), ribs = this.ribs(), front = V().set(0, 0, 1).applyQuaternion(pelvis);
    for (const i of [0, 1]) this.cone(HIP + i, KNEE + i, V().set((i ? -1 : 1) * 0.12, -0.54, 0.84).normalize().applyQuaternion(pelvis), 1.46, 0.3);
    this.cone(NECK, HEAD, V().set(0, 0.97, 0.22).applyQuaternion(ribs), 0.72, 0.4);
    this.cone(HEAD, NOSE, V().set(0, 0, 1).applyQuaternion(ribs), 1.0, 0.4);
    // The back bends forward easily, backwards very little.
    const up = V().set(0, 1, 0).applyQuaternion(ribs), arch = up.dot(front);
    if (arch < -0.3) {
      const k = (-0.3 - arch) * 0.12;
      for (const i of [NECK, SHOULDER, SHOULDER + 1]) this.place(i, front, k);
      for (const i of [HIP, HIP + 1]) this.place(i, front, k * 0.7);
      this.place(WAIST, front, -k * 1.6);
    }
    for (const [a, b, min, max] of this.ranges) {
      const d = p[a].distanceTo(p[b]);
      if (d < min) this.pull(a, b, min, 0.5);
      else if (d > max) this.pull(a, b, max, 0.5);
    }
    for (const i of [0, 1]) {
      this.outOfBody(ELBOW + i, 0.17);
      this.outOfBody(WRIST + i, 0.185);
    }
    for (const [a, b, long] of this.bones) this.pull(a, b, long);
    if (this.obstacles) for (let i = 0; i < NOSE; i++) this.obstacles(p[i], THICK[i] + 0.02);
    for (let i = 0; i < N; i++) this.ground([i], THICK[i]);
    this.ground([HIP, HIP + 1], 0.12);
    this.ground([SHOULDER, SHOULDER + 1, WAIST], 0.125);
  }

  private thud(at: number, i: number, speed: number) {
    const last = this.thuds[this.thuds.length - 1];
    if (last && at - last.at < 0.12) {
      if (speed > last.speed) last.speed = speed;
    } else this.thuds.push({ at, x: this.p[i].x, z: this.p[i].z, speed });
  }

  /** One picture: how the bones of the figure have to be turned to match. */
  private keep() {
    const p = this.p, world: THREE.Quaternion[] = [], hips = this.pelvis().multiply(this.fit.hips), chest = this.ribs().multiply(this.fit.chest), head = this.skull().multiply(this.fit.head);
    const rel = (from: THREE.Quaternion, to: THREE.Quaternion) => from.clone().invert().multiply(to), part = (q: THREE.Quaternion, k: number) => Q().slerp(q, k);
    const spine = hips.clone().multiply(part(rel(hips, chest), 0.5)), neck = chest.clone().multiply(part(rel(chest, head), 0.45));
    world.push(rel(this.rootTurn.clone().invert(), hips), rel(hips, spine), rel(spine, chest), rel(chest, neck), rel(neck, head));
    [0, 1].forEach((i) => {
      const upper = frame(this.hinges[i], V().subVectors(p[SHOULDER + i], p[ELBOW + i])), fore = frame(this.hinges[i], V().subVectors(p[ELBOW + i], p[WRIST + i]));
      world.push(rel(chest, upper), rel(upper, fore));
    });
    [0, 1].forEach((i) => {
      const thigh = frame(this.hinges[2 + i], V().subVectors(p[HIP + i], p[KNEE + i])), shin = frame(this.hinges[2 + i], V().subVectors(p[KNEE + i], p[ANKLE + i])), foot = this.sole(i).multiply(this.fit.feet[i]);
      world.push(rel(hips, thigh), rel(thigh, shin), rel(shin, foot));
    });
    const at = p[HIP].clone().add(p[HIP + 1]).multiplyScalar(0.5).add(this.fit.hipsAt.clone().applyQuaternion(hips)).sub(this.rootAt).applyQuaternion(this.rootTurn);
    this.film.push({ hips: at, turns: world });
    this.balls.push(Float32Array.from(p.flatMap((q) => [q.x, q.y, q.z])));
  }
}
