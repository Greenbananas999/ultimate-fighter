/**
 * What falls out of a dying man's hands: his weapon and his shield. Each is one stiff thing with weight that tumbles,
 * strikes the ground, tips over and lies still. Like the body itself (see duelRagdoll) it is worked out once and played back.
 */
import * as THREE from "three";
import { FILM, Ragdoll, type Obstacles } from "./duelRagdoll";

// ── Knobs ──
const GRAVITY = 9.81, RATE = 300, LONG = 4;
/** How much of its speed it keeps when it strikes the ground, and how hard it is to slide. */
const BOUNCE = 0.22, GRIP = 0.5;
/** How soon a thing on the ground stops rocking (share of its motion lost per second while it touches). */
const SETTLE = 5;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export interface Dropped {
  object: THREE.Object3D;
  film: { at: THREE.Vector3; turn: THREE.Quaternion }[];
  /** When it first strikes the ground (seconds after it is let go), and where. */
  lands: number;
  spot: { x: number; z: number };
}

/** The outline of a thing in its own frame: the corners of its box, or points round the rim if it is round. */
export function outline(box: THREE.Box3, round: boolean): THREE.Vector3[] {
  const c = box.getCenter(V()), h = box.getSize(V()).multiplyScalar(0.5), out: THREE.Vector3[] = [];
  for (const z of [-1, 1]) {
    if (round) for (let i = 0; i < 10; i++) out.push(V(c.x + Math.cos((i / 10) * Math.PI * 2) * h.x, c.y + Math.sin((i / 10) * Math.PI * 2) * h.y, c.z + z * h.z * (z > 0 ? 0.4 : 1)));
    else for (const x of [-1, 1]) for (const y of [-1, 0, 1]) out.push(V(c.x + x * h.x, c.y + y * h.y, c.z + z * h.z));
    if (round && z > 0) out.push(V(c.x, c.y, c.z + h.z));
  }
  return out;
}

/** `now` and `before` are where it was in his hand at the start and `dt` seconds earlier. It is kept off the `body` it falls beside. */
export function drop(object: THREE.Object3D, points: THREE.Vector3[], now: THREE.Matrix4, before: THREE.Matrix4, dt: number, body: Float32Array[], spin: THREE.Vector3, obstacles?: Obstacles): Dropped {
  const turn = new THREE.Quaternion().setFromRotationMatrix(now), box = new THREE.Box3().setFromPoints(points), c = box.getCenter(V()), size = box.getSize(V());
  // It turns about its middle, as easily as a box of its size would.
  const local = points.map((p) => p.clone().sub(c)), at = c.clone().applyMatrix4(now), speed = at.clone().sub(c.clone().applyMatrix4(before)).divideScalar(dt).clampLength(0, 2.5);
  const ease = V(12 / (size.y ** 2 + size.z ** 2 + 0.01), 12 / (size.x ** 2 + size.z ** 2 + 0.01), 12 / (size.x ** 2 + size.y ** 2 + 0.01));
  const whirl = spin.clone(), h = 1 / RATE, film: Dropped["film"] = [], q = new THREE.Quaternion(), step = new THREE.Quaternion();
  const keep = () => film.push({ at: at.clone().sub(c.clone().applyQuaternion(turn)), turn: turn.clone() });
  /** How a push at a point turns it. */
  const twist = (r: THREE.Vector3, j: THREE.Vector3) => r.clone().cross(j).applyQuaternion(q.copy(turn).invert()).multiply(ease).applyQuaternion(turn);
  let lands = LONG;
  const push = (r: THREE.Vector3, n: THREE.Vector3, deep: number, bounce: number, share: number) => {
    at.addScaledVector(n, deep * share);
    const moving = whirl.clone().cross(r).add(speed), into = moving.dot(n);
    if (into >= 0) return;
    const j = -(1 + (into < -0.5 ? bounce : 0)) * into / (1 + twist(r, n).cross(r).dot(n));
    const slide = moving.addScaledVector(n, -into), fast = slide.length(), hit = n.clone().multiplyScalar(j);
    if (fast > 1e-4) {
      slide.divideScalar(fast);
      hit.addScaledVector(slide, -Math.min(GRIP * j, fast / (1 + twist(r, slide).cross(r).dot(slide))));
    }
    speed.add(hit);
    whirl.add(twist(r, hit));
  };
  keep();
  const up = V(0, 1, 0), flat = size.z < Math.min(size.x, size.y) * 0.5, long = size.y > size.x * 2.5;
  for (let n = 1; n <= LONG * RATE; n++) {
    speed.y -= GRAVITY * h;
    speed.multiplyScalar(1 - 0.2 * h);
    at.addScaledVector(speed, h);
    const w = whirl.length();
    if (w > 1e-5) turn.premultiply(step.setFromAxisAngle(whirl.clone().divideScalar(w), w * h)).normalize();
    // Not through him: a few spots along it against the balls he is made of.
    const balls = body[Math.min(body.length - 1, Math.floor((n * FILM) / RATE))], t = n * h;
    if (t > 0.12) for (let k = 0; k < 7; k++) {
      const r = V(0, (k / 6 - 0.5) * size.y * 0.96, 0).applyQuaternion(turn), spot = at.clone().add(r), thick = long ? 0.02 : Math.min(size.x, size.z) / 2;
      for (let i = 0; i < Ragdoll.thick.length; i++) {
        const d = V(spot.x - balls[i * 3], spot.y - balls[i * 3 + 1], spot.z - balls[i * 3 + 2]), gap = d.length(), need = Ragdoll.thick[i] + thick;
        if (gap < need && gap > 1e-4) push(r, d.divideScalar(gap), Math.min(0.01, need - gap), 0, 0.3);
      }
    }
    if (obstacles) {
      const x = at.x, z = at.z;
      obstacles(at, 0.12);
      if (at.x !== x || at.z !== z) (speed.x *= 0.9), (speed.z *= 0.9);
    }
    let touching = false;
    for (let pass = 0; pass < 3; pass++) for (const p of local) {
      const r = p.clone().applyQuaternion(turn), y = at.y + r.y;
      if (y >= 0.004) continue;
      if (lands === LONG) lands = t;
      touching = true;
      push(r, up, 0.004 - y, pass ? 0 : BOUNCE, 0.6);
    }
    if (touching) {
      // A shield doesn't balance on its rim.
      const face = V(0, 0, 1).applyQuaternion(turn);
      if (flat && Math.abs(face.y) < 0.5 && t > 0.3) whirl.addScaledVector(V(face.z, 0, -face.x), (face.y < 0 ? 1 : -1) * 16 * h);
      // (Something standing on its edge is left to tip over.)
      const calm = at.y < Math.max(0.06, Math.min(size.x, size.y) * 0.3) ? SETTLE * (t > 2 ? 3 : 1) : 0.4;
      whirl.multiplyScalar(1 - calm * h);
      speed.x *= 1 - calm * h;
      speed.z *= 1 - calm * h;
    }
    if ((n * FILM) % RATE === 0) keep();
  }
  return { object, film, lands, spot: { x: film[Math.min(film.length - 1, Math.round(lands * FILM))].at.x, z: film[Math.min(film.length - 1, Math.round(lands * FILM))].at.z } };
}
