/** Headgear of the fighters who fill the gaps in time: Copper Age Alps, Sumer, Kerma, Mycenae, Shang, Macedon, Sasanian Persia, the Huns, Sutton Hoo, the Maya, Tang China and the Normans. */
import * as THREE from "three";
import { bowl, cheekGuards, feathers, inner, nasal } from "./helmets";
import { mailHood } from "./helmetsWorld";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import type { Hold } from "./surface";
import { eachSide } from "./tailor";
import { cluster } from "./worldwear";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;
type V3 = [number, number, number];
const sizes = (k: Kit, pad: number) => ({ h: k.headSize, head: k.bone("head"), wide: k.headSize.half + pad, deep: (k.headSize.front - k.headSize.back) / 2 + pad });
/** Cloth or plate that hangs from the head and follows the neck lower down. */
const hanging = (k: Kit, share: number) => (_u: number, v: number): Hold => [[k.t.bone("head"), 1 - v * share], [k.t.bone("neck"), v * share]];
const tube = (pts: V3[], r: number, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), pts.length * 5, r, 8, closed);

/** A spot on the same dome that `bowl` draws: `f` down from the crown, `a` round from the brow, `out` off its surface. */
function dome(k: Kit, pad: number, peak = 0) {
  const { h, wide, deep } = sizes(k, pad), cy = h.browY + 0.012, tall = h.top + pad - cy;
  return (f: number, a: number, out = 0): V3 => [Math.sin(a) * (wide + out) * Math.sin(f), cy + (tall + out) * Math.cos(f) + peak * (1 - f / (PI / 2)) ** 3, h.midZ + Math.cos(a) * (deep + out) * Math.sin(f)];
}
/** Strap from both temples to a knot under the chin. */
function chinStrap(k: Kit, stuff: Stuff, r = 0.0042) {
  const h = k.headSize;
  eachSide((_s, sign) => k.stud("head", tube([[sign * (h.half + 0.011), h.browY - 0.006, h.midZ + 0.03], [sign * (h.half - 0.003), h.eyeY - 0.06, h.midZ + 0.048], [sign * 0.03, h.chinY - 0.012, h.eyeZ - 0.02], [sign * 0.003, h.chinY - 0.017, h.eyeZ - 0.004]], r), stuff, 0, 0, 0));
}

/** Copper Age cap: strips of bearskin sewn into a bowl, fur outside, tied under the chin. */
export function bearCap(k: Kit, color: string) {
  const { h } = sizes(k, 0.012), low = (a: number) => 0.1 + 0.34 * smooth(-Math.cos(a), -0.3, 0.7);
  k.add("cap", bowl(k, { pad: 0.012, down: PI / 2 - 0.12, edge: low }), M.fur(color, "none", true));
  for (let q = 0; q < 9; q++) k.layer("cap-fur", bowl(k, { pad: 0.013 + (q / 8) * 0.026, down: PI / 2 - 0.12, edge: low, tile: 0.12 }), color, q / 8);
  chinStrap(k, M.leather("#4a3020"), 0.0034);
  k.stud("head", new THREE.SphereGeometry(0.007, 10, 8), M.leather("#4a3020"), 0, h.chinY - 0.018, h.eyeZ - 0.002);
}

/** Sumerian helmet: one sheet of copper beaten into a point, coming down over the ears and nape. */
export function sumerianHelmet(k: Kit, color: string) {
  const { h, head, wide, deep } = sizes(k, 0.016), copper = M.metal(color, 0.72, true);
  k.add("helmet", bowl(k, { pad: 0.016, peak: 0.032 }), copper);
  const flap = k.ring(72, 16, 0.82, PI * 2 - 0.82, (v, a) => {
    const rear = smooth(-Math.cos(a), 0.1, 0.9);
    return [wide + 0.001 + 0.004 * Math.sin(v * PI), h.browY + 0.013 - v * (0.088 + 0.02 * rear), deep + 0.001 + 0.004 * Math.sin(v * PI) + rear * 0.012 * v * v, h.midZ];
  }, hanging(k, 0.15), 0.35).hem(0.003);
  k.add("helmet-flap", flap, copper);
  k.add("helmet-rim", flap.piping(0.0028), copper);
  k.add("helmet-brow", k.ring(40, 3, -0.84, 0.84, (v) => [wide + 0.003, h.browY + 0.026 - v * 0.016, deep + 0.003, h.midZ], head, 0.35).hem(0.003), copper);
  chinStrap(k, M.leather("#3a2417"), 0.005);
}

/** Leather band with white beads and a bunch of ostrich feathers standing at the back. */
export function ostrich(k: Kit, band: string, plume: string) {
  const { h, head, wide, deep } = sizes(k, 0.008), shell = cluster(k, "head", M.plain("#efe6d0", 0.4));
  k.add("headband", k.ring(72, 5, -PI, PI, (v, a) => [wide + 0.002 + 0.004 * Math.sin(v * PI), h.browY + 0.05 - v * 0.024 + 0.008 * -Math.cos(a), deep + 0.002 + 0.004 * Math.sin(v * PI), h.midZ], head, 0.2).hem(0.003), M.leather(band, true));
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * PI * 2;
    shell.put(new THREE.SphereGeometry(0.0042, 8, 6), Math.sin(a) * (wide + 0.007), h.browY + 0.038 + 0.008 * -Math.cos(a), h.midZ + Math.cos(a) * (deep + 0.007));
  }
  // Rings cut from white river shell in his ears.
  eachSide((_s, sign) => shell.put(new THREE.TorusGeometry(0.011, 0.0028, 8, 22).rotateY(PI / 2 - sign * 0.3), sign * (h.half + 0.008), h.eyeY - 0.054, h.midZ + 0.002));
  shell.done();
  for (const [x, long, lean] of [[-0.012, 0.27, -0.95], [0.012, 0.23, -1.2]]) for (const d of [-0.14, 0, 0.14]) feathers(k, plume, { x: x + d * 0.03, y: h.browY + 0.045, z: h.midZ - deep - 0.004 }, { count: 2, long: long * (1 - Math.abs(d)), lean, spread: 0.12 + Math.abs(d) });
}

/** Boar's tusk helmet: rows of split tusks sewn on a leather cap, each row curving the other way, with a horsehair tail. */
export function tuskHelmet(k: Kit, plume: string, bronze: string) {
  const { h, head, wide, deep } = sizes(k, 0.017), peak = 0.022, at = dome(k, 0.017, peak), hide = M.leather("#3f2a1b", true), ivory = cluster(k, "head", M.plain("#e2d5b2", 0.38));
  k.add("helmet", bowl(k, { pad: 0.017, peak }), hide);
  const tusk = (long: number, lean: number) => {
    // Half a tusk: flat behind, rounded in front, bent like a crescent.
    const g = new THREE.SphereGeometry(1, 10, 8, 0, PI).scale(0.0086, long / 2, 0.0062), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + lean * 0.009 * (1 - (p.getY(i) / (long / 2)) ** 2));
    g.computeVertexNormals();
    return g;
  };
  for (let r = 0; r < 4; r++) {
    const f = PI / 2 - 0.15 - r * 0.34, n = Math.round((Math.sin(f) * (wide + deep) * PI) / 0.0165), side = r % 2 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2, [x, y, z] = at(f, a, 0.001);
      ivory.put(tusk(0.047, side).rotateX(-(PI / 2 - f) * 0.95).rotateY(a), x, y, z);
    }
  }
  k.add("helmet-band", k.ring(72, 3, -PI, PI, (v) => [wide + 0.004, h.browY + 0.02 - v * 0.014, deep + 0.004, h.midZ], head, 0.2).hem(0.004), hide);
  // Cheek pieces: leather with tusks laid along them.
  cheekGuards(k, hide, M.leather("#2a1a10"), { long: 0.95 });
  eachSide((_s, sign) => {
    for (let i = 0; i < 4; i++) {
      const a = sign * (1.42 - i * 0.17), y = h.eyeY - 0.034 - i * 0.004;
      ivory.put(tusk(0.05, -sign).rotateY(a), Math.sin(a) * (h.half + 0.0225) * 0.96, y, h.midZ + 0.004 + Math.cos(a) * (deep + 0.0085));
    }
  });
  ivory.done();
  k.stud("head", new THREE.LatheGeometry([[0.016, -0.004], [0.01, 0.008], [0.015, 0.02], [0.012, 0.032], [0.001, 0.036]].map(([r, y]) => new THREE.Vector2(r, y)), 18), M.metal(bronze, 0.8), 0, h.top + 0.015 + peak, h.midZ);
  feathers(k, plume, { x: 0, y: h.top + 0.045 + peak, z: h.midZ }, { count: 16, long: 0.27, lean: -1.7, spread: 0.5 });
}

/** The monster's face of Shang bronzes: bulging eyes, curling horns, a long nose. Lies on any surface that `at(x, y)` describes. */
export function monster(k: Kit, bone: string, stuff: Stuff, at: (x: number, y: number) => V3, s: number) {
  const bits = cluster(k, bone, stuff), dark = cluster(k, bone, M.plain("#1a120c", 0.5));
  const line = (pts: [number, number][], r: number) => bits.put(tube(pts.map(([x, y]) => at(x * s, y * s)), r * s), 0, 0, 0);
  for (const w of [-1, 1]) {
    const e = at(w * 0.036 * s, 0);
    bits.put(new THREE.SphereGeometry(0.0145 * s, 16, 12).scale(1.25, 0.95, 0.8), ...e);
    dark.put(new THREE.SphereGeometry(0.0052 * s, 10, 8), e[0], e[1], e[2] + 0.0098 * s);
    line([[w * 0.014, 0.022], [w * 0.035, 0.03], [w * 0.062, 0.022], [w * 0.07, -0.002]], 0.0048); // brow
    line([[w * 0.012, 0.036], [w * 0.032, 0.054], [w * 0.062, 0.056], [w * 0.078, 0.04], [w * 0.07, 0.028], [w * 0.058, 0.036]], 0.0066); // horn
    line([[w * 0.008, -0.034], [w * 0.026, -0.04], [w * 0.05, -0.032], [w * 0.062, -0.018]], 0.005); // lip
    line([[w * 0.008, -0.03], [w * 0.015, -0.022], [w * 0.01, -0.012]], 0.0045); // nostril
  }
  line([[0, 0.05], [0, 0.02], [0, -0.01], [0, -0.026]], 0.0068);
  bits.done();
  dark.done();
}

/** Shang helmet: a deep bronze bell with the monster over the brow, ear covers, and a tube for a plume. */
export function taotieHelmet(k: Kit, color: string, plume: string) {
  const { h, head, wide, deep } = sizes(k, 0.02), bronze = M.metal(color, 0.66, true), at = dome(k, 0.02, 0.01);
  k.add("helmet", bowl(k, { pad: 0.02, peak: 0.01 }), bronze);
  const flap = k.ring(72, 14, 0.9, PI * 2 - 0.9, (v) => [wide + 0.004 * Math.sin(v * PI), h.browY + 0.013 - v * 0.098, deep + 0.004 * Math.sin(v * PI), h.midZ], hanging(k, 0.12), 0.35).hem(0.0035);
  k.add("helmet-flap", flap, bronze);
  k.add("helmet-rim", flap.piping(0.0034), bronze);
  k.add("helmet-brow", k.ring(44, 4, -0.92, 0.92, (v, a) => [wide + 0.005, h.browY + 0.022 - v * 0.018 + 0.006 * Math.cos(a * 3.4), deep + 0.006, h.midZ], head, 0.35).hem(0.004), bronze);
  monster(k, "head", bronze, (x, y) => at(PI / 2 - 0.42 - y / 0.125, x / (deep + 0.012), 0.005), 1);
  // Ear bosses with a whorl.
  eachSide((_s, sign) => {
    const x = sign * (wide + 0.004), y = h.eyeY - 0.022;
    k.stud("head", new THREE.TorusGeometry(0.021, 0.0042, 8, 26).rotateY(PI / 2), bronze, x, y, h.midZ);
    k.stud("head", new THREE.SphereGeometry(0.0095, 14, 10).scale(0.6, 1, 1), bronze, x, y, h.midZ);
  });
  k.stud("head", new THREE.LatheGeometry([[0.016, -0.006], [0.0095, 0.004], [0.0085, 0.05], [0.0115, 0.055], [0.0085, 0.056]].map(([r, y]) => new THREE.Vector2(r, y)), 18), bronze, 0, h.top + 0.028, h.midZ);
  feathers(k, plume, { x: 0, y: h.top + 0.08, z: h.midZ }, { count: 14, long: 0.2, lean: -1.3, spread: 0.6 });
}

/** Thracian or "Phrygian" helmet: the crown swells up and rolls forward; brow peak, cheek pieces, a feather at each side. */
export function phrygian(k: Kit, color: string, trim: string, plume: string | null) {
  const { h, head, wide, deep } = sizes(k, 0.018), bronze = M.metal(color, 0.82, true), edge = M.metal(trim, 0.88, true), low = h.browY + 0.012, tall = h.top + 0.092 - low;
  k.add("helmet", k.ring(88, 40, -PI, PI, (v) => {
    const u = 1 - v, r = Math.max(0, 1 - u ** 2.5) ** 0.62 * (1 - 0.2 * smooth(u, 0.45, 0.8)), roll = smooth(u, 0.45, 1);
    return [wide * r * (1 - 0.18 * roll) + 0.0005, low + tall * u - 0.016 * roll * roll, deep * r + 0.0005, h.midZ + 0.062 * roll - 0.012 * Math.sin(u * PI)];
  }, head, 0.35), bronze);
  const peak = k.ring(44, 6, -1.2, 1.2, (v, a) => {
    const out = 0.003 + 0.026 * Math.sin(v * PI * 0.55) * smooth(Math.cos(a), 0.3, 0.9);
    return [wide + out * 0.6, h.browY + 0.026 - v * 0.014, deep + out, h.midZ];
  }, head, 0.35).hem(0.003);
  k.add("peak", peak, bronze);
  k.add("peak-rim", peak.piping(0.0026), edge);
  k.add("helmet-band", k.ring(80, 3, -PI, PI, (v) => [wide + 0.0035, h.browY + 0.022 - v * 0.016, deep + 0.0035, h.midZ], head, 0.35).hem(0.003), edge);
  k.add("neck-guard", k.ring(44, 8, PI - 1.2, PI + 1.2, (v, a) => {
    const out = 0.002 + v * v * 0.026 * smooth(-Math.cos(a), 0.2, 1);
    return [wide + out, h.browY + 0.01 - v * 0.05, deep + out, h.midZ];
  }, head, 0.35).hem(0.0035), bronze);
  cheekGuards(k, bronze, edge);
  // Scrolls beaten along the side.
  eachSide((_s, sign) => {
    const at = dome(k, 0.018), pts = Array.from({ length: 18 }, (_, i): V3 => {
      const t = i / 17, w = t * PI * 2.4, r = 0.3 * (1 - t * 0.75);
      return at(PI / 2 - 0.42 + Math.cos(w) * r * 0.8, sign * (1.5 - Math.sin(w) * r), 0.0015);
    });
    k.stud("head", tube(pts, 0.0024), edge, 0, 0, 0);
    if (plume) {
      const x = sign * (wide + 0.004), y = h.browY + 0.05;
      k.stud("head", new THREE.CylinderGeometry(0.0055, 0.0042, 0.036, 10), edge, x, y, h.midZ - 0.004);
      feathers(k, plume, { x, y: y + 0.014, z: h.midZ - 0.004 }, { count: 2, long: 0.21, lean: -0.7, spread: 0.12 });
    }
  });
}

/** Sasanian helmet: iron halves joined by gilt bands, eyebrows in gold, and mail that leaves only the eyes. Silk ribbons behind. */
export function sasanianHelmet(k: Kit, color: string, trim: string, silk: string) {
  const { h, wide, deep } = sizes(k, 0.017), gold = M.metal(trim, 0.9, true), mail = M.mail("#8f959b", true), ribbon = M.cloth(silk, "silk", true);
  nasal(k, color, trim, { nose: false, peak: 0.05 });
  const face = (_u: number, v: number): Hold => hanging(k, 0.55)(_u, v);
  k.add("mail-face", k.ring(110, 22, -PI, PI, (v, a) => {
    const front = smooth(Math.cos(a), 0.42, 0.72), nose = Math.exp(-((a / 0.2) ** 2)) * (1 - smooth(v, 0.05, 0.45)), top = h.browY + 0.014 - front * (h.browY + 0.014 - h.eyeY + 0.0165 - 0.006 * Math.exp(-((a / 0.12) ** 2)));
    return [wide + 0.004 + v * 0.028, top - v * (top - k.t.y.neck + 0.035), deep + 0.006 + front * 0.008 + nose * 0.016 + v * 0.016, h.midZ - v * 0.006];
  }, face, 0.075), mail);
  eachSide((_s, sign) => k.stud("head", tube(Array.from({ length: 9 }, (_, i): V3 => {
    const a = sign * (0.07 + i * 0.1);
    return [Math.sin(a) * (wide + 0.009), h.browY + 0.007 + 0.011 * Math.sin((i / 8) * PI), h.midZ + Math.cos(a) * (deep + 0.01)];
  }), 0.0036), gold, 0, 0, 0));
  k.stud("head", new THREE.SphereGeometry(0.017, 18, 12), gold, 0, h.top + 0.078, h.midZ);
  // Pleated ribbons, the badge of a Persian nobleman on every rock relief.
  for (const s of [-1, 1]) k.add("ribbon", k.sheet(8, 16, (u, v) => [s * (0.012 + v * 0.075) + (u - 0.5) * (0.018 + v * 0.05), h.browY + 0.03 - v * 0.27 + 0.008 * Math.sin(v * 26), h.midZ - deep - 0.012 - 0.05 * Math.sin(v * 1.9) - 0.004 * Math.sin(u * 18)], hanging(k, 0.8), 0.25), ribbon);
}

/** Hun's round leather cap in four pieces, with a narrow fur edge and gold plaques. */
export function hunCap(k: Kit, color: string, furColor: string, gold: string) {
  const { h, head, wide, deep } = sizes(k, 0.014), at = dome(k, 0.014, 0.012), leather = M.leather(color, true), seam = M.leather("#2a1a10"), trim = M.metal(gold, 0.9);
  k.add("cap", bowl(k, { pad: 0.014, peak: 0.012 }), leather);
  for (let q = 0; q < 4; q++) k.stud("head", tube(Array.from({ length: 10 }, (_, i) => at(0.04 + i * 0.15, q * (PI / 2) + PI / 4, 0.0005)), 0.0032), seam, 0, 0, 0);
  k.stud("head", new THREE.SphereGeometry(0.012, 16, 10).scale(1, 0.6, 1), trim, 0, h.top + 0.027, h.midZ);
  for (let q = 0; q < 8; q++) k.layer("brim", k.ring(72, 9, -PI, PI, (v, a) => {
    const t = v * PI, r = 0.009 + (q / 7) * 0.014, rear = smooth(-Math.cos(a), -0.2, 0.8);
    return [wide + 0.001 + Math.sin(t) * r * 1.2, h.browY + 0.03 - v * (0.026 + 0.045 * rear) + Math.cos(t) * r * 0.5, deep + 0.001 + Math.sin(t) * r * 1.2, h.midZ];
  }, head, 0.12), furColor, q / 7);
  for (let i = -2; i <= 2; i++) {
    const [x, y, z] = at(PI / 2 - 0.5, i * 0.5, 0.0015);
    k.stud("head", new THREE.CylinderGeometry(0.0085, 0.0095, 0.003, 4).rotateX(PI / 2), trim, x, y, z, [-0.42 * Math.cos(i * 0.5), i * 0.5, 0]);
  }
}

/** The Sutton Hoo helmet: tinned bronze panels, a ridge from brow to nape, and a mask whose brows, nose and moustache make a flying dragon. */
export function suttonHoo(k: Kit, color: string, gold: string) {
  const { h, head, wide, deep } = sizes(k, 0.02), pale = M.metal(color, 0.8, true), dark = M.metal("#5f6266", 0.6, true), gilt = M.metal(gold, 0.92, true), at = dome(k, 0.02);
  const garnet = new THREE.MeshPhysicalMaterial({ color: "#7c1018", roughness: 0.12, clearcoat: 1 });
  k.add("helmet", bowl(k, { pad: 0.02 }), pale);
  // Strips that frame the stamped panels, running from the ridge down to the rim and round the head.
  const frame = cluster(k, "head", dark);
  for (const w of [-1, 1]) for (const a of [0.42, 0.95, 1.5, 2.05, 2.6]) frame.put(tube(Array.from({ length: 9 }, (_, i) => at(0.2 + i * 0.17, w * a, 0.0004)), 0.0026), 0, 0, 0);
  for (const f of [0.62, 1.08, 1.53]) frame.put(tube(Array.from({ length: 48 }, (_, i) => at(f, (i / 48) * PI * 2, 0.0004)), 0.0026, true), 0, 0, 0);
  // Little warriors and knots of interlace stamped in the panels.
  const stamp = cluster(k, "head", pale);
  for (const w of [-1, 1]) for (const a of [0.68, 1.22, 1.78, 2.32]) for (const f of [0.86, 1.3]) {
    const p = at(f, w * a, 0.0002);
    stamp.put(new THREE.TorusKnotGeometry(0.0085, 0.0019, 44, 5, 2, 3).scale(1, 1.1, 0.4).rotateX(-(PI / 2 - f)).rotateY(w * a), ...p);
  }
  frame.done();
  stamp.done();
  // The ridge, ending in a gilt dragon's head at each end.
  k.stud("head", tube(Array.from({ length: 22 }, (_, i) => at(Math.abs(1.42 - i * 0.142), i * 0.142 < 1.42 ? 0 : PI, 0.003)), 0.0105), dark, 0, 0, 0);
  for (const a of [0, PI]) {
    const p = at(1.42, a, 0.006), w = a ? -1 : 1;
    k.stud("head", new THREE.SphereGeometry(0.0155, 16, 12).scale(0.85, 1.05, 1.1), gilt, ...p);
    k.stud("head", new THREE.ConeGeometry(0.0105, 0.026, 12).rotateX(PI), gilt, p[0], p[1] - 0.018, p[2] + w * 0.003);
    for (const s of [-1, 1]) k.stud("head", new THREE.SphereGeometry(0.0036, 8, 6), garnet, s * 0.0105, p[1] + 0.003, p[2] + w * 0.009);
  }
  // Mask: covers the face from the brows to under the chin, with holes for the eyes.
  const bottom = h.chinY - 0.012, top = h.browY + 0.014, mask = k.ring(100, 60, -1.12, 1.12, (v, a) => {
    const nose = Math.exp(-((a / 0.12) ** 2)) * 0.021 * smooth(v, 0.08, 0.42) * (1 - smooth(v, 0.52, 0.58)), chin = 1 - 0.1 * v * v;
    return [(wide + 0.002) * chin, top - v * (top - bottom), deep + 0.005 + 0.014 * smooth(v, 0, 0.35) + nose, h.midZ];
  }, head, 0.35), holes: number[] = [];
  for (let i = 0; i < mask.count; i++) {
    const x = Math.abs(mask.pos[i * 3]), y = mask.pos[i * 3 + 1], u = (x - 0.036) / 0.025, w = (y - h.eyeY + 0.001) / 0.0135;
    holes.push((Math.hypot(u, w) - 1) * 0.013);
  }
  mask.clip(holes);
  k.add("mask", mask, pale);
  k.add("mask-rim", mask.piping(0.0026), dark);
  k.add("mask-lining", inner(mask), M.plain("#120c08", 0.95));
  const on = (x: number, y: number, out = 0.004): V3 => {
    const a = Math.asin(Math.min(0.95, x / (wide + 0.002))), v = (top - y) / (top - bottom), nose = Math.exp(-((a / 0.12) ** 2)) * 0.021 * smooth(v, 0.08, 0.42) * (1 - smooth(v, 0.52, 0.58));
    return [x, y, h.midZ + Math.cos(a) * (deep + 0.005 + 0.014 * smooth(v, 0, 0.35) + nose) + out];
  };
  const noseY = top - 0.52 * (top - bottom);
  eachSide((_s, sign) => {
    // Wings: the eyebrows, silver above and garnets below, ending in a boar's head.
    k.stud("head", tube([on(0.004 * sign, h.browY + 0.002), on(0.03 * sign, h.browY + 0.013), on(0.056 * sign, h.browY + 0.007), on(0.07 * sign, h.browY - 0.009)], 0.0058), gilt, 0, 0, 0);
    for (let i = 0; i < 7; i++) {
      const x = 0.012 + i * 0.0085;
      k.stud("head", new THREE.BoxGeometry(0.0062, 0.0042, 0.004), garnet, ...on(x * sign, h.browY - 0.004 + 0.009 * Math.sin((x / 0.07) * PI), 0.0062));
    }
    k.stud("head", new THREE.SphereGeometry(0.0075, 12, 8), gilt, ...on(0.071 * sign, h.browY - 0.012));
    // Tail: the moustache.
    k.stud("head", tube([on(0, noseY - 0.006), on(0.016 * sign, noseY - 0.009), on(0.034 * sign, noseY - 0.017)], 0.0046), gilt, 0, 0, 0);
  });
  k.stud("head", tube([on(0, h.browY + 0.002), on(0, h.eyeY - 0.012), on(0, noseY + 0.004)], 0.0066), gilt, 0, 0, 0);
  k.stud("head", new THREE.SphereGeometry(0.0105, 14, 10).scale(1.5, 0.8, 0.8), gilt, ...on(0, noseY + 0.004));
  k.stud("head", new THREE.CapsuleGeometry(0.0022, 0.026, 4, 8).rotateZ(PI / 2), M.plain("#1c1410", 0.8), ...on(0, noseY - 0.019, 0.0025));
  // Deep cheek pieces and a neck guard in one curve.
  eachSide((_s, sign) => {
    const cheek = k.ring(20, 14, sign * 1.52 - 0.5, sign * 1.52 + 0.5, (v, a) => {
      const side = (a - sign * 1.52) / 0.5;
      return [wide + 0.0065 - 0.007 * v, h.browY + 0.012 - v * (0.125 - 0.035 * side * side), deep + 0.0065 - 0.004 * v, h.midZ];
    }, hanging(k, 0.1), 0.35).hem(0.003);
    k.add("cheek-guard", cheek, pale);
    k.add("cheek-rim", cheek.piping(0.003), gilt);
  });
  const nape = k.ring(44, 12, PI - 1.05, PI + 1.05, (v, a) => [wide + 0.004 + v * 0.01, h.browY + 0.012 - v * 0.11, deep + 0.004 + v * v * 0.03 * smooth(-Math.cos(a), 0.1, 0.9), h.midZ], hanging(k, 0.2), 0.35).hem(0.003);
  k.add("neck-guard", nape, pale);
  k.add("neck-rim", nape.piping(0.003), gilt);
}

/** Maya war headdress: a wound cloth turban with jade discs and a great fan of quetzal plumes behind. */
export function quetzal(k: Kit, plume: string, cloth: string, jade: string) {
  const { h, head, wide, deep } = sizes(k, 0.012), stuff = M.cloth(cloth, "linen", true), blue = M.striped(cloth, "#2b6f8f", true), stone = new THREE.MeshPhysicalMaterial({ color: jade, roughness: 0.18, clearcoat: 0.8 });
  k.add("turban-base", bowl(k, { pad: 0.012, down: PI / 2 - 0.1 }), stuff);
  for (let i = 0; i < 4; i++) k.add("turban", k.ring(80, 8, -PI, PI, (v, a) => {
    const t = Math.sin(v * PI), slant = Math.sin(a + i * 1.7) * 0.007;
    return [wide - 0.006 * i + t * 0.02, h.browY + 0.014 + i * 0.018 + v * 0.028 + slant, deep - 0.006 * i + t * 0.02, h.midZ];
  }, head, 0.32), i % 2 ? blue : stuff);
  // Strip of jaguar skin with three jade discs over the brow.
  k.add("jaguar-band", k.ring(60, 4, -1.5, 1.5, (v) => [wide + 0.021, h.browY + 0.052 - v * 0.026, deep + 0.021, h.midZ], head, 0.25).hem(0.004), M.fur("#c88a35", "jaguar", true));
  for (const a of [-0.6, 0, 0.6]) {
    const x = Math.sin(a) * (wide + 0.026), z = h.midZ + Math.cos(a) * (deep + 0.026);
    k.stud("head", new THREE.CylinderGeometry(a ? 0.013 : 0.02, a ? 0.015 : 0.022, 0.006, 22).rotateX(PI / 2), stone, x, h.browY + 0.04, z, [0, a, 0]);
    k.stud("head", new THREE.SphereGeometry(a ? 0.005 : 0.0075, 12, 8), M.plain("#efe6d0", 0.35), x + Math.sin(a) * 0.003, h.browY + 0.04, z + Math.cos(a) * 0.003);
  }
  // Ear flares.
  eachSide((_s, sign) => k.stud("head", new THREE.CylinderGeometry(0.019, 0.011, 0.012, 22).rotateZ(-sign * (PI / 2)), stone, sign * (h.half + 0.013), h.eyeY - 0.046, h.midZ + 0.004));
  const y = h.browY + 0.07, z = h.midZ - deep * 0.75;
  feathers(k, plume, { x: 0, y, z }, { count: 19, long: 0.5, lean: -1.15, spread: 2.5 });
  feathers(k, plume, { x: 0, y: y + 0.005, z: z + 0.012 }, { count: 15, long: 0.38, lean: -0.9, spread: 2.2 });
  feathers(k, "#a5281c", { x: 0, y: y + 0.008, z: z + 0.024 }, { count: 13, long: 0.2, lean: -0.6, spread: 2.2 });
  feathers(k, "#d9b23f", { x: 0, y: y + 0.01, z: z + 0.032 }, { count: 11, long: 0.12, lean: -0.45, spread: 2.1 });
}

/** Tang helmet: iron bowl with gilt ribs, ear guards that sweep up like wings, laced neck guard, red tassel. */
export function tangHelmet(k: Kit, color: string, trim: string, tassel: string) {
  const { h, head, wide, deep } = sizes(k, 0.019), peak = 0.03, at = dome(k, 0.019, peak), iron = M.metal(color, 0.86, true), gold = M.metal("#cfa045", 0.9, true), plates = M.lamellar(color, trim, true, true);
  k.add("helmet", bowl(k, { pad: 0.019, peak }), iron);
  for (let i = 0; i < 6; i++) k.stud("head", tube(Array.from({ length: 9 }, (_, q) => at(0.08 + q * 0.17, (i / 6) * PI * 2, 0.0005)), 0.0044), gold, 0, 0, 0);
  k.add("helmet-band", k.ring(80, 3, -PI, PI, (v) => [wide + 0.0045, h.browY + 0.032 - v * 0.024, deep + 0.0045, h.midZ], head, 0.35).hem(0.004), gold);
  // Peak of the brow: a cloud-shaped plate.
  const s = new THREE.Shape([[-0.036, 0], [-0.03, 0.016], [-0.016, 0.014], [0, 0.034], [0.016, 0.014], [0.03, 0.016], [0.036, 0], [0, -0.007]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.stud("head", new THREE.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.001, bevelSegments: 2 }), gold, 0, h.browY + 0.022, h.midZ + deep + 0.0085, [-0.16, 0, 0]);
  const flap = k.ring(72, 14, 1.0, PI * 2 - 1.0, (v) => [wide + 0.003 + v * 0.026, h.browY + 0.012 - v * 0.16, deep + 0.003 + v * 0.026, h.midZ - v * 0.012], hanging(k, 0.55), 0.15).hem(0.004);
  k.add("neck-flap", flap, plates);
  k.add("neck-flap-rim", flap.piping(0.0045), M.cloth(tassel, "silk", true));
  eachSide((_s, sign) => {
    const ear = k.sheet(10, 10, (u, v) => {
      const a = sign * (1.02 + u * 0.75), out = 0.012 + 0.05 * v ** 1.6;
      return [Math.sin(a) * (wide + out), h.browY + 0.004 + v * (0.055 + 0.025 * Math.sin(u * PI)) - 0.01 * u, h.midZ + Math.cos(a) * (deep + out)];
    }, head, 0.12, 0.35);
    if (sign < 0) for (let t = 0; t < ear.tri.length; t += 3) [ear.tri[t], ear.tri[t + 1]] = [ear.tri[t + 1], ear.tri[t]];
    ear.smoothNormals().hem(0.003);
    k.add("ear-wing", ear, iron);
    k.add("ear-wing-rim", ear.piping(0.0028), gold);
  });
  chinStrap(k, M.cloth(tassel, "silk", true));
  k.stud("head", new THREE.LatheGeometry([[0.02, 0], [0.009, 0.01], [0.013, 0.02], [0.005, 0.03], [0.004, 0.07], [0.008, 0.074], [0.001, 0.08]].map(([r, y]) => new THREE.Vector2(r, y)), 18), gold, 0, h.top + 0.014 + peak, h.midZ);
  feathers(k, tassel, { x: 0, y: h.top + 0.086 + peak, z: h.midZ }, { count: 18, long: 0.13, lean: -2.1, spread: 2 });
}

/** A real gator's head and neck skin worn as a hat: upper jaw out over the brow, eyes on top, ridges down the back. */
export function gatorHat(k: Kit, color: string) {
  const { h, head, wide, deep } = sizes(k, 0.018), skin = { ...M.scales(color, false, true), size: 0.09 }, at = dome(k, 0.018), teeth = cluster(k, "head", M.plain("#ece4cc", 0.35)), dark = cluster(k, "head", M.plain("#12100c", 0.3));
  k.add("gator-skull", bowl(k, { pad: 0.018, down: PI / 2 + 0.06 }), skin);
  // Jaw: broad at the brow, narrowing to a rounded snout with raised nostrils.
  const long = 0.2, z0 = h.midZ + deep * 0.55, y0 = h.browY + 0.03;
  const half = (v: number) => (wide * 0.92) * (1 - 0.5 * smooth(v, 0, 0.75)) * Math.sqrt(Math.max(0.0004, 1 - Math.max(0, (v - 0.86) / 0.14) ** 2)), tall = (v: number) => 0.05 - 0.03 * smooth(v, 0, 0.6) + 0.012 * Math.exp(-(((v - 0.9) / 0.07) ** 2));
  const snout = k.sheet(28, 30, (u, v) => {
    const a = (u - 0.5) * PI;
    return [Math.sin(a) * half(v), y0 + Math.cos(a) * tall(v), z0 + v * (long + deep * 0.45)];
  }, head, 0.09).hem(0.004);
  k.add("gator-snout", snout, skin);
  k.add("gator-palate", k.sheet(10, 20, (u, v) => [(0.5 - u) * 2 * half(v), y0 + 0.001, z0 + v * (long + deep * 0.45)], head, 0.2), M.plain("#a5605a", 0.6));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      const v = 0.3 + i * 0.053, big = i % 4 === 1 ? 1.5 : 1;
      teeth.put(new THREE.ConeGeometry(0.0036 * big, 0.016 * big, 7).rotateX(PI), s * (half(v) - 0.003), y0 - 0.005 * big, z0 + v * (long + deep * 0.45));
    }
    const [x, y, z] = at(0.88, s * 0.5, 0);
    k.stud("head", new THREE.SphereGeometry(0.024, 18, 14).scale(0.9, 0.95, 1.2), skin, x, y + 0.006, z);
    k.stud("head", new THREE.SphereGeometry(0.0125, 14, 10), M.plain("#c9a227", 0.15), x + s * 0.011, y + 0.01, z + 0.013);
    dark.put(new THREE.SphereGeometry(0.0062, 10, 8).scale(0.4, 1.2, 1), x + s * 0.0185, y + 0.012, z + 0.0195);
    dark.put(new THREE.SphereGeometry(0.0055, 10, 8), s * 0.013, y0 + tall(0.9) - 0.001, z0 + 0.9 * (long + deep * 0.45));
  }
  teeth.done();
  dark.done();
  // Neck skin hanging behind, with two rows of ridges.
  const back = k.ring(44, 14, PI - 1.35, PI + 1.35, (v) => [wide + 0.002 + v * 0.02, h.browY + 0.02 - v * 0.21, deep + 0.002 + v * 0.03, h.midZ - v * 0.01], hanging(k, 0.75), 0.09).hem(0.004);
  k.add("gator-neck", back, skin);
  const ridge = cluster(k, "head", M.leather(new THREE.Color(color).multiplyScalar(0.75).getStyle()));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) ridge.put(new THREE.ConeGeometry(0.012, 0.02, 4).rotateX(-0.4 - i * 0.24).scale(0.6, 1, 1), ...at(0.15 + i * 0.25, PI + s * 0.26 * Math.min(1, 0.6 + i * 0.1), 0.006));
  ridge.done();
}

/** Norman helmet: a tall iron cone with a nose guard over a hood of mail. */
export function normanHelmet(k: Kit, color: string, trim: string) {
  mailHood(k, k.headSize.browY + 0.04); // the crown is hidden, and a tall cone has no room for it
  nasal(k, color, trim, { peak: 0.07 });
}
