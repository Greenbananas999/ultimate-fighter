/**
 * More weapon models, one group per culture. `worldWeapon` is asked first; if the weapon's name isn't one of these
 * it returns null and duelWeapons.ts builds a general one. Same rules as there: pointing up, grip at the origin, edges along Z.
 */
import * as THREE from "three";
import type { WeaponKind } from "./duelLook";
import { add, ash, axeHead, ball, blade, bone, brass, cord, darkwood, hide, iron, point, rod, shared, spearhead, steel, turned, wound, type WeaponModel } from "./duelWeapons";
import * as M from "./human/materials";

const PI = Math.PI;
export const bronze = () => shared("bronze", () => M.metal("#b98445", 0.82));
const gold = () => shared("gold", () => M.metal("#d6a83c", 0.95));
const greenstone = () => shared("greenstone", () => new THREE.MeshPhysicalMaterial({ color: "#2c5b43", roughness: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
const polished = () => shared("maire", () => {
  const m = M.wood("#5e3a20");
  m.mat.roughness = 0.4;
  return m;
});
const river = () => shared("riverstone", () => M.plain("#85807a", 0.75));
const rawhide = () => shared("rawhide", () => M.leather("#b0905f"));
const redcloth = () => shared("redcloth", () => M.cloth("#8a1f1a", "silk", true));
const feather = (color: string) => shared(`feather-${color}`, () => M.fur(color, "none", true));
const disc = (r: number, thick: number, sides = 30) => new THREE.CylinderGeometry(r, r, thick, sides);

/** A flat board with rounded edges, drawn as an outline in [z, y] and centred on x. */
export function plank(outline: [number, number][], thick: number, round = 0.004) {
  const s = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: round, bevelThickness: round, bevelSegments: 3, curveSegments: 16 }).translate(0, 0, -thick / 2).rotateY(-PI / 2);
}
/** Feathers tied on by the quill, hanging down from one spot. */
export function hanging(g: THREE.Object3D, y: number, z: number, count: number, long: number, colors: string[]) {
  for (let i = 0; i < count; i++) {
    const geo = new THREE.PlaneGeometry(0.03, long, 2, 6).translate(0, -long / 2, 0), p = geo.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const t = -p.getY(v) / long;
      p.setX(v, p.getX(v) * Math.min(1, 0.3 + t * 4) * (t > 0.9 ? 0.4 : 1));
      p.setZ(v, 0.02 * t * t);
    }
    geo.computeVertexNormals();
    const f = add(g, geo, feather(colors[i % colors.length]), 0, y, z);
    f.rotation.set(0.12 * Math.cos(i * 2.4), (i / count) * PI * 2, 0.16 * Math.sin(i * 2.4 + 1));
  }
}
/** Straight cross-guard along Z. */
export function guard(g: THREE.Object3D, mat: THREE.Material, half: number, y: number, r = 0.008) {
  add(g, new THREE.CapsuleGeometry(r, half * 2, 6, 12).rotateX(PI / 2), mat, 0, y, 0);
}
export function grip(g: THREE.Object3D, from: number, to: number, r = 0.0125, mat = hide()) {
  add(g, rod(from, to, r, r * 1.05).scale(0.85, 1, 1.12), mat);
  wound(g, from + 0.004, to - 0.004, r + 0.001, mat, Math.max(6, Math.round((to - from) * 80)));
}

export function worldWeapon(kind: WeaponKind, name: string): WeaponModel | null {
  const n = name.toLowerCase(), g = new THREE.Group();

  // ── Persia ──
  if (/golden apple|persian spear/.test(n)) {
    add(g, rod(-0.8, 0.98, 0.0155, 0.0135), ash());
    wound(g, -0.09, 0.1, 0.016, hide(), 16);
    spearhead(g, 0.97, 1.27, 0.05, steel());
    // The gold apple that marked the king's own guard, in place of a butt-spike.
    add(g, turned([[0.0165, -0.84], [0.0185, -0.8], [0.0165, -0.77]]), gold());
    add(g, ball(0.034, 1, 0.94, 1), gold(), 0, -0.862, 0);
    for (let i = 0; i < 8; i++) add(g, new THREE.TorusGeometry(0.0335, 0.0018, 5, 24), gold(), 0, -0.862, 0).rotation.y = (i / 8) * PI;
    return { object: g, edge: [0.97, 1.27], offhand: 0.45 };
  }
  if (/akinakes/.test(n)) {
    grip(g, -0.06, 0.035, 0.0125, bone());
    add(g, new THREE.CapsuleGeometry(0.0105, 0.055, 6, 12).rotateX(PI / 2), gold(), 0, -0.07, 0);
    // The heart-shaped guard typical of these daggers.
    for (const z of [-1, 1]) add(g, ball(0.02, 0.6, 0.85, 1.1), gold(), 0, 0.045, z * 0.016);
    add(g, blade({ from: 0.05, to: 0.46, width: (v) => (0.046 - 0.01 * v) * point(v, 0.6, 0.9), thick: (v) => 0.0105 - 0.005 * v }), steel());
    return { object: g, edge: [0.1, 0.46], offhand: -0.08 };
  }

  // ── Egypt ──
  if (/khopesh/.test(n)) {
    add(g, turned([[0.004, -0.095], [0.019, -0.088], [0.0135, -0.06], [0.0125, 0.03], [0.0165, 0.05]]).scale(0.85, 1, 1.15), shared("ebony", () => M.plain("#241813", 0.4)));
    for (const y of [-0.05, 0.045]) add(g, disc(0.0165, 0.008), gold(), 0, y, 0);
    // A straight shank, then the sickle: it swings out, comes back, and is sharp along the outside.
    const bend = (v: number) => (v < 0.36 ? 0 : -0.088 * Math.sin(((v - 0.36) / 0.64) * PI * 0.94) + 0.014 * ((v - 0.36) / 0.64) ** 2);
    add(g, blade({ from: 0.045, to: 0.62, width: (v) => (v < 0.36 ? 0.021 : 0.021 + 0.028 * Math.sin(Math.min(1, (v - 0.36) / 0.4) * (PI / 2))) * point(v, 0.95, 0.5), thick: (v) => (v < 0.36 ? 0.0125 : 0.0125 - 0.006 * ((v - 0.36) / 0.64)), bend, single: true, groove: 0.25 }, 60), bronze());
    return { object: g, edge: [0.26, 0.61], offhand: -0.08 };
  }
  if (/bronze.*axe|egyptian axe/.test(n)) {
    // New Kingdom axe: a tall narrow blade let into the haft and lashed with rawhide.
    add(g, rod(-0.14, 0.52, 0.0155, 0.0135).scale(0.82, 1, 1.2), ash());
    add(g, axeHead([[0.0, 0.062], [0.022, 0.032], [0.07, 0.03], [0.1, 0.045], [0.106, 0], [0.1, -0.045], [0.07, -0.03], [0.022, -0.032], [0.0, -0.062]], (z) => 0.011 * Math.max(0.1, 1 - z / 0.11)), bronze(), 0, 0.45, 0.006);
    wound(g, 0.4, 0.5, 0.0165, rawhide(), 9, 1.25);
    return { object: g, edge: [0.36, 0.52], offhand: -0.1 };
  }
  if (/bronze/.test(n) && (kind === "spear" || kind === "javelin")) {
    const thin = kind === "javelin", r = thin ? 0.0095 : 0.0145, tip = thin ? 0.78 : 1.2;
    add(g, rod(thin ? -0.55 : -0.8, tip + 0.01, r, r * 0.95), ash());
    spearhead(g, tip, tip + (thin ? 0.18 : 0.26), thin ? 0.036 : 0.05, bronze(), r);
    wound(g, -0.08, 0.08, r + 0.001, cord(), 14);
    return { object: g, edge: [tip, tip + (thin ? 0.18 : 0.26)], offhand: 0.5 };
  }

  // ── Gaul ──
  if (/la t[eè]ne|gallic long/.test(n)) {
    grip(g, -0.05, 0.045, 0.0125, darkwood());
    add(g, ball(0.017), bronze(), 0, 0, 0).scale.set(0.9, 0.5, 1.1);
    // Waisted hilt with two horns above and two below.
    for (const z of [-1, 1]) {
      add(g, new THREE.CapsuleGeometry(0.0085, 0.04, 6, 10).rotateX(z * 0.75).translate(0, -0.075, z * 0.02), darkwood());
      add(g, ball(0.0125), bronze(), 0, -0.096, z * 0.038);
    }
    add(g, axeHead([[-0.036, -0.016], [-0.02, 0.01], [0, 0.017], [0.02, 0.01], [0.036, -0.016], [0, -0.004]], () => 0.018), iron(), 0, 0.058, 0);
    add(g, blade({ from: 0.055, to: 0.88, width: (v) => (0.05 - 0.004 * v) * point(v, 0.92, 0.6), thick: (v) => 0.0078 - 0.003 * v, groove: 0.35, grooveTo: 0.85 }, 40), steel());
    return { object: g, edge: [0.15, 0.88], offhand: -0.1 };
  }

  // ── Crusader ──
  if (/arming sword/.test(n)) {
    grip(g, -0.065, 0.04);
    add(g, disc(0.027, 0.018).rotateZ(PI / 2), steel(), 0, -0.086, 0);
    for (const x of [-1, 1]) add(g, disc(0.0155, 0.004).rotateZ(PI / 2), brass(), x * 0.0105, -0.086, 0);
    guard(g, steel(), 0.092, 0.05, 0.0072);
    add(g, blade({ from: 0.055, to: 0.88, width: (v) => (0.053 - 0.021 * v) * point(v, 0.9, 0.7), thick: (v) => 0.008 - 0.003 * v, groove: 0.5, grooveTo: 0.72 }, 44), steel());
    return { object: g, edge: [0.15, 0.88], offhand: -0.08 };
  }

  // ── India ──
  if (/khanda|talwar/.test(n)) {
    const straight = /khanda/.test(n);
    add(g, turned([[0.0105, -0.055], [0.0165, -0.005], [0.0105, 0.045]]).scale(0.9, 1, 1.1), gold());
    add(g, disc(0.034, 0.005), gold(), 0, -0.062, 0);
    add(g, ball(0.012, 1, 0.7, 1), gold(), 0, -0.069, 0);
    if (straight) {
      // Spike on the pommel, padded guard plate and a broad knuckle bow.
      add(g, turned([[0.0075, -0.07], [0.0055, -0.13], [0.003, -0.165], [0.0005, -0.17]]), gold());
      const bow = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.056, 0.042), new THREE.Vector3(0, 0.02, 0.066), new THREE.Vector3(0, -0.03, 0.062), new THREE.Vector3(0, -0.06, 0.032)]);
      add(g, new THREE.TubeGeometry(bow, 20, 0.0055, 8).scale(2.1, 1, 1), gold());
      add(g, plank([[-0.05, 0.05], [0.05, 0.05], [0.04, 0.066], [0.014, 0.07], [0, 0.098], [-0.014, 0.07], [-0.04, 0.066]], 0.012, 0.002), gold());
      // Broad blade that widens to a blunt tip, stiffened down the back.
      add(g, blade({ from: 0.06, to: 0.89, width: (v) => (0.043 + 0.019 * v * v) * point(v, 0.95, 0.5), thick: () => 0.0062 }, 44), steel());
      add(g, blade({ from: 0.06, to: 0.62, width: (v) => 0.015 * point(v, 0.88, 0.6), thick: () => 0.0095, bend: (v) => 0.017 + 0.003 * v }, 16), gold());
      return { object: g, edge: [0.15, 0.88], offhand: -0.12 };
    }
    guard(g, gold(), 0.045, 0.054, 0.0075);
    for (const z of [-1, 1]) add(g, ball(0.0125, 0.8, 1, 1), gold(), 0, 0.054, z * 0.054);
    add(g, blade({ from: 0.056, to: 0.84, width: (v) => (0.033 + 0.006 * v) * point(v, 0.86, 0.75), thick: (v) => 0.0068 - 0.003 * v, bend: (v) => 0.11 * v * v, single: true, groove: 0.3, grooveTo: 0.7 }, 44), steel());
    return { object: g, edge: [0.15, 0.84], offhand: -0.1 };
  }
  if (/katar/.test(n)) {
    // Punch dagger: the fist closes on a bar between two side arms, so the blade runs on from the knuckles.
    for (const z of [-1, 1]) {
      add(g, new THREE.BoxGeometry(0.007, 0.2, 0.014), gold(), 0, -0.02, z * 0.046);
      add(g, ball(0.009), gold(), 0, -0.12, z * 0.046);
    }
    for (const y of [-0.012, 0.014]) {
      add(g, new THREE.CylinderGeometry(0.0062, 0.0062, 0.09, 10).rotateX(PI / 2), gold(), 0, y, 0);
      add(g, ball(0.0095), gold(), 0, y, 0);
    }
    add(g, plank([[-0.052, 0.06], [0.052, 0.06], [0.043, 0.082], [0, 0.104], [-0.043, 0.082]], 0.01, 0.002), gold());
    add(g, blade({ from: 0.075, to: 0.36, width: (v) => 0.082 * (1 - v) ** 0.85 + 0.004, thick: (v) => 0.0115 - 0.003 * v }, 30), steel());
    return { object: g, edge: [0.1, 0.36], offhand: -0.05 };
  }

  // ── China ──
  if (/staff/.test(n) && !/taiaha/.test(n)) {
    // Waxwood pole, thicker at the butt, with iron ferrules.
    add(g, rod(-0.78, 1.14, 0.0185, 0.0135), shared("waxwood", () => {
      const m = M.wood("#c19a5c");
      m.mat.roughness = 0.45;
      return m;
    }));
    for (const [y, r] of [[-0.75, 0.0205], [1.11, 0.0155]]) add(g, rod(y - 0.04, y + 0.04, r, r), iron());
    return { object: g, edge: [0.7, 1.14], offhand: 0.55 };
  }
  if (/\bji\b/.test(n)) {
    add(g, rod(-0.85, 1.2, 0.0155, 0.0145).scale(0.85, 1, 1.2), shared("chinalacquer", () => M.plain("#5e1712", 0.32)));
    for (const y of [-0.82, 1.02, 1.16]) add(g, disc(0.0185, 0.022, 18), bronze(), 0, y, 0);
    // One piece of iron: a spear point straight on and a second blade standing out to the side.
    add(g, blade({ from: 1.14, to: 1.5, width: (v) => 0.031 * point(v, 0.55, 0.8), thick: (v) => 0.0105 - 0.004 * v }), steel());
    add(g, blade({ from: 0, to: 0.2, width: (v) => 0.029 * point(v, 0.45, 0.8), thick: (v) => 0.0095 - 0.003 * v }, 20), steel(), 0, 1.2, 0.006).rotation.x = PI / 2 - 0.08;
    wound(g, 1.08, 1.24, 0.0175, cord(), 14);
    for (let i = 0; i < 14; i++) add(g, new THREE.ConeGeometry(0.005, 0.12, 5).rotateX(PI).translate(0, -0.06, 0), feather("#8a1f1a"), Math.sin(i) * 0.013, 1.07, Math.cos(i) * 0.013).rotation.set(Math.cos(i) * 0.24, 0, -Math.sin(i) * 0.24);
    return { object: g, edge: [1.14, 1.49], offhand: 0.55 };
  }
  if (/ring-pommel/.test(n)) {
    grip(g, -0.1, 0.05, 0.0125, cord());
    add(g, new THREE.TorusGeometry(0.0245, 0.0052, 10, 28).rotateY(PI / 2), gold(), 0, -0.13, 0);
    add(g, disc(0.0155, 0.01), gold(), 0, 0.054, 0);
    add(g, blade({ from: 0.055, to: 0.86, width: (v) => (0.031 - 0.003 * v) * point(v, 0.95, 0.6), thick: () => 0.0072, single: true }, 36), steel());
    return { object: g, edge: [0.15, 0.86], offhand: -0.1 };
  }
  if (/\bdao\b/.test(n)) {
    // Ming sabre: disc guard, gently curved blade, red cloth at the pommel.
    grip(g, -0.12, 0.05, 0.0128, cord());
    add(g, disc(0.0185, 0.016, 20), brass(), 0, -0.13, 0);
    add(g, turned([[0.041, 0.046], [0.044, 0.056], [0.041, 0.058], [0.012, 0.062]], 30).scale(0.82, 1, 1), brass());
    add(g, blade({ from: 0.06, to: 0.8, width: (v) => (0.037 + 0.008 * v) * point(v, 0.86, 0.7), thick: (v) => 0.0072 - 0.003 * v, bend: (v) => 0.07 * v * v, single: true, groove: 0.35, grooveTo: 0.65 }, 44), steel());
    for (const s of [-1, 1]) add(g, new THREE.PlaneGeometry(0.035, 0.16, 1, 6).translate(0, -0.08, 0), redcloth(), 0, -0.135, 0).rotation.set(s * 0.25, s * 0.5, 0.1);
    return { object: g, edge: [0.15, 0.8], offhand: -0.09 };
  }

  // ── Scotland and Ireland ──
  if (/claymore/.test(n)) {
    // Highland two-hander: arms sloping towards the blade, each ending in four open rings.
    add(g, turned([[0.0115, -0.29], [0.0155, -0.12], [0.0125, 0.045]], 16).scale(0.88, 1, 1.12), hide());
    wound(g, -0.28, 0.04, 0.0145, hide(), 26);
    add(g, ball(0.025, 0.8, 0.9, 1), iron(), 0, -0.31, 0);
    for (const z of [-1, 1]) {
      add(g, new THREE.CylinderGeometry(0.006, 0.01, 0.155, 8).translate(0, 0.0775, 0).rotateX(z * 1.12), iron(), 0, 0.045, 0);
      for (let i = 0; i < 4; i++) add(g, new THREE.TorusGeometry(0.0095, 0.0032, 6, 16).rotateY(PI / 2), iron(), 0, 0.121 + Math.cos((i / 4) * PI * 2) * 0.013, z * (0.153 + Math.sin((i / 4) * PI * 2) * 0.013));
    }
    add(g, blade({ from: 0.05, to: 1.06, width: (v) => (0.053 - 0.017 * v) * point(v, 0.93, 0.7), thick: (v) => 0.0085 - 0.003 * v, groove: 0.45, grooveTo: 0.35 }, 48), steel());
    return { object: g, edge: [0.2, 1.05], offhand: -0.2 };
  }

  // ── Aotearoa ──
  if (/taiaha/.test(n)) {
    // Long flat striking blade above; carved tongue and head, collar of red feathers and white dog hair below.
    add(g, plank([[-0.012, -0.5], [-0.0135, 0], [-0.017, 0.35], [-0.029, 0.88], [-0.02, 0.96], [0, 0.975], [0.02, 0.96], [0.029, 0.88], [0.017, 0.35], [0.0135, 0], [0.012, -0.5]], 0.014, 0.005), polished());
    add(g, plank([[-0.017, -0.5], [-0.026, -0.55], [-0.024, -0.62], [-0.029, -0.68], [-0.012, -0.78], [0, -0.81], [0.012, -0.78], [0.029, -0.68], [0.024, -0.62], [0.026, -0.55], [0.017, -0.5]], 0.018, 0.005), polished());
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      add(g, new THREE.TorusGeometry(0.0095, 0.0026, 6, 20).rotateY(PI / 2), shared("paua", () => M.metal("#5aa7a0", 0.9)), x * 0.0135, -0.575, z * 0.0125);
      add(g, new THREE.TorusGeometry(0.007, 0.0018, 5, 16).rotateY(PI / 2), polished(), x * 0.0135, -0.655, z * 0.012);
    }
    for (let i = 0; i < 26; i++) add(g, new THREE.ConeGeometry(0.0075, 0.07, 4).rotateX(PI).translate(0, -0.03, 0), feather(i % 4 ? "#a3231b" : "#e6dfcf"), Math.sin(i * 2.4) * 0.014, -0.44 + (i % 2) * 0.018, Math.cos(i * 2.4) * 0.019).rotation.set(Math.cos(i * 2.4) * 0.2, 0, -Math.sin(i * 2.4) * 0.2);
    wound(g, -0.44, -0.4, 0.018, cord(), 6, 1.1);
    return { object: g, edge: [0.55, 0.97], offhand: 0.45 };
  }
  if (/tewhatewha/.test(n)) {
    // Looks like an axe, but the flat "blade" only adds weight: the blow is struck with the front edge of the shaft.
    add(g, rod(-0.5, 0.72, 0.0145, 0.0165).scale(0.8, 1, 1.15), polished());
    add(g, new THREE.ConeGeometry(0.0145, 0.1, 10).rotateX(PI).translate(0, -0.55, 0), polished());
    add(g, plank([[0.01, 0.74], [-0.012, 0.75], [-0.1, 0.71], [-0.135, 0.63], [-0.1, 0.56], [-0.05, 0.545], [-0.01, 0.5], [0.01, 0.48]], 0.01, 0.004), polished());
    hanging(g, 0.55, -0.06, 7, 0.2, ["#e6dfcf", "#3a2a20"]);
    return { object: g, edge: [0.48, 0.74], offhand: -0.25 };
  }
  if (/\bmere\b|patu/.test(n)) {
    const half: [number, number][] = [[0.021, -0.11], [0.024, -0.1], [0.0165, -0.085], [0.0165, 0.02], [0.024, 0.08], [0.042, 0.15], [0.052, 0.215], [0.047, 0.265], [0.028, 0.295], [0, 0.303]];
    const outline = [...half, ...half.slice(0, -1).reverse().map(([z, y]): [number, number] => [-z, y])], geo = plank(outline, 0.008, 0.0075), stone = /mere|pounamu/.test(n) ? greenstone() : river();
    add(g, geo, stone);
    for (const y of [-0.105, -0.093]) add(g, new THREE.CapsuleGeometry(0.0035, 0.036, 4, 8).rotateX(PI / 2).scale(3.4, 1, 1), stone, 0, y, 0);
    add(g, new THREE.TorusGeometry(0.04, 0.0025, 6, 24).rotateY(PI / 2).scale(1, 1.2, 0.8), cord(), 0, -0.12, 0.02);
    return { object: g, edge: [0.08, 0.3], offhand: -0.08 };
  }

  // ── Great Plains ──
  if (/stone-headed|stone war club/.test(n)) {
    add(g, rod(-0.16, 0.56, 0.0115, 0.0105), rawhide());
    wound(g, -0.12, 0.05, 0.0125, hide(), 16);
    // Egg-shaped stone, pointed both ways, held in a band of shrunk rawhide.
    add(g, turned([[0.0005, -0.092], [0.02, -0.07], [0.036, -0.03], [0.039, 0], [0.036, 0.03], [0.02, 0.07], [0.0005, 0.092]], 26).rotateX(PI / 2), river(), 0, 0.575, 0);
    add(g, new THREE.TorusGeometry(0.037, 0.0085, 8, 28).scale(1, 1, 1.7), rawhide(), 0, 0.575, 0);
    wound(g, 0.44, 0.535, 0.0135, rawhide(), 9);
    hanging(g, -0.15, 0, 5, 0.17, ["#e9e2d2", "#8a1f1a"]);
    return { object: g, edge: [0.5, 0.63], offhand: -0.1 };
  }
  if (/feathered lance/.test(n)) {
    add(g, rod(-0.95, 1.2, 0.0145, 0.0125), ash());
    add(g, blade({ from: 1.16, to: 1.5, width: (v) => 0.036 * point(v, 0.3, 0.85), thick: (v) => 0.0085 - 0.003 * v }), steel());
    wound(g, 1.1, 1.22, 0.0145, rawhide(), 12);
    wound(g, -0.12, 0.12, 0.0145, shared("tradecloth", () => M.cloth("#8a1f1a", "wool")), 18);
    for (const y of [1.08, 0.82, -0.62]) hanging(g, y, 0, 4, 0.22, ["#ece5d6", "#2a211b"]);
    return { object: g, edge: [1.15, 1.5], offhand: 0.5 };
  }
  return null;
}
