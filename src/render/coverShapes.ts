/**
 * The logs, walls, boulders, trees and pillars that fighters hide behind in a gun duel. The fight only knows where
 * each piece is, whether it is low or tall, and whether it is wood or stone; here it gets a shape that suits the place.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Piece } from "../sim/cover/ground";
import type { Look } from "../sim/cover/things";
import { picture, scannedRocks } from "./arena/load";
import { noise3 } from "./arena/noise";
import type { Place } from "./arena/places";
import type { Blow } from "./arena/plants";
import { ashes, buildThingAt, growLeaves, newHeaps } from "./coverThings";
import type { Obstacles } from "./duelRagdoll";
import type { Solid } from "./town/solid";
import { block, ledge, standingStone, stoneMaterial, type Rand } from "./arena/hewn";

/** Half the size of a piece as it is seen from the fighters' ends (metres): how thick along the fight line, how wide across it. */
export interface Bulk { thick: number; wide: number; high: number }

/** What each kind of piece looks like. The size of a shape is fixed here, so the fighters know how close they can get. */
type Shape = Look;
const BULK: Record<Shape, Bulk> = {
  logs: { thick: 0.42, wide: 1.05, high: 1.0 },
  wall: { thick: 0.32, wide: 1.05, high: 1.02 },
  boulder: { thick: 0.62, wide: 0.95, high: 1.02 },
  tree: { thick: 0.34, wide: 0.34, high: 6 },
  stone: { thick: 0.32, wide: 0.42, high: 2.5 },
  leafy: { thick: 0.34, wide: 0.34, high: 6 },
  palm: { thick: 0.26, wide: 0.26, high: 6 },
  bamboo: { thick: 0.5, wide: 0.55, high: 6 },
  barrels: { thick: 0.6, wide: 0.7, high: 0.95 },
  crates: { thick: 0.42, wide: 0.92, high: 1.0 },
  hay: { thick: 0.9, wide: 0.9, high: 1.15 },
  ruin: { thick: 0.24, wide: 1.1, high: 1.1 },
  chimney: { thick: 0.5, wide: 0.56, high: 3.5 },
  charred: { thick: 0.34, wide: 0.34, high: 5 },
  drystone: { thick: 0.34, wide: 1.45, high: 1.05 },
  breastwork: { thick: 0.44, wide: 1.32, high: 1.0 },
  stump: { thick: 0.32, wide: 0.32, high: 3 },
  wire: { thick: 0.55, wide: 1.15, high: 0.9 },
  house: { thick: 2.6, wide: 2.3, high: 5 },
};
/** Places with old walls get walls to hide behind; the rest get boulders. */
const WALLED = /^(pass|desert|jungle|sands|noman|castle|wall)$/;
export const shapeOf = (p: Piece, place: string): Shape => p.look ?? (p.stuff === "wood" ? (p.tall ? "tree" : "logs") : p.tall ? "stone" : WALLED.test(place) ? "wall" : "boulder");
export const bulkOf = (p: Piece, place: string): Bulk => BULK[shapeOf(p, place)];

/** How far from the middle of the piece its surface is, in the direction (dx, dz). */
export function surface(b: Bulk, dx: number, dz: number): number {
  const n = Math.hypot(dx, dz) || 1;
  return 1 / Math.hypot(dx / n / b.thick, dz / n / b.wide);
}

/** Keeps a falling body or a dropped weapon out of the houses and the cover. */
export function obstaclesAmong(solid: Solid | null, pieces: Piece[], place: string): Obstacles {
  const cover = pieces.map((p) => ({ p, bulk: bulkOf(p, place) }));
  return (at, r) => {
    solid?.keepOut(at, r);
    for (const { p, bulk } of cover) {
      const dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz) || 1e-3, need = surface(bulk, dx, dz) + r;
      if (d < need && at.y < bulk.high) (at.x = p.x + (dx / d) * need), (at.z = p.z + (dz / d) * need);
    }
  };
}

/** A length of tree trunk standing on end, with bark laid round it. */
function trunk(rand: Rand, thick: number, long: number, taper: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(thick * taper, thick, long, 18, Math.ceil(long * 4), true), p = g.attributes.position, uv = g.attributes.uv, k = rand() * 9;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), up = y / long + 0.5, bump = 1 + noise3(p.getX(i) * 1.4 + k, y * 0.3 + k, p.getZ(i) * 1.4) * 0.16;
    p.setXYZ(i, p.getX(i) * bump, y, p.getZ(i) * bump);
    uv.setXY(i, uv.getX(i) * 2, up * long * 0.62);
  }
  g.computeVertexNormals();
  return g;
}

/** A dead tree: roots spreading at the foot, a trunk that leans a little, bare broken branches. */
function tree(rand: Rand, b: Bulk): THREE.BufferGeometry[] {
  const parts = [trunk(rand, b.wide, b.high, 0.55).translate(0, b.high / 2 - 0.1, 0)], lean = rand() * 6.28;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.28 + rand() * 0.5;
    parts.push(trunk(rand, 0.15, 0.85, 0.35).translate(0, 0.42, 0).rotateZ(-1.12).translate(b.wide * 0.55, 0.2, 0).rotateY(a));
  }
  for (let i = 0; i < 7; i++) {
    const long = 0.8 + rand() * 1.5, y = 2.6 + (i / 7) * (b.high - 3) + rand() * 0.3;
    parts.push(trunk(rand, 0.085 + rand() * 0.05, long, 0.3).translate(0, long / 2, 0).rotateZ(-0.6 - rand() * 0.6).translate(b.wide * 0.4, y, 0).rotateY(lean + i * 2.3));
  }
  for (const g of parts) g.applyMatrix4(new THREE.Matrix4().makeShear(0, 0, Math.cos(lean) * 0.03, 0, Math.sin(lean) * 0.03, 0));
  return parts;
}

/** Felled trunks stacked two and one. The sawn faces go in `ends`. */
function logs(rand: Rand, b: Bulk, ends: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  const r = b.high / 3.55;
  return [[-r * 0.62, r * 0.92], [r * 0.62, r * 0.9], [0, r * 2.5]].map(([x, y], i) => {
    const thick = r * (0.98 + rand() * 0.08), long = b.wide * 2 * (i === 2 ? 0.86 : 0.95 + rand() * 0.08), tilt = Math.PI / 2 + (rand() - 0.5) * 0.05, along = (rand() - 0.5) * 0.12, spin = rand() * 6;
    for (const end of [1, -1]) ends.push(new THREE.CircleGeometry(thick * (end > 0 ? 0.92 : 1) * 1.03, 18).rotateZ(spin).rotateX((-end * Math.PI) / 2).translate(0, end * (long / 2 - 0.012), 0).rotateX(tilt).translate(x, y, along));
    return trunk(rand, thick, long, 0.92).rotateX(tilt).translate(x, y, along);
  });
}

/** The end of a sawn log: rings, a few cracks, a dark rim of bark. */
function sawn(rand: Rand): THREE.CanvasTexture {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, n = 256, m = n / 2;
  c.width = c.height = n;
  g.fillStyle = "#3a2c1f";
  g.fillRect(0, 0, n, n);
  for (let r = m * 0.92; r > 2; r -= 2.5 + rand() * 4) {
    const v = 0.75 + rand() * 0.4;
    g.fillStyle = `rgb(${138 * v},${108 * v},${74 * v})`;
    g.beginPath();
    g.ellipse(m + rand() * 2, m + rand() * 2, r, r * (0.97 + rand() * 0.03), rand() * 3, 0, 7);
    g.fill();
  }
  g.strokeStyle = "rgba(40,28,18,0.7)";
  for (let i = 0; i < 6; i++) {
    const a = rand() * 6.28, long = m * (0.35 + rand() * 0.5);
    g.lineWidth = 1 + rand() * 1.5;
    g.beginPath();
    g.moveTo(m, m);
    g.lineTo(m + Math.cos(a) * long, m + Math.sin(a) * long);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A stump of an old wall. */
function wall(rand: Rand, b: Bulk): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 3; row++) {
    const h = b.high / 3;
    for (let z = -b.wide + (row % 2 ? 0.05 : 0); z < b.wide - 0.15; ) {
      const w = Math.min(0.42 + rand() * 0.4, b.wide - z);
      out.push(block(rand, b.thick * 2 * (0.92 + rand() * 0.08), h, w * 0.98).rotateY((rand() - 0.5) * 0.05).translate(0, h * (row + 0.5), z + w / 2));
      z += w;
    }
  }
  for (let i = 0; i < 4; i++) out.push(block(rand, 0.26 + rand() * 0.2, 0.2, 0.3).rotateY(rand() * 3).rotateZ((rand() - 0.5) * 0.7).translate((rand() < 0.5 ? -1 : 1) * (b.thick + 0.2), 0.08, (rand() - 0.5) * 2 * b.wide));
  return out;
}

/** One of the scanned rocks, squashed to the size wanted. */
function boulder(rand: Rand, b: Bulk): THREE.BufferGeometry {
  const rocks = scannedRocks(), rock = rocks[Math.floor(rand() * rocks.length)], g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(rock.position.slice(), 3));
  g.setAttribute("uv", new THREE.BufferAttribute(rock.uv.slice(), 2));
  g.setIndex(new THREE.BufferAttribute(rock.index.slice(), 1));
  g.computeBoundingBox();
  const size = g.boundingBox!.getSize(new THREE.Vector3()), mid = g.boundingBox!.getCenter(new THREE.Vector3());
  g.translate(-mid.x, -g.boundingBox!.min.y, -mid.z).scale((b.thick * 2) / size.x, (b.high + 0.32) / size.y, (b.wide * 2) / size.z).translate(0, -0.32, 0); // sunk in, for its rim curls up
  g.computeVertexNormals();
  return g;
}

/** Everything solid, and (without a shadow on the ground) the leaves on the trees and the ash. */
export function buildCover(place: Place, pieces: Piece[], rand: Rand, blow: Blow): { object: THREE.Group; leaves: THREE.Object3D[] } {
  const all = new THREE.Group(), piles: Record<"stone" | "bark" | "rocks", THREE.BufferGeometry[]> = { stone: [], bark: [], rocks: [] };
  const snowy = place.snow > 0, snow: THREE.BufferGeometry[] = [], sawnEnds: THREE.BufferGeometry[] = [], heaps = newHeaps();
  for (const p of pieces) {
    if (buildThingAt(heaps, p, rand, piles.stone)) continue;
    const shape = shapeOf(p, place.id), b = BULK[shape], turn = p.turn ?? (rand() - 0.5) * 0.2, ends: THREE.BufferGeometry[] = [];
    const parts = shape === "tree" ? tree(rand, b) : shape === "logs" ? logs(rand, b, ends) : shape === "wall" ? wall(rand, b) : shape === "boulder" ? [boulder(rand, b)] : [standingStone(rand, b.wide * 2.1, b.high + 0.2, b.thick * 2.1).rotateY(Math.PI / 2).translate(0, -0.15, 0)];
    if (snowy && shape === "wall") parts.length && snow.push(ledge(rand, b.thick * 1.9, 0.08, b.wide * 1.9).rotateY(turn).translate(p.x, b.high + 0.02, p.z));
    piles[shape === "tree" || shape === "logs" ? "bark" : shape === "boulder" ? "rocks" : "stone"].push(...parts.map((g) => g.rotateY(turn).translate(p.x, 0, p.z)));
    sawnEnds.push(...ends.map((g) => g.rotateY(turn).translate(p.x, 0, p.z)));
  }
  for (const name of ["stone", "bark", "rocks"] as const) {
    if (!piles[name].length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(piles[name]), stoneMaterial(name === "bark" ? { ...place, stone: "#a39a8c" } : place, name));
    mesh.castShadow = mesh.receiveShadow = true;
    all.add(mesh);
  }
  if (sawnEnds.length) {
    const mesh = new THREE.Mesh(mergeGeometries(sawnEnds), new THREE.MeshLambertMaterial({ map: sawn(rand) }));
    mesh.receiveShadow = true;
    all.add(mesh);
  }
  if (snow.length) all.add(new THREE.Mesh(mergeGeometries(snow), new THREE.MeshLambertMaterial({ color: new THREE.Color(...place.tint[0]).multiplyScalar(1.6) })));
  if (place.ash) for (let i = 0; i < 26; i++) {
    const a = rand() * 6.3, far = 2 + rand() * 20;
    heaps.ash.push(ashes(rand, 1.2 + rand() * 2.4, i % 3 ? "#b5aca6" : "#2e2826").translate(Math.cos(a) * far * 1.2, 0.016 + i * 0.0006, Math.sin(a) * far * 0.6));
  }
  const leaves = growLeaves(heaps, rand, blow, place.id === "wall"), more: [THREE.BufferGeometry[], THREE.Material][] = [
    [heaps.plain, new THREE.MeshLambertMaterial({ vertexColors: true })],
    [heaps.earth, new THREE.MeshLambertMaterial({ map: picture(place.ground[0]), color: new THREE.Color(...place.tint[0]) })],
    [heaps.embers, new THREE.MeshBasicMaterial({ color: "#ff6a22" })],
  ];
  for (const mesh of heaps.piles.meshes()) all.add(mesh);
  for (const [shapes, material] of more) {
    if (!shapes.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(shapes), material);
    mesh.castShadow = mesh.receiveShadow = true;
    all.add(mesh);
  }
  if (heaps.ash.length) {
    const mesh = new THREE.Mesh(mergeGeometries(heaps.ash), new THREE.MeshLambertMaterial({ map: picture(place.ground[0]), vertexColors: true, transparent: true, depthWrite: false }));
    mesh.receiveShadow = true;
    leaves.push(mesh);
  }
  return { object: all, leaves };
}
