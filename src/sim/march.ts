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

/** Turn towards a heading, no faster than the men on the outer wing can cover the ground. Returns how far they went. */
export function turnTo(r: Reg, heading: number, dt: number, pace = 1): number {
  const diff = angleDiff(heading, r.facing);
  if (Math.abs(diff) > B.ABOUT_FACE_ANGLE) {
    // Nobody wheels a whole regiment to face backwards: every man turns round where he stands.
    r.aboutFace += dt;
    if (r.aboutFace >= B.ABOUT_FACE_SECONDS) {
      r.facing = angleDiff(r.facing + Math.PI, 0);
      r.aboutFace = 0;
    }
    return 0;
  }
  r.aboutFace = 0;
  const wing = r.speed * pace * B.WHEEL_SPEED * (isLoose(r) ? B.LOOSE_TURN : 1);
  const rate = Math.min(B.MAX_TURN_RATE, wing / (r.info.width / 2));
  const turn = clamp(diff, -rate * dt, rate * dt);
  r.facing = angleDiff(r.facing + turn, 0);
  return Math.abs(turn) * (r.info.width / 2); // how far the men on the wings had to go
}

/**
 * March towards a point. A turning regiment curves forward (a "moving wheel" in the drill books):
 * the centre keeps its pace, the outer end jogs and the inner end takes half steps.
 */
export function marchTo(r: Reg, x: number, z: number, dt: number, pace = 1) {
  const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
  if (d < 0.01) return;
  const way = Math.atan2(dx, dz);
  const swing = turnTo(r, way, dt, pace / 3);
  const off = angleDiff(way, r.facing);
  // Ranks can drift a little sideways as they march, but only so far.
  const go = r.facing + clamp(off, -B.OBLIQUE_ANGLE, B.OBLIQUE_ANGLE);
  const most = r.speed * pace * dt;
  const step = Math.min(d, most, Math.max(0, most * B.WHEEL_SPEED - swing)) * Math.max(0, Math.cos(off));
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
    const across = Math.abs(fx * uz - fz * ux);
    if (across < reach(f, uz, -ux) + r.info.width * 0.3) {
      first = f;
      firstAlong = along;
    }
  }
  if (!first) return { x, z };
  const f = first, ax = Math.cos(f.facing), az = -Math.sin(f.facing);
  const out = f.info.width / 2 + r.info.width / 2 + B.FRIEND_GAP;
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
  const standing = friends.filter((f) => f.state !== "moving" && f.state !== "charging");
  const next = wayPast(r, x, z, standing, friends);
  if (next) marchTo(r, next.x, next.z, dt, pace);
  return !!next;
}
const detour = (r: Reg, p: { x: number; z: number }, x: number, z: number) => Math.hypot(p.x - r.x, p.z - r.z) + Math.hypot(x - p.x, z - p.z);

/** How a regiment should pace itself to stay level with its neighbours in the battle line (1 = normal). */
export function dressing(r: Reg, friends: Reg[]): number {
  const s = Math.sin(r.facing), c = Math.cos(r.facing);
  let sum = 0, n = 0;
  for (const f of friends) {
    if (f === r || !isFoot(f) || (f.state !== "moving" && f.state !== "charging")) continue;
    const dx = f.x - r.x, dz = f.z - r.z;
    if (Math.abs(dx * c - dz * s) > B.DRESS_WIDTH || Math.cos(f.facing - r.facing) < 0.7) continue;
    const ahead = dx * s + dz * c;
    if (Math.abs(ahead) > B.DRESS_DEPTH) continue;
    sum += ahead;
    n++;
  }
  return n ? clamp(1 + (sum / n) * 0.05, B.DRESS_SLOWEST, 1) : 1;
}

/** Friends make room for each other, and enemies meet front to front instead of sinking into one another. */
export function keepApart(regs: Reg[], dt: number) {
  const loose = (r: Reg) => r.state === "routing" || r.state === "destroyed" || r.state === "fled";
  for (let i = 0; i < regs.length; i++)
    for (let j = i + 1; j < regs.length; j++) {
      const a = regs[i], b = regs[j];
      if (loose(a) || loose(b)) continue;
      const friends = a.info.side === b.info.side;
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
export function pushAndGive(r: Reg, foe: Reg, dealt: number, taken: number, dt: number) {
  if (!active(r) || !active(foe) || r.info.depth <= 0) return;
  const total = dealt + taken;
  if (total <= 0) return;
  const edge = (dealt - taken) / total + (r.morale - foe.morale) / 100; // above 0 = we are winning
  const step = clamp(edge, -1, 1) * B.PUSH_SPEED * dt;
  const d = Math.hypot(foe.x - r.x, foe.z - r.z) || 1;
  const dx = ((foe.x - r.x) / d) * step, dz = ((foe.z - r.z) / d) * step;
  r.x += dx;
  r.z += dz;
  foe.x += dx;
  foe.z += dz;
}
