/** Weapons of the second dozen world fighters, one group per culture. Same rules as duelWeaponsWorld.ts; returns null for anything it doesn't know. */
import * as THREE from "three";
import { add, ash, axeHead, ball, blade, bone, brass, cord, darkwood, hide, iron, point, rod, shared, spearhead, steel, turned, wound, type WeaponModel } from "./duelWeapons";
import { bronze, grip, guard, hanging, plank } from "./duelWeaponsWorld";
import * as M from "./human/materials";

const PI = Math.PI;
const maple = () => shared("maple", () => {
  const m = M.wood("#7a4a26");
  m.mat.roughness = 0.42;
  return m;
});
const wool = () => shared("slingwool", () => M.checked("#d9c9a4", "#7a2a20"));
const silver = () => shared("silver", () => M.metal("#c9ced2", 0.9));
const black = () => shared("blackcord", () => M.cloth("#15161b", "silk"));
const curve = (...p: [number, number, number][]) => new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)));

/** A plain spear with its own head. */
function spear(o: { from: number; tip: number; end: number; width: number; r?: number; wood?: THREE.Material; head?: THREE.Material; bind?: THREE.Material }): WeaponModel {
  const g = new THREE.Group(), r = o.r ?? 0.0145;
  add(g, rod(o.from, o.tip + 0.01, r, r * 0.92), o.wood ?? ash());
  spearhead(g, o.tip, o.end, o.width, o.head ?? steel(), r);
  wound(g, -0.08, 0.09, r + 0.001, o.bind ?? hide(), 15);
  return { object: g, edge: [o.tip, o.end], offhand: 0.5 };
}

export function worldWeapon2(name: string): WeaponModel | null {
  const n = name.toLowerCase(), g = new THREE.Group();

  // ── Assyria ──
  if (/assyrian iron sword/.test(n)) {
    grip(g, -0.06, 0.04, 0.0125, bone());
    add(g, turned([[0.002, -0.095], [0.021, -0.088], [0.018, -0.07], [0.011, -0.06]]).scale(0.8, 1, 1.15), bronze());
    add(g, plank([[-0.034, 0.045], [0.034, 0.045], [0.026, 0.062], [-0.026, 0.062]], 0.016, 0.003), bronze());
    add(g, blade({ from: 0.058, to: 0.66, width: (v) => (0.044 - 0.008 * v) * point(v, 0.84, 0.8), thick: (v) => 0.0098 - 0.004 * v }), steel());
    return { object: g, edge: [0.14, 0.66], offhand: -0.09 };
  }
  if (/iron thrusting spear/.test(n)) return spear({ from: -0.75, tip: 0.98, end: 1.26, width: 0.048 });

  // ── Dacia ──
  if (/falx/.test(n)) {
    // Shaft and blade of nearly equal length; the blade curls forward and is sharp on the inside.
    add(g, rod(-0.52, 0.42, 0.0165, 0.0155).scale(0.85, 1, 1.15), ash());
    wound(g, 0.27, 0.42, 0.0172, hide(), 14);
    for (const y of [0.29, 0.41]) add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.014, 18).scale(0.9, 1, 1.15), iron(), 0, y, 0);
    add(g, blade({ from: 0.38, to: 1.2, width: (v) => (0.042 + 0.004 * Math.sin(v * PI)) * point(v, 0.72, 0.8), thick: (v) => 0.0098 - 0.004 * v, bend: (v) => 0.02 * Math.sin(v * PI) - 0.27 * Math.max(0, (v - 0.3) / 0.7) ** 2.1, single: true, groove: 0.3, grooveTo: 0.6 }, 56), steel());
    return { object: g, edge: [0.6, 1.2], offhand: -0.3 };
  }
  if (/\bsica\b/.test(n)) {
    grip(g, -0.075, 0.04, 0.013, darkwood());
    add(g, ball(0.018, 0.8, 0.8, 1.2), bronze(), 0, -0.085, 0);
    add(g, new THREE.CylinderGeometry(0.017, 0.017, 0.012, 18), bronze(), 0, 0.046, 0);
    add(g, blade({ from: 0.05, to: 0.45, width: (v) => 0.036 * point(v, 0.62, 0.8), thick: (v) => 0.0085 - 0.003 * v, bend: (v) => 0.018 * Math.sin(v * PI) - 0.1 * v ** 2.2, single: true }, 34), steel());
    return { object: g, edge: [0.12, 0.45], offhand: -0.08 };
  }

  // ── Benin ──
  if (/umozo/.test(n)) {
    grip(g, -0.07, 0.045, 0.0125, hide());
    for (const y of [-0.085, 0.054]) add(g, turned([[0.004, y - 0.01], [0.019, y - 0.006], [0.019, y + 0.006], [0.004, y + 0.01]]), brass());
    // Narrow at the hand, broad near the end, with a line of openwork down the middle.
    add(g, blade({ from: 0.06, to: 0.72, width: (v) => (0.034 + 0.05 * Math.sin(Math.min(1, v / 0.78) * (PI / 2)) ** 3) * point(v, 0.78, 0.62), thick: (v) => 0.0085 - 0.0035 * v }, 48), steel());
    for (let i = 0; i < 5; i++) for (const x of [-1, 1]) add(g, new THREE.TorusGeometry(0.0085, 0.002, 6, 18).rotateY(PI / 2), brass(), x * 0.0035, 0.2 + i * 0.075, 0);
    return { object: g, edge: [0.2, 0.72], offhand: -0.09 };
  }
  if (/benin.*spear/.test(n)) {
    const thrown = /throwing/.test(n), m = thrown ? spear({ from: -0.6, tip: 0.72, end: 0.98, width: 0.052, r: 0.0095, wood: darkwood() }) : spear({ from: -0.8, tip: 1.05, end: 1.5, width: 0.088, wood: darkwood(), bind: brass() });
    if (!thrown) for (const y of [0.94, 0.98, 1.02]) add(m.object, new THREE.CylinderGeometry(0.0185, 0.0185, 0.014, 18), brass(), 0, y, 0);
    return m;
  }

  // ── Andes ──
  if (/sling/.test(n)) {
    // Swung back behind his head: two woven cords with the stone in a cradle at the end. The stone is what leaves.
    const shot = new THREE.Group(), stone = add(shot, ball(0.03, 1, 1.25, 1), shared("slingstone", () => M.plain("#8b857c", 0.8)), 0, -0.56, 0);
    stone.rotation.z = 0.3;
    for (const s of [-1, 1]) add(g, new THREE.TubeGeometry(curve([0, 0.05, 0], [s * 0.006, -0.12, 0], [s * 0.012, -0.36, s * 0.01], [s * 0.03, -0.53, s * 0.012]), 30, 0.0036, 7), wool());
    add(g, new THREE.SphereGeometry(0.036, 18, 10, 0, PI * 2, PI * 0.5, PI * 0.5).scale(1, 1.25, 1), wool(), 0, -0.56, 0);
    hanging(g, -0.02, 0.01, 3, 0.07, ["#a3271f"]);
    g.add(shot);
    return { object: g, edge: [0.02, 0.08], offhand: 0.3, missile: shot };
  }
  if (/star-headed/.test(n)) {
    add(g, rod(-0.16, 0.6, 0.0135, 0.0125), maple());
    wound(g, -0.1, 0.06, 0.0148, wool(), 12);
    const star = new THREE.Shape(), arms = 6;
    for (let i = 0; i < arms * 2; i++) {
      const a = (i / (arms * 2)) * PI * 2, r = i % 2 ? 0.032 : 0.069;
      star[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
    add(g, new THREE.ExtrudeGeometry(star, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.007, bevelSegments: 3 }).translate(0, 0, -0.011).rotateX(PI / 2), bronze(), 0, 0.585, 0);
    add(g, turned([[0.0135, 0.545], [0.022, 0.555], [0.022, 0.617], [0.0145, 0.627], [0.002, 0.64]]), bronze());
    hanging(g, 0.53, 0.012, 5, 0.1, ["#a3271f", "#e0b23a"]);
    return { object: g, edge: [0.52, 0.65], offhand: -0.12 };
  }
  if (/inca.*spear/.test(n)) {
    const m = spear({ from: -0.75, tip: 1.08, end: 1.34, width: 0.05, wood: maple(), head: bronze(), bind: wool() });
    hanging(m.object, 1.06, 0.012, 8, 0.12, ["#a3271f", "#e0b23a"]);
    return m;
  }

  // ── Landsknechts ──
  if (/zweih/.test(n)) {
    // Long leather grip, ringed cross-guard, blunt stretch above it, then two hooks before the edge begins.
    add(g, turned([[0.012, -0.36], [0.0155, -0.2], [0.0125, 0.045]], 16).scale(0.88, 1, 1.12), hide());
    wound(g, -0.35, 0.035, 0.0142, hide(), 34);
    add(g, turned([[0.002, -0.425], [0.02, -0.415], [0.026, -0.395], [0.013, -0.362]], 20), steel());
    guard(g, steel(), 0.165, 0.055, 0.008);
    for (const z of [-1, 1]) add(g, new THREE.TorusGeometry(0.017, 0.0045, 8, 22).rotateY(PI / 2), steel(), 0, 0.055, z * 0.186);
    for (const x of [-1, 1]) add(g, new THREE.TorusGeometry(0.038, 0.0045, 8, 26, PI).rotateX(-PI / 2).rotateY(x * PI / 2), steel(), x * 0.002, 0.06, 0);
    add(g, blade({ from: 0.06, to: 0.27, width: () => 0.031, thick: () => 0.0115 }, 6), hide());
    for (const z of [-1, 1]) add(g, new THREE.ConeGeometry(0.0095, 0.075, 6).scale(0.55, 1, 1).translate(0, 0.0375, 0).rotateX(z * 1.15), steel(), 0, 0.262, z * 0.012);
    // Flame-shaped edge, as on many of the showier ones.
    add(g, blade({ from: 0.26, to: 1.16, width: (v) => (0.049 - 0.012 * v + 0.005 * Math.sin(v * 58)) * point(v, 0.94, 0.7), thick: (v) => 0.0085 - 0.003 * v, bend: (v) => 0.0042 * Math.sin(v * 58) }, 110), steel());
    return { object: g, edge: [0.3, 1.15], offhand: -0.24 };
  }
  if (/katzbalger/.test(n)) {
    grip(g, -0.075, 0.04);
    add(g, turned([[0.0115, -0.075], [0.0225, -0.105], [0.024, -0.113], [0.002, -0.118]], 20).scale(0.8, 1, 1.15), steel());
    // The guard bends into a flat S, one arm to each side.
    add(g, new THREE.TubeGeometry(curve([0.03, 0.052, -0.004], [0.047, 0.052, -0.032], [0.03, 0.052, -0.062], [0, 0.052, -0.045], [0, 0.052, 0], [0, 0.052, 0.045], [-0.03, 0.052, 0.062], [-0.047, 0.052, 0.032], [-0.03, 0.052, 0.004]), 60, 0.0055, 8), steel());
    add(g, blade({ from: 0.05, to: 0.75, width: (v) => (0.05 - 0.004 * v) * point(v, 0.95, 0.5), thick: (v) => 0.008 - 0.003 * v, groove: 0.45, grooveTo: 0.6 }, 40), steel());
    return { object: g, edge: [0.14, 0.75], offhand: -0.09 };
  }
  if (/halberd/.test(n)) {
    add(g, new THREE.CylinderGeometry(0.017, 0.0185, 1.95, 8, 4).translate(0, 0.2, 0), ash());
    for (const a of [0, PI]) add(g, new THREE.BoxGeometry(0.003, 0.42, 0.014), iron(), Math.sin(a + PI / 2) * 0.0175, 0.86, 0);
    add(g, turned([[0.02, 1.02], [0.0225, 1.04], [0.0215, 1.2], [0.012, 1.24]], 8), steel());
    // Slanting axe blade in front, beak behind, long spike above.
    add(g, axeHead([[0.012, 0.05], [0.06, 0.055], [0.14, 0.135], [0.158, 0.03], [0.146, -0.075], [0.115, -0.125], [0.06, -0.05], [0.012, -0.05]], (z) => 0.022 * Math.max(0, 1 - z / 0.16) + 0.0012), steel(), 0, 1.12, 0);
    add(g, axeHead([[0, 0.03], [0.06, 0.028], [0.125, -0.035], [0.055, -0.012], [0, -0.03]], (z) => 0.017 * Math.max(0, 1 - z / 0.13) + 0.001).rotateY(PI), steel(), 0, 1.12, -0.012);
    add(g, blade({ from: 1.2, to: 1.56, width: (v) => 0.022 * point(v, 0.05, 0.75), thick: (v) => 0.02 * point(v, 0.05, 0.75) }), steel());
    for (let i = 0; i < 18; i++) add(g, new THREE.ConeGeometry(0.0055, 0.09, 5).rotateX(PI).translate(0, -0.045, 0), shared(i % 2 ? "tuft-r" : "tuft-y", () => M.fur(i % 2 ? "#a3271f" : "#e0b03a")), Math.sin(i * 2.4) * 0.016, 1.02, Math.cos(i * 2.4) * 0.016).rotation.set(Math.cos(i * 2.4) * 0.35, 0, -Math.sin(i * 2.4) * 0.35);
    return { object: g, edge: [1.0, 1.55], offhand: 0.55 };
  }

  // ── Ottomans ──
  if (/yatagan/.test(n)) {
    // Eared bone grip, no guard, and a blade that dips forward before it straightens.
    grip(g, -0.07, 0.045, 0.0125, bone());
    for (const x of [-1, 1]) add(g, ball(0.021, 0.42, 1.15, 0.95), bone(), x * 0.0135, -0.09, 0).rotation.z = x * -0.5;
    add(g, new THREE.CylinderGeometry(0.0155, 0.0165, 0.03, 18).scale(0.8, 1, 1.25), silver(), 0, 0.058, 0);
    add(g, blade({ from: 0.06, to: 0.7, width: (v) => (0.034 - 0.004 * Math.sin(v * PI)) * point(v, 0.86, 0.8), thick: (v) => 0.0078 - 0.003 * v, bend: (v) => 0.018 * Math.sin(v * PI * 0.8) - 0.052 * Math.sin(Math.max(0, (v - 0.25) / 0.75) * PI * 0.72), single: true }, 44), steel());
    return { object: g, edge: [0.14, 0.7], offhand: -0.09 };
  }
  if (/kilij|szabla/.test(n)) {
    const polish = /szabla/.test(n), fit = polish ? steel() : brass();
    grip(g, -0.075, 0.045, 0.0125, polish ? hide() : bone());
    add(g, ball(0.0175, 0.8, 0.9, 1.35), fit, 0, -0.084, 0.01);
    guard(g, fit, polish ? 0.062 : 0.055, 0.056, 0.0068);
    add(g, plank([[-0.012, 0.03], [0.012, 0.03], [0.012, 0.085], [0, 0.1], [-0.012, 0.085]], 0.012, 0.002), fit);
    if (polish) {
      // Knuckle bow in front, and the ring for the thumb.
      add(g, new THREE.TubeGeometry(curve([0, 0.056, 0.064], [0, 0.03, 0.075], [0, -0.04, 0.062], [0, -0.086, 0.028]), 24, 0.005, 8), fit);
      add(g, new THREE.TorusGeometry(0.0165, 0.0035, 8, 22).rotateX(PI / 2), fit, 0.021, 0.058, 0);
    }
    add(g, blade({ from: 0.062, to: polish ? 0.9 : 0.8, width: (v) => (0.033 + (v > 0.68 ? 0.009 * Math.sin(((v - 0.68) / 0.32) * PI) : 0)) * point(v, 0.88, 0.75), thick: (v) => 0.0074 - 0.0035 * v, bend: (v) => (polish ? 0.1 : 0.13) * v ** 2.2, single: true, groove: 0.4, grooveTo: 0.66 }, 48), steel());
    return { object: g, edge: [0.15, polish ? 0.9 : 0.8], offhand: -0.1 };
  }

  // ── Ethiopia ──
  if (/shotel/.test(n)) {
    add(g, turned([[0.011, -0.075], [0.0155, -0.055], [0.0125, 0], [0.0155, 0.045]]).scale(0.85, 1, 1.15), shared("buffhorn", () => M.plain("#241a14", 0.35)));
    for (const y of [-0.082, 0.05]) add(g, new THREE.CylinderGeometry(0.0185, 0.0185, 0.007, 20), silver(), 0, y, 0);
    // Straight from the hand, then round into nearly half a circle.
    add(g, blade({ from: 0.052, to: 0.7, width: (v) => 0.034 * point(v, 0.66, 0.85), thick: (v) => 0.0088 - 0.004 * v, bend: (v) => 0.075 * Math.sin(Math.min(1, v / 0.72) * PI) - 0.36 * Math.max(0, (v - 0.36) / 0.64) ** 2.3 }, 64), steel());
    return { object: g, edge: [0.25, 0.7], offhand: -0.09 };
  }
  if (/abyssinian.*spear/.test(n)) return /throwing/.test(n) ? spear({ from: -0.65, tip: 0.72, end: 1.0, width: 0.046, r: 0.0092 }) : spear({ from: -0.85, tip: 1.05, end: 1.52, width: 0.066, r: 0.0128 });

  // ── Shinobi ──
  if (/shuriken/.test(n)) {
    // A four-pointed star held flat between finger and thumb; the whole thing flies.
    const star = new THREE.Shape(), hole = new THREE.Path();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2, r = i % 2 ? 0.017 : 0.052;
      star[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
    hole.absarc(0, 0, 0.007, 0, PI * 2, true);
    star.holes.push(hole);
    add(g, new THREE.ExtrudeGeometry(star, { depth: 0.003, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1 }).rotateY(PI / 2), iron(), 0, 0.045, 0);
    const shot = new THREE.Group();
    shot.add(...g.children);
    g.add(shot);
    return { object: g, edge: [0.02, 0.09], offhand: 0.3, missile: shot };
  }
  if (/shinobi/.test(n)) {
    add(g, rod(-0.14, 0.055, 0.013, 0.0138).scale(0.82, 1, 1.18), shared("rayskin", () => M.plain("#d9d2c0", 0.7)));
    wound(g, -0.135, 0.05, 0.0142, black(), 13, 1.2);
    add(g, ball(0.0175, 0.82, 0.7, 1.15), iron(), 0, -0.142, 0);
    // Square iron guard, larger than usual.
    add(g, plank([[-0.037, 0.0], [0.037, 0.0], [0.037, 0.074], [-0.037, 0.074]], 0.004, 0.0015).translate(0, -0.037, 0).rotateZ(PI / 2), iron(), 0, 0.062, 0);
    add(g, blade({ from: 0.066, to: 0.64, width: (v) => (0.03 - 0.005 * v) * point(v, 0.94, 0.6), thick: (v) => 0.0072 - 0.002 * v, bend: (v) => 0.018 * v * v, single: true, groove: 0.3, grooveTo: 0.6 }, 36), steel());
    return { object: g, edge: [0.14, 0.64], offhand: -0.12 };
  }
  if (/kunai/.test(n)) {
    add(g, rod(-0.06, 0.045, 0.0095, 0.0095), iron());
    wound(g, -0.055, 0.042, 0.0115, black(), 12);
    add(g, new THREE.TorusGeometry(0.0165, 0.0042, 8, 24).rotateY(PI / 2), iron(), 0, -0.078, 0);
    add(g, blade({ from: 0.04, to: 0.24, width: (v) => 0.044 * Math.sin(Math.min(1, v * 3.4 + 0.2) * (PI / 2)) * point(v, 0.28, 0.95), thick: (v) => 0.012 - 0.007 * v }), iron());
    return { object: g, edge: [0.07, 0.24], offhand: -0.07 };
  }

  // ── Hussars ──
  if (/hussar lance/.test(n)) {
    // Fluted and painted, with a wooden ball before the hand and a forked silk pennon.
    const red = shared("lancered", () => M.plain("#8e211c", 0.45)), long = M.striped("#f0ebdf", "#a3231b", true);
    add(g, rod(-0.8, 1.32, 0.0185, 0.0115), red);
    add(g, ball(0.045, 1, 0.92, 1), shared("lancegold", () => M.metal("#c9a24a", 0.85)), 0, 0.15, 0);
    spearhead(g, 1.31, 1.52, 0.032, steel(), 0.0115);
    const flag = new THREE.PlaneGeometry(0.62, 0.2, 24, 6), p = flag.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) + 0.31) / 0.62, y = p.getY(i);
      // Two tails, hanging and trailing back from a lance held level.
      p.setXYZ(i, 0.016 * Math.sin(u * 9 + y * 6) * u, 1.16 + y * (1 - 0.35 * u) + Math.sign(y) * 0.03 * u - 0.32 * u, 0.012 + u * 0.42);
    }
    flag.computeVertexNormals();
    add(g, flag, long.mat);
    return { object: g, edge: [1.3, 1.52], offhand: 0.42 };
  }
  if (/nadziak/.test(n)) {
    add(g, rod(-0.17, 0.62, 0.0135, 0.0125).scale(0.88, 1, 1.12), darkwood());
    wound(g, -0.13, 0.05, 0.0145, hide(), 14);
    add(g, new THREE.CylinderGeometry(0.018, 0.018, 0.085, 8), steel(), 0, 0.61, 0);
    add(g, new THREE.BoxGeometry(0.03, 0.03, 0.055), steel(), 0, 0.61, 0.036);
    add(g, new THREE.CylinderGeometry(0.0235, 0.0235, 0.016, 6).rotateX(PI / 2), steel(), 0, 0.61, 0.07);
    add(g, blade({ from: 0, to: 0.17, width: (v) => 0.026 * (1 - v) + 0.003, thick: (v) => 0.018 * (1 - v) + 0.002, bend: (v) => 0.04 * v * v }, 20).rotateX(-PI / 2), steel(), 0, 0.61, -0.01);
    for (const y of [0.57, 0.65]) add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.008, 18), brass(), 0, y, 0);
    return { object: g, edge: [0.54, 0.66], offhand: -0.12 };
  }

  // ── Haudenosaunee ──
  if (/ball-headed/.test(n)) {
    // One piece of maple: a flat handle that sweeps forward and grips a ball at the end.
    const bend = (y: number) => 0.075 * Math.max(0, (y - 0.22) / 0.3) ** 2, right: [number, number][] = [], left: [number, number][] = [];
    for (let i = 0; i <= 20; i++) {
      const y = -0.13 + (i / 20) * 0.66, half = 0.0165 + 0.011 * Math.max(0, (y - 0.1) / 0.43);
      right.push([bend(y) + half, y]);
      left.unshift([bend(y) - half, y]);
    }
    add(g, plank([...right, ...left], 0.012, 0.0055), maple());
    add(g, ball(0.05), maple(), 0, 0.545, 0.1);
    add(g, new THREE.ConeGeometry(0.008, 0.045, 8).rotateX(PI / 2), iron(), 0, 0.545, 0.168);
    // Carved ridge, burnt lines and a wrist cord.
    for (let i = 0; i < 6; i++) add(g, new THREE.BoxGeometry(0.0245, 0.004, 0.036), shared("burnt", () => M.plain("#1d120b", 0.7)), 0, 0.14 + i * 0.02, bend(0.14 + i * 0.02));
    hanging(g, -0.12, 0, 4, 0.13, ["#ece5d6", "#a3231b"]);
    return { object: g, edge: [0.47, 0.6], offhand: -0.1 };
  }
  if (/pipe tomahawk/.test(n)) {
    add(g, rod(-0.15, 0.5, 0.0125, 0.0115), maple());
    wound(g, -0.09, 0.05, 0.0135, hide(), 12);
    add(g, new THREE.CylinderGeometry(0.0165, 0.0165, 0.045, 16), steel(), 0, 0.46, 0);
    add(g, axeHead([[0.008, 0.018], [0.05, 0.02], [0.115, 0.045], [0.12, 0], [0.112, -0.055], [0.05, -0.022], [0.008, -0.018]], (z) => 0.02 * Math.max(0, 1 - z / 0.12) + 0.0012), steel(), 0, 0.46, 0);
    // The bowl of the pipe stands where another axe has a hammer.
    add(g, new THREE.CylinderGeometry(0.006, 0.006, 0.03, 10).rotateX(PI / 2), steel(), 0, 0.46, -0.028);
    add(g, turned([[0.004, 0.43], [0.0125, 0.44], [0.0155, 0.465], [0.013, 0.49], [0.0165, 0.497], [0.012, 0.497], [0.009, 0.46]]), steel(), 0, 0, -0.045);
    for (const y of [0.2, 0.28, 0.36]) add(g, new THREE.CylinderGeometry(0.0132, 0.0132, 0.006, 16), silver(), 0, y, 0);
    hanging(g, -0.13, 0, 3, 0.12, ["#a3231b", "#ece5d6"]);
    return { object: g, edge: [0.4, 0.52], offhand: -0.1 };
  }

  // ── Highlands ──
  if (/basket-hilt/.test(n)) {
    grip(g, -0.07, 0.045, 0.0125, hide());
    add(g, turned([[0.004, -0.112], [0.017, -0.105], [0.0245, -0.092], [0.013, -0.078]]), steel());
    // Cage of flat bars and pierced plates that leaves room for the whole fist, lined with red cloth.
    const bar = (a: number, thick = 0.0036) => add(g, new THREE.TubeGeometry(curve([Math.sin(a) * 0.034, 0.056, Math.cos(a) * 0.046], [Math.sin(a) * 0.057, 0.025, Math.cos(a) * 0.069], [Math.sin(a) * 0.055, -0.035, Math.cos(a) * 0.066], [Math.sin(a) * 0.016, -0.088, Math.cos(a) * 0.02]), 22, thick, 7), steel());
    for (const a of [-1.75, -1.1, -0.5, 0, 0.5, 1.1, 1.75, 2.5, -2.5]) bar(a);
    for (const y of [0.026, -0.03]) add(g, new THREE.TorusGeometry(0.062, 0.0032, 7, 40, PI * 1.35).rotateX(PI / 2).rotateY(PI * 0.175 - PI / 2 + PI / 2).scale(0.92, 1, 1.1), steel(), 0, y, 0);
    for (const a of [-1.42, 0, 1.42]) add(g, new THREE.CylinderGeometry(0.0155, 0.0155, 0.003, 20).rotateX(PI / 2), steel(), Math.sin(a) * 0.0565, -0.002, Math.cos(a) * 0.0685).rotation.y = a;
    add(g, new THREE.CylinderGeometry(0.046, 0.042, 0.004, 28).scale(0.85, 1, 1.12), shared("basketcloth", () => M.cloth("#8e211c", "wool", true)), 0, 0.053, 0);
    add(g, new THREE.CylinderGeometry(0.047, 0.047, 0.004, 28).scale(0.85, 1, 1.12), steel(), 0, 0.058, 0);
    add(g, blade({ from: 0.056, to: 0.92, width: (v) => (0.04 - 0.012 * v) * point(v, 0.93, 0.7), thick: (v) => 0.0074 - 0.003 * v, groove: 0.45, grooveTo: 0.5 }, 44), steel());
    return { object: g, edge: [0.16, 0.92], offhand: -0.1 };
  }
  if (/\bdirk\b/.test(n)) {
    add(g, turned([[0.002, -0.088], [0.0225, -0.084], [0.021, -0.074], [0.0115, -0.05], [0.0165, -0.01], [0.0165, 0.02], [0.0215, 0.04], [0.02, 0.052]]).scale(0.85, 1, 1.12), shared("bogoak", () => M.wood("#2a1a12")));
    for (let i = 0; i < 3; i++) add(g, new THREE.TorusKnotGeometry(0.009, 0.0016, 40, 5, 2, 3).rotateY(PI / 2), brass(), 0.0135, -0.02 + i * 0.024, 0);
    add(g, blade({ from: 0.05, to: 0.44, width: (v) => 0.034 * (1 - 0.86 * v) + 0.002, thick: (v) => 0.008 - 0.004 * v, single: true, groove: 0.3, grooveTo: 0.55 }, 30), steel());
    return { object: g, edge: [0.1, 0.44], offhand: -0.08 };
  }

  // ── Hawaii ──
  if (/leiomano/.test(n)) {
    const half: [number, number][] = [[0.014, -0.13], [0.0165, -0.1], [0.0145, 0.06], [0.024, 0.13], [0.05, 0.22], [0.056, 0.32], [0.046, 0.42], [0.024, 0.475], [0, 0.485]];
    add(g, plank([...half, ...half.slice(0, -1).reverse().map(([z, y]): [number, number] => [-z, y])], 0.01, 0.005), maple());
    // Shark teeth lashed along both edges, each with its own binding.
    const tooth = new THREE.Shape([[-0.013, 0], [0.013, 0], [0.004, 0.026]].map(([x, y]) => new THREE.Vector2(x, y)));
    const at = (v: number): [number, number, number] => {
      const e = new THREE.CatmullRomCurve3(half.slice(3).map(([z, y]) => new THREE.Vector3(0, y, z))), p = e.getPoint(v), d = e.getTangent(v);
      return [p.y, p.z, Math.atan2(d.z, d.y)];
    };
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const [y, z, turn] = at(0.04 + i * 0.112), geo = new THREE.ExtrudeGeometry(tooth, { depth: 0.003, bevelEnabled: true, bevelSize: 0.001, bevelThickness: 0.001, bevelSegments: 1 }).translate(0, 0, -0.0015).rotateY(-PI / 2).rotateX(PI / 2 + turn);
      if (s < 0) geo.scale(-1, 1, -1);
      add(g, geo, bone(), 0, y, s * (z + 0.003));
      add(g, new THREE.CylinderGeometry(0.0022, 0.0022, 0.024, 6).rotateZ(PI / 2), cord(), 0, y, s * (z - 0.009));
    }
    wound(g, -0.06, 0.06, 0.0165, cord(), 13, 1.1);
    add(g, new THREE.TorusGeometry(0.045, 0.0028, 6, 26).rotateY(PI / 2).scale(1, 1.2, 0.8), cord(), 0, -0.165, 0.01);
    return { object: g, edge: [0.13, 0.49], offhand: -0.09 };
  }
  if (/\bihe\b/.test(n) || /polol[uū]/.test(n)) {
    // One length of dark kauila wood, tapering to its own point; the javelin has rows of barbs.
    const thrown = /\bihe\b/.test(n), tip = thrown ? 1.0 : 1.55, r = thrown ? 0.0105 : 0.0155;
    add(g, turned([[0.004, thrown ? -0.72 : -0.95], [r * 1.15, thrown ? -0.69 : -0.9], [r, 0], [r * 0.95, tip - 0.26], [r * 1.35, tip - 0.2], [r * 0.9, tip - 0.08], [0.0008, tip]], 16), maple());
    if (thrown) for (let row = 0; row < 4; row++) for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2 + row * 0.6, y = tip - 0.16 - row * 0.045;
      add(g, new THREE.ConeGeometry(0.005, 0.034, 5).rotateX(PI).translate(0, -0.008, 0), maple(), Math.sin(a) * r * 1.15, y, Math.cos(a) * r * 1.15).rotation.set(-Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
    }
    wound(g, -0.07, 0.07, r + 0.001, cord(), 13);
    return { object: g, edge: [tip - 0.26, tip], offhand: 0.5 };
  }
  return null;
}
