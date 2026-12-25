/**
 * How regiments move: wheeling, marching, going round obstacles, keeping apart and pushing in melee.
 * A regiment is a wide block of men, so it turns like a gate, not like a spinning top.
 * All numbers live in balance.ts.
 */
import * as B from "./balance";
import { active, isRanged, type Reg } from "./battle";

/** Signed difference between two headings, from -180° to +180° (in radians). */
export const angleDiff = (to: number, from: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Loose-order troops (horse archers included) turn man by man instead of wheeling as a block. */
const isLoose = (r: Reg) => isRanged(r) || r.data.type === "archer" || r.data.type === "skirmisher";
export const isFoot = (r: Reg) => r.data.type === "infantry" || r.data.type === "spear" || r.data.type === "line";

/** A change of front in progress: the unit has split into blocks that march to the new line one by one. */
export interface Reform {
  /** Total turn, signed, in radians. */
  turn: number;
  /** 0 = just starting, 1 = every block in place. */
  done: number;
  seconds: number;
}

/** Swing the regiment round its inner end, like a door on its hinge. */
function swing(r: Reg, turn: number) {
  const hinge = (Math.sign(turn) * r.info.width) / 2;
  const x = r.x + Math.cos(r.facing) * hinge, z = r.z - Math.sin(r.facing) * hinge;
  r.facing = angleDiff(r.facing + turn, 0);
  r.x = x - Math.cos(r.facing) * hinge;
  r.z = z + Math.sin(r.facing) * hinge;
}

/** Can this unit change front in pieces, and is the turn big enough to be worth it? */
function splits(r: Reg, diff: number) {
  return !r.pressed && !isLoose(r) && r.data.type !== "artillery" && r.info.width >= B.CHANGE_FRONT_WIDTH && r.form.flexibility >= B.CHANGE_FRONT_FLEXIBILITY &&
    Math.abs(diff) > B.CHANGE_FRONT_ANGLE && Math.abs(diff) <= B.ABOUT_FACE_ANGLE;
}
/** Seconds until the last block, which has the furthest to go, is in place. */
function reformSeconds(r: Reg, diff: number) {
  const furthest = 2 * r.info.width * Math.sin(Math.abs(diff) / 2);
  return furthest / (r.speed * B.piecePace(r.form.flexibility)) / (1 - B.PIECE_STAGGER);
}
/** Carry on with a change of front. */
export function stepReform(r: Reg, dt: number) {
  const f = r.reform!;
  const part = Math.min(1 - f.done, dt / f.seconds);
  f.done += part;
  swing(r, f.turn * part);
  if (f.done >= 1 - 1e-9) r.reform = null;
}
/** Caught by the enemy half-way through: whoever is nearest fights as best he can. */
export function breakReform(r: Reg) {
  r.reform = null;
  r.disorder = 1;
}

/**
 * Turn towards a heading, no faster than the men on the outer wing can cover the ground.
 * "halt" swings round the inner end, "march" is the turning half of marchTo, "melee" shuffles round where it stands.
 * Returns how far the men on the wings had to go.
 */
export function turnTo(r: Reg, heading: number, dt: number, pace = 1, how: "halt" | "march" | "melee" = "halt"): number {
  const front = r.info.side ? Math.PI : 0;
  if (r.lined && how === "halt" && Math.abs(angleDiff(heading, front)) < B.WALL_OBLIQUE) heading = front; // stay along the wall
  const diff = angleDiff(heading, r.facing);
  if (Math.abs(diff) > B.ABOUT_FACE_ANGLE) {
    // Nobody wheels a whole regiment to face backwards: every man turns round where he stands.
    r.aboutFace += dt;
    if (r.aboutFace >= (isLoose(r) ? B.aboutFaceSeconds(100) : B.aboutFaceSeconds(r.form.flexibility))) {
      r.facing = angleDiff(r.facing + Math.PI, 0);
      r.aboutFace = 0;
      r.disorder = Math.max(r.disorder, B.aboutFaceDisorder(r.form.cohesion));
    }
    return 0;
  }
  r.aboutFace = 0;
  if (how !== "melee" && splits(r, diff)) {
    r.reform = { turn: diff, done: 0, seconds: reformSeconds(r, diff) };
    stepReform(r, dt);
    return 0;
  }
  const loose = isLoose(r) || r.data.type === "artillery";
  // Round its middle a wing covers half the width; round its end, the far man covers the whole width.
  const arm = how === "halt" && !loose ? r.info.width : r.info.width / 2;
  const rate = Math.min(B.MAX_TURN_RATE, (r.speed * pace * B.turningRate(r.form.turning) * (loose ? B.LOOSE_TURN : 1)) / arm);
  const turn = clamp(diff, -rate * dt, rate * dt);
  if (how === "halt" && !loose) swing(r, turn);
  else r.facing = angleDiff(r.facing + turn, 0);
  return Math.abs(turn) * arm;
}

/**
 * March towards a point. A turning regiment curves forward (a "moving wheel" in the drill books):
 * the outer end keeps marching pace, the centre takes shorter steps and the inner end barely a third.
 */
export function marchTo(r: Reg, x: number, z: number, dt: number, pace = 1) {
  if (r.reform) return stepReform(r, dt);
  const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
  if (d < 0.01) return;
  // Ease into a run and back down to a walk.
  r.pace += clamp(pace - r.pace, -2 * B.PACE_CHANGE * dt, B.PACE_CHANGE * dt * (r.data.type === "cavalry" ? 1.5 : 1));
  r.marched = true;
  const way = Math.atan2(dx, dz);
  const wing = turnTo(r, way, dt, r.pace / 3, "march");
  if (r.reform) return;
  const off = angleDiff(way, r.facing);
  // Ranks can drift a little sideways as they march, but only so far.
  const go = r.facing + clamp(off, -B.OBLIQUE_ANGLE, B.OBLIQUE_ANGLE);
  const most = r.speed * r.pace * dt;
  const step = Math.min(d, isLoose(r) ? most : Math.max(0, most - wing)) * Math.max(0, Math.cos(off));
  r.x += Math.sin(go) * step;
  r.z += Math.cos(go) * step;
}

/** The closest point of an enemy's front to us, so two lines meet face to face instead of bunching on the middle. */
export function nearestFront(r: Reg, foe: Reg) {
  const ax = Math.cos(foe.facing), az = -Math.sin(foe.facing); // along the enemy's line
  const half = Math.max(0, foe.info.width / 2 - 4);
  const along = clamp((r.x - foe.x) * ax + (r.z - foe.z) * az, -half, half);
  return { x: foe.x + ax * along, z: foe.z + az * along };
}

/**
 * How deeply two regiments' outlines overlap, and the shortest way to pull them apart.
 * depth < 0 means there is clear ground between them. (nx, nz) points from a to b.
 */
export function overlap(a: Reg, b: Reg): { depth: number; nx: number; nz: number } {
  const dx = b.x - a.x, dz = b.z - a.z;
  let depth = Infinity, nx = 0, nz = 0;
  for (const r of [a, b]) {
    const s = Math.sin(r.facing), c = Math.cos(r.facing);
    for (let k = 0; k < 2; k++) {
      const ux = k ? s : c, uz = k ? c : -s;
      const gap = dx * ux + dz * uz;
      const d = reach(a, ux, uz) + reach(b, ux, uz) - Math.abs(gap);
      if (d < depth) {
        depth = d;
        const sign = gap < 0 ? -1 : 1;
        nx = ux * sign;
        nz = uz * sign;
      }
    }
  }
  return { depth, nx, nz };
}
/** Half the regiment's extent measured along a direction. */
function reach(r: Reg, ux: number, uz: number) {
  const s = Math.sin(r.facing), c = Math.cos(r.facing);
  return (Math.abs(ux * c - uz * s) * r.info.width + Math.abs(ux * s + uz * c) * r.info.depth) / 2;
}
const near = (a: Reg, b: Reg, extra: number) => {
  const r = (a.info.width + a.info.depth + b.info.width + b.info.depth) / 2 + extra;
  return Math.abs(a.x - b.x) < r && Math.abs(a.z - b.z) < r;
};
export const touches = (a: Reg, b: Reg) => near(a, b, B.CONTACT_GAP) && overlap(a, b).depth > -B.CONTACT_GAP;

/** Has this unit stopped, so that others must go round it? */
export const isStanding = (r: Reg) => r.still >= B.STANDING_SECONDS && !r.reform;

/** Is an enemy too close to risk splitting up? */
export const isPressed = (r: Reg, foes: Reg[]) => foes.some((f) => active(f) && near(r, f, B.CHANGE_FRONT_CLEAR) && overlap(r, f).depth > -B.CHANGE_FRONT_CLEAR);

/** Step sideways or back to a spot close by, still facing the enemy. Nobody turns a whole regiment about to move it a few paces. */
export function shuffleTo(r: Reg, x: number, z: number, heading: number, dt: number) {
  turnTo(r, heading, dt);
  const d = Math.hypot(x - r.x, z - r.z);
  if (r.reform || d < 0.01) return;
  const step = Math.min(d, r.speed * B.SIDESTEP * dt);
  r.x += ((x - r.x) / d) * step;
  r.z += ((z - r.z) / d) * step;
  r.marched = true;
}

/**
 * Pick a path round any of these regiments standing in the way.
 * Returns the next point to march to, or null if there is no way past (so wait in reserve).
 */
export function wayPast(r: Reg, x: number, z: number, blockers: Reg[], friends: Reg[]): { x: number; z: number } | null {
  const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz) || 1;
  const ux = dx / d, uz = dz / d;
  let first: Reg | null = null, firstAlong = Infinity;
  for (const f of blockers) {
    if (f === r) continue;
    const fx = f.x - r.x, fz = f.z - r.z;
    const along = fx * ux + fz * uz;
    if (along <= 0 || along >= Math.min(d, B.LOOK_AHEAD + f.info.width / 2) || along >= firstAlong) continue;
    if (sameSide(f, r, { x, z })) continue; // already round it, on the side it is making for
    const across = Math.abs(fx * uz - fz * ux);
    if (across < reach(f, uz, -ux) + r.info.width * 0.3) {
      first = f;
      firstAlong = along;
    }
  }
  if (!first) return { x, z };
  const f = first, ax = Math.cos(f.facing), az = -Math.sin(f.facing);
  const out = f.info.width / 2 + r.info.width / 2 + B.FRIEND_GAP;
  // Level with the end already? Then carry on past it, to the corner on the far side.
  const beside = (r.x - f.x) * ax + (r.z - f.z) * az;
  if (Math.abs(beside) > out - 5) {
    const far = Math.sign(inFront(f, { x, z })) * (f.info.depth / 2 + r.info.depth + B.FRIEND_GAP), s = Math.sign(beside);
    return { x: f.x + ax * out * s - az * far, z: f.z + az * out * s + ax * far };
  }
  const ends = [1, -1]
    .map((s) => ({ x: f.x + ax * out * s, z: f.z + az * out * s }))
    .filter((p) => Math.abs(p.x) < B.FIELD_HALF_WIDTH - 20 && !friends.some((o) => o !== r && o !== f && Math.hypot(o.x - p.x, o.z - p.z) < (o.info.width + r.info.width) * 0.35))
    .sort((p, q) => detour(r, p, x, z) - detour(r, q, x, z));
  return ends[0] ?? null;
}
/**
 * March to a point, going round friends who are standing in the way, and turn to `facing` (if given) on arrival.
 * Returns false when there is no way past, so the regiment should wait where it is.
 */
export function advanceTo(r: Reg, x: number, z: number, friends: Reg[], dt: number, pace = 1, facing?: number): boolean {
  if (facing !== undefined && Math.hypot(x - r.x, z - r.z) < B.ARRIVED) {
    turnTo(r, facing, dt);
    return true;
  }
  const standing = friends.filter((f) => isStanding(f) && !filesThrough(r, f));
  const next = wayPast(r, x, z, standing, friends);
  if (next) marchTo(r, next.x, next.z, dt, pace);
  return !!next;
}
/** How far in front of a regiment (or behind it, below 0) a point lies. */
const inFront = (f: Reg, p: { x: number; z: number }) => (p.x - f.x) * Math.sin(f.facing) + (p.z - f.z) * Math.cos(f.facing);
const sameSide = (f: Reg, p: { x: number; z: number }, q: { x: number; z: number }) => {
  const a = inFront(f, p), b = inFront(f, q), half = f.info.depth / 2;
  return (a > half && b > half) || (a < -half && b < -half);
};
const detour = (r: Reg, p: { x: number; z: number }, x: number, z: number) => Math.hypot(p.x - r.x, p.z - r.z) + Math.hypot(x - p.x, z - p.z);

/** Unlimbered guns stand well apart, so foot marching up goes straight on between them, as Longstreet's men did at Gettysburg. */
const filesThrough = (r: Reg, guns: Reg) => guns.data.type === "artillery" && guns.info.side === r.info.side && isFoot(r);

/** Friends make room for each other, and enemies meet front to front instead of sinking into one another. */
export function keepApart(regs: Reg[], dt: number) {
  const loose = (r: Reg) => r.state === "routing" || r.state === "destroyed" || r.state === "fled";
  for (let i = 0; i < regs.length; i++)
    for (let j = i + 1; j < regs.length; j++) {
      const a = regs[i], b = regs[j];
      if (loose(a) || loose(b) || (a.passage && a.passage === b.passage)) continue;
      const friends = a.info.side === b.info.side;
      if ((filesThrough(a, b) && a.marched) || (filesThrough(b, a) && b.marched)) continue;
      const gap = friends ? B.FRIEND_GAP / 2 : 0;
      if (!near(a, b, gap)) continue;
      const o = overlap(a, b);
      const deep = o.depth + gap;
      if (deep <= 0) continue;
      // Whoever is fighting, in square or serving guns holds his ground; the other gives way.
      const fixed = (r: Reg) => r.state === "square" || r.data.type === "artillery" || (friends && r.state === "engaged");
      const wa = fixed(a) ? (fixed(b) ? 0.5 : 0) : 1, wb = fixed(b) ? (fixed(a) ? 0.5 : 0) : 1;
      const most = (r: Reg) => r.speed * B.SIDESTEP * dt;
      const pa = Math.min(most(a), (deep * wa) / (wa + wb)), pb = Math.min(most(b), (deep * wb) / (wa + wb));
      a.x -= o.nx * pa;
      a.z -= o.nz * pa;
      b.x += o.nx * pb;
      b.z += o.nz * pb;
    }
}

/** The shoving match: the side that is winning steps forward and the other gives ground. */
export function pushAndGive(r: Reg, foe: Reg, dealt: number, taken: number, dt: number, line: { mayPush(r: Reg): boolean }) {
  if (!active(r) || !active(foe)) return;
  const total = dealt + taken;
  if (total <= 0) return;
  const edge = (dealt - taken) / total + (r.morale - foe.morale) / 100; // above 0 = we are winning
  if (!line.mayPush(edge > 0 ? r : foe)) return; // his neighbours haven't kept up
  const step = clamp(edge, -1, 1) * B.PUSH_SPEED * dt;
  const d = Math.hypot(foe.x - r.x, foe.z - r.z) || 1;
  const dx = ((foe.x - r.x) / d) * step, dz = ((foe.z - r.z) / d) * step;
  r.x += dx;
  r.z += dz;
  foe.x += dx;
  foe.z += dz;
}
