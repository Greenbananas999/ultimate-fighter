/** Clothes and armour for more parts of the world. Same rules as clothes.ts and armour.ts; outfit.ts decides who wears what. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as C from "./clothes";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Hold } from "./surface";
import { eachSide } from "./tailor";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** How far forward the chest or belly reaches at a spot, so things can lie on it. */
export function frontAt(k: Kit): (x: number, h: number) => number {
  const p = k.t.smoothed(14), pts: [number, number, number][] = [], y = k.t.y;
  for (let i = 0; i < k.t.n; i++) if (k.t.arm.R[i] + k.t.arm.L[i] < 0.5 && p[i * 3 + 1] > y.belt - 0.1 && p[i * 3 + 1] < y.neck + 0.06 && p[i * 3 + 2] > k.body.at("chest").z) pts.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
  return (x, h) => {
    let sum = 0, all = 1e-6;
    for (const [a, b, z] of pts) {
      const w = Math.exp(-((a - x) ** 2 + (b - h) ** 2) / 0.0005);
      sum += w * z;
      all += w;
    }
    return sum / all;
  };
}

/** A flat strap lying on the front of the chest between two spots [x, height]. */
export function strapOver(k: Kit, front: (x: number, h: number) => number, stuff: M.Stuff, wide: number, off: number, a: [number, number], b: [number, number]) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len, flip = nx > 0 ? 1 : -1;
  stuff.mat.side = THREE.DoubleSide;
  k.add("strap", k.sheet(2, 20, (u, v) => {
    const w = (u - 0.5) * wide * flip, x = a[0] + (b[0] - a[0]) * v, h = a[1] + (b[1] - a[1]) * v;
    return [x + nx * w, h + ny * w, front(x, h) + off];
  }, k.bone("chest"), 0.1, stuff.size).hem(0.003), stuff);
}

/** Many small hard things on one bone, joined into one object so the graphics card has less to do. */
export function cluster(k: Kit, bone: string, material: THREE.Material | M.Stuff) {
  const all: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion();
  return {
    put(geo: THREE.BufferGeometry, x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0]) {
      all.push(geo.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1))));
    },
    done: () => void k.stud(bone, mergeGeometries(all), material, 0, 0, 0),
  };
}

/** Knight of the crusading orders: mail from wrist to thigh under a long linen coat with a cross. */
export function surcoat(k: Kit, metal: string, color: string, cross: string | null) {
  const y = k.t.y, coat = M.cloth(color, "linen", true), knee = y.belt - y.knee, cut = { neck: -0.02, scoop: 0.02, armhole: -0.012, bottom: y.belt - 0.09 };
  k.wear("mail", { neck: 0.03, sleeve: k.t.length.arm + 0.005, bottom: y.belt - 0.04 }, M.mail(metal, true), { off: 0.012, smooth: 6, hem: 0.004 });
  k.hang("mail-skirt", M.mail(metal, true), { top: y.belt, bottom: y.belt - knee * 0.3, off: 0.014, flare: 0.015, pleats: 9, depth: 0.004, cols: 84, rows: 12, hem: 0.004 });
  const off = (_i: number, x: number, h: number) => 0.027 + 0.006 * Math.exp(-(((h - y.belt - 0.06) / 0.05) ** 2)) + 0.003 * Math.max(0, C.wobble(x * 2.2 + h, 5));
  k.wear("surcoat", cut, coat, { off, smooth: 30, hem: 0.006 });
  if (cross) {
    const even = k.t.smoothed(30), mid = y.chest + 0.07, red = M.cloth(cross, "wool");
    for (const across of [true, false]) k.wear("emblem", { ...cut, neck: -0.05, armhole: -0.03, bottom: y.belt + 0.04, also: (i) => {
      const x = Math.abs(even[i * 3]), h = Math.abs(even[i * 3 + 1] - mid), front = even[i * 3 + 2] - k.body.at("chest").z - 0.03;
      // Arms that widen towards their ends.
      return Math.min(front, across ? Math.min(0.105 - x, 0.0145 + x * 0.13 - h) : Math.min(0.115 - h, 0.0145 + h * 0.13 - x));
    } }, red, { off: (i, x, h) => off(i, x, h) + (across ? 0.0024 : 0.0029), smooth: 30, hem: 0.002, see: true });
  }
  C.hem(k, coat, y.belt + 0.012, y.belt - knee * 1.06, { off: 0.04, flare: 0.085, pleats: 13, depth: 0.012 }, null);
  C.belt(k, "#2a1b12", { off: 0.05, at: -0.045, width: 0.034, buckle: "#b9bec3", lip: 0.01 });
}

/** Mail over the legs. It starts low on the thigh, where the coat above ends, so bent knees can't push it through the cloth. */
export function mailLegs(k: Kit, metal: string) {
  k.wear("mail-legs", { parts: ["legs"], legFrom: k.t.length.thigh * 0.62, leg: k.t.length.leg + 0.01 }, M.mail(metal), { off: 0.008, smooth: 5, hem: 0.004 });
  const strap = M.leather("#4a2f1c");
  eachSide((s) => k.onLimb("garter", "shin", s, strap, { from: 0.045, to: 0.063, a0: -PI, a1: PI, cols: 40, rows: 2, off: () => 0.0125, hold: k.bone(`shin.${s}`), hem: 0.005 }));
}

/**
 * Mail with plates set into it. `rows`: columns of small gilded plates over the belly and chest (Mamluk).
 * `mirrors`: four big polished plates strapped round the ribs (Indian char-aina, "four mirrors").
 */
export function mailAndPlates(k: Kit, metal: string, trim: string, kind: "rows" | "mirrors") {
  const y = k.t.y, knee = y.belt - y.knee, hold = k.bone("chest"), steel = M.metal(metal, 0.86), gold = M.metal(trim, 0.9), mail = M.mail("#969ca2", true);
  k.wear("mail", { neck: 0.018, scoop: 0.02, sleeve: k.t.length.upper + 0.06, bottom: y.belt - 0.04 }, mail, { off: 0.014, smooth: 9, hem: 0.004 });
  k.hang("mail-skirt", mail, { top: y.belt, bottom: y.belt - knee * 0.62, off: 0.031, flare: 0.04, pleats: 9, depth: 0.007, cols: 84, rows: 12, hem: 0.004 });
  const both: Hold = [[k.t.bone("chest"), 0.55], [k.t.bone("spine"), 0.45]], o = k.body.at("chest"), even = k.t.smoothed(26);
  if (kind === "rows") {
    const dark = M.plain("#2a2622", 0.7);
    const low = y.belt + 0.005, n = 5, step = (y.armpit + 0.055 - low) / n;
    for (let r = 0; r < n; r++) {
      const b = low + r * step;
      k.band("plate-row", steel, { bottom: b, top: b + step * 1.08, off: 0.0215, lip: 0.004, hold: r < 2 ? both : hold, hem: 0.004, tucked: r < n - 1, rows: 3 });
      // Gilded edge along each row, and a disc on every plate.
      k.band("plate-edge", gold, { bottom: b, top: b + 0.008, off: 0.027, hold: r < 2 ? both : hold, hem: 0.003, rows: 1 });
      const g = k.t.girth(b + step * 0.5), bone = r < 2 ? "spine" : "chest", discs = cluster(k, bone, gold), seams = cluster(k, bone, dark);
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * 0.36, q = g.r[((Math.round((a / (PI * 2)) * 72) % 72) + 72) % 72] + 0.0245;
        discs.put(new THREE.CylinderGeometry(0.0125, 0.0125, 0.003, 18).rotateX(PI / 2), Math.sin(a) * q, b + step * 0.52, g.cz + Math.cos(a) * q, [0, a, 0]);
      }
      // Seams between the plates.
      for (let i = 0; i < 10; i++) {
        const a = (i - 4.5) * 0.36, q = g.r[((Math.round((a / (PI * 2)) * 72) % 72) + 72) % 72] + 0.0245;
        seams.put(new THREE.BoxGeometry(0.003, step * 0.86, 0.003), Math.sin(a) * q, b + step * 0.5, g.cz + Math.cos(a) * q, [0, a, 0]);
      }
      discs.done();
      seams.done();
    }
    return;
  }
  // Four plates: chest, one under each arm, and the back.
  const angle = (i: number) => Math.atan2(even[i * 3], even[i * 3 + 2] - o.z), plate = (mid: number, wide: number, top: number, inset: number) => ({
    parts: ["torso" as const], bottom: y.belt + 0.03 + inset, top: top - inset, armhole: -0.035 - inset, neck: -0.075 - inset,
    also: (i: number) => (wide - Math.abs(((angle(i) - mid + PI * 3) % (PI * 2)) - PI)) * 0.13 - inset,
  });
  for (const [mid, wide, top] of [[0, 0.78, y.armpit + 0.08], [PI / 2, 0.44, y.armpit - 0.045], [-PI / 2, 0.44, y.armpit - 0.045]]) {
    const cut = plate(mid, wide, top, 0), off = 0.026;
    k.wear("mirror", cut, steel, { off, smooth: 26, hold, hem: 0.006, see: true });
    k.add("mirror-rim", k.t.shell(cut, { off, smooth: 26, hold }).piping(0.0045), gold);
    k.add("mirror-line", k.t.shell(plate(mid, wide, top, 0.022), { off: off + 0.001, smooth: 26, hold }).piping(0.002), gold);
  }
  // The back plate bridges the hollow between the shoulder blades, so it follows a string pulled round the body.
  const low = y.belt + 0.035, high = y.armpit + 0.02, lines = Array.from({ length: 13 }, (_, i) => k.t.girth(low + ((high - low) * i) / 12));
  const back = (inset: number, off: number) => k.sheet(24, 12, (u, v) => {
    const line = lines[Math.round(v * 12)], squeeze = 1 - 0.22 * smooth(v, 0.7, 1) - inset * 5;
    const a = PI + (0.5 - u) * 1.45 * squeeze, at = (a / (PI * 2)) * 72, m = Math.floor(at), r = line.r[m] + (line.r[(m + 1) % 72] - line.r[m]) * (at - m) + off;
    return [Math.sin(a) * r, low + inset + (high - low - inset * 2) * v, line.cz + Math.cos(a) * r];
  }, hold, 0.3, steel.size);
  const spine = back(0, 0.034);
  k.add("mirror-rim", back(0, 0.036).piping(0.0045), gold);
  k.add("mirror-line", back(0.022, 0.036).piping(0.002), gold);
  k.add("mirror", spine.hem(0.006), steel);
  const front = frontAt(k), h = y.chest + 0.06;
  k.stud("chest", new THREE.CylinderGeometry(0.034, 0.038, 0.007, 28).rotateX(PI / 2), gold, 0, h, front(0, h) + 0.034, [-0.08, 0, 0]);
  k.stud("chest", new THREE.SphereGeometry(0.0135, 14, 10), gold, 0, h, front(0, h) + 0.038);
  // Straps from the plate up to the shoulders.
  const red = M.leather("#6a1f1a", true);
  eachSide((_s, sign) => strapOver(k, front, red, 0.022, 0.021, [sign * 0.085, y.armpit + 0.07], [sign * 0.1, y.neck - 0.03]));
}

/** Gladiator's sleeve of padded linen, tied round with cords, on the sword arm. */
export function manica(k: Kit, color: string) {
  const along = k.t.along.arm.R, end = k.t.length.arm + 0.03, step = 0.043;
  k.wear("manica", { parts: ["armR"], sleeveFrom: -0.03, sleeve: end }, M.cloth(color, "linen"), { off: (i) => 0.0125 + 0.0085 * Math.sqrt(Math.abs(Math.sin((along[i] / step) * PI))), smooth: 8, hem: 0.006 });
  const cord = M.leather("#5a3820"), { upper, arm } = k.t.length;
  for (let t = step; t < arm - 0.02; t += step) {
    if (Math.abs(t - upper) < 0.03) continue;
    const top = t < upper;
    k.onLimb("manica-tie", top ? "shoulder" : "forearm", "R", cord, { from: (top ? t : t - upper) - 0.004, to: (top ? t : t - upper) + 0.004, a0: -PI, a1: PI, cols: 36, rows: 1, off: () => (top ? 0.021 : 0.0225), hold: k.bone(top ? "upper.R" : "twist.R"), hem: 0.003 });
  }
  // Strap across the chest that holds it up.
  const y = k.t.y;
  strapOver(k, frontAt(k), cord, 0.026, 0.007, [-0.125, y.armpit + 0.075], [0.135, y.armpit - 0.03]);
}
/** Thick padding on both shins, with a short bronze guard over the left one only (the leg he leads with). */
export function gladiatorLegs(k: Kit, metal: string, trim: string) {
  const long = k.t.length.leg - k.t.length.thigh;
  C.wraps(k, "#d8ccb0", "legs", k.t.length.thigh + 0.07, k.t.length.leg - 0.005);
  const g = k.onLimb("ocrea", "shin", "L", M.metal(metal, 0.8, true), { from: 0.05, to: long - 0.035, a0: -1.75, a1: 1.75, cols: 40, rows: 28, hold: k.bone("shin.L"), hem: 0.004, off: (v, a) => 0.0195 + 0.005 * Math.exp(-((a / 0.13) ** 2)) + 0.005 * smooth(v, 0.92, 1) + 0.006 * (1 - smooth(v, 0, 0.1)) });
  k.add("ocrea-rim", g.piping(0.0036), M.metal(trim, 0.85));
}

/** Wide studded belt of a gladiator. */
export function broadBelt(k: Kit, trim: string) {
  const y = k.t.y.belt + 0.005, gold = M.metal(trim, 0.88);
  k.band("broad-belt", M.leather("#4a2a18"), { bottom: y - 0.05, top: y + 0.05, off: 0.026, hem: 0.006, hold: k.bone("hips"), rows: 3 });
  for (const e of [-0.05, 0.043]) k.band("belt-edge", gold, { bottom: y + e, top: y + e + 0.007, off: 0.0285, hem: 0.003, hold: k.bone("hips"), rows: 1 });
  const g = k.t.girth(y), studs = cluster(k, "hips", gold);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * PI * 2, r = g.r[Math.round((i / 22) * 72) % 72] + 0.029;
    studs.put(new THREE.CylinderGeometry(0.0125, 0.015, 0.006, 16).rotateX(PI / 2), Math.sin(a) * r, y, g.cz + Math.cos(a) * r, [0, a, 0]);
  }
  studs.done();
}

/** Egyptian linen kilt: finely pleated, wrapped over, with a stiff apron in front. */
export function linenKilt(k: Kit, color: string, stripe: string) {
  const y = k.t.y, knee = y.belt - y.knee, linen = M.cloth(color, "linen", true), long = knee * 0.88;
  k.hang("kilt", linen, { top: y.belt + 0.015, bottom: y.belt - long, off: 0.016, flare: 0.04, pleats: 46, depth: 0.0035, cols: 200, rows: 12, hem: 0.004 });
  k.hang("apron", M.striped(color, stripe, true), { top: y.belt, bottom: y.belt - long * 0.98, from: -0.34, to: 0.34, cols: 14, rows: 12, off: 0.03, flare: 0.055, hem: 0.005 });
  k.hang("apron-edge", M.cloth(stripe, "linen", true), { top: y.belt - long * 0.93, bottom: y.belt - long, from: -0.35, to: 0.35, cols: 14, rows: 2, off: 0.0835, flare: 0.004, hem: 0.004 });
}
/** Maori kilt: hanks of dressed flax hanging from a woven waistband, some dyed black. */
export function flaxKilt(k: Kit, color: string, dark: string) {
  const y = k.t.y, knee = y.belt - y.knee, pale = M.fur(color, "none", true), black = M.fur(dark, "none", true);
  k.hang("flax-under", M.cloth("#4a3a26", "linen", true), { top: y.belt, bottom: y.belt - knee * 0.8, off: 0.012, flare: 0.025, pleats: 15, depth: 0.004, hem: 0.004 });
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 56; i++) {
    const a = ((i + layer * 0.5) / 56) * PI * 2, wild = Math.sin(i * 7.3 + layer), long = knee * (layer ? 0.74 : 0.9) + wild * 0.016, w = 0.05;
    k.hang("flax", (i + layer) % 4 === 0 ? black : pale, { top: y.belt + 0.004, bottom: y.belt - long, from: a - w, to: a + w, cols: 2, rows: 9, off: 0.019 + layer * 0.007 + 0.002 * wild, flare: 0.042, hem: 0.004 });
  }
  k.band("flax-band", M.checked("#cdb98a", "#2a1d14"), { bottom: y.belt - 0.022, top: y.belt + 0.026, off: 0.03, hem: 0.005, hold: k.bone("hips"), rows: 2 });
}
/** Plains leggings of smoked hide, fringed down the outside, with a painted strip. */
export function leggings(k: Kit, color: string, strip: string) {
  const { leg } = k.t.length, stuff = M.leather(color, true), L = k.t.along.leg;
  k.wear("leggings", { parts: ["legs"], legFrom: 0.07, leg: leg + 0.005 }, stuff, { off: (i, x) => 0.01 + 0.012 * smooth(Math.max(L.R[i], L.L[i]), 0.1, 0.3) + 0.002 * C.wobble(x * 3 + L.R[i] * 2, 3), smooth: 14, hem: 0.004, folds: k.t.creases(0.0028) });
  eachSide((s) => {
    for (const [part, from, to] of [["thigh", 0.1, k.t.length.thigh - 0.02], ["shin", 0.03, leg - k.t.length.thigh - 0.03]] as const) {
      const hold = k.bone(`${part}.${s}`);
      k.onLimb("legging-strip", part, s, M.checked(strip, "#e8dfca"), { from, to, a0: PI * 0.42, a1: PI * 0.58, off: () => 0.0275, cols: 3, rows: 12, hold, hem: 0.004 });
      const n = Math.round((to - from) / 0.012), fringe = k.sheet(1, 1, () => [0, -9, 0], hold);
      fringe.tri.length = 0;
      for (let i = 0; i < n; i++) {
        const t = from + ((i + 0.5) / n) * (to - from), wild = Math.sin(i * 5.1), a = PI * 0.62, g = k.t.limb(part, s);
        const p = g.point(t, a, 0.022), q = g.point(t, a, 0.064 + 0.01 * wild), one = k.sheet(1, 3, (u, v) => [p[0] + (q[0] - p[0]) * v, p[1] + (u - 0.5) * 0.007 - 0.045 * v * v - 0.012 * v, p[2] + (q[2] - p[2]) * v], hold, 0.1, 0.22);
        fringe.append(one);
      }
      k.add("fringe", fringe, stuff);
    }
  });
}

/** Things worn at the neck. `color` is the main colour. */
export function neckwear(k: Kit, kind: "beads" | "torc" | "collar" | "pendant" | "hairpipe" | "gorget", color: string, trim: string, over: number) {
  const y = k.t.y, o = k.body.at("neck"), front = frontAt(k);
  if (kind === "torc") {
    // Twisted gold ring, open at the front, with a knob at each end.
    const gold = M.metal("#d6a83c", 0.94), at = (a: number, r = 0.079) => new THREE.Vector3(Math.sin(a) * r, y.neck + 0.018 - 0.026 * Math.cos(a), o.z + 0.012 + Math.cos(a) * r);
    for (const s of [0, PI]) {
      const pts = Array.from({ length: 121 }, (_, i) => {
        const a = 0.22 + (i / 120) * (PI * 2 - 0.44), t = i * 0.72 + s;
        return at(a, 0.079 + Math.cos(t) * 0.0042).add(new THREE.Vector3(0, Math.sin(t) * 0.0042, 0));
      });
      k.stud("neck", new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, 0.0052, 7), gold, 0, 0, 0);
    }
    for (const a of [0.2, -0.2]) k.stud("neck", new THREE.SphereGeometry(0.0125, 16, 12), gold, ...at(a).toArray());
    return;
  }
  if (kind === "collar") {
    // Broad collar of glazed beads in rings of colour.
    const ring = (r0: number, r1: number, c: string) => k.wear("collar", { neck: 0.03, also: (_i, x, h, z) => {
      const d = Math.hypot(x, (z - o.z) * 0.95, (h - y.neck) * 1.05);
      return Math.min(d - r0, r1 - d, h - y.neck + 0.2);
    } }, M.scales(c, false), { off: 0.007 + over, smooth: 10, hem: 0.003, see: true, tile: 0.09 });
    ([[0.068, 0.094, trim], [0.092, 0.112, "#1f6f8f"], [0.11, 0.128, "#a5332a"], [0.126, 0.15, color]] as const).forEach(([a, b, c]) => ring(a, b, c));
    return;
  }
  if (kind === "hairpipe") {
    // Breastplate of long bone beads in two columns, strung between strips of rawhide.
    const bone = M.plain("#e6dcc2", 0.42), brass = M.metal("#c49a48", 0.85), hide = M.leather("#5a3820");
    const pipes = cluster(k, "chest", bone), balls = cluster(k, "chest", brass), ties = cluster(k, "chest", hide), rows = 17, top = y.neck - 0.075;
    for (let r = 0; r < rows; r++) {
      const h = top - r * 0.0148, z = front(0, h), zs = front(0.085, h);
      for (const s of [-1, 1]) {
        pipes.put(new THREE.CapsuleGeometry(0.0058, 0.066, 4, 10).rotateZ(PI / 2), s * 0.05, h, (z + zs) / 2 + 0.014 + over, [0, s * Math.atan2(z - zs, 0.085) * 0.9, 0]);
        balls.put(new THREE.SphereGeometry(0.0068, 10, 8), s * 0.0075, h, z + 0.0165 + over);
        ties.put(new THREE.BoxGeometry(0.009, 0.0145, 0.004), s * 0.0925, h, zs + 0.0115 + over);
      }
    }
    for (const c of [pipes, balls, ties]) c.done();
    for (const s of [-1, 1]) strapOver(k, front, hide, 0.009, 0.006 + over, [s * 0.088, top], [s * 0.07, y.neck + 0.012]);
    return;
  }
  // A cord lying on the chest: a long loop of prayer beads, or a short one with a carved pendant.
  const deep = kind === "beads" ? 0.235 : 0.12, wide = kind === "beads" ? 0.098 : 0.08, n = kind === "beads" ? 46 : 40, bead = M.plain(color, 0.4);
  const at = (a: number) => {
    const x = Math.sin(a) * wide, h = y.neck + 0.022 - ((1 + Math.cos(a)) / 2) ** 1.25 * deep;
    return new THREE.Vector3(x, h, Math.max(front(x, h), o.z + 0.02 + Math.max(0, 0.04 - Math.abs(a) * 0.02)) + 0.009 + over);
  };
  if (kind === "beads") for (let i = 0; i < n; i++) {
    const p = at((i / (n - 1) - 0.5) * PI * 1.36);
    k.stud("chest", new THREE.SphereGeometry(i === (n >> 1) ? 0.0125 : 0.0085, 12, 9), bead, p.x, p.y, p.z);
  }
  else {
    const cord = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => at((i / 23 - 0.5) * PI * 1.3)));
    k.stud("chest", new THREE.TubeGeometry(cord, 60, 0.0024, 6), M.leather("#2a1d14"), 0, 0, 0);
    // A plain drop of polished greenstone.
    const low = at(0);
    k.stud("chest", new THREE.CapsuleGeometry(0.0095, 0.05, 6, 14).scale(1, 1, 0.55), new THREE.MeshPhysicalMaterial({ color, roughness: 0.15, clearcoat: 0.8 }), low.x, low.y - 0.03, low.z + 0.002, [-0.1, 0, 0]);
  }
}
