/** Headgear of the later soldiers: balaclava, gas mask, snow hood, Kevlar and Korean helmets, beret, pakol, Japanese field cap and the Legion's white kepi. */
import * as THREE from "three";
import { kepi, size } from "./hats";
import { bowl } from "./helmets";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** Cloth pulled over the whole head and tucked in at the neck, with a hole cut by `hole` (below zero = open). */
function cowl(k: Kit, name: string, stuff: Stuff, off: number, even: number, hole: (x: number, y: number) => number) {
  const h = k.headSize;
  k.wear(name, { parts: ["head", "torso"], neck: 0.6, bottom: k.t.y.neck - 0.02, armhole: -0.08, also: (_i, x, y, z) => (z > h.midZ ? hole(x, y) : 0.3) }, stuff, { off, smooth: even, hem: 0.004 });
}

/** A knitted wool mask with one opening for the eyes. */
export function balaclava(k: Kit, color: string) {
  const h = k.headSize;
  cowl(k, "balaclava", M.cloth(color, "wool"), 0.0075, 5, (x, y) => Math.hypot(Math.max(0, Math.abs(x) - 0.03), (y - h.eyeY - 0.002) * 1.2) - 0.0225);
}

/** White cotton hood drawn close round the face, over a cap. */
export function snowHood(k: Kit, color: string) {
  const h = k.headSize, cloth = M.cloth(color, "linen", true), { wide, deep, z, head } = size(k, 0.029), midY = (h.browY + h.chinY) / 2, tall = (h.browY - h.chinY) / 2 + 0.012;
  cowl(k, "hood-lining", cloth, 0.012, 24, (x, y) => (Math.hypot(x / 0.068, (y - midY) / tall) - 1) * 0.06);
  // Loose outer cloth: back of the head and sides, open in front.
  k.add("hood", k.sheet(60, 26, (u, v) => {
    const f = v * 2.35, open = 0.74 * smooth(f, 0.95, 1.75), a = open + (PI * 2 - open * 2) * u, s = f < PI / 2 ? Math.sin(f) : 1 - 0.14 * smooth(f, PI / 2, 2.35), y = f < PI / 2 ? h.browY + 0.012 + (h.top + 0.026 - h.browY - 0.012) * Math.cos(f) : h.browY + 0.012 - (f - PI / 2) * 0.235, ripple = 0.003 * Math.sin(a * 7 + f * 3) * smooth(f, 0.9, 2);
    return [Math.sin(a) * (wide * s + ripple), y, z + Math.cos(a) * (deep * s + ripple)];
  }, (_u, v) => [[k.t.bone("head"), 1 - smooth(v, 0.65, 1) * 0.6], [k.t.bone("neck"), smooth(v, 0.65, 1) * 0.6]], 0.6), cloth);
  k.add("hood-edge", k.sheet(64, 8, (u, v) => {
    const a = u * PI * 2, f = v * PI * 2, r = 0.0075 * (1 + 0.14 * Math.sin(a * 9)), x = Math.sin(a) * (0.0695 + Math.cos(f) * r), y = midY + Math.cos(a) * (tall + 0.002 + Math.cos(f) * r), back = (x / (h.half + 0.012)) ** 2;
    return [x, y, z + (h.front - z + 0.008) * Math.sqrt(Math.max(0.05, 1 - back)) - 0.012 * smooth(Math.cos(a), 0.2, 1) - 0.022 * smooth(-Math.cos(a), 0.4, 1) + Math.sin(f) * r];
  }, head, 0.5), cloth);
}

/** Black rubber respirator with two round eyepieces and a canister on the left cheek, under a black hood. */
export function gasMask(k: Kit, color: string) {
  const h = k.headSize, z = h.midZ, cloth = M.cloth(color, "linen"), rubber = M.plainStuff("#1c1d1f", 0.55), metal = M.plain("#2b2d2f", 0.45), lens = new THREE.MeshPhysicalMaterial({ color: "#4a5458", roughness: 0.06, metalness: 0.4, clearcoat: 1 });
  rubber.mat.side = THREE.DoubleSide;
  cowl(k, "hood", cloth, 0.012, 14, (x, y) => (Math.hypot(x / 0.064, (y - (h.eyeY + h.chinY) / 2 - 0.012) / ((h.browY - h.chinY) / 2 + 0.012)) - 1) * 0.06);
  // Face piece: bulges over the nose and mouth, closes under the chin.
  k.add("mask", k.sheet(52, 34, (u, v) => {
    const a = (u - 0.5) * 2.7, top = h.browY + 0.022, low = h.chinY - 0.016, y = top + (low - top) * v, snout = Math.exp(-((a / 0.55) ** 2)) * Math.exp(-(((v - 0.66) / 0.26) ** 2)) * 0.03, close = smooth(v, 0.78, 1) * 0.026 + (1 - smooth(v, 0, 0.12)) * 0.006;
    const side = h.half + 0.011 - 0.02 * smooth(v, 0.45, 1), out = h.front - z + 0.021 + snout - close - 0.004 * v;
    return [Math.sin(a) * side, y, z + Math.cos(a) * out];
  }, k.bone("head"), 0.4).hem(0.004), rubber);
  for (const s of [-1, 1]) {
    const x = s * 0.0345, at = z + (h.front - z + 0.022) * Math.sqrt(1 - (x / (h.half + 0.011)) ** 2), turn: [number, number, number] = [0, s * 0.3, 0];
    k.stud("head", new THREE.CylinderGeometry(0.0265, 0.029, 0.014, 32).rotateX(PI / 2), metal, x, h.eyeY, at, turn);
    k.stud("head", new THREE.SphereGeometry(0.0235, 26, 12, 0, PI * 2, 0, PI / 2).scale(1, 0.18, 1).rotateX(PI / 2), lens, x + s * 0.002, h.eyeY, at + 0.0068, turn);
    k.stud("head", new THREE.TorusGeometry(0.0255, 0.0032, 8, 32), rubber, x + s * 0.002, h.eyeY, at + 0.0068, turn);
  }
  const mouth = h.chinY + (h.eyeY - h.chinY) * 0.36, nose = z + h.front - z + 0.05;
  k.stud("head", new THREE.CylinderGeometry(0.019, 0.023, 0.022, 26).rotateX(PI / 2), metal, 0, mouth, nose);
  for (const y of [-0.008, 0, 0.008]) k.stud("head", new THREE.BoxGeometry(0.026, 0.0025, 0.003), rubber, 0, mouth + y, nose + 0.0115);
  // Canister, sticking out forward from his left cheek.
  const c = new THREE.Vector3(0.062, mouth - 0.002, z + (h.front - z) * 0.88), aim: [number, number, number] = [0.12, 0.95, 0];
  k.stud("head", new THREE.CylinderGeometry(0.02, 0.025, 0.03, 24).rotateX(PI / 2), rubber, c.x, c.y, c.z, aim);
  k.stud("head", new THREE.CylinderGeometry(0.0385, 0.0385, 0.044, 32).rotateX(PI / 2), M.plain("#3a3f35", 0.6), c.x + 0.031, c.y - 0.004, c.z + 0.022, aim);
  for (const d of [0.012, 0.052]) k.stud("head", new THREE.TorusGeometry(0.0385, 0.0022, 6, 32), metal, c.x + 0.0312 + (d - 0.032) * 0.81, c.y - 0.004, c.z + 0.022 + (d - 0.032) * 0.58, aim);
}

const chinStrap = (k: Kit, stuff: THREE.Material | Stuff, side: number, y0: number, r = 0.0045) => {
  const h = k.headSize, z = h.midZ;
  for (const s of [-1, 1]) k.stud("head", new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s * side, y0, z + 0.022), new THREE.Vector3(s * (h.half + 0.008), h.eyeY - 0.05, z + 0.024), new THREE.Vector3(s * 0.045, h.chinY + 0.001, z + 0.056), new THREE.Vector3(0, h.chinY - 0.015, z + 0.071)]), 24, r, 6), stuff, 0, 0, 0);
};

/** The American helmet of the 1980s and 1990s in its cloth cover: a short brow, and sides that swell out over the ears. */
export function kevlar(k: Kit, cover: Stuff) {
  const pad = 0.031, { h, wide, deep, z, head } = size(k, pad);
  k.add("helmet", bowl(k, { tile: cover.size, pad, down: PI / 2 }), cover);
  k.add("helmet-rim", k.ring(108, 12, -PI, PI, (v, a) => {
    const side = Math.exp(-(((Math.abs(a) - 1.6) / 0.5) ** 2)), back = smooth(Math.abs(a), 0.8, 1.3), front = smooth(Math.cos(a), 0.55, 0.95), low = 0.01 + 0.05 * back - 0.008 * smooth(Math.abs(a), 2.2, 3);
    return [wide + 0.011 * side * Math.sin(Math.min(1, v * 1.3) * PI * 0.6), h.browY + 0.012 - v * low, deep + smooth(v, 0, 1) * (0.012 * front + 0.007 * back), z];
  }, head, cover.size).hem(0.006), cover);
  k.add("helmet-band", k.ring(88, 3, -PI, PI, (v) => [wide + 0.0032, h.browY + 0.034 - v * 0.018, deep + 0.0032, z], head, 0.3).hem(0.002), M.cloth("#565a3c", "linen", true));
  k.add("helmet-lining", k.ring(72, 4, PI, -PI, (v) => [wide - 0.007 - v * 0.01, h.browY + 0.004 + v * 0.016, deep - 0.007 - v * 0.01, z], head, 0.3), M.cloth("#2e3024", "linen", true));
  chinStrap(k, M.cloth("#4a4f35", "linen"), h.half + 0.02, h.browY - 0.01, 0.0055);
}

/** The Soviet-style steel helmet made in Korea: a tall dome whose lower edge slopes out all the way round. */
export function domeHelmet(k: Kit, color: string) {
  const paint = M.metal(color, 0.05, true), pad = 0.028, { h, wide, deep, z, head } = size(k, pad);
  paint.mat.metalness = 0.15;
  k.add("helmet", bowl(k, { tile: 0.3, pad, down: PI / 2, peak: 0.012 }), paint);
  k.add("helmet-rim", k.ring(100, 8, -PI, PI, (v, a) => {
    const back = smooth(-Math.cos(a), -0.3, 0.8), out = smooth(v, 0.15, 1) * (0.013 + 0.006 * back);
    return [wide + out, h.browY + 0.013 - v * (0.02 + 0.03 * back), deep + out, z];
  }, head, 0.3).hem(0.0035), paint);
  k.add("helmet-lining", k.ring(72, 4, PI, -PI, (v) => [wide - 0.006 - v * 0.012, h.browY - 0.002 + v * 0.02, deep - 0.006 - v * 0.012, z], head, 0.3), M.leather("#3c2f22", true));
  for (const s of [-1, 1]) for (const a of [0.5, 2.5]) k.stud("head", new THREE.SphereGeometry(0.0045, 10, 8), paint, s * Math.sin(a) * wide, h.browY + 0.022, z + Math.cos(a) * deep);
  chinStrap(k, M.leather("#2f251c"), h.half + 0.018, h.browY - 0.006);
}

/** A wool beret pulled down to his right. No badge. */
export function beret(k: Kit, color: string) {
  const stuff = M.cloth(color, "wool", true), { h, wide, deep, brow, z, head } = size(k, 0.011), top = h.top + 0.03;
  k.add("beret", k.ring(88, 26, -PI, PI, (v, a) => {
    // From the middle of the crown out over the edge, then in again to the band.
    const right = Math.max(0, -Math.sin(a)), out = v < 0.7 ? Math.sin((v / 0.7) * (PI / 2)) : 1 - (0.12 + 0.12 * right) * smooth(v, 0.7, 1), puff = 1.13 + 0.17 * right, ripple = 0.004 * Math.sin(a * 5 + v * 4) * smooth(v, 0.3, 0.7);
    const up = top + 0.016 * Math.sin(a) * smooth(v, 0, 0.6) - 0.05 * right * smooth(v, 0.2, 0.7) - 0.022 * Math.min(1, v / 0.7) ** 3 + ripple, low = brow + 0.006;
    return [wide * out * puff + 0.006 * right * out, v < 0.7 ? up : up + (low - up) * smooth(v, 0.7, 1), deep * out * (1.08 + 0.05 * right), z];
  }, head, 0.3), stuff);
  k.add("beret-band", k.ring(80, 3, -PI, PI, (v) => [wide + 0.003, brow + 0.012 - v * 0.015, deep + 0.003, z], head, 0.22).hem(0.003), M.leather("#17130f", true));
}

/** The rolled wool cap of the Afghan mountains: a flat top over a thick rolled edge. */
export function pakol(k: Kit, color: string) {
  const stuff = M.cloth(color, "wool", true), { h, wide, deep, brow, z, head } = size(k, 0.01), top = h.top + 0.017;
  k.add("pakol", k.ring(80, 18, -PI, PI, (v, a) => {
    const out = v < 0.6 ? v / 0.6 : 1 - 0.05 * smooth(v, 0.6, 1), y = v < 0.6 ? top + 0.004 * Math.cos(v * 9) - 0.008 * v + 0.003 * Math.sin(a * 3) * v : top - 0.008 - (top - 0.008 - brow - 0.01) * smooth(v, 0.6, 1);
    return [wide * out * 1.06, y, deep * out * 1.06, z];
  }, head, 0.3), stuff);
  for (const [y, r, out] of [[0.031, 0.015, 0.012], [0.012, 0.019, 0.015]]) k.add("pakol-roll", k.ring(84, 14, -PI, PI, (v, a) => {
    const f = v * PI * 2, rr = r * (1 + 0.07 * Math.sin(a * 5 + y * 90) + 0.05 * Math.sin(a * 2 + 1));
    return [wide + out + Math.cos(f) * rr, brow + y - 0.004 * Math.cos(a) - Math.sin(f) * rr * 1.1, deep + out + Math.cos(f) * rr, z];
  }, head, 0.24), stuff);
}

/** Strips or a sheet of cloth hanging from the back of a cap to keep the sun off his neck. */
function neckCloth(k: Kit, stuff: Stuff, y: number, strips: number, long: number) {
  const { wide, deep, z } = size(k, 0.016), from = 1.25, all = PI * 2 - from * 2, gap = strips > 1 ? 0.05 : 0;
  for (let i = 0; i < strips; i++) {
    const a0 = from + (all / strips) * i + gap / 2, w = all / strips - gap;
    k.add("neck-cloth", k.sheet(Math.ceil(44 / strips), 12, (u, v) => {
      const a = a0 + w * u, back = smooth(-Math.cos(a), -0.2, 1), out = 0.004 + 0.012 * v + 0.028 * v * back + 0.004 * Math.sin(a * 9 + v * 2) * v;
      return [Math.sin(a) * (wide + out), y - v * long, z + Math.cos(a) * (deep + out)];
    }, (_u, v) => [[k.t.bone("head"), 1 - smooth(v, 0.2, 1) * 0.6], [k.t.bone("neck"), smooth(v, 0.2, 1) * 0.6]], 0.5).hem(0.003), stuff);
  }
}

/** The Japanese field cap: a soft crown with a seam, a short peak, a leather strap and four flaps behind. No star. */
export function fieldCap(k: Kit, color: string) {
  const stuff = M.cloth(color, "wool", true), { wide, deep, brow, h, z, head } = size(k, 0.013), y0 = brow - 0.004, tall = h.top + 0.028 - y0, hide = M.leather("#5a3a22", true);
  k.add("cap", k.ring(80, 18, -PI, PI, (v, a) => {
    const f = v * (PI / 2), r = Math.sin(f) ** 0.72, seam = 0.004 * Math.exp(-((a / 0.05) ** 2));
    return [wide * r + seam, y0 + tall * Math.cos(f) ** 0.85 + 0.003 * Math.sin(a * 4) * Math.sin(f * 2), deep * r + seam, z];
  }, head, 0.3), stuff);
  k.add("cap-band", k.ring(72, 3, -PI, PI, (v) => [wide + 0.003, y0 + 0.03 - v * 0.034, deep + 0.003, z], head, 0.3).hem(0.002), stuff);
  k.add("cap-peak", k.ring(44, 8, -1.05, 1.05, (v, a) => {
    const reach = 0.046 * v * Math.max(0, Math.cos(a * 1.42)) ** 0.6;
    return [wide + 0.003 + reach * 0.4, y0 + 0.001 - reach * 0.42, deep + 0.003 + reach, z];
  }, head, 0.3).hem(0.004), stuff);
  k.add("cap-strap", k.ring(44, 2, -1.2, 1.2, (v) => [wide + 0.006, y0 + 0.012 - v * 0.01, deep + 0.006, z], head, 0.22).hem(0.002), hide);
  neckCloth(k, M.cloth(color, "linen", true), y0 + 0.004, 4, 0.17);
}

/** The Legion's kepi under its white cover, with a sun cloth buttoned on behind. */
export function whiteKepi(k: Kit, color: string, metal: string) {
  kepi(k, color, color, metal);
  neckCloth(k, M.cloth(color, "linen", true), size(k, 0).brow + 0.012, 1, 0.19);
}
