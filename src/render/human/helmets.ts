/** Everything worn on the head. Shapes are turned round the fighter's own skull, then face openings are cut out. */
import * as THREE from "three";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Stuff } from "./materials";
import { Surface } from "./surface";
import { eachSide } from "./tailor";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

/** The bowl of a helmet: from the crown down `down` radians (PI/2 = level with the widest part). `peak` makes it pointed. */
export function bowl(k: Kit, o: { pad?: number; down?: number; peak?: number; ribs?: number; ribDepth?: number; cols?: number; rows?: number; tile?: number; edge?: (a: number) => number }) {
  const h = k.headSize, pad = o.pad ?? 0.017, cy = h.browY + 0.012, tall = h.top + pad - cy, deep = (h.front - h.back) / 2 + pad, wide = h.half + pad;
  return k.ring(o.cols ?? 72, o.rows ?? 22, -PI, PI, (v, a) => {
    const f = v * ((o.down ?? PI / 2) + (o.edge?.(a) ?? 0)), rib = 1 + (o.ribs ? Math.abs(Math.cos((a * o.ribs) / 2)) ** 8 * (o.ribDepth ?? 0.02) * Math.sin(Math.min(PI / 2, f)) : 0);
    const s = Math.sin(Math.min(f, PI / 2)) * rib, y = f <= PI / 2 ? cy + tall * Math.cos(f) + (o.peak ?? 0) * (1 - f / (PI / 2)) ** 3 : cy - (f - PI / 2) * tall;
    return [wide * s, y, deep * s, h.midZ];
  }, k.bone("head"), o.tile ?? 0.35);
}

/** Horsehair crest standing over the helmet from `from` to `to` (radians from straight up, + = towards the face). */
export function crest(k: Kit, color: string, o: { from: number; to: number; tall: number; lift: number; wide?: number; box?: Stuff; across?: boolean; fringe?: number }) {
  const h = k.headSize, cy = h.browY + 0.012, up = h.top + 0.017 - cy, deep = (o.across ? h.half : (h.front - h.back) / 2) + 0.017, w = o.wide ?? 0.02;
  const hair = M.fur(color);
  hair.mat.roughness = 0.8;
  const place = (a: number, r: number, side: number): [number, number, number] => {
    const s = Math.sin(a) * (deep + r), y = cy + Math.cos(a) * (up + r);
    return o.across ? [s, y, h.midZ + side] : [side, y, h.midZ + s];
  };
  const brush = k.sheet(120, 14, (u, v) => {
    const a = o.from + (o.to - o.from) * u, ends = Math.min(1, u / 0.12, (1 - u) / 0.1), jag = 1 + 0.1 * Math.sin(u * 311) * Math.sin(u * 97) + 0.05 * Math.sin(u * 713);
    const across = v * 2 - 1, r = (1 - Math.abs(across) ** 5) * o.tall * (0.35 + 0.65 * Math.sqrt(Math.max(0, ends))) * jag;
    return place(a, o.lift + r, across * w * (0.75 + 0.5 * (r / o.tall)));
  }, k.bone("head"), 0.5, hair.size);
  // The picture's hairs run along v; turn them so they stand up from the helmet.
  for (let i = 0; i < brush.count; i++) {
    const u = brush.uv[i * 2], v = brush.uv[i * 2 + 1];
    brush.uv[i * 2] = u * 2.2;
    brush.uv[i * 2 + 1] = v * 0.5;
  }
  k.add("crest", brush, hair);
  if (o.box) {
    // A ridge of metal standing on the helmet, which the hair is set into.
    const box = k.sheet(48, 6, (u, v) => {
      const top = v > 0.2 && v < 0.8, ends = smooth(Math.min(u, 1 - u), 0, 0.03);
      return place(o.from + (o.to - o.from) * u, top ? (o.lift + 0.006) * ends : -0.006, (v < 0.5 ? -1 : 1) * (v === 0.5 ? 0 : w * 0.8 * (top ? Math.min(1, Math.abs(v * 2 - 1) / 0.6) : 1.15)));
    }, k.bone("head"), 0.3, 0.35);
    k.add("crest-box", box, o.box);
  }
}

const rivet = (k: Kit, m: Stuff, x: number, y: number, z: number, r = 0.0042) => k.stud("head", new THREE.SphereGeometry(r, 8, 6), m, x, y, z);

/** Classical Greek closed helmet: eye holes, nose guard and long cheek pieces beaten from one sheet of bronze. */
export function corinthian(k: Kit, color: string, crestColor: string | null) {
  const h = k.headSize, stuff = M.metal(color, 0.78, true), pad = 0.021, cy = h.browY + 0.012, tall = h.top + pad - cy, deep = (h.front - h.back) / 2 + pad, wide = h.half + pad, low = h.chinY - 0.032;
  const s = k.ring(120, 84, -PI, PI, (v, a) => {
    if (v < 0.45) {
      const f = (v / 0.45) * (PI / 2);
      return [wide * Math.sin(f), cy + tall * Math.cos(f), deep * Math.sin(f), h.midZ];
    }
    const d = (v - 0.45) / 0.55, front = smooth(Math.cos(a), 0.2, 0.9), rear = smooth(-Math.cos(a), 0.1, 0.8), y = cy + (low - cy) * d;
    // The face plate runs straight down and forward; the back draws in at the nape and flares out again.
    const nape = rear * (-0.03 * Math.sin(Math.min(1, d * 1.5) * PI) + 0.045 * smooth(d, 0.7, 1)), ridge = 0.016 * Math.exp(-((a / 0.11) ** 2)) * (1 - smooth(d, 0.42, 0.62)) * smooth(d, 0.02, 0.2);
    return [wide * (1 + 0.05 * d - 0.1 * d * d * front), y, deep + front * (0.004 + 0.024 * d) + nape + ridge, h.midZ];
  }, k.bone("head"), 0.35);
  const field: number[] = [];
  for (let i = 0; i < s.count; i++) {
    const x = Math.abs(s.pos[i * 3]), y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2], front = z > h.midZ + 0.03;
    const u = (x - 0.0365) / 0.03, w = (y - (h.eyeY + 0.001 + (x - 0.036) * 0.16)) / (0.0155 - 0.004 * u);
    let f = front ? (Math.hypot(u, w) - 1) * 0.014 : 1;
    // Open strip from under the nose guard down to the chin, wider at the bottom.
    if (front && y < h.eyeY - 0.03) f = Math.min(f, x - 0.008 - Math.max(0, h.eyeY - 0.055 - y) * 0.13 + 0.03 * smooth(y, h.eyeY - 0.045, h.eyeY - 0.03));
    // Cheek pieces end in a point at the front; the lower edge rises towards the ears.
    f = Math.min(f, y - (low + 0.055 * smooth(h.eyeZ - z, 0.02, 0.09) - 0.02 * smooth(h.midZ - z, 0.02, 0.1)));
    field.push(f);
  }
  s.clip(field);
  k.add("helmet", s, stuff);
  k.add("helmet-rim", s.piping(0.0033), M.metal(color, 0.95));
  k.add("helmet-lining", inner(s), M.plain("#120c08", 0.95));
  if (crestColor) crest(k, crestColor, { from: 0.95, to: -2.15, tall: 0.115, lift: 0.014, wide: 0.021, box: M.metal(color, 0.6) });
}
/** A dark copy just inside a sheet, so you don't see through to nothing. */
export function inner(s: Surface): Surface {
  const c = new Surface().append(s);
  for (let i = 0; i < c.count; i++) for (let d = 0; d < 3; d++) c.pos[i * 3 + d] -= c.nor[i * 3 + d] * 0.004;
  for (let t = 0; t < c.tri.length; t += 3) [c.tri[t], c.tri[t + 1]] = [c.tri[t + 1], c.tri[t]];
  return c;
}

/** Cheek guard hanging from the bowl over the side of the face. */
export function cheekGuards(k: Kit, stuff: Stuff, rim: Stuff | null, o: { front?: number; long?: number } = {}) {
  const h = k.headSize, long = o.long ?? 1;
  eachSide((_s, sign) => {
    const s = k.sheet(12, 16, (u, v) => {
      // u runs back to front, v down the cheek; it wraps in towards the jaw.
      const a = 1.72 - u * (1.02 + 0.1 * Math.sin(v * PI)) - v * 0.12, drop = v * (h.browY - h.chinY + 0.006) * long;
      const pinch = 1 - 0.17 * v * v;
      const bulge = 0.017 + 0.006 * Math.sin(u * PI) * Math.sin(v * PI);
      return [sign * Math.sin(a) * (h.half + bulge) * pinch, h.browY - 0.002 - drop + u * v * -0.004, h.midZ + 0.004 + Math.cos(a) * ((h.front - h.back) / 2 + bulge + 0.004) * (1 - 0.03 * v)];
    }, k.bone("head"), 0.12, 0.35);
    const f: number[] = [];
    for (let r = 0; r <= 16; r++) for (let c = 0; c <= 12; c++) {
      const u = c / 12, v = r / 16;
      // Scalloped front edge that leaves the eye and mouth clear; rounded bottom.
      const eye = 1 - smooth(v, 0.02, 0.3), mouth = Math.exp(-(((v - 0.72) / 0.12) ** 2));
      f.push(Math.min(0.99 - u * (1 + 0.32 * eye + 0.16 * mouth), 1.02 - v - 0.55 * Math.max(0, 0.35 - u) - 0.3 * Math.max(0, u - 0.75)));
    }
    if (sign > 0) for (let t = 0; t < s.tri.length; t += 3) [s.tri[t], s.tri[t + 1]] = [s.tri[t + 1], s.tri[t]];
    s.smoothNormals().clip(f);
    stuff.mat.side = THREE.DoubleSide;
    k.add("cheek-guard", s, stuff);
    k.add("cheek-rim", s.piping(0.0032), rim ?? stuff);
    const ear = 1.45;
    rivet(k, rim ?? stuff, sign * Math.sin(ear) * (h.half + 0.022), h.browY - 0.018, h.midZ + Math.cos(ear) * 0.1, 0.006);
  });
}

/** Roman legionary helmet: bowl, brow band, sweeping neck guard, cheek guards and a red crest. */
export function imperial(k: Kit, color: string, trim: string, crestColor: string | null) {
  const h = k.headSize, stuff = M.metal(color, 0.78, true), brass = M.metal(trim, 0.85, true), wide = h.half + 0.017, deep = (h.front - h.back) / 2 + 0.017;
  k.add("helmet", bowl(k, { down: PI / 2 + 0.16 }), stuff);
  // Embossed ribs at the back and a brow guard at the front.
  k.add("brow-guard", k.ring(40, 5, -1.25, 1.25, (v, a) => {
    const out = 0.004 + 0.03 * Math.sin(v * PI * 0.62) * smooth(Math.cos(a), 0.25, 0.9);
    return [wide + out, h.browY + 0.022 - v * 0.012, deep + out, h.midZ];
  }, k.bone("head"), 0.35), brass);
  k.add("brow-band", k.ring(72, 3, -PI, PI, (v) => [wide + 0.0035, h.browY + 0.02 - v * 0.016, deep + 0.0035, h.midZ], k.bone("head"), 0.35).hem(0.003), brass);
  k.add("neck-guard", k.ring(44, 10, PI - 1.28, PI + 1.28, (v, a) => {
    const rear = smooth(-Math.cos(a), 0.2, 0.95), out = v < 0.4 ? 0.001 + v * 0.012 : 0.006 + (v - 0.4) * 0.115 * rear + 0.004;
    return [wide + out * 0.9, h.browY - 0.006 - (v < 0.4 ? v * 0.13 : 0.052 + (v - 0.4) * 0.028), deep + out, h.midZ];
  }, k.bone("head"), 0.35).hem(0.004), stuff);
  cheekGuards(k, stuff, brass);
  eachSide((_s, sign) => {
    k.stud("head", new THREE.TorusGeometry(0.018, 0.0035, 6, 20, PI * 1.25).rotateZ(-PI * 0.12).rotateY(PI / 2), brass, sign * (wide + 0.004), h.eyeY + 0.012, h.midZ - 0.004);
    for (const a of [0.75, 1.15]) k.stud("head", new THREE.CylinderGeometry(0.008, 0.01, 0.005, 12).rotateX(PI / 2), brass, sign * Math.sin(a) * wide * 0.985, h.browY + 0.042, h.midZ + Math.cos(a) * deep * 0.985, [0, sign * a, 0]);
  });
  if (crestColor) crest(k, crestColor, { from: 0.85, to: -1.55, tall: 0.085, lift: 0.035, wide: 0.019, box: brass });
}

/** Samurai helmet: ribbed bowl, laced neck guard, turned-back wings, gold crest, and an armoured half-mask. */
export function kabuto(k: Kit, plate: string, cord: string, gold: string | null, o: { mask?: boolean } = {}) {
  const h = k.headSize, stuff = M.metal(plate, 0.82, true), laced = M.lamellar(plate, cord, true, true), au = M.metal(gold ?? "#c9a24a", 0.95, true), red = M.metal("#7a1a14", 0.7, true);
  const wide = h.half + 0.022, deep = (h.front - h.back) / 2 + 0.022, head = k.bone("head");
  k.add("helmet", bowl(k, { pad: 0.022, ribs: 32, ribDepth: 0.028, cols: 192, down: PI / 2 + 0.1 }), stuff);
  k.add("helmet-band", k.ring(72, 2, -PI, PI, (v) => [wide + 0.003, h.browY + 0.018 - v * 0.015, deep + 0.003, h.midZ], head, 0.35).hem(0.003), au);
  const cy = h.top + 0.022;
  k.stud("head", new THREE.TorusGeometry(0.013, 0.005, 8, 18).rotateX(PI / 2), au, 0, cy + 0.002, h.midZ);
  k.stud("head", new THREE.CylinderGeometry(0.018, 0.024, 0.005, 18), au, 0, cy - 0.003, h.midZ);
  // Visor.
  k.add("visor", k.ring(36, 6, -1.05, 1.05, (v, a) => {
    const out = 0.004 + v * 0.052 * smooth(Math.cos(a), 0.35, 1);
    return [wide + out * 0.75, h.browY + 0.016 - v * 0.014 - v * v * 0.012, deep + out, h.midZ];
  }, head, 0.35).hem(0.004), red);
  // Neck guard: four laced rows, each wider than the last, open at the face.
  for (let i = 0; i < 4; i++) {
    const s = k.ring(60, 4, 1.02, PI * 2 - 1.02, (v, a) => {
      const out = 0.008 + i * 0.026 + v * 0.034, side = 1 + 0.12 * Math.abs(Math.sin(a));
      return [wide + out * side, h.browY + 0.006 - i * 0.031 - v * 0.041, deep + out * 0.92, h.midZ];
    }, head, 0.15);
    k.add("neck-lame", s.hem(0.004), laced);
    k.add("neck-lame-rim", s.piping(0.0026, (_x, y) => y < h.browY - 0.028 - i * 0.031), stuff);
  }
  // Wings: the front ends of the top row, turned back.
  eachSide((_s, sign) => {
    const s = k.sheet(8, 6, (u, v) => {
      const a = 1.02, r = 0.012 + u * 0.05;
      return [sign * (Math.sin(a) * (wide + r) + u * u * 0.016), h.browY + 0.014 - v * 0.05 + u * 0.004, h.midZ + Math.cos(a) * (deep + r) - u * u * 0.028];
    }, head, 0.06, 0.15);
    red.mat.side = THREE.DoubleSide;
    k.add("wing", s, stuff);
    k.add("wing-rim", s.piping(0.0026), au);
  });
  if (gold) {
    // Crest: two long horns sweeping up from a disc.
    const horn = new THREE.Shape();
    horn.moveTo(0.006, 0);
    horn.bezierCurveTo(0.07, 0.01, 0.112, 0.07, 0.108, 0.165);
    horn.lineTo(0.1, 0.19);
    horn.bezierCurveTo(0.086, 0.09, 0.055, 0.04, 0.004, 0.032);
    const plateGeo = new THREE.ExtrudeGeometry(horn, { depth: 0.0025, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 18 });
    for (const sign of [1, -1]) {
      const m = k.stud("head", plateGeo, au, 0, h.browY + 0.034, h.midZ + deep + 0.008, [-0.2, 0, 0]);
      m.scale.x = sign;
      au.mat.side = THREE.DoubleSide;
    }
    k.stud("head", new THREE.CylinderGeometry(0.021, 0.021, 0.006, 26).rotateX(PI / 2), au, 0, h.browY + 0.046, h.midZ + deep + 0.012, [-0.2, 0, 0]);
  }
  // Chin cords.
  const cordMat = M.cloth(cord, "silk");
  eachSide((_s, sign) => {
    const path = new THREE.CatmullRomCurve3([new THREE.Vector3(sign * (h.half + 0.012), h.browY - 0.005, h.midZ + 0.03), new THREE.Vector3(sign * (h.half - 0.004), h.eyeY - 0.06, h.midZ + 0.045), new THREE.Vector3(sign * 0.03, h.chinY - 0.012, h.eyeZ - 0.02), new THREE.Vector3(sign * 0.004, h.chinY - 0.016, h.eyeZ - 0.004)]);
    k.stud("head", new THREE.TubeGeometry(path, 20, 0.0042, 6), cordMat, 0, 0, 0);
  });
  if (o.mask !== false) {
    // Half-mask over nose, cheeks and chin, with a bristling moustache.
    const field = k.t.pattern({ parts: ["head"], also: (_i, x, y, z) => {
      const a = Math.abs(x), top = h.eyeY - 0.016 - Math.max(0, a - 0.03) * 0.35 + 0.004 * smooth(a, 0.018, 0.008), jaw = y - h.chinY + 0.016;
      return Math.min(top - y, jaw, z - h.midZ - 0.012);
    } });
    const lac = M.metal("#5e1512", 0.72, true);
    k.add("mask", k.t.shellOf(field, { off: 0.0065, smooth: 2, hold: head, hem: 0.004 }), lac);
    k.add("mask-rim", k.t.shellOf(field, { off: 0.0065, smooth: 2, hold: head }).piping(0.0022), au);
    const lip = k.t.pattern({ parts: ["head"], also: (_i, x, y, z) => (z < h.midZ + 0.03 ? -1 : Math.min(0.007 - Math.abs(y - (h.chinY + (h.eyeY - h.chinY) * 0.505) + Math.abs(x) * 0.32), 0.036 - Math.abs(x))) });
    k.fur("mask-moustache", lip, "#d8d2c4", { length: 0.016, layers: 7, off: 0.0065, droop: 0.75, fade: 0.003, hold: head });
    // Throat guard.
    k.add("throat", k.ring(30, 5, -1.25, 1.25, (v, a) => [h.half * 0.8 + 0.006 + v * 0.024, h.chinY + 0.002 - v * 0.062, 0.078 + v * 0.03 + 0.006 * Math.cos(a), h.midZ + 0.014], k.bone("neck"), 0.15).hem(0.004), laced);
  }
}

/** 14th-century knight's helmet with a pointed visor, mail hanging to the shoulders. */
export function bascinet(k: Kit, color: string, trim: string, plume: string | null, o: { visor?: boolean } = {}) {
  const h = k.headSize, stuff = M.metal(color, 0.88, true), brass = M.metal(trim, 0.85, true), head = k.bone("head"), pad = 0.02, wide = h.half + pad, deep = (h.front - h.back) / 2 + pad, cy = h.browY + 0.012, tall = h.top + pad - cy, low = h.chinY + 0.012;
  const shell = k.ring(96, 60, -PI, PI, (v, a) => {
    if (v < 0.5) {
      const f = (v / 0.5) * (PI / 2), point = 0.05 * (1 - v / 0.5) ** 2.2;
      return [wide * Math.sin(f), cy + tall * Math.cos(f) + point, deep * Math.sin(f), h.midZ - point * 0.7];
    }
    const d = (v - 0.5) / 0.5;
    return [wide * (1 - 0.06 * d), cy + (low - cy) * d, deep * (1 - 0.03 * d) + smooth(-Math.cos(a), 0, 1) * -0.012 * d, h.midZ];
  }, head, 0.35);
  const open: number[] = [];
  for (let i = 0; i < shell.count; i++) {
    const x = Math.abs(shell.pos[i * 3]), y = shell.pos[i * 3 + 1], z = shell.pos[i * 3 + 2];
    open.push(z > h.midZ + 0.02 && y < h.browY + 0.02 ? Math.max(x - 0.074, y - h.browY - 0.012) : 1);
  }
  shell.clip(open);
  k.add("helmet", shell, stuff);
  k.add("helmet-rim", shell.piping(0.003), brass);
  // Mail curtain from the helmet's edge over the shoulders.
  const mail = M.mail("#9298a0", true), y = k.t.y;
  k.add("aventail-top", k.ring(64, 8, -PI, PI, (v, a) => {
    const front = smooth(Math.cos(a), 0.1, 0.9);
    return [wide * 0.96 + v * 0.028, h.chinY + 0.03 - v * (h.chinY + 0.03 - y.neck - 0.035), deep * 0.93 + v * 0.016 + front * 0.006, h.midZ - v * 0.01];
  }, (_u, v) => [[k.t.bone("head"), 1 - v * 0.75], [k.t.bone("neck"), v * 0.55], [k.t.bone("chest"), v * 0.2]], 0.075), mail);
  k.wear("aventail", { neck: 0.05, bottom: y.neck - 0.13, sleeve: 0.03, also: (_i, x, yy, z) => 0.2 - Math.hypot(x, z - k.body.at("neck").z, (yy - y.neck) * 1.1) }, mail, { off: 0.044, smooth: 12, hem: 0.004, see: true });
  if (o.visor !== false) {
    // The "pig-face" visor: a cone over the nose with slits for the eyes and holes to breathe.
    const v0 = k.ring(72, 34, -1.42, 1.42, (v, a) => {
      const y1 = h.browY + 0.034, y2 = h.chinY - 0.012, c = Math.cos(a), yy = y1 + (y2 - y1) * v, snout = Math.max(0, 1 - (Math.hypot(yy - (h.eyeY - 0.05), 0.008) - 0.008) / (yy > h.eyeY - 0.05 ? 0.052 : 0.075)) * Math.max(0, 1 - Math.abs(a) / 0.95) ** 1.15 * 0.115, jut = Math.exp(-(((yy - h.eyeY - 0.002) / 0.012) ** 2)) * 0.012 * smooth(c, 0.3, 0.7);
      return [wide + 0.007 - 0.012 * v * v, yy, deep + 0.008 + snout + jut, h.midZ];
    }, head, 0.35);
    const holes: number[] = [];
    for (let i = 0; i < v0.count; i++) {
      const x = v0.pos[i * 3], yy = v0.pos[i * 3 + 1], z = v0.pos[i * 3 + 2];
      let f = Math.max(Math.abs(yy - h.eyeY - 0.003) - 0.0032, Math.abs(Math.abs(x) - 0.038) - 0.026);
      if (x < 0 && z > h.midZ + 0.06) for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) f = Math.min(f, Math.hypot(yy - (h.eyeY - 0.038 - r * 0.0125), -x - (0.022 + c * 0.0125 + (r % 2) * 0.006)) - 0.0028);
      holes.push(f);
    }
    k.add("visor", v0.clip(holes), stuff);
    k.add("visor-rim", v0.piping(0.0026, (_x, yy) => yy > h.browY + 0.02 || yy < h.chinY), brass);
    k.add("visor-dark", inner(v0), M.plain("#050505", 1));
    eachSide((_s, sign) => k.stud("head", new THREE.CylinderGeometry(0.011, 0.013, 0.012, 16).rotateZ(PI / 2), brass, sign * (wide + 0.01), h.browY + 0.006, h.midZ + 0.012));
  }
  if (plume) feathers(k, plume, { x: 0, y: h.top + 0.055, z: h.midZ - 0.045 }, { count: 9, long: 0.24, lean: -0.9, spread: 0.5 });
}

/** Flat-topped crusader helmet. */
export function greatHelm(k: Kit, color: string, trim: string, plume: string | null) {
  const h = k.headSize, stuff = M.metal(color, 0.7, true), brass = M.metal(trim, 0.8, true), head = k.bone("head"), wide = h.half + 0.027, deep = (h.front - h.back) / 2 + 0.03, top = h.top + 0.016, low = h.chinY - 0.045;
  const s = k.ring(96, 56, -PI, PI, (v, a) => {
    if (v < 0.12) return [wide * (v / 0.12) * 0.9, top + 0.012 * (1 - v / 0.12), deep * (v / 0.12) * 0.9, h.midZ];
    const d = (v - 0.12) / 0.88, front = smooth(Math.cos(a), 0.4, 1), keel = 0.012 * Math.exp(-((a / 0.2) ** 2));
    return [wide * (0.94 + 0.1 * Math.min(1, d * 1.6)), top + (low - top) * d, deep * (0.94 + 0.08 * Math.min(1, d * 1.6)) + keel + front * 0.01 * d, h.midZ];
  }, head, 0.35);
  const f: number[] = [];
  for (let i = 0; i < s.count; i++) {
    const x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2];
    let d = z > h.midZ ? Math.max(Math.abs(y - h.eyeY) - 0.0055, Math.abs(Math.abs(x) - 0.045) - 0.036) : 1;
    if (z > h.midZ + 0.04) for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) d = Math.min(d, Math.hypot(y - (h.eyeY - 0.045 - r * 0.015), Math.abs(x) - (0.022 + c * 0.014 + (r % 2) * 0.007)) - 0.0028);
    f.push(d);
  }
  k.add("helmet", s.clip(f), stuff);
  k.add("helmet-dark", inner(s), M.plain("#050505", 1));
  const bar = (geo: THREE.BufferGeometry, y: number, z: number) => k.stud("head", geo, brass, 0, y, z);
  bar(new THREE.BoxGeometry(0.018, top - low - 0.03, 0.005), (top + low) / 2, h.midZ + deep + 0.021);
  k.add("brace", k.ring(40, 2, -1.35, 1.35, (v, a) => [wide * 1.04 + 0.003, h.eyeY + 0.0145 - v * 0.029, deep * 1.02 + 0.004 + 0.012 * Math.exp(-((a / 0.2) ** 2)) + smooth(Math.cos(a), 0.4, 1) * 0.004, h.midZ], head, 0.35).clip(Array.from({ length: 41 * 3 }, (_, i) => (Math.floor(i / 41) === 1 ? -1 : 1))), brass);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * PI * 2;
    rivet(k, stuff, Math.sin(a) * wide * 0.955, top - 0.014, h.midZ + Math.cos(a) * (deep * 0.955 + (Math.abs(Math.sin(a)) < 0.1 && Math.cos(a) > 0 ? 0.012 : 0)));
  }
  if (plume) feathers(k, plume, { x: 0, y: top + 0.01, z: h.midZ - 0.03 }, { count: 9, long: 0.26, lean: -0.8, spread: 0.5 });
}

/** Simple iron helmet: a banded cone with a nose guard and, if wanted, mail at the neck. */
export function nasal(k: Kit, color: string, trim: string, o: { mail?: boolean; nose?: boolean; spike?: boolean; wrap?: string | null; peak?: number } = {}) {
  const h = k.headSize, stuff = M.metal(color, 0.68, true), band = M.metal(trim, 0.7, true), head = k.bone("head"), wide = h.half + 0.017, deep = (h.front - h.back) / 2 + 0.017, peak = o.peak ?? 0.035;
  k.add("helmet", bowl(k, { peak }), stuff);
  k.add("helmet-band", k.ring(72, 3, -PI, PI, (v) => [wide + 0.004, h.browY + 0.034 - v * 0.024, deep + 0.004, h.midZ], head, 0.35).hem(0.004), band);
  const cy = h.browY + 0.012, tall = h.top + 0.017 - cy;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2;
    k.add("helmet-strap", k.sheet(2, 16, (u, v) => {
      const f = 0.06 + v * (PI / 2 - 0.2), w = (u - 0.5) * 0.024, x = Math.sin(a) * (wide + 0.004) * Math.sin(f) + Math.cos(a) * w, z = Math.cos(a) * (deep + 0.004) * Math.sin(f) - Math.sin(a) * w;
      return [x, cy + (tall + 0.004) * Math.cos(f) + peak * (1 - f / (PI / 2)) ** 3, h.midZ + z];
    }, head, 0.2, 0.35).hem(0.003), band);
    for (let r = 1; r < 5; r++) {
      const f = 0.1 + r * 0.28;
      rivet(k, band, Math.sin(a) * (wide + 0.006) * Math.sin(f), cy + (tall + 0.006) * Math.cos(f) + peak * (1 - f / (PI / 2)) ** 3, h.midZ + Math.cos(a) * (deep + 0.006) * Math.sin(f));
    }
  }
  if (o.nose !== false) k.stud("head", new THREE.BoxGeometry(0.019, 0.07, 0.005), band, 0, h.eyeY + 0.004, h.midZ + deep + 0.013, [-0.1, 0, 0]);
  if (o.spike) k.stud("head", new THREE.ConeGeometry(0.009, 0.075, 12).translate(0, 0.03, 0), band, 0, h.top + 0.017 + peak, h.midZ);
  if (o.wrap) {
    const cloth = M.cloth(o.wrap, "linen", true);
    for (let i = 0; i < 4; i++) k.add("turban", k.ring(64, 6, -PI, PI, (v, a) => {
      const t = Math.sin(v * PI), slant = Math.sin(a + i * 1.7) * 0.012;
      return [wide + 0.004 + t * 0.022, h.browY + 0.012 + i * 0.017 + v * 0.026 + slant, deep + 0.004 + t * 0.022, h.midZ];
    }, head, 0.32), cloth);
  }
  if (o.mail) k.add("mail-curtain", k.ring(60, 10, 0.95, PI * 2 - 0.95, (v) => [wide + 0.002 + v * 0.03, h.browY + 0.014 - v * 0.17, deep + 0.002 + v * 0.02, h.midZ - v * 0.012], (_u, v) => [[k.t.bone("head"), 1 - v * 0.5], [k.t.bone("neck"), v * 0.5]], 0.075), M.mail("#8d9298", true));
}

/** Steppe helmet or cap with a thick fur brim and ear flaps. */
export function furCap(k: Kit, color: string, furColor: string, trim: string, o: { metal?: boolean } = {}) {
  const h = k.headSize, stuff = o.metal === false ? M.cloth(color, "wool", true) : M.metal(color, 0.68, true), gold = M.metal(trim, 0.8, true), head = k.bone("head"), wide = h.half + 0.018, deep = (h.front - h.back) / 2 + 0.018;
  k.add("helmet", bowl(k, { pad: 0.018, peak: 0.06, ribs: o.metal === false ? 0 : 8, ribDepth: 0.02 }), stuff);
  k.stud("head", new THREE.CylinderGeometry(0.004, 0.011, 0.05, 10).translate(0, 0.022, 0), gold, 0, h.top + 0.072, h.midZ);
  k.stud("head", new THREE.SphereGeometry(0.011, 12, 8), gold, 0, h.top + 0.078, h.midZ);
  tassel(k, "#7a1f1a", { x: 0, y: h.top + 0.108, z: h.midZ }, 0.13);
  // Fur brim and flaps, as layers of hair over a rolled edge.
  const roll = (off: number) => k.ring(72, 10, -PI, PI, (v, a) => {
    const t = v * PI, r = 0.012 + off;
    return [wide + 0.004 + Math.sin(t) * r * 1.2, h.browY + 0.036 - v * 0.04 + Math.cos(t) * r * 0.55 + 0.006 * Math.cos(a), deep + 0.004 + Math.sin(t) * r * 1.2, h.midZ];
  }, head, 0.12);
  const flap = (off: number, sign: number) => k.sheet(8, 12, (u, v) => {
    const a = sign * (1.15 + u * 1.15), r = 0.012 + off + 0.01 * Math.sin(v * PI);
    return [Math.sin(a) * (wide + r), h.browY + 0.005 - v * 0.125 * (1 - 0.2 * Math.abs(u - 0.4)), h.midZ + Math.cos(a) * (deep + r * 0.7)];
  }, head, 0.13, 0.12);
  for (let q = 0; q < 8; q++) {
    const off = (q / 7) * 0.02;
    k.layer("brim", roll(off), furColor, q / 7);
    for (const sign of [-1, 1]) k.layer("flap", flap(off * 0.8, sign), furColor, q / 7);
  }
}

/** Headring, headband and feathers (Zulu, and light warriors generally). */
export function headband(k: Kit, band: string, feather: string | null, o: { leopard?: boolean } = {}) {
  const h = k.headSize, head = k.bone("head"), stuff = o.leopard ? M.fur("#c99a55", "leopard", true) : M.cloth(band, "wool", true), wide = h.half + 0.007, deep = (h.front - h.back) / 2 + 0.007;
  k.add("headband", k.ring(64, 5, -PI, PI, (v, a) => {
    const out = 0.004 + 0.007 * Math.sin(v * PI);
    return [wide + out, h.browY + 0.052 - v * 0.036 + 0.008 * -Math.cos(a), deep + out, h.midZ];
  }, head, stuff.size).hem(0.004), stuff);
  if (feather) {
    feathers(k, feather, { x: -0.03, y: h.browY + 0.05, z: h.midZ + deep + 0.004 }, { count: 1, long: 0.27, lean: -0.3, spread: 0.1 });
    feathers(k, "#1b1613", { x: 0.0, y: h.browY + 0.05, z: h.midZ + deep }, { count: 3, long: 0.12, lean: -0.2, spread: 0.7 });
  }
}

/** Soft folded cap (Persian, Phrygian). */
export function softCap(k: Kit, color: string, band: string) {
  const h = k.headSize, stuff = M.cloth(color, "wool", true), head = k.bone("head"), wide = h.half + 0.014, deep = (h.front - h.back) / 2 + 0.014;
  k.add("cap", bowl(k, { pad: 0.014, peak: 0.05 }), stuff);
  k.add("cap-band", k.ring(64, 3, -PI, PI, (v) => [wide + 0.004, h.browY + 0.032 - v * 0.026, deep + 0.004, h.midZ], head, 0.32).hem(0.004), M.cloth(band, "silk", true));
  // Flaps down the neck and across the chin.
  k.add("cap-flap", k.ring(48, 12, 1.12, PI * 2 - 1.12, (v, a) => [wide + 0.004 + v * 0.016, h.browY + 0.012 - v * (0.15 + 0.03 * -Math.cos(a)), deep + 0.004 + v * 0.014, h.midZ - v * 0.01], (_u, v) => [[k.t.bone("head"), 1 - v * 0.6], [k.t.bone("neck"), v * 0.6]], 0.32), stuff);
}

/** The head of a big cat worn as a hood: the man looks out from between its jaws. */
export function beastHood(k: Kit, pelt: Stuff, plumes: string | null) {
  const h = k.headSize, head = k.bone("head"), wide = h.half + 0.024, deep = (h.front - h.back) / 2 + 0.024, cy = h.browY + 0.012, bone = M.plain("#efe6cf", 0.4), dark = M.plain("#1a100c", 0.6), pink = M.plain("#6d2a24", 0.55);
  pelt.mat.side = THREE.DoubleSide;
  // Skull and cheeks, open at the face.
  const s = k.ring(96, 60, -PI, PI, (v, a) => {
    if (v < 0.5) {
      const f = (v / 0.5) * (PI / 2), brow = 0.016 * Math.exp(-(((Math.abs(a) - 0.5) / 0.25) ** 2)) * Math.sin(f) ** 4;
      return [(wide + brow) * Math.sin(f), cy + (h.top + 0.026 - cy) * Math.cos(f), (deep + brow) * Math.sin(f), h.midZ];
    }
    const d = (v - 0.5) / 0.5, ruff = 0.014 * Math.sin(d * PI);
    return [wide + ruff - 0.01 * d, cy - d * (cy - h.chinY + 0.05), deep + ruff * 0.6 - 0.012 * d * smooth(-Math.cos(a), 0, 1), h.midZ];
  }, (_u, v) => [[k.t.bone("head"), 1 - smooth(v, 0.75, 1) * 0.4], [k.t.bone("neck"), smooth(v, 0.75, 1) * 0.4]], pelt.size);
  const open: number[] = [];
  for (let i = 0; i < s.count; i++) {
    const x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2];
    open.push(z < h.midZ ? 1 : (Math.hypot(x / 0.074, (y - (h.eyeY - 0.03)) / 0.078) - 1) * 0.06);
  }
  k.add("hood", s.clip(open).hem(0.006), pelt);
  k.add("hood-lip", s.piping(0.005, (_x, _y, z) => z > h.midZ), pink);
  // Upper jaw jutting over the brow.
  const y0 = h.browY + 0.034, z0 = h.midZ + deep - 0.02;
  const muzzle = k.sheet(28, 18, (u, v) => {
    const a = (u - 0.5) * PI * 1.06, r = 1 - 0.3 * v, tip = Math.sqrt(Math.max(0, 1 - Math.max(0, v - 0.72) ** 2 / 0.0784));
    return [Math.sin(a) * 0.066 * r * tip, y0 - 0.014 + Math.cos(a) * 0.046 * (1 - 0.25 * v) * tip + v * -0.004, z0 + v * 0.098];
  }, head, 0.2, pelt.size);
  k.add("muzzle", muzzle, pelt);
  k.stud("head", new THREE.SphereGeometry(0.056, 20, 10).scale(1, 0.18, 1), pink, 0, y0 - 0.013, z0 + 0.034);
  k.stud("head", new THREE.SphereGeometry(0.0165, 14, 10).scale(1.25, 0.8, 0.8), dark, 0, y0 + 0.014, z0 + 0.094);
  const tooth = (x: number, y: number, z: number, len: number, up = false) => k.stud("head", new THREE.ConeGeometry(len * 0.24, len, 8).rotateX(up ? 0 : PI).translate(0, up ? len / 2 : -len / 2, 0), bone, x, y, z, [up ? -0.1 : 0.12, 0, 0]);
  for (const sign of [-1, 1]) {
    tooth(sign * 0.033, y0 - 0.017, z0 + 0.082, 0.034);
    for (let i = 0; i < 3; i++) tooth(sign * (0.007 + i * 0.0085), y0 - 0.017, z0 + 0.093 - i * 0.002, 0.012);
    for (let i = 0; i < 3; i++) tooth(sign * (0.045 + i * 0.006), y0 - 0.017, z0 + 0.055 - i * 0.022, 0.016);
    // Eyes and ears of the beast.
    k.stud("head", new THREE.SphereGeometry(0.0125, 14, 10), new THREE.MeshPhysicalMaterial({ color: "#d9a520", roughness: 0.15, clearcoat: 1 }), sign * 0.041, h.top - 0.032, h.midZ + deep * 0.79);
    k.stud("head", new THREE.SphereGeometry(0.006, 10, 8), dark, sign * 0.0425, h.top - 0.032, h.midZ + deep * 0.79 + 0.0085);
    k.stud("head", new THREE.TorusGeometry(0.0135, 0.0045, 6, 16).scale(1.2, 0.85, 1), dark, sign * 0.041, h.top - 0.032, h.midZ + deep * 0.79 + 0.002, [0, sign * 0.35, 0]);
    const ear = k.sheet(10, 8, (u, v) => {
      const a = (u - 0.5) * PI * 1.25, r = Math.sqrt(1 - v * v * 0.96);
      return [sign * (0.072 + 0.0) + Math.sin(a) * 0.029 * r + sign * v * 0.018, h.top - 0.014 + v * 0.058, h.midZ + 0.012 - Math.cos(a) * 0.02 * r];
    }, head, 0.07, pelt.size);
    k.add("ear", ear, pelt);
  }
  // Lower jaw strapped under the chin.
  k.add("jaw", k.sheet(26, 8, (u, v) => {
    const a = (u - 0.5) * PI * 1.1;
    return [Math.sin(a) * (0.058 + v * 0.007), h.chinY - 0.018 - v * 0.028, h.midZ + 0.03 + Math.cos(a) * (0.092 - v * 0.016)];
  }, head, 0.2, pelt.size).hem(0.006), pelt);
  for (const sign of [-1, 1]) {
    tooth(sign * 0.029, h.chinY - 0.019, h.midZ + 0.108, 0.024, true);
    for (let i = 0; i < 2; i++) tooth(sign * (0.006 + i * 0.01), h.chinY - 0.019, h.midZ + 0.118, 0.009, true);
  }
  if (plumes) {
    feathers(k, plumes, { x: 0, y: h.top + 0.005, z: h.midZ - 0.05 }, { count: 15, long: 0.44, lean: -0.75, spread: 1.7 });
    feathers(k, "#b3271e", { x: 0, y: h.top + 0.008, z: h.midZ - 0.04 }, { count: 11, long: 0.16, lean: -0.55, spread: 1.6 });
  }
}

/** A horsehair tassel: strands spring up from one point and fall all the way round. */
function tassel(k: Kit, color: string, at: { x: number; y: number; z: number }, long: number) {
  const m = M.fur(color, "none", true), n = 46;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, wide = 0.55 + 0.45 * Math.abs(Math.sin(i * 7.7)), len = long * (0.8 + 0.3 * Math.abs(Math.sin(i * 3.1)));
    k.add("tassel", k.sheet(1, 8, (u, v) => {
      const out = 0.034 * wide * Math.sin(Math.min(1, v * 1.7) * PI * 0.5), y = at.y + 0.022 * Math.sin(Math.min(1, v * 2.4) * PI * 0.62) - Math.max(0, v - 0.22) * len, w = (u - 0.5) * 0.0085 * (1 - v * 0.55);
      return [at.x + Math.sin(a) * out + Math.cos(a) * w, y, at.z + Math.cos(a) * out - Math.sin(a) * w];
    }, k.bone("head"), 0.03, m.size), m);
  }
}

/** A fan of feathers growing from one spot. `lean` tips it back, `spread` opens the fan. */
export function feathers(k: Kit, color: string, at: { x: number; y: number; z: number }, o: { count: number; long: number; lean: number; spread: number; bone?: string; darkTip?: boolean }) {
  const s = new Surface(), hold = k.bone(o.bone ?? "head");
  for (let i = 0; i < o.count; i++) {
    const t = o.count === 1 ? 0 : i / (o.count - 1) - 0.5, side = t * o.spread, long = o.long * (1 - Math.abs(t) * 0.35) * (0.92 + 0.16 * Math.abs(Math.sin(i * 7.3)));
    const rows = 12, w = Math.min(0.03, o.long * 0.075), base = s.count;
    let p = new THREE.Vector3(at.x, at.y, at.z), tip = o.lean * 0.25;
    for (let r = 0; r <= rows; r++) {
      const v = r / rows, dir = new THREE.Vector3(Math.sin(side), Math.cos(side) * Math.cos(tip), Math.cos(side) * Math.sin(tip)).normalize();
      const across = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 0, 1)).normalize(), n = new THREE.Vector3().crossVectors(across, dir);
      const width = w * Math.min(1, 0.25 + v * 3) * Math.sqrt(Math.max(0.02, 1 - v ** 3)), ragged = Math.sin(r * 5 + i) * 0.0015;
      for (const c of [-1, 0, 1]) s.point([p.x + across.x * width * c, p.y + across.y * width * c, p.z + across.z * width * c + (c ? -0.12 * width : 0) + ragged * c], [n.x, n.y, n.z], (c + 1) * 0.06 + i * 0.13, v * 0.8, hold, o.darkTip && v > 0.7 ? 0.1 : 1);
      p = p.clone().addScaledVector(dir, long / rows);
      tip += (o.lean * 1.15) / rows;
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) {
      const a = base + r * 3 + c;
      s.tri.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
    }
  }
  const m = M.fur(color, "none", true);
  m.mat.roughness = 0.6;
  k.add("feathers", s.smoothNormals(), m);
}
