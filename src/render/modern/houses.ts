/** House walls with window openings, drawn without a roof so the men inside can be seen. */
import * as THREE from "three";
import type { CoverLine } from "../../sim/modern/ground";
import { groundHeight } from "../terrain";

const SILL = 0.95, LINTEL = 2.15, TOP = 2.9, THICK = 0.34;
export interface Houses { mesh: THREE.InstancedMesh; open: (gone: (x: number, z: number) => boolean) => void }

export function buildHouses(walls: CoverLine[], rand: () => number): Houses {
  const bits: { x: number; z: number; m: THREE.Matrix4; c: THREE.Color }[] = [], o = new THREE.Object3D();
  walls.forEach((l, i) => {
    const len = Math.hypot(l.bx - l.ax, l.bz - l.az), ux = (l.bx - l.ax) / len, uz = (l.bz - l.az) / len, turn = Math.atan2(-uz, ux);
    // Six stretches of wall make one house, all in the same colour.
    const house = Math.floor(i / 6), base = new THREE.Color().setHSL(0.09 + ((house * 7) % 5) * 0.008, 0.2 + ((house * 3) % 4) * 0.05, 0.6 + ((house * 5) % 6) * 0.025), ground = groundHeight((l.ax + l.bx) / 2, (l.az + l.bz) / 2);
    const part = (from: number, to: number, y0: number, y1: number) => {
      const mid = (from + to) / 2, x = l.ax + ux * mid, z = l.az + uz * mid;
      o.position.set(x, ground + (y0 + y1) / 2, z);
      o.rotation.set(0, turn, 0);
      o.scale.set(to - from, y1 - y0, THICK);
      o.updateMatrix();
      bits.push({ x, z, m: o.matrix.clone(), c: base.clone().multiplyScalar(0.94 + rand() * 0.1) });
    };
    // Cut the long walls up, so that a hole blown in one doesn't take the whole side away.
    const n = Math.max(1, Math.round(len / 2.9)), step = len / n;
    for (let k = 0; k < n; k++) {
      const a = k * step, b = a + step, w = Math.min(0.6, step * 0.24);
      part(a, b, -0.8, SILL);
      part(a, b, LINTEL, TOP);
      if (step < 1.8) part(a, b, SILL, LINTEL);
      else part(a, a + w, SILL, LINTEL), part(b - w, b, SILL, LINTEL);
    }
  });
  // A tiled floor, where the ground is level enough for one.
  for (let i = 0; i + 5 < walls.length; i += 6) {
    const six = walls.slice(i, i + 6), xs = six.flatMap((l) => [l.ax, l.bx]), zs = six.flatMap((l) => [l.az, l.bz]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const at = [groundHeight(x0, z0), groundHeight(x1, z0), groundHeight(x0, z1), groundHeight(x1, z1)], top = Math.max(...at);
    if (top - Math.min(...at) > 0.35 || x1 - x0 > 40) continue;
    o.position.set((x0 + x1) / 2, top - 0.25, (z0 + z1) / 2);
    o.rotation.set(0, 0, 0);
    o.scale.set(x1 - x0, 0.6, z1 - z0);
    o.updateMatrix();
    bits.push({ x: Infinity, z: Infinity, m: o.matrix.clone(), c: new THREE.Color().setHSL(0.05 + rand() * 0.04, 0.16 + rand() * 0.1, 0.34 + rand() * 0.08) });
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: "#ffffff" }), Math.max(1, bits.length));
  bits.forEach((b, i) => (mesh.setMatrixAt(i, b.m), mesh.setColorAt(i, b.c)));
  mesh.count = bits.length;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const none = new THREE.Matrix4().makeScale(0, 0, 0);
  return { mesh, open: (gone) => (bits.forEach((b, i) => mesh.setMatrixAt(i, gone(b.x, b.z) ? none : b.m)), (mesh.instanceMatrix.needsUpdate = true), undefined) };
}
