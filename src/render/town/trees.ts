/** The trees and palms that grow in the towns: a real trunk and boughs, with leaves from photographs of branches. */
import * as THREE from "three";
import { frond, leafy, scatter, tuft, type Blow } from "../arena/plants";
import type { Thing } from "../../sim/town/plan";
import type { Rand } from "../arena/hewn";
import type { P3, Piles } from "./pile";

const BARK = { pic: "bark", tile: 1, tint: "#a89a88" }, PALM_BARK = { pic: "bark", tile: 0.8, tint: "#c2a888" };
type Leaf = { matrix: THREE.Matrix4; cell: number; color: THREE.Color };

/** A bent, tapering length of wood through some points. */
export function limb(piles: Piles, skin: typeof BARK, points: THREE.Vector3[], r0: number, r1: number) {
  const curve = new THREE.CatmullRomCurve3(points), n = 5 * (points.length - 1), sides = r0 > 0.1 ? 12 : 7, g = new THREE.TubeGeometry(curve, n, 1, sides), p = g.attributes.position, uv = g.attributes.uv, long = curve.getLength(), mid = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, mid);
    // Roots spread at the foot of a trunk.
    const u = i / n, r = r0 + (r1 - r0) * u + (r0 > 0.15 ? 0.16 * Math.exp(-u * 11) : 0);
    for (let k = 0; k <= sides; k++) {
      const j = i * (sides + 1) + k, knob = 1 + 0.07 * Math.sin(k * 2.5 + i * 0.7);
      p.setXYZ(j, mid.x + (p.getX(j) - mid.x) * r * knob, mid.y + (p.getY(j) - mid.y) * r, mid.z + (p.getZ(j) - mid.z) * r * knob);
      uv.setXY(j, (k / sides) * Math.max(1, Math.round(r0 * 6)), (u * long) / 1.4);
    }
  }
  g.computeVertexNormals();
  piles.shape(skin, g);
}

function broadleaf(piles: Piles, at: P3, rand: Rand, leaves: Leaf[]) {
  const high = 6 + rand() * 1.8, crown = 2.5 + rand() * 0.6, root = new THREE.Vector3(...at), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).add(root), kind = rand() < 0.6 ? 0 : 1, lean = (rand() - 0.5) * 0.5;
  const fork = v(lean * 0.6, high * 0.4, lean * 0.3);
  limb(piles, BARK, [v(0, -0.1, 0), v(lean * 0.2, high * 0.2, 0), fork], 0.27, 0.2);
  const heart = v(lean, high * 0.68, lean * 0.5), q = new THREE.Quaternion(), turn = new THREE.Euler();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + rand(), up = i === 6 ? 1 : 0.15 + rand() * 0.6, tip = v(Math.cos(a) * crown * (1 - up * 0.65), high * (0.58 + up * 0.32), Math.sin(a) * crown * (1 - up * 0.65));
    const elbow = fork.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, -0.25 + rand() * 0.4, 0));
    limb(piles, BARK, [fork, elbow, tip], 0.12, 0.03);
  }
  // Leaves sit on the outside of a lumpy ball, so there is daylight and bough inside it.
  for (let i = 0; i < 230; i++) {
    const y = 1 - 1.75 * ((i + 0.5) / 230), r = Math.sqrt(1 - y * y), a = i * 2.39996, lump = 0.8 + 0.22 * Math.sin(a * 3 + y * 5 + at[0]) + rand() * 0.16;
    const p = new THREE.Vector3(Math.cos(a) * r * crown, y * high * 0.33, Math.sin(a) * r * crown).multiplyScalar(lump).add(heart), size = 0.85 + rand() * 0.6;
    q.setFromEuler(turn.set((rand() - 0.5) * 1.7, rand() * 6.3, (rand() - 0.5) * 1.7));
    // Darker underneath and inside, as in any tree.
    const deep = 0.5 + 0.38 * (y * 0.5 + 0.5) + (lump - 0.8) * 0.5 + rand() * 0.16;
    leaves.push({ matrix: new THREE.Matrix4().compose(p.sub(new THREE.Vector3(0, size * 0.4, 0)), q, new THREE.Vector3(size, size, size)), cell: kind, color: new THREE.Color(deep * 1.02, deep * 0.86, deep * 0.62) });
  }
}

function palm(piles: Piles, at: P3, rand: Rand, fronds: Leaf[]) {
  const high = 5.5 + rand() * 2.5, a = rand() * 6.3, off = high * 0.12, v = (u: number) => new THREE.Vector3(at[0] + Math.cos(a) * off * Math.max(0, u) ** 1.7, at[1] + high * u, at[2] + Math.sin(a) * off * Math.max(0, u) ** 1.7);
  limb(piles, PALM_BARK, [v(-0.02), v(0.3), v(0.65), v(1)], 0.17, 0.12);
  // The stubs of old leaves all the way up.
  for (let i = 0; i < 46; i++) {
    const u = 0.12 + (i / 46) * 0.88, b = i * 2.4, p = v(u);
    piles.box(PALM_BARK, [p.x + Math.cos(b) * 0.16, p.y, p.z + Math.sin(b) * 0.16], [0.09, 0.15, 0.09], [Math.sin(b) * 0.5, 0, -Math.cos(b) * 0.5], 0.8 + rand() * 0.4, true);
  }
  const top = v(1), q = new THREE.Quaternion(), lift = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(1, 0, 0);
  for (let i = 0; i < 44; i++) {
    const old = i / 44, dead = i > 37, s = (2.5 + rand() * 0.6) * (dead ? 0.8 : 1);
    q.setFromAxisAngle(up, i * 2.39996 + rand() * 0.3).multiply(lift.setFromAxisAngle(side, -0.75 + old * 1.75 + (rand() - 0.5) * 0.2));
    const tone = 0.75 + rand() * 0.4;
    fronds.push({ matrix: new THREE.Matrix4().compose(top, q, new THREE.Vector3(s * 0.75, s, s)), cell: 3, color: dead ? new THREE.Color(1.9 * tone, 1.3 * tone, 0.75 * tone) : new THREE.Color(tone, tone, tone) });
  }
}

/** Trunks go in with the rest of the town; the leaves are drawn by themselves. */
export function buildTrees(piles: Piles, things: Thing[], rand: Rand, blow: Blow): THREE.Object3D[] {
  const leaves: Leaf[] = [], fronds: Leaf[] = [], out: THREE.Object3D[] = [];
  for (const t of things) {
    if (t.what === "tree") broadleaf(piles, [t.x, 0, t.z], rand, leaves);
    if (t.what === "palm") palm(piles, [t.x, 0, t.z], rand, fronds);
  }
  if (leaves.length) out.push(scatter(tuft(2, true), leafy("foliage", blow, 0.05), leaves));
  if (fronds.length) out.push(scatter(frond(), leafy("foliage", blow, 0.09), fronds));
  return out;
}
