/** Tracer streaks and grenades in flight. Driven by the replay clock. */
import * as THREE from "three";

const MAX = 900;
/** Slower and longer than life, so the eye can catch them. */
const SPEED = 230, STREAK = 14;

export class Tracers {
  readonly lines: THREE.LineSegments;
  private d = new Float32Array(MAX * 7); // from xyz, to xyz, time fired
  private next = 0;
  private colors: Float32Array;

  constructor() {
    const g = new THREE.BufferGeometry();
    this.colors = new Float32Array(MAX * 6);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 6), 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.colors, 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lines.frustumCulled = false;
    this.d.fill(-1e6);
  }
  fire(from: THREE.Vector3, to: THREE.Vector3, when: number, green: boolean) {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.d.set([from.x, from.y, from.z, to.x, to.y, to.z, when], i * 7);
    const c = green ? [0.75, 1, 0.55] : [1, 0.72, 0.4];
    this.colors.set([c[0] * 0.15, c[1] * 0.15, c[2] * 0.15, ...c], i * 6);
    this.lines.geometry.attributes.color.needsUpdate = true;
  }
  update(time: number) {
    const out = this.lines.geometry.attributes.position.array as Float32Array, d = this.d;
    for (let i = 0; i < MAX; i++) {
      const o = i * 7, p = i * 6, age = time - d[o + 6], dx = d[o + 3] - d[o], dy = d[o + 4] - d[o + 1], dz = d[o + 5] - d[o + 2], len = Math.hypot(dx, dy, dz) || 1;
      const head = Math.min(len, age * SPEED + STREAK), tail = Math.max(0, age * SPEED);
      if (age < 0 || tail >= len) {
        out.fill(0, p, p + 6);
        continue;
      }
      for (let k = 0; k < 3; k++) {
        const v = k === 0 ? dx : k === 1 ? dy : dz;
        out[p + k] = d[o + k] + (v * tail) / len;
        out[p + 3 + k] = d[o + k] + (v * head) / len;
      }
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
  clear() {
    this.d.fill(-1e6);
  }
}

export const THROW_SECONDS = 1.6;
interface Lob { ax: number; ay: number; az: number; bx: number; by: number; bz: number; lands: number }
export class Grenades {
  readonly mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 6, 5), new THREE.MeshLambertMaterial({ color: "#20241c" }), 40);
  private flying: Lob[] = [];
  private o = new THREE.Object3D();
  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  toss(l: Lob) {
    if (this.flying.length < 40) this.flying.push(l);
  }
  update(time: number) {
    this.flying = this.flying.filter((l) => time < l.lands);
    this.mesh.count = this.flying.length;
    this.flying.forEach((l, i) => {
      const u = 1 - (l.lands - time) / THROW_SECONDS;
      this.o.position.set(l.ax + (l.bx - l.ax) * u, l.ay + (l.by - l.ay) * u + Math.sin(u * Math.PI) * 6, l.az + (l.bz - l.az) * u);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(i, this.o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() {
    this.flying = [];
  }
}
