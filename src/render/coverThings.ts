/**
 * What stands about on the bigger maps: burnt-out houses, trench walls and wire, cottages, trees in leaf, palms, bamboo
 * and so on (listed in src/sim/cover/things.ts). Each is built around its own foot. Whatever men hide behind lies across the fight (along z).
 */
import * as THREE from "three";
import type { Piece } from "../sim/cover/ground";
import type { House, Thing } from "../sim/town/plan";
import { canes, sandbags } from "./arena/bigSets";
import { block, craggy, heap, type Rand } from "./arena/hewn";
import { leafy, scatter, tuft, type Blow } from "./arena/plants";
import { dye, round } from "./arena/sets";
import { buildHouse } from "./town/house";
import type { Skin } from "./town/look";
import { Piles } from "./town/pile";
import { buildThing } from "./town/things";
import { buildTrees, limb } from "./town/trees";
import { buildWall } from "./town/walls";

type Shape = THREE.BufferGeometry;
export interface Heaps {
  piles: Piles;
  /** Painted shapes without a picture on them, and heaps of whatever the ground is made of. */
  plain: Shape[];
  earth: Shape[];
  /** See-through patches of ash on the ground. */
  ash: Shape[];
  /** Things that glow. */
  embers: Shape[];
  trees: Thing[];
  /** Bamboo leaves. */
  sprays: { matrix: THREE.Matrix4; cell: number; color: THREE.Color }[];
}
export const newHeaps = (): Heaps => ({ piles: new Piles((_x, y) => 0.72 + 0.28 * Math.min(1, y / 1.2)), plain: [], earth: [], ash: [], embers: [], trees: [], sprays: [] });

const wood = (tint: string): Skin => ({ pic: "planks", tile: 1.5, tint }), CHAR = "#1f1b19", BARK: Skin = { pic: "bark", tile: 1, tint: "#a89a88" };
const PLASTER: Skin = { pic: "plaster", tile: 2.6, tint: "#6e645d" }, BRICK: Skin = { pic: "brick", tile: 2.1, tint: "#7d6a61" };

/** A thin patch of ash that fades out towards a ragged edge. (`tile`: how many metres one copy of the ground picture covers.) */
export function ashes(rand: Rand, r: number, color: string, tile = 2.4): Shape {
  const rings = 4, sides = 30, g = new THREE.RingGeometry(0.01, r, sides, rings).rotateX(-Math.PI / 2), p = g.attributes.position, uv = g.attributes.uv, tint = new THREE.Color(color), k = rand() * 9, from = rand();
  const paint = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const a = ((i % (sides + 1)) / sides) * 6.283, ring = Math.floor(i / (sides + 1)) / rings, far = 1 + ring * (0.2 * Math.sin(a * 2 + k) + 0.14 * Math.sin(a * 5 + k * 2) + 0.1 * Math.sin(a * 9 + k * 3));
    p.setXYZ(i, p.getX(i) * far, 0, p.getZ(i) * far);
    uv.setXY(i, p.getX(i) / tile + from, p.getZ(i) / tile);
    paint.set([tint.r * 3, tint.g * 3, tint.b * 3, 0.9 * (1 - ring) ** 0.8], i * 4);
  }
  g.setAttribute("color", new THREE.BufferAttribute(paint, 4));
  return g;
}

type Maker = (h: Heaps, p: Piece, rand: Rand, put: (g: Shape, pile?: Shape[]) => void, stones: Shape[]) => void;
/** Things the towns already have. */
const fromTown = (what: string): Maker => ({ piles }, p, rand) => buildThing(piles, { ...p, what, turn: p.turn ?? 0 }, rand, "hamlet");
const grown = (what: string): Maker => ({ trees }, p) => void trees.push({ ...p, what, turn: 0 });

/** A tree without leaves: a trunk that bends as it goes up, forking boughs, broken ends. */
const dead = (skin: Skin, high: number): Maker => ({ piles }, _p, rand) => {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), a = rand() * 6.3, bend = 0.25 + rand() * 0.3, trunk = (u: number) => v(Math.cos(a) * bend * u * u + Math.sin(u * 7 + a) * 0.07, high * u, Math.sin(a) * bend * u * u + Math.cos(u * 6 + a) * 0.07);
  limb(piles, skin, [v(0, -0.15, 0), trunk(0.25), trunk(0.5), trunk(0.78), trunk(1)], 0.27, 0.05);
  for (let i = 0; i < 8; i++) {
    const u = 0.42 + i * 0.07, b = a + i * 2.4 + rand() * 0.6, long = (2.1 - u * 1.3) * (0.75 + rand() * 0.5), from = trunk(u), to = (k: number, up: number) => v(from.x + Math.cos(b) * long * k, from.y + long * up, from.z + Math.sin(b) * long * k), elbow = to(0.55, 0.3 + rand() * 0.15), tip = to(0.95, 0.75 + rand() * 0.3);
    limb(piles, skin, [from, elbow, tip], 0.085 * (1.35 - u * 0.6), 0.015);
    if (i % 3 !== 2) limb(piles, skin, [elbow, elbow.clone().add(v(Math.cos(b + 0.9) * 0.35, 0.12, Math.sin(b + 0.9) * 0.35)), elbow.clone().add(v(Math.cos(b + 0.8) * 0.7, 0.42, Math.sin(b + 0.8) * 0.7))], 0.035, 0.01);
  }
};

const MAKE: Record<string, Maker> = {
  barrels: fromTown("barrels"),
  hay: fromTown("hay"),
  leafy: grown("tree"),
  palm: grown("palm"),
  /** Wooden chests, one on top of two, with a splintered lid and loose boards. */
  crates({ piles }, _p, rand) {
    const box = (x: number, y: number, z: number, s: number, turn: number) => {
      const tint = ["#c2a07a", "#a88a68", "#b5956f"][Math.floor(rand() * 3)], h = s * 0.62;
      piles.box(wood(tint), [x, y + h / 2, z], [s * 0.8, h, s], [0, turn, 0], 1.25);
      for (const a of [-1, 1]) for (const b of [0.09, 0.91]) piles.box(wood("#8d7252"), [x + Math.sin(turn) * a * s * 0.4, y + h * b, z + Math.cos(turn) * a * s * 0.4], [s * 0.86, 0.08, s * 0.1], [0, turn, 0], 1.1, true);
    };
    box(0, 0, -0.45, 0.86, 0.06);
    box(0.03, 0, 0.47, 0.82, -0.08);
    box(0, 0.53, -0.02, 0.78, 0.2);
    for (let i = 0; i < 3; i++) piles.box(wood("#a68a68"), [(rand() - 0.5) * 1.3, 0.03, (rand() < 0.5 ? -1 : 1) * (0.9 + rand() * 0.3)], [0.12, 0.03, 0.7 + rand() * 0.4], [0, rand() * 3, 0], 0.85, true);
  },
  bamboo({ sprays }, p, rand, put) {
    for (const g of canes(rand, 13)) put(g.scale(0.62, 0.85, 0.7));
    // The leaves hang from thin twigs in bunches, from the middle of the canes to their tips.
    const q = new THREE.Quaternion(), turn = new THREE.Euler();
    for (let i = 0; i < 90; i++) {
      const u = 0.32 + 0.68 * rand() ** 0.7, a = rand() * 6.3, r = (0.3 + u * 1.1) * Math.sqrt(rand()), tone = 0.55 + u * 0.4 + rand() * 0.25;
      for (let k = 0; k < 6; k++) {
        const size = 0.34 + rand() * 0.24;
        q.setFromEuler(turn.set(1.7 + rand() * 0.9, rand() * 6.3, 0, "YXZ"));
        sprays.push({ matrix: new THREE.Matrix4().compose(new THREE.Vector3(p.x + Math.sin(a) * r + (rand() - 0.5) * 0.3, u * 6.8 + (rand() - 0.5) * 0.3, p.z + Math.cos(a) * r + (rand() - 0.5) * 0.3), q, new THREE.Vector3(size, size, size)), cell: 4 + (k % 3), color: new THREE.Color(0.72 * tone, 0.8 * tone, 0.42 * tone) });
      }
    }
  },
  /** What the fire left of a house wall: broken off at about a metre, with the stump of a post at one end. */
  ruin({ piles }, _p, rand, put) {
    const a = rand() * 6, home = piles.at.clone(), end = rand() < 0.5 ? -1 : 1;
    piles.at.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
    buildWall(piles, { from: -1.08, to: 1.08, high: 1.6, openings: [], outside: PLASTER, inside: { ...PLASTER, tint: "#423b37" }, core: BRICK, wavy: 0.03, seed: Math.floor(rand() * 90), top: (x) => 1.12 + 0.22 * Math.sin(x * 3.1 + a) + (x * end > 0.7 ? 0.3 : 0) });
    piles.at.copy(home);
    put(dye(round(rand, 0.05, 0.1, 1.9 + rand() * 0.7, 8, 0.02), CHAR).rotateZ((rand() - 0.5) * 0.16).translate(0.02, 0.95, end * 1.02));
    for (let i = 0; i < 9; i++) piles.box(i % 3 ? BRICK : PLASTER, [(rand() < 0.5 ? -1 : 1) * (0.24 + rand() * 0.4), 0.05, (rand() - 0.5) * 2.1], [0.2, 0.09, 0.12], [rand() * 0.5, rand() * 6, rand() * 0.5], 0.7);
  },
  /** The chimney is still standing. In front of it lies what was the floor: ash, burnt beams, and something still glowing. */
  chimney({ piles, embers, ash }, _p, rand, put) {
    // Laid course by course, so that the bricks lie flat: a hearth, a shoulder, and a stack that has lost its top.
    for (let y = 0; y < 3.5; y += 0.24) {
      const [deep, wide] = y < 1.4 ? [0.92, 1.05] : y < 1.65 ? [0.76, 0.84] : [0.56, 0.6];
      piles.box(BRICK, [(deep - 0.92) / 2, y + 0.12, 0], [deep, 0.24, wide], [0, 0, 0], (y < 1.4 ? 0.62 : 0.8) + rand() * 0.14);
    }
    piles.box({ ...BRICK, tint: "#171311" }, [0.44, 0.45, 0], [0.06, 0.8, 0.62]);
    for (const [x, z, h] of [[-0.32, -0.15, 0.32], [-0.32, 0.14, 0.18], [-0.05, -0.17, 0.12]]) piles.box(BRICK, [x, 3.6 + h / 2, z], [0.26, h, 0.28], [0, 0, 0], 0.7);
    const floor = 2.5, spot = (): [number, number] => [(rand() - 0.5) * 2.6, floor + (rand() - 0.5) * 2.6];
    // (z leads to the middle of the house: see the turn of the piece.)
    put(ashes(rand, 3.4, "#6f6763").translate(0, 0.02, floor), ash);
    for (let i = 0; i < 3; i++) put(ashes(rand, 1 + rand() * 0.6, "#d8d0ca").translate((rand() - 0.5) * 2, 0.03 + i * 0.006, floor + (rand() - 0.5) * 2), ash);
    put(dye(heap(rand, 1.3, 0.16, 1), "#7f7975").translate(0.5, 0, floor - 0.4));
    for (let i = 0; i < 6; i++) {
      const [x, z] = spot(), long = 1.4 + rand() * 1.6;
      put(dye(craggy(new THREE.BoxGeometry(0.13, 0.12, long, 2, 2, 10), rand, 0.02, 2.2, 1), i % 3 ? "#2e2826" : "#4a4039").rotateX((rand() - 0.5) * 0.1).rotateY(rand() * 6).translate(x, 0.08, z));
    }
    for (let i = 0; i < 7; i++) {
      const [x, z] = spot();
      embers.push(new THREE.SphereGeometry(0.05 + rand() * 0.05, 6, 4).scale(1.5, 0.5, 1).translate(x, 0.07, z).applyMatrix4(piles.at));
    }
  },
  /** The front wall of a trench: boards held up by posts, earth behind them, sandbags on top. */
  breastwork({ piles, earth }, _p, rand, put) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) piles.box(wood(["#8e7a62", "#7b6a56", "#998469"][Math.floor(rand() * 3)]), [s * 0.3, 0.1 + i * 0.175, (rand() - 0.5) * 0.08], [0.04, 0.165, 2.56 + rand() * 0.1], [(rand() - 0.5) * 0.015, 0, 0], 0.8 + rand() * 0.25, true);
      for (const z of [-1.1, -0.05, 1.05]) piles.box(wood("#6f5f4d"), [s * 0.36, 0.42, z + (rand() - 0.5) * 0.1], [0.09, 0.95 + rand() * 0.12, 0.09], [0, 0, s * 0.05], 0.8, true);
      put(heap(rand, 0.9, 0.16, 2.9).translate(s * 0.42, 0, 0), earth);
    }
    for (const z of [-1.27, 1.27]) for (let i = 0; i < 4; i++) piles.box(wood("#7b6a56"), [0, 0.1 + i * 0.175, z], [0.62, 0.165, 0.04], [0, 0, 0], 0.8, true);
    put(heap(rand, 0.62, 0.3, 2.55).translate(0, 0.55, 0), earth);
    for (const g of sandbags(rand, 2.7, 2)) put(g.rotateY(Math.PI / 2).translate(0, 0.62, 0));
  },
  /** A trestle with barbed wire round it, which soldiers call a knife rest. */
  wire(_h, _p, rand, put) {
    const stick = (r: number, long: number) => dye(round(rand, r * 0.9, r, long, 7, 0.006), "#5c4c3b");
    for (const z of [-0.95, 0.95]) for (const s of [-1, 1]) put(stick(0.04, 1.35).rotateZ(s * 0.72).translate(0, 0.46, z + s * 0.04));
    put(stick(0.045, 2.35).rotateX(Math.PI / 2).translate(0, 0.52, 0));
    for (const [r, turns, phase] of [[0.4, 7, 0], [0.33, 9, 2]]) {
      const at = Array.from({ length: turns * 10 + 1 }, (_, i) => {
        const a = (i / 10) * 6.283 + phase, k = r * (1 + (rand() - 0.5) * 0.18);
        return new THREE.Vector3(Math.cos(a) * k, 0.52 + Math.sin(a) * k, (i / (turns * 10) - 0.5) * 2.2);
      });
      put(dye(craggy(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), turns * 22, 0.007, 3), rand, 0, 1, 1), "#54463c"));
      // Barbs.
      for (let i = 3; i < at.length; i += 3) put(dye(craggy(new THREE.BoxGeometry(0.075, 0.008, 0.008), rand, 0, 1, 1), "#54463c").rotateZ(rand() * 3).rotateY(rand() * 3).translate(at[i].x, at[i].y, at[i].z));
    }
  },
  tree: dead(BARK, 5.6),
  charred: dead({ ...BARK, tint: "#2b2725" }, 5),
  /** A farmer's wall without mortar, a little tumbled at its ends. */
  drystone(_h, _p, rand, put, stones) {
    for (let row = 0; row < 5; row++) for (const s of [-1, 1]) for (let z = -1.45 - rand() * 0.1; z < 1.4; ) {
      const w = 0.24 + rand() * 0.3;
      if (Math.abs(z + w / 2) < 1.62 - row * 0.07) put(block(rand, 0.3, 0.17 + rand() * 0.02, w).rotateY((rand() - 0.5) * 0.12).rotateZ((rand() - 0.5) * 0.06).translate(s * (0.17 - row * 0.012), 0.08 + row * 0.172, z + w / 2), stones);
      z += w;
    }
    // Coping stones set on edge.
    for (let z = -1.3; z < 1.25; z += 0.15 + rand() * 0.05) put(block(rand, 0.44, 0.24, 0.12).rotateX((rand() - 0.5) * 0.35).translate(0, 0.97, z), stones);
    for (let i = 0; i < 13; i++) put(block(rand, 0.2 + rand() * 0.14, 0.15, 0.2 + rand() * 0.14).rotateY(rand() * 6).rotateZ((rand() - 0.5) * 0.6).translate((rand() - 0.5) * (i < 8 ? 0.6 : 1.4), 0.05 + (i % 3 === 0 && i < 8 ? 0.13 : 0), (i % 2 ? 1 : -1) * (1.5 + rand() * 0.42)), stones);
  },
  /** What shellfire leaves of a tree. */
  stump({ piles, earth }, _p, rand, put) {
    const h = 2.7 + rand() * 1.6, lean = (rand() - 0.5) * 0.14, bark = "#3d342d";
    limb(piles, { ...BARK, tint: "#6e6156" }, [new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(-lean * h * 0.4, h * 0.5, 0.04), new THREE.Vector3(-lean * h, h, 0)], 0.27, 0.17);
    for (let i = 0; i < 5; i++) put(dye(round(rand, 0.008, 0.07, 0.5 + rand() * 0.6, 5, 0.02), i % 2 ? "#8f7a5e" : bark).rotateZ(lean + (rand() - 0.5) * 0.25).translate(-lean * h + (rand() - 0.5) * 0.2, h + 0.1, (rand() - 0.5) * 0.2));
    for (const s of [-1, 1]) {
      const y = h * (0.55 + rand() * 0.2), x = -lean * y, long = 0.5 + rand() * 0.6;
      limb(piles, { ...BARK, tint: "#6e6156" }, [new THREE.Vector3(x, y, s * 0.1), new THREE.Vector3(x + 0.06, y + long * 0.35, s * long * 0.6), new THREE.Vector3(x, y + long * 0.9, s * long)], 0.08, 0.02);
    }
    put(heap(rand, 1.3, 0.2, 1.3), earth);
    for (let i = 0; i < 4; i++) put(dye(round(rand, 0.02, 0.05, 0.5 + rand() * 0.5, 5, 0.01), "#7d6a53").rotateZ(1.5).rotateY(rand() * 6).translate((rand() - 0.5) * 1.8, 0.05, (rand() - 0.5) * 1.8));
  },
  /** A small stone cottage with a tiled roof, its door towards the fight. */
  house({ piles }, p, rand) {
    const h: House = {
      x: p.x, z: p.z, turn: p.turn ?? 0, wide: 4.3, deep: 3.7, inner: null, ruin: 0, seed: Math.floor(rand() * 900), kind: "house",
      sides: [[{ at: -0.9, wide: 1, kind: "door" }, { at: 0.95, wide: 0.9, kind: "window" }], [{ at: 0, wide: 0.9, kind: "window" }], [{ at: 0, wide: 0.9, kind: "window" }], []],
    };
    buildHouse(piles, "hamlet", h);
  },
};

/** Builds one thing into the heaps (dressed stone goes into `stones`). False if it isn't one of these. */
export function buildThingAt(heaps: Heaps, p: Piece, rand: Rand, stones: Shape[]): boolean {
  const make = p.look && MAKE[p.look];
  if (!make) return false;
  const at = new THREE.Matrix4().makeRotationY(p.look === "chimney" ? (p.turn ?? 0) : (p.turn ?? (rand() - 0.5) * 0.12)).setPosition(p.x, 0, p.z);
  heaps.piles.at.copy(at);
  make(heaps, p, rand, (g, pile = heaps.plain) => void pile.push(g.applyMatrix4(at)), stones);
  heaps.piles.at.identity();
  return true;
}
/** The leaves of everything that grows (drawn by themselves). Trunks go in with the rest. */
export function growLeaves(heaps: Heaps, rand: Rand, blow: Blow, autumn: boolean): THREE.Object3D[] {
  const out = buildTrees(heaps.piles, heaps.trees, rand, blow);
  if (autumn) for (const m of out) ((m as THREE.Mesh).material as THREE.MeshLambertMaterial).color.setRGB(2.5, 0.95, 0.35);
  if (heaps.sprays.length) out.push(scatter(tuft(1, true), leafy("field", blow, 0.03), heaps.sprays));
  return out;
}
