/**
 * The workbench one fighter is dressed on: his measured body, plus shortcuts for adding a garment,
 * a stiff plate, a curved sheet, fur, or a hard object fixed to one bone.
 */
import * as THREE from "three";
import type { Look } from "../duelLook";
import type { Body, Side } from "./body";
import type { Stuff } from "./materials";
import { Surface, type Hold } from "./surface";
import { Tailor, type Cut, type LimbPart, type ShellOptions } from "./tailor";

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
  /** Where the skin is darkened by a shaved beard. */
  shadow: Float32Array | null = null;
  readonly headSize: HeadSize;
  /** Height of the lowest full skirt so far: legs above this can't be seen. */
  under = 9;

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
    // A full skirt hides the hips and thighs, so nothing can poke through it.
    if (o.from === undefined && o.bottom < this.under) {
      this.under = o.bottom;
      const p = this.body.pos;
      this.covers.push(Float32Array.from({ length: this.t.n }, (_, i) => (this.t.arm.R[i] + this.t.arm.L[i] > 0.3 ? -1 : Math.min(p[i * 3 + 1] - o.bottom - 0.075, o.top - p[i * 3 + 1]))));
    }
    return this.add(name, this.t.skirt({ tile: stuff.size, ...o }), stuff);
  }

  /** A stiff hoop round the trunk (belt, sash, one band of a cuirass). `lip` pushes its lower edge out. */
  band(name: string, stuff: Stuff, o: { top: number; bottom: number; off: number; lip?: number; hold: Hold; hem?: number; rows?: number; wave?: (a: number, v: number) => number; tucked?: boolean }): Surface {
    return this.add(name, this.t.skirt({ shade: o.tucked ? tuck : undefined, top: o.top, bottom: o.bottom, off: o.off, flare: o.lip, hold: o.hold, hem: o.hem ?? 0.005, rows: o.rows ?? 3, cols: 72, tile: stuff.size, snug: true, wave: o.wave }), stuff);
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

  /**
   * A clean-edged piece wrapped round part of an arm or leg. `from`/`to` run along the limb from its joint in metres
   * (below zero = back past the joint) and `a0`/`a1` go round it (0 = the outside of the shoulder, the back of the
   * forearm, the front of the leg; plus = forwards on an arm, outwards on a leg). `off` says how far it stands off
   * at each spot (v: 0 = top edge, 1 = bottom edge), `turn` slides it round as it goes down, `narrow` pinches it.
   */
  onLimb(name: string, part: LimbPart, s: Side, stuff: Stuff, o: { from: number; to: number; a0: number; a1: number; off: (v: number, a: number) => number; cols?: number; rows?: number; hold: Hold; hem?: number; drop?: (a: number) => number; turn?: (v: number) => number; narrow?: (v: number) => number; tucked?: boolean }): Surface {
    const g = this.t.limb(part, s), cols = o.cols ?? 28, rows = o.rows ?? 8, sign = s === "R" ? 1 : -1, size = Math.abs(o.a1 - o.a0) * (part === "shoulder" ? 0.1 : 0.06);
    // Go round the way that leaves the outside of the piece facing out.
    const flip = (s === "R") !== (part === "shoulder" || part === "forearm");
    const sheet = this.sheet(cols, rows, (u, v) => {
      const a = (o.a0 + (o.a1 - o.a0) * (flip ? 1 - u : u)) * (o.narrow?.(v) ?? 1), t = o.from + (o.to + (o.drop?.(a) ?? 0) - o.from) * v;
      return g.point(t, a + (o.turn?.(v) ?? 0), o.off(v, a));
    }, o.hold, 1, stuff.size);
    // Pattern runs evenly round and down the piece; the top edge lies in the shadow of whatever overlaps it.
    for (let i = 0; i < sheet.count; i++) {
      if (o.tucked) sheet.tint[i * 2] = tuck(Math.floor(i / (cols + 1)) / rows);
      sheet.uv[i * 2] = sheet.uv[i * 2] * size * sign;
      sheet.uv[i * 2 + 1] *= Math.abs(o.to - o.from);
    }
    return this.add(name, sheet.hem(o.hem ?? 0.005), stuff);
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
   * `length` is how far it stands off; it lies down along `droop`. Hair thins out towards the edge of the patch
   * over `fade` metres. `coarse` above 1 gives thick, clumped animal hair.
   */
  fur(name: string, field: Float32Array, color: string, o: { length: number; layers?: number; off?: number; smooth?: number; droop?: number; fade?: number; coarse?: number; hold?: Hold }) {
    const layers = o.layers ?? 9, off = o.off ?? 0.002, fade = o.fade ?? 0.008, all = new Surface();
    for (let q = 0; q < layers; q++) {
      const u = q / (layers - 1), lift = o.length * u * (1 - 0.25 * u), drop = (o.droop ?? 0.5) * o.length * u * u;
      // Hair is shorter near the edge of the patch, so it fades out instead of stopping in a step.
      const s = this.t.shellOf(field, { off: (i) => off + lift * Math.min(1, Math.max(0.12, field[i] / (fade * 3))), smooth: o.smooth ?? 0, tile: 0.12 * (o.coarse ?? 1), hold: o.hold, tint: (i) => hairTint(u, Math.min(1, Math.max(0, field[i] / fade))) });
      for (let i = 0; i < s.count; i++) s.pos[i * 3 + 1] -= drop;
      all.append(s);
    }
    return this.add(name, all, hair(color));
  }
  /** One layer of fur over any sheet (`u`: 0 = roots, 1 = tips). */
  layer(name: string, s: Surface, color: string, u: number) {
    for (let i = 0; i < s.count; i++) [s.tint[i * 2], s.tint[i * 2 + 1]] = hairTint(u, 1);
    this.add(name, s, hair(color));
  }
}

/** Soft shadow at the top of a plate that slides under its neighbour (0 = top edge, 1 = bottom edge). */
const tuck = (v: number) => 0.3 + 0.7 * THREE.MathUtils.smoothstep(v, 0.12, 0.55);
/** Brightness and thickness of a layer of hair: roots are dark and solid, tips light and sparse. */
const hairTint = (u: number, edge: number): [number, number] => [0.3 + u * 0.95, (u === 0 ? 4 : 0.5 / (0.2 + u * 0.62)) * (0.05 + 0.95 * edge)];

let follicles: THREE.DataTexture | null = null;
const hairMats = new Map<string, THREE.MeshStandardMaterial>();
/** Hair seen end-on: a picture where each tiny cell is one hair, and its alpha says how long that hair is. */
function hair(color: string): THREE.Material {
  if (!follicles) {
    const n = 512, cells = n / 2, data = new Uint8Array(n * n * 4).fill(255);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // Hairs gather in tufts: longest at the middle of each tuft.
    const tufts = Array.from({ length: 900 }, () => [rand() * cells, rand() * cells, 0.8 + rand() * 0.4]), near = new Float32Array(cells * cells).fill(0), tone = new Float32Array(cells * cells).fill(1);
    for (const [tx, ty, shade] of tufts) for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
      const x = (Math.floor(tx) + dx + cells) % cells, y = (Math.floor(ty) + dy + cells) % cells, k = 1 - Math.hypot(dx, dy) / 7;
      if (k > near[y * cells + x]) {
        near[y * cells + x] = k;
        tone[y * cells + x] = shade;
      }
    }
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
      const k = near[y * cells + x], tall = 38 + (rand() * 130 + 85 * k) * (0.72 + 0.28 * k), shade = Math.min(255, (165 + rand() * 80) * tone[y * cells + x] * (0.8 + 0.2 * k));
      for (let c = 0; c < 4; c++) {
        const i = ((y * 2 + (c >> 1)) * n + x * 2 + (c & 1)) * 4;
        data[i] = data[i + 1] = data[i + 2] = shade;
        data[i + 3] = c === 0 ? tall : tall * 0.82;
      }
    }
    follicles = new THREE.DataTexture(data, n, n);
    follicles.wrapS = follicles.wrapT = THREE.RepeatWrapping;
    follicles.repeat.set(0.5, 0.5);
    follicles.magFilter = THREE.LinearFilter;
    follicles.minFilter = THREE.LinearMipmapLinearFilter;
    follicles.generateMipmaps = true;
    follicles.needsUpdate = true;
  }
  let m = hairMats.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, map: follicles, vertexColors: true, alphaTest: 0.5, roughness: 0.78, side: THREE.DoubleSide });
    hairMats.set(color, m);
  }
  return m;
}
