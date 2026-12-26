/** Clothes and armour of the fighters who fill the gaps in time. Same rules as worldwear.ts; outfit.ts decides who wears what. */
import * as THREE from "three";
import * as A from "./armour";
import { monster } from "./helmetsWorld3";
import type { Kit } from "./kit";
import * as M from "./materials";
import type { Hold } from "./surface";
import { eachSide } from "./tailor";
import { onTrunk } from "./uniforms";
import { cluster, frontAt, strapOver } from "./worldwear";

const smooth = THREE.MathUtils.smoothstep;
const PI = Math.PI;

// ── Stone Age ──

/** Hides just scraped and wrapped: a ragged skirt of pelts tied with a thong, and a pelt slung over the left shoulder. */
export function skins(k: Kit, color: string, thong: string) {
  const y = k.t.y, knee = y.belt - y.knee, pelt = M.fur(color, "none", true), dark = M.fur(new THREE.Color(color).multiplyScalar(0.7).getStyle(), "none", true);
  k.wear("loincloth", { parts: ["torso", "legs"], top: y.belt + 0.02, bottom: y.hip - 0.115 }, M.leather(thong, true), { off: 0.007, smooth: 9, hem: 0.004 });
  k.hang("hide-under", dark, { top: y.belt + 0.01, bottom: y.belt - knee * 0.6, off: 0.012, flare: 0.05, pleats: 7, depth: 0.004, hem: 0.004 });
  // Five skins of different lengths, each overlapping the last, so the hem is uneven.
  for (const [a, w, long, out] of [[2.9, 1.0, 0.62, 0.022], [1.6, 0.85, 0.74, 0.029], [-1.6, 0.9, 0.66, 0.029], [0.55, 0.75, 0.78, 0.038], [-0.5, 0.7, 0.68, 0.046]]) k.hang("hide-skirt", a > 1 || a < -1 ? pelt : out > 0.04 ? dark : pelt, { top: y.belt + 0.012, bottom: y.belt - knee * long, from: a - w, to: a + w, cols: 18, rows: 12, off: out, flare: 0.055, pleats: 7, depth: 0.007, hem: 0.008 });
  k.wear("shoulder-hide", { neck: 0.0, bottom: y.belt - 0.01, armhole: 0.02, also: (_i, x, h) => (h - (y.belt + 0.02)) * -0.62 + (x + 0.17) }, pelt, { off: 0.018, smooth: 9, hem: 0.008, folds: k.t.creases(0.004) });
}

// ── Copper Age ──

/** Leggings sewn from strips of goatskin, tied under the knee and at the ankle. */
export function hideLeggings(k: Kit, color: string, other: string) {
  const L = k.t.length, tie = M.leather("#3a2417");
  k.wear("leggings", { parts: ["legs"], legFrom: 0.09, leg: L.leg - 0.03 }, M.hideStrips(color, other, true), { off: 0.013, smooth: 12, hem: 0.006, folds: k.t.creases(0.0028) });
  eachSide((s) => {
    for (const at of [0.06, L.leg - L.thigh - 0.075]) k.onLimb("legging-tie", "shin", s, tie, { from: at, to: at + 0.012, a0: -PI, a1: PI, cols: 36, rows: 1, off: () => 0.0165, hold: k.bone(`shin.${s}`), hem: 0.003 });
  });
}

// ── Sumer ──

/** Skirt of tufted wool: rows of tongue-shaped locks, each row over the next. */
export function kaunakes(k: Kit, color: string) {
  const y = k.t.y, knee = y.belt - y.knee, wool = M.fur(color, "none", true), shade = M.fur(new THREE.Color(color).multiplyScalar(0.8).getStyle(), "none", true), long = knee * 1.02, rows = 5, step = long / (rows + 0.35);
  k.hang("skirt", shade, { top: y.belt + 0.012, bottom: y.belt - long + 0.015, off: 0.013, flare: 0.058, pleats: 13, depth: 0.004, hem: 0.004 });
  for (let r = rows - 1; r >= 0; r--) {
    const n = 54, top = y.belt - r * step + 0.004, out = 0.014 + 0.05 * (r / rows);
    for (let i = 0; i < n; i++) {
      const a = ((i + (r % 2) * 0.5) / n) * PI * 2, wild = Math.sin(i * 7.1 + r * 3) + 0.6 * Math.sin(i * 2.3 + r), w = PI / n;
      k.hang("lock", (i + r) % 3 ? wool : shade, { top, bottom: top - step * 1.36 + wild * 0.011, from: a - w * 0.96, to: a + w * 0.96, cols: 1, rows: 5, off: out + 0.002 * wild, flare: 0.024 + 0.004 * wild, hem: 0.0035 });
    }
  }
}

// ── Kerma ──

/** Short wrap of two-coloured sheepskin under a broad leather belt. */
export function fleece(k: Kit, color: string, belt: string) {
  const y = k.t.y, knee = y.belt - y.knee, skin = M.fur(color, "cow", true);
  k.wear("loincloth", { parts: ["torso", "legs"], top: y.belt + 0.02, bottom: y.hip - 0.11 }, M.leather(belt, true), { off: 0.007, smooth: 9, hem: 0.004 });
  k.hang("fleece", skin, { top: y.belt + 0.006, bottom: y.belt - knee * 0.72, off: 0.017, flare: 0.045, pleats: 9, depth: 0.006, hem: 0.008 });
  k.hang("fleece-lap", skin, { top: y.belt + 0.004, bottom: y.belt - knee * 0.8, from: -0.3, to: 0.95, cols: 24, rows: 12, off: 0.04, flare: 0.045, hem: 0.008 });
}

/** The leather guard of Kerma's archers on the left wrist: pinched at the sides, pointed over the hand. */
export function wristGuard(k: Kit, color: string) {
  const { upper, arm } = k.t.length, end = arm - upper, hold = k.bone("twist.L"), guard = k.onLimb("wrist-guard", "forearm", "L", M.leather(color, true), { from: end - 0.105, to: end - 0.012, a0: -1.9, a1: 1.9, cols: 32, rows: 12, off: () => 0.0075, narrow: (v) => 1 - 0.3 * Math.sin(v * PI), drop: (a) => 0.02 * Math.max(0, 1 - Math.abs(a) / 0.7), hold, hem: 0.004 });
  k.add("wrist-guard-rim", guard.piping(0.0022), M.leather("#2a1a10"));
  for (const at of [end - 0.09, end - 0.035]) k.onLimb("wrist-tie", "forearm", "L", M.leather("#2a1a10"), { from: at, to: at + 0.008, a0: -PI, a1: PI, cols: 32, rows: 1, off: () => 0.0095, hold, hem: 0.0025 });
}

// ── Mycenae ──

/** The Dendra armour: a bronze bell round the body, a collar up to the chin, great shoulder guards and hanging hoops. */
export function dendra(k: Kit, color: string) {
  const y = k.t.y, bronze = M.metal(color, 0.74, true), hold = k.bone("chest"), cut = A.trunkCut(k, "dendra")!, lace = M.leather("#4a2d1a"), off = (_i: number, _x: number, h: number) => 0.03 + 0.012 * (1 - smooth(h, y.belt, y.belt + 0.1));
  k.wear("cuirass", cut, bronze, { off, smooth: 34, hold, hem: 0.006 });
  k.add("cuirass-rim", k.t.shell(cut, { off, smooth: 34, hold }).piping(0.0055), bronze);
  // Collar standing up round the neck.
  const o = k.body.at("neck"), low = y.neck - 0.035, high = k.headSize.chinY + 0.004;
  const collar = k.ring(64, 12, -PI, PI, (v, a) => {
    const front = smooth(Math.cos(a), -0.2, 0.9), rear = 1 - front;
    return [0.128 - 0.012 * (1 - v) + 0.02 * v, high + 0.012 * rear - v * (high - low + 0.02 * front), 0.112 + 0.014 * front + 0.022 * v, o.z + 0.012];
  }, [[k.t.bone("chest"), 0.8], [k.t.bone("neck"), 0.2]], 0.35).hem(0.004);
  k.add("collar", collar, bronze);
  k.add("collar-rim", collar.piping(0.0045), bronze);
  // Two bells over each shoulder and a plate down the arm.
  eachSide((s) => {
    const cap: Hold = [[k.t.bone(`shoulder.${s}`), 0.72], [k.t.bone("chest"), 0.28]], arm: Hold = [[k.t.bone(`shoulder.${s}`), 0.4], [k.t.bone(`upper.${s}`), 0.6]];
    const plate = k.onLimb("arm-guard", "shoulder", s, bronze, { from: 0.05, to: 0.215, a0: -1.25, a1: 1.25, cols: 28, rows: 10, off: (v) => 0.027 + 0.012 * v, hold: arm, hem: 0.004, tucked: true, narrow: (v) => 1 - 0.25 * v });
    k.add("arm-guard-rim", plate.piping(0.0036), bronze);
    const bell = k.onLimb("shoulder-guard", "shoulder", s, bronze, { from: -0.085, to: 0.105, a0: -1.6, a1: 1.6, cols: 40, rows: 14, off: (v, a) => 0.044 + 0.016 * v - 0.006 * Math.abs(a / 1.6) ** 3, hold: cap, hem: 0.005 });
    k.add("shoulder-guard-rim", bell.piping(0.0048), bronze);
  });
  // Three pairs of hoops hang below the waist on leather thongs.
  const tall = 0.098;
  for (let i = 2; i >= 0; i--) {
    const top = y.belt + 0.008 - i * tall * 0.84;
    const hoop = k.hang("skirt-hoop", bronze, { top, bottom: top - tall, off: 0.036 + i * 0.013, flare: 0.016, cols: 84, rows: 5, hem: 0.0045 });
    k.add("skirt-hoop-rim", hoop.piping(0.0036), bronze);
    if (i < 2) for (const a of [0.35, -0.35, 1.5, -1.5, PI - 0.4, PI + 0.4]) k.hang("thong", lace, { top: top - tall + 0.02, bottom: top - tall - 0.012, from: a - 0.03, to: a + 0.03, cols: 1, rows: 2, off: 0.0585 + i * 0.013, hem: 0.002 });
  }
}

// ── Shang ──

/** One-piece breastplate of lacquered hide with flaps on the shoulders and a bronze monster on the chest. */
export function rawhide(k: Kit, color: string, edge: string, metal: string) {
  const y = k.t.y, hide = M.leather(color, true), rim = M.leather(edge), hold = k.bone("chest"), cut = A.trunkCut(k, "rawhide")!;
  k.wear("breastplate", cut, hide, { off: 0.024, smooth: 34, hold, hem: 0.008 });
  k.add("breastplate-rim", k.t.shell(cut, { off: 0.024, smooth: 34, hold }).piping(0.006), rim);
  eachSide((s) => {
    k.wear("shoulder-strap", { neck: -0.01, bottom: y.armpit + 0.03, also: (_i, x) => ((s === "L" ? x > 0 : x < 0) ? 0.03 - Math.abs(Math.abs(x) - 0.11) : -1) }, hide, { off: 0.03, smooth: 34, hold, hem: 0.007, see: true });
    const cap = k.onLimb("shoulder-flap", "shoulder", s, hide, { from: -0.03, to: 0.135, a0: -1.2, a1: 1.2, cols: 24, rows: 10, off: (v) => 0.03 + 0.014 * v, hold: [[k.t.bone(`shoulder.${s}`), 0.5], [k.t.bone(`upper.${s}`), 0.5]], hem: 0.006 });
    k.add("shoulder-flap-rim", cap.piping(0.0045), rim);
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2, w = 0.56;
    k.hang("hide-tasset", hide, { top: y.belt, bottom: y.belt - 0.19, from: a - w, to: a + w, cols: 10, rows: 7, off: 0.026 + (i % 2) * 0.005, flare: 0.05, stiff: 0.25, hem: 0.006 });
  }
  const front = frontAt(k);
  monster(k, "chest", M.metal(metal, 0.7), (x, dy) => {
    const h = y.armpit - 0.045 + dy;
    return [x, h, front(x, h) + 0.034];
  }, 1.35);
}

// ── Sasanian Persia ──

/** Long mail under a corselet of small iron plates, hung from crossed straps with a gilt clasp. */
export function clibanarius(k: Kit, metal: string, cord: string, gold: string) {
  const y = k.t.y, plates = M.lamellar(metal, cord, true, true), gilt = M.metal(gold, 0.9), cut = { neck: -0.075, scoop: 0.02, armhole: -0.045, bottom: y.belt - 0.012 }, hold = k.bone("chest");
  A.mailShirt(k, "#969ca2", { sleeve: k.t.length.upper + 0.05, drop: (y.belt - y.knee) * 0.86, off: 0.012 });
  k.wear("corselet", cut, plates, { off: 0.029, smooth: 32, hold, hem: 0.006 });
  k.add("corselet-rim", k.t.shell(cut, { off: 0.029, smooth: 32, hold }).piping(0.0055), M.leather(cord));
  const front = frontAt(k), strap = M.leather("#4a1c1c"), mid = y.armpit - 0.02;
  for (const s of [-1, 1]) {
    strapOver(k, front, strap, 0.024, 0.036 + s * 0.0012, [s * 0.012, mid], [s * 0.1, y.neck - 0.05]);
    strapOver(k, front, strap, 0.024, 0.036 + s * 0.0012, [s * 0.012, mid], [s * 0.112, mid - 0.13]);
  }
  const z = front(0, mid) + 0.04;
  k.stud("chest", new THREE.CylinderGeometry(0.03, 0.033, 0.008, 30).rotateX(PI / 2), gilt, 0, mid, z, [-0.05, 0, 0]);
  k.stud("chest", new THREE.SphereGeometry(0.013, 16, 10), new THREE.MeshPhysicalMaterial({ color: "#7c1018", roughness: 0.12, clearcoat: 1 }), 0, mid, z + 0.003);
}

/** Iron hoops, one over the next, down both arms or both legs. */
export function laminae(k: Kit, color: string, cloth: string, where: "arms" | "legs") {
  const iron = M.metal(color, 0.8, true), L = k.t.length, arms = where === "arms", under = M.leather(cloth);
  if (arms) k.wear("lamina-lining", { parts: ["arms"], sleeveFrom: L.upper - 0.02, sleeve: L.arm - 0.01 }, under, { off: 0.0095, smooth: 6, hem: 0.004 });
  const run = (part: "shoulder" | "forearm" | "thigh" | "shin", from: number, to: number, base: number, bone: (s: string) => string) => {
    const n = Math.max(2, Math.round((to - from) / 0.032)), step = (to - from) / n;
    eachSide((s) => {
      for (let i = n - 1; i >= 0; i--) k.onLimb("lamina", part, s, iron, { from: from + i * step, to: from + i * step + step * 1.28, a0: -PI, a1: PI, cols: 32, rows: 2, off: (v) => base + 0.0055 * v, hold: k.bone(bone(s)), hem: 0.0035, tucked: true });
    });
  };
  if (arms) {
    run("shoulder", 0.085, L.upper - 0.045, 0.025, (s) => `upper.${s}`);
    run("forearm", 0.055, L.arm - L.upper - 0.035, 0.0135, (s) => `twist.${s}`);
  } else {
    run("thigh", L.thigh * 0.6, L.thigh - 0.05, 0.018, (s) => `thigh.${s}`);
    run("shin", 0.055, L.leg - L.thigh - 0.045, 0.0165, (s) => `shin.${s}`);
  }
}

// ── Maya ──

/** Quilted cotton jerkin with a jaguar skin over it and a jade plaque. */
export function jaguarVest(k: Kit, cotton: string, pelt: string, jade: string) {
  const y = k.t.y, fur = M.fur(pelt, "jaguar", true), cut = { neck: -0.03, scoop: 0.035, armhole: 0.004, bottom: y.belt - 0.04 };
  k.wear("cotton", { neck: -0.012, scoop: 0.03, sleeve: 0.075, bottom: y.belt - 0.04 }, M.quilted(cotton, true), { off: 0.013, smooth: 12, hem: 0.008 });
  k.wear("jaguar", cut, fur, { off: 0.022, smooth: 16, hem: 0.007 });
  k.add("jaguar-edge", k.t.shell(cut, { off: 0.0235, smooth: 16 }).piping(0.005), M.cloth("#a5281c", "wool"));
  k.hang("jaguar-skirt", fur, { top: y.belt, bottom: y.belt - 0.13, off: 0.034, flare: 0.03, pleats: 7, depth: 0.005, cols: 84, rows: 7, hem: 0.006 });
  const front = frontAt(k), h = y.armpit - 0.055, stone = new THREE.MeshPhysicalMaterial({ color: jade, roughness: 0.18, clearcoat: 0.8 });
  k.stud("chest", new THREE.BoxGeometry(0.13, 0.032, 0.01, 6, 1, 1), stone, 0, h, front(0, h) + 0.034);
  for (const x of [-0.04, 0, 0.04]) k.stud("chest", new THREE.CapsuleGeometry(0.0058, 0.026, 4, 10), stone, x, h - 0.036, front(x, h - 0.036) + 0.033);
  for (const s of [-1, 1]) strapOver(k, front, M.leather("#3a2417"), 0.007, 0.0275, [s * 0.056, h + 0.014], [s * 0.078, y.neck - 0.035]);
}

/** Cuffs of jade tubes on the wrists or ankles. */
export function jadeCuffs(k: Kit, color: string, where: "arms" | "legs") {
  const L = k.t.length, arms = where === "arms", end = arms ? L.arm - L.upper - 0.012 : L.leg - L.thigh - 0.03, stuff = M.scales(color, false, true);
  eachSide((s) => {
    const hold = k.bone(arms ? `twist.${s}` : `shin.${s}`), part = arms ? "forearm" : "shin";
    k.onLimb("jade-cuff", part, s, { ...stuff, size: 0.07 }, { from: end - 0.05, to: end, a0: -PI, a1: PI, cols: 36, rows: 5, off: (v) => 0.0075 + 0.002 * Math.sin(v * PI), hold, hem: 0.004 });
    for (const at of [end - 0.054, end - 0.004]) k.onLimb("cuff-edge", part, s, M.leather("#a5281c"), { from: at, to: at + 0.008, a0: -PI, a1: PI, cols: 36, rows: 1, off: () => 0.0105, hold, hem: 0.003 });
  });
}

// ── Tang ──

/** "Bright armour": two mirror discs and a belly plate tied over laced iron scales, with long hanging skirts. */
export function mingguang(k: Kit, metal: string, cord: string, silk: string) {
  const y = k.t.y, steel = M.metal("#d5dade", 0.98), gold = M.metal("#cfa045", 0.9), front = frontAt(k), red = M.cloth(silk, "silk", true);
  A.lacedArmour(k, metal, cord, { skirt: 0.36, panels: 5, shoulders: "caps" });
  const h = y.armpit + 0.002, r = 0.066;
  for (const s of [-1, 1]) {
    const x = s * 0.074, z = (front(x, h) + front(x * 0.4, h)) / 2 + 0.033, turn: [number, number, number] = [-0.1, s * 0.3, 0];
    k.stud("chest", new THREE.LatheGeometry([[0, 0.017], [0.012, 0.016], [0.016, 0.0125], [r * 0.6, 0.0115], [r, 0.003]].reverse().map(([a, b]) => new THREE.Vector2(a, b)), 44).rotateX(PI / 2), steel, x, h, z, turn);
    k.stud("chest", new THREE.TorusGeometry(r, 0.0062, 10, 44), gold, x, h, z + 0.002, turn);
    strapOver(k, front, red, 0.013, 0.0385, [x * 1.2, h + r * 0.9], [s * 0.112, y.neck - 0.045]);
    strapOver(k, front, red, 0.013, 0.036, [s * 0.01, h - 0.05], [s * 0.115, y.belt + 0.1]);
  }
  strapOver(k, front, red, 0.015, 0.045, [0, h + 0.075], [0, y.belt + 0.09]);
  // Belly guard under the knot.
  const b = onTrunk(k, y.belt + 0.075, 0, 0.032);
  k.stud("spine", new THREE.SphereGeometry(0.078, 30, 14, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 0.72, 0.24), steel, b.x, b.y, b.z);
  k.stud("spine", new THREE.TorusGeometry(0.078, 0.006, 10, 40).scale(1, 0.72, 1), gold, b.x, b.y, b.z + 0.001);
  k.stud("chest", new THREE.TorusKnotGeometry(0.0125, 0.0042, 50, 7, 2, 3).scale(1, 1, 0.6), red, 0, h - 0.05, front(0, h - 0.05) + 0.048);
}

// ── Normandy ──

/** Mail coat to the knee with loose sleeves, and the laced square on the breast that the tapestry shows. */
export function hauberk(k: Kit, metal: string, edge: string) {
  const y = k.t.y, front = frontAt(k), braid = M.leather(edge), top = y.neck - 0.055, low = y.armpit - 0.055, w = 0.088;
  A.mailShirt(k, metal, { sleeve: k.t.length.upper + 0.13, drop: (y.belt - y.knee) * 1.04 });
  for (const s of [-1, 1]) strapOver(k, front, braid, 0.014, 0.022, [s * w, low], [s * w, top]);
  for (const h of [low, top]) strapOver(k, front, braid, 0.014, 0.0235, [-w - 0.007, h], [w + 0.007, h]);
  const knots = cluster(k, "chest", braid);
  for (const s of [-1, 1]) for (const h of [low, top]) knots.put(new THREE.SphereGeometry(0.0085, 10, 8), s * w, h, front(s * w, h) + 0.026);
  knots.done();
}
