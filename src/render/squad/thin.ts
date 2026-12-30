/**
 * Takes away the triangles nobody can see. The fighters are cut very fine: one man has 100 to 200 thousand triangles, most of
 * them smaller than a dot on the screen, and built-in graphics feel every one. Here neighbouring points are drawn together
 * wherever the shape, the pattern, the shading and the way the piece bends stay (nearly) the same.
 */
import * as THREE from "three";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

// ── Knobs ──
/** The surface may end up this far from where it was (metres). */
const OFF = 0.0007;
/** The same for clothes and skin, which lie so close together that one would poke through the other. */
const OFF_WORN = 0.0004;
/** How much the other things weigh: a change of 1 in each counts as if the surface had moved this far (metres). */
const WEIGH = { normal: 0.012, uv: 0.02, color: 0.008, bends: 0.02 };
/** Never fewer than this share of the triangles. */
const LEAST = 0.12;

/** Wait for this once before the first fight. */
export const thinReady = () => MeshoptSimplifier.ready;

/** A place for each bone, far enough from the others, so that points which follow different bones are not drawn together. */
const place = (bone: number, c: number) => ((bone * [0.7549, 0.5698, 0.3247][c] + 0.13) % 1);

export function thin(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const { position, normal, uv, color, skinIndex, skinWeight } = g.attributes, n = position.count, index = g.index;
  if (!index || index.count < 600) return g;
  const points = new Float32Array(n * 3), looks = new Float32Array(n * 12), weights = [WEIGH.normal, WEIGH.normal, WEIGH.normal, WEIGH.uv, WEIGH.uv, WEIGH.color, WEIGH.color, WEIGH.color, WEIGH.color, WEIGH.bends, WEIGH.bends, WEIGH.bends];
  for (let i = 0; i < n; i++) {
    const at = i * 12;
    for (let c = 0; c < 3; c++) {
      points[i * 3 + c] = position.getComponent(i, c);
      looks[at + c] = normal.getComponent(i, c);
      if (skinIndex) for (let j = 0; j < 4; j++) looks[at + 9 + c] += skinWeight.getComponent(i, j) * place(skinIndex.getComponent(i, j), c);
    }
    if (uv) for (let c = 0; c < 2; c++) looks[at + 3 + c] = uv.getComponent(i, c);
    if (color) for (let c = 0; c < color.itemSize; c++) looks[at + 5 + c] = color.getComponent(i, c);
  }
  const all = Uint32Array.from(index.array), [kept] = MeshoptSimplifier.simplifyWithAttributes(all, points, 3, looks, 12, weights, null, Math.ceil((index.count * LEAST) / 3) * 3, skinIndex ? OFF_WORN : OFF, ["ErrorAbsolute"]);
  if (kept.length > index.count * 0.9) return g;
  // Only the points that are still used, in the order they are used.
  const [to, count] = MeshoptSimplifier.compactMesh(kept), out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const old = a.array, size = a.itemSize, fresh = new (old.constructor as Float32ArrayConstructor)(count * size);
    for (let i = 0; i < n; i++) if (to[i] < count) for (let c = 0; c < size; c++) fresh[to[i] * size + c] = old[i * size + c];
    out.setAttribute(name, new THREE.BufferAttribute(fresh, size, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(count > 65535 ? kept : Uint16Array.from(kept), 1));
  return out;
}
