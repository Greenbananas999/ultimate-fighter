/** Hats of the gunmen: felt hats and sombreros, caps, turbans, straw cones, fur caps, morions and modern helmets. */
import * as THREE from "three";
import { brim, size } from "./hats";
import { bowl } from "./helmets";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

interface Felt {
  /** Height of the crown over the skull, and how much narrower it is at the top. */
  tall: number;
  taper: number;
  /** Depth of the crease along the top, and of the pinch at the front. */
  crease: number;
  pinch: number;
  /** Width of the brim at an angle (0 = front) and how far its edge stands up. */
  wide: (a: number) => number;
  rise: (a: number) => number;
  band: string;
  bandTall?: number;
}
/** A crown, a ribbon and a brim: every felt hat is this with other numbers. */
function felt(k: Kit, stuff: Stuff, o: Felt) {
  const pad = 0.015, { h, wide, deep, brow, z, head } = size(k, pad), tall = h.top + o.tall - brow;
  k.add("hat", k.ring(96, 26, -PI, PI, (v, a) => {
    const f = (1 - v) * (PI / 2), round = Math.cos(f) ** 0.42, s = 1 - o.taper * Math.sin(f) ** 1.3, x = Math.sin(a) * round, d = Math.cos(a) * round;
    const top = smooth(1 - v, 0.35, 0.9), dent = o.crease * Math.exp(-((x * 3) ** 2)) * top, nip = o.pinch * Math.exp(-(((Math.abs(a) - 0.62) / 0.34) ** 2)) * smooth(1 - v, 0.12, 0.5) * round;
    return [wide * round * s - nip, brow + tall * Math.sin(f) ** 0.72 - dent - 0.012 * d * top, deep * round * s - nip * 0.7, z];
  }, head, 0.32), stuff);
  brim(k, stuff, pad, brow, (v, a) => v * o.wide(a), (v, a) => v * v * o.rise(a) + 0.003);
  const b = o.bandTall ?? 0.03;
  k.add("hat-band", k.ring(88, 4, -PI, PI, (v) => [wide * (1 - o.taper * 0.12) + 0.0045, brow + b - v * (b - 0.003), deep * (1 - o.taper * 0.12) + 0.0045, z], head, 0.32).hem(0.003), M.cloth(o.band, "silk", true));
}

export const stetson = (k: Kit, color: string, band: string) => felt(k, M.cloth(color, "wool", true), { tall: 0.062, taper: 0.16, crease: 0.03, pinch: 0.013, band, bandTall: 0.022, wide: (a) => 0.094 - 0.01 * Math.abs(Math.sin(a)), rise: (a) => 0.055 * Math.abs(Math.sin(a)) ** 2.4 - 0.022 * Math.cos(a) ** 2 });
export const fedora = (k: Kit, color: string, band: string) => felt(k, M.cloth(color, "wool", true), { tall: 0.052, taper: 0.15, crease: 0.034, pinch: 0.016, band, bandTall: 0.036, wide: () => 0.062, rise: (a) => 0.012 * (1 - Math.cos(a)) + 0.008 * Math.abs(Math.sin(a)) - 0.016 * smooth(Math.cos(a), 0.2, 1) });
export function sombrero(k: Kit, color: string, band: string) {
  const straw = M.straw(color, true);
  felt(k, straw, { tall: 0.13, taper: 0.45, crease: 0.012, pinch: 0.014, band, bandTall: 0.024, wide: () => 0.185, rise: (a) => 0.06 + 0.022 * Math.abs(Math.sin(a)) });
  brim(k, M.cloth(band, "silk", true), 0.015, size(k, 0.015).brow + 0.0035, (v) => 0.172 + v * 0.0135, (v, a) => (0.93 + v * 0.073) ** 2 * (0.06 + 0.022 * Math.abs(Math.sin(a))));
}

/** The flat tweed cap: a soft pancake pulled forward and buttoned to its peak. */
export function flatCap(k: Kit, color: string) {
  const stuff = M.checked(color, "#3e382c", true), { h, wide, deep, brow, z, head } = size(k, 0.012), top = h.top + 0.026;
  k.add("cap", k.ring(88, 22, -PI, PI, (v, a) => {
    // From the middle of the top, out over the edge, and in again to the band.
    const front = smooth(Math.cos(a), -0.2, 1), out = v < 0.72 ? Math.sin((v / 0.72) * (PI / 2)) : 1 - 0.16 * smooth(v, 0.72, 1), puff = 1.14 + 0.05 * front;
    const slope = top - 0.034 * front + 0.006 * Math.sin(a * 4) * smooth(v, 0.2, 0.7), low = brow + 0.004 - 0.012 * (1 - front);
    return [wide * out * puff, v < 0.72 ? slope - 0.03 * (v / 0.72) ** 3 : slope - 0.03 - (slope - 0.03 - low) * smooth(v, 0.72, 1), deep * out * puff + 0.03 * front * out * (1 - smooth(v, 0.8, 1)), z];
  }, head, 0.3), stuff);
  k.add("cap-peak", k.ring(44, 8, -1.2, 1.2, (v, a) => {
    const reach = 0.066 * v * Math.max(0, Math.cos(a * 1.25)) ** 0.6;
    return [wide + 0.002 + reach * 0.5, brow + 0.006 - reach * 0.36, deep + 0.002 + reach, z];
  }, head, 0.3).hem(0.006), stuff);
  k.stud("head", new THREE.SphereGeometry(0.009, 12, 8).scale(1, 0.5, 1), stuff, 0, top + 0.002, z + 0.004);
}

/** A turban: a long cloth wound round and round, with a tail over the shoulder. */
export function turban(k: Kit, color: string) {
  const stuff = M.cloth(color, "linen", true), { h, wide, deep, brow, z, head } = size(k, 0.008), low = brow - 0.012, tall = h.top + 0.035 - low;
  k.add("turban-cap", bowl(k, { pad: 0.014, down: PI / 2 }), stuff);
  // Each turn crosses the ones below at a slant.
  const turns = 6;
  for (let i = 0; i < turns; i++) {
    const tilt = (i % 2 ? 1 : -1) * (0.012 + 0.004 * i), at = i / (turns - 1), r = 0.023 - 0.003 * at, out = 0.018 + 0.014 * Math.sin(at * PI * 0.8), shrink = 1 - 0.34 * smooth(at, 0.45, 1);
    k.add("turban", k.ring(72, 12, -PI, PI, (v, a) => {
      const f = v * PI * 2, y = low + 0.02 + at * tall * 0.78 + tilt * Math.sin(a + i * 1.1) + 0.012 * Math.cos(a), rr = r * (1 + 0.14 * Math.sin(a * 3 + i * 2) + 0.07 * Math.sin(f * 5 + a * 2));
      return [wide * shrink + out + Math.cos(f) * rr, y - Math.sin(f) * rr * 1.25, deep * shrink + out + Math.cos(f) * rr, z];
    }, head, 0.26), stuff);
  }
  k.add("turban-tail", k.sheet(6, 14, (u, v) => {
    const drop = v * 0.34;
    return [0.075 + 0.05 * v + (u - 0.5) * 0.07, low + 0.03 - drop, z - deep - 0.022 - 0.02 * Math.sin(v * PI) + 0.005 * Math.sin(u * 10)];
  }, (_u, v) => [[k.t.bone("head"), 1 - smooth(v, 0.1, 0.7)], [k.t.bone("chest"), smooth(v, 0.1, 0.7)]], 0.2), stuff);
}

/** The Spanish morion: a tall comb and a brim that sweeps up to a point before and behind. */
export function morion(k: Kit, color: string, trim: string) {
  const steel = M.metal(color, 0.78, true), brass = M.metal(trim, 0.8), pad = 0.022, { h, wide, deep, brow, z, head } = size(k, pad), y0 = h.browY + 0.012, up = h.top + pad - y0;
  k.add("helmet", bowl(k, { pad, down: PI / 2 + 0.05, peak: 0.012 }), steel);
  brim(k, steel, pad, y0 + 0.002, (v, a) => v * (0.034 + 0.06 * Math.abs(Math.cos(a)) ** 3), (v, a) => v * (-0.03 + 0.105 * Math.abs(Math.cos(a)) ** 2.6) * (0.4 + 0.6 * v));
  // Comb from brow to nape.
  k.add("comb", k.sheet(60, 10, (u, v) => {
    const a = -1.3 + 2.6 * u, across = v * 2 - 1, high = (1 - Math.abs(across) ** 2.4) * 0.062 * Math.sin(u * PI) ** 0.6;
    return [across * 0.012 * (1 - 0.65 * (high / 0.062)), y0 + Math.cos(a) * (up + 0.006 + high), z + Math.sin(a) * (deep + 0.004 + high)];
  }, head, 0.5, 0.4), steel);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * PI * 2 + 0.17;
    k.stud("head", new THREE.SphereGeometry(0.0062, 10, 8), brass, Math.sin(a) * (wide + 0.002), brow - 0.008, z + Math.cos(a) * (deep + 0.002));
  }
  for (const s of [-1, 1]) k.stud("head", new THREE.BoxGeometry(0.004, 0.1, 0.022), M.leather("#3a2417"), s * (h.half + 0.012), h.eyeY - 0.045, z + 0.012, [0.12, 0, s * -0.1]);
}

/** The tall bearskin cap of the Old Guard, with a scarlet plume on the left and white cords. */
export function bearskin(k: Kit, plume: string, metal: string) {
  const { h, wide, deep, brow, z, head } = size(k, 0.012), tall = h.top + 0.17 - brow, layers = 13;
  for (let q = 0; q < layers; q++) {
    const u = q / (layers - 1), long = 0.045 * u;
    k.layer("bearskin", k.ring(72, 24, -PI, PI, (v, a) => {
      const f = 1 - v, round = v < 0.3 ? Math.sin((v / 0.3) * (PI / 2)) ** 0.7 : 1, swell = 1 + 0.13 * Math.sin(Math.min(1, f * 1.1) * PI), back = 1 - 0.06 * Math.cos(a);
      return [wide * round * swell * back + long * round, brow - 0.012 + tall * (v < 0.3 ? 0.76 + 0.24 * Math.cos((v / 0.3) * (PI / 2)) : (0.76 * f) / 0.7) - long * 1.1 * round + long * 0.4, deep * round * swell + long * round, z + 0.02 * f];
    }, head, 0.12 * 1.7), "#1a1513", u);
  }
  const red = M.fur(plume, "none", true), x = wide + 0.055;
  for (let i = 0; i < 3; i++) k.stud("head", new THREE.CapsuleGeometry(0.0185 - i * 0.002, 0.18, 6, 14), red, x + 0.004, brow + 0.14 + i * 0.012, z + 0.045 - i * 0.012, [0, 0, -0.07]);
  k.stud("head", new THREE.SphereGeometry(0.017, 14, 10), M.metal(metal, 0.8), x, brow + 0.035, z + 0.045);
  // Plaited cord looped across the front.
  const cord = M.cloth("#e9e2d0", "silk", true), r = (a: number, y: number) => new THREE.Vector3(Math.sin(a) * (wide * 1.12 + 0.05), y, z + 0.012 + Math.cos(a) * (deep * 1.12 + 0.05));
  const line = new THREE.CatmullRomCurve3([r(1.35, brow + 0.17), r(0.7, brow + 0.115), r(0, brow + 0.085), r(-0.7, brow + 0.06), r(-1.35, brow + 0.075)]);
  k.stud("head", new THREE.TubeGeometry(line, 40, 0.0062, 8), cord, 0, 0, 0);
  for (const d of [0, 0.02]) k.stud("head", new THREE.CapsuleGeometry(0.009, 0.05, 5, 10), cord, -(wide * 1.12 + 0.05), brow + 0.03, z + 0.03 + d);
}

/** A cone of split bamboo and palm leaf, tied under the chin. */
export function coneHat(k: Kit, color: string) {
  const straw = M.straw(color, true), { h, z, head } = size(k, 0.01), R = 0.225, top = h.top + 0.075, low = h.browY + 0.02, cane = M.wood("#a5844f");
  for (const inner of [0, 1]) k.add("cone", k.ring(80, 14, inner ? PI : -PI, inner ? -PI : PI, (v) => {
    const r = Math.max(0.0015, v * R - inner * 0.004);
    return [r, top - (top - low) * v ** 0.96 - inner * 0.004, r, z];
  }, head, 0.4), straw);
  for (const v of [0.3, 0.52, 0.76, 0.995]) k.stud("head", new THREE.TorusGeometry(v * R + 0.001, v > 0.9 ? 0.0036 : 0.0016, 6, 64).rotateX(PI / 2), cane, 0, top - (top - low) * v ** 0.96 + 0.001, z);
  for (const s of [-1, 1]) {
    const cord = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.1, low + 0.052, z + 0.01), new THREE.Vector3(s * (h.half + 0.008), h.eyeY - 0.03, z + 0.02), new THREE.Vector3(s * 0.045, h.chinY + 0.004, z + 0.055), new THREE.Vector3(0, h.chinY - 0.014, z + 0.072)]);
    k.stud("head", new THREE.TubeGeometry(cord, 24, 0.0024, 6), M.cloth("#26231f", "linen"), 0, 0, 0);
  }
}

/** The foot soldier's war hat: a shallow lacquered iron cone with a gold disc, tied with cord. */
export function jingasa(k: Kit, color: string, mark: string) {
  const lacquer = M.metal(color, 0.7, true), { h, z, head } = size(k, 0.012), R = 0.19, top = h.top + 0.05, low = h.browY + 0.032, gold = M.metal(mark, 0.85);
  lacquer.mat.metalness = 0.25;
  lacquer.mat.roughness = 0.5;
  k.add("war-hat", k.ring(84, 16, -PI, PI, (v) => {
    const r = Math.max(0.002, v * R);
    return [r, top - (top - low) * (0.75 * v + 0.25 * v * v), r, z];
  }, head, 0.4).hem(0.004), lacquer);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * PI * 2 + 0.26;
    for (const v of [0.35, 0.9]) k.stud("head", new THREE.SphereGeometry(0.0038, 8, 6), gold, Math.sin(a) * v * R, top - (top - low) * (0.75 * v + 0.25 * v * v) + 0.001, z + Math.cos(a) * v * R);
  }
  k.stud("head", new THREE.TorusGeometry(0.019, 0.0045, 8, 28).scale(1, 1, 0.5), gold, 0, top - (top - low) * 0.62 + 0.006, z + R * 0.66, [-PI / 2 + 0.55, 0, 0]);
  for (const s of [-1, 1]) {
    const cord = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.1, low + 0.035, z), new THREE.Vector3(s * (h.half + 0.008), h.eyeY - 0.03, z + 0.02), new THREE.Vector3(s * 0.045, h.chinY + 0.002, z + 0.058), new THREE.Vector3(0, h.chinY - 0.016, z + 0.07)]);
    k.stud("head", new THREE.TubeGeometry(cord, 24, 0.0036, 6), M.cloth("#7d2a1c", "silk"), 0, 0, 0);
  }
}

/** Winter cap with fur flaps tied up over the crown. No badge. */
export function ushanka(k: Kit, color: string, pelt: string) {
  const cloth = M.cloth(color, "wool", true), { wide, deep, brow, z, head } = size(k, 0.014), layers = 9, tall = k.headSize.top + 0.05 - brow;
  k.add("cap", bowl(k, { pad: 0.042, down: PI / 2 }), cloth);
  for (let q = 0; q < layers; q++) {
    const u = q / (layers - 1), out = 0.016 + 0.034 * u;
    k.layer("cap-fur", k.ring(80, 12, -PI, PI, (v, a) => {
      const side = smooth(Math.abs(Math.sin(a)), 0.35, 0.8), front = smooth(Math.cos(a), 0.45, 0.8), high = 0.056 + 0.034 * side + 0.016 * front, up = high * (1 - v) - 0.014, lean = Math.sqrt(1 - Math.min(0.95, Math.max(0, up) / tall) ** 2) - 1, bulge = Math.sin(Math.min(1, v * 1.05) * PI) ** 0.5;
      return [(wide + 0.018) * (1 + lean) + out * bulge, brow + up - 0.012 * u, (deep + 0.018) * (1 + lean) + out * bulge, z];
    }, head, 0.13), pelt, u);
  }
  for (const s of [-1, 1]) k.stud("head", new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0.75, 0.5, 0.25, 0].map((a) => new THREE.Vector3(s * Math.sin(a) * (wide + 0.031), brow + Math.cos(a) * tall - 0.002, z))), 14, 0.003, 6), cloth, 0, 0, 0);
}

/** The shallow steel "soup bowl" of the First World War. */
export function brodie(k: Kit, color: string) {
  const paint = M.metal(color, 0.05, true), pad = 0.026, { h, brow, z, head } = size(k, pad);
  paint.mat.metalness = 0.15;
  k.add("helmet", bowl(k, { tile: 0.3, pad, down: PI / 2 }), paint);
  brim(k, paint, pad, h.browY + 0.013, (v) => v * 0.056, (v) => -0.014 * Math.sin((v * PI) / 2));
  k.add("helmet-lining", k.ring(64, 4, PI, -PI, (v) => [h.half + 0.02 - v * 0.01, h.browY + v * 0.014, (h.front - h.back) / 2 + 0.02 - v * 0.01, z], head, 0.3), M.leather("#4a3322", true));
  for (const s of [-1, 1]) {
    const strap = new THREE.CatmullRomCurve3([new THREE.Vector3(s * (h.half + 0.018), brow - 0.024, z + 0.012), new THREE.Vector3(s * (h.half + 0.007), h.eyeY - 0.05, z + 0.02), new THREE.Vector3(s * 0.045, h.chinY + 0.002, z + 0.055), new THREE.Vector3(0, h.chinY - 0.014, z + 0.07)]);
    k.stud("head", new THREE.TubeGeometry(strap, 24, 0.0042, 6), M.leather("#4a3322"), 0, 0, 0);
  }
}

/** A modern high-cut helmet with side rails, a mount in front, headphones, and (if `mask`) a balaclava. */
export function opsHelmet(k: Kit, color: string, mask: string | null) {
  const h = k.headSize, shellStuff = M.plainStuff(color, 0.82), black = M.plain("#1a1b1c", 0.65), pad = 0.027, { wide, deep, z, head } = size(k, pad), y0 = h.browY + 0.014;
  shellStuff.mat.side = THREE.DoubleSide;
  k.add("helmet", bowl(k, { pad, down: PI / 2, tile: 0.3 }), shellStuff);
  k.add("helmet-rim", k.ring(100, 8, -PI, PI, (v, a) => {
    // Cut high over the ears, lower at the nape.
    const low = 0.004 + 0.045 * smooth(-Math.cos(a), 0.25, 0.7);
    return [wide, y0 - v * low, deep, z];
  }, head, 0.3).hem(0.006), shellStuff);
  k.stud("head", new THREE.BoxGeometry(0.036, 0.044, 0.012), black, 0, y0 + 0.042, z + deep * 0.985, [-0.36, 0, 0]);
  k.stud("head", new THREE.BoxGeometry(0.02, 0.018, 0.016), black, 0, y0 + 0.036, z + deep + 0.006, [-0.36, 0, 0]);
  for (const s of [-1, 1]) {
    k.stud("head", new THREE.BoxGeometry(0.007, 0.018, 0.11), black, s * (wide + 0.001), y0 + 0.012, z - 0.006);
    // Headphones on arms from the rail.
    k.stud("head", new THREE.CylinderGeometry(0.034, 0.036, 0.026, 26).rotateZ(PI / 2).scale(1, 1.15, 0.92), M.plain(color, 0.8), s * (h.half + 0.017), h.eyeY - 0.008, z - 0.004);
    k.stud("head", new THREE.TorusGeometry(0.031, 0.008, 8, 26).rotateY(PI / 2).scale(1, 1.15, 0.92), black, s * (h.half + 0.006), h.eyeY - 0.008, z - 0.004);
    const strap = new THREE.CatmullRomCurve3([new THREE.Vector3(s * (h.half + 0.018), y0, z + 0.045), new THREE.Vector3(s * (h.half + 0.01), h.eyeY - 0.05, z + 0.03), new THREE.Vector3(s * 0.045, h.chinY + 0.0, z + 0.058), new THREE.Vector3(0, h.chinY - 0.016, z + 0.072)]);
    k.stud("head", new THREE.TubeGeometry(strap, 24, 0.0045, 6), black, 0, 0, 0);
  }
  const mic = new THREE.CatmullRomCurve3([new THREE.Vector3(h.half + 0.022, h.eyeY - 0.035, z + 0.01), new THREE.Vector3(h.half + 0.004, h.eyeY - 0.066, z + 0.06), new THREE.Vector3(0.034, h.eyeY - 0.07, h.eyeZ + 0.02)]);
  k.stud("head", new THREE.TubeGeometry(mic, 20, 0.0022, 6), black, 0, 0, 0);
  k.stud("head", new THREE.CapsuleGeometry(0.006, 0.012, 4, 8).rotateZ(PI / 2), black, 0.03, h.eyeY - 0.07, h.eyeZ + 0.021);
  if (mask) k.wear("balaclava", { parts: ["head", "torso"], neck: 0.5, bottom: k.t.y.neck - 0.005, armhole: -0.09, also: (_i, x, y, zz) => (zz > h.midZ ? Math.hypot(Math.max(0, Math.abs(x) - 0.03), (y - h.eyeY - 0.002) * 1.25) - 0.0225 : 0.3) }, M.cloth(mask, "wool"), { off: 0.005, smooth: 3, hem: 0.003 });
}

/** Trucker cap (foam front, mesh behind) and a pair of wraparound sunglasses. */
export function truckerCap(k: Kit, front: string, mesh: string) {
  const foam = M.cloth(front, "linen", true), net = M.cloth(mesh, "wool", true), { h, wide, deep, brow, z, head } = size(k, 0.014), y0 = brow - 0.006, tall = h.top + 0.03 - y0;
  const crown = (v: number, a: number, out: number): [number, number, number, number] => {
    const f = v * (PI / 2), up = smooth(Math.cos(a), 0.1, 0.9), r = Math.sin(f) ** (1 - 0.35 * up);
    return [(wide + out) * r, y0 + (tall + 0.008 * up + out) * Math.cos(f) ** (1 - 0.2 * up), (deep + out) * r, z];
  };
  k.add("cap", k.ring(80, 18, -PI, PI, (v, a) => crown(v, a, 0), head, 0.12), net);
  k.add("cap-front", k.ring(40, 18, -1.0, 1.0, (v, a) => crown(v, a, 0.003), head, 0.3).hem(0.002), foam);
  k.add("cap-band", k.ring(72, 2, -PI, PI, (v) => [wide + 0.0045, y0 + 0.018 - v * 0.022, deep + 0.0045, z], head, 0.3).hem(0.002), net);
  k.add("cap-peak", k.ring(44, 10, -1.12, 1.12, (v, a) => {
    const reach = 0.082 * v * Math.max(0, Math.cos(a * 1.35)) ** 0.55;
    return [wide + 0.003 + reach * 0.35, y0 + 0.002 - reach * 0.26 - 0.016 * Math.sin(a) ** 2 * v, deep + 0.003 + reach, z];
  }, head, 0.3).hem(0.004), net);
  k.stud("head", new THREE.SphereGeometry(0.0075, 12, 8).scale(1, 0.5, 1), net, 0, y0 + tall + 0.004, z);
  // Mirrored wraparounds.
  const lens = new THREE.MeshPhysicalMaterial({ color: "#3a2a4a", roughness: 0.08, metalness: 0.75, clearcoat: 1, iridescence: 0.8, side: THREE.DoubleSide }), frame = M.plain("#121214", 0.4);
  const wrap = (a: number, y: number, out: number): [number, number, number] => [Math.sin(a) * (h.half + 0.008 + out), y, z + Math.cos(a) * (h.eyeZ - z + 0.013 + out)];
  for (const s of [-1, 1]) {
    k.add("lens", k.sheet(18, 8, (u, v) => {
      const q = s > 0 ? u : 1 - u, a = s * (0.1 + 0.8 * q), half = 0.0185 * Math.sin(Math.min(1, 0.28 + q * 1.5) * (PI / 2)) * (1 - 0.35 * smooth(q, 0.6, 1));
      return wrap(a, h.eyeY - 0.001 + (0.5 - v) * 2 * half - 0.004 * (1 - q), 0);
    }, head, 0.1), lens);
    k.stud("head", new THREE.TubeGeometry(new THREE.CatmullRomCurve3([wrap(s * 0.05, h.eyeY + 0.008, 0.001), wrap(s * 0.45, h.eyeY + 0.018, 0.001), wrap(s * 0.92, h.eyeY + 0.011, 0.001), wrap(s * 1.5, h.eyeY + 0.008, 0.001), wrap(s * 1.95, h.eyeY - 0.001, 0)].map((p) => new THREE.Vector3(...p))), 30, 0.0026, 7), frame, 0, 0, 0);
  }
  k.stud("head", new THREE.BoxGeometry(0.018, 0.005, 0.004), frame, 0, h.eyeY + 0.007, z + (h.eyeZ - z) + 0.0145);
}

/** Garibaldi's round embroidered smoking cap with its tassel. */
export function roundCap(k: Kit, color: string, trim: string) {
  const velvet = M.cloth(color, "wool", true), gold = M.cloth(trim, "silk", true), { h, wide, deep, brow, z, head } = size(k, 0.01), top = h.top + 0.018;
  const wall = (out: number) => (v: number): [number, number, number, number] => [wide * (1 - 0.05 * v) + out, brow + 0.004 + (top - brow) * v, deep * (1 - 0.05 * v) + out, z - 0.006];
  k.add("cap", k.ring(80, 8, PI, -PI, wall(0), head, 0.3), velvet);
  k.add("cap-top", k.ring(64, 5, PI, -PI, (v) => {
    const [x, , d, c] = wall(0)(1);
    return [x * (1 - v), top + 0.004 + 0.008 * Math.sin((v * PI) / 2), d * (1 - v), c];
  }, head, 0.3), velvet);
  for (const v of [0.1, 0.9]) k.add("cap-braid", k.ring(80, 2, PI, -PI, (q) => wall(0.0025)(v - 0.045 + q * 0.09), head, 0.3).hem(0.002), gold);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * PI * 2, [x, y, d, c] = wall(0.002)(0.5);
    k.stud("head", new THREE.TorusGeometry(0.0105, 0.0017, 5, 16), gold, Math.sin(a) * x, y, c + Math.cos(a) * d, [0, a, 0]);
  }
  const [x] = wall(0)(1);
  k.stud("head", new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, top + 0.012, 0], [-x * 0.7, top + 0.012, 0], [-x - 0.008, top - 0.02, 0], [-x - 0.012, brow + 0.016, 0]].map(([a, b, c]) => new THREE.Vector3(a, b, c + z))), 20, 0.0022, 6), gold, 0, 0, 0);
  k.stud("head", new THREE.ConeGeometry(0.0095, 0.045, 10), gold, -x - 0.012, brow - 0.008, z);
}

/** Ned Kelly's helmet: a tube of plough iron with a flat edge and one long slot to see through. */
export function kellyHelm(k: Kit, iron: string) {
  const h = k.headSize, plate = M.metal(iron, 0.25, true), dark = M.metal("#4a4642", 0.35), wide = h.half + 0.034, deep = (h.front - h.back) / 2 + 0.05, z = h.midZ + 0.016, top = h.top + 0.045, low = h.chinY - 0.045, eye = h.eyeY + 0.004, head = k.bone("head");
  // The slot runs the whole width of the face, so the tube is made in two rings joined at the sides and back.
  const ring = (y0: number, y1: number, from = -PI, to = PI) => k.add("helm", k.ring(from === -PI ? 100 : 40, 8, from, to, (v, a) => {
    const lump = 0.0022 * Math.sin(a * 3 + v * 4) + 0.0015 * Math.sin(a * 7 + 1);
    return [wide + lump, y0 + (y1 - y0) * v, deep + lump, z];
  }, head, 0.42).hem(0.006), plate);
  ring(top, eye + 0.011);
  ring(eye - 0.011, low);
  ring(eye + 0.0112, eye - 0.0112, 1.02, PI * 2 - 1.02);
  // Overlapping seam and bolts at the back, and a crown plate resting inside the top.
  k.add("helm-seam", k.ring(8, 4, 2.6, 2.95, (v) => [wide + 0.0055, top - 0.004 + (low + 0.008 - top) * v, deep + 0.0055, z], head, 0.42).hem(0.004), plate);
  for (const a of [2.68, 2.88, 0.82, -0.82]) for (const v of a > 2 ? [0.12, 0.5, 0.88] : [0.1, 0.62]) k.stud("head", new THREE.CylinderGeometry(0.0062, 0.007, 0.009, 6).rotateX(PI / 2), dark, Math.sin(a) * (wide + 0.006), top + (low - top) * v, z + Math.cos(a) * (deep + 0.006), [0, a, 0]);
  k.add("helm-crown", k.ring(60, 4, -PI, PI, (v) => [(wide - 0.006) * v, top - 0.028, (deep - 0.006) * v, z], head, 0.42), plate);
}
