/** More headgear: gladiator, Gaul, Mamluk and Rajput, Han China, Egypt, Maori and Plains. */
import * as THREE from "three";
import { bowl, cheekGuards, feathers, inner } from "./helmets";
import type { Kit } from "./kit";
import * as M from "./materials";
import { eachSide } from "./tailor";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;
const sizes = (k: Kit, pad: number) => ({ h: k.headSize, head: k.bone("head"), wide: k.headSize.half + pad, deep: (k.headSize.front - k.headSize.back) / 2 + pad });

/** Murmillo's helmet: wide brim, a grille over the whole face, and a tall angular crest like a fin. */
export function gladiator(k: Kit, color: string, trim: string, plume: string | null) {
  const { h, head, wide, deep } = sizes(k, 0.026), stuff = M.metal(color, 0.8, true), rimM = M.metal(trim, 0.88, true), low = h.chinY - 0.035;
  k.add("helmet", bowl(k, { pad: 0.026, down: PI / 2 + 0.1 }), stuff);
  // Neck and cheeks in one sheet, open at the front where the grille sits.
  k.add("helmet-skirt", k.ring(72, 14, 0.62, PI * 2 - 0.62, (v, a) => {
    const rear = smooth(-Math.cos(a), 0.2, 1);
    return [wide * (1 - 0.05 * v), h.browY + 0.014 - v * (h.browY + 0.014 - low), deep * (1 - 0.04 * v) + 0.03 * rear * v * v, h.midZ];
  }, head, 0.35).hem(0.003), stuff);
  const face = k.ring(72, 60, -0.74, 0.74, (v, a) => [wide + 0.005, h.browY + 0.012 - v * (h.browY + 0.012 - low), deep + 0.009 + 0.01 * Math.cos(a), h.midZ], head, 0.35), cut: number[] = [];
  for (let i = 0; i < face.count; i++) {
    const x = face.pos[i * 3], y = face.pos[i * 3 + 1], cell = 0.0165;
    // Round holes in rows across the eyes; solid plate with a few breathing slits below.
    const cx = Math.abs((((x + (Math.round((y - h.eyeY) / cell) % 2) * cell * 0.5) / cell) % 1 + 1.5) % 1 - 0.5) * cell, cy = Math.abs((((y - h.eyeY) / cell) % 1 + 1.5) % 1 - 0.5) * cell;
    const eyes = Math.abs(y - h.eyeY + 0.006) < 0.031 && Math.abs(x) < 0.072 && Math.abs(x) > 0.007;
    cut.push(eyes ? Math.hypot(cx, cy) - 0.0056 : y < h.eyeY - 0.055 && y > low + 0.02 && Math.abs(x) < 0.05 ? Math.max(cx - 0.0028, Math.abs(y - (h.eyeY + low) / 2 + 0.018) - 0.024) : 1);
  }
  k.add("grille-dark", inner(face), M.plain("#080605", 1));
  k.add("grille", face.clip(cut), stuff);
  for (const a of [-0.76, 0, 0.76]) k.stud("head", new THREE.BoxGeometry(0.011, h.browY - low, 0.006), rimM, Math.sin(a) * (wide + 0.009), (h.browY + low) / 2, h.midZ + Math.cos(a) * (deep + 0.02), [0, a, 0]);
  // Brim, turned down at the sides.
  const brim = k.ring(96, 6, -PI, PI, (v, a) => {
    const out = 0.002 + v * (0.05 + 0.018 * Math.abs(Math.cos(a)));
    return [wide + out, h.browY + 0.022 - v * v * 0.012 - 0.018 * Math.sin(a) ** 2 * v, deep + out, h.midZ];
  }, head, 0.35).hem(0.0035);
  k.add("brim", brim, stuff);
  k.add("brim-rim", brim.piping(0.0032), rimM);
  // The fin: rises from the back of the head and juts forward over the brow.
  const s = new THREE.Shape(), z0 = -deep * 0.95;
  const cy = h.browY + 0.03, tall = h.top + 0.026 - cy;
  s.moveTo(z0, cy);
  s.lineTo(z0 - 0.015, cy + tall * 0.75);
  s.quadraticCurveTo(z0 * 0.6, cy + tall + 0.085, 0.03, cy + tall + 0.088);
  s.lineTo(deep * 0.98, cy + tall + 0.075);
  s.lineTo(deep * 0.86, cy + tall * 0.62);
  for (let i = 0; i <= 14; i++) {
    const f = 0.95 - (i / 14) * 2.2;
    s.lineTo(Math.sin(f) * deep * 0.97, cy - 0.018 + Math.cos(f) * (tall + 0.012));
  }
  k.stud("head", new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 18 }).translate(0, 0, -0.01).rotateY(-PI / 2), stuff, 0, 0, h.midZ);
  if (plume) {
    feathers(k, plume, { x: 0, y: cy + tall + 0.08, z: h.midZ + 0.03 }, { count: 9, long: 0.17, lean: -0.75, spread: 0.45 });
    eachSide((_s, sign) => feathers(k, plume, { x: sign * (wide + 0.002), y: h.browY + 0.04, z: h.midZ - 0.01 }, { count: 1, long: 0.2, lean: -0.25, spread: 0 }));
  }
}

/** Gallic (Montefortino) helmet: a bronze bowl with a knob on top, a small neck guard and cheek pieces. */
export function gallic(k: Kit, color: string, trim: string, plume: string | null) {
  const { h, head, wide, deep } = sizes(k, 0.018), stuff = M.metal(color, 0.78, true), edge = M.metal(trim, 0.85, true);
  k.add("helmet", bowl(k, { pad: 0.018, peak: 0.028, down: PI / 2 + 0.08 }), stuff);
  k.add("helmet-band", k.ring(72, 3, -PI, PI, (v) => [wide + 0.004, h.browY + 0.024 - v * 0.018, deep + 0.004, h.midZ], head, 0.35).hem(0.003), edge);
  k.add("neck-guard", k.ring(40, 6, PI - 1.15, PI + 1.15, (v, a) => {
    const out = 0.003 + v * 0.042 * smooth(-Math.cos(a), 0.3, 1);
    return [wide + out, h.browY + 0.002 - v * 0.014, deep + out, h.midZ];
  }, head, 0.35).hem(0.004), stuff);
  cheekGuards(k, stuff, edge, { long: 0.92 });
  const top = h.top + 0.044;
  k.stud("head", new THREE.LatheGeometry([[0.013, -0.006], [0.009, 0.006], [0.017, 0.018], [0.013, 0.03], [0.001, 0.034]].map(([r, y]) => new THREE.Vector2(r, y)), 18), edge, 0, top, h.midZ);
  if (plume) feathers(k, plume, { x: 0, y: top + 0.026, z: h.midZ }, { count: 14, long: 0.2, lean: -1.25, spread: 0.55 });
}

/**
 * Pointed steel helmet of the Near East and India, with a sliding nose bar and a curtain of mail.
 * `plume` adds the two feathers of an Indian kulah khud; `wrap` winds a turban round it.
 */
export function pointed(k: Kit, color: string, trim: string, o: { plume?: string | null; wrap?: string | null; tall?: number }) {
  const { h, head, wide, deep } = sizes(k, 0.019), stuff = M.metal(color, 0.86, true), gold = M.metal(trim, 0.92, true), peak = o.tall ?? 0.05;
  k.add("helmet", bowl(k, { pad: 0.019, peak, ribs: o.wrap ? 28 : 0, ribDepth: 0.02, cols: 168 }), stuff);
  k.add("helmet-band", k.ring(72, 3, -PI, PI, (v) => [wide + 0.004, h.browY + 0.032 - v * 0.026, deep + 0.004, h.midZ], head, 0.35).hem(0.004), gold);
  k.stud("head", new THREE.LatheGeometry([[0.017, 0], [0.007, 0.012], [0.011, 0.02], [0.005, 0.03], [0.0035, 0.085], [0.0002, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 16), gold, 0, h.top + 0.014 + peak, h.midZ);
  // Nose bar with a leaf-shaped end.
  const nose = new THREE.Shape([[-0.005, 0.075], [0.005, 0.075], [0.005, 0], [0.013, -0.014], [0.009, -0.03], [0, -0.036], [-0.009, -0.03], [-0.013, -0.014], [-0.005, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.stud("head", new THREE.ExtrudeGeometry(nose, { depth: 0.003, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1 }), gold, 0, h.eyeY - 0.004, h.midZ + deep + 0.013, [-0.08, 0, 0]);
  k.add("mail-curtain", k.ring(72, 12, 0.78, PI * 2 - 0.78, (v) => [wide + 0.002 + v * 0.032, h.browY + 0.014 - v * 0.19, deep + 0.002 + v * 0.022, h.midZ - v * 0.012], (_u, v) => [[k.t.bone("head"), 1 - v * 0.5], [k.t.bone("neck"), v * 0.5]], 0.075), M.mail("#9aa0a6", true));
  if (o.plume) eachSide((_s, sign) => {
    const x = sign * Math.sin(0.62) * (wide + 0.006), z = h.midZ + Math.cos(0.62) * (deep + 0.006);
    k.stud("head", new THREE.CylinderGeometry(0.0055, 0.0045, 0.05, 10), gold, x, h.browY + 0.045, z);
    feathers(k, o.plume!, { x, y: h.browY + 0.066, z }, { count: 3, long: 0.15, lean: -0.55, spread: 0.3 });
  });
  if (o.wrap) {
    const cloth = M.cloth(o.wrap, "linen", true);
    for (let i = 0; i < 4; i++) k.add("turban", k.ring(72, 7, -PI, PI, (v, a) => {
      const t = Math.sin(v * PI), slant = Math.sin(a + i * 1.7) * 0.009, up = i * 0.019 + v * 0.036;
      // Each turn follows the helmet as it narrows, so the cloth sits against the steel.
      const r = Math.sqrt(Math.max(0.05, 1 - (up / (h.top - h.browY + 0.04)) ** 2)), out = 0.002 + t * 0.026 + 0.002 * Math.sin(a * 9 + i * 2);
      return [wide * r + out, h.browY + 0.012 + up + slant, deep * r + out, h.midZ];
    }, head, 0.32), cloth);
  }
}

/** Han helmet: small iron plates laced into a cap, with flaps over the ears and neck, tied under the chin. */
export function lamellarCap(k: Kit, plate: string, cord: string, tassel: string | null) {
  const { h, head, wide, deep } = sizes(k, 0.019), stuff = M.lamellar(plate, cord, true, true), edge = M.leather("#1c1411"), red = M.cloth(cord, "silk", true);
  k.add("helmet", bowl(k, { pad: 0.019, down: PI / 2 + 0.05 }), stuff);
  k.add("helmet-band", k.ring(72, 3, -PI, PI, (v) => [wide + 0.004, h.browY + 0.03 - v * 0.02, deep + 0.004, h.midZ], head, 0.2).hem(0.004), edge);
  const flap = k.ring(64, 12, 1.0, PI * 2 - 1.0, (v) => [wide + 0.003 + v * 0.022, h.browY + 0.014 - v * 0.15, deep + 0.003 + v * 0.02, h.midZ - v * 0.01], (_u, v) => [[k.t.bone("head"), 1 - v * 0.55], [k.t.bone("neck"), v * 0.55]], 0.15).hem(0.004);
  k.add("helmet-flap", flap, stuff);
  k.add("helmet-flap-rim", flap.piping(0.004), edge);
  k.stud("head", new THREE.SphereGeometry(0.017, 16, 10), M.metal("#b08a45", 0.8), 0, h.top + 0.026, h.midZ);
  if (tassel) feathers(k, tassel, { x: 0, y: h.top + 0.036, z: h.midZ }, { count: 16, long: 0.14, lean: -1.5, spread: 1.1 });
  eachSide((_s, sign) => k.stud("head", new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(sign * (h.half + 0.012), h.browY - 0.01, h.midZ + 0.035), new THREE.Vector3(sign * (h.half - 0.004), h.eyeY - 0.06, h.midZ + 0.05), new THREE.Vector3(sign * 0.028, h.chinY - 0.012, h.eyeZ - 0.02), new THREE.Vector3(sign * 0.003, h.chinY - 0.016, h.eyeZ - 0.004)]), 20, 0.0042, 6), red, 0, 0, 0));
}

/** Egyptian soldier's striped headcloth, tied behind and falling over the nape. */
export function headcloth(k: Kit, color: string, stripe: string) {
  const { h, head, wide, deep } = sizes(k, 0.013), stuff = M.striped(color, stripe, true), band = M.cloth(color, "linen", true);
  k.add("headcloth", bowl(k, { pad: 0.013, down: PI / 2 - 0.12 }), stuff);
  k.add("headcloth-band", k.ring(72, 4, -PI, PI, (v, a) => [wide + 0.004, h.browY + 0.05 - v * 0.022 - 0.01 * smooth(-Math.cos(a), 0, 1), deep + 0.004, h.midZ], head, 0.32).hem(0.003), band);
  k.add("headcloth-fall", k.ring(64, 16, 1.32, PI * 2 - 1.32, (v, a) => {
    const side = Math.abs(Math.sin(a));
    return [wide + 0.003 + v * 0.03 * side + 0.004 * Math.sin(a * 16) * v, h.browY + 0.03 - v * 0.25, deep + 0.003 - 0.004 * v + 0.004 * Math.sin(a * 16) * v, h.midZ - v * 0.022];
  }, (_u, v) => [[k.t.bone("head"), 1 - v * 0.75], [k.t.bone("neck"), v * 0.45], [k.t.bone("chest"), v * 0.3]], stuff.size).hem(0.004), stuff);
}

/** Open steel cap of the Scottish isles and Ireland with a mail hood to the shoulders. */
export function mailHood(k: Kit, crown = 9) {
  const h = k.headSize, mail = M.mail("#8f959b", true);
  k.wear("mail-hood", { parts: ["head", "torso"], neck: 0.6, bottom: h.chinY - 0.09, also: (_i, x, y, z) => Math.min(crown - y, z > h.midZ + 0.03 ? (Math.hypot(x / 0.058, (y - h.eyeY + 0.012) / 0.074) - 1) * 0.055 : 1) }, mail, { off: 0.009, smooth: 5, hem: 0.004 });
}

/** Dark-tipped feathers standing in the hair at the back of the head. */
export function hairFeathers(k: Kit, color: string, o: { count: number; long: number; lean: number; spread: number; low?: number }) {
  const h = k.headSize;
  feathers(k, color, { x: 0, y: h.top - (o.low ?? 0.02), z: h.back + 0.028 }, { ...o, darkTip: true });
}
