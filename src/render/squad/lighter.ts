/**
 * Makes ten detailed fighters cheap enough to draw at once. A fighter is made of 25 to 120 pieces, and each one used to be
 * sent to the graphics card twice for every picture: once to be seen and once for the shadow. Here
 *   - the small hard pieces that are made of the same stuff are joined together,
 *   - all his clothes, armour and skin throw one simple shadow between them, from a coarse copy of him,
 *   - and nothing of him is drawn while he is out of the picture (his shadow still is).
 * Only the squad duel uses this. It changes nothing about how he moves.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Fighter } from "../duelFighter";

// ── Knobs ──
/** The coarse copy that throws the shadow is made of points this far apart (metres). A dot of the shadow map is about 0.6 cm. */
const COARSE = 0.02;
/** Hair and fur throw a shadow of their own, strand by strand, only this near to the camera (metres). */
const HAIR_NEAR = 5;
/** Nothing on his body is further than this from his hips (metres). */
const REACH = 1.7;
/** Things on this layer are only seen by the sun, not by the camera. */
export const SHADOW_ONLY = 1;

type Rigid = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

export class Lighter {
  /** Hair, fur and feathers: cut out of pictures, so their shadows need the pictures too. */
  private hair: THREE.Mesh[] = [];
  private round = new THREE.Sphere(new THREE.Vector3(), REACH);
  private hips = new THREE.Vector3();

  constructor(private fighter: Fighter) {
    const fig = fighter.figure;
    fig.root.updateMatrixWorld(true);
    // Weapons first: only pieces that hang on the same part of it, and nothing that moves by itself (a bolt, a ramrod, a bowstring).
    for (const w of fighter.arms) {
      if (w.draw) continue;
      const moving = new Set<unknown>(Object.values(w.gun ?? {}));
      const parts: THREE.Object3D[] = [];
      w.object.traverse((o) => void parts.push(o));
      for (const p of parts) join(p, p.children.filter((c) => isRigid(c) && !c.children.length && !moving.has(c)) as Rigid[]);
    }
    if (fig.shieldObject) join(fig.shieldObject, rigidIn(fig.shieldObject));

    const skinned: THREE.SkinnedMesh[] = [], solid: THREE.BufferGeometry[] = [];
    fig.root.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) skinned.push(o);
    });
    const { skeleton } = skinned[0];
    for (const m of skinned) {
      // Out of the picture when his whole body is.
      m.boundingSphere = this.round;
      m.frustumCulled = true;
      if (!m.castShadow || m.name === "cloak") continue; // (a cloak changes its shape as it flies)
      if ((m.material as THREE.Material).alphaTest > 0) this.hair.push(m);
      else {
        m.castShadow = false;
        solid.push(plain(m.geometry));
      }
    }
    // Helmets, buckles and pouches ride on one bone each.
    for (const [bone, holders] of fig.fixtures) {
      const here = holders[0], all = holders.flatMap((h) => rigidIn(h)), k = skeleton.bones.indexOf(bone), into = here.matrixWorld.clone().invert();
      for (const m of join(here, all)) {
        if (m.material.alphaTest > 0) {
          this.hair.push(m);
          continue;
        }
        m.castShadow = false;
        solid.push(plain(m.geometry, m.matrixWorld.clone().premultiply(into), k));
      }
    }
    const shadow = new THREE.SkinnedMesh(coarse(solid, COARSE), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    shadow.layers.set(SHADOW_ONLY);
    shadow.castShadow = true;
    shadow.frustumCulled = false;
    fig.root.add(shadow);
    shadow.bind(skeleton, new THREE.Matrix4());
  }

  /** After he has been put in his place for this picture. */
  update(camera: THREE.Camera) {
    const { root, hips } = this.fighter.figure;
    hips.getWorldPosition(this.hips);
    const near = this.hips.distanceTo(camera.position) < HAIR_NEAR;
    for (const h of this.hair) h.castShadow = near;
    this.round.center.copy(root.worldToLocal(this.hips));
  }
}

const isRigid = (o: THREE.Object3D): o is Rigid => o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh) && !(o instanceof THREE.InstancedMesh) && !Array.isArray(o.material);
function rigidIn(o: THREE.Object3D): Rigid[] {
  const out: Rigid[] = [];
  o.traverse((m) => {
    if (isRigid(m)) out.push(m);
  });
  return out;
}

/** Join `meshes` that are made of the same stuff into one each, hung on `parent`. Returns what there is now. */
function join(parent: THREE.Object3D, meshes: Rigid[]): Rigid[] {
  const groups = new Map<string, Rigid[]>(), out: Rigid[] = [], into = parent.matrixWorld.clone().invert();
  for (const m of meshes) {
    const a = m.geometry.attributes, key = [m.material.uuid, m.visible, m.castShadow, m.renderOrder, ...Object.keys(a).sort().map((n) => `${n}${a[n].itemSize}${a[n].array.constructor.name}${a[n].normalized}`)].join();
    // (Mirrored pieces are left alone: turned inside out they would look hollow.)
    if (m.matrixWorld.determinant() < 0 || Object.keys(m.geometry.morphAttributes).length) out.push(m);
    else groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  for (const g of groups.values()) {
    const joined = g.length < 2 ? null : mergeGeometries(g.map((m) => indexed(m.geometry.clone()).applyMatrix4(m.matrixWorld.clone().premultiply(into))));
    if (!joined) {
      out.push(...g);
      continue;
    }
    const one = new THREE.Mesh(joined, g[0].material);
    Object.assign(one, { castShadow: g[0].castShadow, receiveShadow: g[0].receiveShadow, renderOrder: g[0].renderOrder, visible: g[0].visible });
    parent.add(one);
    one.updateMatrixWorld(true);
    for (const m of g) m.removeFromParent();
    out.push(one);
  }
  return out;
}
function indexed(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
  g.clearGroups();
  return g;
}

/** Just the points of a piece and the bones they follow (all of them bone `k`, for a hard one). */
function plain(g: THREE.BufferGeometry, at?: THREE.Matrix4, k = 0): THREE.BufferGeometry {
  const n = g.attributes.position.count, out = new THREE.BufferGeometry(), copy = (name: string, type: typeof Float32Array | typeof Uint16Array) => {
    const a = g.attributes[name], all = new type(n * a.itemSize);
    for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) all[i * a.itemSize + c] = a.getComponent(i, c);
    out.setAttribute(name, new THREE.BufferAttribute(all, a.itemSize));
  };
  copy("position", Float32Array);
  if (at) {
    out.attributes.position.applyMatrix4(at);
    out.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array(n * 4).map((_, i) => (i % 4 ? 0 : k)), 4));
    out.setAttribute("skinWeight", new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4));
  } else {
    copy("skinIndex", Uint16Array);
    copy("skinWeight", Float32Array);
  }
  out.setIndex(g.index ? g.index.clone() : null);
  return indexed(out);
}

/** One rough copy of all the pieces: points that are nearly in the same place become one, and what is left of the surface between them stays. */
function coarse(pieces: THREE.BufferGeometry[], cell: number): THREE.BufferGeometry {
  const all = mergeGeometries(pieces), p = all.attributes.position, bone = all.attributes.skinIndex, weight = all.attributes.skinWeight, cells = new Map<number, number>(), to = new Uint32Array(p.count);
  const pos: number[] = [], bones: number[] = [], weights: number[] = [], count: number[] = [], at = (v: number) => Math.round(v / cell) + 512;
  for (let i = 0; i < p.count; i++) {
    const key = (at(p.getX(i)) * 1024 + at(p.getY(i))) * 1024 + at(p.getZ(i));
    let c = cells.get(key);
    if (c === undefined) {
      cells.set(key, (c = count.length));
      count.push(0);
      pos.push(0, 0, 0);
      for (let j = 0; j < 4; j++) bones.push(bone.getComponent(i, j)), weights.push(weight.getComponent(i, j));
    }
    to[i] = c;
    count[c]++;
    pos[c * 3] += p.getX(i);
    pos[c * 3 + 1] += p.getY(i);
    pos[c * 3 + 2] += p.getZ(i);
  }
  const index: number[] = [], seen = new Set<string>(), old = all.index!;
  for (let t = 0; t < old.count; t += 3) {
    const [a, b, c] = [to[old.getX(t)], to[old.getX(t + 1)], to[old.getX(t + 2)]];
    if (a === b || b === c || a === c) continue;
    const name = [a, b, c].sort((x, y) => x - y).join();
    if (seen.has(name)) continue;
    seen.add(name);
    index.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos.map((v, i) => v / count[Math.floor(i / 3)]), 3));
  out.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(bones, 4));
  out.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weights, 4));
  out.setIndex(index);
  return out;
}
