/**
 * Coloured ground markings under every regiment, so you can always tell who is who from far away:
 * a tinted footprint in the army's colour, a bright stripe along the front rank, and a wedge
 * pointing at the enemy while the regiment is charging. All of it lies flat on the grass.
 */
import * as THREE from "three";
import { groundHeight } from "./terrain";

const SEG = 8; // footprint is cut into 8 strips so it bends over hills
const VERTS = SEG * 6 * 2 + 3; // footprint + front stripe + charge wedge

export interface MarkerInput {
  x: number;
  z: number;
  facing: number;
  width: number;
  depth: number;
  color: THREE.Color;
  /** 0 = invisible. */
  alpha: number;
  /** Extra brightness on the front stripe (fighting). */
  heat: number;
  /** Charge wedge: where it points, or null. */
  aim: { x: number; z: number } | null;
  highlight: boolean;
}

export class Markers {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private col: Float32Array;

  constructor(count: number) {
    this.pos = new Float32Array(count * VERTS * 3);
    this.col = new Float32Array(count * VERTS * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 4));
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.frustumCulled = false;
  }

  set(i: number, m: MarkerInput, time: number) {
    let v = i * VERTS;
    const sin = Math.sin(m.facing), cos = Math.cos(m.facing);
    const put = (lx: number, lz: number, r: number, g: number, b: number, a: number) => {
      const wx = m.x + lx * cos + lz * sin, wz = m.z - lx * sin + lz * cos;
      this.pos.set([wx, groundHeight(wx, wz) + 0.12, wz], v * 3);
      this.col.set([r, g, b, a], v * 4);
      v++;
    };
    const quad = (x0: number, x1: number, z0: number, z1: number, r: number, g: number, b: number, a: number) => {
      put(x0, z0, r, g, b, a); put(x1, z1, r, g, b, a); put(x1, z0, r, g, b, a);
      put(x0, z0, r, g, b, a); put(x0, z1, r, g, b, a); put(x1, z1, r, g, b, a);
    };
    const pulse = m.highlight ? 0.25 + 0.2 * Math.sin(time * 6) : 0;
    const { r, g, b } = m.color;
    const a = m.alpha * (0.22 + pulse);
    const hw = m.width / 2 + 1.2, hd = m.depth / 2 + 1.2;
    const hot = Math.min(1, m.heat);
    for (let s = 0; s < SEG; s++) {
      const x0 = -hw + (2 * hw * s) / SEG, x1 = -hw + (2 * hw * (s + 1)) / SEG;
      quad(x0, x1, -hd, hd, r, g, b, a);
      // Front stripe: army colour, glowing towards white-hot while the regiment is fighting.
      quad(x0, x1, hd, hd + 1.2, r + (1 - r) * hot * 0.7, g + (0.9 - g) * hot * 0.7, b + (0.7 - b) * hot * 0.7, m.alpha * (0.6 + 0.3 * hot));
    }
    if (m.aim && m.alpha > 0) {
      const dx = m.aim.x - m.x, dz = m.aim.z - m.z;
      const tipX = dx * cos - dz * sin, tipZ = dx * sin + dz * cos;
      const wa = 0.3 + 0.15 * Math.sin(time * 8);
      put(-hw * 0.6, hd + 1.2, r, g, b, wa);
      put(tipX, tipZ, 1, 1, 1, wa * 0.3);
      put(hw * 0.6, hd + 1.2, r, g, b, wa);
    } else {
      for (let k = 0; k < 3; k++) put(0, 0, 0, 0, 0, 0);
    }
  }

  commit() {
    const a = this.mesh.geometry.attributes;
    a.position.needsUpdate = a.color.needsUpdate = true;
  }
}
