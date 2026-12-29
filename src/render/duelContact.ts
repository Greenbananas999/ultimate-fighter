/**
 * Solid objects. Weapons, shields and bodies can't pass through one another, so once both fighters
 * have been posed for a frame this pass makes sure they don't:
 *  1. A blow the sim says was blocked, parried or landed is steered so the weapon's point arrives
 *     exactly on the shield, on the other blade, or on the body, and stays on it for a moment.
 *     That is what makes every deflection actually connect.
 *  2. Then a plain collision check: a weapon that still pokes through the other man's shield or
 *     body is swung back out to the surface.
 * Pure staging: it bends arms and turns weapons, it never changes the result.
 */
import * as THREE from "three";
import type { Beat, Script } from "./duelChoreo";
import type { Fighter } from "./duelFighter";
import { isStopped } from "./duelPose";
import { limbOf } from "./duelFists";
import { SHIELD_SIZE } from "./duelShields";

/** Seconds before the blow that the weapon starts homing in on its target. */
const HOME_IN = 0.16;
/** Seconds after the blow that it stays pressed there, and by when it has let go completely. */
const HOLD = 0.1;
const LET_GO = 0.32;
/**
 * His whole body drives a weapon forward in the last instant. It is only pulled onto its target along with the body, or
 * his arm would be dragged across his face and out again. This matches the moves in duelPose: when the drive begins.
 * With a spear in one hand he also rocks back straight after: how long he stays pressed and by when he has let go
 * (for a stab over the shoulder that is stopped, any other blow that is stopped, and one that lands).
 */
const DRIVE = 0.13;
const OVER_STOPPED = [0.06, 0.2], SPEAR_STOPPED = [0.02, 0.13], SPEAR_LANDED = [0.1, 0.24];
/** A man hit within this long of landing his own blow (seconds) lets it go at once. */
const STRUCK_TOO = 0.25;
/** A fist or a foot is snapped back at once. */
const FIST_LANDED = [0.05, 0.2];
/** How thick a body is for collisions (radius in metres), and how deep a cut or a thrust bites into it. */
const BODY = 0.17;
const BITE_CUT = 0.03;
const BITE_THRUST = 0.05;
/** Fighters stand this much closer than the exact striking distance, so the arm has some bend left to aim with. */
const SLACK = 0.08;
/** How much of the aiming with the butt of a gun is done by turning it (0 to 1). The rest is done by moving it. */
const BUTT_TURN = 0.4;
/** A bayonet that would go into someone is drawn back this far at the most (metres) before it is turned aside. */
const DRAW_BACK = 0.4;
/** How fast it goes back, and forward again once there is room (metres a second). */
const BACK = 7;
const FORWARD = 1.4;
/** How fast a weapon is pushed aside by something in its way (radians a second). */
const ASIDE = 15;
/** A weapon rests this far off a shield's face. */
const SKIN = 0.02;

const IDENTITY = new THREE.Quaternion();
const smoothstep = (a: number, b: number, v: number) => {
  const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

export class Contacts {
  /** Where each blow touched (for sparks and blood). */
  private points = new Map<Beat, THREE.Vector3>();
  private goal = new THREE.Vector3();
  private want = new THREE.Vector3();
  private hand = new THREE.Vector3();
  private tip = new THREE.Vector3();
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private v3 = new THREE.Vector3();
  private v4 = new THREE.Vector3();
  private turn = new THREE.Quaternion();
  /** How far each man is holding his bayonet back, and the seconds since the last picture. */
  private held: number[];
  private before = 0;
  /** How far each man's weapon is being turned aside, to keep it out of the other man. */
  private aside: THREE.Quaternion[];
  private passed = 0;

  constructor(private fighters: Fighter[], private choreo: Script) {
    this.held = fighters.map(() => 0);
    this.aside = fighters.map(() => new THREE.Quaternion());
  }

  /**
   * Rehearsal, done once before the replay starts. For every blow that connects, pose both fighters
   * at the moment it lands and measure how far short of (or past) its target the weapon's point is.
   * The choreography then stands them exactly that much closer or further apart for that blow, so
   * a long spear strikes from spear distance and a short sword from close in.
   */
  rehearse() {
    // Never closer than this, so shields don't end up inside the other man: a metre, plus a bit for each shield.
    const known = new Map<string, number>();
    for (const beat of this.choreo.beats) {
      if (!beat.spacing) continue;
      const attacker = this.fighters[beat.actor], defender = this.fighters[beat.target], both = [attacker, defender], closest = (attacker.kind === "fists" || limbOf(beat.clip) ? 0.75 : 1) + 0.2 * both.filter((f) => f.look.shield !== "none").length;
      const alike = this.choreo.alike?.(beat), before = alike === undefined ? undefined : known.get(alike);
      if (before !== undefined) {
        beat.spacing = before;
        continue;
      }
      for (let pass = 0; pass < 3; pass++) {
        const stances = this.choreo.facing(beat);
        both.forEach((f, i) => {
          f.reset();
          f.update(beat.impact, 0, stances[i], 1, 1, -1);
        });
        attacker.strikeWith(beat.clip);
        if (!attacker.steerable || !this.target(beat, attacker, defender, this.goal)) break;
        const [a, d] = stances;
        const apart = Math.hypot(d.x - a.x, d.z - a.z);
        // How much further from his hand the target is than the weapon's point can reach.
        attacker.hand(this.hand);
        const short = this.hand.distanceTo(this.goal) - this.hand.distanceTo(attacker.strikePoint(this.tip, this.along(beat)));
        beat.spacing = Math.max(closest, apart - short - SLACK);
        this.choreo.respace();
      }
      if (alike !== undefined) known.set(alike, beat.spacing);
    }
    this.choreo.respace();
    for (const f of this.fighters) f.reset();
  }

  /** Blades cross part-way along; everything else is met with the point. */
  private along(beat: Beat) {
    return beat.reaction === "parry" || beat.reaction === "parrySide" ? 0.7 : 1;
  }

  /** The spot where a blow made contact, once it has landed. */
  pointOf(beat: Beat): THREE.Vector3 | undefined {
    return this.points.get(beat);
  }

  apply(time: number) {
    this.passed = time > this.before && time < this.before + 0.2 ? time - this.before : 1;
    this.before = time;
    // 1. Steer blows onto what they hit.
    const buried = this.fighters.map(() => false); // his weapon is in the other man right now: leave it there
    for (const beat of this.choreo.beats) {
      const at = time - beat.impact;
      if (beat.ranged || beat.clip === "bash" || at < -HOME_IN || at > LET_GO) continue;
      const stopped = !beat.hit && isStopped(beat.reaction);
      if (!beat.hit && !stopped) continue;
      const attacker = this.fighters[beat.actor], defender = this.fighters[beat.target];
      attacker.strikeWith(beat.clip);
      const spear = attacker.oneHandSpear, over = spear === "over";
      let [hold, letGo] = attacker.bare ? FIST_LANDED : !spear ? [HOLD, LET_GO] : !stopped ? SPEAR_LANDED : over ? OVER_STOPPED : SPEAR_STOPPED;
      // Struck himself at about the same moment, he is knocked away from his own blow: the weapon comes out with him
      // at once. Kept pressed on its target, it would drag his arm after it.
      const struck = this.choreo.beats.find((o) => o.target === beat.actor && o.hit && Math.abs(o.impact - beat.impact) < STRUCK_TOO);
      if (struck) {
        hold = Math.min(hold, 0.04);
        letGo = hold + 0.12;
      }
      const pull = smoothstep(-HOME_IN, -0.02, at) * (1 - smoothstep(hold, letGo, at)); // 0 = leave the swing alone, 1 = on the target
      // On the way in it follows the swing: a blade that is still behind his shoulder is hardly turned at all. Turned early,
      // it would take the short way round, across his own face, and the arm would be flung after it.
      const reach = at < 0 ? Math.max(0, 1 + at / DRIVE) ** 3 : pull;
      // (A spear over the shoulder already points at the enemy, so it can be lined up sooner than it is moved.)
      const aim = over ? pull : reach * (attacker.kind === "butt" ? BUTT_TURN : 1);
      if (pull <= 0 || !attacker.steerable || !this.target(beat, attacker, defender, this.goal)) continue;
      const along = this.along(beat);
      // Aim: turn the weapon in the hand towards the target...
      attacker.hand(this.hand);
      const from = attacker.strikePoint(this.v1, along).sub(this.hand), length = from.length();
      // (With his fist right by the target, or past it, "from his hand to the target" could be any way at all. Then it
      // points the way his shoulder does, and the hand is drawn back until the blade fits.)
      const sure = smoothstep(0.05 * length, 0.4 * length, this.hand.distanceTo(this.goal));
      const to = attacker.figure.armR.upper.getWorldPosition(this.v2).lerp(this.hand, sure).sub(this.goal).negate().normalize();
      from.normalize();
      // (Only part of the way for the butt of a gun: the rest of the gun is over his shoulder and has to stay there.)
      attacker.turnWeapon(this.turn.setFromUnitVectors(from, to).slerp(IDENTITY, 1 - aim));
      // ...then reach: bend or straighten the arm to take up whatever distance is left.
      this.want.copy(attacker.strikePoint(this.v1, along)).lerp(this.goal, reach);
      for (let i = 0; i < 2; i++) attacker.moveWeapon(this.v2.copy(this.want).sub(attacker.strikePoint(this.v1, along)));
      attacker.hold(attacker.strikePoint(this.v1, along), reach);
      if (beat.hit) buried[beat.actor] = true;
      if (at >= 0 && at < 0.06) this.points.set(beat, (this.points.get(beat) ?? new THREE.Vector3()).copy(attacker.strikePoint(this.v1, along)));
    }
    // 2. Nothing passes through anything.
    this.fighters.forEach((f, i) => {
      const rival = this.choreo.rival(i, time);
      if (!f.steerable || rival === null) return void this.aside[i].identity();
      const o = f.weapon.object, was = o.getWorldQuaternion(new THREE.Quaternion());
      this.keepOut(f, this.fighters[rival], buried[i]);
      // It is pushed aside quickly but never all at once: the other man's shield may have come in from the side,
      // half-way along the shaft, and then it is a long way round to the front of it. It swings back the same way.
      const need = o.getWorldQuaternion(new THREE.Quaternion()).multiply(was.invert()), shown = this.aside[i];
      shown.rotateTowards(need, ASIDE * this.passed);
      if (shown.angleTo(need) > 1e-3) f.turnWeapon(need.invert().premultiply(shown));
    });
  }

  /** Where this blow should touch: the body for a hit, the shield for a block, the other weapon for a parry. */
  private target(beat: Beat, attacker: Fighter, defender: Fighter, out: THREE.Vector3): boolean {
    const head = beat.hit && (beat.clip === "jab" || beat.clip === "cross" || beat.clip === "hook" || beat.clip === "uppercut");
    if (head) {
      // A punch to the head lands on the cheek or the jaw, on whichever side it comes from. An uppercut comes in under the chin.
      const up = beat.clip === "uppercut";
      defender.figure.head.localToWorld(out.set(0, up ? 0.0 : 0.05, 0.03));
      const toward = attacker.strikePoint(this.v3).sub(out).setY(0);
      out.addScaledVector(toward, (up ? 0.06 : 0.08) / (toward.length() || 1));
      return true;
    }
    if (beat.hit) {
      // The middle of the chest, or lower for a blow to the gut. A man with a shield is hit on his
      // open side, by the sword-arm shoulder, where the shield doesn't cover him.
      const low = beat.reaction === "gut", shielded = defender.look.shield !== "none";
      defender.figure.chest.localToWorld(out.set(shielded ? -0.13 : 0, low ? 0.02 : shielded ? 0.26 : 0.16, 0));
      // Come out from the middle of the body towards the attacker, to just under the surface.
      const toward = attacker.hand(this.v3).sub(out).setY(0);
      const thrust = beat.clip === "thrust" || beat.clip === "overarm";
      out.addScaledVector(toward, (BODY - (thrust ? BITE_THRUST : BITE_CUT)) / (toward.length() || 1));
      return true;
    }
    if (beat.reaction === "block" || beat.reaction === "blockHigh") {
      // Not always dead centre: each blow gets its own steady spot on the shield.
      return defender.shieldPoint(out, ((beat.pick % 7) - 3) * 0.035, (((beat.pick >>> 3) % 7) - 3) * 0.04);
    }
    defender.parryPoint(out);
    return true;
  }

  /** Draw `who`'s weapon back along itself, no further than it takes for the point to stay out of the other man and his shield. */
  private holdBack(who: Fighter, other: Fighter) {
    const hand = who.hand(new THREE.Vector3()), tip = who.strikePoint(new THREE.Vector3()), back = who.muzzle()!.dir.negate();
    const hips = other.figure.hips.getWorldPosition(new THREE.Vector3()), head = other.figure.head.getWorldPosition(new THREE.Vector3());
    head.add(this.v3.copy(head).sub(hips).multiplyScalar(0.3));
    const shield = other.figure.shieldObject, size = other.look.shield !== "none" ? SHIELD_SIZE[other.look.shield] : null;
    const clear = (by: number) => {
      const h = hand.clone().addScaledVector(back, by), t = tip.clone().addScaledVector(back, by);
      if (closest(h, t, hips, head, this.v3, this.v4) > 0.12 && this.v3.distanceTo(this.v4) < BODY - 0.04) return false;
      if (!shield || !size) return true;
      const face = size.front + SKIN;
      shield.worldToLocal(h);
      shield.worldToLocal(t);
      if (h.z <= face || t.z >= face) return true;
      const u = (h.z - face) / (h.z - t.z), x = (h.x + (t.x - h.x) * u) / size.hw, y = (h.y + (t.y - h.y) * u) / size.hh;
      return size.round ? x * x + y * y >= 1 : Math.abs(x) >= 1 || Math.abs(y) >= 1;
    };
    let short = 0, enough = who.kind === "butt" || clear(0) ? 0 : DRAW_BACK;
    for (let i = 0; i < 7 && enough > 0; i++) {
      const half = (short + enough) / 2;
      if (clear(half)) enough = half;
      else short = half;
    }
    // Back quickly and forward again slowly, or it would shake when the other man's shield only just gets in the way.
    enough = THREE.MathUtils.clamp(enough, this.held[who.who] - this.passed * FORWARD, this.held[who.who] + this.passed * BACK);
    this.held[who.who] = enough;
    if (enough <= 0) return;
    who.moveWeapon(back.multiplyScalar(enough));
    if (who.kind === "bayonet") who.hold(who.strikePoint(this.tip), 1);
  }

  /** Swing `who`'s weapon back out of the other man's shield and body if it has gone into either. */
  private keepOut(who: Fighter, other: Fighter, buried: boolean) {
    if (buried || who.bare) return; // the blow has landed on him: it got past his guard
    // (A rifle takes both arms. Swung aside as fast as a sword it would tie them in a knot, so it is held back instead.)
    if (who.kind === "bayonet" || (who.kind === "butt" && this.held[who.who] > 0)) this.holdBack(who, other);
    const shield = other.figure.shieldObject;
    if (shield && other.look.shield !== "none") {
      // Work in the shield's own frame, where its face is a flat plate at a fixed depth.
      const size = SHIELD_SIZE[other.look.shield], face = size.front + SKIN;
      const h = shield.worldToLocal(who.hand(this.v1)), t = shield.worldToLocal(who.strikePoint(this.v2));
      if (h.z > face && t.z < face) {
        const u = (h.z - face) / (h.z - t.z); // how far along the weapon it goes through the face
        const x = (h.x + (t.x - h.x) * u) / size.hw, y = (h.y + (t.y - h.y) * u) / size.hh;
        if (size.round ? x * x + y * y < 1 : Math.abs(x) < 1 && Math.abs(y) < 1) {
          // Lay the weapon against the face: same length, same sideways heading, point resting on the plate.
          const length = h.distanceTo(t), dx = t.x - h.x, dy = t.y - h.y, sideways = Math.hypot(dx, dy);
          const along = Math.sqrt(Math.max(0, length * length - (h.z - face) * (h.z - face)));
          if (sideways > 1e-4) t.set(h.x + (dx / sideways) * along, h.y + (dy / sideways) * along, face);
          else t.set(h.x, h.y + along, face);
          this.swing(who, who.strikePoint(this.tip), shield.localToWorld(t));
        }
      }
    }
    // The body is a thick line from the hips to the top of the head.
    const hips = other.figure.hips.getWorldPosition(this.v1), head = other.figure.head.getWorldPosition(this.v2);
    head.add(this.v3.copy(head).sub(hips).multiplyScalar(0.3));
    who.hand(this.hand);
    who.strikePoint(this.tip);
    const s = closest(this.hand, this.tip, hips, head, this.v3, this.v4); // v3 = nearest point on the weapon, v4 = on the body
    const gap = this.v3.distanceTo(this.v4);
    if (gap >= BODY || s < 0.12) return;
    const out = this.v1.copy(this.v3).sub(this.v4);
    if (gap < 1e-4) out.copy(this.hand).sub(this.v4).setY(0);
    this.swing(who, this.v3, this.v4.addScaledVector(out.normalize(), BODY));
  }

  /** Turn the weapon about the hand so the point `from` on it moves to `to`. */
  private swing(who: Fighter, from: THREE.Vector3, to: THREE.Vector3) {
    who.hand(this.hand);
    const a = this.want.copy(from).sub(this.hand).normalize(), b = this.goal.copy(to).sub(this.hand).normalize();
    who.turnWeapon(this.turn.setFromUnitVectors(a, b));
    who.hold(to, 1);
  }
}

/**
 * The nearest points between two line segments (p1→q1 and p2→q2). Writes them to c1 and c2 and
 * returns how far along the first segment c1 is (0 to 1).
 */
function closest(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3, c1: THREE.Vector3, c2: THREE.Vector3): number {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z;
  const d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z;
  const b = d1x * d2x + d1y * d2y + d1z * d2z, c = d1x * rx + d1y * ry + d1z * rz, f = d2x * rx + d2y * ry + d2z * rz;
  const denom = a * e - b * b;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  let s = denom > 1e-8 ? clamp((b * f - c * e) / denom) : 0;
  const t = e > 1e-8 ? clamp((b * s + f) / e) : 0;
  s = a > 1e-8 ? clamp((b * t - c) / a) : 0;
  c1.set(p1.x + d1x * s, p1.y + d1y * s, p1.z + d1z * s);
  c2.set(p2.x + d2x * t, p2.y + d2y * t, p2.z + d2z * t);
  return s;
}
