/**
 * How a man really holds a weapon. A move says roughly where the weapon should be; this works out where the
 * hand, wrist, elbow and upper arm have to go to hold it there, keeping every joint inside what a real arm can do.
 * Where the move asks for something no wrist could manage, the weapon gives way a little, not the wrist.
 *
 * It works like fitting a key: start from a guess, measure how uncomfortable each joint is, nudge everything
 * towards less discomfort, and repeat a few times. "Discomfort" is a list of numbers where 0 is fine and 1 is
 * noticeably wrong. All positions are measured from the man's chest (his left +X, up +Y, forwards +Z).
 */
import * as THREE from "three";

const RAD = Math.PI / 180;
/**
 * What a joint does without strain, in degrees. Past these it gets uncomfortable quickly: about ten degrees
 * more is the most that is ever seen.
 */
const EASY = {
  /** Turning the palm up or down from "thumb on top". */
  twist: 58,
  /** Bending the wrist towards the palm or the back of the hand. */
  flex: 26,
  /** Tipping the hand towards the little finger (as when chopping), and towards the thumb. */
  down: 24,
  up: 10,
  /** Rolling the upper arm in its socket. */
  roll: 72,
  /** How far the handle can lie slanting across the palm instead of square to it. */
  slant: 26,
};

/** One arm: which side (right 1, left -1), the shoulder's place, the length of its bones, and where its fist closes. */
export interface ArmShape {
  side: 1 | -1;
  shoulder: THREE.Vector3;
  a: number;
  b: number;
  fist: THREE.Vector3;
}
/** One hand on the weapon. */
export interface HandJob {
  arm: ArmShape;
  /** How the hand sits on the weapon when it holds it squarely: a turn from the hand's frame to the weapon's. */
  seat: THREE.Quaternion;
  /** How freely the hand can turn round the handle (radians before it feels wrong; big = a round shaft). */
  turn: number;
  /** Where along the weapon it holds, and how far it may slide down and up from there (metres). */
  at: number;
  slide: [number, number];
  /** Where it holds, sideways from the line through the main hand (in the weapon's own frame): the fore-end of a gun with a pistol grip. */
  aside?: THREE.Vector3;
  /** The elbow's hinge as the move would have it. Decides which way the elbow points when there's a choice. */
  hinge: THREE.Vector3;
  /** 0 = thumb towards the point, 1 = held the other way round (a spear over the shoulder). In between = changing grip. */
  flip: number;
  /** Extra twist of the forearm he puts up with for this (radians): with the elbow held high the palm has to turn right in. */
  wring?: number;
  /** Extra bend of the wrist towards the back of the hand (radians): for a gun lying across an open palm. */
  cock?: number;
}
/** A spot this far along the weapon (metres) that should not move, and how much that matters (0 to 1). */
export interface Pin {
  at: number;
  hold: number;
}
export interface GripTask {
  /** Where the move wants the weapon. */
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  /** How far the weapon can give way before it matters: metres, radians of tilt, radians of roll about itself. */
  give: { move: number; tilt: number; roll: number };
  /** Where the weapon is touching something: the point of a blade, say. */
  pin: Pin | null;
  /** The weapon's two ends along itself, so that its shaft can be kept out of his own head and chest. */
  ends: [number, number] | null;
  /** He is meant to have his hands by his face: drawing a bow, sighting along a gun. */
  byFace?: boolean;
  hands: HandJob[];
}
/** Where one arm ends up. */
export interface ArmPlace {
  elbow: THREE.Vector3;
  wrist: THREE.Vector3;
  hinge: THREE.Vector3;
  hand: THREE.Quaternion;
}

/** Unknowns: weapon shifted (3) and turned (3), then for each hand its turn round the handle, elbow swing, slant and slide. */
const WEAPON = 6, HAND = 4, MOST = WEAPON + 2 * HAND, ROWS = 72;
const STEP = 1e-4;
/** One unit of shift or slide is this many metres, so that all the unknowns are of similar size. */
const UNIT = 0.1;
/** The fastest each unknown may change (units a second). A better hold found all at once is moved into, not jumped to. */
const RATE = [25, 25, 25, 10, 10, 10, 14, 0, 6, 12, 14, 0, 6, 12];
/** And the fastest an elbow swings round the line from shoulder to wrist (radians a second). */
const ELBOW_RATE = 14;
/** A round of nudging that takes away less than this share of the discomfort left is the last one for this picture. */
const ENOUGH = 0.05;
/** And when all the rounds of one picture took away less than this share, the hold is kept as it is for the next picture. */
const SETTLED = 0.01;
/** The hold of a man who is small in the picture is worked out once in this many pictures. */
const SELDOM = 3;

const over = (v: number, limit: number) => (v > limit ? v - limit : v < -limit ? v + limit : 0);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const g = new THREE.Vector3(), u = new THREE.Vector3(), h = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), o = new THREE.Vector3(), p = new THREE.Vector3(), hinge = new THREE.Vector3(), elbow = new THREE.Vector3(), up = new THREE.Vector3(), fore = new THREE.Vector3(), d1 = new THREE.Vector3();
const hx = new THREE.Vector3(), hy = new THREE.Vector3(), hz = new THREE.Vector3(), lz = new THREE.Vector3();

export class Grip {
  /** The last answer, used as the first guess for the next picture so that movement stays smooth. */
  private x = new Float64Array(MOST);
  private hands = 0;
  private side = 0;
  /** What was really shown in this picture and the last one: it follows the answer, but no faster than an arm can move. */
  private shown = new Float64Array(MOST);
  private before = new Float64Array(MOST);
  /** The answer found for the last picture. */
  private last = new Float64Array(MOST);
  /** Nobody can see him (he is out of the picture): the hold is left as it is until he comes back. */
  unseen = false;
  /** He is small in the picture and drawn plainly: his hold is only worked out every few pictures. */
  small = false;
  private turn = 0;
  private settled = false;
  private gained = 0;
  /** Which way each elbow stuck out, now and in the last picture (null = not known). */
  private elbows: (THREE.Vector3 | null)[] = [null, null];
  private elbowsBefore: (THREE.Vector3 | null)[] = [null, null];
  /** The discomfort that remained when it last looked for a completely different hold. */
  private tried = 0;
  private r0 = new Float64Array(ROWS);
  private r1 = new Float64Array(ROWS);
  private j = new Float64Array(ROWS * MOST);
  private m = new Float64Array(MOST * MOST);
  private b = new Float64Array(MOST);
  private mm = new Float64Array(MOST * MOST);
  private bb = new Float64Array(MOST);
  private xx = new Float64Array(MOST);
  private rows = 0;
  /** How uncomfortable the last answer was. */
  strain = 0;

  /** Forget the last picture (after a jump in time or a change of weapon). */
  forget() {
    this.hands = 0;
    this.elbows = [null, null];
    this.tried = 0;
  }

  /**
   * Works out the hold. Writes the weapon's final place back into `task` and each arm's into `out`.
   * `dt` is the seconds since the last picture; `again` means a second go at the same picture.
   */
  solve(task: GripTask, out: ArmPlace[], dt: number, again = false) {
    const size = WEAPON + HAND * task.hands.length, side = task.hands[0].arm.side, first = !this.hands || this.side !== side;
    // (A hand that has just joined in starts from a plain hold.)
    if (!first && this.hands < task.hands.length) this.x.fill(0, WEAPON + HAND);
    if (first || this.hands !== task.hands.length) this.elbows[first ? 0 : 1] = this.elbows[1] = null;
    if (!again) {
      this.before.set(this.shown);
      this.elbowsBefore = [...this.elbows];
      this.last.set(this.x);
    } else if (!first) this.x.set(this.last); // (a second go starts from the last picture's hold too, not from the first go's: two starts can end in two different holds)
    // The elbow is measured from where the move would put it. Start from where it really was.
    this.measure(task, this.x, this.r0, out);
    task.hands.forEach((hand, i) => (this.x[WEAPON + HAND * i + 1] -= this.turned(hand, out[i], this.elbowsBefore[i])));
    // A hold that was already as good as it gets is kept for one picture, and for as long as nobody can see him.
    const rests = !first && !again && (this.unseen || this.settled || (this.small && ++this.turn % SELDOM > 0));
    let best = first ? Infinity : rests ? this.measure(task, this.x, this.r0) : this.improve(task, this.x, size, 5);
    this.settled = !rests && !first && !task.pin && this.gained < SETTLED * (1 + best);
    this.tried = Math.min(this.tried, best);
    if (!rests && best > 14 && best > this.tried * 1.3) {
      // Nothing to go on, or he has got himself into a knot: try a few quite different holds and keep the best.
      const keep = this.x.slice(), from = this.x.slice();
      let found = first ? Infinity : best * 0.6 - 2;
      for (const turn of task.hands[0].turn > 1 ? [0, 1, -1, 2.2, -2.2] : [0, 0.5, -0.5]) {
        for (const swing of [0, 1, -1]) {
          from.fill(0);
          task.hands.forEach((_, i) => {
            from[WEAPON + HAND * i] = turn;
            from[WEAPON + HAND * i + 1] = swing;
          });
          const cost = this.improve(task, from, size, 6);
          if (cost < found) {
            found = cost;
            keep.set(from);
          }
        }
      }
      this.x.set(keep);
      best = this.tried = this.improve(task, this.x, size, first ? 8 : 2);
    }
    for (let i = 0; i < size; i++) {
      const joined = i >= WEAPON + HAND * this.hands, quick = i < WEAPON && task.pin ? 1 + 9 * task.pin.hold : 1;
      let left = this.x[i] - this.before[i];
      if (i >= WEAPON && (i - WEAPON) % HAND === 0) left = Math.atan2(Math.sin(left), Math.cos(left)); // the short way round
      // (The other hand has taken over: the weapon itself still can't jump.)
      const free = i < WEAPON ? !this.hands : first || joined;
      this.shown[i] = this.x[i] - (free || dt <= 0 || !RATE[i] ? 0 : over(left, RATE[i] * dt * quick));
    }
    this.hands = task.hands.length;
    this.side = side;
    this.strain = best;
    this.measure(task, this.shown, this.r0, out);
    let held = false;
    task.hands.forEach((hand, i) => {
      const extra = dt > 0 ? over(this.turned(hand, out[i], this.elbowsBefore[i]), ELBOW_RATE * dt) : 0;
      if (!extra) return;
      this.shown[WEAPON + HAND * i + 1] -= extra;
      held = true;
    });
    if (held) this.measure(task, this.shown, this.r0, out);
    task.hands.forEach((hand, i) => (this.elbows[i] = this.sticksOut(hand, out[i])));
    task.at.copy(g);
    task.turn.copy(q0);
  }

  /** The direction an elbow sticks out from the line between shoulder and wrist. */
  private sticksOut(hand: HandJob, place: ArmPlace): THREE.Vector3 {
    const line = p.copy(place.wrist).sub(hand.arm.shoulder).normalize();
    return new THREE.Vector3().crossVectors(place.hinge, line).normalize();
  }
  /** How far an elbow has swung round that line since `was` (radians, in the sense of the `swing` unknown). */
  private turned(hand: HandJob, place: ArmPlace, was: THREE.Vector3 | null): number {
    if (!was) return 0;
    const now = this.sticksOut(hand, place), line = p.copy(place.wrist).sub(hand.arm.shoulder).normalize();
    d1.copy(was).addScaledVector(line, -was.dot(line));
    return d1.lengthSq() < 0.04 ? 0 : Math.atan2(o.crossVectors(d1, now).dot(line), d1.dot(now));
  }

  /** A few rounds of nudging every unknown towards less discomfort. Returns the total discomfort left. */
  private improve(task: GripTask, x: Float64Array, size: number, rounds: number): number {
    const { r0, r1, j, m, b, mm, bb, xx } = this;
    let cost = this.measure(task, x, r0), damp = 0.02;
    this.gained = 0;
    for (let round = 0; round < rounds; round++) {
      for (let c = 0; c < size; c++) {
        const was = x[c];
        x[c] = was + STEP;
        this.measure(task, x, r1);
        x[c] = was;
        for (let r = 0; r < this.rows; r++) j[r * MOST + c] = (r1[r] - r0[r]) / STEP;
      }
      for (let a = 0; a < size; a++) {
        let s = 0;
        for (let r = 0; r < this.rows; r++) s -= j[r * MOST + a] * r0[r];
        bb[a] = s;
        for (let c = a; c < size; c++) {
          let t = 0;
          for (let r = 0; r < this.rows; r++) t += j[r * MOST + a] * j[r * MOST + c];
          mm[a * MOST + c] = mm[c * MOST + a] = t;
        }
      }
      let better = false;
      for (let attempt = 0; attempt < 4 && !better; attempt++) {
        m.set(mm);
        b.set(bb);
        for (let a = 0; a < size; a++) m[a * MOST + a] += damp * (1 + m[a * MOST + a]);
        solveSquare(m, b, size);
        let longest = 0;
        for (let a = 0; a < size; a++) longest = Math.max(longest, Math.abs(b[a]));
        const trim = longest > 0.7 ? 0.7 / longest : 1;
        for (let a = 0; a < size; a++) xx[a] = x[a] + b[a] * trim;
        const next = this.measure(task, xx, r1);
        if (next < cost) {
          better = true;
          for (let a = 0; a < size; a++) x[a] = xx[a];
          r0.set(r1);
          const gain = cost - next;
          cost = next;
          damp = Math.max(1e-4, damp * 0.3);
          this.gained += gain;
          if (gain < Math.max(1e-5, ENOUGH * cost)) return cost;
        } else damp *= 8;
      }
      if (!better) break;
    }
    return cost;
  }

  /** Lists every discomfort for one set of unknowns, and returns their total (squared, so big ones count most). */
  private measure(task: GripTask, x: Float64Array, r: Float64Array, out?: ArmPlace[]): number {
    let k = 0;
    const { move, tilt, roll } = task.give;
    // The weapon, shifted and turned a little from where the move wants it.
    const angle = Math.hypot(x[3], x[4], x[5]), s = angle > 1e-9 ? Math.sin(angle / 2) / angle : 0.5;
    q0.copy(task.turn).multiply(q1.set(x[3] * s, x[4] * s, x[5] * s, Math.cos(angle / 2)));
    g.set(x[0], x[1], x[2]).multiplyScalar(UNIT).add(task.at);
    u.set(0, 1, 0).applyQuaternion(q0);
    r[k++] = (x[0] * UNIT) / move;
    r[k++] = (x[1] * UNIT) / move;
    r[k++] = (x[2] * UNIT) / move;
    r[k++] = x[3] / tilt;
    r[k++] = x[4] / roll;
    r[k++] = x[5] / tilt;
    if (task.pin !== null) {
      p.set(0, 1, 0).applyQuaternion(task.turn).multiplyScalar(task.pin.at).add(task.at);
      p.sub(g).addScaledVector(u, -task.pin.at).multiplyScalar(task.pin.hold ** 2);
      r[k++] = p.x / 0.008;
      r[k++] = p.y / 0.008;
      r[k++] = p.z / 0.008;
    }
    if (task.ends) {
      // Keep the shaft out of his own head and trunk.
      for (let i = 0; i < 3; i++) {
        p.set(0, i ? (i === 1 ? 0.12 : -0.12) : 0.56, i ? 0.03 : 0.1).sub(g);
        const along = clamp(p.dot(u), task.ends[0], task.ends[1]);
        r[k++] = Math.min(0, p.addScaledVector(u, -along).length() - (i ? 0.17 : 0.17)) / 0.04;
      }
    }
    for (let i = 0; i < task.hands.length; i++) k = this.hand(task.hands[i], x, WEAPON + HAND * i, r, k, task.byFace ? 0.09 : 0.2, out?.[i]);
    if (task.hands.length > 1) {
      // Two fists can't be in the same place.
      const a = task.hands[0], c = task.hands[1], gap = c.at + x[WEAPON + HAND + 3] * UNIT - a.at - x[WEAPON + 3] * UNIT;
      r[k++] = Math.min(0, Math.abs(gap) - 0.095) / 0.01;
    }
    this.rows = k;
    let total = 0;
    for (let i = 0; i < k; i++) total += r[i] * r[i];
    return total;
  }

  private hand(job: HandJob, x: Float64Array, at: number, r: Float64Array, k: number, face: number, out?: ArmPlace): number {
    const { arm } = job, side = arm.side, round = x[at], swing = x[at + 1], slant = x[at + 2], slid = x[at + 3] * UNIT;
    // The hand: seated on the handle, turned round it, maybe reversed, with the handle slanting across the palm.
    q1.copy(q0).multiply(job.seat).multiply(q2.set(0, 0, Math.sin(round / 2), Math.cos(round / 2)));
    if (job.flip > 0) q1.multiply(q2.set(0, Math.sin((job.flip * Math.PI) / 2), 0, Math.cos((job.flip * Math.PI) / 2)));
    q1.multiply(q2.set(Math.sin(-slant / 2), 0, 0, Math.cos(slant / 2)));
    h.copy(g).addScaledVector(u, job.at + slid);
    if (job.aside) h.add(up.copy(job.aside).applyQuaternion(q0));
    w.copy(arm.fist).applyQuaternion(q1).negate().add(h);
    // The arm: shoulder to wrist in a straight line, with the elbow somewhere on a circle round it.
    n.copy(w).sub(arm.shoulder);
    const far = n.length(), longest = (arm.a + arm.b) * 0.998, d = clamp(far, 0.12, longest);
    n.divideScalar(far || 1);
    r[k++] = Math.max(0, far - (arm.a + arm.b) * 0.965) / 0.012;
    r[k++] = Math.max(0, (arm.a + arm.b) * 0.36 - far) / 0.02;
    o.crossVectors(job.hinge, n);
    if (o.lengthSq() < 1e-6) o.set(0, 0, -1).addScaledVector(n, n.z);
    o.normalize();
    p.crossVectors(n, o);
    o.multiplyScalar(Math.cos(swing)).addScaledVector(p, Math.sin(swing));
    const along = (arm.a * arm.a + d * d - arm.b * arm.b) / (2 * d), off = Math.sqrt(Math.max(0, arm.a * arm.a - along * along));
    elbow.copy(arm.shoulder).addScaledVector(n, along).addScaledVector(o, off);
    hinge.crossVectors(n, o).normalize();
    up.copy(elbow).sub(arm.shoulder).divideScalar(arm.a);
    fore.copy(n).multiplyScalar(d).add(arm.shoulder).sub(elbow).divideScalar(arm.b);

    // Wrist angles: how the hand is turned compared with the forearm.
    hx.set(1, 0, 0).applyQuaternion(q1);
    hy.set(0, 1, 0).applyQuaternion(q1);
    hz.set(0, 0, 1).applyQuaternion(q1);
    lz.crossVectors(fore, hinge); // hinge × (−fore)
    const trace = hinge.dot(hx) - fore.dot(hy) + lz.dot(hz);
    const twist = 2 * Math.atan2(hinge.dot(hz) - lz.dot(hx), 1 + trace), turned = Math.atan2(Math.sin(twist), Math.cos(twist));
    const kx = -hinge.dot(hy), ky = fore.dot(hy), kz = -lz.dot(hy), c = Math.cos(turned), s = Math.sin(turned);
    const flex = Math.atan2((kx * c - kz * s) * side, -ky), tip = Math.atan2(-(kx * s + kz * c), -ky);
    const ease = job.flip > 0.02 && job.flip < 0.98 ? 0.15 : 1; // he is changing his grip: let it through
    r[k++] = (over(turned, EASY.twist * RAD + (job.wring ?? 0)) / (9 * RAD)) * ease;
    r[k++] = turned / (110 * RAD + (job.wring ?? 0) * 4);
    const cock = job.cock ?? 0;
    r[k++] = ((flex < -cock ? Math.min(0, flex + cock + EASY.flex * RAD) : Math.max(0, flex - EASY.flex * RAD)) / (7 * RAD)) * ease;
    r[k++] = (flex + cock * 0.6) / (60 * RAD);
    r[k++] = ((tip > EASY.down * RAD ? tip - EASY.down * RAD : tip < -EASY.up * RAD ? tip + EASY.up * RAD : 0) / (6 * RAD)) * ease;
    r[k++] = (tip - 6 * RAD) / (55 * RAD);
    r[k++] = Math.max(0, slant - EASY.slant * RAD) / (5 * RAD) + Math.min(0, slant) / (3 * RAD);
    r[k++] = slant / (45 * RAD);
    r[k++] = over(round, job.turn) / 0.12;
    r[k++] = round / (6 + job.turn * 3);
    r[k++] = swing / (job.wring ? Math.max(0.4, 1.5 - job.wring * 1.8) : 1.5);
    const [down, upBy] = job.slide;
    r[k++] = (slid < down ? slid - down : slid > upBy ? slid - upBy : 0) / 0.01;
    r[k++] = slid / 0.16;

    // The upper arm: not too far behind the back or across the chest, and not rolled further than its socket allows.
    r[k++] = Math.max(0, -up.z - 0.62) / 0.12;
    r[k++] = Math.max(0, up.x * side - 0.5) / 0.12;
    const bent = Math.sqrt(Math.max(0, 1 - fore.dot(up) ** 2)), low = 1 - THREE.MathUtils.smoothstep(up.y, 0.7, 0.95);
    const fold = 1 / Math.max(0.05, 1 - up.y);
    p.set(-up.z * up.x * fold, up.z, -up.y + up.x * up.x * fold); // where the forearm points when the upper arm isn't rolled
    d1.copy(fore).addScaledVector(up, -fore.dot(up));
    const about = p.dot(d1), across = d1.dot(o.crossVectors(up, p));
    r[k++] = (over(Math.atan2(across, about), EASY.roll * RAD) / (14 * RAD)) * Math.min(1, bent * 2) * low;
    // Nothing goes through his own chest or head.
    for (let i = 0; i < 4; i++) {
      p.copy(i === 0 ? elbow : i === 3 ? h : w);
      if (i === 1) p.lerp(elbow, 0.5);
      const inside = 1 - Math.hypot(p.x / 0.185, (p.z - 0.03) / 0.165), level = 1 - THREE.MathUtils.smoothstep(p.y, 0.14, 0.26);
      r[k++] = (Math.max(0, inside) / 0.12) * level;
      if (i) r[k++] = Math.min(0, p.distanceTo(d1.set(0, 0.56, 0.1)) - face) / 0.03;
    }
    if (out) {
      out.elbow.copy(elbow);
      out.wrist.copy(n).multiplyScalar(d).add(arm.shoulder);
      out.hinge.copy(hinge);
      out.hand.copy(q1);
    }
    return k;
  }
}

/** Solves m·x = b for a small symmetric table of numbers, leaving the answer in b (Cholesky's method). */
function solveSquare(m: Float64Array, b: Float64Array, size: number) {
  for (let i = 0; i < size; i++) {
    for (let j = 0; j <= i; j++) {
      let s = m[i * MOST + j];
      for (let k = 0; k < j; k++) s -= m[i * MOST + k] * m[j * MOST + k];
      m[i * MOST + j] = i === j ? Math.sqrt(Math.max(1e-12, s)) : s / m[j * MOST + j];
    }
  }
  for (let i = 0; i < size; i++) {
    for (let k = 0; k < i; k++) b[i] -= m[i * MOST + k] * b[k];
    b[i] /= m[i * MOST + i];
  }
  for (let i = size - 1; i >= 0; i--) {
    for (let k = i + 1; k < size; k++) b[i] -= m[k * MOST + i] * b[k];
    b[i] /= m[i * MOST + i];
  }
}

/** The hand's place on a weapon: thumb end of the fist along `handle`, knuckles facing `front` (both in the weapon's frame). */
export function seatOf(handle: THREE.Vector3, front: THREE.Vector3, out = new THREE.Quaternion()): THREE.Quaternion {
  const z = handle.clone().normalize(), y = front.clone().addScaledVector(z, -front.dot(z)).normalize().negate();
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
}
