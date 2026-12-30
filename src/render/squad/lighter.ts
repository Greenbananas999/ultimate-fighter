/**
 * Makes detailed fighters cheap enough to draw. A fighter is made of 25 to 120 pieces, and each one used to be
 * sent to the graphics card twice for every picture: once to be seen and once for the shadow. Here
 *   - the pieces that are made of the same stuff are joined together, and then nearly all of them, whatever they are made
 *     of, by way of the shared stack of pictures in sheet.ts,
 *   - all his clothes, armour and skin throw one simple shadow between them, from a coarse copy of him,
 *   - and nothing of him is drawn while he is out of the picture (his shadow still is).
 * Both the duel and the squad duel use this. It changes nothing about how he moves.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Fighter } from "../duelFighter";
import type { Piece, Ride, Sheet } from "./sheet";
import { thin } from "./thin";

// ── Knobs ──
/** The coarse copy that throws the shadow is made of points this far apart (metres). A dot of the shadow map is about 0.6 cm. */
const COARSE = 0.02;
/** Hair and fur throw a shadow of their own, strand by strand, only this near to the camera (metres). */
const HAIR_NEAR = 5;
/** Nothing on his body is further than this from his hips (metres). */
const REACH = 1.7;
/**
 * On a computer that can't keep up (or when the Detail setting says so) every man is drawn as one plain piece, coloured but
 * without his cloth, leather and metal. A plain man who stands less tall in the picture than this share of its height also
 * has his hands worked out only every third picture.
 */
const SMALL_BELOW = 0.3;
/** That plain copy is made of points this far apart (metres). */
const PLAIN = 0.022;
/** Things on this layer are only seen by the sun, not by the camera. */
export const SHADOW_ONLY = 1;

type Rigid = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
type Bending = THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material>;
/** Used for the shadow of everything that bends. (Sharing one with the hard things makes the graphics library look up a different program at every change.) */
const BENDING = new THREE.MeshDepthMaterial();
/** What the shapes that are only there for their shadow are made of. */
const OUTLINE = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
/** What the plain copy of a far-off man is made of: every point has its own colour, and all the men share it. */
const FAR_OFF = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

const view = new THREE.Frustum(), both = new THREE.Matrix4(), seen = new THREE.Sphere();
/** What the camera can see. */
const inView = (camera: THREE.Camera) => view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

export class Lighter {
  /** Hair, fur and feathers: cut out of pictures, so their shadows need the pictures too. */
  private hair: THREE.Mesh[] = [];
  private round = new THREE.Sphere(new THREE.Vector3(), REACH);
  private hips = new THREE.Vector3();
  /** The plain copy of him, the detailed pieces it stands in for, and those of them that are put away while it shows. */
  private plain: THREE.SkinnedMesh;
  private detail: THREE.Mesh[] = [];
  private away: THREE.Object3D[] = [];

  /** `sheet`: the stack of pictures all the men of this fight share. `hairNear`: how near (metres) the camera has to be for hair to throw a shadow. */
  constructor(private fighter: Fighter, sheet: Sheet, private hairNear = HAIR_NEAR) {
    const fig = fighter.figure;
    fig.root.updateMatrixWorld(true);
    // Weapons first: only pieces that hang on the same part of it, and nothing that moves by itself (a bolt, a ramrod, a bowstring).
    for (const w of fighter.arms) {
      if (w.swing) continue;
      const moving = new Set<unknown>([...Object.values(w.gun ?? {}), ...(w.drawn ?? []), w.missile]);
      const parts: THREE.Object3D[] = [];
      w.object.traverse((o) => void parts.push(o));
      for (const p of parts) {
        const still = join(p, p.children.filter((c) => isRigid(c) && !c.children.length && !moving.has(c)) as Rigid[]);
        oneShadow(p, still);
        sheet.take(p, still);
      }
    }
    if (fig.shieldObject) {
      const still = join(fig.shieldObject, rigidIn(fig.shieldObject));
      oneShadow(fig.shieldObject, still);
      // (Those that hang deeper in it, tassels say, stay by themselves.)
      sheet.take(fig.shieldObject, still.filter((m) => m.parent === fig.shieldObject));
    }

    const bending: Bending[] = [], solid: THREE.BufferGeometry[] = [], coloured: THREE.BufferGeometry[] = [];
    fig.root.traverse((o) => {
      if (o instanceof THREE.SkinnedMesh) bending.push(o);
    });
    const { skeleton } = bending[0], skinned = joinBending(fig.root, bending, new Set<THREE.Material>(fig.outfit.skin));
    ownStuff(rigidIn(fig.root), new Set(skinned.map((m) => m.material)));
    for (const m of skinned) {
      // Out of the picture when his whole body is.
      m.boundingSphere = this.round;
      m.frustumCulled = true;
      if (m.name === "cloak") m.customDepthMaterial = BENDING;
      if (m.name === "cloak") continue; // (a cloak changes its shape as it flies)
      // (Eyes, brows and lashes are too small to see from afar.)
      if (!m.castShadow) this.detail.push(m);
      else if (m.material.alphaTest > 0) this.hair.push(m);
      else {
        m.castShadow = false;
        solid.push(plain(m.geometry));
        coloured.push(plain(m.geometry, undefined, 0, paintOf(m.material)));
        this.detail.push(m);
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
        coloured.push(plain(m.geometry, m.matrixWorld.clone().premultiply(into), k, paintOf(m.material)));
        this.detail.push(m);
      }
    }
    this.share(sheet, skeleton);
    this.plain = new THREE.SkinnedMesh(coarse(coloured, PLAIN, true), FAR_OFF);
    this.plain.visible = false;
    this.plain.receiveShadow = true;
    this.plain.boundingSphere = this.round;
    fig.root.add(this.plain);
    this.plain.bind(skeleton, new THREE.Matrix4());
    const shadow = new THREE.SkinnedMesh(coarse(solid, COARSE), OUTLINE);
    shadow.layers.set(SHADOW_ONLY);
    shadow.castShadow = true;
    shadow.customDepthMaterial = BENDING;
    shadow.frustumCulled = false;
    fig.root.add(shadow);
    shadow.bind(skeleton, new THREE.Matrix4());
  }

  /** What he wears, and what rides on one bone of his, goes onto the shared pictures. (After the plain copy and the shadow were made from it.) */
  private share(sheet: Sheet, skeleton: THREE.Skeleton) {
    const { root, fixtures, outfit } = this.fighter.figure, skin = new Set<THREE.Material>(outfit.skin), rides = new Map<Piece, Ride>();
    for (const [bone, holders] of fixtures) {
      // From the piece to the bone as it is now, and from there to where the bone was when the man was made.
      const k = skeleton.bones.indexOf(bone), made = skeleton.boneInverses[k].clone().invert().multiply(bone.matrixWorld.clone().invert());
      for (const h of holders) for (const m of rigidIn(h)) rides.set(m, { at: made.clone().multiply(m.matrixWorld), bone: k });
    }
    const wanted = (m: THREE.Object3D): m is Piece => (rides.has(m as Piece) || m instanceof THREE.SkinnedMesh) && !skin.has((m as Piece).material);
    for (const list of ["detail", "hair"] as const) {
      const all: THREE.Mesh[] = this[list], made = sheet.take(root, all.filter(wanted), skeleton, rides);
      for (const m of made) if (m instanceof THREE.SkinnedMesh) m.boundingSphere = this.round;
      this[list] = [...all.filter((m) => m.parent), ...made];
    }
    // His skin comes after his clothes, so that what they cover is not worked out for nothing.
    for (const m of this.detail) {
      if (!skin.has(m.material as THREE.Material)) continue;
      m.renderOrder = 1;
      m.geometry = thin(m.geometry);
    }
  }

  /** After he has been put in his place for this picture. Also notes whether anybody can see him or his shadow (`sun`: the way to the sun). `plain`: draw him plainly. */
  update(camera: THREE.Camera, sun?: THREE.Vector3, plain = false) {
    const { root, hips } = this.fighter.figure;
    hips.getWorldPosition(this.hips);
    const far = this.hips.distanceTo(camera.position);
    this.hairShadows(far < this.hairNear);
    const lens = camera instanceof THREE.PerspectiveCamera ? Math.tan((camera.fov * Math.PI) / 360) : 0.3, tall = 1.8 / (2 * far * lens);
    this.simple(plain);
    this.fighter.figure.small = plain && tall < SMALL_BELOW;
    // (A little before he comes into the picture, his hands are worked out again.)
    this.fighter.figure.unseen = !inView(camera).intersectsSphere(seen.set(this.hips, REACH + 0.6));
    if (this.fighter.figure.unseen && sun) {
      // (Nor his shadow: it lies on the ground away from the sun, longer when the sun is low.)
      const long = Math.min(4, 0.9 / Math.max(0.15, sun.y));
      seen.center.set(this.hips.x - sun.x * long, 0, this.hips.z - sun.z * long);
      this.fighter.figure.unseen = !view.intersectsSphere(seen);
    }
    this.round.center.copy(root.worldToLocal(this.hips));
  }

  /** Show the plain copy of him in place of his detailed pieces, or the other way round. */
  private simple(on: boolean) {
    if (on === this.plain.visible) return;
    this.plain.visible = on;
    if (on) this.away = this.detail.filter((m) => m.visible);
    for (const m of this.away) m.visible = !on;
  }

  hairShadows(on: boolean) {
    for (const h of this.hair) h.castShadow = on;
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

/** Everything about a material that can be seen: two with the same answer look the same. */
function lookOf(m: THREE.Material): string {
  // (One with changes of its own to the program is only like itself.)
  if (Object.hasOwn(m, "onBeforeCompile")) return m.uuid;
  const said = (v: unknown) => (v instanceof THREE.Texture ? v.uuid : v instanceof THREE.Color ? v.toArray().join() : JSON.stringify(v));
  return Object.entries(m).filter(([k]) => k !== "uuid" && k !== "name" && k !== "version" && k !== "_listeners").map(([k, v]) => `${k}=${said(v)}`).join();
}
const sameParts = (g: THREE.BufferGeometry) => Object.keys(g.attributes).sort().map((n) => `${n}${g.attributes[n].itemSize}${g.attributes[n].array.constructor.name}${g.attributes[n].normalized}`).join();

/** Clothes and armour that look alike become one piece. Not his skin (it flushes), the cloak (it flies), or anything see-through (the order matters). */
function joinBending(root: THREE.Object3D, meshes: Bending[], skin: Set<THREE.Material>): Bending[] {
  const groups = new Map<string, Bending[]>();
  for (const m of meshes) {
    const alone = m.name === "cloak" || skin.has(m.material) || m.material.transparent || !m.geometry.index;
    const key = alone ? m.uuid : [lookOf(m.material), m.visible, m.castShadow, m.renderOrder, sameParts(m.geometry)].join();
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return [...groups.values()].map((g) => {
    const joined = g.length < 2 ? null : mergeGeometries(g.map((m) => m.geometry));
    if (!joined) return g[0];
    const one: Bending = new THREE.SkinnedMesh(joined, g[0].material);
    Object.assign(one, { name: g[0].name, castShadow: g[0].castShadow, receiveShadow: g[0].receiveShadow, renderOrder: g[0].renderOrder, visible: g[0].visible });
    root.add(one);
    one.bind(g[0].skeleton, g[0].bindMatrix);
    for (const m of g) m.removeFromParent();
    return one;
  });
}

/** Hard things get a copy of any material that bending things use too: one material drawn in two ways has to be set up again at every change. */
function ownStuff(hard: Rigid[], used: Set<THREE.Material>) {
  const own = new Map<THREE.Material, THREE.Material>();
  for (const m of hard) {
    if (!used.has(m.material) || Object.hasOwn(m.material, "onBeforeCompile")) continue;
    if (!own.has(m.material)) own.set(m.material, m.material.clone());
    m.material = own.get(m.material)!;
  }
}

/** The same for one thing by itself (an arrow, a javelin): its pieces joined wherever they are made of the same stuff. */
export function joinHard<T extends THREE.Object3D>(thing: T): T {
  thing.updateMatrixWorld(true);
  join(thing, rigidIn(thing));
  return thing;
}

/** For a shadow it doesn't matter what a thing is made of, so all the parts of a weapon throw one shadow between them. */
function oneShadow(parent: THREE.Object3D, meshes: Rigid[]) {
  const all = meshes.filter((m) => m.castShadow && m.visible && !m.material.alphaTest);
  if (all.length < 2) return;
  const into = parent.matrixWorld.clone().invert();
  const shapes = all.map((m) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from({ length: m.geometry.attributes.position.count * 3 }, (_, i) => m.geometry.attributes.position.getComponent(Math.floor(i / 3), i % 3)), 3));
    g.setIndex(m.geometry.index ? m.geometry.index.clone() : null);
    return indexed(g).applyMatrix4(m.matrixWorld.clone().premultiply(into));
  });
  const shadow = new THREE.Mesh(mergeGeometries(shapes), OUTLINE);
  shadow.layers.set(SHADOW_ONLY);
  shadow.castShadow = true;
  for (const m of all) m.castShadow = false;
  parent.add(shadow);
}

/** Join `meshes` that are made of the same stuff into one each, hung on `parent`. Returns what there is now. */
function join(parent: THREE.Object3D, meshes: Rigid[]): Rigid[] {
  const groups = new Map<string, Rigid[]>(), out: Rigid[] = [], into = parent.matrixWorld.clone().invert();
  for (const m of meshes) {
    const key = [m.material.transparent ? m.material.uuid : lookOf(m.material), m.visible, m.castShadow, m.renderOrder, sameParts(m.geometry)].join();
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

/** The colour of a material at each place on its picture: its own colour times a small copy of the picture, so white breeches and black boots on one picture each keep their colour. */
type Paint = (u: number, v: number, into: number[]) => void;
const SMALL = 32, paints = new Map<THREE.Material, Paint>(), dab = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
function paintOf(m: THREE.Material): Paint {
  if (paints.has(m)) return paints.get(m)!;
  const stuff = m as THREE.MeshStandardMaterial, own = stuff.color ? stuff.color.clone() : new THREE.Color(1, 1, 1), map = stuff.map;
  // (Polished metal mostly shows what is round it, which a plain colour can't: it is made darker instead of white.)
  own.multiplyScalar(1 - 0.45 * (stuff.metalness ?? 0));
  const picture = map?.image as (CanvasImageSource & { data?: undefined }) | { data: ArrayLike<number>; width: number; height: number } | undefined;
  let paint: Paint = (_u, _v, into) => void own.toArray(into);
  try {
    if (map && picture) {
      let dots: ArrayLike<number>, full = 255, w = SMALL, h = SMALL;
      if (picture.data) {
        // (A picture made of numbers: every dot has four of them.)
        dots = picture.data;
        full = picture.data instanceof Float32Array ? 1 : 255;
        w = picture.width;
        h = picture.height;
      } else {
        dab.canvas.width = dab.canvas.height = SMALL;
        dab.drawImage(picture, 0, 0, SMALL, SMALL);
        dots = dab.getImageData(0, 0, SMALL, SMALL).data;
      }
      const space = map.colorSpace === THREE.SRGBColorSpace ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace, dot = new THREE.Color();
      // (A picture read from a canvas has its top row first; one made of numbers, or not flipped, its bottom row.)
      const topFirst = !picture.data && map.flipY, wrap = (x: number) => x - Math.floor(x);
      paint = (u, v, into) => {
        const x = Math.min(w - 1, Math.floor(wrap(u * map.repeat.x + map.offset.x) * w)), up = wrap(v * map.repeat.y + map.offset.y);
        const y = Math.min(h - 1, Math.floor((topFirst ? 1 - up : up) * h)), i = 4 * (y * w + x);
        dot.setRGB(dots[i] / full, dots[i + 1] / full, dots[i + 2] / full, space).multiply(own).toArray(into);
      };
      paint(0.5, 0.5, []);
    }
  } catch {
    // (A picture that can't be read this way: his own colour will do.)
    paint = (_u, _v, into) => void own.toArray(into);
  }
  paints.set(m, paint);
  return paint;
}

/** Just the points of a piece and the bones they follow (all of them bone `k`, for a hard one). */
function plain(g: THREE.BufferGeometry, at?: THREE.Matrix4, k = 0, paint?: Paint): THREE.BufferGeometry {
  const n = g.attributes.position.count, out = new THREE.BufferGeometry(), copy = (name: string, type: typeof Float32Array | typeof Uint16Array) => {
    const a = g.attributes[name], all = new type(n * a.itemSize);
    for (let i = 0; i < n; i++) for (let c = 0; c < a.itemSize; c++) all[i * a.itemSize + c] = a.getComponent(i, c);
    out.setAttribute(name, new THREE.BufferAttribute(all, a.itemSize));
  };
  copy("position", Float32Array);
  if (paint) {
    const uv = g.attributes.uv, all = new Float32Array(n * 3), rgb: number[] = [];
    for (let i = 0; i < n; i++) {
      paint(uv ? uv.getX(i) : 0.5, uv ? uv.getY(i) : 0.5, rgb);
      all.set(rgb, i * 3);
    }
    out.setAttribute("color", new THREE.BufferAttribute(all, 3));
  }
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
function coarse(pieces: THREE.BufferGeometry[], cell: number, apart = false): THREE.BufferGeometry {
  const all = mergeGeometries(pieces), p = all.attributes.position, bone = all.attributes.skinIndex, weight = all.attributes.skinWeight, tint = all.attributes.color, cells = new Map<number, number>(), to = new Uint32Array(p.count);
  const pos: number[] = [], bones: number[] = [], weights: number[] = [], count: number[] = [], tints: number[] = [], at = (v: number) => Math.round(v / cell) + 512;
  // (`apart`: the pieces stay separate, so that the colour of a coat doesn't run into the skin under it.)
  let sum = 0;
  const ends = pieces.map((g) => (sum += g.attributes.position.count));
  for (let i = 0, piece = 0; i < p.count; i++) {
    while (apart && i >= ends[piece]) piece++;
    const key = ((at(p.getX(i)) * 1024 + at(p.getY(i))) * 1024 + at(p.getZ(i))) * 256 + piece;
    let c = cells.get(key);
    if (c === undefined) {
      cells.set(key, (c = count.length));
      count.push(0);
      pos.push(0, 0, 0);
      if (tint) tints.push(tint.getX(i), tint.getY(i), tint.getZ(i));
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
  if (tint) {
    out.setAttribute("color", new THREE.Float32BufferAttribute(tints, 3));
    out.computeVertexNormals();
  }
  return out;
}
