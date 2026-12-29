/** Clothes, hats and small things for the real people in the game: a boxer's trunks and gloves, frock coats, a show dress, hakama, a stovepipe hat, spectacles. */
import * as THREE from "three";
import { boots, tunic } from "./clothes";
import { brim, size } from "./hats";
import { bowl } from "./helmets";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import { eachSide } from "./tailor";
import { button, collar, cutOut, onTrunk, shell } from "./uniforms";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** High-waisted satin boxing trunks with a broad elastic band. */
export function trunks(k: Kit, color: string, band: string) {
  const y = k.t.y, L = k.t.length, satin = M.cloth(color, "silk", true), along = k.t.along.leg, end = L.thigh - 0.075;
  satin.mat.roughness = 1.3;
  k.wear("trunks-inner", { parts: ["torso", "legs"], top: y.belt - 0.04, leg: 0.16, also: (_i, x) => 0.065 - Math.abs(x) }, satin, { off: 0.004, smooth: 4, see: true });
  k.wear("trunks", { parts: ["torso", "legs"], top: y.belt + 0.045, leg: end }, satin, { smooth: 22, hem: 0.004, folds: k.t.creases(0.007), off: (i) => {
    const t = Math.max(k.t.leg.R[i] > 0.4 ? along.R[i] : 0, k.t.leg.L[i] > 0.4 ? along.L[i] : 0);
    return 0.01 + 0.036 * smooth(t, 0.0, end);
  } });
  k.band("trunks-band", M.cloth(band, "linen", true), { bottom: y.belt + 0.005, top: y.belt + 0.075, off: 0.0185, hem: 0.005, hold: k.bone("hips"), rows: 7, wave: (a, v) => 0.0016 * Math.sin(v * PI * 10) + 0.0012 * Math.sin(a * 60) });
}

/** Ten-ounce boxing gloves: a padded mitt with its thumb sewn alongside, laced over a taped wrist. */
export function boxingGloves(k: Kit, color: string) {
  const hide: Stuff = { ...M.leather(color), mat: M.plain(color, 0.4) }, L = k.t.length, tape = M.cloth("#e9e5da", "linen", true), seam = M.leather("#5e0f10");
  k.covers.push(k.t.pattern({ parts: ["arms"], sleeveFrom: L.arm - 0.03, sleeve: 9 }));
  k.wear("wrist-tape", { parts: ["arms"], sleeveFrom: L.arm - 0.085, sleeve: L.arm + 0.02 }, tape, { off: 0.004, smooth: 4, hem: 0.003, folds: (_x, h, z) => 0.0012 * Math.sin((h + z) * 420) });
  eachSide((s, sign) => {
    const g = new THREE.Group(), palm = -sign; // the palm of his right hand faces +X in the hand's own frame
    g.applyMatrix4(k.body.frames.get(`hand.${s}`)!);
    // The mitt: fullest over the knuckles, flatter in the palm.
    const mitt = new THREE.SphereGeometry(1, 40, 28), p = mitt.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * palm, y = p.getY(i), z = p.getZ(i), front = smooth(-y, -0.5, 0.75), back = x < 0 ? 1 : 0.72;
      p.setXYZ(i, palm * (x * (0.044 + 0.024 * front) * back + 0.012 - 0.008 * front), -0.078 + y * 0.094, z * (0.046 + 0.018 * front));
    }
    mitt.computeVertexNormals();
    const put = (geo: THREE.BufferGeometry, m: Stuff, x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0]) => {
      const mesh = new THREE.Mesh(geo, m.mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(...turn);
      g.add(mesh);
    };
    put(mitt, hide, 0, 0, 0);
    put(new THREE.CapsuleGeometry(0.0215, 0.05, 8, 18), hide, palm * 0.026, -0.072, 0.05, [0.32, 0, palm * 0.12]);
    // The cuff, open and laced on the inside of the wrist.
    put(new THREE.CylinderGeometry(0.0405, 0.0435, 0.085, 32, 4).scale(0.92, 1, 1.02), hide, 0, 0.022, 0);
    put(new THREE.TorusGeometry(0.0405, 0.0045, 8, 32).rotateX(PI / 2).scale(0.92, 1, 1.02), seam, 0, 0.0645, 0);
    for (let i = 0; i < 5; i++) for (const q of [-1, 1]) put(new THREE.CapsuleGeometry(0.0018, 0.02, 3, 6), tape, palm * 0.0405, 0.052 - i * 0.014, 0, [q * 1.1, 0, 0]);
    put(new THREE.TorusGeometry(0.05, 0.0016, 5, 40, PI * 1.1).rotateZ(-PI * 0.05), seam, 0, -0.082, 0, [0, palm > 0 ? PI : 0, 0]);
    k.fix(`hand.${s}`, g);
  });
}
/** Low, soft boxing boots laced to the ankle. */
export function boxingBoots(k: Kit, color: string) {
  boots(k, color, 0.115, { loose: 0.001 });
  const lace = M.cloth("#d8d5cc", "linen");
  eachSide((s) => {
    const f = k.body.at(`foot.${s}`);
    for (let i = 0; i < 4; i++) k.stud(`foot.${s}`, new THREE.CapsuleGeometry(0.0018, 0.03, 3, 6).rotateZ(PI / 2 + (i % 2 ? 0.25 : -0.25)), lace, f.x, 0.098 - i * 0.009, f.z + 0.062 + i * 0.017);
  });
}

/** A knee-length frock coat of the 1800s over a waistcoat, white shirt and tie. */
export function frockCoat(k: Kit, stuff: Stuff, waistcoat: string, tie: string, metal: string, bow: boolean) {
  const y = k.t.y, L = k.t.length, front = k.body.at("chest").z, white = M.cloth("#e6e2d6", "linen"), silk = M.cloth(tie, "silk"), vest = M.cloth(waistcoat, "wool", true), gold = M.metal(metal, 0.85), knee = y.belt - y.knee;
  k.wear("shirt", { neck: 0.03, armhole: -0.03, bottom: y.belt - 0.03 }, white, { off: 0.008, smooth: 12, hem: 0.003 });
  k.wear("shirt-collar", { neck: 0.058, bottom: y.neck - 0.018, armhole: -0.085, also: (_i, x, h, z) => (z > front ? Math.abs(x) - 0.004 - Math.max(0, h - y.neck - 0.02) * 0.5 : 0.3) }, white, { off: 0.0105, smooth: 6, hem: 0.0025, see: true });
  k.wear("shirt-cuffs", { parts: ["arms"], sleeveFrom: L.arm - 0.045, sleeve: L.arm + 0.004 }, white, { off: 0.0075, smooth: 8, hem: 0.003 });
  // Waistcoat, cut low enough to show the shirt front.
  const vee = (h: number) => 0.004 + 0.075 * smooth(h, y.neck - 0.24, y.neck - 0.03);
  k.wear("waistcoat", { neck: 0.004, armhole: -0.02, bottom: y.belt - 0.07, also: (_i, x, h, z) => (z < front || h < y.neck - 0.24 ? 0.3 : Math.abs(x) - vee(h)) }, vest, { off: 0.0145, smooth: 18, hem: 0.004, see: true });
  k.covers.push(k.t.pattern({ neck: -0.05, armhole: -0.04, bottom: y.belt - 0.05 }));
  k.hang("waistcoat-points", vest, { top: y.belt, bottom: y.belt - 0.1, from: -1.25, to: 1.25, cols: 28, rows: 5, off: 0.021, flare: 0.012, hem: 0.004 });
  for (let i = 0; i < 6; i++) button(k, gold, y.neck - 0.262 - i * 0.041, 0, 0.0185, 0.0058);
  // Watch chain from a buttonhole to the pocket on his left.
  const a = onTrunk(k, y.belt + 0.1, 0.02, 0.023), b = onTrunk(k, y.belt + 0.085, 0.52, 0.022), mid = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, -0.032, 0.006));
  k.stud("spine", new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 24, 0.0019, 6), gold, 0, 0, 0);
  if (bow) {
    const p = onTrunk(k, y.neck - 0.005, 0, 0.022);
    for (const s of [-1, 1]) k.stud("neck", new THREE.SphereGeometry(0.017, 14, 10).scale(1.35, 0.65, 0.4), silk, p.x + s * 0.02, p.y + 0.004, p.z - 0.004, [0, s * 0.35, s * 0.12]);
    k.stud("neck", new THREE.SphereGeometry(0.009, 12, 8), silk, p.x, p.y + 0.012, p.z + 0.004);
  } else {
    cutOut(k, "cravat", { neck: 0.02, armhole: -0.08, bottom: y.neck - 0.24 }, silk, 0.0128, [(_x, _h, z) => z - front, (x, h) => 0.014 + 0.022 * smooth(y.neck - h, 0.02, 0.16) - Math.abs(x), (_x, h) => y.neck + 0.006 - h], 0.0045);
    cutOut(k, "cravat-knot", { neck: 0.03, armhole: -0.08, bottom: y.belt }, silk, 0.02, [(_x, _h, z) => z - front, (x) => 0.019 - Math.abs(x), (_x, h) => h - y.neck + 0.022, (_x, h) => y.neck + 0.01 - h], 0.009);
  }
  // The coat hangs open.
  stuff.mat.side = THREE.DoubleSide;
  const gap = (h: number) => 0.066 + 0.018 * smooth(h, y.belt + 0.04, y.neck - 0.18) - 0.034 * smooth(h, y.neck - 0.12, y.neck), low = y.belt + 0.1;
  const off = shell(k, { color: "#000000", stuff, off: 0.024, loose: 0.018, smooth: 34, gap, bottom: y.belt - 0.05 });
  const wide = (h: number) => 0.056 * smooth(h, low, y.neck - 0.13) + 0.004, top = y.neck - 0.012;
  for (const s of [-1, 1]) cutOut(k, "lapel", { neck: 0.004, armhole: -0.03, bottom: low - 0.03 }, stuff, 0.0335, [(_x, _h, z) => z - front, (x, h) => x * s - gap(h) + 0.006, (x, h) => gap(h) + wide(h) - x * s, (x, h) => (top - 0.04 + x * s * 0.3 - h) * 0.9, (_x, h) => h - low], 0.0075, 34);
  collar(k, stuff, 0.033, { stand: 0.034, fall: 0.05, open: 0.042 });
  k.hang("coat-skirt", stuff, { top: y.belt + 0.03, bottom: y.belt - knee * 1.02, from: 0.62, to: PI * 2 - 0.62, off: 0.034, flare: 0.095, pleats: 7, depth: 0.011, rows: 16, cols: 100, hem: 0.006 });
  k.wear("coat-cuffs", { parts: ["arms"], sleeveFrom: L.arm - 0.085, sleeve: L.arm - 0.014 }, stuff, { off: (i, x, h) => off(i, x, h) + 0.004, smooth: 14, hem: 0.005, see: true });
  const horn = { mat: M.plain("#17130f", 0.35), size: 0.3 };
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const h = low - 0.02 - i * 0.062;
    button(k, horn, h, s * Math.asin((gap(h) + 0.02) / (k.t.girth(h).r[5] + 0.03)), 0.0285, 0.0085);
  }
  return 0.041;
}

/** A sharpshooter's show costume: a close buttoned blouse and a pleated skirt to the calf, both edged with ribbon, and leather leggings. */
export function showDress(k: Kit, color: string, trim: string, leather: string, metal: string) {
  const y = k.t.y, L = k.t.length, stuff = M.cloth(color, "wool", true), ribbon = M.cloth(trim, "silk", true), gold = M.metal(metal, 0.85), knee = y.belt - y.knee, front = k.body.at("chest").z;
  k.wear("leggings", { parts: ["legs"], legFrom: L.thigh - 0.12, leg: L.leg - 0.1 }, M.leather(leather), { off: 0.009, smooth: 10, hem: 0.004 });
  const off = shell(k, { color, stuff, off: 0.015, loose: 0.02, smooth: 20, bottom: y.belt - 0.05 });
  collar(k, ribbon, 0.0135, { stand: 0.05, fall: -0.022 });
  collar(k, stuff, 0.016, { stand: 0.036, fall: 0.004 });
  // A yoke of ribbon across the chest and down the front, with small gold buttons.
  cutOut(k, "front-ribbon", { neck: 0, armhole: -0.05, bottom: y.belt - 0.03 }, ribbon, 0.0178, [(_x, _h, z) => z - front, (x) => 0.017 - Math.abs(x)], 0.002);
  const yoke = (x: number, h: number) => h - (y.neck - 0.15 + 0.5 * Math.abs(x));
  cutOut(k, "yoke-ribbon", { neck: 0, armhole: -0.02, bottom: y.belt }, ribbon, 0.0184, [(_x, _h, z) => z - front, (x, h) => 0.01 - yoke(x, h), (x, h) => 0.01 + yoke(x, h)], 0.002, 20);
  for (let i = 0; i < 9; i++) button(k, gold, y.neck - 0.04 - i * 0.042, 0, 0.0205, 0.0055);
  // Two of the medals she won.
  for (const [a, h] of [[0.42, 0.165], [0.6, 0.172]]) {
    const p = onTrunk(k, y.neck - h, a, 0.0225);
    k.stud("chest", new THREE.BoxGeometry(0.014, 0.022, 0.002), M.cloth("#7a2430", "silk"), p.x, p.y + 0.02, p.z, [-0.15, a, 0]);
    k.stud("chest", new THREE.CylinderGeometry(0.0115, 0.0115, 0.003, 20).rotateX(PI / 2), gold, p.x, p.y, p.z + 0.002, [-0.15, a, 0]);
  }
  k.wear("cuff-ribbon", { parts: ["arms"], sleeveFrom: L.arm - 0.07, sleeve: L.arm - 0.016 }, ribbon, { off: (i, x, h) => off(i, x, h) + 0.003, smooth: 14, hem: 0.003, see: true });
  const skirt = { from: undefined, off: 0.024, flare: 0.125, pleats: 14, depth: 0.012, cols: 120 }, bottom = y.belt - knee * 1.36;
  k.hang("skirt", stuff, { ...skirt, top: y.belt + 0.02, bottom, rows: 18, hem: 0.005 });
  // Bands of ribbon near the hem follow the same pleats a hair further out.
  const at = (v: number) => y.belt + 0.02 + (bottom - y.belt - 0.02) * v;
  for (const [v0, v1] of [[0.84, 0.88], [0.92, 0.97]]) {
    const s = k.t.skirt({ ...skirt, top: y.belt + 0.02, bottom, rows: 100, off: 0.034, tile: ribbon.size });
    s.clip(Array.from({ length: s.count }, (_, i) => Math.min(s.pos[i * 3 + 1] - at(v1), at(v0) - s.pos[i * 3 + 1])));
    k.add("skirt-ribbon", s, ribbon);
  }
  return 0.031;
}

/** Kimono with crossed collars tucked into wide pleated hakama. `tied` = the sleeves are caught back with a cord, ready to fight. */
export function hakama(k: Kit, color: string, trim: string, legs: string, tied: boolean) {
  const y = k.t.y, L = k.t.length, front = k.body.at("chest").z, cotton = M.cloth(color, "linen", true), edge = M.cloth(trim, "silk", true), white = M.cloth("#ece7da", "linen", true), wide = M.cloth(legs, "wool", true), along = k.t.along.leg;
  tunic(k, { color, sleeve: tied ? L.upper + 0.05 : L.arm - 0.075, drop: 0, top: true, stuff: cotton, loose: 0.034, off: 0.011, scoop: 0.05 });
  // Collars: his left side over his right, with a line of the white under-robe inside.
  for (const [s, off] of [[-1, 0.0245], [1, 0.029]] as const) for (const [stuff, inn, out, up] of [[white, 0.006, 0.0, 0.0], [edge, 0.0, 0.034, 0.0022]] as const) {
    const line = (x: number, h: number) => (h - (y.neck - 0.235)) * 0.36 + 0.004 - x * s; // slanting from the side of the neck to the other hip
    cutOut(k, "collar-band", { neck: 0.03, armhole: -0.06, bottom: y.belt }, stuff, off + up, [(_x, _h, z) => z - front + 0.02, (x, h) => (stuff === white ? line(x, h) + 0.008 : -line(x, h)), (x, h) => (stuff === white ? inn - line(x, h) : line(x, h) + out)], 0.003, 14);
  }
  k.wear("nape-band", { neck: 0.03, bottom: y.neck - 0.028, armhole: -0.07, also: (_i, _x, _h, z) => front - z + 0.03 }, edge, { off: 0.022, smooth: 10, hem: 0.004, see: true });
  if (tied) {
    // The tasuki cord: crossed on the back, straight in front of each shoulder.
    const across = (x: number, h: number, s: number) => (h - (y.neck - 0.17)) * 0.6 - s * x * 0.8, out = Math.abs(k.body.at("upper.L").x) * 0.78, cut = { neck: 0.02, armhole: -0.012, bottom: y.armpit - 0.08 };
    for (const s of [-1, 1]) {
      cutOut(k, "tasuki-back", cut, white, s > 0 ? 0.036 : 0.039, [(_x, _h, z) => front - z, (x, h) => 0.011 - across(x, h, s), (x, h) => 0.011 + across(x, h, s)], 0.004, 12);
      cutOut(k, "tasuki-front", cut, white, 0.036, [(_x, _h, z) => z - front, (x) => x * s - out + 0.011, (x) => out + 0.011 - x * s], 0.004, 12);
    }
  }
  // Each leg is a wide pleated tube; between the legs the cloth is kept close so the two don't fight.
  k.under = y.belt + 0.02;
  k.wear("hakama-inner", { parts: ["torso", "legs"], top: y.belt - 0.06, leg: 0.3, also: (_i, x) => 0.075 - Math.abs(x) }, wide, { off: 0.008, smooth: 4, see: true });
  const p = k.t, knee = { R: k.body.at("shin.R"), L: k.body.at("shin.L") };
  k.wear("hakama", { parts: ["torso", "legs"], top: y.belt + 0.075, leg: L.leg - 0.035 }, wide, { smooth: 26, hem: 0.006, off: (i, x, h, z) => {
    const s = x > 0 ? "L" : "R", t = p.leg[s][i] > 0.4 ? along[s][i] : 0, axis = knee[s], a = Math.atan2(x - axis.x, z - axis.z), inner = Math.max(0, -Math.sin(a) * (s === "L" ? 1 : -1));
    const open = smooth(t, -0.02, L.thigh) * (1 - 0.72 * inner) * 0.082 + 0.03 * smooth(t, L.thigh, L.leg) * (1 - inner), pleat = Math.cos(a * 9) * 0.011 * smooth(h, y.belt + 0.03, y.belt - 0.2) * (1 - inner);
    return 0.021 + open + pleat;
  } });
  // Front ties and the stiff board at the small of the back.
  k.band("hakama-tie", wide, { bottom: y.belt + 0.02, top: y.belt + 0.075, off: 0.031, hem: 0.005, hold: k.bone("hips"), rows: 4, wave: (a, v) => 0.002 * Math.sin(v * 9 + a * 2) });
  const b = onTrunk(k, y.belt + 0.1, PI, 0.036);
  k.stud("spine", new THREE.BoxGeometry(0.17, 0.085, 0.006), wide, b.x, b.y, b.z, [-0.08, 0, 0]);
  return 0.034;
}

/** Bedouin headcloth held by a doubled cord, falling over the shoulders and back. */
export function keffiyeh(k: Kit, color: string, cord: string) {
  const { h, head, wide, deep } = size(k, 0.015), stuff = M.cloth(color, "linen", true), rope = M.cloth(cord, "silk", true), y = k.t.y;
  k.add("keffiyeh", bowl(k, { pad: 0.015, down: PI / 2 - 0.05 }), stuff);
  k.add("keffiyeh-fall", k.ring(110, 26, 0.86, PI * 2 - 0.86, (v, a) => {
    const side = Math.abs(Math.sin(a)), back = smooth(-Math.cos(a), -0.2, 1), long = h.browY + 0.02 - (y.neck - 0.17 - 0.12 * back), drop = v * long, low = smooth(drop, h.browY - h.chinY - 0.02, long);
    const fold = (0.004 + 0.012 * v) * Math.sin(a * 13 + Math.sin(a * 4) * 1.6) * smooth(v, 0.05, 0.4);
    return [wide + 0.002 + 0.012 * v + (0.05 + 0.055 * side) * low + fold, h.browY + 0.02 - drop, deep + 0.002 + 0.012 * v + (0.035 + 0.05 * back) * low + fold, h.midZ - 0.026 * v];
  }, (_u, v) => [[k.t.bone("head"), 1 - smooth(v, 0.3, 0.85)], [k.t.bone("neck"), smooth(v, 0.3, 0.6) * (1 - smooth(v, 0.6, 1))], [k.t.bone("chest"), 1 - (1 - smooth(v, 0.3, 0.85)) - smooth(v, 0.3, 0.6) * (1 - smooth(v, 0.6, 1))]].filter((q) => q[1] > 0) as [number, number][], stuff.size).hem(0.003), stuff);
  // The band over the brow, then the two turns of the agal.
  k.add("keffiyeh-band", k.ring(80, 4, -0.98, 0.98, (v) => [wide + 0.0015, h.browY + 0.045 - v * 0.032, deep + 0.0015, h.midZ], head, 0.32).hem(0.002), stuff);
  for (const [i, lift] of [0.042, 0.06].entries()) k.add("agal", k.ring(96, 10, -PI, PI, (v, a) => {
    const f = v * PI * 2, r = 0.0095 * (1 + 0.1 * Math.sin(a * 30 + f)), s = i ? 0.87 : 0.935;
    return [wide * s + 0.006 + Math.cos(f) * r, h.browY + lift - 0.008 * Math.cos(a) * -1 - Math.sin(f) * r, deep * s + 0.006 + Math.cos(f) * r, h.midZ];
  }, head, 0.2), rope);
}

/** A white cloth tied round the brow, its ends falling behind. */
export function hachimaki(k: Kit, color: string) {
  const { h, head, wide, deep } = size(k, 0.008), stuff = M.cloth(color, "linen", true), at = h.browY + 0.047;
  k.add("hachimaki", k.ring(80, 5, -PI, PI, (v, a) => {
    const out = 0.002 + 0.003 * Math.sin(v * PI * 2.5);
    return [wide + out, at - v * 0.032 - 0.014 * (0.5 - 0.5 * Math.cos(a)), deep + out, h.midZ];
  }, head, 0.3).hem(0.003), stuff);
  const z = h.midZ - deep - 0.006, low = at - 0.03;
  k.stud("head", new THREE.SphereGeometry(0.014, 12, 8).scale(1.3, 0.85, 0.8), stuff, 0, low, z);
  for (const [s, len] of [[-1, 0.2], [1, 0.16]]) k.add("hachimaki-tail", k.sheet(4, 10, (u, v) => [s * (0.008 + v * 0.045) + (u - 0.5) * 0.026, low - v * len, z - 0.008 - Math.sin(v * PI) * 0.03 - v * 0.03], (_u, v) => [[k.t.bone("head"), 1 - v * 0.6], [k.t.bone("neck"), v * 0.6]]).hem(0.002), stuff);
}

/** The tall silk hat. */
export function stovepipe(k: Kit, color: string, band: string) {
  const silk = M.cloth(color, "silk", true), pad = 0.015, { wide, deep, brow, z, head, h } = size(k, pad), tall = h.top + 0.115 - brow;
  silk.mat.roughness = 0.42;
  const wall = (v: number): [number, number, number, number] => {
    const s = 1 - 0.05 * Math.sin(v * PI) + 0.015 * v;
    return [wide * s, brow - 0.004 + tall * v, deep * s, z - 0.018 * v];
  };
  k.add("hat", k.ring(88, 16, PI, -PI, (v) => wall(v), head, 0.32), silk);
  k.add("hat-top", k.ring(72, 7, PI, -PI, (v) => {
    const [x, y, d, c] = wall(1);
    return [x * (1 - v), y + 0.004 * Math.sin(v * PI), d * (1 - v), c];
  }, head, 0.32), silk);
  brim(k, silk, pad, brow, (v) => v * 0.05, (v, a) => v * v * (0.024 * Math.abs(Math.sin(a)) ** 1.5 - 0.004));
  k.add("hat-band", k.ring(88, 4, -PI, PI, (v) => {
    const [x, y, d, c] = wall(0.2 * (1 - v) + 0.01);
    return [x + 0.0035, y, d + 0.0035, c];
  }, head, 0.32).hem(0.003), M.cloth(band, "silk", true));
}

/** Pince-nez: two small round lenses and a spring that grips the nose. */
export function spectacles(k: Kit, metal: string) {
  const frame = M.metal(metal, 0.9), h = k.headSize, glass = new THREE.MeshPhysicalMaterial({ color: "#eaf2f4", transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, depthWrite: false });
  const eye = k.body.at("eye.L"), x = Math.abs(eye.x), z = h.eyeZ + 0.013, y = h.eyeY - 0.003;
  for (const s of [-1, 1]) {
    k.stud("head", new THREE.TorusGeometry(0.0205, 0.0013, 8, 40).scale(1.06, 0.92, 1), frame, s * x, y, z, [0, s * 0.12, 0]);
    k.stud("head", new THREE.CircleGeometry(0.0203, 32).scale(1.06, 0.92, 1), glass, s * x, y, z, [0, s * 0.12, 0]).castShadow = false;
  }
  k.stud("head", new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-x + 0.021, y + 0.004, z), new THREE.Vector3(0, y + 0.017, z + 0.007), new THREE.Vector3(x - 0.021, y + 0.004, z)), 20, 0.0013, 6), frame, 0, 0, 0);
}

/** A five-pointed star, `r` metres across the points. */
const star = (r: number) => {
  const s = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i * PI) / 5) * r * (i % 2 ? 0.45 : 1), Math.cos((i * PI) / 5) * r * (i % 2 ? 0.45 : 1))));
  return new THREE.ExtrudeGeometry(s, { depth: 0.0015, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1 });
};
/** A lawman's badge on his left breast. */
export function starBadge(k: Kit, metal: string) {
  const p = onTrunk(k, k.t.y.neck - 0.19, 0.72, 0.034), m = M.metal(metal, 0.9);
  k.stud("chest", star(0.024), m, p.x, p.y, p.z, [-0.1, 0.72, 0]);
  k.stud("chest", new THREE.TorusGeometry(0.0255, 0.002, 6, 36), m, p.x, p.y, p.z, [-0.1, 0.72, 0]);
}
/** The star Annie Oakley pinned to the front of her hat. */
export function hatStar(k: Kit, metal: string) {
  const { deep, brow, z } = size(k, 0.016);
  k.stud("head", star(0.022), M.metal(metal, 0.9), 0, brow + 0.058, z + deep + 0.001, [-0.12, 0, 0]);
}
