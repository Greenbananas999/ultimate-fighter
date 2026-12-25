/**
 * Trenches, barbed wire and shell holes.
 *
 * These belong to the army, not to the ground. A company whose data file has a `trenches` block digs in
 * wherever it fights and whoever it fights, because that is what its men did; a company without one gets
 * nothing. So a 1916 German battalion keeps its fire trench against a 2004 American rifle company, and the
 * Americans, who would have fought from vehicles and buildings, do not suddenly acquire one.
 */
import type { Company } from "../../data/companies";
import { TRENCH } from "../balance";
import type { Rng } from "../rng";
import { between } from "../rng";
import { sizeOf, withGate, type CoverLine, type FireField, type Spot } from "./ground";
import type { Holder } from "./orders";
import type { Side } from "./men";

/** Which way is forward for this side: towards the enemy. */
const ahead = (side: Side) => (side === 0 ? 1 : -1);

/** Does this army dig in as a matter of habit? */
export const digsIn = (c: Company) => !!c.trenches;
/** Is either side's war fought from trenches? Then no man's land is pitted with shell holes. */
const anyTrenches = (a: Company, b: Company) => digsIn(a) || digsIn(b);

/** One zigzag line of trench across the field, in short fire bays with a traverse between them. */
function fireTrench(x0: number, x1: number, z: number, dir: number, rng: Rng): CoverLine[] {
  const out: CoverLine[] = [];
  let x = x0, back = false;
  while (x < x1) {
    const bay = between(rng, TRENCH.BAY * 0.7, TRENCH.BAY * 1.3), at = z - (back ? dir * TRENCH.TRAVERSE : 0), next = Math.min(x1, x + bay);
    // The bay itself, then the traverse that steps the next one forward or back.
    out.push({ style: "trench", ax: x, az: at, bx: next, bz: at });
    const step = z - (back ? 0 : dir * TRENCH.TRAVERSE);
    if (next < x1) out.push({ style: "trench", ax: next, az: at, bx: next, bz: step });
    back = !back;
    x = next;
  }
  return out;
}

/** A belt of wire, with the odd gap where a patrol goes out. */
function wireBelt(x0: number, x1: number, z: number, rng: Rng): CoverLine[] {
  const whole: CoverLine = { style: "wire", ax: x0, az: z + between(rng, -2, 2), bx: x1, bz: z + between(rng, -2, 2) };
  return rng() < 0.45 ? withGate(whole, between(rng, 0.2, 0.8), TRENCH.WIRE_GAP) : [whole];
}

/**
 * Dig one side's trenches into a field that has already been laid out.
 * A defender digs across the middle of the field; an attacker's trench is the one he climbs out of, back at
 * his own forming-up line, which is why a WWI army always starts the fight in a trench.
 */
export function digTrenches(f: FireField, side: Side, c: Company, defending: boolean, rng: Rng) {
  const spec = c.trenches;
  if (!spec) return;
  const dir = ahead(side), { width } = sizeOf(f), x0 = -width - 20, x1 = width + 20;
  const front = -dir * (defending ? TRENCH.FRONT : TRENCH.FRONT * 3.6);
  const lines: CoverLine[] = [...fireTrench(x0, x1, front, dir, rng)];
  if (spec.support) {
    const back = front - dir * TRENCH.SUPPORT;
    lines.push(...fireTrench(x0, x1, back, dir, rng));
    // Communication trenches joining the two, so men can come up without crossing the open.
    for (let x = x0 + between(rng, 40, 90); x < x1 - 30; x += between(rng, 150, 230)) lines.push({ style: "trench", ax: x, az: front, bx: x + between(rng, -6, 6), bz: back });
  }
  for (let belt = 0; belt < spec.wire; belt++) lines.push(...wireBelt(x0, x1, front + dir * (TRENCH.WIRE_OUT + belt * TRENCH.WIRE_APART), rng));
  f.lines.push(...lines);
  f.version = (f.version ?? 0) + 1;
}

/** Shell holes all over the ground the two sides have been fighting across. */
export function shellHoles(f: FireField, a: Company, b: Company, rng: Rng) {
  if (!anyTrenches(a, b)) return;
  const { width, depth } = sizeOf(f), holes: NonNullable<FireField["craters"]> = [];
  const many = Math.round(TRENCH.CRATERS * (f.half ? 2.2 : 1));
  for (let k = 0; k < many; k++) {
    // Thickest in no man's land, where every attack has been shelled, thinning out towards the back.
    const z = between(rng, -1, 1) ** 3 * depth * 0.8;
    holes.push({ x: between(rng, -width, width), z, r: between(rng, ...TRENCH.CRATER_RADIUS) });
  }
  f.craters = [...(f.craters ?? []), ...holes];
}

/** Everything that a pair of armies brings to the ground they fight over. */
export function dugGround(f: FireField, companies: [Company, Company], holder: Holder, rng: Rng) {
  shellHoles(f, companies[0], companies[1], rng);
  for (const side of [0, 1] as const) digTrenches(f, side, companies[side], holder === side, rng);
}

/** A shell landing here tears a gap in any wire close by. Called for every burst, so it leaves early. */
export function cutWire(f: FireField, x: number, z: number, blast: number, rng: Rng): boolean {
  if (blast < 8) return false; // a grenade or a rifle bullet does nothing to wire
  const reach = TRENCH.WIRE_CUT_REACH;
  for (let i = 0; i < f.lines.length; i++) {
    const l = f.lines[i];
    if (l.style !== "wire") continue;
    const len = Math.hypot(l.bx - l.ax, l.bz - l.az) || 1, t = Math.max(0, Math.min(1, ((x - l.ax) * (l.bx - l.ax) + (z - l.az) * (l.bz - l.az)) / (len * len)));
    const px = l.ax + (l.bx - l.ax) * t, pz = l.az + (l.bz - l.az) * t;
    if (Math.hypot(px - x, pz - z) > reach || rng() > TRENCH.WIRE_CUT_CHANCE) continue;
    const along = Math.hypot(px - l.ax, pz - l.az), [p, q] = withGate(l, along / len, TRENCH.WIRE_GAP);
    f.lines.splice(i, 1, ...(along > TRENCH.WIRE_GAP / 2 + 0.5 ? [p] : []), ...(len - along > TRENCH.WIRE_GAP / 2 + 0.5 ? [q] : []));
    f.version = (f.version ?? 0) + 1;
    return true;
  }
  return false;
}

/** The nearest shell hole a pinned man can crawl into, if there is one close enough. */
export function nearestCrater(f: FireField, from: Spot): Spot | null {
  let best: Spot | null = null, least = TRENCH.CRATER_REACH;
  for (const c of f.craters ?? []) {
    const d = Math.hypot(c.x - from.x, c.z - from.z);
    if (d < least && d > 1.5) [least, best] = [d, { x: c.x, z: c.z }];
  }
  return best;
}
