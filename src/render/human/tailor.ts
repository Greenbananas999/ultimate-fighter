/**
 * The tailor: measures a body and cuts clothes and armour to fit it.
 *  - `shell` copies part of the skin, moves it outwards and trims it to a pattern (tunics, sleeves,
 *    trousers, boots, cuirasses, greaves, single bands of plate).
 *  - `skirt` hangs cloth or strips from the belt (tunic hems, robes, leather strips, plate skirts).
 * All lengths are metres.
 */
import * as THREE from "three";
import type { Body, Side } from "./body";
import { SIDES } from "./body";
import { Surface, type Hold } from "./surface";

export type LimbPart = "shoulder" | "forearm" | "thigh" | "shin";
/** Which way round each part of the body the cloth is wrapped. */
type Chart = "torso" | "head" | "armR" | "armL" | "legR" | "legL";
const CHARTS: Chart[] = ["torso", "head", "armR", "armL", "legR", "legL"];

/** A pattern piece. Leave a line out and the piece carries on past it. */
export interface Cut {
  /** Which parts of the body the piece covers. Default: the torso and arms. */
  parts?: ("torso" | "arms" | "legs" | "head" | Chart)[];
  /** Neckline: this far above (+) or below (-) the base of the neck. */
  neck?: number;
  /** A V or scoop at the front of the neckline, this deep. */
  scoop?: number;
  /** Sleeve length measured from the shoulder joint; `armhole` cuts it off at the shoulder (bigger = wider shoulders). */
  sleeve?: number;
  armhole?: number;
  /** Arm piece that starts this far from the shoulder joint. */
  sleeveFrom?: number;
  /** Lowest and highest points, as heights above the ground. */
  bottom?: number;
  top?: number;
  /** Leg pieces: where they start and end, measured down from the hip joint. */
  legFrom?: number;
  leg?: number;
  /** Anything else: extra distance function (above zero = keep). */
  also?: (i: number, x: number, y: number, z: number) => number;
}

export interface ShellOptions {
  /** How far off the skin (metres), possibly different at each point. */
  off: number | ((i: number, x: number, y: number, z: number) => number);
  /** Smooths away muscles so cloth and plate hang instead of clinging (0 = skin-tight, 12 = hides everything). */
  smooth?: number;
  /** Size of one repeat of the material's pattern. */
  tile?: number;
  /** Thickness shown at the edges. */
  hem?: number;
  /** Stiff piece: carried by these bones only. */
  hold?: Hold;
  /** Creases: how far each spot is pushed out (+) or in (-). Makes the piece four times finer. */
  folds?: (x: number, y: number, z: number) => number;
  /** Hair only: brightness and thickness at each skin point. */
  tint?: (i: number) => [number, number];
}

export class Tailor {
  readonly n: number;
  readonly arm: Record<Side, Float32Array>;
  readonly leg: Record<Side, Float32Array>;
  readonly head: Float32Array;
  /** How far down the arm or leg each point is, from the shoulder or hip joint. */
  readonly along: { arm: Record<Side, Float32Array>; leg: Record<Side, Float32Array> };
  readonly bone: (name: string) => number;
  private neighbours: number[][];
  private skins = new Map<string, Float32Array>();
  /** Useful heights. */
  readonly y: { neck: number; shoulder: number; armpit: number; chest: number; waist: number; belt: number; hip: number; knee: number; ankle: number; crown: number };
  readonly length: { upper: number; arm: number; thigh: number; leg: number };

  constructor(readonly body: Body) {
    const d = body.data, n = (this.n = d.body);
    this.bone = (name) => {
      const i = d.bones.indexOf(name);
      if (i < 0) throw new Error(`No bone called ${name}`);
      return i;
    };
    const share = (test: (name: string) => boolean) => {
      const mine = d.bones.map(test), out = new Float32Array(n);
      for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) if (mine[d.bone[i * 4 + k]]) out[i] += d.weight[i * 4 + k] / 255;
      return out;
    };
    const armOf = (s: Side) => share((b) => b.endsWith(`.${s}`) && /^(upper|fore|twist|hand|finger)/.test(b));
    const legOf = (s: Side) => share((b) => b.endsWith(`.${s}`) && /^(thigh|shin|foot)/.test(b));
    this.arm = { R: armOf("R"), L: armOf("L") };
    this.leg = { R: legOf("R"), L: legOf("L") };
    this.head = share((b) => b === "head" || b === "neck");
    this.along = { arm: { R: this.measure("upper.R", "fore.R", "hand.R"), L: this.measure("upper.L", "fore.L", "hand.L") }, leg: { R: this.measure("thigh.R", "shin.R", "foot.R"), L: this.measure("thigh.L", "shin.L", "foot.L") } };
    const j = (name: string) => body.at(name).y;
    this.y = { neck: j("neck"), shoulder: j("upper.L"), armpit: j("upper.L") - 0.12, chest: j("chest"), waist: j("spine") + 0.09, belt: j("spine") + 0.035, hip: j("thigh.L"), knee: j("shin.L"), ankle: j("foot.L"), crown: j("crown") };
    const upper = body.length("upper.L", "fore.L"), thigh = body.length("thigh.L", "shin.L");
    this.length = { upper, arm: upper + body.length("fore.L", "hand.L"), thigh, leg: thigh + body.length("shin.L", "foot.L") };
    const sets = Array.from({ length: n }, () => new Set<number>());
    for (let f = 0; f < d.faces.length; f += 4) for (let k = 0; k < 4; k++) {
      const a = d.faces[f + k], b = d.faces[f + ((k + 1) % 4)];
      sets[a].add(b);
      sets[b].add(a);
    }
    this.neighbours = sets.map((s) => [...s]);
  }

  private measure(a: string, b: string, c: string): Float32Array {
    const A = this.body.at(a), B = this.body.at(b), C = this.body.at(c), out = new Float32Array(this.n);
    const u = B.clone().sub(A), lu = u.length(), v = C.clone().sub(B).normalize(), p = new THREE.Vector3();
    u.normalize();
    for (let i = 0; i < this.n; i++) {
      p.fromArray(this.body.pos, i * 3);
      const t2 = p.clone().sub(B).dot(v);
      out[i] = t2 > 0 ? lu + t2 : Math.min(lu, p.sub(A).dot(u));
    }
    return out;
  }

  /**
   * Natural creases for loose cloth `size` metres deep: sleeves and trouser legs crumple at the elbows, knees and cuffs,
   * and a belted shirt gathers into upright folds above the belt.
   */
  creases(size: number): (x: number, y: number, z: number) => number {
    const at = (n: string) => this.body.at(n), limb = (a: string, b: string, c: string) => {
      const A = at(a), B = at(b), u = B.clone().sub(A).normalize(), v = at(c).clone().sub(B).normalize(), side = new THREE.Vector3(0, 0, 1).addScaledVector(u, -u.z).normalize(), up = new THREE.Vector3().crossVectors(u, side);
      return { A, B, u, v, side, up, len: B.distanceTo(A) };
    };
    const arms = { R: limb("upper.R", "fore.R", "hand.R"), L: limb("upper.L", "fore.L", "hand.L") }, legs = { R: limb("thigh.R", "shin.R", "foot.R"), L: limb("thigh.L", "shin.L", "foot.L") }, p = new THREE.Vector3(), y0 = this.y, cz = at("chest").z;
    return (x, y, z) => {
      const s: Side = x > 0 ? "L" : "R", arm = arms[s], leg = legs[s], inArm = p.set(x, y, z).sub(arm.A).dot(arm.u) > 0.02 && Math.abs(x) > Math.abs(arm.A.x) - 0.01, inLeg = !inArm && y < y0.hip - 0.02;
      if (!inArm && !inLeg) {
        // Trunk: upright folds, deepest just above the belt, plus a soft sag across the chest.
        const a = Math.atan2(x, z - cz), h = y - y0.belt, w = Math.exp(-(((h - 0.05) / 0.11) ** 2));
        return size * (w * Math.sin(a * 13 + Math.sin(a * 5 + h * 9) * 1.6) * 0.8 + 0.35 * Math.sin(a * 6 + h * 26 + Math.sin(a * 3) * 2) * THREE.MathUtils.smoothstep(h, 0.02, 0.12));
      }
      const l = inArm ? arm : leg, t = p.set(x, y, z).sub(l.A).dot(l.u), a = Math.atan2(p.dot(l.up), p.dot(l.side)), bend = Math.exp(-(((t - l.len) / 0.085) ** 2)), slant = Math.sin(a + (inArm ? 0.6 : 0)) * 1.7;
      return size * (Math.sin(t * 88 + slant + Math.sin(a * 2 + t * 11) * 1.3) * (0.3 + 0.85 * bend) + 0.45 * Math.sin(a * 4 + t * 21 + Math.sin(t * 13) * 1.5));
    };
  }

  chart(i: number): Chart {
    if (this.arm.R[i] > 0.5) return "armR";
    if (this.arm.L[i] > 0.5) return "armL";
    if (this.leg.R[i] > 0.5) return "legR";
    if (this.leg.L[i] > 0.5) return "legL";
    return this.head[i] > 0.6 ? "head" : "torso";
  }

  /** How far inside a pattern each skin point is (below zero = outside it). */
  pattern(cut: Cut): Float32Array {
    const { pos } = this.body, out = new Float32Array(this.n);
    const parts = new Set<Chart>();
    for (const p of cut.parts ?? ["torso", "arms"]) {
      if (p === "arms") parts.add("armR").add("armL");
      else if (p === "legs") parts.add("legR").add("legL");
      else parts.add(p);
    }
    const neckOut = this.body.at("head").clone().sub(this.body.at("neck")).normalize(), neck = this.body.at("neck");
    const p = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], c = this.chart(i);
      let f = 1;
      // Edges between parts of the body are not cutting lines: allow the piece to run on until another line stops it.
      if (!parts.has(c)) {
        const onto = c === "head" ? cut.neck !== undefined && parts.has("torso") : c === "torso" ? (parts.has("head") || cut.top !== undefined || cut.sleeveFrom !== undefined) && !(cut.sleeveFrom !== undefined || cut.legFrom !== undefined) : c.startsWith("arm") ? parts.has("torso") && (cut.armhole !== undefined || cut.sleeve !== undefined) : parts.has("torso") && cut.bottom !== undefined;
        if (!onto) {
          out[i] = -1;
          continue;
        }
      }
      if (cut.neck !== undefined) {
        p.set(x, y, z).sub(neck);
        const scoop = (cut.scoop ?? 0) * Math.max(0, 1 - Math.abs(x) / 0.09) * (z > neck.z ? 1 : 0);
        f = Math.min(f, cut.neck - scoop - p.dot(neckOut));
      }
      const side: Side = x > 0 ? "L" : "R";
      if (c === "armR" || c === "armL") {
        const s = c === "armR" ? "R" : "L", t = this.along.arm[s][i];
        if (cut.sleeve !== undefined) f = Math.min(f, cut.sleeve - t);
        if (cut.sleeveFrom !== undefined) f = Math.min(f, t - cut.sleeveFrom);
      }
      if (cut.armhole !== undefined && c !== "legR" && c !== "legL" && c !== "head") {
        // A slanted plane through the shoulder joint.
        const o = this.body.at(`upper.${side}`);
        f = Math.min(f, cut.armhole - (Math.abs(x) - Math.abs(o.x)) * 0.94 - (y - o.y) * 0.1 - Math.max(0, o.y - y) * 0.12);
      }
      if (c === "legR" || c === "legL") {
        const t = this.along.leg[c === "legR" ? "R" : "L"][i];
        if (cut.leg !== undefined) f = Math.min(f, cut.leg - t);
        if (cut.legFrom !== undefined) f = Math.min(f, t - cut.legFrom);
      }
      if (cut.bottom !== undefined) f = Math.min(f, y - cut.bottom);
      if (cut.top !== undefined) f = Math.min(f, cut.top - y);
      if (cut.also) f = Math.min(f, cut.also(i, x, y, z));
      out[i] = f;
    }
    return out;
  }

  /** The skin with its muscles smoothed over, never sinking below the real skin. */
  smoothed(rounds: number): Float32Array {
    if (!rounds) return this.body.pos;
    const key = String(rounds), had = this.skins.get(key);
    if (had) return had;
    const src = this.body.pos, nor = this.body.normal;
    let a = Float32Array.from(src.subarray(0, this.n * 3)), b = new Float32Array(a.length);
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < this.n; i++) {
        const ns = this.neighbours[i], m = ns.length || 1;
        for (let k = 0; k < 3; k++) {
          let s = 0;
          for (const j of ns) s += a[j * 3 + k];
          b[i * 3 + k] = a[i * 3 + k] * 0.4 + (s / m) * 0.6;
        }
        const below = (b[i * 3] - src[i * 3]) * nor[i * 3] + (b[i * 3 + 1] - src[i * 3 + 1]) * nor[i * 3 + 1] + (b[i * 3 + 2] - src[i * 3 + 2]) * nor[i * 3 + 2];
        if (below < 0) for (let k = 0; k < 3; k++) b[i * 3 + k] -= nor[i * 3 + k] * below;
      }
      [a, b] = [b, a];
    }
    this.skins.set(key, a);
    return a;
  }

  private hollows = new Map<number, Float32Array>();
  /** Soft shadow in hollows (armpits, the bend of an elbow, between muscles): 1 = open, lower = tucked away. */
  cavity(rounds: number): Float32Array {
    const had = this.hollows.get(rounds);
    if (had) return had;
    const p = this.smoothed(rounds), nor = rounds ? this.directions(p) : this.body.normal, n = this.n;
    let a = new Float32Array(n), b = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const ns = this.neighbours[i];
      let sum = 0;
      for (const j of ns) {
        const x = p[j * 3] - p[i * 3], y = p[j * 3 + 1] - p[i * 3 + 1], z = p[j * 3 + 2] - p[i * 3 + 2];
        sum += (x * nor[i * 3] + y * nor[i * 3 + 1] + z * nor[i * 3 + 2]) / (Math.hypot(x, y, z) || 1);
      }
      a[i] = sum / (ns.length || 1);
    }
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < n; i++) {
        const ns = this.neighbours[i];
        let sum = 0;
        for (const j of ns) sum += a[j];
        b[i] = a[i] * 0.4 + (sum / (ns.length || 1)) * 0.6;
      }
      [a, b] = [b, a];
    }
    for (let i = 0; i < n; i++) b[i] = Math.min(1.06, Math.max(0.35, 1 - (a[i] + 0.02) * 2.6));
    this.hollows.set(rounds, b);
    return b;
  }

  /** Surface directions for a moved copy of the skin. */
  private directions(p: Float32Array): Float32Array {
    const { faces } = this.body.data, n = new Float32Array(p.length);
    for (let f = 0; f < faces.length; f += 4) {
      const [i, j, k, l] = [faces[f] * 3, faces[f + 1] * 3, faces[f + 2] * 3, faces[f + 3] * 3];
      const ax = p[k] - p[i], ay = p[k + 1] - p[i + 1], az = p[k + 2] - p[i + 2], bx = p[l] - p[j], by = p[l + 1] - p[j + 1], bz = p[l + 2] - p[j + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
      for (const v of [i, j, k, l]) {
        n[v] += x;
        n[v + 1] += y;
        n[v + 2] += z;
      }
    }
    for (let i = 0; i < n.length; i += 3) {
      const len = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      for (let k = 0; k < 3; k++) n[i + k] /= len;
    }
    return n;
  }

  /** Flat-pattern position of a point: metres round the limb and metres along it. */
  private flat(c: Chart, x: number, y: number, z: number, tile: number): [number, number] {
    const j = (n: string) => this.body.at(n);
    if (c === "torso" || c === "head") {
      const cz = c === "head" ? j("head").z + 0.02 : j("chest").z, round = Math.max(1, Math.round((c === "head" ? 0.55 : 0.95) / tile));
      return [(Math.atan2(x, z - cz) / (Math.PI * 2)) * round, y / tile];
    }
    const s = c.endsWith("R") ? "R" : "L", leg = c.startsWith("leg");
    const a = j(leg ? `thigh.${s}` : `upper.${s}`), b = j(leg ? `foot.${s}` : `hand.${s}`);
    const axis = b.clone().sub(a).normalize(), p = new THREE.Vector3(x, y, z).sub(a), t = p.dot(axis);
    const side = new THREE.Vector3(0, 0, 1).addScaledVector(axis, -axis.z).normalize(), up = new THREE.Vector3().crossVectors(axis, side);
    p.addScaledVector(axis, -t);
    const round = Math.max(1, Math.round((leg ? 0.48 : 0.3) / tile));
    return [(Math.atan2(p.dot(up), -p.dot(side)) / (Math.PI * 2)) * round, -t / tile];
  }

  shell(cut: Cut, o: ShellOptions): Surface {
    return this.shellOf(this.pattern(cut), o);
  }

  shellOf(field: Float32Array, o: ShellOptions): Surface {
    const d = this.body.data, base = this.smoothed(o.smooth ?? 0), dir = o.smooth ? this.directions(base) : this.body.normal, tile = o.tile ?? 0.3;
    const s = new Surface(), made = new Map<string, number>(), f: number[] = [];
    const p = new Float32Array(this.n * 3);
    const cavity = this.cavity(o.smooth ?? 0);
    for (let i = 0; i < this.n; i++) {
      const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], off = typeof o.off === "number" ? o.off : o.off(i, x, y, z);
      p[i * 3] = x + dir[i * 3] * off;
      p[i * 3 + 1] = y + dir[i * 3 + 1] * off;
      p[i * 3 + 2] = z + dir[i * 3 + 2] * off;
    }
    const nor = this.directions(p);
    const hold = (i: number): Hold => o.hold ?? [0, 1, 2, 3].map((k): [number, number] => [this.noFingers(d.bone[i * 4 + k]), d.weight[i * 4 + k] / 255]).filter((h) => h[1] > 0);
    for (let q = 0; q < d.faces.length; q += 4) {
      const v = [d.faces[q], d.faces[q + 1], d.faces[q + 2], d.faces[q + 3]];
      if (!v.some((i) => field[i] > 0)) continue;
      const votes = v.map((i) => this.chart(i)), c = votes.slice().sort((a, b) => votes.filter((x) => x === b).length - votes.filter((x) => x === a).length || CHARTS.indexOf(a) - CHARTS.indexOf(b))[0];
      const flat = v.map((i) => this.flat(c, base[i * 3], base[i * 3 + 1], base[i * 3 + 2], tile));
      const round = Math.max(1, Math.round((c === "head" ? 0.55 : c === "torso" ? 0.95 : c.startsWith("leg") ? 0.48 : 0.3) / tile));
      const high = Math.max(...flat.map((x) => x[0]));
      const ids = v.map((i, k) => {
        const wrap = high - flat[k][0] > round / 2 ? 1 : 0, key = `${i}${c}${wrap}`;
        let id = made.get(key);
        if (id === undefined) {
          id = s.point([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], flat[k][0] + wrap * round, flat[k][1], hold(i), ...(o.tint?.(i) ?? ([cavity[i]] as [number])));
          made.set(key, id);
          f.push(field[i]);
        }
        return id;
      });
      s.tri.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    }
    s.clip(f);
    if (o.folds) s.fold(o.folds);
    if (o.hem) s.hem(o.hem);
    return s;
  }

  /** Gloves and sleeves don't need finger bones: the fingers are already closed. */
  private noFingers(b: number) {
    const name = this.body.data.bones[b];
    return name.startsWith("finger") ? this.bone(`hand.${name.slice(-1)}`) : b;
  }

  /** The bare skin, with everything hidden under clothes left out. `covered` holds one pattern per garment, `stubble` where a shaved beard shows. */
  skin(covered: Float32Array[], stubble: Float32Array | null, margin = 0.015): Surface {
    const d = this.body.data, p = this.body.pos, nor = this.body.normal, s = new Surface(), made = new Map<number, number>();
    const hidden = new Uint8Array(this.n);
    for (const f of covered) for (let i = 0; i < this.n; i++) if (f[i] > margin) hidden[i] = 1;
    // Soft shadow on the skin along the edge of every garment.
    const shade = Float32Array.from(this.cavity(0));
    for (const f of covered) for (let i = 0; i < this.n; i++) if (f[i] > -0.03 && f[i] !== -1) shade[i] *= 0.45 + 0.55 * Math.min(1, Math.max(0, -f[i] / 0.03));
    if (stubble) for (let i = 0; i < this.n; i++) shade[i] *= 1 - 0.3 * Math.min(1, Math.max(0, (stubble[i] + 0.004) / 0.014));
    const uvs = d.uv;
    for (let q = 0; q < d.faces.length; q += 4) {
      const v = [d.faces[q], d.faces[q + 1], d.faces[q + 2], d.faces[q + 3]];
      if (v.every((i) => hidden[i])) continue;
      const ids = v.map((i, k) => {
        const t = d.faceUV[q + k];
        let id = made.get(t);
        if (id === undefined) {
          const h: Hold = [0, 1, 2, 3].map((m): [number, number] => [this.noFingers(d.bone[i * 4 + m]), d.weight[i * 4 + m] / 255]).filter((x) => x[1] > 0);
          id = s.point([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], uvs[t * 2] / 65535, uvs[t * 2 + 1] / 65535, h, Math.max(0.3, shade[i]));
          made.set(t, id);
        }
        return id;
      });
      s.tri.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
    }
    return s;
  }

  private limbs = new Map<string, { point: (t: number, a: number, off: number) => [number, number, number] }>();
  /**
   * The outline of part of an arm or leg. `point` finds a spot `t` metres along from its joint, turned `a` round it
   * (0 = the outside of an arm, the back of the forearm, or the front of a leg), standing `off` from the skin.
   */
  limb(part: LimbPart, s: Side) {
    const had = this.limbs.get(part + s);
    if (had) return had;
    const [from, to] = { shoulder: ["upper", "fore"], forearm: ["fore", "hand"], thigh: ["thigh", "shin"], shin: ["shin", "foot"] }[part];
    const o = this.body.at(`${from}.${s}`), axis = this.body.at(`${to}.${s}`).clone().sub(o).normalize(), sign = s === "R" ? -1 : 1;
    const face = part === "shoulder" ? new THREE.Vector3(0, 1, 0) : part === "forearm" ? new THREE.Vector3().setFromMatrixColumn(this.body.frames.get(`twist.${s}`)!, 0).multiplyScalar(sign) : new THREE.Vector3(0, 0, 1);
    const top = face.addScaledVector(axis, -face.dot(axis)).normalize(), leg = part === "thigh" || part === "shin", front = new THREE.Vector3().crossVectors(axis, top).multiplyScalar(leg ? -sign : sign);
    const T = 30, A = 36, T0 = -0.12, STEP = 0.02, r = new Float32Array((T + 1) * A), base = this.smoothed(part === "shoulder" ? 14 : 5), p = new THREE.Vector3(), mine = leg ? this.leg[s] : this.arm[s];
    for (let i = 0; i < this.n; i++) {
      if (base[i * 3] * sign < (leg ? 0 : 0.04) || this.head[i] > 0.5 || (mine[i] < 0.5 && (part !== "shoulder" || base[i * 3 + 1] < o.y - 0.16))) continue;
      const t = p.fromArray(base, i * 3).sub(o).dot(axis);
      p.addScaledVector(axis, -t);
      const k = Math.round((t - T0) / STEP), a = Math.atan2(p.dot(front), p.dot(top));
      if (k < 0 || k > T || p.length() > 0.2 || (part === "shoulder" && t < 0.02 && Math.abs(a) > 2)) continue;
      const m = ((Math.round((a / (Math.PI * 2)) * A) % A) + A) % A;
      r[k * A + m] = Math.max(r[k * A + m], p.length());
    }
    // Fill the gaps from their neighbours, then even out.
    for (let pass = 0; pass < 10; pass++) {
      const old = Float32Array.from(r);
      for (let k = 0; k <= T; k++) for (let m = 0; m < A; m++) {
        const near = [old[k * A + ((m + 1) % A)], old[k * A + ((m + A - 1) % A)], old[Math.max(0, k - 1) * A + m], old[Math.min(T, k + 1) * A + m]].filter((x) => x > 0), i = k * A + m;
        if (!near.length) continue;
        const mean = near.reduce((x, y) => x + y, 0) / near.length;
        r[i] = old[i] > 0 ? Math.max(old[i] * 0.985, old[i] * 0.5 + mean * 0.5) : mean;
      }
    }
    const at = (t: number, a: number) => {
      const k = Math.min(T - 0.001, Math.max(0, (t - T0) / STEP)), m = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * A, k0 = Math.floor(k), m0 = Math.floor(m) % A, fk = k - k0, fm = m - Math.floor(m), m1 = (m0 + 1) % A;
      return (r[k0 * A + m0] * (1 - fm) + r[k0 * A + m1] * fm) * (1 - fk) + (r[(k0 + 1) * A + m0] * (1 - fm) + r[(k0 + 1) * A + m1] * fm) * fk;
    };
    const made = { point: (t: number, a: number, off: number): [number, number, number] => {
      const q = o.clone().addScaledVector(axis, t).addScaledVector(top, Math.cos(a) * (at(t, a) + off)).addScaledVector(front, Math.sin(a) * (at(t, a) + off));
      return [q.x, q.y, q.z];
    } };
    this.limbs.set(part + s, made);
    return made;
  }

  /** Distance from the body's middle line to its surface at a height, all the way round (72 steps, hips and thighs only). */
  girth(y: number, band = 0.03): { cz: number; r: Float32Array } {
    const STEPS = 72, p = this.body.pos, r = new Float32Array(STEPS);
    const pts: [number, number][] = [];
    for (let i = 0; i < this.n; i++) if (Math.abs(p[i * 3 + 1] - y) < band && this.arm.R[i] + this.arm.L[i] < 0.3) pts.push([p[i * 3], p[i * 3 + 2]]);
    const cz = pts.length ? (Math.min(...pts.map((q) => q[1])) + Math.max(...pts.map((q) => q[1]))) / 2 : 0;
    // The outline as if a string were pulled round it (so cloth spans the gap between the legs).
    for (let k = 0; k < STEPS; k++) {
      const a = (k / STEPS) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      let best = 0;
      for (const [x, z] of pts) best = Math.max(best, x * dx + (z - cz) * dz);
      r[k] = best;
    }
    // From "furthest point in this direction" to "distance to the string in this direction".
    const out = new Float32Array(STEPS);
    for (let k = 0; k < STEPS; k++) {
      let best = Infinity;
      for (let m = 0; m < STEPS; m++) {
        const c = Math.cos(((k - m) / STEPS) * Math.PI * 2);
        if (c > 0.15) best = Math.min(best, r[m] / c);
      }
      out[k] = best;
    }
    return { cz, r: out };
  }

  /**
   * Something hung from the belt. It is a tube from `top` down to `bottom`; pleats, strips and gaps come from the options.
   * `snug` follows the body in and out; `hold` makes it a stiff hoop on given bones.
   * The front and back halves are carried by separate helper bones so knees push the cloth instead of poking through.
   */
  skirt(o: { top: number; bottom: number; off?: number; flare?: number; pleats?: number; depth?: number; cols?: number; rows?: number; tile?: number; hem?: number; from?: number; to?: number; stiff?: number; hold?: Hold; snug?: boolean; wave?: (a: number, v: number) => number; shade?: (v: number) => number }): Surface {
    const s = new Surface(), cols = o.cols ?? 72, rows = o.rows ?? 10, off = o.off ?? 0.012, tile = o.tile ?? 0.3;
    const from = o.from ?? 0, to = o.to ?? Math.PI * 2;
    const lines: { cz: number; r: Float32Array }[] = [];
    for (let k = 0; k <= rows; k++) lines.push(this.girth(o.top + (o.bottom - o.top) * (k / rows)));
    // Cloth never swings back in under the widest point above it.
    if (!o.snug) for (let k = 1; k <= rows; k++) for (let m = 0; m < 72; m++) lines[k].r[m] = Math.max(lines[k].r[m], lines[k - 1].r[m] * 0.995);
    const id = (n: string) => this.bone(n), hips = id("hips");
    for (let k = 0; k <= rows; k++) {
      const v = k / rows;
      for (let c = 0; c <= cols; c++) {
        const a = from + (to - from) * (c / cols), at = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * 72, m = Math.floor(at) % 72, u = at - Math.floor(at);
        const line = lines[k], r = line.r[m] * (1 - u) + line.r[(m + 1) % 72] * u;
        const pleat = o.pleats ? Math.sin(a * o.pleats + Math.sin(a * 3) * 0.7) * (o.depth ?? 0.012) * Math.min(1, v * 1.6) : 0;
        const reach = r + off + (o.flare ?? 0) * v + pleat + (o.wave?.(a, v) ?? 0);
        const y = o.top + (o.bottom - o.top) * v, x = Math.sin(a) * reach, z = line.cz + Math.cos(a) * reach;
        // Lower cloth follows the leg on its side; the middle is shared between both.
        const give = Math.min(1, v * 1.25) * (o.stiff === undefined ? 0.9 : 1 - o.stiff), left = THREE.MathUtils.smoothstep(x, -0.09, 0.09), front = THREE.MathUtils.smoothstep(Math.cos(a), -0.35, 0.35);
        s.point([x, y, z], [Math.sin(a), 0, Math.cos(a)], (a / (Math.PI * 2)) * Math.round(1.2 / tile), y / tile, o.hold ?? [[hips, 1 - give], [id("skirtF.L"), give * front * left], [id("skirtF.R"), give * front * (1 - left)], [id("skirtB.L"), give * (1 - front) * left], [id("skirtB.R"), give * (1 - front) * (1 - left)]].filter((h) => h[1] > 0) as Hold,
          o.shade?.(v) ?? (0.55 + 0.45 * Math.min(1, v * 5 + (o.snug ? 1 : 0))) * (1 + (pleat / (o.depth ?? 0.012)) * 0.22));
      }
    }
    const w = cols + 1;
    for (let k = 0; k < rows; k++) for (let c = 0; c < cols; c++) {
      const a = k * w + c;
      s.tri.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
    s.smoothNormals();
    if (o.hem) s.hem(o.hem);
    return s;
  }
}

/** Both sides at once. */
export const eachSide = <T,>(fn: (s: Side, sign: number) => T): T[] => SIDES.map((s) => fn(s, s === "R" ? -1 : 1));
