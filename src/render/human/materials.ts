/**
 * What things are made of. Every material is painted by code once and then reused: a small repeating
 * picture with matching bumps, shine and metal, so chain mail has rings and wool has a weave.
 * `size` is how many metres one repeat covers (pass the same number to the tailor as `tile`).
 */
import * as THREE from "three";
import { picture } from "./data";

/** What one spot of a material looks like. Height is in "bump" units; colour multiplies the material's own colour. */
interface Spot {
  h: number;
  r: number;
  g: number;
  b: number;
  rough: number;
  metal: number;
}
interface Tile {
  map: THREE.Texture;
  normal: THREE.Texture;
  orm: THREE.Texture;
}
const tiles = new Map<string, Tile>();

/** Repeatable random number (0 to 1) for a grid square. */
const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth random hills, `n` across and `m` up one repeat. */
function noise(u: number, v: number, n: number, seed = 0, m = n): number {
  const x = u * n, y = v * m, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const at = (a: number, b: number) => hash((((xi + a) % n) + n) % n + seed * 17, (((yi + b) % m) + m) % m + seed * 31);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (at(0, 0) * (1 - sx) + at(1, 0) * sx) * (1 - sy) + (at(0, 1) * (1 - sx) + at(1, 1) * sx) * sy;
}
const cloud = (u: number, v: number, n: number, seed = 0, m = n) => noise(u, v, n, seed, m) * 0.5 + noise(u, v, n * 2, seed + 1, m * 2) * 0.3 + noise(u, v, n * 4, seed + 2, m * 4) * 0.2;
const step = THREE.MathUtils.smoothstep;
const frac = (x: number) => x - Math.floor(x);

function makeTile(name: string, px: number, bump: number, fn: (u: number, v: number, s: Spot) => void): Tile {
  const had = tiles.get(name);
  if (had) return had;
  const s: Spot = { h: 0, r: 1, g: 1, b: 1, rough: 0.8, metal: 0 };
  const h = new Float32Array(px * px), map = new Uint8Array(px * px * 4), nor = new Uint8Array(px * px * 4), orm = new Uint8Array(px * px * 4);
  const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const i = y * px + x;
    s.r = s.g = s.b = 1;
    fn(x / px, y / px, s);
    h[i] = s.h;
    map.set([byte(s.r), byte(s.g), byte(s.b), 255], i * 4);
    orm.set([255, byte(s.rough), byte(s.metal), 255], i * 4);
  }
  // Slopes of the bumps become directions the light bounces off.
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const i = y * px + x;
    const dx = (h[y * px + ((x + 1) % px)] - h[y * px + ((x + px - 1) % px)]) * bump, dy = (h[((y + 1) % px) * px + x] - h[((y + px - 1) % px) * px + x]) * bump;
    const len = Math.hypot(dx, dy, 1);
    nor.set([byte(0.5 - dx / len / 2), byte(0.5 - dy / len / 2), byte(0.5 + 0.5 / len), 255], i * 4);
  }
  const tex = (data: Uint8Array, colour: boolean) => {
    const t = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, px, px);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (colour) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const t = { map: tex(map, true), normal: tex(nor, false), orm: tex(orm, false) };
  tiles.set(name, t);
  return t;
}

export interface Stuff {
  mat: THREE.MeshStandardMaterial;
  /** Metres covered by one repeat of the pattern. */
  size: number;
}
interface Extra {
  rough?: number;
  metal?: number;
  bumps?: number;
  both?: boolean;
}
function stuff(size: number, tile: Tile, color: THREE.ColorRepresentation, x: Extra = {}): Stuff {
  const mat = new THREE.MeshStandardMaterial({ color, map: tile.map, normalMap: tile.normal, roughnessMap: tile.orm, metalnessMap: tile.orm, roughness: x.rough ?? 1, metalness: x.metal ?? 1, side: x.both ? THREE.DoubleSide : THREE.FrontSide });
  mat.normalScale.setScalar(x.bumps ?? 1);
  return { mat, size };
}

/** Woven cloth with soft creases. Wool is coarse, linen finer, silk smooth and a little shiny. */
export function cloth(color: string, kind: "wool" | "linen" | "silk" = "wool", both = false): Stuff {
  const threads = kind === "wool" ? 90 : 130;
  const t = makeTile(`cloth-${kind}`, 512, kind === "silk" ? 2.2 : 3.2, (u, v, s) => {
    const a = Math.sin(u * threads * Math.PI * 2), b = Math.sin(v * threads * Math.PI * 2), over = (Math.floor(u * threads * 2) + Math.floor(v * threads * 2)) % 2;
    const thread = over ? Math.abs(a) : Math.abs(b), wear = cloud(u, v, 5, 3), crease = cloud(u + noise(u, v, 3, 9) * 0.25, v, 4, 5, 2);
    s.h = thread * (kind === "silk" ? 0.05 : 0.22) + crease * 5;
    const c = 0.8 + thread * 0.08 + wear * 0.16 + (crease - 0.5) * 0.18 - (hash(Math.floor(u * 256), Math.floor(v * 256)) - 0.5) * (kind === "wool" ? 0.07 : 0.02);
    s.r = s.g = s.b = c;
    s.rough = kind === "silk" ? 0.45 + wear * 0.1 : 0.92;
    s.metal = 0;
  });
  return stuff(0.32, t, color, { both });
}

export function leather(color: string, both = false): Stuff {
  const t = makeTile("leather", 256, 2.4, (u, v, s) => {
    // Pebbled grain: distance to the nearest of a scatter of points.
    let near = 9;
    const n = 22, x = u * n, y = v * n;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cx = Math.floor(x) + i, cy = Math.floor(y) + j, wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
      near = Math.min(near, Math.hypot(cx + hash(wx, wy) - x, cy + hash(wy + 7, wx + 3) - y));
    }
    const scuff = cloud(u, v, 4, 2), worn = step(scuff, 0.52, 0.72);
    s.h = near * 0.5 + scuff * 1.5;
    const c = 0.72 + scuff * 0.3 - (1 - Math.min(1, near * 2.2)) * 0.05;
    s.r = c + worn * 0.16;
    s.g = c + worn * 0.13;
    s.b = c + worn * 0.1;
    s.rough = 0.62 + scuff * 0.2 - worn * 0.08;
    s.metal = 0;
  });
  return stuff(0.22, t, color, { both });
}

/** Beaten metal: faint hammer marks, scratches and tarnish in the hollows. `polish` 0 = rough iron, 1 = mirror bright. */
export function metal(color: string, polish = 0.6, both = false): Stuff {
  const t = makeTile("metal", 512, 1, (u, v, s) => {
    const dents = cloud(u, v, 14, 4), grime = cloud(u, v, 5, 8) * 0.85 + noise(u, v, 23, 9) * 0.15;
    let scratch = 0;
    for (let k = 0; k < 5; k++) {
      const a = 0.6 + k * 1.1, line = frac((u * Math.round(Math.cos(a) * 5) + v * Math.round(Math.sin(a) * 5)) * 3 + hash(k, 3));
      scratch = Math.max(scratch, (1 - step(Math.abs(line - 0.5), 0, 0.012)) * step(noise(u, v, 7, 20 + k), 0.62, 0.8));
    }
    s.h = dents * 0.7 - scratch * 0.2 + (hash(Math.floor(u * 512), Math.floor(v * 512)) - 0.5) * 0.03;
    const dull = step(grime, 0.42, 0.75);
    const c = 0.97 - dull * 0.16 + scratch * 0.05;
    s.r = c;
    s.g = c - dull * 0.02;
    s.b = c - dull * 0.05;
    s.rough = 0.55 + dull * 0.35 + (noise(u, v, 64, 5) - 0.5) * 0.14 + scratch * 0.2;
    s.metal = 1;
  });
  // Not quite pure metal, so a blade never turns black when it happens to mirror the dark ground.
  return stuff(0.35, t, color, { rough: 1.05 - polish * 0.65, metal: 0.86, both });
}

/** Chain mail: rows of linked rings, each row lying the other way. */
export function mail(color = "#9aa0a6", both = false): Stuff {
  const t = makeTile("mail", 256, 2.6, (u, v, s) => {
    const n = 8;
    let h = 0;
    for (let row = -1; row <= 1; row++) {
      const y = v * n - row, r = Math.floor(y), odd = ((r % 2) + 2) % 2;
      for (let k = -1; k <= 1; k++) {
        const cx = Math.floor(u * n + (odd ? 0.5 : 0)) + k + (odd ? 0 : 0.5), dx = u * n - cx + (odd ? 0 : 0), dy = v * n - (r + 0.5);
        const ring = Math.hypot(dx, dy * 0.92), band = 1 - Math.min(1, Math.abs(ring - 0.52) / 0.17);
        if (band > 0) h = Math.max(h, Math.sqrt(band) * (0.72 + 0.28 * Math.sin(Math.atan2(dy, dx) + (odd ? 0 : Math.PI))));
      }
    }
    s.h = h * 2;
    const c = 0.12 + h * 0.88;
    s.r = s.g = s.b = c;
    s.rough = 0.78 - h * 0.36;
    s.metal = 0.55 + h * 0.45;
  });
  return stuff(0.075, t, color, { both });
}

/** Overlapping scales, like a fish: bronze, iron or horn. */
export function scales(color: string, isMetal = true, both = false): Stuff {
  const t = makeTile(`scales-${isMetal}`, 256, 3, (u, v, s) => {
    const n = 5;
    let h = 0, edge = 0, id = 0;
    for (let row = 1; row >= -1; row--) {
      const r = Math.floor(v * n) + row, odd = ((r % 2) + 2) % 2, x = u * n + odd * 0.5, cx = Math.floor(x) + 0.5;
      const dx = (x - cx) / 0.52, dy = v * n - r; // 0 at the scale's tip
      const tip = 0.62 * (1 - Math.sqrt(Math.max(0, 1 - dx * dx)));
      if (dy > tip && dy < 1.7) {
        h = 1 - (dy - tip) * 0.45 - dx * dx * 0.25;
        edge = 1 - step(dy - tip, 0, 0.12);
        id = hash(Math.floor(x) % n, ((r % n) + n) % n);
      }
    }
    s.h = h * 2.4;
    const c = 0.62 + h * 0.3 + id * 0.12 + edge * 0.12;
    s.r = s.g = s.b = c;
    s.rough = 0.42 + id * 0.18 + (1 - h) * 0.25;
    s.metal = isMetal ? 1 : 0;
  });
  return stuff(0.14, t, color, { both });
}

/** Small plates laced together in rows with coloured cord (samurai and steppe armour). */
export function lamellar(plate: string, cord: string, isMetal = true, both = false): Stuff {
  const P = new THREE.Color(plate), C = new THREE.Color(cord);
  const t = makeTile(`lamellar-${plate}-${cord}-${isMetal}`, 512, 3.4, (u, v, s) => {
    const rows = 3, cols = 10, y = frac(v * rows), x = frac(u * cols);
    const lame = y * 0.9 + 0.1; // each row overlaps the one below: thick at the bottom edge, tucked in at the top
    const seam = step(Math.abs(x - 0.5), 0.42, 0.5);
    const rise = 1 - step(y, 0, 0.05) * 0;
    // Pairs of cords run up and down over the plates.
    const cx = frac(u * cols * 2 + 0.25), lace = (1 - step(Math.abs(cx - 0.5), 0.2, 0.28)) * step(y, 0.24, 0.3) * (1 - step(y, 0.96, 1));
    const twist = Math.sin((v * rows * 26 + u * cols) * Math.PI);
    s.h = (1 - lame) * 1.7 * rise - seam * 0.35 * (1 - lace) + lace * (0.75 + twist * 0.1);
    const worn = cloud(u, v, 6, 12), shade = lace ? 0.72 + twist * 0.1 + worn * 0.25 : 0.7 + worn * 0.35 - seam * 0.35, dark = 0.55 + 0.45 * step(1 - y, 0, 0.12);
    const c = lace > 0.5 ? C : P;
    // The picture carries real colours here, so convert to screen values.
    const out = new THREE.Color(c.r, c.g, c.b).convertLinearToSRGB();
    s.r = out.r * shade * dark;
    s.g = out.g * shade * dark;
    s.b = out.b * shade * dark;
    s.rough = lace > 0.5 ? 0.75 : 0.34 + worn * 0.25;
    s.metal = lace > 0.5 || !isMetal ? 0 : 0.85;
  });
  return stuff(0.15, t, "#ffffff", { both });
}

/** Padded cloth sewn in vertical channels. */
export function quilted(color: string, both = false): Stuff {
  const t = makeTile("quilted", 256, 4, (u, v, s) => {
    const x = frac(u * 5), puff = Math.sqrt(Math.max(0, 1 - (x * 2 - 1) ** 2)), stitch = step(Math.sin(v * 60 * Math.PI), 0, 0.4), wear = cloud(u, v, 5, 6);
    s.h = puff * 5 + noise(u, v, 40, 2) * 0.3 + wear;
    s.r = s.g = s.b = 0.62 + puff * 0.2 + wear * 0.2 - (x < 0.05 || x > 0.95 ? 0.15 * stitch : 0);
    s.rough = 0.92;
    s.metal = 0;
  });
  return stuff(0.2, t, color, { both });
}

/** Short hair lying downwards; `spots` paints a big cat's coat over it. */
export function fur(color: string, spots: "none" | "jaguar" | "leopard" | "cow" = "none", both = false): Stuff {
  const t = makeTile(`fur-${spots}`, 512, 3, (u, v, s) => {
    const lie = u + (noise(u, v, 6, 4) - 0.5) * 0.03, strand = noise(lie, v, 160, 7, 19) * 0.6 + noise(lie, v, 90, 3, 27) * 0.4, tuft = cloud(u, v, 7, 1);
    s.h = strand * 1.5 + tuft * 1.6;
    let c = 0.62 + strand * 0.3 + tuft * 0.2, r = c, g = c, b = c;
    if (spots === "jaguar" || spots === "leopard") {
      // Rosettes: broken dark rings round a darker middle.
      const n = spots === "jaguar" ? 5 : 8, x = u * n, y = v * n;
      let ring = 0, core = 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const cx = Math.floor(x) + i, cy = Math.floor(y) + j, wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
        const dx = x - cx - 0.2 - hash(wx, wy) * 0.6, dy = y - cy - 0.2 - hash(wy + 5, wx + 9) * 0.6, size = 0.27 + hash(wx + 3, wy + 1) * 0.09, d = Math.hypot(dx, dy * 0.85), a = Math.atan2(dy, dx);
        const gap = step(Math.sin(a * 4 + hash(wx, wy + 2) * 6), -0.75, -0.35);
        ring = Math.max(ring, (1 - step(Math.abs(d - size), 0.05, 0.1)) * gap);
        core = Math.max(core, 1 - step(d, size * 0.6, size));
        if (spots === "jaguar") ring = Math.max(ring, 1 - step(d, 0.03, 0.06));
      }
      r *= 1 - core * 0.18;
      g *= 1 - core * 0.3;
      b *= 1 - core * 0.42;
      const k = 1 - ring * 0.9;
      r *= k;
      g *= k;
      b *= k;
    } else if (spots === "cow") {
      const patch = step(cloud(u, v, 3, 31), 0.5, 0.54);
      c = 1 - patch * 0.85;
      r *= c;
      g *= c * (1 - patch * 0.1);
      b *= c * (1 - patch * 0.2);
    }
    s.r = r;
    s.g = g;
    s.b = b;
    s.rough = 0.88;
    s.metal = 0;
  });
  return stuff(spots === "none" ? 0.3 : 0.42, t, color, { both });
}

export function wood(color: string): Stuff {
  const t = makeTile("wood", 256, 1.6, (u, v, s) => {
    const warp = noise(u, v, 4, 3) * 0.12, grain = noise(u + warp, v, 48, 5, 7) * 0.6 + noise(u + warp, v, 96, 6, 29) * 0.4, band = Math.sin((u + warp) * Math.PI * 10) * 0.5 + 0.5;
    s.h = grain * 1.2;
    const c = 0.6 + grain * 0.3 + band * 0.12;
    s.r = c;
    s.g = c * 0.98;
    s.b = c * 0.94;
    s.rough = 0.66 + grain * 0.2;
    s.metal = 0;
  });
  return stuff(0.25, t, color);
}

/** A painted face (shield, surcoat): `draw` paints on a canvas; the bumps come from another material. */
export function painted(name: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, rough = 0.6, metalness = 0): THREE.MeshStandardMaterial {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  draw(g);
  // Wear: scuffs, chips and grime over whatever was painted.
  const rand = (k: number) => hash(Math.round(k * 10), name.length * 13 + w);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = rand(i) < 0.55 ? `rgba(20,12,6,${rand(i + 0.3) * 0.12})` : `rgba(255,240,215,${rand(i + 0.6) * 0.07})`;
    const s = 1 + rand(i + 0.1) * (w / 90);
    g.fillRect(rand(i + 0.2) * w, rand(i + 0.4) * h, s * (1 + rand(i + 0.7) * 4), s * 0.6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.name = name;
  return new THREE.MeshStandardMaterial({ map: t, roughness: rough, metalness });
}

export type SkinKind = "caucasian" | "weathered" | "african" | "asian" | "woman-caucasian" | "woman-asian" | "woman-african";
/** Real skin, tinted from the picture's own colour towards `tone`. */
export function skin(kind: SkinKind, tone: string): THREE.MeshPhysicalMaterial {
  const own = { caucasian: "#dcb094", weathered: "#e0b083", african: "#63402c", asian: "#dab394", "woman-caucasian": "#d8b196", "woman-asian": "#dfb798", "woman-african": "#71432e" }[kind];
  const a = new THREE.Color(tone), b = new THREE.Color(own);
  const tint = new THREE.Color(Math.min(1.6, a.r / b.r), Math.min(1.6, a.g / b.g), Math.min(1.6, a.b / b.b));
  const pores = makeTile("pores", 256, 1.1, (u, v, s) => {
    s.h = noise(u, v, 70, 1) * 0.8 + noise(u, v, 128, 2) * 0.5 + cloud(u, v, 10, 3) * 0.8;
    s.rough = 0.8 + noise(u, v, 30, 6) * 0.2;
  });
  const normal = pores.normal.clone();
  normal.repeat.set(9, 9);
  normal.needsUpdate = true;
  const m = new THREE.MeshPhysicalMaterial({ map: picture(`skin-${kind}`), color: tint, normalMap: normal, roughness: kind.endsWith("african") ? 0.52 : 0.58, metalness: 0, sheen: 0.3, sheenRoughness: 0.5, sheenColor: new THREE.Color("#a03a20") });
  m.normalScale.setScalar(0.16);
  return m;
}

/** Hair painted on thin strips. The picture is pale, so `color` decides the shade. */
export function strands(name: string, color: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ map: picture(name), color: new THREE.Color(color).multiplyScalar(1.3), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.62, metalness: 0 });
}
let lockPicture: THREE.Texture | null = null;
/** Four different locks of straight hair side by side, root at the top, thinning to separate hairs at the tip. */
export function lockHair(color: string): THREE.MeshStandardMaterial {
  if (!lockPicture) {
    const c = document.createElement("canvas"), w = (c.width = 512), h = (c.height = 512), g = c.getContext("2d")!;
    for (let n = 0; n < 4; n++) for (let i = 0; i < 150; i++) {
      const k = n * 200 + i, u = hash(k, 1), long = h * (0.62 + 0.38 * hash(k, 2) * (1 - Math.abs(u * 2 - 1) * 0.35)), x0 = (n + 0.07 + u * 0.86) * (w / 4), x1 = (n + 0.5 + (u - 0.5) * (0.5 + hash(k, 3) * 0.4)) * (w / 4), light = Math.round(110 + 130 * (hash(Math.floor(u * 11), n + 4) * 0.55 + hash(k, 5) * 0.45));
      g.strokeStyle = `rgb(${light},${light},${light})`;
      g.lineWidth = 1.2 + hash(k, 6) * 2.2;
      g.beginPath();
      g.moveTo(x0, 0);
      g.quadraticCurveTo(x0 + (hash(k, 7) - 0.5) * 12, long * 0.55, x1, long);
      g.stroke();
    }
    lockPicture = new THREE.CanvasTexture(c);
    lockPicture.colorSpace = THREE.SRGBColorSpace;
    lockPicture.anisotropy = 8;
  }
  return new THREE.MeshStandardMaterial({ map: lockPicture, color: new THREE.Color(color).multiplyScalar(1.5), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.55, metalness: 0 });
}

export const plain = (color: THREE.ColorRepresentation, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** Woven cloth with a second colour: broad stripes down it, crossed into checks, or a chessboard of squares. */
function coloured(kind: "stripe" | "check" | "chess", color: string, other: string, both: boolean): Stuff {
  const a = new THREE.Color(color).convertLinearToSRGB(), b = new THREE.Color(other).convertLinearToSRGB(), threads = 100, n = kind === "stripe" ? 8 : 4;
  const t = makeTile(`${kind}-${color}-${other}`, 512, 3, (u, v, s) => {
    const p = Math.abs(Math.sin(u * threads * Math.PI * 2)), q = Math.abs(Math.sin(v * threads * Math.PI * 2)), over = (Math.floor(u * threads * 2) + Math.floor(v * threads * 2)) % 2;
    const wear = cloud(u, v, 5, 3), shade = 0.74 + (over ? p : q) * 0.1 + wear * 0.26, x = frac(u * n), y = frac(v * n);
    const line = (w: number) => (w < 0.42 ? 1 : w > 0.66 && w < 0.74 ? 0.85 : 0), mixed = kind === "chess" ? (Math.floor(u * n) + Math.floor(v * n)) % 2 : kind === "stripe" ? (x < 0.34 ? 1 : 0) : (line(x) + line(y)) / 2;
    s.h = (over ? p : q) * 0.22 + cloud(u, v, 4, 5) * 4;
    s.r = (a.r + (b.r - a.r) * mixed) * shade;
    s.g = (a.g + (b.g - a.g) * mixed) * shade;
    s.b = (a.b + (b.b - a.b) * mixed) * shade;
    s.rough = 0.92;
    s.metal = 0;
  });
  return stuff(0.32, t, "#ffffff", { both });
}
export const striped = (color: string, other: string, both = false) => coloured("stripe", color, other, both);
export const checked = (color: string, other: string, both = false) => coloured("check", color, other, both);
export const chequered = (color: string, other: string, both = false) => coloured("chess", color, other, both);

/** Hides cut into long strips and sewn side by side, light against dark, hair outside. */
export function hideStrips(color: string, other: string, both = false): Stuff {
  const a = new THREE.Color(color).convertLinearToSRGB(), b = new THREE.Color(other).convertLinearToSRGB(), n = 8;
  const t = makeTile(`strips-${color}-${other}`, 512, 3, (u, v, s) => {
    const strip = Math.floor(u * n), x = frac(u * n), dark = strip % 2 ? 0.85 + 0.15 * hash(strip, 3) : 0.18 * hash(strip, 5), strand = noise(u + (noise(u, v, 6, 4) - 0.5) * 0.03, v, 160, 7, 19), wear = cloud(u, v, 5, 3);
    const seam = x < 0.05 || x > 0.95 ? 1 : 0, stitch = (x < 0.1 || x > 0.9) && frac(v * 28) < 0.3 ? 1 : 0, shade = (0.66 + strand * 0.26 + wear * 0.2) * (1 - seam * 0.45);
    s.h = strand * 1.4 + wear * 1.5 - seam * 2 + stitch;
    s.r = (a.r + (b.r - a.r) * dark) * shade + stitch * 0.12;
    s.g = (a.g + (b.g - a.g) * dark) * shade + stitch * 0.1;
    s.b = (a.b + (b.b - a.b) * dark) * shade + stitch * 0.07;
    s.rough = 0.9;
    s.metal = 0;
  });
  return stuff(0.44, t, "#ffffff", { both });
}

/** Thick felt or hide set all over with metal discs. */
export function studded(color: string, metalColor: string, both = false): Stuff {
  const a = new THREE.Color(color).convertLinearToSRGB(), b = new THREE.Color(metalColor).convertLinearToSRGB();
  const t = makeTile(`studs-${color}-${metalColor}`, 512, 3, (u, v, s) => {
    const row = Math.floor(v * 4), x = frac(u * 4 + (row % 2) * 0.5) - 0.5, y = frac(v * 4) - 0.5, d = Math.hypot(x, y), disc = 1 - step(d, 0.2, 0.22), wear = cloud(u, v, 6, 3), shade = 0.72 + wear * 0.36;
    s.h = disc * (2.5 - d * 6) + wear * 2;
    s.r = (disc ? b.r : a.r) * shade;
    s.g = (disc ? b.g : a.g) * shade;
    s.b = (disc ? b.b : a.b) * shade;
    s.rough = disc ? 0.38 + wear * 0.2 : 0.92;
    s.metal = disc ? 0.85 : 0;
  });
  return stuff(0.36, t, "#ffffff", { both });
}

/** Printed camouflage: `color` with soft patches of `other` and a few small dark and pale shapes. */
export function camo(color: string, other: string, both = false): Stuff {
  const screen = (c: THREE.Color) => c.convertLinearToSRGB(), a = screen(new THREE.Color(color)), b = screen(new THREE.Color(other)), dark = screen(new THREE.Color(other).multiplyScalar(0.42)), pale = screen(new THREE.Color(color).multiplyScalar(1.55));
  const t = makeTile(`camo-${color}-${other}`, 512, 3, (u, v, s) => {
    const weave = Math.sin(u * 512 * Math.PI) * Math.sin(v * 512 * Math.PI), c = { r: a.r, g: a.g, b: a.b };
    const print = (p: THREE.Color, k: number) => {
      c.r += (p.r - c.r) * k;
      c.g += (p.g - c.g) * k;
      c.b += (p.b - c.b) * k;
    };
    print(b, step(cloud(u, v, 5, 11, 9), 0.47, 0.55));
    print(pale, step(cloud(u, v, 8, 23, 16), 0.6, 0.64) * 0.7);
    print(dark, step(cloud(u, v, 9, 37, 17), 0.62, 0.65) * 0.85);
    const shade = 0.86 + cloud(u, v, 4, 3) * 0.24 + weave * 0.03;
    s.h = weave * 0.12 + cloud(u, v, 4, 5) * 4;
    s.r = c.r * shade;
    s.g = c.g * shade;
    s.b = c.b * shade;
    s.rough = 0.92;
    s.metal = 0;
  });
  return stuff(0.42, t, "#ffffff", { both });
}

/** Fine wool with a thin chalk line every couple of centimetres. */
export function pinstripe(color: string, both = false): Stuff {
  const a = new THREE.Color(color).convertLinearToSRGB();
  const t = makeTile(`pinstripe-${color}`, 512, 2, (u, v, s) => {
    const line = 1 - step(Math.abs(frac(u * 14) - 0.5) * 2, 0.02, 0.07), shade = 0.86 + cloud(u, v, 5, 3) * 0.2, chalk = line * (0.42 + 0.2 * noise(u, v, 128, 4));
    s.h = cloud(u, v, 4, 5) * 3;
    s.r = a.r * shade + (0.78 - a.r) * chalk;
    s.g = a.g * shade + (0.77 - a.g) * chalk;
    s.b = a.b * shade + (0.74 - a.b) * chalk;
    s.rough = 0.88;
    s.metal = 0;
  });
  return stuff(0.3, t, "#ffffff", { both });
}

/** Plaited straw: split leaves laid over and under. */
export function straw(color: string, both = false): Stuff {
  const t = makeTile("straw", 512, 3, (u, v, s) => {
    const n = 22, x = Math.floor(u * n), y = Math.floor(v * n), over = (x + y) % 2, p = Math.sin(frac(u * n) * Math.PI), q = Math.sin(frac(v * n) * Math.PI), h = over ? p : q;
    s.h = h * 1.6;
    s.r = 0.62 + h * 0.26 + hash(x * 2 + over, y) * 0.16;
    s.g = s.r * 0.99;
    s.b = s.r * 0.95;
    s.rough = 0.8;
    s.metal = 0;
  });
  return stuff(0.25, t, color, { both });
}

/** Smooth plastic or rubber, as something to wear. */
export const plainStuff = (color: string, roughness = 0.7): Stuff => ({ mat: plain(color, roughness), size: 0.3 });

/** The American six-colour desert print of the Gulf War: sand with broad pale and brown waves, and pebbles (dark with a white edge) scattered over it. */
export function chips(color: string, other: string, both = false): Stuff {
  const screen = (c: THREE.Color) => c.convertLinearToSRGB(), sand = screen(new THREE.Color(color)), brown = screen(new THREE.Color(other)), pale = screen(new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.35)), black = screen(new THREE.Color("#2a221c")), white = screen(new THREE.Color("#d9d2c2"));
  const n = 9, t = makeTile(`chips-${color}-${other}`, 512, 3, (u, v, s) => {
    const weave = Math.sin(u * 512 * Math.PI) * Math.sin(v * 512 * Math.PI), c = { r: sand.r, g: sand.g, b: sand.b };
    const print = (p: THREE.Color, k: number) => {
      c.r += (p.r - c.r) * k;
      c.g += (p.g - c.g) * k;
      c.b += (p.b - c.b) * k;
    };
    // (Fewer lumps across than down makes the shapes lie flat, like dunes.)
    print(pale, step(noise(u, v, 3, 7, 6) * 0.65 + noise(u, v, 6, 8, 12) * 0.35, 0.56, 0.59));
    print(brown, step(noise(u, v, 3, 21, 7) * 0.65 + noise(u, v, 7, 22, 14) * 0.35, 0.58, 0.61));
    const x = u * n, y = v * n;
    for (const [tone, dx, dy] of [[white, 0.05, 0.06], [black, 0, 0]] as const) {
      let k = 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const cx = Math.floor(x) + i, cy = Math.floor(y) + j, wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
        if (hash(wx + 40, wy + 11) < 0.55) continue;
        const px = x - cx - 0.25 - hash(wx, wy + 3) * 0.5 - dx, py = y - cy - 0.25 - hash(wy + 5, wx + 9) * 0.5 - dy, r = 0.1 + hash(wx + 2, wy) * 0.09, a = Math.atan2(py, px);
        k = Math.max(k, 1 - step(Math.hypot(px * 0.8, py * 1.25), r * (0.85 + 0.15 * Math.sin(a * 3 + wx)), r + 0.02));
      }
      print(tone, k * 0.88);
    }
    const shade = 0.88 + cloud(u, v, 4, 3) * 0.2 + weave * 0.03;
    s.h = weave * 0.12 + cloud(u, v, 4, 5) * 4;
    s.r = c.r * shade;
    s.g = c.g * shade;
    s.b = c.b * shade;
    s.rough = 0.92;
    s.metal = 0;
  });
  return stuff(0.42, t, "#ffffff", { both });
}
