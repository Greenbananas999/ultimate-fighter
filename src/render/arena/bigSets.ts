/** What stands about in the twelve bigger places: fishing huts, bamboo, boats, sandbags, corn stooks, a tilt for jousting and so on. */
import * as THREE from "three";
import { block, craggy, standingStone, type Rand } from "./hewn";
import { dye, hands, lantern, rack, round, shrineGate, type Kit } from "./sets";

type Shape = THREE.BufferGeometry;
const WOOD = "#6b5038", GREY = "#7d7466";

const beam = (rand: Rand, w: number, h: number, d: number, color = WOOD) => dye(craggy(new THREE.BoxGeometry(w, h, d, 2, 2, 2), rand, 0.008, 2, 1), color);
const rod = (rand: Rand, r: number, long: number, color = WOOD) => dye(round(rand, r * 0.85, r, long, 8, 0.004), color);
/** Something round, from its outline: [radius, height] from the bottom up. */
const turned = (rand: Rand, outline: [number, number][], color: string, sides = 20) => dye(craggy(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), sides), rand, 0.01, 1.5, 1), color);

/** A post-and-rail fence, `long` metres of it. */
function fence(rand: Rand, long: number, color = GREY): Shape[] {
  const out: Shape[] = [], n = Math.round(long / 2);
  for (let i = 0; i <= n; i++) out.push(rod(rand, 0.07, 1.3, color).rotateZ((rand() - 0.5) * 0.12).translate((i / n - 0.5) * long, 0.62, 0));
  for (let i = 0; i < n; i++) for (const y of [0.5, 0.98]) out.push(rod(rand, 0.045, long / n + 0.3, color).rotateZ(Math.PI / 2 + (rand() - 0.5) * 0.07).translate(((i + 0.5) / n - 0.5) * long, y, 0.07));
  return out;
}
function barrel(rand: Rand): Shape[] {
  return [turned(rand, [[0.01, 0.9], [0.3, 0.9], [0.31, 0.92], [0.37, 0.6], [0.38, 0.46], [0.37, 0.3], [0.31, 0]].reverse() as [number, number][], "#7a5534"), ...[0.18, 0.72].map((y) => turned(rand, [[0.345, y], [0.372, y + 0.01], [0.372, y + 0.06], [0.345, y + 0.07]], "#45403c"))];
}
const crate = (rand: Rand, s: number): Shape[] => [beam(rand, s, s * 0.8, s * 0.8, "#8a6a45").translate(0, s * 0.4, 0), ...[-0.45, 0.45].map((x) => beam(rand, s * 0.1, s * 0.86, s * 0.86, "#6d5236").translate(x * s, s * 0.41, 0))];
/** A ship's boat drawn up on the sand. */
function boat(rand: Rand): Shape[] {
  const long = 4.6, g = new THREE.PlaneGeometry(1, 1, 28, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, a = p.getY(i) * Math.PI, half = 0.82 * Math.max(0.03, 1 - Math.abs(u) ** 2.6), keel = 0.22 * u ** 4;
    p.setXYZ(i, (u * long) / 2, 0.72 + 0.28 * u * u - Math.cos(a) * (0.72 + 0.28 * u * u - keel) * (Math.abs(a) < 1.56 ? 1 : 0), Math.sin(a) * half);
  }
  g.computeVertexNormals();
  const inner = g.clone().scale(0.985, 1, 0.95).translate(0, 0.03, 0), turn = inner.index!;
  for (let i = 0; i < turn.count; i += 3) {
    const k = turn.getX(i);
    turn.setX(i, turn.getX(i + 1));
    turn.setX(i + 1, k);
  }
  inner.computeVertexNormals();
  return [dye(craggy(g, rand, 0.004, 1, 1), "#3f5f66"), dye(craggy(inner, rand, 0.004, 1, 1), "#8a6a48"), ...[-1.1, 0, 1.1].map((x) => beam(rand, 0.24, 0.05, 1.4, "#93724e").translate(x, 0.55, 0)), rod(rand, 0.03, 2.6, "#a58460").rotateZ(1.5).translate(0.2, 0.68, 0.25)];
}
/** Bamboo canes, jointed, leaning apart. */
export function canes(rand: Rand, count: number): Shape[] {
  return Array.from({ length: count }, () => {
    const h = 5 + rand() * 4, g = new THREE.CylinderGeometry(0.03, 0.055, h, 7, 24).translate(0, h / 2, 0), p = g.attributes.position, a = rand() * 6.3, bow = 0.25 + rand() * 0.6;
    for (let i = 0; i < p.count; i++) {
      const u = Math.max(0, p.getY(i) / h), ring = Math.round(u * 24) % 2 ? 1 : 1.2;
      p.setXYZ(i, p.getX(i) * ring + Math.sin(a) * bow * u ** 2.4 * 2, p.getY(i), p.getZ(i) * ring + Math.cos(a) * bow * u ** 2.4 * 2);
    }
    g.computeVertexNormals();
    return dye(craggy(g, rand, 0.001, 1, 1), rand() < 0.2 ? "#b3a55c" : "#7f9440").translate((rand() - 0.5) * 1.6, 0, (rand() - 0.5) * 1.2);
  });
}
/** A round tent, striped, with a pennant. */
function pavilion(rand: Rand, color: string): Shape[] {
  const out: Shape[] = [], sides = 16;
  for (let k = 0; k < sides; k++) {
    const slice = new THREE.LatheGeometry([[1.95, 0], [1.85, 1.95], [2.1, 1.9], [2.08, 2.1], [1.1, 3], [0.03, 4.3]].map(([r, y]) => new THREE.Vector2(r, y)), 2, (k / sides) * Math.PI * 2, (Math.PI * 2) / sides);
    out.push(dye(craggy(slice, rand, 0.01, 1, 1), k % 2 ? color : "#e6ddc8"));
  }
  return [...out, rod(rand, 0.04, 1.2).translate(0, 4.8, 0), dye(craggy(new THREE.BoxGeometry(0.9, 0.34, 0.02, 6, 2, 1), rand, 0.02, 2, 1), color).translate(0.48, 5.15, 0)];
}
/** A long low wall of sandbags. */
export function sandbags(rand: Rand, long: number, rows: number): Shape[] {
  const out: Shape[] = [], n = Math.round(long / 0.62);
  for (let y = 0; y < rows; y++) for (let i = 0; i < n - (y % 2); i++) for (const z of y ? [0] : [-0.16, 0.2]) {
    out.push(dye(craggy(new THREE.SphereGeometry(0.5, 10, 7).scale(0.72, 0.26, 0.42), rand, 0.02, 2, 1), ["#8f7f5e", "#7d6f52", "#9a8a68"][Math.floor(rand() * 3)]).rotateY((rand() - 0.5) * 0.3).translate((i - (n - 1) / 2 + (y % 2) * 0.5) * 0.62, 0.11 + y * 0.2, z));
  }
  return out;
}
/** Barbed wire between crooked posts. */
function wire(rand: Rand, long: number): Shape[] {
  const out: Shape[] = [], n = Math.round(long / 1.9);
  for (let i = 0; i <= n; i++) out.push(rod(rand, 0.045, 1.45, "#564636").rotateZ((rand() - 0.5) * 0.35).rotateX((rand() - 0.5) * 0.3).translate((i / n - 0.5) * long, 0.62, 0));
  class Coil extends THREE.Curve<THREE.Vector3> {
    constructor(private r: number, private y: number) { super(); }
    override getPoint(u: number, to = new THREE.Vector3()) {
      const a = u * long * 5.2;
      return to.set((u - 0.5) * long + Math.sin(a * 2) * 0.05, this.y + Math.sin(a) * this.r, Math.cos(a) * this.r);
    }
  }
  for (const [r, y] of [[0.38, 0.45], [0.27, 0.85]]) out.push(dye(craggy(new THREE.TubeGeometry(new Coil(r, y), Math.round(long * 22), 0.008, 3), rand, 0, 1, 1), "#4a3c33"));
  return out;
}
/** Sheaves of corn leaning together. */
function stook(rand: Rand): Shape[] {
  return Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2;
    return turned(rand, [[0.26, 0], [0.17, 0.42], [0.11, 0.72], [0.2, 1.0], [0.27, 1.24], [0.02, 1.34]], ["#c79a4a", "#b98a3e", "#d3aa58"][i % 3], 9).rotateX(-0.26).translate(0, 0, 0.4).rotateY(a);
  });
}
const cairn = (rand: Rand, many: number, wide: number): Shape[] => Array.from({ length: many }, (_, i) => {
  const u = i / many, a = i * 2.4, r = wide * (1 - u) ** 0.8;
  return craggy(new THREE.SphereGeometry(0.5, 9, 7).scale(0.6 - u * 0.25, 0.36, 0.5 - u * 0.2), rand, 0.09, 1.4, 1.4).translate(Math.sin(a) * r, 0.12 + u * wide * 1.35, Math.cos(a) * r);
});
/** Six-sided columns of black rock, as cooled lava leaves them. */
const basalt = (rand: Rand, many: number, tall: number): Shape[] => Array.from({ length: many }, (_, i) => {
  const a = i * 2.4, r = 0.42 * Math.sqrt(i), h = tall * Math.max(0.15, 1 - r / 2.4) * (0.75 + rand() * 0.4);
  return craggy(new THREE.CylinderGeometry(0.4, 0.42, h, 6, 4).translate(0, h / 2, 0), rand, 0.03, 1.2, 1.4).translate(Math.sin(a) * r * 1.5, 0, Math.cos(a) * r * 1.5);
});
/** A hut of planks, where somebody fishes through the ice. */
function hut(rand: Rand): Shape[] {
  const out: Shape[] = [], w = 2.4, d = 1.9, h = 1.9;
  for (let x = -w / 2 + 0.12; x < w / 2; x += 0.24) for (const z of [-d / 2, d / 2]) if (z < 0 || Math.abs(x - 0.5) > 0.36) out.push(beam(rand, 0.225, h + rand() * 0.04, 0.05, "#7b5c40").translate(x, h / 2, z));
  for (let z = -d / 2 + 0.12; z < d / 2; z += 0.24) for (const x of [-w / 2, w / 2]) out.push(beam(rand, 0.05, h + 0.55 * (1 - Math.abs(z) / (d / 2)), 0.225, "#745539").translate(x, (h + 0.55 * (1 - Math.abs(z) / (d / 2))) / 2, z));
  for (const s of [-1, 1]) out.push(beam(rand, w + 0.4, 0.13, 1.28, "#dfe6f0").rotateX(s * 0.52).translate(0, h + 0.36, s * 0.52));
  return [...out, beam(rand, 0.72, 1.7, 0.05, "#4d3a2a").rotateY(0.7).translate(0.42, 0.86, d / 2 + 0.22), rod(rand, 0.07, 1.1, "#3a3633").translate(-0.7, h + 0.7, -0.3)];
}
/** The barrier two knights ride along, painted in two colours. */
function tilt(rand: Rand, long: number): Shape[] {
  const out: Shape[] = [], n = Math.round(long / 1.5);
  for (let i = 0; i < n; i++) out.push(beam(rand, 1.46, 1.05, 0.06, i % 2 ? "#a32a1c" : "#e2d8c0").translate((i - (n - 1) / 2) * 1.5, 0.72, 0), rod(rand, 0.06, 1.5).translate((i - n / 2) * 1.5, 0.7, 0));
  return out;
}

/** Put down whatever belongs to this place. (Distances are multiplied by the size of the place.) */
export function buildBigSet(kit: Kit): void {
  const { place, rand, plain, huge, spot, way } = kit, { stand, bank, wall } = hands(kit), id = place.id;
  const set = (parts: Shape[], turn: number, r: number, room: number, face = 0) => stand(parts, turn, r, room, face, 0.05, plain);
  const boulders = (turn: number, r: number, list: [number, number, number][]) => {
    const [x, z] = spot(turn, r);
    for (const [dx, dz, s] of list) if (way(x + dx, z + dz)) huge.push([x + dx, z + dz, s * (0.85 + rand() * 0.3)]);
  };

  if (id === "ice") {
    set(hut(rand), 5.35, 14.6, 1.8, 0.4);
    set(hut(rand), 0.62, 16.5, 1.8, -0.5);
    set(barrel(rand), 5.52, 14.0, 0.5);
    set(crate(rand, 0.7), 5.2, 13.9, 0.6, 0.5);
    set(boat(rand), 3.55, 15.2, 2.4, 0.5);
    for (const [turn, r] of [[5.7, 16], [2.9, 16.5], [1.1, 17]]) bank(turn, r, 4.5, 0.5, 2.4);
  }
  if (id === "bamboo") {
    for (const [turn, r] of [[5.0, 15.2], [5.62, 15.8], [0.42, 15.4], [0.95, 16.5], [2.85, 15.6], [3.35, 16.4], [3.9, 15.8], [4.45, 17]]) set(canes(rand, 7 + Math.floor(rand() * 4)), turn, r, 1.1);
    set(shrineGate(rand), 5.32, 16.4, 2.7);
    for (const [turn, r] of [[5.2, 14.6], [5.44, 14.6], [3.12, 14.8]]) stand(lantern(rand), turn, r, 0.6, (rand() - 0.5) * 0.3);
  }
  if (id === "heath") {
    for (const [turn, r, h] of [[5.05, 14.8, 2.4], [5.22, 15.5, 3.1], [5.4, 15.2, 2.2], [5.58, 15.9, 2.8], [0.5, 15.5, 2.3], [3.2, 15.2, 2.7], [3.42, 15.9, 1.6]]) stand([standingStone(rand, 0.8 + rand() * 0.35, h, 0.4).rotateZ((rand() - 0.5) * 0.24)], turn, r, 0.7, (rand() - 0.5) * 0.5);
    stand(cairn(rand, 60, 1.15), 0.85, 16, 1.4);
    wall(2.75, 16.5, 5, 0.9);
    wall(4.2, 17, 5, 1);
  }
  if (id === "beach") {
    set(boat(rand), 5.3, 14.8, 2.4, 0.5);
    for (const [turn, r] of [[5.62, 14.6], [5.68, 15], [3.3, 15.2]]) set(barrel(rand), turn, r, 0.5);
    set(barrel(rand).map((g) => g.rotateX(Math.PI / 2).translate(0, 0.36, 0)), 5.56, 15.1, 0.7, 0.6);
    set(crate(rand, 0.9), 5.76, 14.8, 0.7, 0.3);
    set(crate(rand, 0.7), 3.22, 15.6, 0.6, 0.9);
    boulders(0.7, 17, [[0, 0, 2.4], [1.9, 0.5, 1.7], [-1.6, 0.7, 1.4]]);
    boulders(3.9, 17.5, [[0, 0, 2.6], [2.1, 0.3, 1.6]]);
  }
  if (id === "lava") {
    for (const [turn, r, many, tall] of [[5.05, 15.6, 16, 3.4], [5.62, 16.4, 20, 4.4], [0.5, 16, 14, 2.8], [2.9, 16, 18, 3.6], [3.5, 15.8, 12, 2.4], [4.4, 17, 16, 3], [1.3, 17, 14, 3]]) stand(basalt(rand, many, tall), turn, r, 1.9);
    boulders(5.34, 17, [[0, 0, 2.6], [2, 0.8, 1.8]]);
  }
  if (id === "poppies") {
    for (const [turn, r, long] of [[5.1, 15.2, 8], [5.75, 15.6, 7], [0.7, 15.4, 8], [2.9, 15.4, 9], [3.7, 16, 7]]) set(fence(rand, long), turn, r, long / 2.4, (rand() - 0.5) * 0.3);
    set(barrel(rand), 5.42, 14.7, 0.5);
    set(crate(rand, 0.8), 5.48, 14.9, 0.6, 0.4);
  }
  if (id === "steppe") {
    // Carved stones over old graves, a heap of stones with blue cloths on it, and rails to tie horses to.
    for (const [turn, r, h] of [[5.1, 14.6, 1.5], [5.2, 15, 1.9], [5.3, 14.7, 1.3], [3.3, 14.8, 1.8], [0.55, 15, 1.6]]) stand([standingStone(rand, 0.5, h, 0.32).rotateZ((rand() - 0.5) * 0.2)], turn, r, 0.5, (rand() - 0.5) * 0.4);
    stand(cairn(rand, 90, 1.6), 5.66, 15.6, 1.8);
    set([0, 1, 2, 3, 4].flatMap((i) => [rod(rand, 0.035, 2.6).rotateZ((i - 2) * 0.13).translate((i - 2) * 0.18, 3, 0), dye(craggy(new THREE.BoxGeometry(0.16, 0.8, 0.02, 2, 6, 1), rand, 0.02, 2, 1), i % 2 ? "#2f62a8" : "#4a86c8").translate((i - 2) * 0.46, 3.5, 0.03)]), 5.66, 15.61, 0.3);
    for (const [turn, r] of [[0.85, 15.6], [2.8, 15.8]]) set(fence(rand, 4, WOOD), turn, r, 1.8);
  }
  if (id === "canyon") {
    boulders(5.2, 16.6, [[0, 0, 4], [2.9, 0.7, 2.8], [-2.5, 0.9, 3], [0.9, -2, 2.1]]);
    boulders(3.3, 17, [[0, 0, 3.8], [-2.8, 0.4, 2.6], [2.2, -1, 2]]);
    boulders(0.6, 16.5, [[0, 0, 3], [2, 1, 2.1]]);
    boulders(4.4, 17.5, [[0, 0, 3.4], [1.8, 1.6, 2]]);
    for (const [turn, r] of [[5.6, 15.2], [2.85, 15.4]]) set([rod(rand, 0.09, 1.7).translate(0, 0.8, 0), beam(rand, 1.1, 0.3, 0.05, "#8c6c4a").rotateZ(0.09).translate(0.1, 1.35, 0.1)], turn, r, 0.4);
  }
  if (id === "noman") {
    for (const [turn, r, long, rows] of [[5.05, 14.4, 5.6, 4], [5.75, 14.8, 5, 3], [0.6, 14.6, 5.6, 4], [2.85, 14.5, 6, 4], [3.6, 14.8, 5, 3]]) set(sandbags(rand, long, rows), turn, r, long / 2.2, (rand() - 0.5) * 0.3);
    for (const [turn, r] of [[5.4, 15.4], [0.95, 15.8], [2.45, 15.8], [3.22, 15.6], [4.2, 16], [1.7, 16]]) set(wire(rand, 9), turn, r, 3, (rand() - 0.5) * 0.3);
    for (const [turn, r] of [[5.22, 14], [3.42, 14.2]]) set(crate(rand, 0.8), turn, r, 0.6, rand());
    for (const [turn, r, h] of [[5.55, 16.6, 4.2], [0.3, 16.8, 3], [3.05, 17, 5], [4.6, 17, 3.6]]) set([dye(round(rand, 0.12, 0.3, h, 11, 0.05), "#3d342d").rotateZ((rand() - 0.5) * 0.2).translate(0, h / 2, 0), dye(round(rand, 0.03, 0.1, 1.3, 7, 0.02), "#3d342d").rotateZ(0.9).translate(-0.5, h * 0.75, 0)], turn, r, 0.6);
  }
  if (id === "harvest") {
    for (let i = 0; i < 22; i++) set(stook(rand), 5.0 + (i % 11) * 0.09 + (i < 11 ? 0 : 3.6), 14.2 + (i % 3) * 1.5, 0.8);
    for (const [turn, r] of [[0.8, 15.6], [2.0, 16]]) set(fence(rand, 8), turn, r, 3.4);
    set([turned(rand, [[1.7, 0], [2.1, 1.1], [1.5, 2.4], [0.5, 3.3], [0.05, 3.7]], "#bd9244", 22), rod(rand, 0.04, 1.2).translate(0, 4, 0)], 0.45, 17, 2.2);
  }
  if (id === "castle") {
    set(tilt(rand, 13.5), 5.35, 15.2, 5.5);
    for (const [turn, r, color] of [[4.85, 17, "#a32a1c"], [5.85, 17.2, "#28488c"], [0.45, 16.8, "#c08a24"], [3.05, 16.8, "#2c6b38"], [3.45, 17.4, "#a32a1c"]] as [number, number, string][]) set(pavilion(rand, color), turn, r, 2.4);
    for (const [turn, r] of [[0.7, 15.4], [3.75, 15.6]]) set(rack(rand), turn, r, 1.4);
  }
  if (id === "wall") {
    for (const [turn, r, long, high] of [[5.1, 15.6, 6, 1.7], [5.65, 16.2, 6, 2.5], [0.55, 16, 5.6, 1.4], [3.0, 16, 6, 2.1], [3.6, 16.6, 5, 1.3], [4.4, 17, 5, 1.8]]) wall(turn, r, long, high);
    for (let i = 0; i < 20; i++) stand([block(rand, 0.42, 0.24, 0.3).rotateX((rand() - 0.5) * 0.7).rotateZ((rand() - 0.5) * 0.7).translate(0, 0.1, 0)], [5.1, 5.65, 3.0][i % 3] + (rand() - 0.5) * 0.3, 14 + rand() * 1.2, 0.3, rand() * 6, -0.02);
    set(rack(rand), 5.38, 15, 1.4);
  }
}
