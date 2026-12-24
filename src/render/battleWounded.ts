/** Wounded men limping back from the front line, out of the fight. Pure decoration driven by the replay clock. */
import * as THREE from "three";
import { groundHeight } from "./terrain";
import { soldierGeometry } from "./battleSoldiers";

const POOL = 500;
/** Limping pace, metres per second, and how far they get before they are lost among the baggage. */
const LIMP = 0.75;
const WAY = 70;

interface Walker { x: number; z: number; dx: number; dz: number; born: number; phase: number }

export class Wounded {
  readonly mesh: THREE.InstancedMesh;
  private walkers: (Walker | null)[] = new Array(POOL).fill(null);
  private next = 0;
  private tmp = new THREE.Object3D();

  constructor() {
    this.mesh = new THREE.InstancedMesh(soldierGeometry("bow"), new THREE.MeshLambertMaterial({ vertexColors: true }), POOL);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < POOL; i++) this.mesh.setColorAt(i, new THREE.Color("#888888"));
    this.clear();
  }

  /** A man leaves the line at (x, z), heading to the rear (dx, dz). */
  add(x: number, z: number, dx: number, dz: number, time: number, color: THREE.Color, rand: () => number) {
    const i = this.next, veer = (rand() - 0.5) * 0.7, c = Math.cos(veer), s = Math.sin(veer);
    this.next = (i + 1) % POOL;
    this.walkers[i] = { x, z, dx: dx * c - dz * s, dz: dx * s + dz * c, born: time, phase: rand() * 6 };
    this.mesh.setColorAt(i, color);
    this.mesh.instanceColor!.needsUpdate = true;
  }

  update(time: number) {
    const tmp = this.tmp;
    this.walkers.forEach((w, i) => {
      const gone = w ? (time - w.born) * LIMP * (0.8 + w.phase * 0.07) : WAY;
      if (!w || gone >= WAY) {
        if (w) this.walkers[i] = null;
        tmp.position.set(0, -50, 0);
        tmp.scale.setScalar(0.001);
      } else {
        const x = w.x + w.dx * gone, z = w.z + w.dz * gone, step = time * 3.2 + w.phase;
        tmp.position.set(x, groundHeight(x, z) + Math.abs(Math.sin(step)) * 0.08, z);
        tmp.rotation.set(0.3, Math.atan2(w.dx, w.dz), Math.sin(step) * 0.16, "YXZ"); // stooped and lurching
        tmp.scale.setScalar(Math.min(1, (WAY - gone) / 6));
      }
      tmp.updateMatrix();
      this.mesh.setMatrixAt(i, tmp.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    this.walkers.fill(null);
    this.update(0);
  }
}
