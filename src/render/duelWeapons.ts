/**
 * Weapon models for the duel. Every weapon is built pointing UP from the hand (the middle of the grip
 * is at the origin), so the fighter's wrist decides where it points. Blades have their edges along Z.
 */
import * as THREE from "three";
import { buildGun, type GunParts } from "./duelGuns";
import type { WeaponKind } from "./duelLook";
import { peopleWeapon } from "./duelWeaponsPeople";
import { modernWeapon } from "./duelWeaponsModern";
import { worldWeapon } from "./duelWeaponsWorld";
import { worldWeapon2 } from "./duelWeaponsWorld2";
import { bowShape, worldWeapon3 } from "./duelWeaponsWorld3";
import * as M from "./human/materials";

const PI = Math.PI;
/** Materials are painted the first time a weapon needs them, then shared. */
const made = new Map<string, THREE.Material>();
export const shared = (name: string, make: () => M.Stuff | THREE.Material) => {
  let m = made.get(name);
  if (!m) {
    const s = make();
    made.set(name, (m = "mat" in s ? s.mat : s));
  }
  return m;
};
export const steel = () => shared("steel", () => M.metal("#c9ced4", 0.95));
export const iron = () => shared("iron", () => M.metal("#80868c", 0.6));
export const brass = () => shared("brass", () => M.metal("#c49a48", 0.8));
export const ash = () => shared("ash", () => M.wood("#8a6236"));
export const darkwood = () => shared("darkwood", () => M.wood("#4e321d"));
const lacquer = () => shared("lacquer", () => M.plain("#170f10", 0.28));
export const redlacquer = () => shared("redlacquer", () => M.plain("#6e1713", 0.35));
export const hide = () => shared("hide", () => M.leather("#3a2517"));
export const bone = () => shared("bone", () => M.plain("#dccfae", 0.45));
export const cord = () => shared("cord", () => M.cloth("#8a7a58", "linen"));
const obsidian = () => shared("obsidian", () => new THREE.MeshPhysicalMaterial({ color: "#0b0c10", roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, flatShading: true }));

export function add(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}
export const rod = (from: number, to: number, r0 = 0.0155, r1 = r0, sides = 14) => new THREE.CylinderGeometry(r1, r0, to - from, sides, 6).translate(0, (from + to) / 2, 0);
export const ball = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz);
/** A turned shape: [radius, height] pairs from bottom to top. */
export const turned = (pts: [number, number][], sides = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), sides);
/** Cord or leather wound round a grip. */
export function wound(g: THREE.Object3D, from: number, to: number, r: number, mat: THREE.Material, turns: number, flat = 1) {
  const path = new THREE.CatmullRomCurve3(Array.from({ length: turns * 10 + 1 }, (_, i) => new THREE.Vector3(Math.cos((i / 10) * PI * 2) * r, from + ((to - from) * i) / (turns * 10), Math.sin((i / 10) * PI * 2) * r * flat)));
  add(g, new THREE.TubeGeometry(path, turns * 12, ((to - from) / turns) * 0.42, 5), mat);
}

interface BladeShape {
  from: number;
  to: number;
  /** Width and thickness at a point along the blade (0 = hilt, 1 = tip). */
  width: (v: number) => number;
  thick: (v: number) => number;
  /** Sideways curve, towards the back of the blade. */
  bend?: (v: number) => number;
  /** Depth of the groove down the middle (share of thickness), and where it ends. */
  groove?: number;
  grooveTo?: number;
  /** Sharp on one side only. */
  single?: boolean;
}
/** A blade with ground edges, a ridge or groove, and crisp facets that catch the light. */
export function blade(o: BladeShape, rows = 36): THREE.BufferGeometry {
  const pos: number[] = [], ring: [number, number][][] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows, w = o.width(v) / 2, t = o.thick(v) / 2, dip = v < (o.grooveTo ?? 0.75) ? 1 - (o.groove ?? 0) : 1;
    // Half cross-section from the cutting edge round to the back, as [z, x].
    ring.push(o.single
      ? [[w, 0], [w * 0.35, t], [-w * 0.55, t * dip], [-w, t * 0.85], [-w, -t * 0.85], [-w * 0.55, -t * dip], [w * 0.35, -t]]
      : [[w, 0], [w * 0.62, t * 0.72], [w * 0.26, t], [0, t * dip], [-w * 0.26, t], [-w * 0.62, t * 0.72], [-w, 0], [-w * 0.62, -t * 0.72], [-w * 0.26, -t], [0, -t * dip], [w * 0.26, -t], [w * 0.62, -t * 0.72]]);
  }
  const at = (r: number, k: number) => {
    const v = r / rows, [z, x] = ring[r][k % ring[r].length];
    return [x, o.from + (o.to - o.from) * v, z - (o.bend?.(v) ?? 0)];
  };
  const uv: number[] = [];
  const put = (...ps: [number, number][]) => ps.forEach(([r, k]) => {
    const p = at(r, k);
    pos.push(...p);
    uv.push(p[2] * 3, p[1] * 3);
  });
  for (let r = 0; r < rows; r++) for (let k = 0; k < ring[0].length; k++) put([r, k], [r + 1, k], [r, k + 1], [r, k + 1], [r + 1, k], [r + 1, k + 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // Facets stay crisp across the blade but run smoothly along it.
  const n = g.attributes.normal, seen = new Map<string, number[]>(), sides = ring[0].length;
  for (let i = 0; i < n.count; i++) {
    const k = Math.floor((i % (sides * 6)) / 6), key = `${k}|${pos[i * 3 + 1].toFixed(4)}`, s = seen.get(key) ?? [0, 0, 0];
    s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i);
    seen.set(key, s);
  }
  for (let i = 0; i < n.count; i++) {
    const s = seen.get(`${Math.floor((i % (sides * 6)) / 6)}|${pos[i * 3 + 1].toFixed(4)}`)!, l = Math.hypot(...s) || 1;
    n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
  }
  return g;
}
export const point = (v: number, start: number, shape = 0.7) => (v < start ? 1 : Math.max(0.02, 1 - (v - start) / (1 - start)) ** shape);
/** Spearhead with a socket, a raised rib and leaf-shaped edges. */
export function spearhead(g: THREE.Object3D, y0: number, y1: number, width: number, mat: THREE.Material, r = 0.0155) {
  const socket = Math.min(0.13, (y1 - y0) * 0.38);
  add(g, turned([[r * 1.25, y0 - 0.02], [r * 1.18, y0 + socket * 0.5], [r * 0.7, y0 + socket * 1.15]]), mat);
  add(g, blade({ from: y0 + socket * 0.75, to: y1, width: (v) => width * Math.sin(Math.min(1, v * 2.6 + 0.14) * (PI / 2)) * point(v, 0.38, 0.85), thick: (v) => 0.016 * (1 - v * 0.75) }), mat);
}

export interface WeaponModel {
  object: THREE.Group;
  /** Where the striking part starts and ends along the weapon (metres from the hand), for the swing trail. */
  edge: [number, number];
  /** Where the other hand grips a two-handed weapon (metres from the main hand; negative = below). */
  offhand: number;
  /** Bows: pull the string to a point in the bow's own frame (null = let it go straight). */
  draw?: (to: THREE.Vector3 | null) => void;
  /** Bows: the pieces that `draw` moves (the string and the arrow). */
  drawn?: THREE.Object3D[];
  /** Thrown weapons: the part that leaves the hand (a spear-thrower stays behind). */
  missile?: THREE.Object3D;
  /** Which way the handle runs through the main hand, thumb end first, if not straight along the weapon. */
  handle?: THREE.Vector3;
  /** A second weapon, for the left hand (built like the first, pointing up from the fist). */
  left?: THREE.Object3D;
  /** Moves by itself: called every picture with the seconds passed. `taut` = pulled out straight by a blow (0 to 1). */
  swing?: (dt: number, taut: number) => void;
  /** Guns only: where the muzzle, lock and butt are. */
  gun?: GunParts;
}

/** An axe head seen from the side: [z, y] outline swept to a thin edge at the front. */
export function axeHead(outline: [number, number][], thickAt: (z: number) => number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  outline.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 20 }), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, (p.getZ(i) - 0.5) * thickAt(p.getX(i)));
  g.rotateY(-PI / 2); // outline z becomes the weapon's +Z
  g.computeVertexNormals();
  return g;
}

export function buildWeapon(kind: WeaponKind, name: string): WeaponModel {
  const theirs = peopleWeapon(name);
  if (theirs) return theirs;
  const special = (kind === "longgun" || kind === "pistol" || kind === "bayonet" || kind === "butt" ? null : modernWeapon(name)) ?? worldWeapon3(name) ?? worldWeapon2(name) ?? worldWeapon(kind, name);
  if (special) return special;
  const g = new THREE.Group();
  const n = name.toLowerCase();
  if (kind === "longgun" || kind === "pistol" || kind === "bayonet" || kind === "butt") return buildGun(kind, name);
  switch (kind) {
    case "saber": {
      const long = /katana|tachi|nodachi/.test(n);
      if (long) {
        // Katana: braided grip over ray skin, iron guard, gold collar, curved single-edged blade.
        add(g, rod(-0.2, 0.06, 0.0135, 0.0145).scale(0.82, 1, 1.2), shared("rayskin", () => M.plain("#d9d2c0", 0.7)));
        for (const s of [1, -1]) {
          const path = new THREE.CatmullRomCurve3(Array.from({ length: 81 }, (_, i) => new THREE.Vector3(Math.cos((i / 80) * PI * 9) * 0.0125, -0.192 + (0.245 * i) / 80, s * Math.sin((i / 80) * PI * 9) * 0.018)));
          add(g, new THREE.TubeGeometry(path, 160, 0.0052, 5).scale(1, 1, 1), shared("silkcord", () => M.cloth("#16161d", "silk")));
        }
        add(g, ball(0.018, 0.82, 0.75, 1.15), iron(), 0, -0.202, 0);
        add(g, new THREE.CylinderGeometry(0.039, 0.039, 0.0055, 40), iron(), 0, 0.066, 0);
        add(g, new THREE.TorusGeometry(0.0385, 0.0036, 8, 40).rotateX(PI / 2), brass(), 0, 0.066, 0);
        add(g, new THREE.BoxGeometry(0.0095, 0.028, 0.032), brass(), 0, 0.083, 0);
        const bend = (v: number) => 0.055 * v * v + 0.012 * v;
        add(g, blade({ from: 0.075, to: 0.9, width: (v) => (0.031 - 0.008 * v) * point(v, 0.95, 0.6), thick: (v) => 0.0072 - 0.002 * v, bend, single: true, groove: 0.3, grooveTo: 0.72 }, 48), steel());
        // The pale, cloudy line of the hardened edge.
        add(g, blade({ from: 0.1, to: 0.88, width: (v) => 0.0085 + 0.0025 * Math.sin(v * 70) * Math.sin(v * 23), thick: () => 0.0026, bend: (v) => bend(v * 0.945 + 0.03) - 0.0108 + 0.004 * v, single: true }, 90), shared("hamon", () => M.plain("#f3f5f6", 0.35, 0.7)));
        return { object: g, edge: [0.15, 0.9], offhand: -0.14 };
      }
      add(g, rod(-0.085, 0.055, 0.0135, 0.0125).scale(0.85, 1, 1.15), hide());
      wound(g, -0.075, 0.05, 0.0145, hide(), 9);
      add(g, ball(0.019, 0.8, 0.9, 1.3), brass(), 0, -0.095, 0.004);
      add(g, new THREE.CapsuleGeometry(0.0065, 0.1, 6, 12).rotateX(PI / 2), brass(), 0, 0.062, 0);
      for (const s of [-1, 1]) add(g, ball(0.0105), brass(), 0, 0.062, s * 0.056);
      add(g, blade({ from: 0.062, to: 0.88, width: (v) => (0.034 + 0.006 * Math.sin(v * PI)) * point(v, 0.86, 0.75), thick: (v) => 0.0068 - 0.0035 * v, bend: (v) => 0.1 * v * v, single: true, groove: 0.35, grooveTo: 0.6 }, 44), steel());
      return { object: g, edge: [0.15, 0.88], offhand: -0.12 };
    }
    case "shortsword": {
      const greek = /xiphos/.test(n), knife = /seax|dagger|knife|tanto|wakizashi/.test(n);
      if (greek) {
        add(g, turned([[0.004, -0.108], [0.021, -0.1], [0.021, -0.088], [0.012, -0.08], [0.0155, -0.02], [0.012, 0.035], [0.017, 0.045]]).scale(0.85, 1, 1.1), bone());
        add(g, new THREE.CapsuleGeometry(0.011, 0.075, 6, 12).rotateX(PI / 2).scale(0.8, 1, 1), brass(), 0, 0.052, 0);
        add(g, blade({ from: 0.05, to: 0.62, width: (v) => (0.041 - 0.012 * Math.sin(Math.min(1, v * 2.4) * PI) + 0.02 * Math.sin(Math.max(0, Math.min(1, (v - 0.3) / 0.7)) * PI)) * point(v, 0.68, 0.8), thick: (v) => 0.0105 - 0.005 * v }), steel());
      } else {
        // Gladius: turned wooden guard and pommel, ribbed bone grip, long point.
        add(g, ball(0.026, 1, 0.95, 1.05), darkwood(), 0, -0.088, 0);
        add(g, ball(0.0065), brass(), 0, -0.114, 0);
        add(g, turned([[0.012, -0.066], [0.0165, -0.052], [0.0125, -0.038], [0.0165, -0.022], [0.0125, -0.007], [0.0165, 0.009], [0.0125, 0.024], [0.0155, 0.036]]), bone());
        add(g, turned([[0.012, 0.034], [0.034, 0.042], [0.036, 0.058], [0.03, 0.066], [0.002, 0.067]], 26).scale(0.72, 1, 1), darkwood());
        add(g, new THREE.BoxGeometry(0.028, 0.004, 0.062), brass(), 0, 0.068, 0);
        add(g, blade({ from: 0.066, to: knife ? 0.5 : 0.62, width: (v) => (knife ? 0.036 : 0.053 - 0.006 * Math.sin(v * PI)) * point(v, knife ? 0.7 : 0.76, 0.95), thick: (v) => 0.0098 - 0.004 * v, single: knife }), steel());
      }
      return { object: g, edge: [0.12, knife ? 0.5 : 0.62], offhand: -0.1 };
    }
    case "axe": {
      add(g, rod(-0.13, 0.64, 0.0155, 0.0135).scale(0.8, 1, 1.15), ash());
      add(g, ball(0.02, 0.8, 0.8, 1.2), ash(), 0, -0.13, 0);
      add(g, new THREE.CylinderGeometry(0.021, 0.021, 0.075, 14).scale(0.9, 1, 1.15), iron(), 0, 0.575, 0);
      add(g, axeHead([[0.01, 0.03], [0.06, 0.032], [0.13, 0.075], [0.15, 0.03], [0.155, -0.02], [0.148, -0.075], [0.125, -0.12], [0.085, -0.05], [0.01, -0.03]], (z) => 0.03 * (1 - z / 0.158) + 0.0012), steel(), 0, 0.575, 0);
      return { object: g, edge: [0.42, 0.66], offhand: -0.1 };
    }
    case "greataxe": {
      // Dane axe: a long ash haft and a broad, very thin crescent blade with a hardened edge welded on.
      add(g, rod(-0.45, 1.17, 0.0165, 0.0145).scale(0.85, 1, 1.12), ash());
      wound(g, -0.12, 0.08, 0.0172, hide(), 14);
      for (const y of [-0.45, -0.38]) add(g, new THREE.CylinderGeometry(0.0185, 0.0185, 0.012, 16), iron(), 0, y, 0);
      add(g, new THREE.CylinderGeometry(0.0215, 0.0215, 0.09, 16).scale(0.92, 1, 1.12), iron(), 0, 1.08, 0);
      const outline: [number, number][] = [[0.012, 0.038], [0.06, 0.04], [0.11, 0.065], [0.16, 0.13], [0.2, 0.172]];
      for (let i = 1; i < 16; i++) outline.push([0.2 + 0.052 * Math.sin((i / 16) * PI), 0.172 - (i / 16) * 0.36]);
      outline.push([0.192, -0.188], [0.15, -0.11], [0.1, -0.055], [0.05, -0.036], [0.012, -0.038]);
      add(g, axeHead(outline, (z) => 0.032 * Math.max(0, 1 - z / 0.1) ** 1.4 + 0.0045 * Math.min(1, (0.256 - z) / 0.05) + 0.0008), steel(), 0, 1.08, 0);
      add(g, new THREE.TorusKnotGeometry(0.018, 0.0022, 50, 5, 2, 5).rotateY(PI / 2), brass(), 0.0055, 1.08, 0.085);
      add(g, new THREE.TorusKnotGeometry(0.018, 0.0022, 50, 5, 2, 5).rotateY(PI / 2), brass(), -0.0055, 1.08, 0.085);
      return { object: g, edge: [0.88, 1.22], offhand: -0.4 };
    }
    case "club": {
      if (/macuahuitl/.test(n)) {
        // Oak paddle with obsidian razors set in a groove down each side.
        add(g, rod(-0.13, 0.2, 0.0165, 0.018), darkwood());
        wound(g, -0.08, 0.07, 0.0185, hide(), 10);
        add(g, ball(0.024, 1, 0.8, 1), darkwood(), 0, -0.135, 0);
        const s = new THREE.Shape();
        s.moveTo(-0.018, 0.14);
        s.bezierCurveTo(-0.05, 0.2, -0.05, 0.22, -0.05, 0.27);
        s.lineTo(-0.056, 0.79);
        s.quadraticCurveTo(0, 0.83, 0.056, 0.79);
        s.lineTo(0.05, 0.27);
        s.bezierCurveTo(0.05, 0.22, 0.05, 0.2, 0.018, 0.14);
        add(g, new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }).translate(0, 0, -0.009).rotateY(-PI / 2), ash());
        for (const side of [-1, 1]) for (let i = 0; i < 8; i++) {
          const y = 0.285 + i * 0.066, edge = new THREE.CylinderGeometry(0.0225, 0.031, 0.062, 4, 1).rotateY(PI / 4).scale(0.17, 1, 1).rotateZ(0);
          add(g, edge, obsidian(), 0, y + 0.006 * (i % 2), side * (0.058 + 0.003 * Math.sin(i * 3))).rotation.x = side * 0.06;
        }
        // Carved and painted bands.
        for (const y of [0.34, 0.5, 0.66]) for (const sx of [-1, 1]) {
          add(g, new THREE.TorusGeometry(0.019, 0.0035, 6, 20).rotateY(PI / 2), redlacquer(), sx * 0.0125, y, 0);
          add(g, new THREE.BoxGeometry(0.003, 0.006, 0.085), shared("jade", () => M.plain("#1f8f7c", 0.4)), sx * 0.013, y + 0.08, 0);
        }
        return { object: g, edge: [0.2, 0.82], offhand: -0.1 };
      }
      if (/mace|morning|hammer|flail/.test(n)) {
        // Flanged mace: seven steel wings round a socket.
        add(g, rod(-0.13, 0.6, 0.0125, 0.0115), iron());
        wound(g, -0.1, 0.06, 0.0145, hide(), 12);
        for (const y of [-0.11, 0.075]) add(g, new THREE.CylinderGeometry(0.023, 0.023, 0.006, 20), brass(), 0, y, 0);
        add(g, ball(0.0175), iron(), 0, -0.135, 0);
        const wing = new THREE.Shape();
        wing.moveTo(0.008, -0.065);
        wing.lineTo(0.034, -0.045);
        wing.lineTo(0.058, 0.006);
        wing.lineTo(0.036, 0.05);
        wing.lineTo(0.008, 0.07);
        for (let i = 0; i < 7; i++) add(g, new THREE.ExtrudeGeometry(wing, { depth: 0.005, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1 }).translate(0, 0, -0.0025), steel(), 0, 0.63, 0).rotation.y = (i / 7) * PI * 2;
        add(g, turned([[0.014, 0.55], [0.02, 0.58], [0.018, 0.68], [0.012, 0.71], [0.002, 0.735]]), steel());
        return { object: g, edge: [0.55, 0.72], offhand: -0.1 };
      }
      // Knobkerrie: one polished piece of hardwood ending in a heavy knob.
      add(g, turned([[0.002, -0.14], [0.015, -0.134], [0.0125, -0.09], [0.0125, 0.3], [0.0145, 0.52], [0.03, 0.572], [0.052, 0.605], [0.062, 0.648], [0.054, 0.692], [0.03, 0.72], [0.002, 0.727]], 28), shared("polished", () => {
        const m = M.wood("#5a3218");
        m.mat.roughness = 0.42;
        return m;
      }));
      wound(g, 0.4, 0.45, 0.015, shared("copper", () => M.metal("#b4683c", 0.8)), 8);
      return { object: g, edge: [0.52, 0.72], offhand: -0.1 };
    }
    case "spear":
    case "javelin": {
      if (/pilum/.test(n)) {
        // Roman heavy javelin: half its length is a thin iron shank.
        add(g, rod(-0.6, 0.32, 0.0135, 0.0145), ash());
        add(g, new THREE.CylinderGeometry(0.017, 0.03, 0.12, 4).rotateY(PI / 4).scale(0.75, 1, 1), ash(), 0, 0.36, 0);
        add(g, new THREE.CylinderGeometry(0.0195, 0.0195, 0.012, 4).rotateY(PI / 4).scale(0.8, 1, 1), iron(), 0, 0.425, 0);
        add(g, rod(0.4, 0.92, 0.0065, 0.0045, 10), iron());
        add(g, new THREE.ConeGeometry(0.0115, 0.06, 4).translate(0, 0.945, 0), steel());
        add(g, new THREE.ConeGeometry(0.0135, 0.07, 10).rotateX(PI).translate(0, -0.63, 0), iron());
        wound(g, -0.07, 0.07, 0.0145, hide(), 12);
        return { object: g, edge: [0.7, 0.97], offhand: 0.3 };
      }
      if (kind === "javelin") {
        const dart = /dart|atlatl/.test(n), shaft = new THREE.Group();
        g.add(shaft);
        add(shaft, rod(-0.6, 0.76, 0.0085, 0.0095, 10), dart ? shared("cane", () => M.wood("#b8955a")) : ash());
        if (dart) add(shaft, blade({ from: 0.75, to: 0.86, width: (v) => 0.034 * point(v, 0.12, 0.9), thick: () => 0.008 }), obsidian());
        else spearhead(shaft, 0.76, 0.96, 0.04, steel(), 0.0095);
        wound(shaft, 0.7, 0.755, 0.0105, cord(), 10);
        if (dart) for (let i = 0; i < 3; i++) add(shaft, new THREE.PlaneGeometry(0.028, 0.13).translate(0.018, -0.5, 0), shared("fletch", () => M.fur("#2f8f7c", "none", true))).rotation.y = (i / 3) * PI * 2;
        if (/atlatl/.test(n)) {
          // The spear-thrower stays in the hand: a carved board with a hook at the back that pushes the dart.
          shaft.position.set(0, 0.1, -0.024);
          add(g, new THREE.CapsuleGeometry(0.0135, 0.52, 6, 14).scale(1.35, 1, 0.7).translate(0, -0.22, 0), darkwood());
          add(g, new THREE.ConeGeometry(0.0075, 0.03, 8).rotateX(-0.9).translate(0, -0.49, -0.018), bone());
          for (const y of [-0.12, -0.3, -0.42]) add(g, new THREE.CylinderGeometry(0.0145, 0.0145, 0.014, 18).scale(1.32, 1, 0.75), y === -0.3 ? brass() : redlacquer(), 0, y, 0);
          for (const x of [-1, 1]) add(g, new THREE.TorusGeometry(0.013, 0.0035, 6, 18), hide(), x * 0.026, 0.02, 0);
        }
        return { object: g, edge: [0.7, 0.96], offhand: 0.55, missile: shaft };
      }
      if (/yari/.test(n)) {
        // Lacquered shaft with metal bands, long straight blade of triangular section.
        add(g, rod(-0.95, 1.2, 0.0155, 0.0145), lacquer());
        for (const [a, b] of [[0.92, 1.2], [-0.95, -0.85]]) add(g, rod(a, b, 0.0165, 0.016), redlacquer());
        for (const y of [0.92, 1.0, 1.08, 1.19, -0.85]) add(g, new THREE.CylinderGeometry(0.018, 0.018, 0.01, 18), brass(), 0, y, 0);
        add(g, blade({ from: 1.2, to: 1.6, width: (v) => (0.03 - 0.004 * v) * point(v, 0.8, 0.8), thick: (v) => 0.015 - 0.006 * v }), steel());
        return { object: g, edge: [1.2, 1.6], offhand: 0.55 };
      }
      const lance = /lance|hook/.test(n);
      add(g, rod(-0.85, 1.26, 0.0165, 0.0135), ash());
      wound(g, -0.09, 0.1, 0.0165, hide(), 16);
      spearhead(g, 1.25, 1.6, lance ? 0.036 : 0.058, steel());
      if (lance) {
        const hook = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.3, 0.012), new THREE.Vector3(0, 1.345, 0.055), new THREE.Vector3(0, 1.32, 0.09), new THREE.Vector3(0, 1.265, 0.088)]);
        add(g, new THREE.TubeGeometry(hook, 16, 0.0055, 8), steel());
        // Horsehair tassel under the head.
        for (let i = 0; i < 16; i++) add(g, new THREE.ConeGeometry(0.0055, 0.15, 5).rotateX(PI).translate(0, -0.075, 0), shared("tassel", () => M.fur("#7a1f1a")), Math.sin(i) * 0.012, 1.24, Math.cos(i) * 0.012).rotation.set(Math.cos(i) * 0.22, 0, -Math.sin(i) * 0.22);
      }
      // Bronze butt-spike to balance the head.
      add(g, turned([[0.002, -1.09], [0.007, -1.0], [0.014, -0.95], [0.012, -0.93], [0.019, -0.9], [0.0175, -0.82]], 12), brass());
      return { object: g, edge: [1.2, 1.6], offhand: 0.55 };
    }
    case "shortspear": {
      // Iklwa: a sword-long blade on a short stout shaft, bound with hide and wire.
      add(g, turned([[0.002, -0.365], [0.022, -0.355], [0.0235, -0.33], [0.0145, -0.29], [0.0145, 0.42], [0.0165, 0.48], [0.012, 0.52]], 20), darkwood());
      wound(g, 0.36, 0.49, 0.0165, shared("copper", () => M.metal("#b4683c", 0.8)), 18);
      wound(g, -0.07, 0.07, 0.0155, hide(), 11);
      add(g, rod(0.48, 0.58, 0.008, 0.007, 10), steel());
      add(g, blade({ from: 0.55, to: 0.96, width: (v) => 0.074 * Math.sin(Math.min(1, v * 3 + 0.12) * (PI / 2)) * point(v, 0.5, 0.8), thick: (v) => 0.0105 - 0.005 * v }), steel());
      return { object: g, edge: [0.55, 0.95], offhand: -0.25 };
    }
    case "polearm": {
      if (/tepoztopilli/.test(n)) {
        // Mexica spear: a broad wooden head edged with obsidian.
        add(g, rod(-0.85, 1.12, 0.0155, 0.015), ash());
        add(g, blade({ from: 1.08, to: 1.6, width: (v) => 0.105 * Math.sin(Math.min(1, v * 2.2 + 0.12) * (PI / 2)) * point(v, 0.42, 0.85), thick: () => 0.022, groove: 0 }), darkwood());
        for (const s of [-1, 1]) for (let i = 0; i < 8; i++) {
          const v = 0.18 + i * 0.1, w = 0.0525 * Math.sin(Math.min(1, v * 2.2 + 0.12) * (PI / 2)) * point(v, 0.42, 0.85);
          add(g, new THREE.CylinderGeometry(0.016, 0.022, 0.048, 4).rotateY(PI / 4).scale(0.2, 1, 1), obsidian(), 0, 1.08 + v * 0.52, s * w).rotation.x = v > 0.42 ? s * -0.16 : 0;
        }
        wound(g, 1.03, 1.1, 0.0175, cord(), 9);
        add(g, new THREE.TorusGeometry(0.017, 0.0045, 6, 18).rotateX(PI / 2), redlacquer(), 0, 0.98, 0);
        return { object: g, edge: [1.2, 1.6], offhand: 0.55 };
      }
      if (/naginata|glaive/.test(n)) {
        add(g, rod(-0.8, 1.05, 0.0165, 0.0155).scale(0.85, 1, 1.15), lacquer());
        for (const y of [0.7, 0.85, 1.0]) add(g, new THREE.CylinderGeometry(0.019, 0.019, 0.012, 18), brass(), 0, y, 0);
        add(g, new THREE.CylinderGeometry(0.036, 0.036, 0.006, 30), iron(), 0, 1.05, 0);
        add(g, blade({ from: 1.05, to: 1.52, width: (v) => (0.034 + 0.012 * v) * point(v, 0.85, 0.6), thick: () => 0.0085, bend: (v) => 0.075 * v * v, single: true, groove: 0.3 }), steel());
        return { object: g, edge: [1.05, 1.5], offhand: 0.6 };
      }
      // Poleaxe: axe blade in front, four-pronged hammer behind, spike on top, steel strips down the shaft.
      add(g, new THREE.CylinderGeometry(0.0185, 0.0185, 1.9, 8, 4).translate(0, 0.2, 0), darkwood());
      for (const a of [0, PI / 2, PI, PI * 1.5]) add(g, new THREE.BoxGeometry(0.0025, 0.42, 0.013), iron(), Math.sin(a) * 0.0185, 0.84, Math.cos(a) * 0.0185).rotation.y = a + PI / 2;
      for (const y of [0.64, 0.78, 0.92]) for (const x of [-1, 1]) add(g, ball(0.0042), brass(), x * 0.0205, y, 0);
      add(g, new THREE.CylinderGeometry(0.048, 0.048, 0.006, 28), iron(), 0, 0.28, 0); // hand guard
      add(g, new THREE.BoxGeometry(0.042, 0.085, 0.05), steel(), 0, 1.08, 0);
      const cut: [number, number][] = [[0.02, 0.034], [0.07, 0.04], [0.118, 0.095]];
      for (let i = 1; i < 12; i++) cut.push([0.118 + 0.03 * Math.sin((i / 12) * PI), 0.095 - (i / 12) * 0.2]);
      cut.push([0.115, -0.105], [0.07, -0.04], [0.02, -0.034]);
      add(g, axeHead(cut, (z) => 0.03 * Math.max(0, 1 - z / 0.15) + 0.0012), steel(), 0, 1.08, 0);
      add(g, new THREE.BoxGeometry(0.038, 0.044, 0.045), steel(), 0, 1.08, -0.045);
      for (const x of [-1, 1]) for (const y of [-1, 1]) add(g, new THREE.ConeGeometry(0.0095, 0.024, 4).rotateY(PI / 4).rotateX(-PI / 2), steel(), x * 0.0095, 1.08 + y * 0.011, -0.079);
      add(g, blade({ from: 1.12, to: 1.5, width: (v) => 0.024 * point(v, 0.05, 0.7), thick: (v) => 0.022 * point(v, 0.05, 0.7) }), steel());
      add(g, new THREE.ConeGeometry(0.0165, 0.1, 8).rotateX(PI), iron(), 0, -0.8, 0);
      return { object: g, edge: [0.95, 1.5], offhand: 0.6 };
    }
    case "bow": {
      // Built for the LEFT hand: limbs run along X; +Y is towards the archer. -X ends up on top.
      const own = bowShape(name), yumi = !own && /yumi|longbow|long bow/.test(n) && !/composite/.test(n), top = own?.top ?? (yumi ? 1.3 : 0.62), low = own?.low ?? (yumi ? 0.74 : 0.62);
      // A bow cut from one piece of wood is round and plain; one of horn and sinew is flat and bound.
      const plain = yumi || (own !== null && !own.laths);
      const limb = (len: number, s: number) => own
        ? own.limb.map(([x, y]) => new THREE.Vector3(s * x * len, y, 0))
        : yumi
        ? [[0, 0], [len * 0.25, -0.02], [len * 0.55, 0.015], [len * 0.82, 0.1], [len * 0.97, 0.13], [len, 0.115]].map(([x, y]) => new THREE.Vector3(s * x, y, 0))
        : [[0, 0], [len * 0.2, -0.045], [len * 0.45, -0.055], [len * 0.72, 0.045], [len * 0.88, 0.125], [len, 0.11]].map(([x, y]) => new THREE.Vector3(s * x, y, 0));
      const tips: THREE.Vector3[] = [];
      const horn = own ? own.mat : yumi ? lacquer() : shared("bowhorn", () => M.leather("#7a4b26"));
      for (const [len, s] of [[top, -1], [low, 1]] as const) {
        const path = new THREE.CatmullRomCurve3(limb(len, s)), tube = new THREE.TubeGeometry(path, 40, 0.0125, 10), p = tube.attributes.position;
        // Flatten the limbs and taper them towards the tips.
        for (let i = 0; i < p.count; i++) {
          const v = Math.floor(i / 11) / 40, c = path.getPoint(v), t = yumi ? 1 - 0.45 * v : 1 - 0.4 * v;
          p.setXYZ(i, c.x + (p.getX(i) - c.x) * 0.75 * t, c.y + (p.getY(i) - c.y) * 0.75 * t, (p.getZ(i) - c.z) * (plain ? 0.95 : 1.55) * t);
        }
        tube.computeVertexNormals();
        add(g, tube, horn);
        tips.push(path.getPoint(0.985));
        // Bindings of rattan or sinew.
        for (const v of own && plain ? [0.95] : yumi ? [0.12, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9] : [0.16, 0.55, 0.9]) {
          const c = path.getPoint(v), d = path.getTangent(v), ring = add(g, new THREE.CylinderGeometry(0.0125, 0.0125, plain ? 0.022 : 0.03, 12).scale(1 - 0.35 * v, 1, plain ? 1 : 1.35 - 0.4 * v), plain ? cord() : redlacquer(), c.x, c.y, c.z);
          ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        }
        if (!plain) add(g, ball(0.0105, 1.5, 1, 1), bone(), tips[tips.length - 1].x, tips[tips.length - 1].y, 0);
        // Hunnic bows are stiffened with laths of bone at the ends.
        if (own?.laths) for (const z of [-1, 1]) add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0.78, 0.86, 0.93, 0.99].map((v) => path.getPoint(v).setZ(z * 0.0085))), 12, 0.0045, 6), bone());
        // Kerma's archers tied ostrich plumes to the tips.
        if (own?.plume) for (let i = 0; i < 5; i++) add(g, new THREE.ConeGeometry(0.014, 0.1, 6).scale(1, 1, 0.35).translate(0, 0.05, 0), shared("ostrich", () => M.fur("#f0eadc", "none", true)), tips[tips.length - 1].x, tips[tips.length - 1].y, 0).rotation.set(0.3 * Math.sin(i * 2.4), 0, s < 0 ? PI / 2 + (i - 2) * 0.22 : -PI / 2 + (i - 2) * 0.22);
      }
      const wrap = new THREE.Group();
      wound(wrap, -0.06, 0.06, 0.014, hide(), 11);
      wrap.rotation.z = PI / 2;
      g.add(wrap);
      const string = [0, 1].map(() => add(g, new THREE.CylinderGeometry(0.0014, 0.0014, 1, 5).translate(0, 0.5, 0), shared("string", () => M.plain("#e6dcc0", 0.6))));
      const arrow = buildMissile("bow");
      arrow.visible = false;
      g.add(arrow);
      const rest = new THREE.Vector3(0, (tips[0].y + tips[1].y) / 2, 0), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
      const draw = (to: THREE.Vector3 | null) => {
        const nock = to ?? rest;
        string.forEach((s, i) => {
          s.position.copy(tips[i]);
          d.copy(nock).sub(tips[i]);
          s.scale.set(1, d.length(), 1);
          s.quaternion.setFromUnitVectors(up, d.normalize());
        });
        arrow.visible = to !== null;
        if (to) {
          // The arrow lies from the string hand across the top of the bow hand.
          d.set(-0.03, 0, 0.018).sub(to).normalize();
          arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d);
          arrow.position.copy(to).addScaledVector(d, 0.42);
        }
      };
      draw(null);
      return { object: g, edge: [0, 0], offhand: 0, draw, drawn: [...string, arrow] };
    }
    default: {
      const norse = /double-edged|viking|ulfberht|spatha/.test(n);
      if (norse) {
        // Viking sword: short thick guard, three-lobed pommel, broad grooved blade.
        add(g, rod(-0.07, 0.05, 0.0125, 0.0135).scale(0.85, 1, 1.15), hide());
        wound(g, -0.065, 0.045, 0.0138, hide(), 9);
        add(g, new THREE.CapsuleGeometry(0.011, 0.06, 6, 12).rotateX(PI / 2).scale(1.1, 0.8, 1), iron(), 0, -0.078, 0);
        for (const [z, r] of [[-0.022, 0.014], [0, 0.019], [0.022, 0.014]]) add(g, ball(r, 0.75, 1, 1), iron(), 0, -0.092, z);
        add(g, new THREE.CapsuleGeometry(0.0115, 0.085, 6, 12).rotateX(PI / 2).scale(1.1, 0.85, 1), iron(), 0, 0.058, 0);
        for (const z of [-0.03, 0, 0.03]) add(g, new THREE.TorusGeometry(0.0118, 0.0022, 6, 16).scale(1.08, 0.86, 1), brass(), 0, 0.058, z);
        add(g, blade({ from: 0.062, to: 0.9, width: (v) => (0.056 - 0.014 * v) * point(v, 0.9, 0.7), thick: (v) => 0.0078 - 0.003 * v, groove: 0.55, grooveTo: 0.82 }, 44), steel());
        return { object: g, edge: [0.15, 0.9], offhand: -0.1 };
      }
      // Knightly longsword: wheel pommel, long wire-bound grip, tapering cross-guard.
      add(g, turned([[0.0125, -0.175], [0.0145, -0.08], [0.0155, -0.06], [0.0135, 0.04]], 16).scale(0.85, 1, 1.12), hide());
      wound(g, -0.165, 0.035, 0.0142, hide(), 16);
      add(g, new THREE.CylinderGeometry(0.0285, 0.0285, 0.02, 30).rotateZ(PI / 2), steel(), 0, -0.198, 0);
      for (const x of [-1, 1]) add(g, new THREE.CylinderGeometry(0.0165, 0.022, 0.007, 24).rotateZ(-x * (PI / 2)), brass(), x * 0.0125, -0.198, 0);
      add(g, new THREE.CylinderGeometry(0.0072, 0.0105, 0.12, 12).rotateX(PI / 2), steel(), 0, 0.054, 0.06);
      add(g, new THREE.CylinderGeometry(0.0105, 0.0072, 0.12, 12).rotateX(PI / 2), steel(), 0, 0.054, -0.06);
      for (const z of [-1, 1]) add(g, ball(0.0095), steel(), 0, 0.054, z * 0.12);
      add(g, blade({ from: 0.06, to: 0.95, width: (v) => (0.05 - 0.022 * v) * point(v, 0.92, 0.75), thick: (v) => 0.0082 - 0.0028 * v, groove: 0.5, grooveTo: 0.55 }, 46), steel());
      return { object: g, edge: [0.15, 0.94], offhand: -0.13 };
    }
  }
}

/** An arrow or thrown spear in flight, pointing along +Z. */
export function buildMissile(kind: WeaponKind, name = ""): THREE.Group {
  const g = new THREE.Group();
  if (kind === "bow") {
    add(g, new THREE.CylinderGeometry(0.0042, 0.0042, 0.82, 8).rotateX(PI / 2), ash());
    add(g, blade({ from: 0.4, to: 0.47, width: (v) => 0.02 * point(v, 0.15, 0.9), thick: () => 0.006 }, 8).rotateX(PI / 2), steel());
    for (let i = 0; i < 3; i++) add(g, new THREE.PlaneGeometry(0.022, 0.11).translate(0.013, -0.34, 0).rotateX(PI / 2), shared("goose", () => M.fur("#e8e0c8", "none", true))).rotation.z = (i / 3) * PI * 2;
  } else {
    const made = buildWeapon("javelin", name), w = made.missile ?? made.object;
    w.position.set(0, 0, 0);
    w.rotation.x = PI / 2;
    g.add(w);
  }
  return g;
}
