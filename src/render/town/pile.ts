/** Collects the surfaces that share one picture into a single shape, with their colours and how much daylight reaches each point. */
import * as THREE from "three";
import { picture } from "../arena/load";
import type { Skin } from "./look";

export type P3 = [number, number, number];
/** Soft light at a point that looks in some direction (0 to 1). */
export type Light = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number;

class Pile {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  sky: number[] = [];
  index: number[] = [];
}

const tints = new Map<string, THREE.Color>();
const tintOf = (t: string) => tints.get(t) ?? tints.set(t, new THREE.Color(t)).get(t)!;

export class Piles {
  private piles = new Map<string, Pile>();
  private lit = new Map<string, number>();
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  /** Where shapes are being put down just now. */
  at = new THREE.Matrix4();
  constructor(private light: Light) {}

  /**
   * One four-cornered face, corners given anticlockwise as seen from outside, each with its place on the picture (in
   * pictures) and its shade. All in the frame of `at`.
   */
  face(skin: Skin, corners: P3[], uv: [number, number][], shades: number[] = [1, 1, 1, 1], flat = 0): void {
    const p = this.piles.get(skin.pic) ?? this.piles.set(skin.pic, new Pile()).get(skin.pic)!, k = p.pos.length / 3, tint = tintOf(skin.tint), { v, n } = this;
    const [a, b, , d] = corners.map((c) => new THREE.Vector3(...c));
    n.subVectors(b, a).cross(d.sub(a)).normalize().transformDirection(this.at);
    corners.forEach((c, i) => {
      v.set(...c).applyMatrix4(this.at);
      p.pos.push(v.x, v.y, v.z);
      p.nor.push(n.x, n.y, n.z);
      p.uv.push(...uv[i]);
      p.col.push(tint.r * shades[i], tint.g * shades[i], tint.b * shades[i]);
      p.sky.push(flat || this.soft(v, n));
    });
    p.index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  private soft(v: THREE.Vector3, n: THREE.Vector3): number {
    const key = `${Math.round(v.x * 25)},${Math.round(v.y * 25)},${Math.round(v.z * 25)},${Math.round(n.x * 3)},${Math.round(n.y * 3)},${Math.round(n.z * 3)}`;
    return this.lit.get(key) ?? this.lit.set(key, this.light(v.x, v.y, v.z, n.x, n.y, n.z)).get(key)!;
  }

  /**
   * A box, its middle at (x, y, z). The boards of the picture run along its longest side. `turn` turns it (about x, y, z).
   * All its points get the light of one spot, so small things are cheap.
   */
  box(skin: Skin, [x, y, z]: P3, [w, h, d]: P3, turn: P3 = [0, 0, 0], shade = 1, board = false): void {
    const home = this.at.clone(), m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(x, y, z);
    this.at.multiply(m);
    const mid = new THREE.Vector3().applyMatrix4(this.at), up = this.v.clone(), s = [w / 2, h / 2, d / 2], long = Math.max(w, h, d), slip = ((x * 7.3 + y * 3.1 + z * 5.7) % 1 + 1) % 1;
    for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
      const [p, q] = [(axis + 1) % 3, (axis + 2) % 3], size = [w, h, d];
      const corner = (i: number, j: number): P3 => {
        const c: P3 = [0, 0, 0];
        c[axis] = s[axis] * sign; c[p] = s[p] * i * sign; c[q] = s[q] * j;
        return c;
      };
      // Along the grain is along the longest side.
      const along = size[p] >= size[q] ? 0 : 1, across = board ? Math.min(0.105, Math.min(size[p], size[q]) / skin.tile) : (along ? size[p] : size[q]) / skin.tile, len = (along ? size[q] : size[p]) / skin.tile;
      const from = board ? (Math.floor(slip * 8) + 0.09) * 0.1221 : slip;
      const at = (i: number, j: number): [number, number] => (along ? [slip + ((j + 1) / 2) * len, from + ((i + 1) / 2) * across] : [slip + ((i + 1) / 2) * len, from + ((j + 1) / 2) * across]);
      this.n.set(axis === 0 ? sign : 0, axis === 1 ? sign : 0, axis === 2 ? sign : 0).transformDirection(this.at);
      up.copy(this.n).multiplyScalar(0.1).add(mid);
      const lit = long > 1.5 ? 0 : this.soft(up, this.n.clone());
      this.face(skin, [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], [shade, shade, shade, shade], lit);
    }
    this.at.copy(home);
  }

  /** Any other shape, already coloured or not. */
  shape(skin: Skin, g: THREE.BufferGeometry, shade = 1): void {
    const p = this.piles.get(skin.pic) ?? this.piles.set(skin.pic, new Pile()).get(skin.pic)!, k = p.pos.length / 3, tint = tintOf(skin.tint), { v, n } = this;
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, col = g.attributes.color as THREE.BufferAttribute | undefined;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(this.at);
      n.fromBufferAttribute(nor, i).transformDirection(this.at);
      p.pos.push(v.x, v.y, v.z);
      p.nor.push(n.x, n.y, n.z);
      p.uv.push(uv.getX(i), uv.getY(i));
      p.col.push(tint.r * shade * (col?.getX(i) ?? 1), tint.g * shade * (col?.getY(i) ?? 1), tint.b * shade * (col?.getZ(i) ?? 1));
      p.sky.push(this.soft(v, n));
    }
    const index = g.index ? Array.from(g.index.array) : Array.from({ length: pos.count }, (_, i) => i);
    for (const i of index) p.index.push(k + i);
  }

  /** The finished shapes, one for each picture. */
  shapes(): [string, THREE.BufferGeometry][] {
    return [...this.piles].map(([pic, p]) => {
      const g = new THREE.BufferGeometry();
      for (const [name, list, size] of [["position", p.pos, 3], ["normal", p.nor, 3], ["uv", p.uv, 2], ["color", p.col, 3], ["sky", p.sky, 1]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
      g.setIndex(p.index);
      return [pic, g];
    });
  }
  meshes(): THREE.Mesh[] {
    return this.shapes().map(([pic, g]) => {
      const mesh = new THREE.Mesh(g, surface(pic));
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  }
}

/** A lit surface that takes its soft light from each point's own share of the sky. */
function surface(pic: string): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ map: picture(pic), normalMap: picture(`${pic}-n`), vertexColors: true, shadowSide: THREE.BackSide });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float sky; varying float vSky;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSky = sky;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSky;").replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= vSky;");
  };
  mat.customProgramCacheKey = () => "town";
  return mat;
}
