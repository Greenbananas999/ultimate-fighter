/** Eyes, hair and beards, all fitted to whatever head shape the fighter was given. */
import * as THREE from "three";
import type { Body } from "./body";
import { humanData, picture } from "./data";
import type { Kit } from "./kit";
import * as M from "./materials";
import { Surface, type Hold } from "./surface";
import { eachSide } from "./tailor";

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

export type HairStyle = "none" | "shaved" | "cropped" | "short" | "long" | "tied" | "topknot" | "braids" | "sidebraids" | "curly" | "tail";
export type BeardStyle = "none" | "stubble" | "short" | "full" | "long" | "moustache" | "goatee";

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
  const strands = (name: string, comb = false) => k.add("hair", fitted(body, `hair/${name}`, head), M.strands(`hair-${name}`, color, comb));
  switch (style) {
    case "none": break;
    case "shaved": k.fur("scalp", scalp(), color, { length: 0.0025, layers: 3, off: 0.0006, droop: 0, hold: head }); break;
    case "cropped": k.fur("scalp", scalp(), color, { length: 0.009, layers: 7, off: 0.001, droop: 0.25, hold: head }); break;
    case "curly": k.fur("scalp", scalp(), color, { length: 0.02, layers: 10, off: 0.001, droop: 0, hold: head }); break;
    case "short": strands("short02"); k.fur("scalp", scalp(-0.004), color, { length: 0.005, layers: 3, off: 0.001, droop: 0.2, hold: head }); break;
    case "long": strands("long01", true); k.fur("scalp", scalp(0.004), color, { length: 0.005, layers: 3, off: 0.001, droop: 0.2, hold: head }); break;
    case "tied": strands("ponytail01"); break;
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
      // Long hair escaping from under a helmet, in a few heavy locks.
      for (const x of [-0.05, -0.025, 0, 0.025, 0.05]) rope(k, color, [[x * 0.8, h.eyeY - 0.06, h.back + 0.014], [x, k.t.y.neck + 0.01, h.back + 0.002], [x * 1.25, k.t.y.neck - 0.08, h.back - 0.02], [x * 1.3, k.t.y.neck - 0.17 - Math.abs(x), h.back - 0.026]], 0.015, 5);
      break;
  }
}

/** Beards grow as layers of hair over the jaw; longer ones hang from the chin. */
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
    if (style === "moustache" || style === "goatee") {
      const lip = Math.min(tash - y, y - mouthY - 0.002 + a * 0.5, 0.04 - a), chin = Math.min(0.02 - a - 0.25 * Math.max(0, y - h.chinY - 0.012), mouthY - 0.012 - y, y - h.chinY + 0.018);
      f = style === "goatee" ? Math.max(lip, chin) : lip;
    }
    return f;
  } });
  const [long, layers, fade] = { stubble: [0.0016, 4, 0.014], short: [0.008, 9, 0.011], full: [0.022, 14, 0.008], long: [0.03, 16, 0.008], moustache: [0.008, 9, 0.006], goatee: [0.014, 11, 0.007] }[style];
  k.fur("beard", field, color, { length: long, layers, sparse: style === "stubble", off: 0.0006, droop: style === "stubble" ? 0.1 : 0.85, fade, hold: head });
  if (style === "long") {
    for (const [x, len] of [[-0.022, 0.1], [0, 0.15], [0.022, 0.1]]) rope(k, color, [[x, h.chinY - 0.004, h.eyeZ - 0.012], [x * 1.1, h.chinY - 0.035, h.eyeZ + 0.004], [x * 0.9, h.chinY - 0.035 - len * 0.5, h.eyeZ + 0.004], [x * 0.7, h.chinY - 0.035 - len, h.eyeZ - 0.004]], x ? 0.0145 : 0.018, x ? 3 : 5);
  }
}
