/** Clothes and armour of the second dozen world fighters. Same rules as worldwear.ts; outfit.ts decides who wears what. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as A from "./armour";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Hold } from "./surface";
import { eachSide } from "./tailor";
import { cutOut, onTrunk } from "./uniforms";
import { cluster, frontAt, strapOver } from "./worldwear";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

// ── Benin ──

/** Wrapped cloth knotted on the left hip, with woven borders and a brass ornament over the knot. */
export function wrapper(k: Kit, color: string, trim: string) {
  const y = k.t.y, knee = y.belt - y.knee, cloth = M.cloth(color, "linen", true), band = M.cloth(trim, "silk", true), black = M.cloth("#1d1512", "linen", true), long = knee * 0.93;
  const shape = { top: y.belt + 0.012, off: 0.016, flare: 0.045, pleats: 11, depth: 0.008, cols: 110, rows: 14, hem: 0.005 };
  k.hang("wrapper", cloth, { ...shape, bottom: y.belt - long });
  // Borders repeat the same skirt a hair further out, cut to a strip.
  const strip = (a: number, b: number, stuff: M.Stuff, out: number) => {
    const s = k.t.skirt({ ...shape, hem: undefined, bottom: y.belt - long, off: shape.off + out, tile: stuff.size });
    k.add("wrapper-border", s.clip(Array.from({ length: s.count }, (_, i) => Math.min(s.pos[i * 3 + 1] - (y.belt - long + a), y.belt - long + b - s.pos[i * 3 + 1]))).hem(0.002), stuff);
  };
  strip(0, 0.05, black, 0.003);
  strip(0.012, 0.036, band, 0.0055);
  strip(0.075, 0.085, band, 0.003);
  // Second, shorter cloth lapped over the front.
  const lap = { top: y.belt + 0.008, bottom: y.belt - long * 0.62, from: -0.55, to: 1.65, cols: 44, rows: 14, off: 0.03, flare: 0.045, pleats: 11, depth: 0.007 };
  k.hang("overwrap", cloth, { ...lap, hem: 0.005 });
  const edge = k.t.skirt({ ...lap, off: lap.off + 0.0035, tile: band.size });
  k.add("overwrap-border", edge.clip(Array.from({ length: edge.count }, (_, i) => Math.min(edge.pos[i * 3 + 1] - lap.bottom - 0.012, lap.bottom + 0.036 - edge.pos[i * 3 + 1]))).hem(0.002), band);
  // Ends of the cloth standing up from the knot.
  const p = onTrunk(k, y.belt - 0.015, 1.35, 0.052);
  for (const [s, tall] of [[-1, 0.13], [1, 0.09]]) k.add("wrapper-end", k.sheet(5, 8, (u, v) => [p.x + 0.012 + v * 0.035, p.y - 0.01 + v * tall, p.z + s * (0.012 + v * 0.026) + (u - 0.5) * (0.02 + v * 0.06)], k.bone("hips"), 0.15), cloth);
  k.stud("hips", new THREE.SphereGeometry(0.03, 20, 12).scale(0.95, 1.25, 0.42), M.metal(trim, 0.85), p.x, p.y - 0.035, p.z, [0, 1.35, 0]);
  for (let i = 0; i < 6; i++) k.stud("hips", new THREE.CapsuleGeometry(0.0045, 0.03, 4, 8), M.metal(trim, 0.85), p.x, p.y - 0.085, p.z - 0.024 + i * 0.0095);
}

/** Coat of leopard skin over quilting, edged in red cloth, with the square bronze bell of a Benin officer. */
export function leopardCoat(k: Kit, edge: string, metal: string) {
  const y = k.t.y, pelt = M.fur("#c79a56", "leopard", true), red = M.cloth(edge, "wool"), cut = { neck: -0.045, scoop: 0.03, sleeve: 0.05, bottom: y.belt - 0.04 };
  k.wear("quilting", { neck: -0.055, scoop: 0.035, sleeve: 0.075, bottom: y.belt - 0.04 }, M.quilted("#b9a57c", true), { off: 0.014, smooth: 12, hem: 0.006 });
  k.wear("leopard", cut, pelt, { off: 0.022, smooth: 16, hem: 0.008 });
  k.add("leopard-edge", k.t.shell(cut, { off: 0.024, smooth: 16 }).piping(0.0062), red);
  k.hang("leopard-skirt", pelt, { top: y.belt, bottom: y.belt - 0.15, off: 0.041, flare: 0.03, pleats: 7, depth: 0.005, cols: 84, rows: 8, hem: 0.007 });
  const front = frontAt(k), brass = M.metal(metal, 0.82), h = y.armpit - 0.05, z = front(0, h) + 0.05;
  const bell = new THREE.CylinderGeometry(0.02, 0.034, 0.075, 4, 3).rotateY(PI / 4).scale(1.1, 1, 0.75);
  k.stud("chest", bell, brass, 0, h, z);
  for (const b of [-0.034, 0.004]) k.stud("chest", new THREE.CylinderGeometry(0.0335 - (b > 0 ? 0.008 : 0), 0.036 - (b > 0 ? 0.008 : 0), 0.006, 4).rotateY(PI / 4).scale(1.1, 1, 0.77), brass, 0, h + b, z);
  k.stud("chest", new THREE.TorusGeometry(0.012, 0.003, 7, 18), brass, 0, h + 0.046, z - 0.004);
  const cord = M.leather("#4a1c14");
  for (const s of [-1, 1]) strapOver(k, front, cord, 0.009, 0.027, [s * 0.006, h + 0.05], [s * 0.088, y.neck - 0.045]);
}

// ── Andes ──

/** Red pointed yoke woven into the neck of the chessboard tunic, and a gold disc on the chest. */
export function yoke(k: Kit, color: string, metal: string) {
  const y = k.t.y;
  cutOut(k, "yoke", { neck: 0.006, scoop: 0.015, sleeve: 0.05, bottom: y.belt }, M.cloth(color, "wool"), 0.0195, [(x, h) => (0.235 - (y.neck - h) - Math.abs(x) * 1.15) * 0.65], 0.004);
  const gold = M.metal(metal, 0.93), front = frontAt(k), h = y.armpit - 0.075, z = front(0, h) + 0.026;
  k.stud("chest", new THREE.CylinderGeometry(0.041, 0.043, 0.004, 40).rotateX(PI / 2), gold, 0, h, z, [-0.1, 0, 0]);
  k.stud("chest", new THREE.SphereGeometry(0.019, 22, 10, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.45), gold, 0, h, z + 0.002, [-0.1, 0, 0]);
  const dots = cluster(k, "chest", gold);
  for (let i = 0; i < 14; i++) dots.put(new THREE.SphereGeometry(0.0036, 8, 6), Math.sin((i / 14) * PI * 2) * 0.031, h + Math.cos((i / 14) * PI * 2) * 0.031, z + 0.003 - Math.cos((i / 14) * PI * 2) * 0.003);
  dots.done();
  for (const s of [-1, 1]) strapOver(k, front, M.leather("#2a1d14"), 0.006, 0.0215, [s * 0.012, h + 0.038], [s * 0.07, y.neck - 0.012]);
}

/** Woollen fringes tied under the knees and round the ankles. */
export function fringes(k: Kit, color: string) {
  const L = k.t.length;
  eachSide((s) => {
    const leg = s === "R" ? ("legR" as const) : ("legL" as const);
    for (const [from, long] of [[L.thigh + 0.06, 0.03], [L.leg - 0.085, 0.022]]) k.fur("fringe", k.t.pattern({ parts: [leg], legFrom: from, leg: from + 0.052 }), color, { length: long, layers: 9, off: 0.004, droop: 1.7, smooth: 4, coarse: 1.3 });
  });
}

// ── Landsknecht ──

/** Puffed cloth cut into ribbons over a lining, between `from` and `to` along part of a limb. */
function panes(k: Kit, part: "shoulder" | "forearm" | "thigh", o: { from: number; to: number; puff: number; base: number; count: number; color: string; other: string; bones: (s: string) => Hold }) {
  const swell = (v: number) => o.base + o.puff * Math.sin(Math.min(1, Math.max(0, v)) * PI) ** 0.6, lining = M.cloth(o.other, "silk", true), a = M.cloth(o.color, "wool", true);
  eachSide((s) => {
    const hold = o.bones(s);
    k.onLimb("puff", part, s, lining, { from: o.from, to: o.to, a0: -PI, a1: PI, cols: 40, rows: 14, off: (v, q) => swell(v) - 0.003 + 0.003 * Math.sin(q * o.count), hold, hem: 0.003 });
    for (let i = 0; i < o.count; i++) {
      const mid = -PI + ((i + 0.5) / o.count) * PI * 2, half = (PI / o.count) * 0.66;
      k.onLimb("pane", part, s, a, { from: o.from - 0.002, to: o.to + 0.002, a0: mid - half, a1: mid + half, cols: 4, rows: 14, off: (v, q) => swell(v) + 0.003 + 0.0035 * Math.cos(((q - mid) / half) * (PI / 2)), hold, hem: 0.003 });
    }
    for (const at of [o.from, o.to]) k.onLimb("pane-tie", part, s, a, { from: at - 0.007, to: at + 0.007, a0: -PI, a1: PI, cols: 32, rows: 2, off: () => o.base + 0.007, hold, hem: 0.004 });
  });
}

/** Slashed doublet with two puffs on each arm, under a plain steel breastplate with hooped skirts. */
export function slashedDoublet(k: Kit, color: string, trim: string, metal: string) {
  const y = k.t.y, { upper, arm } = k.t.length, steel = M.metal(metal, 0.84, true), hold = k.bone("chest");
  k.wear("doublet", { neck: 0.03, sleeve: arm - 0.012, bottom: y.belt - 0.06 }, M.cloth(color, "wool"), { off: 0.009, smooth: 10, hem: 0.005 });
  k.wear("shirt-frill", { neck: 0.05, bottom: y.neck + 0.006, armhole: -0.1 }, M.cloth("#e8e0cf", "linen"), { off: (_i, x, _h, z) => 0.013 + 0.004 * Math.sin(Math.atan2(x, z - k.body.at("neck").z) * 26), smooth: 8, hem: 0.004, see: true });
  panes(k, "shoulder", { from: 0.03, to: upper - 0.035, puff: 0.042, base: 0.012, count: 11, color, other: trim, bones: (s) => [[k.t.bone(`upper.${s}`), 0.85], [k.t.bone(`shoulder.${s}`), 0.15]] });
  panes(k, "forearm", { from: 0.055, to: arm - upper - 0.06, puff: 0.018, base: 0.0115, count: 9, color, other: trim, bones: (s) => k.bone(`twist.${s}`) });
  // Breastplate, a little full over the belly, and a backplate.
  const cut = { neck: -0.035, scoop: 0.035, armhole: -0.03, bottom: y.belt - 0.002 };
  const off = (_i: number, x: number, h: number, z: number) => 0.025 + 0.016 * Math.exp(-(((h - y.belt - 0.13) / 0.12) ** 2)) * smooth(z, k.body.at("chest").z + 0.03, k.body.at("chest").z + 0.1) * Math.exp(-((x / 0.12) ** 2));
  k.wear("breastplate", cut, steel, { off, smooth: 34, hold, hem: 0.006 });
  k.add("breastplate-rim", k.t.shell(cut, { off, smooth: 34, hold }).piping(0.0062), steel);
  // Hoops over the hips.
  for (let i = 0; i < 4; i++) k.band("fauld", steel, { bottom: y.belt - 0.038 - i * 0.03, top: y.belt + 0.004 - i * 0.03, off: 0.033 + i * 0.007, lip: 0.007, hold: k.bone("hips"), hem: 0.004, tucked: i > 0 });
}

/** Slashed breeches to the knee over tight hose, one leg in each colour. */
export function hose(k: Kit, color: string, trim: string) {
  const L = k.t.length;
  k.wear("hose", { parts: ["torso", "legs"], top: k.t.y.belt + 0.03, leg: L.leg - 0.008 }, M.cloth(color, "wool"), { off: (i) => 0.0065 + (k.t.along.leg.L[i] + k.t.along.leg.R[i] < 0.02 ? 0.004 : 0), smooth: 12, hem: 0.003 });
  k.wear("hose-left", { parts: ["legL"], legFrom: L.thigh + 0.03, leg: L.leg - 0.008 }, M.striped(color, trim), { off: 0.0088, smooth: 12, hem: 0.003, see: true, tile: 0.2 });
  panes(k, "thigh", { from: 0.12, to: L.thigh - 0.015, puff: 0.03, base: 0.016, count: 13, color, other: trim, bones: (s) => k.bone(`thigh.${s}`) });
  const tie = M.cloth(trim, "silk", true);
  eachSide((s, sign) => {
    k.onLimb("garter", "shin", s, tie, { from: 0.052, to: 0.074, a0: -PI, a1: PI, cols: 40, rows: 3, off: (v) => 0.013 + 0.003 * Math.sin(v * PI), hold: k.bone(`shin.${s}`), hem: 0.004 });
    const p = k.t.limb("shin", s).point(0.063, 1.2, 0.02);
    for (const w of [-1, 1]) k.stud(`shin.${s}`, new THREE.SphereGeometry(0.018, 12, 8).scale(0.45, 0.62, 1.15), tie, p[0] + sign * 0.004, p[1] - 0.004, p[2] + w * 0.017, [w * 0.35, 0, 0]);
  });
}

// ── Shinobi ──

/** Jacket front lapped left over right, with its collar band and a carrying cord. */
export function wrapFront(k: Kit, band: string) {
  const y = k.t.y, stuff = M.cloth(band, "linen", true), front = k.body.at("chest").z, cut = { neck: 0.01, armhole: -0.05, bottom: y.belt - 0.02 };
  for (const s of [-1, 1]) {
    // From the side of the neck, across the breastbone, to the other side of the belt.
    const line = (x: number, h: number) => (x * s - 0.075) * 0.88 + (y.neck - h) * 0.42;
    cutOut(k, "collar-band", cut, stuff, s > 0 ? 0.0205 : 0.0175, [(x, h) => line(x, h) + 0.0, (x, h) => 0.042 - line(x, h), (_x, _h, z) => z - front], 0.004);
  }
  k.wear("collar-back", { neck: 0.03, bottom: y.neck - 0.018, armhole: -0.085, also: (_i, _x, _h, z) => front + 0.045 - z }, stuff, { off: 0.0175, smooth: 10, hem: 0.004, see: true });
  // Coil of rope with a hook on the hip, for climbing.
  const p = onTrunk(k, y.belt - 0.075, -1.3, 0.052), cord = M.plain("#8a7650", 0.9);
  for (let i = 0; i < 5; i++) k.stud("hips", new THREE.TorusGeometry(0.052 + 0.003 * Math.sin(i * 2), 0.0048, 7, 34).scale(0.85, 1.15, 1), cord, p.x - i * 0.0055, p.y, p.z, [0.1 * Math.sin(i * 3), PI / 2, 0]);
}

// ── Hussar ──

/** Feathers set along a curved wooden frame that rises from the backplate and bends forward over the head. */
function wing(k: Kit, sign: number, trim: string) {
  const y = k.t.y, back = onTrunk(k, y.chest, PI, 0.055).z, top = k.headSize.top;
  const line = new THREE.CatmullRomCurve3([[y.belt + 0.06, back], [y.chest, back - 0.035], [y.neck, back - 0.075], [top - 0.02, back - 0.09], [top + 0.2, back - 0.045], [top + 0.31, back + 0.05]].map(([h, z], i) => new THREE.Vector3(sign * (0.082 + i * 0.012), h, z)));
  const group = new THREE.Group(), put = (g: THREE.BufferGeometry, m: THREE.Material | M.Stuff) => {
    if (!g.attributes.color) g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4));
    const mesh = new THREE.Mesh(g, "mat" in m ? m.mat : m);
    mesh.castShadow = true;
    group.add(mesh);
  };
  put(new THREE.TubeGeometry(line, 50, 0.0115, 9), M.cloth("#7f1d1a", "silk"));
  const brass = M.metal(trim, 0.88), studs: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= 14; i++) {
    const p = line.getPointAt(i / 14);
    studs.push(new THREE.TorusGeometry(0.0125, 0.0022, 6, 16).lookAt(line.getTangentAt(i / 14)).translate(p.x, p.y, p.z));
  }
  put(mergeGeometries(studs), brass);
  const white: THREE.BufferGeometry[] = [], n = 26;
  for (let i = 0; i < n; i++) {
    const v = 0.24 + (i / (n - 1)) * 0.76, p = line.getPointAt(v), t = line.getTangentAt(v), out = new THREE.Vector3(0, t.z, -t.y).multiplyScalar(t.y > 0 || t.z > 0 ? 1 : -1);
    // Away from the head: behind him low down, up and back at the tip.
    const dir = out.multiplyScalar(out.z > 0 && v < 0.8 ? -1 : 1).addScaledVector(t, 0.45).normalize(), long = 0.2 + 0.035 * Math.sin(v * PI) + 0.012 * Math.sin(i * 5), rows = 9, pos: number[] = [], uv: number[] = [], col: number[] = [], tri: number[] = [];
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(1, 0, 0)).normalize();
    for (let r = 0; r <= rows; r++) {
      const q = r / rows, w = 0.0245 * Math.min(1, 0.22 + q * 2.6) * Math.sqrt(Math.max(0.03, 1 - q ** 4)), dark = q > 0.78 ? 0.16 : 1;
      for (const c of [-1, 0, 1]) {
        pos.push(p.x + sign * (0.01 * q * q + (i % 2) * 0.003 + (c ? -0.004 : 0)), p.y + dir.y * long * q + side.y * w * c - 0.02 * q * q, p.z + dir.z * long * q + side.z * w * c);
        uv.push((c + 1) * 0.06 + i * 0.13, q * 0.7);
        col.push(dark, dark, dark, 1);
      }
      if (r < rows) for (const c of [0, 1]) {
        const a = r * 3 + c;
        tri.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    g.setIndex(tri);
    g.computeVertexNormals();
    white.push(g);
  }
  const feather = M.fur("#e9e4d8", "none", true);
  feather.mat.vertexColors = true;
  put(mergeGeometries(white), feather);
  k.fix("chest", group);
}

/** Polished half-armour: mail sleeves, breastplate over sliding hoops, shoulder plates, a leopard skin and wings. */
export function hussarPlate(k: Kit, metal: string, trim: string) {
  const y = k.t.y, steel = M.metal(metal, 0.92, true), brass = M.metal(trim, 0.9), chest = k.bone("chest"), both: Hold = [[k.t.bone("chest"), 0.5], [k.t.bone("spine"), 0.5]];
  A.mailShirt(k, "#969ca2", { sleeve: k.t.length.upper + 0.03, drop: 0.17, off: 0.012 });
  // Five hoops at the waist, each edged in brass, sliding under the breastplate.
  const low = y.belt - 0.004, mid = y.belt + 0.155, h = (mid - low) / 5;
  for (let i = 0; i < 5; i++) {
    k.band("lame", steel, { bottom: low + i * h, top: low + (i + 1.25) * h, off: 0.025, lip: 0.005, hold: both, hem: 0.004, tucked: true });
    k.band("lame-edge", brass, { bottom: low + i * h, top: low + i * h + 0.0055, off: 0.0315, hold: both, hem: 0.002, rows: 1 });
  }
  k.covers.push(k.t.pattern({ bottom: low, top: mid + 0.02, armhole: -0.03 }));
  const cut = { neck: -0.022, scoop: 0.025, armhole: -0.024, bottom: mid - 0.012 }, off = (_i: number, x: number, _h: number, z: number) => 0.0315 + 0.012 * Math.exp(-((x / 0.022) ** 2)) * smooth(z, k.body.at("chest").z + 0.05, k.body.at("chest").z + 0.1);
  k.wear("breastplate", cut, steel, { off, smooth: 34, hold: chest, hem: 0.006 });
  k.add("breastplate-rim", k.t.shell(cut, { off, smooth: 34, hold: chest }).piping(0.0055), brass);
  // Shoulder plates, tucked under one another towards the arm.
  eachSide((s) => {
    const cap: Hold = [[k.t.bone(`shoulder.${s}`), 0.72], [k.t.bone("chest"), 0.28]];
    for (let i = 4; i >= 0; i--) k.onLimb("pauldron", "shoulder", s, i % 2 ? brass : steel, { from: -0.05 + i * 0.034, to: -0.05 + i * 0.034 + (i % 2 ? 0.037 : 0.045), a0: -1.5 + i * 0.06, a1: 1.5 - i * 0.06, off: (v, a) => 0.036 - i * 0.0012 + 0.004 * v - 0.004 * Math.abs(a / 1.5) ** 3, cols: 32, rows: 4, hold: cap, hem: 0.004, tucked: i > 0 });
  });
  // Gilt cross on the left breast and a sun on the right, as on many surviving breastplates.
  const front = frontAt(k), hh = y.armpit + 0.02;
  for (const s of [-1, 1]) {
    const x = s * 0.068, z = front(x, hh) + 0.0395;
    k.stud("chest", new THREE.CylinderGeometry(0.021, 0.023, 0.004, 28).rotateX(PI / 2), brass, x, hh, z, [-0.12, s * 0.28, 0]);
    if (s > 0) for (const [w, t] of [[0.007, 0.03], [0.024, 0.007]]) k.stud("chest", new THREE.BoxGeometry(w, t, 0.005), steel, x + 0.001, hh + 0.001, z + 0.003, [-0.12, 0.28, 0]);
    else k.stud("chest", new THREE.SphereGeometry(0.009, 14, 8).scale(1, 1, 0.5), steel, x, hh, z + 0.002);
  }
  // Leopard skin slung from the left shoulder.
  const pelt = M.fur("#c79a56", "leopard", true), across = (x: number, hy: number) => (hy - y.chest) * 0.62 - x * 0.785;
  cutOut(k, "pelt-sling", { neck: -0.004, armhole: 0.02, bottom: y.belt - 0.02 }, pelt, 0.0475, [(x, hy) => 0.072 + 0.008 * Math.sin(hy * 50) - across(x, hy), (x, hy) => across(x, hy) + 0.05 + 0.008 * Math.sin(hy * 43 + 1)], 0.007);
  k.stud("chest", new THREE.CylinderGeometry(0.017, 0.019, 0.007, 22).rotateX(PI / 2), brass, 0.098, y.neck - 0.065, front(0.098, y.neck - 0.065) + 0.062, [-0.45, 0.2, 0]);
  eachSide((_s, sign) => wing(k, sign, trim));
}

// ── Mohawk ──

/** Silver crescent at the throat, two trade brooches, and a collar of white and purple shell beads. */
export function gorget(k: Kit, metal: string, color: string) {
  const y = k.t.y, silver = M.metal(metal, 0.94, true), front = frontAt(k), o = k.body.at("neck"), pale = cluster(k, "neck", M.plain(color, 0.35)), purple = cluster(k, "neck", M.plain("#43285a", 0.35));
  for (let r = 0; r < 4; r++) for (let i = 0; i < 46; i++) {
    const a = ((i + (r % 2) * 0.5) / 46) * PI * 2, q = 0.082 - r * 0.003;
    ((Math.floor(i / 4) + r) % 3 ? pale : purple).put(new THREE.CapsuleGeometry(0.0036, 0.004, 3, 6), Math.sin(a) * q, y.neck + 0.012 + r * 0.009 - 0.026 * Math.cos(a), o.z + 0.011 + Math.cos(a) * q);
  }
  pale.done();
  purple.done();
  k.add("gorget", k.sheet(28, 5, (u, v) => {
    const a = (u - 0.5) * 2.5, c = Math.cos(a * 0.9), r = 0.05 + v * (0.004 + 0.034 * Math.max(0, c)), x = Math.sin(a) * r * 1.08, h = y.neck - 0.045 - Math.cos(a) * r;
    return [x, h, front(x, h) + 0.0095];
  }, k.bone("chest"), 0.14, 0.35).hem(0.0025), silver);
  for (const s of [-1, 1]) strapOver(k, front, M.leather("#3a2114"), 0.005, 0.006, [s * 0.05, y.neck - 0.062], [s * 0.07, y.neck + 0.012]);
  for (const [x, h] of [[-0.085, 0.03], [0.09, 0.012], [0.05, -0.03]]) k.stud("chest", new THREE.TorusGeometry(0.0125, 0.0034, 7, 24).scale(1, 1, 0.5), silver, x, y.armpit + h, front(x, y.armpit + h) + 0.004, [-0.05, x * 4, 0]);
}

// ── Highlands ──

/** Belted plaid: pleated below the belt, the rest drawn over the left shoulder and pinned. Pouch in front. */
export function plaid(k: Kit, color: string, trim: string, metal: string) {
  const y = k.t.y, tartan = M.checked(color, trim, true), knee = y.belt - y.knee, hide = M.leather("#4a2c1a"), brass = M.metal(metal, 0.82);
  k.hang("kilt", tartan, { top: y.belt + 0.012, bottom: y.belt - knee * 0.97, off: 0.03, flare: 0.05, pleats: 27, depth: 0.0085, cols: 190, rows: 14, hem: 0.006 });
  k.hang("kilt-apron", tartan, { top: y.belt + 0.01, bottom: y.belt - knee * 0.985, from: -0.75, to: 0.75, cols: 24, rows: 14, off: 0.045, flare: 0.05, hem: 0.006 });
  // Cloth bunched over the belt behind and at the sides.
  k.hang("plaid-bunch", tartan, { top: y.belt + 0.045, bottom: y.belt - 0.14, from: 0.95, to: PI * 2 - 1.25, cols: 80, rows: 10, off: 0.052, flare: 0.045, pleats: 19, depth: 0.012, hem: 0.006 });
  const across = (x: number, h: number) => (h - y.chest - 0.01) * 0.6 - x * 0.8, off = (_i: number, x: number, h: number) => 0.051 + 0.0065 * Math.sin(across(x, h) * 118);
  const s = k.t.shellOf(k.t.pattern({ neck: 0.002, armhole: 0.03, bottom: y.belt + 0.055 }), { off, smooth: 16, tile: tartan.size, folds: (x, h) => 0.004 * Math.sin(across(x, h) * 240) });
  for (const e of [(x: number, h: number) => 0.078 - across(x, h), (x: number, h: number) => across(x, h) + 0.055]) s.clip(Array.from({ length: s.count }, (_, i) => e(s.pos[i * 3], s.pos[i * 3 + 1])));
  k.add("plaid-sash", s.hem(0.007), tartan);
  // The loose end falling behind the left shoulder.
  const line = Array.from({ length: 15 }, (_, i) => onTrunk(k, y.neck - 0.055 - i * 0.035, PI - 0.55, 0.06));
  k.add("plaid-fall", k.sheet(20, 14, (u, v) => {
    const p = line[Math.round(v * 14)], w = (u - 0.5) * (0.13 + 0.1 * v);
    return [Math.max(0.0, p.x) + 0.012 + w, p.y, Math.min(p.z, -0.02) - 0.01 - 0.013 * Math.sin(u * 21) - 0.02 * Math.sin(v * PI * 0.7) + Math.max(0, w) * 0.35];
  }, (_u, v) => [[k.t.bone("chest"), 1 - v * 0.75], [k.t.bone("spine"), v * 0.75]], 0.5, tartan.size).hem(0.005), tartan);
  const front = frontAt(k), h = y.neck - 0.07, bx = 0.1;
  k.stud("chest", new THREE.TorusGeometry(0.0215, 0.0045, 8, 28), brass, bx, h, front(bx, h) + 0.07, [-0.5, 0.15, 0]);
  k.stud("chest", new THREE.CylinderGeometry(0.0025, 0.0025, 0.056, 8).rotateZ(PI / 2 - 0.5), brass, bx, h, front(bx, h) + 0.073, [-0.5, 0.15, 0]);
  // Sporran of deerskin with a brass clasp and tassels.
  const p = onTrunk(k, y.belt - 0.12, 0, 0.082);
  k.stud("hips", new THREE.SphereGeometry(0.075, 26, 16).scale(0.95, 1, 0.34), hide, p.x, p.y, p.z);
  k.stud("hips", new THREE.TorusGeometry(0.056, 0.0062, 8, 30, PI).scale(1.1, 0.72, 1), brass, p.x, p.y + 0.028, p.z + 0.015);
  for (const x of [-0.03, 0, 0.03]) k.stud("hips", new THREE.ConeGeometry(0.0095, 0.05, 9), M.fur("#5a3a22"), p.x + x, p.y - 0.035, p.z + 0.03, [-0.1, 0, 0]);
}

/** Knee stockings cut from checked cloth, tied with red garters. */
export function stockings(k: Kit, color: string, trim: string) {
  const L = k.t.length, tie = M.cloth(trim, "silk", true);
  k.wear("stockings", { parts: ["legs"], legFrom: L.thigh + 0.085, leg: L.leg - 0.008 }, M.checked("#d8cdb6", color), { off: 0.0058, smooth: 7, hem: 0.004, tile: 0.17 });
  eachSide((s, sign) => {
    k.onLimb("garter", "shin", s, tie, { from: 0.094, to: 0.115, a0: -PI, a1: PI, cols: 40, rows: 3, off: (v) => 0.0105 + 0.002 * Math.sin(v * PI), hold: k.bone(`shin.${s}`), hem: 0.003 });
    const p = k.t.limb("shin", s).point(0.105, 1.3, 0.014);
    for (const w of [-1, 1]) k.stud(`shin.${s}`, new THREE.BoxGeometry(0.004, 0.06, 0.016), tie, p[0] + sign * 0.003, p[1] - 0.03, p[2] + w * 0.012, [w * -0.2, 0, 0]);
  });
}
