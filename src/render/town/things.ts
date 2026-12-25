/** What stands about in the streets and yards. Each is as big as the fight believes it to be: low ones about a metre high, tall ones well over a man's head. */
import * as THREE from "three";
import { block, craggy, type Rand } from "../arena/hewn";
import { scannedRocks } from "../arena/load";
import type { Fence, Thing } from "../../sim/town/plan";
import { LOW, TALL, yardLook, type Skin } from "./look";
import type { P3, Piles } from "./pile";
import type { TownId } from "../../sim/town/plan";
import { buildWall } from "./walls";

const wood = (tint = "#c1a484"): Skin => ({ pic: "planks", tile: 1.5, tint }), stone = (tint = "#d8cfc0"): Skin => ({ pic: "stone", tile: 1.4, tint });
const METAL = (tint: string): Skin => ({ pic: "plaster", tile: 2.6, tint });

/** A round thing: a barrel, a wheel, a pole. Radius at the top, in the middle and at the foot. */
function turnedShape(top: number, middle: number, foot: number, high: number, sides = 20): THREE.BufferGeometry {
  const p = [[0, 0], [foot, 0], [(foot + middle) / 2 + Math.abs(middle - foot) * 0.22, high * 0.25], [middle, high / 2], [(top + middle) / 2 + Math.abs(middle - top) * 0.22, high * 0.75], [top, high], [0, high]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(p, sides).toNonIndexed();
  g.computeVertexNormals();
  return g;
}
/** Lay a picture on a shape by its height and the way round it. */
function wrap(g: THREE.BufferGeometry, tile: number, upright = true): THREE.BufferGeometry {
  const p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const lid = Math.abs(n.getY(i)) > 0.8, x = p.getX(i), y = p.getY(i), z = p.getZ(i), round = uv.getX(i) * 6.283 * 0.36;
    if (lid) uv.setXY(i, x / tile, z / tile);
    else uv.setXY(i, (upright ? y : round) / tile, (upright ? round : y) / tile);
  }
  return g;
}

function barrel(piles: Piles, at: P3, r: number, high: number, tint: string, lying = false, spin = 0) {
  const home = piles.at.clone();
  piles.at.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lying ? Math.PI / 2 : 0, spin, 0, "YXZ")).setPosition(...at));
  piles.shape(wood(tint), wrap(turnedShape(r * 0.86, r, r * 0.86, high), 1.5));
  for (const y of [0.13, 0.34, 0.66, 0.87]) piles.shape(METAL("#4a4540"), new THREE.CylinderGeometry(r * (0.88 + 0.13 * Math.sin(y * Math.PI)) + 0.012, r * (0.88 + 0.13 * Math.sin(y * Math.PI)) + 0.012, 0.05, 20, 1, true).translate(0, y * high, 0));
  piles.at.copy(home);
}

function wheel(piles: Piles, at: P3, r: number, tint = "#a4896c", lean = 0) {
  const home = piles.at.clone();
  piles.at.multiply(new THREE.Matrix4().makeRotationZ(lean).setPosition(...at));
  piles.shape(wood(tint), new THREE.TorusGeometry(r - 0.04, 0.045, 6, 28).rotateY(Math.PI / 2).scale(1.3, 1, 1));
  piles.shape(wood(tint), new THREE.CylinderGeometry(0.09, 0.09, 0.2, 12).rotateZ(Math.PI / 2));
  for (let i = 0; i < 10; i++) piles.box(wood(tint), [0, Math.sin((i / 10) * 6.283) * r * 0.5, Math.cos((i / 10) * 6.283) * r * 0.5], [0.045, 0.05, r * 0.9], [-(i / 10) * 6.283, 0, 0], 1, true);
  piles.at.copy(home);
}

/** Scanned rock squashed to size: rubble and boulders. */
function lump(piles: Piles, skin: Skin, rand: Rand, at: P3, size: P3) {
  const rocks = scannedRocks(), rock = rocks[Math.floor(rand() * rocks.length)], g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(rock.position.slice(), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(rock.uv.slice(), 2));
  g.setIndex(new THREE.BufferAttribute(rock.index.slice(), 1));
  g.computeBoundingBox();
  const s = g.boundingBox!.getSize(new THREE.Vector3()), m = g.boundingBox!.getCenter(new THREE.Vector3());
  g.translate(-m.x, -g.boundingBox!.min.y, -m.z).scale(size[0] / s.x, size[1] / s.y, size[2] / s.z).rotateY(rand() * 6).translate(...at);
  g.computeVertexNormals();
  piles.shape(skin, g);
}

type Maker = (piles: Piles, r: number, rand: Rand, core: Skin) => void;
const MAKE: Record<string, Maker> = {
  cart(piles, _, rand) {
    // A farm cart tipped onto its shafts: the bed makes the cover.
    const w = wood("#be9d76");
    for (let i = 0; i < 7; i++) piles.box(w, [-0.62 + i * 0.205, 0.62, 0], [0.19, 0.04, 1.75], [0, 0, 0], 0.85 + rand() * 0.3, true);
    for (const x of [-0.72, 0.72]) {
      for (const y of [0.74, 0.92]) piles.box(w, [x, y, 0], [0.04, 0.16, 1.8], [0, 0, x * 0.12], 0.85 + rand() * 0.3, true);
      for (const z of [-0.8, 0, 0.8]) piles.box(w, [x * 1.04, 0.8, z], [0.05, 0.5, 0.06], [0, 0, 0], 0.8, true);
      wheel(piles, [x * 1.22, 0.55, -0.1], 0.55);
      piles.box(w, [x * 0.5, 0.52, 1.35], [0.08, 0.09, 1.3], [0.32, 0, 0], 0.9, true);
    }
    for (const z of [-0.88, 0.88]) piles.box(w, [0, 0.82, z], [1.42, 0.36, 0.04], [0, 0, 0], 0.9);
    piles.box(w, [0, 0.55, -0.1], [1.75, 0.1, 0.1], [0, 0, 0], 0.8, true);
    for (let i = 0; i < 5; i++) barrelSack(piles, [(rand() - 0.5) * 0.9, 0.74, (rand() - 0.5) * 1.3], rand);
  },
  barrels(piles, r, rand) {
    barrel(piles, [-0.32, 0, 0.12], 0.33, 0.95, "#c7a379", false, rand() * 6);
    barrel(piles, [0.36, 0, 0.22], 0.33, 0.95, "#b08d66", false, rand() * 6);
    barrel(piles, [0.05, 0, -0.42], 0.3, 0.86, "#d1ac81", false, rand() * 6);
    if (r > 0.76) barrel(piles, [0.86, 0.28, -0.5], 0.28, 0.8, "#b6976a", true, 0.5);
  },
  woodpile(piles, r, rand) {
    for (let row = 0; row < 6; row++) for (let i = 0; i < 9 - (row % 2); i++) {
      const y = 0.085 + row * 0.152, z = -r + 0.12 + (i + (row % 2) * 0.5) * 0.215, g = new THREE.CylinderGeometry(0.095, 0.1, 0.72 + rand() * 0.12, 9).rotateZ(Math.PI / 2).translate((rand() - 0.5) * 0.09, y, z);
      piles.shape({ pic: "bark", tile: 1, tint: rand() < 0.5 ? "#b59a7c" : "#97836c" }, g, 0.8 + rand() * 0.4);
    }
    for (const z of [-r, r]) piles.box(wood(), [0, 0.5, z], [0.08, 1.05, 0.08], [0, 0, 0], 0.9, true);
  },
  well(piles, r, rand) {
    const n = 11;
    for (let row = 0; row < 4; row++) for (let i = 0; i < n; i++) piles.shape(stone(), block(rand, 0.3, 0.215, ((r - 0.08) * 6.283) / n).translate(r - 0.17, 0.11 + row * 0.215, 0).rotateY(((i + (row % 2) * 0.5) / n) * 6.283));
    for (let i = 0; i < n; i++) piles.shape(stone("#e6ddcb"), block(rand, 0.38, 0.12, (r * 6.283) / n).translate(r - 0.17, 0.92, 0).rotateY((i / n) * 6.283));
    piles.shape(METAL("#171614"), new THREE.CircleGeometry(r - 0.3, 16).rotateX(-Math.PI / 2).translate(0, 0.35, 0));
    for (const z of [-r + 0.1, r - 0.1]) piles.box(wood("#a6896c"), [0, 1.45, z], [0.13, 1.3, 0.13], [0, 0, 0], 0.9, true);
    piles.box(wood("#a6896c"), [0, 1.75, 0], [0.12, 0.12, r * 2 - 0.1], [0, 0, 0], 0.9, true);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) piles.box(wood("#b39779"), [s * (0.1 + i * 0.17), 2.42 - i * 0.13, 0], [0.24, 0.03, r * 2 + 0.35], [0, 0, -s * 0.65], 0.85 + rand() * 0.3, true);
    piles.shape(wood("#c1a07a"), wrap(turnedShape(0.15, 0.14, 0.11, 0.26), 1.5).translate(0, 1.18, 0.1));
    piles.box(METAL("#8a7b63"), [0, 1.57, 0.1], [0.02, 0.32, 0.02]);
  },
  hay(piles, r, rand) {
    const g = new THREE.SphereGeometry(1, 24, 14, 0, 6.283, 0, 1.6), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * r * 1.05, Math.max(0, p.getY(i)) ** 0.8 * 1.18, p.getZ(i) * r * 1.05);
    craggy(g, rand, 0.1, 0.9, 1.6);
    for (let i = 0; i < p.count; i++) uv.setXY(i, Math.atan2(p.getZ(i), p.getX(i)) * 0.55, p.getY(i) * 0.75);
    piles.shape({ pic: "thatch", tile: 1.5, tint: "#e6cf98" }, g);
    piles.box(wood("#ba9b74"), [r * 0.72, 0.9, 0.1], [0.035, 1.8, 0.035], [0.1, 0, 0.22], 1, true);
  },
  bales(piles, _, rand) {
    const straw: Skin = { pic: "thatch", tile: 1.3, tint: "#efd9a2" };
    const bale = (x: number, y: number, z: number, turn: number) => {
      piles.box(straw, [x, y, z], [0.92, 0.46, 0.5], [0, turn, 0], 0.9 + rand() * 0.2);
      for (const k of [-0.22, 0.22]) piles.box(METAL("#a78e62"), [x + Math.cos(turn) * k, y, z - Math.sin(turn) * k], [0.014, 0.475, 0.515], [0, turn, 0]);
    };
    bale(-0.46, 0.23, 0.28, 0.05); bale(0.48, 0.23, 0.26, -0.04); bale(-0.44, 0.23, -0.28, -0.05); bale(0.5, 0.23, -0.27, 0.06);
    bale(0.02, 0.69, 0.02, 0.12); bale(-0.05, 0.69, -0.5, 1.4);
  },
  trough(piles, r, rand) {
    for (const x of [-0.32, 0.32]) piles.shape(stone("#cfc6b6"), block(rand, 0.16, 0.62, r * 2.1).translate(x, 0.31, 0));
    for (const z of [-r, r]) piles.shape(stone("#cfc6b6"), block(rand, 0.74, 0.62, 0.16).translate(0, 0.31, z));
    piles.shape(METAL("#3b4a4a"), new THREE.PlaneGeometry(0.56, r * 2).rotateX(-Math.PI / 2).translate(0, 0.5, 0));
    piles.shape(stone(), block(rand, 0.4, 1.15, 0.42).translate(0.1, 0.57, -r - 0.05));
    piles.box(METAL("#4b4a45"), [-0.12, 0.98, -r + 0.1], [0.05, 0.05, 0.4], [0.2, 0, 0]);
    for (let i = 0; i < 3; i++) barrelSack(piles, [0.55, 0.0, 0.2 + i * 0.42], rand);
  },
  churns(piles, _, rand) {
    for (const [x, z] of [[-0.3, 0.1], [0.12, -0.28], [0.32, 0.25]]) {
      const g = turnedShape(0.14, 0.2, 0.2, 0.62);
      piles.shape(METAL("#8d9293"), g.translate(x, 0, z), 0.85 + rand() * 0.25);
      piles.shape(METAL("#9aa0a0"), turnedShape(0.12, 0.13, 0.12, 0.14).translate(x, 0.62, z));
    }
    piles.box(wood("#ba9b74"), [0, 0.02, 0], [1.1, 0.05, 1], [0, 0.2, 0], 0.9);
    piles.box(wood("#ba9b74"), [-0.1, 0.45, 0.62], [0.95, 0.9, 0.5], [0, 0.15, 0], 0.9);
  },
  rubble(piles, r, rand, core) {
    lump(piles, { ...core, pic: "rocks", tint: "#a59a8e" }, rand, [0, -0.35, 0], [r * 1.7, 1.15, r * 1.7]);
    const bits = 46;
    for (let i = 0; i < bits; i++) {
      const a = rand() * 6.283, d = Math.sqrt(rand()) * r * 1.35, y = Math.max(0.05, 0.82 * (1 - (d / (r * 1.1)) ** 1.6)), big = i < 12;
      piles.box(big ? core : { ...core, tint: "#b98f7a" }, [Math.cos(a) * d, y, Math.sin(a) * d], big ? [0.34 + rand() * 0.3, 0.2 + rand() * 0.16, 0.26 + rand() * 0.1] : [0.21, 0.075, 0.1], [rand() * 2, rand() * 6, rand() * 2], 0.7 + rand() * 0.5);
    }
    for (let i = 0; i < 3; i++) piles.box(wood("#806d5b"), [(rand() - 0.5) * r, 0.65 + rand() * 0.2, (rand() - 0.5) * r], [0.12, 0.13, 1.5 + rand() * 0.8], [(rand() - 0.5) * 0.9, rand() * 6, 0], 0.7, true);
  },
  sandbags(piles, r, rand) {
    for (let row = 0; row < 6; row++) for (let i = 0; i < 9; i++) {
      const a = ((i + (row % 2) * 0.5) / 9) * 4.6 - 2.3, d = r * 0.92 - row * 0.012;
      sack(piles, [Math.cos(a) * d, 0.09 + row * 0.165, Math.sin(a) * d], a, rand);
    }
  },
  hedgehog(piles) {
    const steel: Skin = { pic: "plaster", tile: 2.6, tint: "#5b463a" };
    for (const [x, y, z] of [[0.62, 0.79, 0], [-0.62, 0.79, 0.5], [0, 0.79, -0.95]]) {
      const home = piles.at.clone();
      piles.at.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x ? 0.6 : 1.05, 0, x * 1.35, "XYZ")).setPosition(0, 0.62, 0));
      piles.box(steel, [0, 0, 0.06], [0.16, 1.75, 0.018]); piles.box(steel, [0, 0, -0.06], [0.16, 1.75, 0.018]); piles.box(steel, [0, 0, 0], [0.02, 1.75, 0.12]);
      piles.at.copy(home);
      void y; void z;
    }
  },
  lamp(piles, _, rand) {
    const iron = METAL("#3d4340"), lean = (rand() - 0.5) * 0.16, home = piles.at.clone();
    piles.at.multiply(new THREE.Matrix4().makeRotationZ(lean));
    piles.shape(iron, new THREE.CylinderGeometry(0.16, 0.24, 0.7, 12).translate(0, 0.35, 0));
    piles.shape(iron, new THREE.CylinderGeometry(0.045, 0.085, 3.2, 10).translate(0, 2.2, 0));
    piles.box(iron, [0, 3.45, 0], [0.62, 0.04, 0.04]);
    piles.shape(iron, new THREE.CylinderGeometry(0.2, 0.11, 0.42, 4).translate(0, 4, 0));
    piles.shape(iron, new THREE.ConeGeometry(0.24, 0.2, 4).translate(0, 4.3, 0));
    piles.at.copy(home);
  },
  barrier(piles, r) {
    // A concrete road barrier: wide at the foot, narrow at the top.
    const s: [number, number][] = [[0.3, 0], [0.3, 0.1], [0.17, 0.35], [0.1, 1]], skin: Skin = { pic: "plaster", tile: 2.2, tint: "#b9ae9c" }, l = r * 1.12;
    for (const side of [1, -1]) for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) {
      const [x0, y0] = s[i], [x1, y1] = s[i + 1], z0 = -l + (k * l) / 2, z1 = z0 + l / 2, p: P3[] = [[x0 * side, y0, side > 0 ? z1 : z0], [x0 * side, y0, side > 0 ? z0 : z1], [x1 * side, y1, side > 0 ? z0 : z1], [x1 * side, y1, side > 0 ? z1 : z0]];
      piles.face(skin, p, p.map(([, y, z]) => [z / 2.2, y / 2.2]), i ? [1, 1, 1, 1] : [0.6, 0.6, 0.8, 0.8]);
    }
    piles.box(skin, [0, 1, 0], [0.2, 0.012, l * 2]);
    for (const side of [1, -1]) for (let i = 0; i < 3; i++) {
      const [x0, y0] = s[i], [x1, y1] = s[i + 1], p: P3[] = side > 0 ? [[-x0, y0, l], [x0, y0, l], [x1, y1, l], [-x1, y1, l]] : [[x0, y0, -l], [-x0, y0, -l], [-x1, y1, -l], [x1, y1, -l]];
      piles.face(skin, p, p.map(([x, y]) => [x / 2.2, y / 2.2]));
    }
  },
  drums(piles, _, rand) {
    const drum = (x: number, z: number, tint: string) => {
      piles.shape(METAL(tint), wrap(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 22, 1).toNonIndexed(), 2.6).translate(x, 0.44, z), 0.85 + rand() * 0.3);
      for (const y of [0.02, 0.3, 0.58, 0.86]) piles.shape(METAL(tint), new THREE.TorusGeometry(0.292, 0.014, 5, 22).rotateX(Math.PI / 2).translate(x, y, z), 0.8);
    };
    drum(-0.32, 0.12, "#4f7480"); drum(0.31, 0.24, "#8a4a33"); drum(0.04, -0.42, "#6f6a4c");
  },
  blocks(piles, _, rand) {
    const skin: Skin = { pic: "plaster", tile: 1.6, tint: "#a9a092" };
    for (let row = 0; row < 5; row++) for (let i = 0; i < 4; i++) for (const x of [-0.24, 0.24]) if (row < 4 || rand() < 0.55) piles.box(skin, [x + (rand() - 0.5) * 0.04, 0.1 + row * 0.202, -0.63 + i * 0.42 + (rand() - 0.5) * 0.03], [0.44, 0.195, 0.2 * 1.95], [0, (rand() - 0.5) * 0.09, 0], 0.8 + rand() * 0.35);
  },
  pole(piles) {
    piles.shape({ pic: "bark", tile: 1, tint: "#b59f84" }, new THREE.CylinderGeometry(0.09, 0.13, 7.2, 10).translate(0, 3.6, 0));
    for (const y of [6.3, 6.8]) piles.box(wood("#b49b7c"), [0, y, 0], [1.5, 0.1, 0.1], [0, 0, 0], 0.9, true);
    for (const y of [6.3, 6.8]) for (const x of [-0.65, -0.3, 0.3, 0.65]) piles.box(METAL("#7f8d86"), [x, y + 0.1, 0], [0.06, 0.12, 0.06]);
    piles.box(METAL("#77796f"), [0.22, 4.6, 0], [0.34, 0.5, 0.28]);
  },
};
/** A sack of grain or sand, slumped. */
function sack(piles: Piles, at: P3, turn: number, rand: Rand) {
  const g = new THREE.SphereGeometry(1, 10, 7), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.sign(v) * Math.abs(v) ** 0.62);
    p.setXYZ(i, x * 0.15, y * 0.093, z * 0.29);
  }
  g.computeVertexNormals();
  piles.shape({ pic: "plaster", tile: 2.6, tint: "#b09a72" }, g.rotateX((rand() - 0.5) * 0.12).rotateY(-turn + (rand() - 0.5) * 0.14).translate(...at), 0.8 + rand() * 0.32);
}
const barrelSack = (piles: Piles, [x, y, z]: P3, rand: Rand) => sack(piles, [x, y + 0.09, z], rand() * 6, rand);

/** Trees and palms come from the plants, not from here (see town.ts). */
export const GROWN = ["tree", "palm"];

export function buildThing(piles: Piles, t: Thing, rand: Rand, id: TownId): void {
  const make = MAKE[t.what];
  if (!make) return;
  piles.at.makeRotationY(t.turn).setPosition(t.x, 0, t.z);
  make(piles, t.r, rand, yardLook(id).core);
  piles.at.identity();
}

/** A yard wall with a row of coping stones on top. */
export function buildFence(piles: Piles, id: TownId, f: Fence, k: number): void {
  const look = yardLook(id), dx = f.b.x - f.a.x, dz = f.b.z - f.a.z, long = Math.hypot(dx, dz), high = f.tall ? TALL : LOW - 0.08, half = long / 2 + 0.14, skin = look.yard;
  piles.at.makeBasis(new THREE.Vector3(dx / long, 0, dz / long), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dz / long, 0, dx / long)).setPosition((f.a.x + f.b.x) / 2, 0, (f.a.z + f.b.z) / 2);
  buildWall(piles, { from: -half, to: half, high, openings: [], outside: skin, inside: skin, core: skin, wavy: 0.03, seed: k * 13 + 3 });
  const n = Math.max(1, Math.round((half * 2) / 0.45)), w = (half * 2) / n;
  for (let i = 0; i < n; i++) piles.box({ ...skin, tile: skin.tile * 1.3 }, [-half + (i + 0.5) * w, high + 0.05, 0], [w * 0.97, 0.12, 0.4], [0, ((i * 31) % 7) * 0.012 - 0.036, ((i * 17) % 5) * 0.01 - 0.02], 0.85 + ((i * 53) % 10) / 40);
  piles.at.identity();
}
