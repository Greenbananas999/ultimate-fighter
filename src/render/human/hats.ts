/** Hats and helmets of the gunpowder ages: tricorne, kepi, slouch hat, bandana and two steel helmets. */
import * as THREE from "three";
import { bowl } from "./helmets";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** Head measurements with a little room for padding. */
export const size = (k: Kit, pad: number) => {
  const h = k.headSize;
  return { h, wide: h.half + pad, deep: (h.front - h.back) / 2 + pad, brow: h.browY + 0.03, z: h.midZ, head: k.bone("head") };
};
/** A brim (double-sided): `out` and `up` say how far each spot is from the hatband. */
export function brim(k: Kit, stuff: Stuff, pad: number, y: number, out: (v: number, a: number) => number, up: (v: number, a: number) => number, edge?: Stuff) {
  const { wide, deep, z, head } = size(k, pad);
  const row = (v: number, a: number): [number, number, number, number] => [wide + out(v, a), y + up(v, a), deep + out(v, a), z];
  k.add("brim", k.ring(108, 10, -PI, PI, row, head, 0.32).hem(0.004), stuff);
  if (edge) for (const s of [0.0022, -0.0045]) k.add("brim-lace", k.ring(108, 2, -PI, PI, (v, a) => {
    const [x, h, d, c] = row(0.88 + v * 0.125, a);
    return [x + s, h, d + s, c];
  }, head, 0.32), edge);
}

/** Black felt hat with the brim turned up on three sides, laced with tape. */
export function tricorne(k: Kit, felt: string, lace: string, cockade: string) {
  const stuff = M.cloth(felt, "wool", true), pad = 0.014, { h, wide, deep, brow, z } = size(k, pad);
  k.add("hat", bowl(k, { pad, down: PI / 2 + 0.05 }), stuff);
  // A corner at the front and one over each shoulder; between them the brim stands up against the crown.
  const fold = (a: number) => smooth(0.5 - 0.5 * Math.cos(a * 3), 0.05, 0.8);
  brim(k, stuff, pad, brow, (v, a) => v * (0.115 * (1 - fold(a)) + 0.024 * fold(a)), (v, a) => Math.sin((v * PI) / 2) * (0.03 * (1 - fold(a)) + 0.092 * fold(a)) + 0.004, M.cloth(lace, "silk", true));
  // Cockade and button on the left side.
  const a = 0.95, x = Math.sin(a) * (wide + 0.03), d = z + Math.cos(a) * (deep + 0.03);
  k.stud("head", new THREE.CylinderGeometry(0.024, 0.024, 0.006, 18).rotateX(PI / 2), M.cloth(cockade, "silk"), x, brow + 0.052, d, [0, a, 0]);
  k.stud("head", new THREE.SphereGeometry(0.0065, 10, 8), M.metal("#d8dadd", 0.7), x + Math.sin(a) * 0.004, brow + 0.052, d + Math.cos(a) * 0.004);
  void h;
}

/** The soft forage cap of the 1860s: a crown that slumps forward, a round top and a leather peak. */
export function kepi(k: Kit, color: string, trim: string, badge: string) {
  const stuff = M.cloth(color, "wool", true), pad = 0.012, { h, wide, deep, brow, z, head } = size(k, pad), top = h.top + 0.022;
  // Taller behind than in front, so the flat top tips towards the eyes.
  const crown = (v: number, a: number): [number, number, number, number] => {
    const back = 0.5 - 0.5 * Math.cos(a), rise = top - brow + 0.012 * back - 0.03 * (1 - back), s = 1 - 0.17 * smooth(v, 0.35, 1) + 0.02 * Math.sin(v * PI * 2.2);
    return [wide * s, brow - 0.006 + rise * v, deep * s, z + 0.012 * v];
  };
  k.add("hat", k.ring(80, 14, PI, -PI, (v, a) => crown(v, a), head, 0.32), stuff);
  k.add("hat-top", k.ring(64, 6, PI, -PI, (v, a) => {
    const [x, y, d, c] = crown(1, a), s = 1 - v;
    return [x * s, y * s + (top - 0.012) * v - 0.006 * Math.sin(v * PI), d * s, c];
  }, head, 0.32), stuff);
  k.add("hat-band", k.ring(80, 3, -PI, PI, (v) => [wide + 0.0035, brow + 0.026 - v * 0.034, deep + 0.0035, z], head, 0.32).hem(0.003), M.cloth(trim, "wool", true));
  const peak = M.leather("#17120f", true);
  k.add("peak", k.ring(40, 8, -1.15, 1.15, (v, a) => {
    const reach = 0.062 * v * Math.max(0, Math.cos(a * 1.32)) ** 0.7;
    return [wide + 0.003 + reach * 0.55, brow - 0.004 - reach * 0.5, deep + 0.003 + reach, z];
  }, head, 0.22).hem(0.003), peak);
  k.add("strap", k.ring(40, 2, -1.2, 1.2, (v) => [wide + 0.006, brow + 0.008 - v * 0.01, deep + 0.006, z], head, 0.22).hem(0.002), peak);
  for (const s of [-1, 1]) k.stud("head", new THREE.SphereGeometry(0.0062, 10, 8), M.metal(badge, 0.7), Math.sin(s * 1.2) * (wide + 0.008), brow + 0.003, z + Math.cos(1.2) * (deep + 0.008));
}

/** Wide felt hat, creased on top and out of shape. */
export function slouch(k: Kit, felt: string, band: string) {
  const stuff = M.cloth(felt, "wool", true), pad = 0.016, { h, wide, deep, brow, z, head } = size(k, pad), tall = h.top + 0.035 - brow;
  k.add("hat", k.ring(80, 20, -PI, PI, (v, a) => {
    const f = (1 - v) * (PI / 2), round = Math.cos(f) ** 0.55, dent = 0.028 * Math.exp(-((Math.sin(a) * round * 2.4) ** 2)) * smooth(1 - v, 0.55, 1);
    return [wide * round * (1 - 0.06 * (1 - v)), brow + tall * Math.sin(f) ** 0.8 - dent, deep * round * (1 - 0.04 * (1 - v)), z];
  }, head, 0.32), stuff);
  brim(k, stuff, pad, brow, (v) => v * 0.082, (v, a) => v * (0.006 + 0.03 * Math.abs(Math.sin(a)) ** 3 - 0.02 * Math.cos(a) + 0.007 * Math.sin(a * 3 + 1)));
  k.add("hat-band", k.ring(80, 3, -PI, PI, (v) => [wide + 0.0035, brow + 0.024 - v * 0.022, deep + 0.0035, z], head, 0.32).hem(0.003), M.cloth(band, "silk", true));
}

/** A cloth tied round the head, knotted behind. */
export function bandana(k: Kit, color: string) {
  const stuff = M.cloth(color, "linen", true), { deep, brow, z, h } = size(k, 0.01);
  k.add("cap", bowl(k, { pad: 0.01, down: PI / 2 + 0.02 }), stuff);
  k.add("cap-band", k.ring(72, 4, -PI, PI, (v, a) => [h.half + 0.0125 + 0.002 * Math.sin(v * PI), brow + 0.012 - v * 0.034 - 0.018 * (0.5 - 0.5 * Math.cos(a)), deep + 0.0025 + 0.002 * Math.sin(v * PI), z], k.bone("head"), 0.32).hem(0.003), stuff);
  k.stud("head", new THREE.SphereGeometry(0.016, 10, 8).scale(1.3, 0.8, 0.8), stuff, 0.012, brow - 0.028, z - deep - 0.006);
  for (const [s, len] of [[-1, 0.15], [1, 0.115]]) k.add("cap-tail", k.sheet(4, 8, (u, v) => [0.012 + s * (0.006 + v * 0.032) + (u - 0.5) * (0.02 + v * 0.03), brow - 0.03 - v * len, z - deep - 0.012 - Math.sin(v * PI) * 0.014], (_u, v) => [[k.t.bone("head"), 1 - v * 0.6], [k.t.bone("neck"), v * 0.6]], 0.15), stuff);
}

/** The round American M1 helmet. `cover` = the second colour of a camouflage cloth cover, held on by an elastic band. */
export function steelpot(k: Kit, color: string, cover: string | null = null) {
  const paint = cover ? M.camo(color, cover, true) : M.metal(color, 0.05, true), pad = 0.03, { h, wide, deep, z, head } = size(k, pad), rim = h.browY + 0.004;
  if (cover) k.add("helmet-band", k.ring(88, 3, -PI, PI, (v) => [wide + 0.0035, h.browY + 0.034 - v * 0.02, deep + 0.0035, z], head, 0.3).hem(0.002), M.cloth("#3f4430", "linen", true));
  else paint.mat.metalness = 0.15;
  k.add("helmet", bowl(k, { tile: 0.3, pad, down: PI / 2 }), paint);
  k.add("helmet-rim", k.ring(96, 8, -PI, PI, (v, a) => {
    const front = Math.max(0, Math.cos(a)), low = 0.03 - 0.012 * front, f = 0.004 + 0.013 * front;
    return [wide + smooth(v, 0.45, 1) * f * 0.8, h.browY + 0.012 - v * low, deep + smooth(v, 0.45, 1) * f, z];
  }, head, 0.3).hem(0.0035), paint);
  k.add("helmet-lining", k.ring(72, 4, PI, -PI, (v) => [wide - 0.006 - v * 0.012, rim - 0.008 + v * 0.02, deep - 0.006 - v * 0.012, z], head, 0.3), M.cloth("#4c4a33", "linen", true));
}

/** The German helmet of the Second World War: a short peak in front, flared down over the ears and neck. No markings. */
export function stahlhelm(k: Kit, color: string, patches: string | null = null) {
  // (With `patches` it is the 1916 pattern: painted in blotches, with a hollow lug on each side.)
  const paint = patches ? M.camo(color, patches, true) : M.metal(color, 0.05, true), pad = 0.026, { h, wide, deep, z, head } = size(k, pad);
  if (patches) for (const s of [-1, 1]) k.stud("head", new THREE.CylinderGeometry(0.0085, 0.01, 0.02, 14).rotateZ(PI / 2), M.metal("#3c4034", 0.15), s * (wide + 0.006), h.browY + 0.034, z + 0.012);
  else paint.mat.metalness = 0.15;
  k.add("helmet", bowl(k, { tile: 0.3, pad }), paint);
  k.add("helmet-rim", k.ring(108, 10, -PI, PI, (v, a) => {
    const back = smooth(Math.abs(a), 0.75, 1.35), low = 0.012 + 0.052 * back, flare = 0.02 * (1 - back) + (0.014 + 0.014 * smooth(Math.abs(a), 1.8, 3)) * back;
    return [wide + smooth(v, 0.25, 1) * flare, h.browY + 0.012 - v * low, deep + smooth(v, 0.25, 1) * flare, z];
  }, head, 0.3).hem(0.0035), paint);
  k.add("helmet-lining", k.ring(72, 4, PI, -PI, (v) => [wide - 0.006 - v * 0.012, h.browY - 0.004 + v * 0.02, deep - 0.006 - v * 0.012, z], head, 0.3), M.leather("#4a3322", true));
  for (const s of [-1, 1]) k.stud("head", new THREE.CylinderGeometry(0.006, 0.007, 0.006, 12).rotateZ(PI / 2), paint, s * (wide + 0.001), h.browY + 0.04, z + 0.03);
}
