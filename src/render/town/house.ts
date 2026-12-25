/** One house: walls, door and window frames, shutters, a wooden frame if it has one, floor, ceiling and roof. */
import * as THREE from "three";
import { noise3 } from "../arena/noise";
import { seeded } from "../battleWorld";
import { SIDES, sideLength, sideOut, type House, type Opening, type TownId } from "../../sim/town/plan";
import { choice, HEAD, lookOf, SILL, THICK, type Look, type Skin } from "./look";
import type { P3, Piles } from "./pile";
import { buildRoof } from "./roof";
import { buildWall } from "./walls";

const wood = (tint: string): Skin => ({ pic: "planks", tile: 1.5, tint });

export function buildHouse(piles: Piles, id: TownId, h: House): void {
  const look = lookOf(id, h), rand = seeded(h.seed + 5), outside = choice(h, look.outside), inside = choice(h, look.inside, 1), paint = wood(choice(h, look.paint, 2)), beam = wood(look.timber);
  const frame = new THREE.Matrix4().makeRotationY(h.turn).setPosition(h.x, 0, h.z), tall = look.pitch ? (z: number) => look.high + (h.deep / 2 - Math.abs(z)) * look.pitch : undefined;
  // The end walls of a roofed house run up to a point under the ridge.
  const down = h.ruin > 0.3 && look.high > 4 ? knocked(h, look) : null;
  h.sides.forEach((openings, i) => {
    const { n, t } = SIDES[i], out = sideOut(h, i), long = sideLength(h, i), ends = i % 2 === 1;
    piles.at.makeBasis(new THREE.Vector3(t.x, 0, t.z), new THREE.Vector3(0, 1, 0), new THREE.Vector3(n.x, 0, n.z)).setPosition(n.x * out, 0, n.z * out).premultiply(frame);
    const reach = long / 2 + (ends ? -THICK / 2 : THICK / 2), upper = look.high > 4 ? upstairs(long, h.seed + i) : [];
    buildWall(piles, { from: -reach, to: reach, high: look.high, openings, upper, outside, inside, core: look.core, wavy: look.framed ? 0.035 : 0.015, seed: (h.seed % 97) + i * 11, top: down?.(i), peak: ends && h.ruin < 0.5 ? tall : undefined });
    if (look.foot[1] && h.kind === "house") foot(piles, look, openings, reach);
    if (look.framed) timbers(piles, beam, openings, reach, look.high, tall && ends ? tall : undefined, rand);
    for (const o of openings) if (o.kind === "door" || o.kind === "window") fittings(piles, o, beam, paint, h, rand);
    if (look.high > 4) for (const u of upper) if (!down || down(i)(u) > 5) sill(piles, beam, u, 3.55, 1);
  });
  if (h.inner) {
    piles.at.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(h.inner.x, 0, 0).premultiply(frame);
    const reach = h.deep / 2 - THICK / 2;
    buildWall(piles, { from: -reach, to: reach, high: look.ceiling || look.high, openings: [h.inner.door], outside: inside, inside, core: look.core, wavy: 0.02, seed: h.seed % 89 });
    fittings(piles, h.inner.door, beam, null, h, rand);
  }
  piles.at.copy(frame);
  floors(piles, look, h, beam);
  buildRoof(piles, look, h, beam, (x, side) => !down || down(side > 0 ? 0 : 2)(x * side) > look.high - 0.2);
  piles.at.identity();
}

/** Where the windows of the upper floor are. */
const upstairs = (long: number, seed: number) => {
  const n = Math.max(1, Math.round((long - 1) / 2.6));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * (long - 0.6)).filter((_, i) => (seed + i) % 5 !== 0);
};

/** How far down each wall of a shelled house has come. The ground floor always stands, because the fight counts on it. */
function knocked(h: House, look: Look): (side: number) => (x: number) => number {
  const deep = 3.4 + (1 - h.ruin) * 3.2, a = h.seed * 0.011;
  return (side) => (x) => Math.max(2.75, Math.min(look.high + 0.2, deep + noise3(x * 0.055 + a, side * 0.31, a, 0) * 2.6 + noise3(x * 0.3, side, a, 1) * 0.5));
}

/** The strip of stone along the foot of the wall. */
function foot(piles: Piles, { foot: [skin, high] }: Look, openings: Opening[], reach: number) {
  let at = -reach - 0.03;
  const stretch = (to: number) => {
    const long = to - at, n = Math.max(1, Math.ceil(long / 0.7)), z = THICK / 2 + 0.045;
    for (let i = 0; i < n; i++) {
      const x0 = at + (long * i) / n, x1 = at + (long * (i + 1)) / n, on = (x: number, y: number): [number, number] => [x / skin.tile, y / skin.tile];
      piles.face(skin, [[x0, 0, z], [x1, 0, z], [x1, high, z], [x0, high, z]], [on(x0, 0), on(x1, 0), on(x1, high), on(x0, high)], [0.7, 0.7, 1, 1]);
      piles.face(skin, [[x0, high, z], [x1, high, z], [x1, high + 0.03, z - 0.06], [x0, high + 0.03, z - 0.06]], [on(x0, high), on(x1, high), on(x1, high + 0.08), on(x0, high + 0.08)]);
    }
  };
  for (const o of [...openings].sort((p, q) => p.at - q.at)) {
    if (o.kind !== "door" && o.kind !== "gap") continue;
    stretch(o.at - o.wide / 2);
    at = o.at + o.wide / 2;
  }
  stretch(reach + 0.03);
}

/** The oak frame of a half-timbered house, standing a little proud of the plaster. */
function timbers(piles: Piles, beam: Skin, openings: Opening[], reach: number, high: number, peak: ((x: number) => number) | undefined, rand: () => number) {
  const z = THICK / 2 + 0.02, post = (x: number, y0: number, y1: number, w = 0.17) => piles.box(beam, [x, (y0 + y1) / 2, z], [w, y1 - y0, 0.09], [0, 0, (rand() - 0.5) * 0.015], 0.85 + rand() * 0.3, true);
  const rail = (y: number, x0: number, x1: number) => piles.box(beam, [(x0 + x1) / 2, y, z], [x1 - x0, 0.17, 0.1], [0, 0, 0], 0.85 + rand() * 0.3, true);
  rail(high - 0.09, -reach, reach);
  // The middle rail and the sill beam stop at doors, the middle rail at windows as well.
  const holes = openings.map((o) => [o.at - o.wide / 2 - 0.08, o.at + o.wide / 2 + 0.08, o.kind] as const).sort((a, b) => a[0] - b[0]);
  for (const [y, all] of [[0.57, false], [1.52, true]] as const) {
    let at = -reach;
    for (const [a, b, kind] of holes) {
      if (!all && kind !== "door") continue;
      if (a - at > 0.2) rail(y, at, a);
      at = b;
    }
    if (reach - at > 0.2) rail(y, at, reach);
  }
  const posts = [-reach + 0.08, reach - 0.08, ...holes.flatMap(([a, b]) => [a, b])];
  for (const x of posts) post(x, 0.5, high - 0.15);
  // Upright and slanting timbers fill the wide spaces.
  const line = [...posts].sort((a, b) => a - b);
  for (let i = 1; i < line.length; i++) {
    const wide = line[i] - line[i - 1];
    if (wide < 1.3 || holes.some(([a, b]) => Math.abs((a + b) / 2 - (line[i] + line[i - 1]) / 2) < 0.2)) continue;
    const x = (line[i] + line[i - 1]) / 2, span = wide / 2 - 0.1;
    post(x, 0.6, high - 0.15, 0.14);
    for (const s of [-1, 1]) piles.box(beam, [x + s * span * 0.52, 1.03, z - 0.015], [Math.hypot(span, 0.85), 0.13, 0.08], [0, 0, s * Math.atan2(0.85, span) * (rand() < 0.5 ? 1 : 1)], 0.95, true);
  }
  if (peak) {
    for (const x of [-reach * 0.5, 0, reach * 0.5]) post(x, high, peak(x) - 0.2, 0.14);
    rail(high + 0.75, -reach + 0.75 / 1.05 + 0.1, reach - 0.75 / 1.05 - 0.1);
  }
}

const sill = (piles: Piles, beam: Skin, x: number, y: number, wide: number) => piles.box(beam, [x, y - 0.03, THICK / 2 + 0.04], [wide + 0.16, 0.07, 0.16], [0, 0, 0], 1.05, true);

/** Frames, a door standing open, shutters folded back. */
function fittings(piles: Piles, o: Opening, beam: Skin, paint: Skin | null, h: House, rand: () => number) {
  const w = o.wide / 2, foot = o.kind === "door" ? 0 : SILL, z = 0;
  for (const s of [-1, 1]) piles.box(beam, [o.at + s * (w - 0.035), (foot + HEAD) / 2, z], [0.07, HEAD - foot, THICK + 0.05], [0, 0, 0], 0.95, true);
  piles.box(beam, [o.at, HEAD + 0.02, z], [o.wide + 0.3, 0.17, THICK + 0.07], [0, 0, 0], 0.9, true);
  if (o.kind === "window") {
    sill(piles, beam, o.at, SILL, o.wide);
    if (!paint || h.ruin > 0.8) return;
    for (const s of [-1, 1]) {
      if (h.ruin > 0.3 && rand() < 0.45) continue; // blown off
      const open = 0.06 + rand() * 0.24, hang = h.ruin > 0.3 ? (rand() - 0.5) * 0.3 : 0;
      leaf(piles, paint, beam, o.at + s * w, s, open, w * 0.96, SILL + 0.03, HEAD - 0.03, hang);
    }
  } else if (paint && h.ruin < 0.7 && o.wide < 1.5) leaf(piles, paint, beam, o.at + (h.seed % 2 ? w : -w), h.seed % 2 ? 1 : -1, 0.03 + rand() * 0.09, o.wide * 0.95, 0.04, HEAD - 0.04, 0);
  else if (paint && o.wide >= 1.5) for (const s of [-1, 1]) leaf(piles, paint, beam, o.at + s * w, s, 0.03 + rand() * 0.1, w * 0.96, 0.05, HEAD - 0.04, 0);
}

/** A leaf of upright boards, hinged at `x` and folded back almost flat against the outside of the wall, where a man may be standing (`open` = how far it stands off, in radians). */
function leaf(piles: Piles, paint: Skin, beam: Skin, x: number, side: number, open: number, wide: number, y0: number, y1: number, hang: number) {
  const home = piles.at.clone(), high = y1 - y0, n = Math.max(2, Math.round(wide / 0.16));
  piles.at.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, -side * open, hang)).setPosition(x, (y0 + y1) / 2, THICK / 2 + 0.05));
  for (let i = 0; i < n; i++) piles.box(paint, [side * ((i + 0.5) / n) * wide, 0, 0], [wide / n - 0.008, high, 0.035], [0, 0, 0], 0.85 + ((i * 37) % 10) / 33, true);
  for (const y of [-0.34, 0.34]) piles.box(beam, [(side * wide) / 2, y * high, 0.03], [wide * 0.96, 0.1, 0.03], [0, 0, 0], 0.9, true);
  piles.at.copy(home);
}

/** The floor, and the ceiling with its beams if there is another floor above. */
function floors(piles: Piles, look: Look, h: House, beam: Skin) {
  const w = h.wide / 2 - THICK / 2, d = h.deep / 2 - THICK / 2, nx = Math.ceil(h.wide / 0.6), nz = Math.ceil(h.deep / 0.6);
  const sheet = (skin: Skin, y: number, up: boolean, there: (x: number, z: number) => boolean) => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x0 = -w + (2 * w * i) / nx, x1 = -w + (2 * w * (i + 1)) / nx, z0 = -d + (2 * d * j) / nz, z1 = -d + (2 * d * (j + 1)) / nz;
      if (!there((x0 + x1) / 2, (z0 + z1) / 2)) continue;
      const c: P3[] = up ? [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]] : [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
      piles.face(skin, c, c.map(([x, , z]) => [x / skin.tile, z / skin.tile]), c.map(([x, , z]) => 0.8 + noise3(x * 0.13, z * 0.13, h.seed * 0.01, 1) * 0.22));
    }
  };
  // Trodden earth and plain floors get a border of dust at the walls, so they don't look laid with a ruler.
  sheet(look.floor, 0.012, true, () => true);
  if (!look.ceiling || h.ruin > 0.75) return;
  const holes = (x: number, z: number) => h.ruin < 0.3 || noise3(x * 0.09 + h.seed * 0.01, z * 0.09, 0.3, 0) > h.ruin * 1.3 - 1.1;
  const above: Skin = look.pitch ? { pic: "planks", tile: 1.5, tint: "#c0ab92" } : { pic: "plaster", tile: 2.6, tint: "#cbb894" };
  sheet(above, look.ceiling, false, holes);
  if (look.pitch) sheet(above, look.ceiling + 0.05, true, holes);
  for (let x = -w + 0.5; x < w; x += 0.95) piles.box(beam, [x, look.ceiling - 0.08, 0], [0.13, 0.17, d * 2], [0, 0, 0], 0.8, true);
}
