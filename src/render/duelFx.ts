/** The bright arc a blade leaves in the air during a cut. Decoration only. */
import * as THREE from "three";

const SAMPLES = 16;
/** Seconds a piece of the arc stays visible. */
const LINGER = 0.11;

export class Trail {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(SAMPLES * 2 * 3);
  private col = new Float32Array(SAMPLES * 2 * 4);
  private born: number[] = [];
  private pts: number[] = []; // base xyz, tip xyz per sample, newest last

  constructor(color: string) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 4));
    const index: number[] = [];
    for (let i = 0; i < SAMPLES - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    this.mesh.frustumCulled = false;
    const c = new THREE.Color(color);
    for (let i = 0; i < SAMPLES * 2; i++) this.col.set([c.r, c.g, c.b, 0], i * 4);
  }

  clear() {
    this.born = [];
    this.pts = [];
  }

  /** Call every frame; pass the blade's ends while it is cutting, or null otherwise. */
  update(time: number, base: THREE.Vector3 | null, tip: THREE.Vector3 | null) {
    if (base && tip) {
      this.born.push(time);
      this.pts.push(base.x, base.y, base.z, tip.x, tip.y, tip.z);
    }
    while (this.born.length && (time - this.born[0] > LINGER || time < this.born[0] || this.born.length > SAMPLES)) {
      this.born.shift();
      this.pts.splice(0, 6);
    }
    const n = this.born.length;
    for (let i = 0; i < SAMPLES; i++) {
      const k = Math.min(i, n - 1);
      if (k < 0) {
        this.col[i * 8 + 3] = this.col[i * 8 + 7] = 0;
        continue;
      }
      this.pos.set(this.pts.slice(k * 6, k * 6 + 6), i * 6);
      const fade = i < n ? Math.max(0, 1 - (time - this.born[k]) / LINGER) : 0;
      this.col[i * 8 + 3] = fade * 0.03;
      this.col[i * 8 + 7] = fade * 0.3;
    }
    const a = this.mesh.geometry.attributes;
    a.position.needsUpdate = a.color.needsUpdate = true;
  }
}
