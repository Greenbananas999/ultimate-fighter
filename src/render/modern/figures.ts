/** Low-poly riflemen of the 1940s in a handful of poses. One shape per pose, shared by every man on a side. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Company } from "../../data/companies";

export type Figure = "walkA" | "walkB" | "runA" | "runB" | "kneel" | "prone" | "fallen" | "handsUp";
export const FIGURES: Figure[] = ["walkA", "walkB", "runA", "runB", "kneel", "prone", "fallen", "handsUp"];
type P = [number, number, number];

const SKIN = "#c99a76", WOOD = "#5a3b22", STEEL = "#26282a", BOOT = "#33261c";

function paint(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}
const UP = new THREE.Vector3(0, 1, 0);
/** A limb or barrel from one point to another. */
function rod(a: P, b: P, r: number, hex: string, r2 = r): THREE.BufferGeometry {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length();
  const g = new THREE.CylinderGeometry(r2, r, len, 6).translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  return paint(g.translate(...a), hex);
}
const box = (at: P, size: P, hex: string, tilt = 0) => paint(new THREE.BoxGeometry(...size).rotateX(tilt).translate(...at), hex);

/** `flared` = the German helmet with its low brim; otherwise the round American one. */
export function figure(pose: Figure, look: Company["look"], flared: boolean, bigGun: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const head = (at: P, lying = false) => {
    parts.push(paint(new THREE.SphereGeometry(0.125, 8, 6).translate(...at), SKIN));
    const helmet = new THREE.SphereGeometry(flared ? 0.165 : 0.175, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, flared ? 0.95 : 0.9, 1.12);
    const brim = new THREE.CylinderGeometry(0.17, flared ? 0.215 : 0.185, flared ? 0.075 : 0.025, 10).scale(1, 1, 1.15).translate(0, -0.02, 0);
    for (const g of [helmet, brim]) parts.push(paint((lying ? g.rotateX(0.35) : g).translate(at[0], at[1] + 0.045, at[2]), look.helmet));
  };
  const leg = (hip: P, knee: P, foot: P) => parts.push(rod(hip, knee, 0.085, look.trousers), rod(knee, foot, 0.065, look.trousers), box([foot[0], foot[1] - 0.01, foot[2] + 0.05], [0.1, 0.09, 0.25], BOOT));
  const arm = (shoulder: P, elbow: P, hand: P) => parts.push(rod(shoulder, elbow, 0.06, look.cloth), rod(elbow, hand, 0.05, look.cloth), paint(new THREE.SphereGeometry(0.05, 5, 4).translate(...hand), SKIN));
  const torso = (hips: P, neck: P, pack = true) => {
    parts.push(rod(hips, neck, 0.165, look.cloth, 0.2));
    const m: P = [(hips[0] + neck[0]) / 2, (hips[1] + neck[1]) / 2, (hips[2] + neck[2]) / 2], lean = Math.atan2(neck[2] - hips[2], neck[1] - hips[1]);
    parts.push(paint(new THREE.CylinderGeometry(0.185, 0.185, 0.07, 8).rotateX(lean).translate(...hips), look.gear));
    if (pack) parts.push(box([m[0], m[1] + 0.05 + 0.18 * Math.sin(lean), m[2] - 0.2 * Math.cos(lean)], [0.27, 0.33, 0.13], look.gear, lean));
  };
  /** A gun pointing from `butt` towards `muzzle`. */
  const gun = (butt: P, muzzle: P) => {
    const at = (t: number): P => [butt[0] + (muzzle[0] - butt[0]) * t, butt[1] + (muzzle[1] - butt[1]) * t, butt[2] + (muzzle[2] - butt[2]) * t];
    parts.push(rod(butt, at(0.62), bigGun ? 0.05 : 0.035, bigGun ? STEEL : WOOD), rod(at(0.5), muzzle, bigGun ? 0.035 : 0.017, STEEL));
    if (bigGun && (pose === "prone" || pose === "kneel")) {
      const f = at(0.85);
      parts.push(rod(f, [f[0] - 0.16, Math.max(0.02, f[1] - 0.3), f[2] + 0.05], 0.015, STEEL), rod(f, [f[0] + 0.16, Math.max(0.02, f[1] - 0.3), f[2] + 0.05], 0.015, STEEL));
    }
  };

  if (pose === "walkA" || pose === "walkB") {
    const s = pose === "walkA" ? 1 : -1;
    leg([-0.1, 0.88, 0], [-0.1, 0.48, 0.13 * s], [-0.1, 0.05, 0.2 * s]);
    leg([0.1, 0.88, 0], [0.1, 0.48, -0.08 * s], [0.1, 0.07, -0.26 * s]);
    torso([0, 0.88, 0], [0, 1.42, 0.07]);
    head([0, 1.62, 0.1]);
    arm([-0.21, 1.36, 0.06], [-0.27, 1.1, 0.14], [-0.02, 1.05, 0.32]);
    arm([0.21, 1.36, 0.06], [0.29, 1.08, 0.0], [0.2, 0.95, 0.22]);
    gun([0.26, 0.86, 0.12], [-0.3, 1.28, 0.42]);
  } else if (pose === "runA" || pose === "runB") {
    const s = pose === "runA" ? 1 : -1, bend = (front: boolean, x: number) => (front ? leg([x, 0.82, 0], [x, 0.55, 0.36], [x, 0.14, 0.34]) : leg([x, 0.82, 0], [x, 0.45, -0.2], [x, 0.36, -0.62]));
    bend(s > 0, -0.1);
    bend(s < 0, 0.1);
    torso([0, 0.82, 0], [0, 1.24, 0.32]);
    head([0, 1.4, 0.46]);
    arm([-0.21, 1.2, 0.3], [-0.26, 0.93, 0.38], [-0.05, 0.95, 0.58]);
    arm([0.21, 1.2, 0.3], [0.3, 0.92, 0.2], [0.2, 0.85, 0.42]);
    gun([0.24, 0.78, 0.3], [-0.24, 1.08, 0.82]);
  } else if (pose === "kneel") {
    leg([-0.1, 0.52, 0], [-0.12, 0.52, 0.4], [-0.12, 0.05, 0.4]);
    leg([0.1, 0.52, 0], [0.13, 0.08, 0.06], [0.13, 0.07, -0.38]);
    torso([0, 0.52, -0.02], [0, 1.04, 0.1]);
    head([0.04, 1.22, 0.17]);
    arm([-0.21, 0.98, 0.12], [-0.16, 0.86, 0.38], [0.04, 1.05, 0.58]);
    arm([0.21, 0.98, 0.1], [0.32, 0.86, 0.2], [0.12, 1.04, 0.3]);
    gun([0.13, 1.08, 0.1], [0.08, 1.13, bigGun ? 1.35 : 1.18]);
  } else if (pose === "prone") {
    leg([-0.09, 0.13, -0.3], [-0.2, 0.09, -0.7], [-0.27, 0.07, -1.1]);
    leg([0.09, 0.13, -0.3], [0.2, 0.09, -0.7], [0.29, 0.07, -1.1]);
    torso([0, 0.15, -0.3], [0, 0.28, 0.26]);
    head([0.03, 0.42, 0.42], true);
    arm([-0.21, 0.27, 0.22], [-0.24, 0.07, 0.5], [0.0, 0.29, 0.72]);
    arm([0.21, 0.27, 0.2], [0.34, 0.07, 0.4], [0.12, 0.29, 0.5]);
    gun([0.12, 0.33, 0.3], [0.07, 0.38, bigGun ? 1.6 : 1.4]);
  } else if (pose === "fallen") {
    leg([-0.09, 0.12, -0.3], [-0.16, 0.2, -0.68], [-0.13, 0.06, -1.05]);
    leg([0.09, 0.12, -0.3], [0.26, 0.09, -0.62], [0.42, 0.06, -0.96]);
    torso([0, 0.13, -0.3], [0.02, 0.15, 0.25], false);
    head([0.07, 0.17, 0.46], true);
    arm([-0.2, 0.14, 0.2], [-0.46, 0.07, 0.3], [-0.62, 0.05, 0.58]);
    arm([0.21, 0.14, 0.2], [0.4, 0.07, 0.02], [0.36, 0.05, -0.24]);
    gun([0.55, 0.05, -0.3], [0.78, 0.05, 0.75]);
  } else {
    leg([-0.1, 0.88, 0], [-0.11, 0.46, 0.02], [-0.12, 0.05, 0]);
    leg([0.1, 0.88, 0], [0.11, 0.46, 0.02], [0.12, 0.05, 0]);
    torso([0, 0.88, 0], [0, 1.42, 0], false);
    head([0, 1.62, 0.02]);
    arm([-0.21, 1.38, 0], [-0.42, 1.52, 0.04], [-0.36, 1.86, 0.06]);
    arm([0.21, 1.38, 0], [0.42, 1.52, 0.04], [0.36, 1.86, 0.06]);
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
}
