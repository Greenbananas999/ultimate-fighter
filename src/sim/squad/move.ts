/** Getting about: nobody turns, starts or stops in an instant, and nobody walks through anybody else. */
import { SQUAD as S, spreadOut, TACTICS as T } from "../balance";
import { offLine, type Spot } from "../cover/ground";
import { gap, type Fight, type Man } from "./man";

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** How quickly he picks up speed and loses it (a share of the difference, per second). */
const GRIP = 6;
/** The nearest his middle comes to a piece of cover (metres from its edge). */
const CLEAR = 0.35;

export function turnTo(m: Man, at: Spot, dt: number, hurry = 1) {
  const off = wrap(Math.atan2(at.x - m.x, at.z - m.z) - m.yaw), most = S.TURN * hurry * dt;
  m.yaw = wrap(m.yaw + Math.max(-most, Math.min(most, off)));
}
/** A spot `d` metres behind `m`, seen from `from`. */
export function away(from: Spot, m: Spot, d: number): Spot {
  const n = gap(from, m) || 1;
  return { x: m.x + ((m.x - from.x) / n) * d, z: m.z + ((m.z - from.z) / n) * d };
}

/** Move towards a spot and stop there. */
export function arrive(_f: Fight, m: Man, to: Spot, speed: number, dt: number) {
  const d = gap(m, to), v = Math.min(speed, d * 3.5), wx = d > 0.02 ? ((to.x - m.x) / d) * v : 0, wz = d > 0.02 ? ((to.z - m.z) / d) * v : 0, k = Math.min(1, GRIP * dt);
  m.vx += (wx - m.vx) * k;
  m.vz += (wz - m.vz) * k;
}
/** The same for a longer way, going round cover and round men who are busy. True once he is there. */
export function goTo(f: Fight, m: Man, to: Spot, speed: number, dt: number, near = 0.25): boolean {
  const d = gap(m, to);
  if (d < near) {
    arrive(f, m, to, speed, dt);
    return true;
  }
  let dx = (to.x - m.x) / d, dz = (to.z - m.z) / d;
  const things = [...f.pieces.map((p) => ({ x: p.x, z: p.z, r: p.r + CLEAR, house: p.use === "house" })), ...f.men.filter((o) => o !== m && o.state === "fighting" && gap(o, to) > 0.8).map((o) => ({ x: o.x, z: o.z, r: 0.8, house: false }))];
  let first: (typeof things)[number] | null = null;
  for (const p of things) if (gap(p, m) < Math.min(d, 6) && offLine(p, m, to) < p.r && (!first || gap(p, m) < gap(first, m))) first = p;
  if (first) {
    // (Round a house he goes on the side towards the middle: the other may be past the edge of the ground.)
    const side = first.house ? (dx * first.z > 0 ? 1 : -1) : dx * (first.z - m.z) - dz * (first.x - m.x) > 0 ? 1 : -1, cx = first.x + dz * side * (first.r + 0.15) - m.x, cz = first.z - dx * side * (first.r + 0.15) - m.z, n = Math.hypot(cx, cz);
    if (n > 0.05) [dx, dz] = [cx / n, cz / n];
  }
  // (He looks where he runs.)
  if (m.pose === "run") turnTo(m, { x: m.x + dx, z: m.z + dz }, dt, 1.6);
  const k = Math.min(1, GRIP * dt), v = Math.min(speed, d * 3.5 + 0.6);
  m.vx += (dx * v - m.vx) * k;
  m.vz += (dz * v - m.vz) * k;
  return false;
}

/** Everybody takes his step. Then men who are too close to each other, to cover or to the edge of the ground are moved apart. */
export function settle(f: Fight, dt: number) {
  const about = f.men.filter((m) => m.state === "fighting");
  for (const m of about) {
    m.x += m.vx * dt;
    m.z += m.vz * dt;
  }
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < about.length; i++) for (let j = i + 1; j < about.length; j++) {
    const a = about[i], b = about[j], d = gap(a, b) || 0.01, mates = a.behind && a.behind === b.behind, room = mates ? 0.85 : a.group && a.group === b.group ? T.ROOM : a.team === b.team ? S.ROOM_FRIEND : S.ROOM_FOE;
    if (d >= room) continue;
    const push = Math.min((room - d) / 2, 2.2 * dt), ux = d > 0.02 ? (a.x - b.x) / d : 1, uz = d > 0.02 ? (a.z - b.z) / d : 0;
    a.x += ux * push; a.z += uz * push;
    b.x -= ux * push; b.z -= uz * push;
  }
  // (Nobody stands on the fallen.)
  const fallen = f.men.filter((m) => m.state === "down");
  for (const m of about) {
    for (const b of fallen) {
      const d = gap(m, b) || 0.01, push = Math.min(S.ROOM_FALLEN - d, 1.6 * dt);
      if (push > 0) { m.x += ((m.x - b.x) / d) * push; m.z += ((m.z - b.z) / d) * push; }
    }
    for (const p of f.pieces) {
      const d = gap(m, p) || 0.01, room = p.r + CLEAR;
      if (d < room) { m.x = p.x + ((m.x - p.x) / d) * room; m.z = p.z + ((m.z - p.z) / d) * room; }
    }
    const wide = S.HALF_WIDTH * spreadOut(f.half * 2);
    m.z = Math.max(-wide, Math.min(wide, m.z));
    const far = f.half + S.BEHIND_START;
    if (m.state === "fighting") m.x = Math.max(-far, Math.min(far, m.x));
  }
}
