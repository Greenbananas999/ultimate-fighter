/**
 * One shared stack of pictures for all the fighters. Every cloth, leather and metal has a picture of its own, and each used to
 * be sent to the graphics card as a separate piece. Here the pictures are stacked like the pages of a book, and every point
 * of a man says which page it takes its look from, and how shiny, rough and coloured it is there. So nearly all of a man can be
 * drawn in two or three goes instead of about 30, and he looks the same as before.
 * lighter.ts hands the pieces over; `close` must be called once all the men of a fight are in.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { outsideFirst } from "./outside";
import { thin } from "./thin";

type Std = THREE.MeshStandardMaterial;
export type Piece = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
/** Where a piece goes when it becomes part of a bending one: how to move its points, and the bone it rides on. */
export interface Ride {
  at: THREE.Matrix4;
  bone: number;
}
/** What is drawn in one go: seen from the front only, from both sides, cut out of a picture (hair, fur, feathers), or with a big painted picture on it (shields, shirts). */
type Kind = "front" | "both" | "cut" | "bigFront" | "bigBoth" | "bigCut";
/** The numbers for shine and bumps are kept as whole ones up to 65535, which stands for this much. */
const MOST = 4;
/** A page is this many dots wide and high. The patterns that repeat all fit; bigger painted ones (shields, shirts) go on bigger pages of their own. */
const PAGE = 512, BIGGEST = 2048;
/** How carefully the pictures are read where a surface is seen at a slant. More is sharper and slower; bumps and shine can do with less than colour. */
const SLANT = { colour: 4, other: 2 };

type Picture = { width: number; height: number; data?: Uint8Array };
/** Pictures that are already the right size for a page, kept for later fights. */
const pages = new WeakMap<object, Uint8Array>();

/** A picture as a page of `w` by `h` dots, bottom row first. */
function page(t: THREE.Texture, w: number, h: number): Uint8Array {
  const image = t.image as Picture, keep = w === PAGE && h === PAGE;
  const had = keep && pages.get(t.source);
  if (had) return had;
  if (image.data && image.width === w && image.height === h) return image.data;
  let out: Uint8Array;
  if (image.data) {
    // Smaller patterns are laid side by side until the page is full (see `spread`).
    out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x += image.width) {
      const from = (y % image.height) * image.width * 4;
      out.set(image.data.subarray(from, from + image.width * 4), (y * w + x) * 4);
    }
  } else {
    const g = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })!;
    if (t.flipY) {
      g.translate(0, h);
      g.scale(1, -1);
    }
    g.imageSmoothingQuality = "high";
    g.drawImage(t.image as CanvasImageSource, 0, 0, w, h);
    out = new Uint8Array(g.getImageData(0, 0, w, h).data.buffer);
  }
  if (keep) pages.set(t.source, out);
  return out;
}

/** How much of the page one repeat of a picture covers. */
const spread = (t: THREE.Texture | null) => (t && (t.image as Picture).data ? (t.image as Picture).width / PAGE : 1);
const sameLay = (a: THREE.Texture, b: THREE.Texture) => a.repeat.equals(b.repeat) && a.offset.equals(b.offset) && a.wrapS === b.wrapS && spread(a) === spread(b);
const isBig = (t: THREE.Texture) => !(t.image as Picture).data && Math.max((t.image as Picture).width, (t.image as Picture).height) > PAGE;

/** Pictures of one sort (colours, bumps or shine), each once. Page 0 is blank, for pieces without a picture. */
class Book {
  private at = new Map<object, number>();
  private all: THREE.Texture[] = [];

  constructor(private blank: number[] | null) {}

  find(t: THREE.Texture | null): number {
    if (!t) return 0;
    const had = this.at.get(t.source);
    if (had !== undefined) return had;
    this.all.push(t);
    const n = this.all.length - (this.blank ? 0 : 1);
    this.at.set(t.source, n);
    return n;
  }

  print(colour: boolean): THREE.DataArrayTexture {
    const sides = this.all.map((t) => t.image as Picture), size = (k: "width" | "height") => (this.blank ? PAGE : Math.min(BIGGEST, Math.max(4, ...sides.map((s) => s[k]))));
    const w = size("width"), h = size("height"), one = w * h * 4, first = this.blank ? 1 : 0, data = new Uint8Array(one * Math.max(1, this.all.length + first));
    if (this.blank) for (let i = 0; i < one; i++) data[i] = this.blank[i % 4];
    this.all.forEach((t, i) => data.set(page(t, w, h), (i + first) * one));
    const book = new THREE.DataArrayTexture(data, w, h, data.length / one);
    // (Painted pictures are not patterns: they stop at their edges.)
    book.wrapS = book.wrapT = this.blank ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    book.magFilter = THREE.LinearFilter;
    book.minFilter = THREE.LinearMipmapLinearFilter;
    book.generateMipmaps = true;
    book.anisotropy = colour ? SLANT.colour : SLANT.other;
    if (colour) book.colorSpace = THREE.SRGBColorSpace;
    // (The card has its own copy from then on.)
    book.onUpdate = () => void ((book.image as { data: Uint8Array | null }).data = null);
    book.needsUpdate = true;
    return book;
  }
}

/** Replace `from` in the library's own program text. If a new version of the library words it differently, better to hear of it at once. */
function swap(text: string, from: string, to: string): string {
  if (!text.includes(from)) throw new Error(`The drawing program has changed: no "${from}"`);
  return text.split(from).join(to);
}
const chunk = (name: "map_fragment" | "roughnessmap_fragment" | "metalnessmap_fragment" | "normal_fragment_maps", from: string, to: string) => swap(THREE.ShaderChunk[name], from, to);

export class Sheet {
  private colours = new Book([255, 255, 255, 255]);
  private bigs = new Book(null);
  private bumps = new Book([128, 128, 255, 255]);
  private shines = new Book([255, 255, 255, 255]);
  private books: Record<string, { value: THREE.DataArrayTexture | null }> = { pColour: { value: null }, pBig: { value: null }, pBump: { value: null }, pShine: { value: null } };
  /** Bending and hard things have their own: one material drawn in two ways has to be set up again at every change. */
  private stuff = { bends: this.kinds(), hard: this.kinds() };
  /** Hair throws the shadow of its picture. */
  private cutShadow = { cut: { bends: this.shadow(false), hard: this.shadow(false) }, bigCut: { bends: this.shadow(true), hard: this.shadow(true) } };

  /**
   * Draw these pieces of one man (or one part of his weapon) in as few goes as possible. The ones that fit are taken away and
   * the new ones, which are returned, are hung on `parent`; the others stay as they were.
   * With `skeleton` the new ones bend with it, and `ride` says where a hard piece sits on it.
   */
  take(parent: THREE.Object3D, pieces: Piece[], skeleton?: THREE.Skeleton, ride?: Map<Piece, Ride>): Piece[] {
    const groups = new Map<Kind, Piece[]>(), made: Piece[] = [];
    for (const p of pieces) {
      if (!fits(p)) continue;
      const m = p.material as Std, big = m.map !== null && isBig(m.map), both = m.side === THREE.DoubleSide;
      const kind: Kind = m.alphaTest > 0 ? (big ? "bigCut" : "cut") : both ? (big ? "bigBoth" : "both") : big ? "bigFront" : "front";
      groups.set(kind, [...(groups.get(kind) ?? []), p]);
    }
    for (const [kind, g] of groups) {
      const shape = outsideFirst(thin(mergeGeometries(g.map((p) => this.dress(p, !!skeleton, ride?.get(p)))))), side = skeleton ? "bends" : "hard", stuff = this.stuff[side][kind];
      const one: Piece = skeleton ? new THREE.SkinnedMesh(shape, stuff) : new THREE.Mesh(shape, stuff);
      one.receiveShadow = true;
      one.castShadow = g.some((p) => p.castShadow);
      if (kind === "cut" || kind === "bigCut") one.customDepthMaterial = this.cutShadow[kind][side];
      parent.add(one);
      if (one instanceof THREE.SkinnedMesh) one.bind(skeleton!, new THREE.Matrix4());
      one.updateMatrixWorld(true);
      for (const p of g) p.removeFromParent();
      made.push(one);
    }
    return made;
  }

  /** All the men are in: bind the books. Also when the graphics card has lost them (see restore.ts): the pictures they were made of are still here. */
  close() {
    this.books.pColour.value = this.colours.print(true);
    this.books.pBig.value = this.bigs.print(true);
    this.books.pBump.value = this.bumps.print(false);
    this.books.pShine.value = this.shines.print(false);
  }

  /** The points of a piece, each with the look of its material written on it. */
  private dress(p: Piece, bends: boolean, ride?: Ride): THREE.BufferGeometry {
    const m = p.material as Std, g = p.geometry, n = g.attributes.position.count, out = new THREE.BufferGeometry();
    const put = (name: string, size: number, type: typeof Float32Array | typeof Uint16Array | typeof Uint8Array, f: (i: number, c: number) => number, share = false) => {
      const all = new type(n * size);
      for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) all[i * size + c] = f(i, c);
      out.setAttribute(name, new THREE.BufferAttribute(all, size, share));
    };
    const from = (name: string) => {
      const a = g.attributes[name];
      return (i: number, c: number) => a.getComponent(i, c);
    };
    put("position", 3, Float32Array, from("position"));
    put("normal", 3, Float32Array, from("normal"));
    const uv = g.attributes.uv, lay = m.map ?? m.normalMap ?? m.roughnessMap, k = spread(lay), repeat = lay?.repeat.toArray() ?? [1, 1], offset = lay?.offset.toArray() ?? [0, 0];
    put("uv", 2, Float32Array, (i, c) => (uv ? (uv.getComponent(i, c) * repeat[c] + offset[c]) * k : 0));
    if (ride) out.applyMatrix4(ride.at);
    else if (!bends) {
      p.updateMatrix();
      out.applyMatrix4(p.matrix);
    }
    const own = [...m.color.toArray(), 1], tint = m.vertexColors ? g.attributes.color : undefined;
    put("color", 4, Float32Array, (i, c) => own[c] * (tint && c < tint.itemSize ? tint.getComponent(i, c) : 1));
    const colour = m.map && isBig(m.map) ? this.bigs.find(m.map) : this.colours.find(m.map), which = [colour, this.bumps.find(m.normalMap), this.shines.find(m.roughnessMap), 0];
    put("pages", 4, Uint8Array, (_, c) => which[c]);
    const how = [m.roughness, m.metalness, m.normalScale.x, m.alphaTest].map((x) => Math.round((Math.min(MOST, x) / MOST) * 65535));
    put("how", 4, Uint16Array, (_, c) => how[c], true);
    if (ride) {
      put("skinIndex", 4, Uint16Array, (_, c) => (c ? 0 : ride.bone));
      put("skinWeight", 4, Float32Array, (_, c) => (c ? 0 : 1));
    } else if (bends) {
      put("skinIndex", 4, Uint16Array, from("skinIndex"));
      put("skinWeight", 4, Float32Array, from("skinWeight"));
    }
    out.setIndex(g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i));
    return out;
  }

  private kinds(): Record<Kind, Std> {
    const make = (side: THREE.Side, cut = false, big = false) => {
      // (The dot only tells the library that there are pictures; the real ones come from the books.)
      const m = new THREE.MeshStandardMaterial({ map: DOT, normalMap: DOT, roughnessMap: DOT, metalnessMap: DOT, roughness: 1, metalness: 1, vertexColors: true, side, alphaTest: cut ? 0.5 : 0 });
      m.onBeforeCompile = (s) => {
        this.open(s, cut, big);
        s.fragmentShader = swap(s.fragmentShader, "#include <roughnessmap_fragment>", chunk("roughnessmap_fragment", "texture2D( roughnessMap, vRoughnessMapUv )", "texture( pShine, vec3( vMapUv, vPages.z ) )").replace("#endif", "roughnessFactor *= vHow.x;\n#endif"));
        s.fragmentShader = swap(s.fragmentShader, "#include <metalnessmap_fragment>", chunk("metalnessmap_fragment", "texture2D( metalnessMap, vMetalnessMapUv )", "texelRoughness * vHow.y"));
        s.fragmentShader = swap(s.fragmentShader, "#include <normal_fragment_maps>", swap(chunk("normal_fragment_maps", "texture2D( normalMap, vNormalMapUv )", "texture( pBump, vec3( vMapUv, vPages.y ) )"), "mapN.xy *= normalScale", "mapN.xy *= vHow.z"));
      };
      m.customProgramCacheKey = () => `sheet ${cut} ${big}`;
      return m;
    };
    return { front: make(THREE.FrontSide), both: make(THREE.DoubleSide), cut: make(THREE.DoubleSide, true), bigFront: make(THREE.FrontSide, false, true), bigBoth: make(THREE.DoubleSide, false, true), bigCut: make(THREE.DoubleSide, true, true) };
  }

  private shadow(big: boolean): THREE.MeshDepthMaterial {
    const m = new THREE.MeshDepthMaterial({ map: DOT, alphaTest: 0.5 });
    m.onBeforeCompile = (s) => this.open(s, true, big);
    m.customProgramCacheKey = () => `sheet shadow ${big}`;
    return m;
  }

  /** What every program needs: the page numbers, the books, and the colour from its page. */
  private open(s: THREE.WebGLProgramParametersWithUniforms, cut: boolean, big: boolean) {
    Object.assign(s.uniforms, this.books);
    s.vertexShader = swap(s.vertexShader, "#include <common>", "#include <common>\nattribute vec4 pages;\nattribute vec4 how;\nflat varying vec4 vPages;\nflat varying vec4 vHow;");
    s.vertexShader = swap(s.vertexShader, "#include <begin_vertex>", `#include <begin_vertex>\nvPages = pages;\nvHow = how * ${MOST.toFixed(1)};`);
    s.fragmentShader = swap(s.fragmentShader, "#include <common>", `#include <common>
      uniform highp sampler2DArray pColour, pBig, pBump, pShine;
      flat varying vec4 vPages;
      flat varying vec4 vHow;`);
    s.fragmentShader = swap(s.fragmentShader, "#include <map_fragment>", chunk("map_fragment", "texture2D( map, vMapUv )", `texture( ${big ? "pBig" : "pColour"}, vec3( vMapUv, vPages.x ) )`));
    if (cut) s.fragmentShader = swap(s.fragmentShader, "#include <alphatest_fragment>", "if ( diffuseColor.a < vHow.w ) discard;");
  }
}

const DOT = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
DOT.needsUpdate = true;

/** Can this piece be drawn from the books? Not glass and jewels (they shine in their own way), nor anything see-through, glowing, faceted, mirrored or seen only from the back. */
function fits(p: Piece): boolean {
  const m = p.material as Std;
  if (m.type !== "MeshStandardMaterial" || Object.hasOwn(m, "onBeforeCompile") || !p.visible) return false;
  if (m.transparent || m.flatShading || m.wireframe || m.side === THREE.BackSide || m.emissive.getHex() || m.aoMap || m.bumpMap || m.alphaMap || m.emissiveMap || m.lightMap) return false;
  if (Object.keys(p.geometry.morphAttributes).length || p.matrixWorld.determinant() < 0 || m.roughnessMap !== m.metalnessMap) return false;
  // All its pictures have to lie on it in the same way, and patterns have to fill a page exactly.
  const all = [m.map, m.normalMap, m.roughnessMap].filter((t) => t !== null);
  return all.every((t) => t.rotation === 0 && t.channel === 0 && sameLay(t, all[0]) && fills(t));
}
function fills(t: THREE.Texture): boolean {
  const { data, width, height } = t.image as Picture;
  if (isBig(t) && t.wrapS !== THREE.ClampToEdgeWrapping) return false; // (the big pages don't repeat)
  return !data || (data instanceof Uint8Array && width === height && PAGE % width === 0);
}
