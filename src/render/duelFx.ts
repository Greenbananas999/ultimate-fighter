/** The bright arc a blade leaves in the air during a cut. Decoration only. */
import * as THREE from "three";

const SAMPLES = 16;
/** Strips the arc is drawn with: more than there are samples, so it curves instead of showing corners. */
const STRIPS = 48;
/** Seconds a piece of the arc stays visible. */
const LINGER = 0.11;

export class Trail {
  readonly mesh: THREE.Mesh;
  private pos = new Float32Array(STRIPS * 2 * 3);
  private col = new Float32Array(STRIPS * 2 * 4);
  private born: number[] = [];
  private pts: number[] = []; // base xyz, tip xyz per sample, newest last

  constructor(color: string) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 4));
    const index: number[] = [];
    for (let i = 0; i < STRIPS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    const c = new THREE.Color(color);
    for (let i = 0; i < STRIPS * 2; i++) this.col.set([c.r, c.g, c.b, 0], i * 4);
  }

  clear() {
    this.mesh.visible = false;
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
    this.mesh.visible = n > 1; // (most of the time nobody is cutting, and there is nothing to draw)
    if (n < 2) return;
    const sample = (k: number, c: number) => this.pts[Math.max(0, Math.min(n - 1, k)) * 6 + c];
    for (let i = 0; i < STRIPS; i++) {
      // A smooth curve through the places the blade has been.
      const at = (i / (STRIPS - 1)) * (n - 1), k = Math.min(n - 2, Math.floor(at)), u = at - k;
      for (let c = 0; c < 6; c++) {
        const p0 = sample(k - 1, c), p1 = sample(k, c), p2 = sample(k + 1, c), p3 = sample(k + 2, c);
        this.pos[i * 6 + c] = p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0)));
      }
      const fade = Math.max(0, 1 - (time - (this.born[k] + (this.born[k + 1] - this.born[k]) * u)) / LINGER);
      this.col[i * 8 + 3] = fade * 0.02;
      this.col[i * 8 + 7] = fade * 0.2;
    }
    const a = this.mesh.geometry.attributes;
    a.position.needsUpdate = a.color.needsUpdate = true;
  }
}
