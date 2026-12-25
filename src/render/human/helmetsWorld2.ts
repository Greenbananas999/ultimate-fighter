/** Headgear of the second dozen world fighters: Assyria, Dacia, Benin, the Andes, landsknechts, janissaries, Ethiopia, shinobi, hussars, Mohawk, Highlands and Hawaii. */
import * as THREE from "three";
import { bowl, cheekGuards, crest, feathers } from "./helmets";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import type { Hold } from "./surface";
import { eachSide } from "./tailor";
import { cluster } from "./worldwear";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;
const sizes = (k: Kit, pad: number) => ({ h: k.headSize, head: k.bone("head"), wide: k.headSize.half + pad, deep: (k.headSize.front - k.headSize.back) / 2 + pad });
/** Cloth or plate that hangs from the head and follows the neck lower down. */
const hanging = (k: Kit, share: number) => (_u: number, v: number): Hold => [[k.t.bone("head"), 1 - v * share], [k.t.bone("neck"), v * share]];

/** Assyrian helmet: a tall iron cone with bronze bands and long flaps over the ears. */
export function conical(k: Kit, color: string, trim: string) {
  const { h, head, wide, deep } = sizes(k, 0.018), iron = M.metal(color, 0.66, true), bronze = M.metal(trim, 0.8, true), low = h.browY + 0.006, tall = h.top + 0.115 - low;
  const cone = (up: number, out = 0): [number, number, number, number] => {
    const r = 1 - (up / tall) ** 1.55;
    return [wide * r + out, low + up, deep * r + out, h.midZ - 0.012 * (up / tall)];
  };
  k.add("helmet", k.ring(84, 30, -PI, PI, (v) => cone(tall * (1 - v)), head, 0.35), iron);
  for (const [a, b, out] of [[-0.002, 0.024, 0.004], [0.05, 0.057, 0.0025], [0.066, 0.073, 0.0025]]) k.add("helmet-band", k.ring(84, 3, -PI, PI, (v) => cone(Math.max(0, b + (a - b) * v), out), head, 0.35).hem(0.003), bronze);
  k.stud("head", new THREE.SphereGeometry(0.0075, 12, 8), bronze, 0, low + tall, h.midZ - 0.012);
  // Curved horn-like ridges in front, as on the palace reliefs.
  eachSide((_s, sign) => {
    const pts = Array.from({ length: 14 }, (_, i) => {
      const t = i / 13, [x, y, z, c] = cone(0.03 + t * 0.075 + 0.02 * Math.sin(t * PI), 0.003), a = sign * (0.95 - t * 0.72);
      return new THREE.Vector3(Math.sin(a) * x, y, c + Math.cos(a) * z);
    });
    k.stud("head", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0034, 7), bronze, 0, 0, 0);
    const flap = k.ring(16, 14, sign * 1.52 - 0.42, sign * 1.52 + 0.42, (v, a) => {
      const side = (a - sign * 1.52) / 0.42;
      return [wide + 0.002 + 0.004 * Math.sin(v * PI), low + 0.006 - v * (0.112 - 0.03 * side * side), deep + 0.002, h.midZ];
    }, head, 0.35).hem(0.003);
    k.add("ear-flap", flap, iron);
    k.add("ear-flap-rim", flap.piping(0.003), bronze);
  });
}

/** Dacian felt cap: its soft point has fallen forward. */
export function pileus(k: Kit, color: string) {
  const { h, head, wide, deep } = sizes(k, 0.014), felt = M.cloth(color, "wool", true), low = h.browY + 0.02, tall = h.top + 0.1 - low;
  k.add("cap", k.ring(80, 30, -PI, PI, (v, a) => {
    const u = 1 - v, r = Math.max(0, 1 - u ** 1.75) ** 0.8, slump = smooth(u, 0.5, 1), fold = 0.005 * Math.sin(u * 26 + a * 2) * smooth(u, 0.2, 0.7) * r;
    return [(wide + fold) * r + 0.001, low + tall * u - 0.05 * slump * slump, (deep + fold) * r + 0.001, h.midZ + 0.055 * slump];
  }, head, 0.32), felt);
  k.add("cap-roll", k.ring(80, 7, -PI, PI, (v, a) => {
    const t = v * PI;
    return [wide + 0.001 + 0.011 * Math.sin(t), low + 0.017 + 0.013 * Math.cos(t) - 0.006 * (1 - Math.cos(a)), deep + 0.001 + 0.011 * Math.sin(t), h.midZ];
  }, head, 0.32), felt);
}

/** Benin war helmet: a bell of woven cane sewn all over with coral beads, brass at the rim, bead strings at the ears. */
export function coral(k: Kit, color: string, trim: string) {
  const { h, head, wide, deep } = sizes(k, 0.017), base = M.cloth("#4d1712", "wool", true), brass = M.metal(trim, 0.82, true), bead = M.plain(color, 0.32), low = h.browY + 0.004, tall = h.top + 0.05 - low;
  const at = (u: number): [number, number, number, number] => {
    const r = Math.sqrt(Math.max(0, 1 - u ** 3.2)) * (1 - 0.13 * smooth(u, 0, 0.5));
    return [wide * r, low + tall * u, deep * r, h.midZ];
  };
  k.add("helmet", k.ring(72, 26, -PI, PI, (v) => at(1 - v), head, 0.32), base);
  const beads = cluster(k, "head", bead);
  for (let r = 0; r < 12; r++) {
    const u = 0.13 + (r / 11) * 0.85, [x, y, z, c] = at(u), n = Math.max(6, Math.round((x * PI * 2) / 0.0165));
    for (let i = 0; i < n; i++) {
      const a = ((i + (r % 2) * 0.5) / n) * PI * 2;
      beads.put(new THREE.SphereGeometry(0.0076, 7, 5), Math.sin(a) * x, y, c + Math.cos(a) * z);
    }
  }
  // Strings of beads falling in front of and behind the ears.
  eachSide((_s, sign) => {
    for (let q = 0; q < 5; q++) for (let i = 0; i < 9 - Math.abs(q - 2); i++) {
      const a = sign * (1.42 + q * 0.13);
      beads.put(new THREE.SphereGeometry(0.0062, 7, 5), Math.sin(a) * (wide + 0.005), low - 0.012 - i * 0.0125, h.midZ + Math.cos(a) * (deep + 0.005));
    }
  });
  beads.done();
  k.add("helmet-band", k.ring(72, 3, -PI, PI, (v) => [wide + 0.005, low + 0.022 - v * 0.024, deep + 0.005, h.midZ], head, 0.35).hem(0.004), brass);
  k.stud("head", new THREE.LatheGeometry([[0.02, 0], [0.011, 0.012], [0.017, 0.024], [0.006, 0.04], [0.001, 0.056]].map(([r, y]) => new THREE.Vector2(r, y)), 18), brass, 0, low + tall - 0.004, h.midZ);
  feathers(k, "#e9e2d0", { x: wide * 0.8, y: low + 0.06, z: h.midZ - 0.02 }, { count: 1, long: 0.24, lean: -0.3, spread: 0, darkTip: true });
}

/** Inca helmet of plaited cane, with a gold plate over the brow and a crest of feathers from ear to ear. */
export function cane(k: Kit, gold: string, plume: string) {
  const { h, head, wide, deep } = sizes(k, 0.02), woven = M.checked("#b58d52", "#6d4a26", true), plate = M.metal(gold, 0.92, true), red = M.cloth(plume, "wool", true);
  k.add("helmet", bowl(k, { pad: 0.02, down: PI / 2 + 0.12, tile: 0.1 }), { ...woven, size: 0.1 });
  k.add("helmet-band", k.ring(72, 6, -PI, PI, (v) => [wide + 0.003 + 0.006 * Math.sin(v * PI), h.browY + 0.026 - v * 0.03, deep + 0.003 + 0.006 * Math.sin(v * PI), h.midZ], head, 0.2), red);
  crest(k, plume, { from: 1.12, to: -1.12, tall: 0.075, lift: 0.004, wide: 0.02, across: true });
  crest(k, "#e0b23a", { from: 1.16, to: -1.16, tall: 0.042, lift: 0.004, wide: 0.031, across: true });
  // Plate shaped like a stepped fan.
  const s = new THREE.Shape([[-0.032, 0], [0.032, 0], [0.032, 0.016], [0.043, 0.016], [0.043, 0.036], [0.026, 0.036], [0.026, 0.05], [0.011, 0.05], [0.011, 0.062], [-0.011, 0.062], [-0.011, 0.05], [-0.026, 0.05], [-0.026, 0.036], [-0.043, 0.036], [-0.043, 0.016], [-0.032, 0.016]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.stud("head", new THREE.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1 }), plate, 0, h.browY + 0.014, h.midZ + deep + 0.013, [-0.24, 0, 0]);
  // Woollen cheek cords.
  eachSide((_s, sign) => k.add("cheek-flap", k.ring(10, 12, sign * 1.5 - 0.3, sign * 1.5 + 0.3, (v) => [wide + 0.002, h.browY + 0.004 - v * 0.085, deep + 0.002, h.midZ], hanging(k, 0.2), 0.1).hem(0.004), { ...woven, size: 0.1 }));
}

/** Flat cap whose crown spreads wider than the head. `bulge` = how far it spreads, `tilt` = how far it dips on his right. */
function flatCap(k: Kit, stuff: Stuff, o: { bulge: number; tall: number; tilt: number; low?: number }) {
  const { h, head, wide, deep } = sizes(k, 0.012), low = h.browY + (o.low ?? 0.03), top = Math.max(h.top + 0.012, low + o.tall);
  k.add("cap", k.ring(96, 30, -PI, PI, (v, a) => {
    // v: 0 = centre of the crown, about 0.72 = the widest part, 1 = back in at the headband.
    const t = v / 0.72, r = v < 0.72 ? Math.sin((t * PI) / 2) : 1 - ((v - 0.72) / 0.28) ** 1.4, over = o.bulge * (v < 0.72 ? r : r);
    const y = v < 0.72 ? top - (top - low - 0.02) * (1 - Math.cos((t * PI) / 2)) ** 1.25 : low + 0.02 * (1 - (v - 0.72) / 0.28);
    const crease = 0.004 * Math.sin(a * 9 + v * 4) * smooth(v, 0.3, 0.7);
    return [(v < 0.72 ? wide * r : wide) + over + crease, y + Math.sin(a) * o.tilt * smooth(v, 0.1, 0.7) * (v < 0.72 ? 1 : r), (v < 0.72 ? deep * r : deep) + over + crease, h.midZ - 0.006];
  }, head, 0.32), stuff);
  return { h, head, wide, deep, low, top };
}

/** Landsknecht's plate-shaped hat: slashed brim, tied-back coif and a bush of ostrich feathers. */
export function plumedHat(k: Kit, color: string, trim: string, plume: string) {
  const felt = M.cloth(color, "wool", true), lining = M.cloth(trim, "silk", true), { h, head, wide, deep, low } = flatCap(k, felt, { bulge: 0.05, tall: 0.07, tilt: 0.022, low: 0.036 });
  // Brim cut into tabs, turned up a little, with the lining showing between them.
  const rim = (v: number, a: number, extra: number): [number, number, number, number] => [wide + 0.002 + v * (0.086 + extra), low + 0.004 + Math.sin(a) * 0.022 * v + v * v * 0.018 + extra * 0.4, deep + 0.002 + v * (0.086 + extra), h.midZ];
  k.add("brim-lining", k.ring(96, 6, -PI, PI, (v, a) => rim(v * 0.93, a, 0), head, 0.32).hem(0.003), lining);
  for (let i = 0; i < 12; i++) {
    const a = -PI + (i / 12) * PI * 2;
    k.add("brim-tab", k.ring(8, 6, a + 0.035, a + (PI * 2) / 12 - 0.035, (v, q) => rim(v, q, 0.0045), head, 0.32).hem(0.004), felt);
  }
  k.add("coif", k.ring(72, 4, -PI, PI, (v, a) => [wide + 0.0015, low + 0.008 - v * (0.026 + 0.03 * smooth(-Math.cos(a), -0.2, 0.6)), deep + 0.0015, h.midZ], head, 0.32).hem(0.003), lining);
  // Plumes start on his left and sweep over and behind.
  const x = wide + 0.028, y = low + 0.05;
  feathers(k, plume, { x, y, z: h.midZ + 0.02 }, { count: 7, long: 0.34, lean: -1.35, spread: 0.85 });
  feathers(k, trim, { x: x - 0.012, y: y + 0.004, z: h.midZ + 0.035 }, { count: 6, long: 0.26, lean: -1.15, spread: 1.05 });
  feathers(k, color, { x: x - 0.02, y: y + 0.004, z: h.midZ + 0.045 }, { count: 4, long: 0.19, lean: -0.95, spread: 1.2 });
  k.stud("head", new THREE.CylinderGeometry(0.016, 0.018, 0.006, 18).rotateX(PI / 2), M.metal("#d6a83c", 0.9), Math.sin(0.75) * (wide + 0.062), low + 0.044, h.midZ + Math.cos(0.75) * (deep + 0.062), [-0.35, 0.75, 0]);
}

/** Janissary's börk: a tall sleeve of white felt that stands up, folds over and hangs down behind; a gilt spoon case in front. */
export function bork(k: Kit, color: string, trim: string) {
  const { h, head, wide, deep } = sizes(k, 0.013), felt = M.cloth(color, "wool", true), gold = M.metal(trim, 0.92, true), low = h.browY + 0.014, z = h.midZ;
  // Middle line of the sleeve [height, depth], with its half width and half thickness.
  const line = new THREE.CatmullRomCurve3([[low, z], [h.top - 0.02, z], [h.top + 0.085, z - 0.012], [h.top + 0.13, z - 0.075], [h.top + 0.06, z - 0.155], [h.eyeY, z - 0.17], [k.t.y.neck + 0.035, z - 0.178], [k.t.y.neck - 0.07, z - 0.19]].map(([y, d]) => new THREE.Vector3(0, y, d)));
  const size = (t: number) => ({ w: wide * (1 - 0.06 * smooth(t, 0.1, 0.4)) + 0.018 * smooth(t, 0.6, 1), d: deep * (1 - smooth(t, 0.12, 0.42)) + 0.034 * smooth(t, 0.12, 0.42) - 0.018 * smooth(t, 0.5, 0.8) });
  k.add("hat", k.sheet(48, 46, (u, v) => {
    const a = -PI + u * PI * 2, p = line.getPointAt(v), t = line.getTangentAt(v), { w, d } = size(v), s = Math.sin(a), c = Math.cos(a);
    // Across the sleeve, square to its line: straight ahead at the bottom, up at the fold, back lower down.
    return [Math.sign(s) * Math.abs(s) ** (1 - 0.25 * smooth(v, 0.15, 0.4)) * w, p.y - t.z * c * d, p.z + t.y * c * d + 0.003 * Math.sin(v * 40) * c];
  }, (_u, v) => {
    const f = smooth(v, 0.62, 1);
    return [[k.t.bone("head"), 1 - f * 0.55], [k.t.bone("neck"), f * 0.55]];
  }, 0.6, felt.size), felt);
  k.add("hat-band", k.ring(80, 4, -PI, PI, (v) => [wide + 0.007, low + 0.032 - v * 0.04, deep + 0.008, z], head, 0.35).hem(0.004), gold);
  // The spoon every janissary carried in his cap: his regiment ate from one cauldron.
  const front = z + deep + 0.011;
  k.stud("head", new THREE.CapsuleGeometry(0.0125, 0.1, 6, 16).scale(1, 1, 0.55), gold, 0, low + 0.07, front - 0.002, [-0.06, 0, 0]);
  for (const y of [0.032, 0.105]) k.stud("head", new THREE.TorusGeometry(0.0135, 0.003, 7, 20).rotateX(PI / 2).scale(1, 1, 0.65), gold, 0, low + y, front - 0.002);
  k.stud("head", new THREE.SphereGeometry(0.0075, 14, 10), new THREE.MeshPhysicalMaterial({ color: "#8e1b22", roughness: 0.12, clearcoat: 1 }), 0, low + 0.07, front + 0.0055);
  feathers(k, "#efe9dc", { x: 0, y: low + 0.125, z: front - 0.004 }, { count: 5, long: 0.15, lean: -0.5, spread: 0.5 });
}

/** Lion's mane worn by a proven Ethiopian warrior: a ring of long hair on a red band, and more of it over the shoulders. */
export function lionMane(k: Kit, color: string, band: string) {
  const { h, head, wide, deep } = sizes(k, 0.008), hair = M.fur(color, "none", true), dark = M.fur("#4a2c14", "none", true), y = k.t.y;
  k.fur("mane-cape", k.t.pattern({ neck: 0.045, scoop: 0.05, sleeve: 0.075, also: (_i, x, yy, z) => Math.min(0.3, yy - (y.armpit + 0.02) - Math.max(0, z - k.body.at("chest").z) * 0.5 + Math.abs(x) * 0.15 + 0.012 * Math.sin(x * 60)) }), color, { length: 0.06, layers: 13, off: 0.018, smooth: 8, droop: 1, coarse: 2.2, fade: 0.02 });
  // Six rings of locks, from the band up to the crown, each standing up more than the one below.
  const cy = h.browY + 0.03, tall = h.top + 0.004 - cy;
  for (let row = 0; row < 6; row++) {
    const lat = 0.2 + row * 0.22, n = Math.round(104 * Math.cos(lat)) + 10;
    for (let i = 0; i < n; i++) {
      const a = ((i + row * 0.37) / n) * PI * 2, wild = Math.sin(i * 7.7 + row * 3), face = smooth(Math.cos(a), 0.45, 0.95) * (row < 2 ? 1 : 0), long = (0.105 + 0.028 * wild) * (1 - 0.45 * face), rise = 0.2 + row * 0.13 + 0.22 * Math.sin(i * 3.3) + face * 0.7, wide0 = 0.0082;
      k.add("mane", k.sheet(2, 6, (u, v) => {
        const out = Math.cos(rise) * long * v, up = Math.sin(rise) * long * v - 0.07 * v * v, w = (u - 0.5) * 2 * wide0 * (1 - 0.8 * v * v) + wild * 0.012 * v, r = Math.cos(lat);
        return [Math.sin(a) * (wide * r + out) + Math.cos(a) * w, cy + Math.sin(lat) * tall + up, h.midZ + Math.cos(a) * (deep * r + out) - Math.sin(a) * w];
      }, head, 0.05, hair.size), (i + row) % 4 === 0 ? dark : hair);
    }
  }
  k.add("mane-band", k.ring(72, 4, -PI, PI, (v, a) => [wide + 0.004, h.browY + 0.058 - v * 0.026 - 0.008 * (1 - Math.cos(a)), deep + 0.004, h.midZ], head, 0.3).hem(0.004), M.cloth(band, "silk", true));
  k.stud("head", new THREE.CylinderGeometry(0.014, 0.017, 0.006, 20).rotateX(PI / 2), M.metal("#c9ced2", 0.9), 0, h.browY + 0.045, h.midZ + deep + 0.007, [-0.2, 0, 0]);
}

/** Shinobi's headcloth: wound over head, nose and mouth so that only the eyes show. */
export function hood(k: Kit, color: string) {
  const { h, head, wide, deep } = sizes(k, 0.012), cloth = M.cloth(color, "linen", true), y = k.t.y;
  const slit = (x: number, yy: number) => Math.max(Math.abs(yy - h.eyeY - 0.006 + Math.abs(x) * 0.1) - 0.0215, Math.abs(x) - 0.068);
  k.wear("hood", { parts: ["head", "torso"], neck: 0.6, bottom: y.neck - 0.06, armhole: -0.07, also: (_i, x, yy, z) => (z > h.midZ + 0.03 ? slit(x, yy) : 1) }, cloth, { off: (_i, x, yy, z) => 0.0085 + 0.009 * smooth(z, h.midZ + 0.03, h.front) * smooth(h.eyeY - 0.01 - yy, 0, 0.02) + 0.003 * Math.max(0, Math.sin(yy * 150 + x * 30)), smooth: 26, hem: 0.004 });
  // The face cloth hangs from the bridge of the nose, so it bridges nose and chin in one line.
  k.add("face-cloth", k.ring(56, 16, -1.75, 1.75, (v, a) => {
    const nose = 0.03 * Math.exp(-((a / 0.42) ** 2)) * (v < 0.3 ? 0.55 + 1.5 * v : 1 - 0.75 * smooth(v, 0.3, 1)), fold = 0.0015 * Math.sin(v * 24 + a * 3);
    return [wide + 0.008 - 0.02 * v - 0.012 * smooth(v, 0.8, 1) + fold, h.eyeY - 0.017 + 0.012 * Math.max(-0.6, Math.cos(a * 1.4)) - v * (h.eyeY - h.chinY + 0.02), deep + 0.009 + nose - 0.012 * v * v - 0.035 * smooth(v, 0.8, 1) + fold, h.midZ];
  }, hanging(k, 0.2), 0.32).hem(0.004), cloth);
  // Two turns of cloth round the brow, tied behind.
  for (let i = 0; i < 2; i++) k.add("hood-turn", k.ring(72, 6, -PI, PI, (v, a) => [wide - 0.012 + 0.014 * Math.sin(v * PI), h.browY + 0.05 + i * 0.012 - v * 0.036 + 0.006 * Math.sin(a + i * 2.4), deep - 0.012 + 0.014 * Math.sin(v * PI), h.midZ], head, 0.32), cloth);
  k.stud("head", new THREE.SphereGeometry(0.016, 12, 8).scale(1.3, 0.85, 0.8), cloth, 0.008, h.browY + 0.032, h.midZ - deep - 0.008);
  for (const [s, len] of [[-1, 0.21], [1, 0.16]]) k.add("hood-tail", k.sheet(4, 10, (u, v) => [0.008 + s * (0.006 + v * 0.04) + (u - 0.5) * (0.022 + v * 0.02), h.browY + 0.03 - v * len, h.midZ - deep - 0.016 - Math.sin(v * PI) * 0.016 - v * 0.03], hanging(k, 0.6), 0.2), cloth);
}

/** Hussar's szyszak: fluted bowl, peak with a sliding nose bar, cheek plates and a "lobster tail" down the neck. */
export function szyszak(k: Kit, color: string, trim: string) {
  const { h, head, wide, deep } = sizes(k, 0.02), steel = M.metal(color, 0.9, true), brass = M.metal(trim, 0.9, true);
  k.add("helmet", bowl(k, { pad: 0.02, peak: 0.016, ribs: 18, ribDepth: 0.03, cols: 180 }), steel);
  k.add("helmet-band", k.ring(80, 3, -PI, PI, (v) => [wide + 0.005, h.browY + 0.03 - v * 0.022, deep + 0.005, h.midZ], head, 0.35).hem(0.003), brass);
  const peak = k.ring(40, 6, -1.12, 1.12, (v, a) => {
    const out = 0.004 + v * 0.05 * smooth(Math.cos(a), 0.35, 0.95);
    return [wide + out * 0.7, h.browY + 0.014 - v * 0.012, deep + out, h.midZ];
  }, head, 0.35).hem(0.0035);
  k.add("peak", peak, steel);
  k.add("peak-rim", peak.piping(0.0028), brass);
  // Nose bar through the peak, with a leaf at each end.
  const s = new THREE.Shape([[-0.004, 0.05], [-0.011, 0.066], [0, 0.088], [0.011, 0.066], [0.004, 0.05], [0.004, -0.03], [0.012, -0.044], [0, -0.066], [-0.012, -0.044], [-0.004, -0.03]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.stud("head", new THREE.ExtrudeGeometry(s, { depth: 0.003, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1 }), brass, 0, h.browY + 0.006, h.midZ + deep + 0.03, [-0.1, 0, 0]);
  cheekGuards(k, steel, brass, { long: 0.95 });
  for (let i = 0; i < 5; i++) {
    const lame = k.ring(44, 4, PI - 1.2 + i * 0.05, PI + 1.2 - i * 0.05, (v, a) => {
      const out = 0.004 + (i + v * 1.25) * 0.0085 * smooth(-Math.cos(a), 0.1, 0.9);
      return [wide + out * 0.6, h.browY + 0.012 - (i + v * 1.25) * 0.0215, deep + out, h.midZ];
    }, hanging(k, 0.06 * i), 0.35).hem(0.003);
    k.add("neck-lame", lame, steel);
    for (const a of [-0.9, 0, 0.9]) k.stud("head", new THREE.SphereGeometry(0.0038, 8, 6), brass, Math.sin(PI + a) * (wide + 0.006 + i * 0.004), h.browY + 0.006 - i * 0.0215, h.midZ + Math.cos(PI + a) * (deep + 0.006 + i * 0.0085 * smooth(Math.cos(a), 0.1, 0.9)));
  }
  k.stud("head", new THREE.LatheGeometry([[0.018, 0], [0.008, 0.01], [0.011, 0.02], [0.004, 0.032], [0.001, 0.036]].map(([r, y]) => new THREE.Vector2(r, y)), 18), brass, 0, h.top + 0.034, h.midZ);
}

/** Mohawk roach: a stiff crest of dyed deer hair and moose mane tied to the scalp lock, with an eagle feather. */
export function roach(k: Kit, color: string, hair: string) {
  const h = k.headSize, dark = new THREE.Color(hair).getStyle();
  crest(k, dark, { from: 0.72, to: -1.75, tall: 0.082, lift: -0.014, wide: 0.0085 });
  crest(k, color, { from: 0.78, to: -1.7, tall: 0.058, lift: -0.014, wide: 0.0165 });
  feathers(k, "#e9e2d2", { x: 0.012, y: h.top - 0.002, z: h.midZ - 0.055 }, { count: 1, long: 0.27, lean: -0.95, spread: 0, darkTip: true });
  feathers(k, "#e9e2d2", { x: -0.01, y: h.top - 0.004, z: h.midZ - 0.06 }, { count: 1, long: 0.22, lean: -1.35, spread: 0, darkTip: true });
  k.stud("head", new THREE.CylinderGeometry(0.0065, 0.0065, 0.03, 10), M.plain("#e6dcc2", 0.4), 0, h.top + 0.004, h.midZ - 0.056, [-0.4, 0, 0]);
  // Silver ear drops.
  eachSide((_s, sign) => {
    k.stud("head", new THREE.TorusGeometry(0.009, 0.0018, 7, 20).rotateY(PI / 2), M.metal("#cfd3d6", 0.92), sign * (h.half + 0.007), h.eyeY - 0.052, h.midZ + 0.002);
    k.stud("head", new THREE.ConeGeometry(0.005, 0.018, 8), M.metal("#cfd3d6", 0.92), sign * (h.half + 0.007), h.eyeY - 0.07, h.midZ + 0.002);
  });
}

/** Knitted blue bonnet with the white cockade of the Jacobites. */
export function bonnet(k: Kit, color: string, tuft: string, cockade: string | null) {
  const wool = M.cloth(color, "wool", true), { h, head, wide, deep, low, top } = flatCap(k, wool, { bulge: 0.027, tall: 0.05, tilt: 0.02, low: 0.034 });
  k.add("bonnet-band", k.ring(72, 5, -PI, PI, (v, a) => [wide + 0.002 + 0.003 * Math.sin(v * PI), low + 0.008 - v * 0.026 - 0.008 * (1 - Math.cos(a)) * 0.5, deep + 0.002 + 0.003 * Math.sin(v * PI), h.midZ], head, 0.2).hem(0.003), wool);
  k.stud("head", new THREE.IcosahedronGeometry(0.0155, 2), M.fur(tuft), 0, top + 0.006, h.midZ - 0.006);
  if (!cockade) return;
  // Bow of white ribbon over the left temple.
  const silk = M.cloth(cockade, "silk", true), a = 0.95, x = Math.sin(a) * (wide + 0.027), z = h.midZ + Math.cos(a) * (deep + 0.027);
  for (let i = 0; i < 7; i++) k.stud("head", new THREE.SphereGeometry(0.0145, 12, 8).scale(0.62, 1.15, 0.3).translate(0, 0.015, 0).rotateZ((i / 7) * PI * 2), silk, x, low + 0.036, z, [-0.1, a, 0]);
  k.stud("head", new THREE.SphereGeometry(0.0065, 10, 8), silk, x + Math.sin(a) * 0.005, low + 0.036, z + Math.cos(a) * 0.005);
}

/** Hawaiian mahiole: a close cap of basketwork covered in feathers, with a high crest from brow to nape. */
export function mahiole(k: Kit, color: string, ridge: string) {
  const { h, head, wide, deep } = sizes(k, 0.015), red = M.fur(color, "none", true), gold = M.fur(ridge, "none", true), cy = h.browY + 0.012, tall = h.top + 0.015 - cy;
  const dip = (a: number) => 0.12 + 0.62 * smooth(-Math.cos(a), -0.1, 0.9);
  k.add("helmet", bowl(k, { pad: 0.015, tile: red.size, edge: dip }), red);
  k.add("helmet-rim", k.ring(80, 4, -PI, PI, (v, a) => {
    const f = PI / 2 + dip(a), y = cy - (f - PI / 2) * tall;
    return [wide + 0.0035, y + 0.012 - v * 0.016, deep + 0.0035, h.midZ];
  }, head, gold.size).hem(0.004), gold);
  // The crest: thick, rounded on top, reaching forward over the brow.
  const arc = (f: number, r: number, side: number): [number, number, number] => [side, cy + Math.cos(f) * (tall + r) , h.midZ + Math.sin(f) * (deep + r)];
  const shape = (inset: number, w: number) => k.sheet(64, 16, (u, v) => {
    const f = 1.38 - u * 3.3, ends = Math.min(1, smooth(u, -0.02, 0.09), smooth(1 - u, 0, 0.3)), q = v * PI, high = (0.064 + 0.02 * smooth(f, 0.2, 1.3)) * ends - inset;
    return arc(f, -0.006 + Math.sin(q) ** 0.45 * Math.max(0.002, high), Math.cos(q) * w * (0.6 + 0.4 * ends));
  }, head, 0.5, gold.size);
  k.add("crest", shape(0, 0.0155), gold);
  k.add("crest-side", shape(0.022, 0.019), red);
}
