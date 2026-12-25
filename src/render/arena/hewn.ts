/** Shaping stone: turns plain shapes into weathered blocks, standing stones and broken walls. */
import * as THREE from "three";
import { picture } from "./load";
import { noise3 } from "./noise";
import type { Place } from "./places";

export type Rand = () => number;

/** Stone with whatever has settled on top of it (snow, moss, lichen). */
export function stoneMaterial(place: Place, name: string): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ map: picture(name), normalMap: picture(`${name}-n`), color: new THREE.Color(place.stone).multiplyScalar(place.pale ?? 1), vertexColors: name === "stone" });
  const [color, amount] = place.cap;
  mat.onBeforeCompile = (s) => {
    s.uniforms.capColor = { value: new THREE.Color(color) };
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 capColor;")
      .replace("#include <map_fragment>", `#include <map_fragment>\nfloat grain = diffuseColor.g;${name === "stone" ? " diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.45);" : ""}`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
        float lying = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) + (grain - 0.3) * 0.5;
        float cap = smoothstep(${(0.95 - amount * 0.6).toFixed(3)}, ${(1.08 - amount * 0.42).toFixed(3)}, lying) * ${Math.min(1, amount * 1.2).toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, capColor * (0.8 + grain * 0.5), cap);`);
  };
  mat.customProgramCacheKey = () => `stone ${name} ${amount}`;
  return mat;
}

/** Push the points of a plain shape about so it looks hewn and weathered, then smooth the shading across its edges. */
export function craggy(g: THREE.BufferGeometry, rand: Rand, amount: number, grain: number, tile: number): THREE.BufferGeometry {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, ox = rand() * 9, oy = rand() * 9, oz = rand() * 9, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Lay the stone picture on flat from whichever side this face looks to.
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay > ax && ay > az) uv.setXY(i, v.x / tile + ox, v.z / tile + oz);
    else if (ax > az) uv.setXY(i, v.z / tile + oz, v.y / tile + oy);
    else uv.setXY(i, v.x / tile + ox, v.y / tile + oy);
    const x = v.x * grain + ox, y = v.y * grain + oy, z = v.z * grain + oz;
    p.setXYZ(i, v.x + noise3(x, y, z, 0) * amount, v.y + noise3(y, z, x, 1) * amount * 0.7, v.z + noise3(z, x, y, 2) * amount);
  }
  // No two stones are quite the same shade.
  const shade = 0.78 + rand() * 0.4, warm = 1 + (rand() - 0.5) * 0.12;
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: p.count * 3 }, (_, i) => shade * [warm, 1, 2 - warm][i % 3]), 3));
  g.computeVertexNormals();
  // Points that touch share one direction, which rounds off the corners.
  const sums = new Map<string, THREE.Vector3>(), key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) sums.set(key(i), (sums.get(key(i)) ?? new THREE.Vector3()).add(v.fromBufferAttribute(n, i)));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(n, i).multiplyScalar(0.55).add(sums.get(key(i))!.clone().normalize().multiplyScalar(0.8)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** A tall rough standing stone, narrower at the top. */
export function standingStone(rand: Rand, w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 5, 12, 4).translate(0, h / 2, 0), p = g.attributes.position, taper = 0.12 + rand() * 0.25, skew = (rand() - 0.5) * 0.5;
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i) / h, sx = p.getX(i) / (w / 2), sz = p.getZ(i) / (d / 2), round = 1 - 0.16 * Math.abs(sx * sz) ** 1.5 - 0.1 * Math.max(0, u - 0.86) * 7 * Math.max(Math.abs(sx), Math.abs(sz));
    p.setXYZ(i, p.getX(i) * round * (1 - taper * u), p.getY(i) - Math.max(0, u - 0.8) * 5 * (sx * skew + 0.12 * (sx * sx + sz * sz)) * 0.35, p.getZ(i) * round * (1 - taper * 0.7 * u));
  }
  return craggy(g, rand, 0.09, 0.42, 1.7);
}
/** One squared block for walls. */
export const block = (rand: Rand, w: number, h: number, d: number) => craggy(new THREE.BoxGeometry(w * 0.985, h * 0.975, d, 3, 2, 2), rand, 0.022, 1.6, 1.3);

/** A smooth heap of snow. */
export const heap = (rand: Rand, w: number, h: number, d: number) => craggy(new THREE.SphereGeometry(0.5, 14, 8).scale(w, h * 2, d), rand, 0.05, 0.9, 3);

/** Snow lying along a ledge. */
export const ledge = (rand: Rand, w: number, h: number, d: number) => craggy(new THREE.BoxGeometry(w, h, d, 4, 2, 4), rand, 0.02, 1.4, 3);

/** A broken length of wall, laid block by block. `tops` gives its height along the way (metres). Snow for its ledges goes into `snow`. */
export function brokenWall(rand: Rand, long: number, tops: (u: number) => number, snow: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  const laid: { x: number; w: number; y: number; h: number; row: number }[] = [];
  for (let y = 0, row = 0; y < 5; row++) {
    const h = 0.3 + rand() * 0.12;
    for (let x = (row % 2 ? -0.3 : 0) - long / 2; x < long / 2; ) {
      const w = 0.38 + rand() * 0.6, mid = x + w / 2, u = mid / long + 0.5;
      // A block needs something under it, and stops where the wall has crumbled.
      const held = row === 0 || laid.some((b) => b.row === row - 1 && Math.abs(b.x - mid) < b.w / 2);
      if (u > 0 && u < 1 && held && y + h < tops(u) + (rand() - 0.5) * 0.45) laid.push({ x: mid, w, y, h, row });
      x += w;
    }
    y += h;
  }
  return laid.map((b) => {
    if (!laid.some((o) => o.row === b.row + 1 && Math.abs(o.x - b.x) < o.w / 2)) snow.push(ledge(rand, b.w * 0.99, 0.09, 0.76).translate(b.x, b.y + b.h + 0.03, 0));
    return block(rand, b.w, b.h, 0.72 + rand() * 0.07).rotateY((rand() - 0.5) * 0.03).translate(b.x, b.y + b.h / 2, (rand() - 0.5) * 0.05);
  });
}
