/** Belts of barbed wire: iron pickets with strands strung between them, and the gaps shells and tanks have torn in them. */
import * as THREE from "three";
import type { CoverLine } from "../../sim/modern/ground";
import { groundHeight } from "../terrain";

export interface Wire { group: THREE.Group; open: (gap: (x: number, z: number) => boolean) => void }

export function buildWire(lines: CoverLine[], rand: () => number): Wire {
  const group = new THREE.Group(), posts: { x: number; z: number; h: number }[] = [], ends: number[] = [];
  for (const l of lines) {
    const len = Math.hypot(l.bx - l.ax, l.bz - l.az);
    if (len < 1) continue;
    const ux = (l.bx - l.ax) / len, uz = (l.bz - l.az) / len, first = posts.length;
    for (let d = 0; d <= len; d += 1.8 + rand() * 0.5) {
      // Pickets zigzag either side of the line, which is what makes a belt wide rather than a fence.
      const s = (posts.length % 2 ? 1 : -1) * (0.55 + rand() * 0.35);
      posts.push({ x: l.ax + ux * d - uz * s, z: l.az + uz * d + ux * s, h: 0.75 + rand() * 0.35 });
    }
    // Strands: along the belt from picket to picket, and a second one crossing back, so it reads as a tangle.
    for (let i = first + 1; i < posts.length; i++) {
      ends.push(i - 1, i);
      if (i - 2 >= first) ends.push(i - 2, i);
    }
  }
  const o = new THREE.Object3D();
  const iron = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 4).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: "#5c5a52" }), Math.max(1, posts.length));
  const kept = posts.map((p, i) => {
    o.position.set(p.x, groundHeight(p.x, p.z), p.z);
    o.rotation.set((rand() - 0.5) * 0.3, 0, (rand() - 0.5) * 0.3);
    o.scale.set(1, p.h, 1);
    o.updateMatrix();
    iron.setMatrixAt(i, o.matrix);
    return o.matrix.clone();
  });
  iron.count = posts.length;
  iron.castShadow = true;
  iron.frustumCulled = false;

  const at = (i: number, high: number) => [posts[i].x, groundHeight(posts[i].x, posts[i].z) + posts[i].h * high, posts[i].z];
  const xyz: number[] = [];
  for (let k = 0; k < ends.length; k += 2) {
    const high = 0.45 + rand() * 0.5;
    xyz.push(...at(ends[k], high), ...at(ends[k + 1], high));
  }
  const strands = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3)), new THREE.LineBasicMaterial({ color: "#7d7a6e" }));
  strands.frustumCulled = false;
  const whole = Float32Array.from(xyz), none = new THREE.Matrix4().makeScale(0, 0, 0);
  group.add(iron, strands);

  const open = (gap: (x: number, z: number) => boolean) => {
    posts.forEach((p, i) => iron.setMatrixAt(i, gap(p.x, p.z) ? none : kept[i]));
    iron.instanceMatrix.needsUpdate = true;
    const line = strands.geometry.attributes.position.array as Float32Array;
    line.set(whole);
    // A strand with either end inside the gap is gone: collapse it onto one point so nothing is drawn.
    for (let i = 0; i < line.length; i += 6)
      if (gap(line[i], line[i + 2]) || gap(line[i + 3], line[i + 5])) for (let k = 0; k < 3; k++) line[i + 3 + k] = line[i + k];
    strands.geometry.attributes.position.needsUpdate = true;
  };
  return { group, open };
}
