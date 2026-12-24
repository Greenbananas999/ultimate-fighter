/**
 * Turns a survey (what history says, in latitude and longitude) into a battlefield the game can load.
 * Steps: fetch the real heights, turn everything to face the blue army, shrink it to the game's field,
 * move rivers onto the valley floor and hill names onto the summits, and note anything that doesn't add up.
 */
import { BattlefieldSchema, depthOf, scaleOf, type Battlefield, type Survey } from "../src/data/mapSchema";
import { FIELD_HALF_DEPTH as HALF_D, FIELD_HALF_WIDTH as HALF_W } from "../src/sim/balance";
import { closest, heightAt, type Feature, type Field, type River } from "../src/sim/field";
import { ELEVATION_SOURCE, loadHeights, type HeightAt } from "./elevation";

/** Height grid: one number every STEP metres of field, reaching past the field so the scenery around it is real too. */
const STEP = 25, COLS = 81, ROWS = 65;
/** Ground up to GENTLE metres above the lowest part of the field keeps its shape. Anything higher is squashed, and never passes TALLEST. */
const GENTLE = 30, TALLEST = 48;
const squash = (h: number) => (h <= GENTLE ? h : GENTLE + (TALLEST - GENTLE) * (1 - Math.exp((GENTLE - h) / (TALLEST - GENTLE))));
/** How far (field metres) a river or summit may be moved to match the measured land. */
const RIVER_NUDGE = 60, PEAK_NUDGE = 45;
/** Past the field by this much is "off the map". */
const EDGE = 40;

type P = [number, number];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
const M_PER_DEG = 111_320;

/** Between the globe and the field. Blue looks towards +z, and his right hand is -x (see plan.ts). */
export function projection(s: Survey) {
  const scale = scaleOf(s), a = (s.facing * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
  const perLon = M_PER_DEG * Math.cos((s.center[0] * Math.PI) / 180);
  return {
    scale,
    toField([lat, lon]: P): P {
      const north = (lat - s.center[0]) * M_PER_DEG, east = (((lon - s.center[1] + 540) % 360) - 180) * perLon;
      const forward = east * sin + north * cos, right = east * cos - north * sin;
      return [-right / scale, forward / scale];
    },
    toGlobe([x, z]: P): P {
      const forward = z * scale, right = -x * scale;
      return [s.center[0] + (forward * cos - right * sin) / M_PER_DEG, s.center[1] + (forward * sin + right * cos) / perLon];
    },
  };
}
const inside = ([x, z]: P, extra = EDGE) => Math.abs(x) <= HALF_W + extra && Math.abs(z) <= HALF_D + extra;

/** Mistakes in a survey that a correction could fix, in words the AI (or a person) can act on. */
export function surveyProblems(s: Survey): string[] {
  const { toField, scale } = projection(s), out: string[] = [];
  const where = (p: P) => {
    const [x, z] = toField(p);
    return `${Math.round(Math.abs(x) * scale)} m to blue's ${x > 0 ? "left" : "right"} and ${Math.round(Math.abs(z) * scale)} m ${z > 0 ? "in front of" : "behind"} the centre`;
  };
  const size = `The field is ${Math.round(s.metres)} m along the front and ${Math.round(depthOf(s))} m deep`;
  const spots = [...s.hills, ...s.woods, ...s.marshes, ...s.villages];
  for (const f of spots) {
    const [x, z] = toField(f.at), r = f.radius / scale;
    if (Math.abs(x) - r > HALF_W || Math.abs(z) - r > HALF_D) out.push(`"${f.name}" is off the field: ${where(f.at)}. ${size}. Check its position, the centre and the facing, or remove it.`);
  }
  for (const l of [...s.rivers, ...s.shores, ...s.roads, ...s.walls])
    if (!crosses(l.course.map(toField))) out.push(`"${l.name}" never crosses the field. ${size}. Its first point is ${where(l.course[0])}. Fix it or remove it.`);
  return out;
}
/** Does any part of this path come onto the field? */
const crosses = (path: P[]) => dense(path, 20).some((p) => inside(p, 0));
/** The same path with a point at least every `gap` metres. */
function dense(path: P[], gap: number): P[] {
  const out: P[] = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / gap));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

export async function buildBattlefield(s: Survey, load = loadHeights): Promise<Battlefield> {
  const { toField, toGlobe, scale } = projection(s);
  const checks: string[] = [], features: Feature[] = [], field: Field = { name: s.name, features };
  const reachX = ((COLS - 1) / 2) * STEP + STEP, reachZ = ((ROWS - 1) / 2) * STEP + STEP;

  // ── The land ──
  let ground: HeightAt | null = null, tall = 1;
  if (s.landscape === "measured") {
    const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as P[]).map(([i, j]) => toGlobe([i * reachX, j * reachZ]));
    ground = await load(corners, (STEP * scale) / 2);
  }
  /** Real metres above sea level at a spot on the field. */
  const metresAt = (x: number, z: number) => ground!(...toGlobe([clamp(x, -reachX, reachX), clamp(z, -reachZ, reachZ)]));
  if (ground) {
    const heights: number[] = [], third = STEP / 3;
    for (let j = 0; j < ROWS; j++)
      for (let i = 0; i < COLS; i++) {
        const x = (i - (COLS - 1) / 2) * STEP, z = (j - (ROWS - 1) / 2) * STEP;
        let sum = 0; // the average of a small patch, so one odd reading doesn't make a spike
        for (const p of [-third, 0, third]) for (const q of [-third, 0, third]) sum += metresAt(x + p, z + q);
        heights.push(sum / 9);
      }
    const onField = heights.filter((_, k) => inside([((k % COLS) - (COLS - 1) / 2) * STEP, (Math.floor(k / COLS) - (ROWS - 1) / 2) * STEP], 0)).sort((a, b) => a - b);
    const low = onField[Math.floor(onField.length * 0.05)], most = onField[Math.floor(onField.length * 0.9)], high = onField.at(-1)!;
    // Nine tenths of the field sets the scale, so one mountain at the edge doesn't flatten everything else.
    tall = Math.min(1, GENTLE / Math.max(1, most - low));
    field.relief = { step: STEP, cols: COLS, rows: ROWS, heights: heights.map((h) => Math.max(-8, squash((h - low) * tall))) };
    checks.push(`Measured heights inside the field differ by ${Math.round(high - low)} m from low to high ground.`);
  } else {
    const top = Math.max(1, ...s.hills.map((h) => h.rise));
    tall = Math.min(1, GENTLE / top);
    checks.push("The hills are drawn from written descriptions, not measured, because the land has changed too much.");
  }

  // ── Water first, because it changes the land around it ──
  for (const r of s.rivers) {
    const path = r.course.map(toField);
    if (!crosses(path)) continue;
    const river = riverOf(path, r.name, Math.max(9, r.width / scale));
    if (field.relief) {
      const moved = settle(river, metresAt, tall);
      if (moved > 40) checks.push(`${r.name}: parts of the described course were up to ${Math.round(moved * scale)} m from the valley floor, so they were moved into it.`);
    }
    const along = (p: P) => distanceAlong(river.course!, toField(p));
    river.fords = r.fords.filter((p) => inside(toField(p))).map(along);
    const bridges = r.bridges.filter((p) => inside(toField(p))).map(along);
    if (bridges.length) river.bridges = bridges;
    features.push(river);
  }
  for (const b of s.shores) {
    const path = b.course.map(toField);
    if (!crosses(path)) continue;
    features.push({ ...riverOf(path, b.name, 60), wet: b.water === "right" ? 1 : -1 });
  }
  if (field.relief) for (const f of features) if (f.kind === "river") carve(field, f);

  // ── Named places ──
  for (const h of s.hills) {
    let [x, z] = toField(h.at);
    const r = clamp(h.radius / scale, 25, 400);
    if (Math.abs(x) - r > HALF_W || Math.abs(z) - r > HALF_D) { checks.push(`${h.name} is outside the field and was left out.`); continue; }
    if (!field.relief) {
      features.push({ kind: "hill", name: h.name, x: r1(x), z: r1(z), r: r1(Math.max(60, r)), h: r1(h.rise * tall) });
      continue;
    }
    [x, z] = summit(field, x, z, Math.min(PEAK_NUDGE, Math.max(20, r)));
    const ring = Math.max(50, r), rise = heightAt(field, x, z) - around((a, b) => heightAt(field, a, b), x, z, ring);
    const real = metresAt(x, z) - around(metresAt, x, z, ring);
    checks.push(real >= Math.min(3, h.rise / 3) ? `${h.name}: measured about ${Math.round(real)} m above the land around it.` : `${h.name}: hardly stands out in the measured heights (sources suggested ${Math.round(h.rise)} m), so its position may be off.`);
    features.push({ kind: "hill", name: h.name, x: r1(x), z: r1(z), r: r1(r), h: r1(Math.max(0, rise)) });
  }
  const circles = (list: Survey["woods"], kind: "wood" | "marsh" | "village", least: number) => {
    for (const w of list) {
      const [x, z] = toField(w.at), r = clamp(w.radius / scale, least, 330);
      if (Math.abs(x) - r > HALF_W || Math.abs(z) - r > HALF_D) checks.push(`${w.name} is outside the field and was left out.`);
      else features.push({ kind, name: w.name, x: r1(x), z: r1(z), r: r1(r) });
    }
  };
  circles(s.woods, "wood", 18);
  circles(s.marshes, "marsh", 18);
  circles(s.villages, "village", 24);

  const paths = <T extends { course: P[] }>(list: T[]) => list.map((l) => ({ l, points: l.course.map(toField) })).filter((p) => crosses(p.points)).map(({ l, points }) => ({ l, points: points.map((p): P => [r1(p[0]), r1(p[1])]) }));
  const roads = paths(s.roads).map(({ l, points }) => ({ name: l.name, points }));
  if (roads.length) field.roads = roads;
  const walls = paths(s.walls).map(({ l, points }) => ({ name: l.name, style: l.style, points }));
  if (field.relief) field.relief.heights = field.relief.heights.map(r1);

  const sources = ground && !s.sources.includes(ELEVATION_SOURCE) ? [...s.sources, ELEVATION_SOURCE] : s.sources;
  return BattlefieldSchema.parse({
    id: s.id, name: s.name, scale: Math.round(scale * 100) / 100, heightScale: Math.round(tall * 100) / 100, checks, field, walls, ...(s.sky ? { sky: s.sky } : {}), survey: { ...s, sources },
  });
}

// ── Rivers and shores ───────────────────────────────────────────────────

/** Turn a rough path into a river with rounded bends, carried on into the distance where it reaches the edge of the field. */
function riverOf(path: P[], name: string, width: number): River {
  const off = ([x, z]: P) => Math.abs(x) > HALF_W - EDGE * 2 || Math.abs(z) > HALF_D - EDGE * 2;
  const onward = (from: P, to: P): P => { const k = 1400 / (Math.hypot(to[0] - from[0], to[1] - from[1]) || 1); return [to[0] + (to[0] - from[0]) * k, to[1] + (to[1] - from[1]) * k]; };
  let c = path.filter((p, i) => !i || Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) > 1);
  for (let round = 0; round < 2; round++) c = [c[0], ...c.slice(1).flatMap((b, i): P[] => { const a = c[i]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), c.at(-1)!];
  c = evenly(c, 25);
  if (off(c[0])) c.unshift(onward(c[Math.min(3, c.length - 1)], c[0]));
  if (off(c.at(-1)!)) c.push(onward(c.at(-Math.min(4, c.length))!, c.at(-1)!));
  const on = c.filter((p) => inside(p, 0)), wide = (k: 0 | 1) => Math.max(...on.map((p) => p[k])) - Math.min(...on.map((p) => p[k]));
  const across = !on.length || wide(0) / HALF_W >= wide(1) / HALF_D;
  const at = on.length ? on.reduce((t, p) => t + p[across ? 1 : 0], 0) / on.length : 0;
  return { kind: "river", name, run: across ? "across" : "along", at: r1(at), bend: 0, phase: 0, width: r1(width), fords: [], course: c.map(tidy) };
}
/** How far along a path its closest point to `p` is. */
function distanceAlong(c: P[], p: P): number {
  const at = closest(c, ...p), long = (i: number) => Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]);
  let sum = long(at.piece) * at.t;
  for (let i = 1; i < at.piece; i++) sum += long(i);
  return r1(sum);
}
const tidy = (p: P): P => [r1(p[0]), r1(p[1])];
/** Points spaced evenly along a path. */
function evenly(path: P[], gap: number): P[] {
  const out: P[] = [path[0]];
  for (const p of dense(path, 2)) if (Math.hypot(p[0] - out.at(-1)![0], p[1] - out.at(-1)![1]) >= gap) out.push(p);
  if (out.length > 1 && Math.hypot(path.at(-1)![0] - out.at(-1)![0], path.at(-1)![1] - out.at(-1)![1]) < gap / 2) out.pop();
  return [...out, path.at(-1)!];
}

/**
 * Slide each point of a river sideways to the lowest ground nearby, without letting neighbours jump apart.
 * Tries every sideways step for every point and keeps the cheapest whole course. Returns the biggest move.
 */
function settle(r: River, metresAt: (x: number, z: number) => number, tall: number): number {
  const c = r.course!, steps: number[] = [];
  for (let d = -RIVER_NUDGE; d <= RIVER_NUDGE; d += 5) steps.push(d);
  // Sideways, from the general direction over a few points so tight bends don't tangle.
  const side = c.map((_, i): P => { const a = c[Math.max(0, i - 2)], b = c[Math.min(c.length - 1, i + 2)], k = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / k, (b[0] - a[0]) / k]; });
  const from: number[][] = [];
  let cost: number[] = [];
  c.forEach(([x, z], i) => {
    const here = steps.map((d) => metresAt(x + side[i][0] * d, z + side[i][1] * d) * tall * 6 + Math.abs(d) * 0.15);
    from.push(steps.map(() => 0));
    cost = !i ? here : here.map((h, j) => {
      let best = Infinity;
      steps.forEach((e, k) => {
        const total = cost[k] + (steps[j] - e) ** 2 * 0.02;
        if (total < best) [best, from[i][j]] = [total, k];
      });
      return h + best;
    });
  });
  let j = cost.indexOf(Math.min(...cost)), most = 0;
  for (let i = c.length - 1; i >= 0; i--) {
    if (inside(c[i], 0)) most = Math.max(most, Math.abs(steps[j]));
    c[i] = tidy([c[i][0] + side[i][0] * steps[j], c[i][1] + side[i][1] * steps[j]]);
    j = from[i][j];
  }
  return most;
}

/** Level the land under water and slope the banks down to it, so rivers never run over a rise. */
function carve(f: Field, r: River) {
  const g = f.relief!, c = r.course!, before = c.map((p) => heightAt(f, ...p));
  if (r.wet) {
    // The sea is flat: take the usual height of the shoreline. The river's "at" keeps it for drawing.
    const shore = before.filter((_, i) => inside(c[i], 300)).sort((a, b) => a - b);
    r.at = r1(shore[Math.floor(shore.length * 0.3)] ?? 0);
  }
  const bed = before.map((_, i) => { const near = before.slice(Math.max(0, i - 2), i + 3); return near.reduce((t, v) => t + v, 0) / near.length; });
  const flat = r.width / 2 + 14, bank = 45;
  g.heights = g.heights.map((h, k) => {
    const x = ((k % g.cols) - (g.cols - 1) / 2) * g.step, z = (Math.floor(k / g.cols) - (g.rows - 1) / 2) * g.step;
    const p = closest(c, x, z);
    if (r.wet) return p.hand === r.wet ? r.at : p.off < bank ? Math.max(r.at, r.at + (h - r.at) * (p.off / bank)) : Math.max(h, r.at);
    if (p.off > flat + bank) return h;
    const level = bed[p.piece - 1] + (bed[p.piece] - bed[p.piece - 1]) * p.t;
    return p.off <= flat ? level : level + (h - level) * ((p.off - flat) / bank);
  });
}

// ── Hills ───────────────────────────────────────────────────────────────

/** The highest ground close to where the hill is said to be. */
function summit(f: Field, x: number, z: number, reach: number): P {
  let best: P = [x, z];
  for (let dx = -reach; dx <= reach; dx += 5)
    for (let dz = -reach; dz <= reach; dz += 5)
      if (Math.hypot(dx, dz) <= reach && inside([x + dx, z + dz], 0) && heightAt(f, x + dx, z + dz) > heightAt(f, ...best) + 0.05) best = [x + dx, z + dz];
  return best;
}
/** Typical height in a ring around a spot: the lower half of it, so a ridge still counts as high ground. */
function around(at: (x: number, z: number) => number, x: number, z: number, r: number): number {
  const ring = Array.from({ length: 24 }, (_, k) => at(x + Math.cos((k * Math.PI) / 12) * r * 1.3, z + Math.sin((k * Math.PI) / 12) * r * 1.3)).sort((a, b) => a - b);
  return ring.slice(0, 12).reduce((t, v) => t + v, 0) / 12;
}
