/**
 * The workbench one fighter is dressed on: his measured body, plus shortcuts for adding a garment,
 * a stiff plate, a curved sheet, fur, or a hard object fixed to one bone.
 */
import * as THREE from "three";
import type { Look } from "../duelLook";
import type { Body } from "./body";
import type { Stuff } from "./materials";
import { Surface, type Hold } from "./surface";
import { Tailor, type Cut, type ShellOptions } from "./tailor";

/** One skinned part of the outfit. */
export interface Piece {
  name: string;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  shadow?: boolean;
}

/** Handy measurements of the head, in metres. */
export interface HeadSize {
  eyeY: number;
  /** Front of the eyes, front of the forehead, back of the skull. */
  eyeZ: number;
  front: number;
  back: number;
  midZ: number;
  top: number;
  half: number;
  chinY: number;
  browY: number;
}

export class Kit {
  readonly t: Tailor;
  readonly pieces: Piece[] = [];
  readonly fixed: { bone: string; object: THREE.Object3D }[] = [];
  /** Patterns that hide the skin (and under-layers) beneath them. */
  readonly covers: Float32Array[] = [];
  readonly headSize: HeadSize;

  constructor(readonly body: Body, readonly look: Look, readonly sideColor: string) {
    this.t = new Tailor(body);
    const p = body.pos, eye = body.at("eye.L"), h = { top: 0, front: -9, back: 9, half: 0, chinY: 9 };
    for (let i = 0; i < this.t.n; i++) {
      if (this.t.head[i] < 0.95) continue;
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      h.top = Math.max(h.top, y);
      if (y > eye.y + 0.03) {
        h.front = Math.max(h.front, z);
        h.back = Math.min(h.back, z);
        h.half = Math.max(h.half, Math.abs(x));
      }
      if (Math.abs(x) < 0.02 && z > eye.z - 0.02) h.chinY = Math.min(h.chinY, y);
    }
    this.headSize = { ...h, eyeY: eye.y, eyeZ: eye.z + 0.012, midZ: (h.front + h.back) / 2, browY: eye.y + 0.026 };
  }

  bone(name: string): Hold {
    return [[this.t.bone(name), 1]];
  }

  add(name: string, s: Surface, material: THREE.Material | Stuff, shadow = true) {
    if (s.tri.length) this.pieces.push({ name, geometry: s.geometry(), material: "mat" in material ? material.mat : material, shadow });
    return s;
  }

  /** Cut a garment from the body and wear it. Skin underneath is hidden unless `see` is set. */
  wear(name: string, cut: Cut, stuff: Stuff, o: ShellOptions & { see?: boolean }): Surface {
    const field = this.t.pattern(cut);
    if (!o.see) this.covers.push(field);
    return this.add(name, this.t.shellOf(field, { tile: stuff.size, ...o }), stuff);
  }

  /** Hang something from the belt. */
  hang(name: string, stuff: Stuff, o: Parameters<Tailor["skirt"]>[0]): Surface {
    return this.add(name, this.t.skirt({ tile: stuff.size, ...o }), stuff);
  }

  /** A hard object riding on one bone, modelled in place around the resting body. */
  fix(bone: string, object: THREE.Object3D) {
    this.fixed.push({ bone, object });
  }
  /** Shortcut for `fix`: a simple shape at a spot. */
  stud(bone: string, geometry: THREE.BufferGeometry, material: THREE.Material | Stuff, x: number, y: number, z: number, turn?: [number, number, number]) {
    const m = new THREE.Mesh(geometry, "mat" in material ? material.mat : material);
    m.position.set(x, y, z);
    if (turn) m.rotation.set(...turn);
    this.fix(bone, m);
    return m;
  }

  /** A curved sheet: `at(u, v)` gives a point for u, v from 0 to 1. */
  sheet(cols: number, rows: number, at: (u: number, v: number) => [number, number, number], hold: Hold | ((u: number, v: number) => Hold), size = 1, tile = 0.3): Surface {
    const s = new Surface();
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const u = c / cols, v = r / rows;
      s.point(at(u, v), [0, 1, 0], (u * size) / tile, (-v * size) / tile, typeof hold === "function" ? hold(u, v) : hold);
    }
    const w = cols + 1;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = r * w + c;
      s.tri.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
    return s.smoothNormals();
  }

  /** A ring-shaped sheet round the head or a limb: `row(v, a)` gives [radius sideways, height, radius front-back, centre z]. */
  ring(cols: number, rows: number, from: number, to: number, row: (v: number, a: number) => [number, number, number, number], hold: Hold | ((u: number, v: number) => Hold), tile = 0.3): Surface {
    return this.sheet(cols, rows, (u, v) => {
      const a = from + (to - from) * u, [rx, y, rz, cz] = row(v, a);
      return [Math.sin(a) * rx, y, cz + Math.cos(a) * rz];
    }, hold, 0.6 * ((to - from) / (Math.PI * 2)), tile);
  }

  /**
   * Fur or beard: many thin layers over a patch of the body, each showing fewer hairs than the one below.
   * `length` is how far it stands off; it lies down along `droop`.
   */
  fur(name: string, field: Float32Array, color: string, o: { length: number; layers?: number; off?: number; smooth?: number; droop?: number; density?: number; hold?: Hold }) {
    const layers = o.layers ?? 9;
    for (let k = 0; k < layers; k++) {
      const u = k / (layers - 1), lift = (o.off ?? 0.002) + o.length * u * (1 - 0.25 * u), drop = (o.droop ?? 0.5) * o.length * u * u;
      // Hair is shorter near the edge of the patch, so it fades out instead of stopping in a step.
      const s = this.t.shellOf(field, { off: (i) => (o.off ?? 0.002) + (lift - (o.off ?? 0.002)) * Math.min(1, Math.max(0.12, field[i] / 0.03)), smooth: o.smooth ?? 0, tile: 0.12, hold: o.hold });
      for (let i = 0; i < s.count; i++) s.pos[i * 3 + 1] -= drop;
      this.add(`${name}-${k}`, s, hairLayer(color, u, o.density ?? 1), k === layers - 2 || k === 0);
    }
  }
  /** One layer of fur over any sheet (`u`: 0 = roots, 1 = tips). */
  layer(name: string, s: Surface, color: string, u: number) {
    this.add(name, s, hairLayer(color, u, 1), u === 0 || u > 0.99);
  }
}

let follicles: THREE.DataTexture | null = null;
const hairMats = new Map<string, THREE.MeshStandardMaterial>();
/** One layer of fur: the higher the layer, the fewer hairs reach it and the lighter their tips. */
function hairLayer(color: string, u: number, density: number): THREE.Material {
  if (!follicles) {
    const n = 256, data = new Uint8Array(n * n * 4).fill(255);
    // Each tiny cell is one hair; its alpha says how long the hair is.
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < n; y += 2) for (let x = 0; x < n; x += 2) {
      const tall = 40 + rand() * 215, shade = 150 + rand() * 105;
      for (let k = 0; k < 4; k++) {
        const i = ((y + (k >> 1)) * n + x + (k & 1)) * 4;
        data[i] = data[i + 1] = data[i + 2] = shade;
        data[i + 3] = k === 0 ? tall : tall * 0.8;
      }
    }
    follicles = new THREE.DataTexture(data, n, n);
    follicles.wrapS = follicles.wrapT = THREE.RepeatWrapping;
    follicles.magFilter = THREE.LinearFilter;
    follicles.minFilter = THREE.LinearMipmapLinearFilter;
    follicles.generateMipmaps = true;
    follicles.needsUpdate = true;
  }
  const key = `${color}${u.toFixed(2)}${density}`;
  let m = hairMats.get(key);
  if (!m) {
    const c = new THREE.Color(color).multiplyScalar(0.45 + u * 0.75);
    m = new THREE.MeshStandardMaterial({ color: c, map: follicles, alphaTest: u === 0 ? 0 : Math.min(0.9, (0.22 + u * 0.6) / density), roughness: 0.75, side: THREE.DoubleSide });
    hairMats.set(key, m);
  }
  return m;
}
