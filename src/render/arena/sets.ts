/** What makes the six newer places their own: temple columns, a shrine gate, carved slabs, rune stones and so on. Each is built around its own foot, then put down at a spot. */
import * as THREE from "three";
import { block, brokenWall, craggy, heap, standingStone, type Rand } from "./hewn";
import { noise3 } from "./noise";
import type { Place } from "./places";

type Shape = THREE.BufferGeometry;
type Spot = [number, number];

export interface Kit {
  place: Place;
  rand: Rand;
  /** Painted or bare wood and metal: plain colours, no stone picture on them. */
  plain: Shape[];
  /** Heaps of whatever the ground is made of. */
  drift: Shape[];
  /** Extra large boulders: x, z, size. */
  huge: [number, number, number][];
  object: THREE.Group;
  taken: [number, number, number][];
  spot(turn: number, r: number): Spot;
  /** Set a shape down on the ground (joined with the other stones, unless it gets its own pile). */
  put(g: Shape, at: Spot, turn: number, sink?: number, pile?: Shape[]): void;
  way(x: number, z: number, from?: number): boolean;
}

/** Paint a shape: multiplies its own shade by a colour, a little faded here and there. */
export function dye(g: Shape, color: string): Shape {
  const c = new THREE.Color(color), at = g.attributes.color, p = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const worn = 1 + noise3(p.getX(i) * 0.4, p.getY(i) * 0.4, p.getZ(i) * 0.4, 1) * 0.3;
    at.setXYZ(i, at.getX(i) * c.r * worn, at.getY(i) * c.g * worn, at.getZ(i) * c.b * worn);
  }
  return g;
}
/** Darken the points that were cut deep: `cut` gives each point's depth, 0 to 1. */
function sooty(g: Shape, cut: number[], amount: number): Shape {
  const at = g.attributes.color;
  cut.forEach((d, i) => at.setXYZ(i, at.getX(i) * (1 - d * amount), at.getY(i) * (1 - d * amount), at.getZ(i) * (1 - d * amount)));
  return g;
}
export const round = (rand: Rand, top: number, foot: number, h: number, sides = 20, rough = 0.012) => craggy(new THREE.CylinderGeometry(top, foot, h, sides, Math.max(1, Math.round(h * 3))), rand, rough, 1.6, 1.4);

/** One fluted drum of a column. */
function drum(rand: Rand, r: number, h: number): Shape {
  const g = new THREE.CylinderGeometry(r, r, h, 72, 3), p = g.attributes.position, cuts: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), cut = Math.hypot(x, z) > r * 0.9 ? Math.abs(Math.sin(Math.atan2(z, x) * 9)) ** 0.8 : 0;
    p.setXYZ(i, x * (1 - cut * 0.12), p.getY(i), z * (1 - cut * 0.12));
    cuts.push(cut);
  }
  g.computeVertexNormals();
  return sooty(craggy(g, rand, 0.03, 0.8, 1.5), cuts, 0.5);
}
/** A column of stacked drums, broken off at `tall` unless it still carries its crown. */
function column(rand: Rand, r: number, tall: number, crown = false): Shape[] {
  const out = [block(rand, r * 3, 0.3, r * 3).translate(0, 0.15, 0), round(rand, r * 1.12, r * 1.32, 0.2, 24).translate(0, 0.4, 0)];
  let y = 0.5;
  while (y < tall) {
    const h = 0.62 + rand() * 0.25, last = y + h >= tall;
    const g = drum(rand, r * (1 - y * 0.018), h);
    if (last && !crown) {
      // The break: the top of the last drum is torn away at a slant.
      const p = g.attributes.position, lean = rand() * 6.3;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) - Math.max(0, (p.getX(i) * Math.cos(lean) + p.getZ(i) * Math.sin(lean)) / r + 0.6 + noise3(p.getX(i) * 0.6, p.getZ(i) * 0.6, y, 2) * 0.5) * h * 0.4);
      g.computeVertexNormals();
    }
    out.push(g.rotateY(rand() * 0.2).translate((rand() - 0.5) * 0.03, y + h / 2, (rand() - 0.5) * 0.03));
    y += h;
  }
  if (crown) out.push(round(rand, r * 1.55, r * 0.95, 0.5, 24, 0.03).translate(0, y + 0.25, 0), block(rand, r * 3.1, 0.24, r * 3.1).translate(0, y + 0.62, 0));
  return out;
}
/** A column that fell, its drums lying in a row like coins. */
const fallen = (rand: Rand, r: number, count: number): Shape[] => Array.from({ length: count }, (_, i) => drum(rand, r, 0.7).rotateZ(Math.PI / 2 + (rand() - 0.5) * 0.25).rotateY((rand() - 0.5) * (0.15 + i * 0.12)).translate(i * 0.84, r * 0.82, (rand() - 0.5) * 0.12 * i));

/** A square stone needle with a pointed top. */
function needle(rand: Rand, w: number, h: number): Shape {
  const g = new THREE.BoxGeometry(w, h, w, 4, 24, 4).translate(0, h / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i) / h, k = u > 0.9 ? (1 - u) * 6.6 + 0.01 : 1 - u * 0.38;
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return craggy(g, rand, 0.03, 1.1, 1.6);
}

/** A tall wooden shrine gate painted red, its top beam curving up at the ends. (It stands on two stones.) */
export function shrineGate(rand: Rand): Shape[] {
  const red = "#8c2a16", black = "#1d1918", beam = (w: number, h: number, d: number, y: number, rise: number, color: string) => {
    const g = new THREE.BoxGeometry(w, h, d, 24, 1, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXY(i, p.getX(i) * (1 + Math.max(0, p.getY(i)) * 0.12), p.getY(i) + (Math.abs(p.getX(i)) / (w / 2)) ** 2.4 * rise + y);
    g.computeVertexNormals();
    return dye(craggy(g, rand, 0.012, 1.4, 1.6), color);
  };
  const legs = [-1, 1].flatMap((side) => [
    dye(round(rand, 0.2, 0.25, 4.3), red).translate(0, 2.15, 0).rotateZ(side * 0.045).translate(side * 1.95, 0, 0),
    dye(round(rand, 0.27, 0.29, 0.62), black).translate(side * 1.95, 0.3, 0),
    dye(round(rand, 0.42, 0.5, 0.2, 14, 0.03), "#7d7b74").translate(side * 1.95, 0.08, 0),
  ]);
  return [...legs, beam(5.0, 0.3, 0.2, 3.2, 0, red), beam(5.7, 0.26, 0.34, 4.28, 0.2, red), beam(6.1, 0.17, 0.46, 4.5, 0.23, black), beam(0.34, 0.78, 0.16, 3.72, 0, black)];
}
/** A stone garden lantern. */
export function lantern(rand: Rand): Shape[] {
  const six = (top: number, foot: number, h: number, y: number) => craggy(new THREE.CylinderGeometry(top, foot, h, 6, 2), rand, 0.014, 1.8, 1.2).translate(0, y, 0);
  const roof = new THREE.CylinderGeometry(0.1, 0.56, 0.32, 24, 5), p = roof.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // Six sides, with the corners turned up.
    const a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)), corner = Math.abs(Math.cos(a * 3)) ** 3;
    const k = r > 0.12 ? 0.87 + 0.13 * corner : 1;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) + (r > 0.4 ? corner * 0.09 : 0) - r * (0.56 - r) * 0.7, p.getZ(i) * k);
  }
  roof.computeVertexNormals();
  const dark = [0, 1, 2].map((i) => dye(block(rand, 0.17, 0.19, 0.46), "#1a1614").rotateY((i * Math.PI) / 3 + Math.PI / 6).translate(0, 1.36, 0));
  return [six(0.4, 0.46, 0.2, 0.08), six(0.24, 0.34, 0.14, 0.24), round(rand, 0.15, 0.17, 0.72).translate(0, 0.64, 0), six(0.38, 0.2, 0.18, 1.08), six(0.23, 0.23, 0.36, 1.34), ...dark, craggy(roof, rand, 0.014, 1.8, 1.2).translate(0, 1.66, 0), craggy(new THREE.SphereGeometry(0.1, 10, 8).scale(1, 1.3, 1), rand, 0.01, 2, 1).translate(0, 1.92, 0)];
}

/** A slab covered in rows of carved picture-signs. The signs are made up. */
function carvedSlab(rand: Rand, w: number, h: number): Shape {
  const d = 0.42, g = new THREE.BoxGeometry(w, h, d, 30, 64, 2).translate(0, h / 2, 0), p = g.attributes.position, seed = rand(), cuts: number[] = [], bump = (v: number) => Math.min(1, Math.max(0, v));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), edge = Math.min(w / 2 - Math.abs(x), y, h - y);
    cuts.push(0);
    if (Math.abs(z) < d * 0.49) continue;
    const u = (x / w + 0.5) * 4, v = y / (w / 4), cu = Math.floor(u), cv = Math.floor(v), du = u - cu - 0.5, dv = v - cv - 0.5, k = Math.floor((noise3(cu * 0.37, cv * 0.29, seed, 1) + 2) * 40) % 5;
    const r = Math.hypot(du, dv), sign = [Math.cos(r * 21), Math.sign(Math.sin(dv * 19)) * bump(3 - Math.abs(du) * 7), 1 - r * 4 + Math.sin(Math.atan2(dv, du) * 4), Math.sin(du * 17) * Math.sin(dv * 13), Math.cos((Math.abs(du) + Math.abs(dv)) * 18)][k];
    const inside = bump((edge - 0.09) * 40), cell = bump((0.45 - Math.max(Math.abs(du), Math.abs(dv))) * 14);
    const raised = cell * (0.45 + 0.55 * bump(sign * 0.6 + 0.5));
    p.setZ(i, z - Math.sign(z) * inside * (1 - raised) * 0.08);
    cuts[i] = inside * (1 - raised);
  }
  g.computeVertexNormals();
  return sooty(craggy(g, rand, 0.02, 0.8, 1.7), cuts, 0.75);
}

/** The red band of made-up runes on a rune stone, following its bumps. */
function runeBand(slab: Shape, w: number, h: number, rand: Rand): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 1024;
  const g = c.getContext("2d")!, path = (r: number) => {
    g.beginPath();
    g.moveTo(256 - r, 960);
    g.lineTo(256 - r, 330);
    g.bezierCurveTo(256 - r, 330 - r * 1.7, 256 + r, 330 - r * 1.7, 256 + r, 330);
    g.lineTo(256 + r, 860);
    g.bezierCurveTo(256 + r, 990, 256 + r - 110, 980, 256 + r - 110, 880);
    g.stroke();
  };
  g.strokeStyle = "rgba(150,38,24,0.95)";
  g.lineWidth = 7;
  path(196);
  path(132);
  g.lineWidth = 6;
  // Short straight strokes, as if cut with a chisel, all along the band.
  for (let i = 0; i < 60; i++) {
    const u = i / 60, up = u < 0.4, over = u >= 0.4 && u < 0.6, a = Math.PI * (1 - (u - 0.4) / 0.2);
    const [x, y, t] = up ? [92, 940 - (u / 0.4) * 610, 0] : over ? [256 + Math.cos(a) * 164, 330 - Math.sin(a) * 200, 0] : [420, 330 + ((u - 0.6) / 0.4) * 530, Math.PI];
    g.save();
    g.translate(x, y);
    g.rotate(over ? Math.atan2(-Math.cos(a) * 200, -Math.sin(a) * 164) + Math.PI / 2 : t);
    g.beginPath();
    g.moveTo(-24, 0);
    g.lineTo(24, 0);
    if (i % 3) g.moveTo(-14, 0), g.lineTo(2, i % 2 ? 11 : -11);
    if (i % 4 > 1) g.moveTo(8, 0), g.lineTo(22, i % 5 > 2 ? 10 : -10);
    g.stroke();
    g.restore();
  }
  // A knotted beast in the middle.
  g.lineWidth = 9;
  g.beginPath();
  for (let t = 0; t <= 6.3; t += 0.05) g.lineTo(256 + Math.sin(t * 2) * 78, 600 + Math.sin(t * 3 + 0.6) * 190);
  g.closePath();
  g.stroke();
  // Weather has worn the paint thin.
  g.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 5200; i++) (g.fillStyle = `rgba(0,0,0,${rand() * 0.5})`), g.fillRect(rand() * 512, rand() * 1024, 2 + rand() * 5, 2 + rand() * 5);
  const map = new THREE.CanvasTexture(c), band = slab.clone(), p = band.attributes.position, uv = band.attributes.uv;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h);
  const old = band.index!, front: number[] = [];
  for (let i = 0; i < old.count; i += 3) if ([0, 1, 2].every((k) => p.getZ(old.getX(i + k)) > 0.1)) front.push(old.getX(i), old.getX(i + 1), old.getX(i + 2));
  band.setIndex(front);
  return new THREE.Mesh(band, new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}

/** A clay tower built by termites. */
function termites(rand: Rand, h: number): Shape {
  const g = new THREE.CylinderGeometry(h * 0.07, h * 0.3, h, 26, 16).translate(0, h / 2, 0), p = g.attributes.position, k = rand() * 50;
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i) / h, a = Math.atan2(p.getZ(i), p.getX(i)), ribs = 1 + 0.34 * noise3(Math.cos(a) * 0.2 + k, u * 0.12, Math.sin(a) * 0.2, 1) * (1.2 - u);
    p.setXYZ(i, p.getX(i) * ribs + Math.sin(u * 3 + k) * 0.08 * h * u, p.getY(i), p.getZ(i) * ribs + Math.cos(u * 2 + k) * 0.05 * h * u);
  }
  g.computeVertexNormals();
  return craggy(g, rand, 0.07, 1.4, 1.1);
}

/** A rack of spears with two shields leaning on it. */
export function rack(rand: Rand): Shape[] {
  const wood = "#5a3f28", rod = (r: number, long: number) => dye(round(rand, r, r * 1.1, long, 8, 0.004), wood);
  const spears = [-0.85, -0.45, -0.05, 0.4, 0.8].flatMap((x) => {
    const lean = 0.2 + rand() * 0.06, tilt = (rand() - 0.5) * 0.1, stand = (g: Shape) => g.rotateZ(tilt).rotateX(-lean).translate(x, 0, 0.32);
    return [stand(rod(0.017, 2.2).translate(0, 1.1, 0)), stand(dye(craggy(new THREE.ConeGeometry(0.035, 0.24, 6).scale(1, 1, 0.4), rand, 0.001, 1, 1), "#77797d").translate(0, 2.3, 0))];
  });
  const shields = [-0.62, 0.55].map((x, i) => dye(craggy(new THREE.SphereGeometry(0.75, 28, 6, 0, 6.3, 0, 0.62).translate(0, -0.61, 0).rotateX(Math.PI / 2), rand, 0.006, 2, 1), i ? "#7d2a1c" : "#a07a2c").rotateX(-0.3).translate(x, 0.44, 0.5));
  return [rod(0.05, 1.5).translate(-1.15, 0.75, 0), rod(0.05, 1.5).translate(1.15, 0.75, 0), rod(0.035, 2.5).rotateZ(Math.PI / 2).translate(0, 1.42, 0), rod(0.035, 2.5).rotateZ(Math.PI / 2).translate(0, 0.5, 0), ...spears, ...shields];
}
/** A stout post that fighters practise their cuts on. */
function practicePost(rand: Rand): Shape {
  const g = new THREE.CylinderGeometry(0.12, 0.14, 1.85, 16, 30).translate(0, 0.92, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), nick = y > 0.8 && y < 1.7 ? Math.max(0, noise3(p.getX(i), y * 1.3, p.getZ(i), 2) - 0.1) * 0.35 : 0;
    p.setXYZ(i, p.getX(i) * (1 - nick), y, p.getZ(i) * (1 - nick));
  }
  g.computeVertexNormals();
  return dye(craggy(g, rand, 0.01, 2, 0.8), "#6b4c30");
}
/** A squared marble altar. */
const altar = (rand: Rand): Shape[] => [block(rand, 1.05, 0.2, 0.85).translate(0, 0.1, 0), block(rand, 0.82, 0.85, 0.62).translate(0, 0.6, 0), block(rand, 1.02, 0.17, 0.82).translate(0, 1.1, 0)];

/** Ways of putting things down. Turns are measured the way a compass is; the sun stands at 2.47. */
export function hands({ rand, drift, taken, spot, put, way }: Kit) {
  const stand = (parts: Shape[], turn: number, r: number, room: number, face = 0, sink = 0.06, pile?: Shape[]) => {
    const at = spot(turn, r);
    if (!way(...at)) return;
    for (const g of parts) put(g, at, face - turn, sink, pile);
    taken.push([...at, room]);
  };
  const bank = (turn: number, r: number, w: number, h: number, d: number) => {
    const at = spot(turn, r);
    if (way(...at)) put(heap(rand, w, h, d), at, -turn, 0.1, drift);
  };
  const wall = (turn: number, r: number, long: number, high: number, banks = false) => {
    const at = spot(turn, r), lean = rand() * 3;
    if (!way(...at)) return;
    for (const g of brokenWall(rand, long, (u) => high * (0.55 + 0.45 * Math.sin(u * 2.6 + lean)) + 0.25, [])) put(g, at, -turn);
    if (banks) bank(turn - 0.02, r - 0.5, long * 0.8, 0.5, 2);
    taken.push([...at, long / 2]);
  };
  return { stand, bank, wall };
}

/** Put down whatever belongs to this place. */
export function buildSet(kit: Kit): void {
  const { place, rand, plain, huge, object, taken, spot, put, way } = kit, { stand, bank, wall } = hands(kit);
  if (place.id === "desert") {
    // What the sand has left of a temple: a row of columns, one of them down, and a fallen needle.
    for (const [turn, r, tall, crown] of [[5.12, 16.4, 4.6, 1], [5.28, 15.7, 2.7, 0], [5.44, 15.4, 5.2, 1], [5.6, 15.7, 1.5, 0], [5.76, 16.4, 3.7, 0], [2.95, 17, 3.2, 0], [3.18, 16.6, 1.2, 0]]) {
      stand(column(rand, 0.46, tall, crown > 0), turn, r, 1, (rand() - 0.5) * 0.12);
      bank(turn, r - 0.5, 2.6, 0.4, 1.8);
    }
    stand(fallen(rand, 0.45, 5), 0.4, 14.6, 1.9, -0.4, 0.16);
    stand([needle(rand, 1.05, 6.2).rotateX(-Math.PI / 2 + 0.06).rotateY(1.25).translate(-2.6, 0.38, 0)], 3.95, 16, 2.6, 0, 0.1);
    bank(3.95, 15.4, 4.5, 0.55, 2);
    wall(0.95, 16.5, 5, 1.5, true);
    wall(4.3, 17.5, 4.4, 1.9, true);
  }
  if (place.id === "blossom") {
    stand(shrineGate(rand), 5.3, 15.4, 2.7, 0, 0.06, plain);
    for (const [turn, r] of [[5.09, 14.4], [5.55, 13.9], [0.62, 14.4], [3.55, 14.2], [2.2, 15]]) stand(lantern(rand), turn, r, 0.6, (rand() - 0.5) * 0.3);
  }
  if (place.id === "jungle") {
    for (const [turn, r, w, h] of [[5.42, 14.4, 1.25, 2.9], [5.08, 14.9, 1.1, 2.3], [0.5, 14.8, 1.15, 2.6], [3.5, 14.6, 1.2, 2.4]]) stand([carvedSlab(rand, w, h).rotateX((rand() - 0.5) * 0.12).rotateZ((rand() - 0.5) * 0.2), block(rand, w * 1.5, 0.35, 1.1).translate(0, 0.12, 0)], turn, r, 1.1, (rand() - 0.5) * 0.4);
    for (const [turn, r, long, high] of [[5.85, 16.2, 5, 1.7], [4.3, 16.4, 4.6, 1.3], [0.95, 16, 4.6, 1.9], [3.05, 16.6, 5, 1.5]]) wall(turn, r, long, high);
  }
  if (place.id === "savanna") {
    // Two piles of great boulders and the clay towers of termites.
    for (const [turn, r] of [[5.35, 18], [3.4, 18.5]]) for (const [dx, dz, s] of [[0, 0, 3.4], [2.3, 0.6, 2.5], [-2.1, 0.5, 2.8], [0.7, -1.7, 1.9], [-1.2, 2, 2.2]]) {
      const [x, z] = spot(turn, r);
      if (way(x + dx, z + dz)) huge.push([x + dx, z + dz, s * (0.85 + rand() * 0.3)]);
    }
    for (const [turn, r, h] of [[5.06, 15.6, 2.5], [5.12, 14.8, 1.2], [1.25, 17, 1.9], [2.85, 15.6, 2.2]]) stand([dye(termites(rand, h), "#d08a58")], turn, r, h * 0.35);
  }
  if (place.id === "fjord") {
    // An old burial place: stones set in the outline of a ship, tallest at both ends, and a rune stone.
    for (let i = 0; i < 18; i++) {
      const u = (i % 9) / 8 - 0.5, side = i < 9 ? 1 : -1, tall = Math.abs(u) > 0.49, [cx, cz] = spot(5.4, 19), x = u * 13, z = side * (tall ? 0 : 2.3 * Math.cos(u * 3)), turn = -5.4;
      if (tall && side < 0) continue;
      const at: Spot = [cx + x * Math.cos(turn) + z * Math.sin(turn), cz - x * Math.sin(turn) + z * Math.cos(turn)];
      if (!way(...at)) continue;
      put(standingStone(rand, 0.5 + rand() * 0.2, (tall ? 2.5 : 0.75) + Math.abs(u) * 1.3 + rand() * 0.2, 0.32).rotateZ((rand() - 0.5) * 0.2), at, turn + rand() * 0.6);
      taken.push([...at, 0.5]);
    }
    for (const [turn, r, w, h] of [[5.22, 14.3, 1.5, 2.7], [0.55, 14.6, 1.3, 2.2]]) {
      const at = spot(turn, r);
      if (!way(...at)) continue;
      const slab = standingStone(rand, w, h, 0.42), band = runeBand(slab, w, h, rand), pile: Shape[] = [];
      put(slab, at, -turn, 0.1);
      put(band.geometry, at, -turn, 0.1, pile);
      object.add(band);
      taken.push([...at, 0.9]);
    }
    for (let i = 0; i < 2; i++) stand([standingStone(rand, 0.7, 1.7 + rand() * 0.6, 0.4).rotateZ((rand() - 0.5) * 0.3)], 3.2 + i * 0.7, 15, 0.7);
  }
  if (place.id === "sands") {
    for (const [turn, r] of [[5.1, 21.5], [0.85, 22.5], [3.6, 22]]) stand(rack(rand), turn, r, 1.4, 0, 0.06, plain);
    for (const [turn, r] of [[5.45, 19], [5.6, 20.4], [3.3, 19.5], [0.5, 20]]) stand([practicePost(rand)], turn, r, 0.3, 0, 0.06, plain);
    for (const [turn, r] of [[4.4, 22.5], [2.75, 22]]) stand(altar(rand), turn, r, 0.9);
    // Broken columns left from an old show.
    stand(column(rand, 0.36, 2.1), 5.85, 21, 0.9);
    stand(fallen(rand, 0.36, 3), 5.98, 19.8, 1.4, 0.5, 0.05);
  }
}
