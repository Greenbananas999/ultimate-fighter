/** Eyes, hair and beards, all fitted to whatever head shape the fighter was given. */
import * as THREE from "three";
import type { Body } from "./body";
import { humanData, picture } from "./data";
import type { Kit } from "./kit";
import * as M from "./materials";
import { Surface, type Hold } from "./surface";
import { eachSide } from "./tailor";
import { cluster } from "./worldwear";

const smooth = THREE.MathUtils.smoothstep;

/** Fit a packed item (hair, eyes...) onto this body. */
export function fitted(body: Body, name: string, hold: Hold): Surface {
  const f = humanData().fits.get(name);
  if (!f) throw new Error(`No such item: ${name}`);
  const p = body.pos, s = new Surface(), raw = new Float32Array(f.count * 3);
  const size = f.scale.map(([a, b, den], k) => Math.abs(p[a * 3 + k] - p[b * 3 + k]) / den);
  for (let i = 0; i < f.count; i++) for (let k = 0; k < 3; k++) {
    let x = f.off[i * 3 + k] * size[k];
    for (let c = 0; c < 3; c++) x += p[f.refs[i * 3 + c] * 3 + k] * f.w[i * 3 + c];
    raw[i * 3 + k] = x;
  }
  const made = new Map<number, number>();
  for (let t = 0; t < f.tri.length; t++) {
    const v = f.tri[t], u = f.triUV[t], key = v * 65536 + u;
    let id = made.get(key);
    if (id === undefined) made.set(key, (id = s.point(raw.subarray(v * 3, v * 3 + 3), [0, 1, 0], f.uv[u * 2], f.uv[u * 2 + 1], hold)));
    s.tri.push(id);
  }
  return s.smoothNormals();
}

export function eyeMaterial(colour: "brown" | "blue") {
  return new THREE.MeshPhysicalMaterial({ map: picture(`eyes-${colour}`), roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 });
}

export type HairStyle = "none" | "shaved" | "cropped" | "short" | "long" | "tied" | "topknot" | "braids" | "sidebraids" | "curly" | "tail" | "wildtail";
export type BeardStyle = "none" | "stubble" | "short" | "full" | "long" | "moustache" | "goatee" | "handlebar" | "chincurtain" | "fuses";

/** A braid or ponytail: a tapering rope of hair along a path, swinging from the head. */
function rope(k: Kit, color: string, pts: [number, number, number][], thick: number, plaits: number) {
  const path = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), rows = 48, cols = 12, m = M.fur(color), up = new THREE.Vector3(0, 0, 1);
  const s = k.sheet(cols, rows, (u, v) => {
    const c = path.getPoint(v), t = path.getTangent(v), a = u * Math.PI * 2, side = new THREE.Vector3().crossVectors(t, up).normalize(), out = new THREE.Vector3().crossVectors(side, t);
    const knot = plaits ? 0.78 + 0.32 * Math.abs(Math.sin(v * plaits * Math.PI + (Math.cos(a) > 0 ? 0 : Math.PI / 2))) : 1, r = thick * (1 - v * 0.55) * knot * (v > 0.94 ? (1 - v) / 0.06 : 1);
    return [c.x + side.x * Math.cos(a) * r + out.x * Math.sin(a) * r, c.y + side.y * Math.cos(a) * r + out.y * Math.sin(a) * r, c.z + side.z * Math.cos(a) * r + out.z * Math.sin(a) * r];
  }, (_u, v) => [[k.t.bone("head"), 1 - smooth(v, 0.35, 1) * 0.7], [k.t.bone("chest"), smooth(v, 0.35, 1) * 0.7]], 0.3, m.size);
  k.add("braid", s, m);
}

/** One lock of hair: a flat, slightly curved strip along a path, wide at the root and thin at the tip. */
interface Lock {
  path: THREE.Vector3[];
  /** Which way is "out" at the root and the tip. */
  out: [THREE.Vector3, THREE.Vector3];
  width: number;
  shade: number;
}
function locks(k: Kit, name: string, color: string, list: Lock[], hold: (v: number) => Hold) {
  const all = new Surface(), rows = 16, cols = 4;
  list.forEach((l, n) => {
    const curve = new THREE.CatmullRomCurve3(l.path), pick = (n * 5) % 4, up = new THREE.Vector3();
    const s = k.sheet(cols, rows, (u, v) => {
      const c = curve.getPoint(v), dir = curve.getTangent(v), x = (u - 0.5) * 2;
      up.lerpVectors(l.out[0], l.out[1], v).normalize();
      const side = new THREE.Vector3().crossVectors(dir, up).normalize(), w = l.width * 0.5 * (0.7 + 0.5 * Math.sin(Math.min(1, v * 1.6) * Math.PI * 0.6)) * (1 - smooth(v, 0.55, 1) * 0.72);
      return [c.x + side.x * x * w - up.x * x * x * w * 0.35, c.y + side.y * x * w - up.y * x * x * w * 0.35, c.z + side.z * x * w - up.z * x * x * w * 0.35];
    }, (_u, v) => hold(v));
    for (let i = 0; i < s.count; i++) {
      const u = (i % (cols + 1)) / cols, v = Math.floor(i / (cols + 1)) / rows;
      s.uv[i * 2] = (pick + 0.04 + u * 0.92) / 4;
      s.uv[i * 2 + 1] = 1 - v;
      s.tint[i * 2] = l.shade * (0.62 + 0.38 * smooth(v, 0, 0.3)) * (1 - 0.18 * Math.abs(u * 2 - 1));
    }
    all.append(s);
  });
  k.add(name, all, M.lockHair(color));
}

/** Long loose hair, parted in the middle and combed back over the skull, falling to the shoulders. */
function longHair(k: Kit, color: string) {
  const h = k.headSize, y = k.t.y, cy = h.browY + 0.012, tall = h.top - cy, deep = (h.front - h.back) / 2, list: Lock[] = [], n = 22;
  const onSkull = (d: THREE.Vector3, off: number) => new THREE.Vector3(d.x * (h.half + off), cy + d.y * (tall + off), h.midZ + d.z * (deep + off));
  for (let layer = 0; layer < 3; layer++) for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const t = (i + (layer * 0.33 + (side > 0 ? 0.17 : 0))) / n, wild = Math.sin(i * 12.9 + layer * 7.7 + side) * 0.5 + 0.5, off = 0.005 + layer * 0.0055 + wild * 0.003;
    // Root along the parting, forehead to crown; the other end somewhere from the temple round to the nape.
    const lean = 0.98 - t * 1.75, root = new THREE.Vector3(side * 0.07, Math.cos(lean), Math.sin(lean)).normalize(), a = 1.12 + (Math.PI - 1.05) * Math.min(1, t * 1.08), edge = new THREE.Vector3(side * Math.sin(a), -0.04, Math.cos(a)).normalize();
    const path = [0, 0.25, 0.5, 0.75, 1].map((u) => onSkull(root.clone().lerp(edge, u).normalize(), off * (0.4 + 0.6 * u) + 0.004 * Math.sin(u * Math.PI)));
    const last = path[4], back = smooth(a, 1.2, 2.4), fall = (y.neck - 0.11 - 0.05 * back - wild * 0.1), wave = (0.007 + 0.005 * layer) * Math.sin(i * 3.3 + layer * 2.1);
    // Down past the ear and jaw, in at the neck, out over the shoulder.
    const drop = last.y - fall, z = (u: number) => last.z - 0.018 * u - 0.012 * back * u * u + wave;
    path.push(new THREE.Vector3(last.x * (1 - 0.06 * back) + side * 0.006 * (1 - back) + wave, last.y - drop * 0.35, z(0.35) + wave * 0.8), new THREE.Vector3(last.x * 0.98 + side * 0.012 * (1 - back) - wave * 1.4, last.y - drop * 0.68, z(0.7) - 0.02 * back - wave), new THREE.Vector3(last.x * 1.02 + side * 0.03 * (1 - back) + wave * 2.6, fall, z(1) + 0.03 * (1 - back) - 0.045 * back));
    const outward = new THREE.Vector3(side * Math.sin(a), 0.15, Math.cos(a)).normalize();
    list.push({ path, out: [root.clone().add(new THREE.Vector3(side * 0.3, 0, 0)).normalize(), outward], width: 0.034 - layer * 0.006 - wild * 0.007, shade: (0.5 + layer * 0.22) * (0.78 + 0.42 * wild) });
  }
  const head = k.t.bone("head"), chest = k.t.bone("chest");
  locks(k, "long-hair", color, list, (v) => [[head, 1 - smooth(v, 0.5, 1) * 0.65], [chest, smooth(v, 0.5, 1) * 0.65]]);
}

export function hairdo(k: Kit, style: HairStyle, color: string) {
  const h = k.headSize, head = k.bone("head"), body = k.body;
  /** The part of the scalp hair grows on, up to the hairline. */
  const scalp = (line = 0) => k.t.pattern({ parts: ["head"], also: (_i, x, y, z) => {
    const front = h.browY + 0.047 + line + Math.abs(x) * 0.1, side = h.eyeY + 0.012, back = h.chinY + 0.008, d = (z - h.midZ) / (h.front - h.midZ);
    const edge = d > 0.35 ? THREE.MathUtils.lerp(side + 0.03, front, smooth(d, 0.35, 0.75)) : d > -0.25 ? side + 0.012 * smooth(d, -0.25, 0.35) : THREE.MathUtils.lerp(back, side, smooth(d, -0.9, -0.25));
    // Clear round the ears.
    const ear = Math.hypot((z - h.midZ + 0.004) / 0.026, (y - h.eyeY + 0.014) / 0.034) - 1;
    return Math.min(y - edge, Math.abs(x) > h.half * 0.75 ? ear * 0.02 : 1);
  } });
  const strands = (name: string) => k.add("hair", fitted(body, `hair/${name}`, head), M.strands(`hair-${name}`, color));
  switch (style) {
    case "none": break;
    case "shaved": k.fur("scalp", scalp(), color, { length: 0.0025, layers: 3, off: 0.0006, droop: 0, hold: head }); break;
    case "cropped": k.fur("scalp", scalp(), color, { length: 0.009, layers: 7, off: 0.001, droop: 0.25, hold: head }); break;
    case "curly": k.fur("scalp", scalp(), color, { length: 0.02, layers: 10, off: 0.001, droop: 0, hold: head }); break;
    case "short": strands("short02"); k.fur("scalp", scalp(-0.004), color, { length: 0.005, layers: 3, off: 0.001, droop: 0.2, hold: head }); break;
    case "long":
      k.fur("scalp", scalp(-0.002), color, { length: 0.004, layers: 4, off: 0.0006, droop: 0.2, fade: 0.01, hold: head });
      longHair(k, color);
      break;
    case "tied": strands("ponytail01"); break;
    case "wildtail": {
      // Never cut: tied up roughly behind, with loose ends round the face and nape.
      strands("ponytail01");
      const list: Lock[] = [];
      for (let i = 0; i < 44; i++) {
        const side = i % 2 ? 1 : -1, u = Math.floor(i / 2) / 21, wild = Math.sin(i * 9.1), a = side * (0.55 + u * 2.4), r = h.half + 0.006, deep = (h.front - h.back) / 2 + 0.006, top = h.browY + 0.05 + 0.012 * wild;
        const len = (Math.abs(a) < 0.9 ? 0.085 : 0.15) + 0.035 * wild, out = new THREE.Vector3(Math.sin(a), 0.1, Math.cos(a)).normalize();
        const at = (down: number, off: number) => new THREE.Vector3(Math.sin(a + wild * down * 0.8) * (r + off), top - down, h.midZ + Math.cos(a + wild * down * 0.8) * (deep + off));
        list.push({ path: [at(-0.02, -0.004), at(len * 0.35, 0.011), at(len * 0.7, 0.012 + 0.008 * wild), at(len, 0.018 + 0.012 * wild)], out: [out, out], width: 0.0095 + 0.004 * wild, shade: 0.8 + 0.25 * wild });
      }
      locks(k, "loose-hair", color, list, () => head);
      break;
    }
    case "topknot": {
      k.fur("scalp", scalp(), color, { length: 0.006, layers: 5, off: 0.001, droop: 0.1, hold: head });
      rope(k, color, [[0, h.top - 0.012, h.midZ - 0.05], [0, h.top + 0.034, h.midZ - 0.05], [0, h.top + 0.04, h.midZ - 0.01], [0, h.top + 0.014, h.midZ + 0.03]], 0.016, 0);
      break;
    }
    case "braids":
    case "sidebraids":
      if (style === "braids") k.fur("scalp", scalp(), color, { length: 0.008, layers: 6, off: 0.001, droop: 0.3, hold: head });
      eachSide((_s, sign) => rope(k, color, [[sign * (h.half - 0.004), h.eyeY - 0.03, h.midZ - 0.012], [sign * (h.half + 0.004), h.chinY + 0.004, h.midZ - 0.006], [sign * (h.half + 0.018), k.t.y.neck - 0.045, h.midZ + 0.045], [sign * (h.half + 0.012), k.t.y.neck - 0.15, h.midZ + 0.085]], 0.012, 9));
      break;
    case "tail":
      // Long hair escaping from under a helmet and lying down the back.
      locks(k, "tail", color, Array.from({ length: 21 }, (_, i) => {
        const u = (i % 11) / 10 - 0.5, under = i > 10, wild = Math.sin(i * 9.7), x = u * 0.13, z = h.back + 0.02 + u * u * 0.12, down = k.t.y.neck - 0.2 + Math.abs(u) * 0.12 + wild * 0.02, back = under ? 0 : 0.008;
        return {
          path: [new THREE.Vector3(x * 0.85, h.eyeY - 0.045, z), new THREE.Vector3(x, h.chinY + 0.01, z - 0.016 - back), new THREE.Vector3(x * 1.1 + wild * 0.004, k.t.y.neck - 0.03, z - 0.05 - back), new THREE.Vector3(x * 1.25 - wild * 0.006, down, z - 0.085 - back)],
          out: [new THREE.Vector3(u, 0, -1).normalize(), new THREE.Vector3(u, 0.2, -1).normalize()], width: 0.036, shade: (under ? 0.6 : 0.95) + wild * 0.12,
        };
      }), (v) => [[k.t.bone("head"), 1 - v * 0.8], [k.t.bone("chest"), v * 0.8]]);
      break;
  }
}

/** Beards grow as layers of hair over the jaw; longer ones hang from the chin. Stubble is only a shadow on the skin. */
export function beard(k: Kit, style: BeardStyle, color: string) {
  if (style === "none") return;
  const h = k.headSize, face = h.eyeY - h.chinY, head = k.bone("head");
  const mouthY = h.chinY + face * 0.39, noseY = h.chinY + face * 0.57;
  const field = k.t.pattern({ parts: ["head"], also: (_i, x, y, z) => {
    const a = Math.abs(x), d = (z - h.midZ) / (h.front - h.midZ);
    // Moustache under the nose, drooping to the corners of the mouth; then the cheek line climbs to the sideburns.
    const tash = noseY - 0.001 - 0.02 * smooth(a, 0.012, 0.042), cheek = mouthY + 0.002 + (noseY + 0.05 - mouthY) * Math.max(0, (a - 0.028) / 0.042) ** 1.35;
    const upper = Math.max(tash - (a > 0.05 ? 1 : 0), cheek), lower = y - (h.chinY - 0.03 + 0.022 * smooth(d, 0.35, 0));
    let f = Math.min(upper - y, lower, (d + 0.02) * 0.09, (Math.hypot(a / 0.026, (y - mouthY) / 0.0085) - 1) * 0.0085);
    if (style === "moustache" || style === "goatee" || style === "handlebar") {
      const lip = Math.min(tash - y, y - mouthY - 0.002 + a * 0.5, 0.04 - a), chin = Math.min(0.02 - a - 0.25 * Math.max(0, y - h.chinY - 0.012), mouthY - 0.012 - y, y - h.chinY + 0.018);
      f = style === "goatee" ? Math.max(lip, chin) : lip;
    }
    // A beard along the jaw and under the chin, with the lips and cheeks shaved clean.
    if (style === "chincurtain") f = Math.min(f, mouthY - 0.013 + Math.max(0, a - 0.026) * 5 - y);
    return f;
  } });
  if (style === "stubble") {
    k.shadow = field;
    return;
  }
  const [long, layers, fade] = { short: [0.008, 9, 0.011], full: [0.016, 10, 0.012], long: [0.018, 10, 0.012], moustache: [0.008, 9, 0.006], goatee: [0.014, 11, 0.007], handlebar: [0.009, 9, 0.006], chincurtain: [0.017, 11, 0.009], fuses: [0.018, 10, 0.012] }[style];
  k.fur("beard", field, color, { length: long, layers, off: 0.0006, droop: 0.85, fade, hold: head });
  if (style === "handlebar") {
    // Thick locks combed out from under the nose, down past the mouth and up again at the tips.
    const list: Lock[] = [], z = (x: number) => h.eyeZ + 0.017 - (Math.abs(x) / 0.05) ** 2 * 0.017;
    for (const side of [-1, 1]) for (let i = 0; i < 11; i++) {
      const u = i / 10, wild = Math.sin(i * 7.7 + side), x0 = 0.003 + u * 0.019, low = noseY - 0.007 - u * 0.004, end = 0.053 + 0.006 * wild;
      const at = (x: number, y: number, lift: number) => new THREE.Vector3(side * x, y, z(x) + lift);
      list.push({ path: [at(x0, low, 0), at(x0 + 0.014, low - 0.012 - (1 - u) * 0.006, 0.006), at(0.043, mouthY - 0.004 - (1 - u) * 0.008, 0.008), at(end, mouthY - 0.004 + wild * 0.003, 0.009)], out: [new THREE.Vector3(0, 0.4, 1).normalize(), new THREE.Vector3(side * 0.6, 0.3, 1).normalize()], width: 0.014, shade: 0.85 + 0.25 * wild });
    }
    locks(k, "moustache-locks", color, list, () => head);
  }
  if (style === "full" || style === "long" || style === "fuses") {
    // Loose locks over the fur, falling from the jaw and gathering at the chin.
    const p = k.body.pos, nor = k.body.normal, list: Lock[] = [];
    let turn = 0;
    for (let i = 0; i < k.t.n; i++) {
      if (field[i] < 0.004 || (turn = (turn + 0.37) % 1) > 0.42) continue;
      const root = new THREE.Vector3().fromArray(p, i * 3), out = new THREE.Vector3().fromArray(nor, i * 3), a = Math.abs(root.x), low = smooth(mouthY - root.y, -0.02, 0.03), wild = Math.sin(i * 7.7);
      const len = (style === "fuses" ? 0.07 + 0.12 * low * (1 - a * 8) : style === "long" ? 0.05 + 0.075 * low * (1 - a * 9) : 0.026 + 0.026 * low * (1 - a * 7)) * (0.85 + 0.25 * wild);
      if (len < 0.012) continue;
      const tip = new THREE.Vector3(root.x * (1 - 0.35 * low) + wild * 0.004, root.y - len, root.z + 0.012 * low + out.z * 0.006), mid = root.clone().lerp(tip, 0.45).addScaledVector(out, 0.009 + 0.005 * low);
      list.push({ path: [root.clone().addScaledVector(out, 0.001), mid, tip], out: [out, new THREE.Vector3(out.x, 0.1, out.z + 0.4).normalize()], width: 0.0125, shade: 0.8 + 0.3 * wild });
    }
    locks(k, "beard-locks", color, list, () => head);
  }
  if (style === "fuses") {
    // Plaited into tails tied with ribbon; slow fuses hang smouldering from under the hat.
    const ribbon = cluster(k, "head", M.cloth("#8c2a22", "silk")), cord = cluster(k, "head", M.cloth("#7a6a4c", "linen")), embers = cluster(k, "head", new THREE.MeshStandardMaterial({ color: "#2a0d04", emissive: "#ff5a14", emissiveIntensity: 2.6, roughness: 1 }));
    for (const [x, len] of [[-0.05, 0.13], [-0.027, 0.17], [0, 0.2], [0.027, 0.16], [0.05, 0.14]]) {
      const z = h.eyeZ - Math.abs(x) * 0.5, y0 = h.chinY + Math.abs(x) * 0.5, pts: [number, number, number][] = [[x, y0 - 0.004, z - 0.01], [x * 1.15, y0 - 0.04, z + 0.012], [x * 1.3, y0 - 0.04 - len * 0.5, z + 0.016], [x * 1.45, y0 - 0.04 - len, z + 0.01]];
      rope(k, color, pts, 0.0165, 5);
      ribbon.put(new THREE.TorusGeometry(0.0085, 0.0042, 8, 16).rotateX(Math.PI / 2), x * 1.4, y0 - 0.03 - len * 0.8, z + 0.0125);
      for (const s of [-1, 1]) ribbon.put(new THREE.SphereGeometry(0.0065, 8, 6).scale(1.5, 0.8, 0.5), x * 1.4 + s * 0.012, y0 - 0.028 - len * 0.8, z + 0.021, [0, 0, s * 0.5]);
    }
    for (const s of [-1, 1]) for (const [d, len] of [[0.02, 0.13], [-0.012, 0.1]]) {
      const x = s * (h.half + 0.008), z = h.midZ + 0.03 + d, end = new THREE.Vector3(x + s * 0.018, h.browY - len, z + 0.02);
      cord.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x, h.browY + 0.03, z), new THREE.Vector3(x + s * 0.012, h.browY - len * 0.4, z + 0.004), end]), 16, 0.0032, 7), 0, 0, 0);
      embers.put(new THREE.SphereGeometry(0.0042, 10, 8), end.x, end.y, end.z);
    }
    for (const c of [ribbon, cord, embers]) c.done();
  }
  if (style === "long") {
    for (const [x, len] of [[-0.022, 0.1], [0, 0.15], [0.022, 0.1]]) rope(k, color, [[x, h.chinY - 0.004, h.eyeZ - 0.012], [x * 1.1, h.chinY - 0.035, h.eyeZ + 0.004], [x * 0.9, h.chinY - 0.035 - len * 0.5, h.eyeZ + 0.004], [x * 0.7, h.chinY - 0.035 - len, h.eyeZ - 0.004]], x ? 0.0145 : 0.018, x ? 3 : 5);
  }
}
