/** Weapons of the fighters who fill the gaps in time, the caveman and the melee Florida Man. Same rules as duelWeaponsWorld.ts; returns null for anything it doesn't know. */
import * as THREE from "three";
import { add, ash, axeHead, ball, blade, bone, brass, cord, darkwood, hide, iron, point, rod, shared, spearhead, steel, turned, wound, type WeaponModel } from "./duelWeapons";
import { bronze, grip, guard, hanging, plank } from "./duelWeaponsWorld";
import * as M from "./human/materials";

const PI = Math.PI;
const copper = () => shared("copper", () => M.metal("#b8683c", 0.78));
const flint = () => shared("flint", () => M.plain("#6a635a", 0.42));
const gold = () => shared("gold3", () => M.metal("#d6a83c", 0.95));
const garnet = () => shared("garnet", () => new THREE.MeshPhysicalMaterial({ color: "#7c1018", roughness: 0.12, clearcoat: 1 }));
const lacquer = () => shared("blacklacquer3", () => M.plain("#1a1413", 0.3));
const bark = () => shared("bark3", () => M.wood("#4f3823"));
const tar = () => shared("birchtar", () => M.plain("#1d1712", 0.55));
const pink = () => shared("flamingo", () => M.plain("#f0649a", 0.38));
const curve = (...p: [number, number, number][]) => new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)));
const collar = (g: THREE.Object3D, y: number, r: number, tall: number, mat: THREE.Material) => add(g, new THREE.CylinderGeometry(r, r, tall, 20), mat, 0, y, 0);

/** Knapped stone: a leaf-shaped blade whose edge is nibbled all the way along. */
const knapped = (from: number, to: number, width: number, thick = 0.011) => blade({ from, to, width: (v) => (width * Math.sin(Math.min(1, v * 2.4 + 0.3) * (PI / 2)) + 0.0028 * Math.sin(v * 71) + 0.0018 * Math.sin(v * 131)) * point(v, 0.42, 0.85), thick: (v) => thick * (1 - v * 0.6) * (1 + 0.16 * Math.sin(v * 53)) }, 60);

interface Spear { from: number; tip: number; end: number; width: number; r?: number; wood?: THREE.Material; head?: THREE.Material; bind?: THREE.Material; butt?: THREE.Material }
/** A spear with its own head, and a spike on the butt if it has one. */
function spear(o: Spear): WeaponModel {
  const g = new THREE.Group(), r = o.r ?? 0.0145;
  add(g, rod(o.from, o.tip + 0.01, r, r * 0.92), o.wood ?? ash());
  spearhead(g, o.tip, o.end, o.width, o.head ?? steel(), r);
  wound(g, -0.08, 0.09, r + 0.001, o.bind ?? hide(), 15);
  if (o.butt) add(g, turned([[0.0008, o.from - 0.15], [r * 0.55, o.from - 0.04], [r * 1.25, o.from], [r * 1.2, o.from + 0.05]], 16), o.butt);
  return { object: g, edge: [o.tip, o.end], offhand: 0.5 };
}
/** A shaft split at the end to hold a stone point, bound with sinew. */
function stoneSpear(o: { from: number; tip: number; end: number; width: number; r: number; wood: THREE.Material; glue?: THREE.Material }): WeaponModel {
  const g = new THREE.Group();
  add(g, rod(o.from, o.tip + 0.02, o.r, o.r * 0.9), o.wood);
  add(g, knapped(o.tip - 0.02, o.end, o.width), flint());
  if (o.glue) add(g, ball(o.r * 1.35, 1, 2.6, 1), o.glue, 0, o.tip + 0.005, 0);
  wound(g, o.tip - 0.075, o.tip + 0.012, o.r * 1.12, cord(), 13);
  return { object: g, edge: [o.tip, o.end], offhand: 0.5 };
}
/** The part of a thrown spear that leaves the hand is all of it, so nothing more is needed than a light one. */
const thrown = (o: Partial<Spear> = {}) => spear({ from: -0.6, tip: 0.72, end: 0.94, width: 0.04, r: 0.0095, ...o });

export function worldWeapon3(name: string): WeaponModel | null {
  const n = name.toLowerCase(), g = new THREE.Group();

  // ── The Stone Age ──
  if (/stone-tipped thrusting/.test(n)) return stoneSpear({ from: -0.85, tip: 1.0, end: 1.13, width: 0.056, r: 0.0175, wood: bark(), glue: tar() });
  if (/sharpened wooden/.test(n)) {
    // One spruce trunk scraped to a point, thickest towards the front so that it flies straight.
    add(g, turned([[0.002, -1.0], [0.0095, -0.9], [0.0135, -0.3], [0.0155, 0.35], [0.0145, 0.8], [0.009, 1.04], [0.0008, 1.2]], 14), bark());
    add(g, turned([[0.0098, 1.02], [0.0085, 1.07], [0.0012, 1.203]], 14), tar());
    return { object: g, edge: [0.95, 1.2], offhand: 0.5 };
  }
  if (/knotted wooden club/.test(n)) {
    add(g, turned([[0.004, -0.17], [0.02, -0.16], [0.0165, -0.1], [0.0165, 0.07], [0.022, 0.25], [0.035, 0.42], [0.047, 0.56], [0.045, 0.66], [0.026, 0.71], [0.002, 0.715]], 18), bark());
    for (const [y, a, r] of [[0.38, 0.4, 0.02], [0.47, 2.6, 0.024], [0.55, 4.4, 0.026], [0.6, 1.2, 0.027], [0.65, 3.3, 0.022]]) add(g, ball(r, 1, 0.85, 1), bark(), Math.sin(a) * 0.034, y, Math.cos(a) * 0.034);
    return { object: g, edge: [0.42, 0.7], offhand: -0.12 };
  }

  // ── The Copper Age ──
  if (/copper-headed axe/.test(n)) {
    // Yew haft grown with a knee: the copper blade sits in the fork, tarred and bound with hide.
    const wood = shared("yew", () => M.wood("#9a6238"));
    add(g, rod(-0.13, 0.47, 0.0145, 0.0155).scale(0.85, 1, 1.12), wood);
    add(g, new THREE.CapsuleGeometry(0.0175, 0.085, 6, 14).rotateX(PI / 2 + 0.12).scale(0.9, 1, 1), wood, 0, 0.475, 0.035);
    add(g, axeHead([[0, 0.02], [0.06, 0.023], [0.1, 0.037], [0.106, 0], [0.1, -0.037], [0.06, -0.023], [0, -0.02]], (z) => 0.0125 * Math.max(0.06, 1 - z / 0.108)), copper(), 0, 0.467, 0.055);
    const wrap = new THREE.Group();
    wound(wrap, -0.028, 0.03, 0.0198, hide(), 10);
    wrap.rotation.x = PI / 2 + 0.12;
    wrap.position.set(0, 0.47, 0.062);
    g.add(wrap);
    return { object: g, edge: [0.41, 0.52], offhand: -0.1 };
  }
  if (/flint dagger/.test(n)) {
    grip(g, -0.055, 0.045, 0.0122, ash());
    add(g, knapped(0.035, 0.15, 0.028, 0.008), flint());
    wound(g, 0.028, 0.052, 0.0135, cord(), 6);
    add(g, new THREE.TorusGeometry(0.012, 0.0018, 6, 18).rotateY(PI / 2), cord(), 0, -0.068, 0);
    return { object: g, edge: [0.05, 0.15], offhand: -0.06 };
  }

  // ── Sumer ──
  if (/sumerian copper spear/.test(n)) {
    // The point has a tang bent and bound into the shaft, not a socket.
    add(g, rod(-0.8, 1.14, 0.0155, 0.0135), ash());
    wound(g, 1.06, 1.145, 0.0145, cord(), 14);
    add(g, blade({ from: 1.12, to: 1.42, width: (v) => (v < 0.22 ? 0.0095 : 0.044 * Math.sin(Math.min(1, (v - 0.22) * 3 + 0.25) * (PI / 2))) * point(v, 0.45, 0.85), thick: (v) => 0.012 * (1 - v * 0.55) }, 46), copper());
    wound(g, -0.08, 0.09, 0.0165, hide(), 15);
    return { object: g, edge: [1.16, 1.42], offhand: 0.5 };
  }
  if (/sumerian socket axe/.test(n)) {
    add(g, rod(-0.14, 0.52, 0.0145, 0.0135).scale(0.85, 1, 1.12), ash());
    add(g, new THREE.CylinderGeometry(0.0195, 0.0195, 0.075, 18), copper(), 0, 0.485, -0.002);
    for (const y of [0.452, 0.518]) collar(g, y, 0.0215, 0.007, copper());
    // Narrow blade, drooping a little towards the hand.
    add(g, axeHead([[0.01, 0.026], [0.06, 0.012], [0.12, 0.012], [0.133, -0.016], [0.126, -0.05], [0.06, -0.032], [0.01, -0.028]], (z) => 0.021 * Math.max(0.05, 1 - z / 0.134)), copper(), 0, 0.485, 0);
    wound(g, -0.09, 0.055, 0.0152, hide(), 12);
    return { object: g, edge: [0.42, 0.53], offhand: -0.1 };
  }
  if (/^copper dagger/.test(n)) {
    grip(g, -0.055, 0.04, 0.0125, darkwood());
    add(g, ball(0.0185, 0.8, 0.7, 1.15), gold(), 0, -0.066, 0);
    for (let i = 0; i < 3; i++) for (const x of [-1, 1]) add(g, ball(0.0036), gold(), x * 0.0115, -0.03 + i * 0.026, 0);
    collar(g, 0.045, 0.0165, 0.01, gold());
    add(g, blade({ from: 0.045, to: 0.3, width: (v) => 0.042 * (1 - 0.35 * v) * point(v, 0.5, 0.85), thick: (v) => 0.0095 - 0.005 * v }), copper());
    return { object: g, edge: [0.08, 0.3], offhand: -0.07 };
  }

  // ── Kerma ──
  if (/nubian spear/.test(n)) return spear({ from: -0.8, tip: 1.05, end: 1.32, width: 0.05, r: 0.0132, wood: darkwood(), head: bronze(), bind: hide() });
  if (/kerma dagger/.test(n)) {
    // Ivory pommel like a half moon, tortoiseshell grip, long tapering blade.
    grip(g, -0.06, 0.04, 0.0122, shared("tortoise", () => M.plain("#3a2314", 0.25)));
    add(g, plank([[-0.03, -0.088], [-0.036, -0.07], [-0.014, -0.058], [0.014, -0.058], [0.036, -0.07], [0.03, -0.088], [0, -0.096]], 0.016, 0.004), bone());
    add(g, plank([[-0.022, 0.036], [0.022, 0.036], [0.026, 0.058], [-0.026, 0.058]], 0.012, 0.003), bronze());
    add(g, blade({ from: 0.054, to: 0.46, width: (v) => 0.042 * (1 - 0.5 * v) * point(v, 0.82, 0.8), thick: (v) => 0.0105 - 0.005 * v }), bronze());
    return { object: g, edge: [0.1, 0.46], offhand: -0.08 };
  }

  // ── Mycenae ──
  if (/mycenaean long spear/.test(n)) return spear({ from: -0.95, tip: 1.4, end: 1.76, width: 0.05, r: 0.0165, head: bronze(), butt: bronze() });
  if (/horned bronze sword/.test(n)) {
    grip(g, -0.065, 0.035, 0.0125, bone());
    add(g, ball(0.0225, 0.85, 0.85, 1), bone(), 0, -0.082, 0);
    collar(g, -0.064, 0.0165, 0.007, gold());
    // Shoulders of the hilt turned up into two horns.
    for (const z of [-1, 1]) add(g, new THREE.TubeGeometry(curve([0, 0.044, 0], [0, 0.043, z * 0.026], [0, 0.052, z * 0.044], [0, 0.07, z * 0.05]), 18, 0.0062, 8), bronze());
    for (const z of [-0.014, 0.014]) for (const x of [-1, 1]) add(g, ball(0.0042), gold(), x * 0.011, 0.043, z);
    add(g, blade({ from: 0.045, to: 0.78, width: (v) => (0.043 - 0.022 * v) * point(v, 0.9, 0.8), thick: (v) => 0.0125 - 0.006 * v }, 44), bronze());
    return { object: g, edge: [0.14, 0.78], offhand: -0.1 };
  }
  if (/^bronze dagger/.test(n)) {
    grip(g, -0.055, 0.04, 0.0122, darkwood());
    add(g, ball(0.0175, 0.8, 0.8, 1.1), gold(), 0, -0.068, 0);
    add(g, plank([[-0.026, 0.036], [0.026, 0.036], [0.018, 0.056], [-0.018, 0.056]], 0.012, 0.003), gold());
    add(g, blade({ from: 0.05, to: 0.32, width: (v) => 0.044 * (1 - 0.45 * v) * point(v, 0.7, 0.8), thick: (v) => 0.01 - 0.005 * v }), bronze());
    return { object: g, edge: [0.08, 0.32], offhand: -0.07 };
  }

  // ── Shang ──
  if (/dagger-axe/.test(n)) {
    // A dagger set crosswise on the pole: hooks, chops and pecks.
    add(g, rod(-0.42, 0.86, 0.0165, 0.015).scale(0.82, 1, 1.18), lacquer());
    wound(g, -0.1, 0.1, 0.0172, shared("ge-red", () => M.cloth("#8a1f1a", "silk")), 18, 1.1);
    add(g, axeHead([[-0.075, 0.018], [0.012, 0.022], [0.02, 0.034], [0.14, 0.026], [0.215, -0.006], [0.14, -0.026], [0.05, -0.03], [0.03, -0.05], [0.022, -0.1], [0.008, -0.1], [0.008, -0.022], [-0.075, -0.022]], (z) => 0.0105 * Math.max(0.12, 1 - Math.max(0, z) / 0.22)), bronze(), 0, 0.8, 0);
    wound(g, 0.74, 0.85, 0.0168, cord(), 11, 1.15);
    add(g, turned([[0.0165, 0.85], [0.02, 0.86], [0.017, 0.885], [0.002, 0.9]]), bronze());
    hanging(g, 0.73, 0.012, 5, 0.12, ["#8a1f1a"]);
    return { object: g, edge: [0.7, 0.86], offhand: 0.36 };
  }
  if (/yue bronze axe/.test(n)) {
    add(g, rod(-0.16, 0.6, 0.0165, 0.0155).scale(0.82, 1, 1.18), lacquer());
    // Broad blade with flared corners and a tiger's grin cut in relief.
    add(g, axeHead([[0, 0.058], [0.05, 0.06], [0.105, 0.072], [0.143, 0.098], [0.156, 0.045], [0.16, 0], [0.156, -0.045], [0.143, -0.098], [0.105, -0.072], [0.05, -0.06], [0, -0.058]], (z) => 0.016 * Math.max(0.06, 1 - z / 0.162)), bronze(), 0, 0.52, 0.004);
    for (const x of [-1, 1]) {
      for (const y of [-0.024, 0.024]) add(g, ball(0.0085, 0.6, 1, 1), bronze(), x * 0.0058, 0.52 + y, 0.046);
      add(g, new THREE.TorusGeometry(0.03, 0.0032, 6, 24, PI).rotateZ(-PI / 2).rotateY(PI / 2), bronze(), x * 0.0052, 0.52, 0.062);
    }
    wound(g, 0.45, 0.59, 0.0178, cord(), 12, 1.15);
    wound(g, -0.1, 0.06, 0.0172, hide(), 13);
    return { object: g, edge: [0.42, 0.62], offhand: -0.12 };
  }

  // ── Macedon ──
  if (/longche/.test(n)) return thrown({ from: -0.65, tip: 0.78, end: 1.0, width: 0.034 });
  if (/macedonian spear/.test(n)) return spear({ from: -0.75, tip: 1.05, end: 1.33, width: 0.046, head: iron(), butt: bronze() });

  // ── Sasanian Persia ──
  if (/kontos/.test(n)) return spear({ from: -0.95, tip: 1.45, end: 1.76, width: 0.042, r: 0.0185, wood: shared("kontoswood", () => M.wood("#7d5532")), butt: iron() });
  if (/sasanian long sword/.test(n)) {
    // Straight blade, wide bar guard and a gilt grip with finger bumps.
    grip(g, -0.08, 0.045, 0.0125, shared("silkgrip", () => M.leather("#5a1c22")));
    add(g, plank([[-0.021, -0.112], [0.021, -0.112], [0.017, -0.08], [-0.017, -0.08]], 0.016, 0.004), gold());
    guard(g, gold(), 0.052, 0.056, 0.008);
    add(g, blade({ from: 0.06, to: 0.96, width: (v) => (0.046 - 0.006 * v) * point(v, 0.94, 0.7), thick: (v) => 0.0085 - 0.003 * v }, 44), steel());
    return { object: g, edge: [0.15, 0.96], offhand: -0.11 };
  }
  if (/sasanian iron mace/.test(n)) {
    // Head cast like a bull's, the mace of Persian heroes.
    add(g, rod(-0.16, 0.56, 0.0135, 0.0125), iron());
    wound(g, -0.12, 0.055, 0.0148, hide(), 14);
    add(g, ball(0.045, 0.85, 1, 1.05), iron(), 0, 0.59, 0);
    add(g, ball(0.027, 0.85, 0.9, 1.4), iron(), 0, 0.575, 0.045);
    for (const x of [-1, 1]) {
      add(g, new THREE.TubeGeometry(curve([x * 0.025, 0.615, 0.01], [x * 0.052, 0.628, 0.012], [x * 0.056, 0.652, 0.022], [x * 0.044, 0.668, 0.03]), 14, 0.0062, 8), gold());
      add(g, ball(0.0055), garnet(), x * 0.026, 0.6, 0.038);
    }
    collar(g, 0.548, 0.0185, 0.014, gold());
    return { object: g, edge: [0.53, 0.66], offhand: -0.12 };
  }

  // ── The Huns ──
  if (/hunnic lance/.test(n)) {
    const m = spear({ from: -0.9, tip: 1.3, end: 1.58, width: 0.036, r: 0.0152 });
    hanging(m.object, 1.27, 0.012, 7, 0.17, ["#2a1a12", "#6e3626"]);
    return m;
  }
  if (/hunnic long sword/.test(n)) {
    grip(g, -0.075, 0.045, 0.0125, darkwood());
    add(g, ball(0.0195, 0.75, 0.75, 1.15), shared("chalcedony", () => M.plain("#d9dcd6", 0.15)), 0, -0.086, 0);
    // Iron guard set with garnets in gold cells.
    add(g, plank([[-0.052, 0.047], [0.052, 0.047], [0.052, 0.063], [-0.052, 0.063]], 0.016, 0.002), gold());
    for (let i = -3; i <= 3; i++) for (const x of [-1, 1]) add(g, new THREE.BoxGeometry(0.004, 0.0105, 0.0105), garnet(), x * 0.0095, 0.055, i * 0.0142);
    add(g, blade({ from: 0.06, to: 0.9, width: (v) => (0.048 - 0.006 * v) * point(v, 0.93, 0.7), thick: (v) => 0.0085 - 0.003 * v, groove: 0.35, grooveTo: 0.7 }, 44), steel());
    return { object: g, edge: [0.15, 0.9], offhand: -0.1 };
  }

  // ── Anglo-Saxon England ──
  if (/angon/.test(n)) {
    // Barbed head on a long iron neck, like the Roman pilum.
    add(g, rod(-0.75, 0.5, 0.0115, 0.0115), ash());
    add(g, turned([[0.0135, 0.47], [0.013, 0.54], [0.0056, 0.62], [0.0052, 0.99]], 14), iron());
    add(g, blade({ from: 0.97, to: 1.08, width: (v) => 0.03 * (1 - v) + 0.002, thick: (v) => 0.009 * (1 - v * 0.7) }, 10), steel());
    for (const z of [-1, 1]) add(g, new THREE.ConeGeometry(0.0034, 0.04, 6).rotateX(PI - z * 0.3), steel(), 0, 0.962, z * 0.017);
    wound(g, -0.08, 0.08, 0.0125, cord(), 14);
    return { object: g, edge: [0.95, 1.08], offhand: 0.5 };
  }
  if (/^ash spear/.test(n)) return spear({ from: -0.8, tip: 1.05, end: 1.4, width: 0.047, butt: iron() });
  if (/pattern-welded/.test(n)) {
    grip(g, -0.07, 0.045, 0.0125, bone());
    // Gold and garnet pommel like a cocked hat, guards of gold plates round horn.
    add(g, plank([[-0.026, -0.094], [0.026, -0.094], [0.018, -0.108], [0.007, -0.122], [-0.007, -0.122], [-0.018, -0.108]], 0.014, 0.003), gold());
    for (const x of [-1, 1]) for (const [z, y] of [[-0.013, -0.1], [0, -0.1], [0.013, -0.1], [0, -0.112]]) add(g, new THREE.BoxGeometry(0.003, 0.008, 0.009), garnet(), x * 0.0105, y, z);
    for (const y of [-0.082, 0.056]) {
      add(g, new THREE.CapsuleGeometry(0.0085, 0.062, 6, 12).rotateX(PI / 2).scale(1.05, 0.8, 1), lacquer(), 0, y, 0);
      for (const d of [-0.0085, 0.0085]) add(g, new THREE.BoxGeometry(0.02, 0.0025, 0.08), gold(), 0, y + d, 0);
    }
    const wave = blade({ from: 0.064, to: 0.86, width: (v) => (0.053 - 0.007 * v) * point(v, 0.92, 0.6), thick: (v) => 0.0082 - 0.003 * v, groove: 0.4, grooveTo: 0.82 }, 44);
    add(g, wave, steel());
    // Twisted rods welded side by side show as a herringbone down the middle.
    const rib = shared("herringbone", () => M.metal("#6f757b", 0.7));
    for (const x of [-1, 1]) for (let i = 0; i < 40; i++) add(g, new THREE.BoxGeometry(0.0006, 0.0022, 0.013), rib, x * (0.0028 - i * 0.00002), 0.09 + i * 0.0158, 0).rotation.x = i % 2 ? 0.7 : -0.7;
    return { object: g, edge: [0.15, 0.86], offhand: -0.1 };
  }

  // ── The Maya ──
  if (/maya throwing spear/.test(n)) return stoneSpear({ from: -0.6, tip: 0.76, end: 0.9, width: 0.042, r: 0.0095, wood: darkwood() });
  if (/maya flint spear/.test(n)) {
    const m = stoneSpear({ from: -0.75, tip: 1.02, end: 1.27, width: 0.066, r: 0.0145, wood: shared("mayawood", () => M.wood("#8a4a2a")) });
    // Band of flint teeth and feathers below the point, as on the carved lintels.
    for (let i = 0; i < 8; i++) add(m.object, new THREE.ConeGeometry(0.008, 0.026, 4).scale(0.5, 1, 1).rotateX(i % 2 ? PI / 2 : -PI / 2), flint(), 0, 0.72 + Math.floor(i / 2) * 0.055, i % 2 ? 0.022 : -0.022);
    hanging(m.object, 0.95, 0.012, 8, 0.15, ["#1d7a4e", "#d9b23f"]);
    return m;
  }
  if (/maya stone axe/.test(n)) {
    add(g, turned([[0.016, -0.14], [0.0145, 0], [0.0155, 0.3], [0.024, 0.42], [0.025, 0.5], [0.012, 0.535], [0.002, 0.54]], 18), shared("mayawood", () => M.wood("#8a4a2a")));
    add(g, axeHead([[-0.055, 0.016], [0.03, 0.024], [0.1, 0.034], [0.112, 0], [0.1, -0.034], [0.03, -0.024], [-0.055, -0.016]], (z) => 0.026 * Math.max(0.08, 1 - Math.max(0, z) / 0.114)), shared("greenaxe", () => M.plain("#35594a", 0.25)), 0, 0.455, 0);
    wound(g, 0.4, 0.505, 0.0262, cord(), 9);
    wound(g, -0.09, 0.055, 0.0158, hide(), 12);
    hanging(g, 0.385, 0.012, 5, 0.09, ["#a5281c", "#1d7a4e"]);
    return { object: g, edge: [0.4, 0.51], offhand: -0.1 };
  }

  // ── Tang China ──
  if (/modao/.test(n)) {
    // Long two-edged blade on a shaft of the same length.
    add(g, rod(-0.62, 0.46, 0.0165, 0.0155).scale(0.85, 1, 1.15), lacquer());
    wound(g, -0.12, 0.42, 0.0172, shared("ge-red", () => M.cloth("#8a1f1a", "silk")), 32, 1.1);
    add(g, turned([[0.002, -0.665], [0.019, -0.655], [0.021, -0.63], [0.0165, -0.6]]), gold());
    add(g, turned([[0.0175, 0.44], [0.0235, 0.455], [0.0255, 0.48], [0.015, 0.5]]).scale(0.75, 1, 1.35), gold());
    add(g, blade({ from: 0.48, to: 1.36, width: (v) => (0.047 + 0.012 * Math.sin(v * PI * 0.9)) * point(v, 0.84, 0.75), thick: (v) => 0.011 - 0.0045 * v }, 46), steel());
    return { object: g, edge: [0.55, 1.36], offhand: 0.32 };
  }
  if (/hengdao/.test(n)) {
    // Dead straight, single edge, small guard and a ring for a pommel.
    grip(g, -0.12, 0.045, 0.0125, shared("rayskin3", () => M.plain("#d9d2c0", 0.7)));
    add(g, new THREE.TorusGeometry(0.0205, 0.005, 10, 28).rotateY(PI / 2), gold(), 0, -0.15, 0);
    for (const y of [-0.122, 0.05]) collar(g, y, 0.0158, 0.01, gold());
    add(g, plank([[-0.034, 0.054], [0.034, 0.054], [0.03, 0.062], [-0.03, 0.062]], 0.018, 0.002), gold());
    add(g, blade({ from: 0.06, to: 0.82, width: (v) => 0.031 * point(v, 0.95, 0.6), thick: (v) => 0.0082 - 0.002 * v, single: true, groove: 0.2, grooveTo: 0.9 }, 40), steel());
    return { object: g, edge: [0.14, 0.82], offhand: -0.12 };
  }

  // ── The Normans ──
  if (/norman javelin/.test(n)) return thrown({ tip: 0.74, end: 0.94, width: 0.036 });
  if (/norman lance/.test(n)) {
    const m = spear({ from: -0.85, tip: 1.2, end: 1.46, width: 0.046, r: 0.0142 });
    // Lugs below the head, and a small three-tailed pennon.
    for (const z of [-1, 1]) add(m.object, new THREE.ConeGeometry(0.0055, 0.035, 8).rotateX(z * (PI / 2)), steel(), 0, 1.215, z * 0.027);
    const cloth = M.cloth("#b8862f", "wool", true), flag = new THREE.PlaneGeometry(0.2, 0.15, 12, 6), p = flag.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) + 0.1) / 0.2, y = p.getY(i);
      p.setXYZ(i, 0.01 * Math.sin(u * 7 + y * 9) * u, 1.09 + y - 0.1 * u * u, 0.012 + u * 0.18);
    }
    flag.computeVertexNormals();
    add(m.object, flag, cloth.mat);
    for (const y of [-0.055, 0, 0.055]) add(m.object, new THREE.ConeGeometry(0.018, 0.1, 6).scale(0.2, 1, 1).rotateX(PI / 2 + 0.75), cloth.mat, 0, 0.965 + y, 0.215);
    return m;
  }
  if (/norman sword/.test(n)) {
    grip(g, -0.075, 0.045, 0.0125, hide());
    // Pommel like a Brazil nut, long plain guard.
    add(g, plank([[-0.032, -0.088], [-0.02, -0.079], [0.02, -0.079], [0.032, -0.088], [0.021, -0.104], [0, -0.11], [-0.021, -0.104]], 0.014, 0.004), iron());
    guard(g, iron(), 0.085, 0.055, 0.0068);
    add(g, blade({ from: 0.058, to: 0.87, width: (v) => (0.053 - 0.016 * v) * point(v, 0.91, 0.7), thick: (v) => 0.0078 - 0.003 * v, groove: 0.55, grooveTo: 0.8 }, 44), steel());
    return { object: g, edge: [0.15, 0.87], offhand: -0.1 };
  }
  if (/norman mace/.test(n)) {
    add(g, rod(-0.16, 0.56, 0.0145, 0.0135), ash());
    wound(g, -0.12, 0.055, 0.0155, hide(), 14);
    collar(g, 0.555, 0.022, 0.1, iron());
    for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + row * 0.52;
      add(g, new THREE.ConeGeometry(0.0125, 0.03, 4).rotateX(PI / 2).translate(0, 0, 0.028).rotateY(a), iron(), 0, 0.525 + row * 0.03, 0);
    }
    return { object: g, edge: [0.5, 0.61], offhand: -0.12 };
  }

  // ── Florida ──
  if (/lawn flamingo/.test(n)) {
    // Moulded pink plastic on two steel legs, thrown legs first.
    const wire = steel();
    for (const x of [-1, 1]) add(g, rod(0.08, 0.72, 0.0035, 0.0035, 8), wire, x * 0.022, 0, 0);
    add(g, ball(0.075, 0.72, 1.55, 1), pink(), 0, -0.02, -0.07);
    add(g, new THREE.ConeGeometry(0.05, 0.13, 14).scale(0.7, 1, 1).rotateX(-1.25), pink(), 0, -0.11, -0.13);
    add(g, new THREE.TubeGeometry(curve([0, 0.04, -0.12], [0, 0.02, -0.21], [0, -0.09, -0.27], [0, -0.2, -0.22], [0, -0.25, -0.13]), 36, 0.0165, 12), pink());
    add(g, ball(0.027, 0.8, 1, 1.25), pink(), 0, -0.252, -0.115);
    add(g, new THREE.ConeGeometry(0.014, 0.06, 10).rotateX(1.9), shared("beak", () => M.plain("#1c1a1a", 0.35)), 0, -0.238, -0.07);
    for (const x of [-1, 1]) {
      add(g, ball(0.0045), shared("beak", () => M.plain("#1c1a1a", 0.35)), x * 0.02, -0.262, -0.105);
      add(g, ball(0.055, 0.25, 1.35, 0.75), pink(), x * 0.05, -0.03, -0.075);
    }
    add(g, rod(-0.05, 0.09, 0.0125, 0.0125), pink());
    return { object: g, edge: [0.6, 0.72], offhand: 0.3 };
  }
  if (/fishing gaff/.test(n)) {
    add(g, rod(-0.6, 1.02, 0.0155, 0.0145), shared("gaffpole", () => M.metal("#a9b1b8", 0.7)));
    for (const [a, b] of [[-0.12, 0.13], [0.4, 0.62]]) add(g, rod(a, b, 0.0178, 0.0178), shared("foam", () => M.plain("#1f2226", 0.95)));
    collar(g, 1.0, 0.0185, 0.05, shared("gafftape", () => M.plain("#2f8f86", 0.5)));
    add(g, new THREE.TubeGeometry(curve([0, 1.0, 0], [0, 1.13, -0.004], [0, 1.2, 0.03], [0, 1.2, 0.085], [0, 1.14, 0.105]), 34, 0.0062, 10), steel());
    add(g, new THREE.ConeGeometry(0.0062, 0.05, 10).rotateX(PI - 0.25), steel(), 0, 1.118, 0.111);
    return { object: g, edge: [1.08, 1.22], offhand: 0.5 };
  }
  if (/nine iron/.test(n)) {
    add(g, turned([[0.004, -0.13], [0.0145, -0.125], [0.0125, 0.0], [0.0105, 0.13]], 16), shared("golfgrip", () => M.plain("#17181a", 0.9)));
    add(g, rod(0.12, 0.8, 0.0062, 0.0046, 10), steel());
    collar(g, 0.79, 0.0068, 0.035, shared("golfgrip", () => M.plain("#17181a", 0.9)));
    add(g, plank([[-0.008, 0.8], [0.008, 0.795], [0.075, 0.822], [0.086, 0.862], [0.078, 0.872], [-0.004, 0.846]], 0.007, 0.003).rotateZ(0), steel());
    for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(0.001, 0.0016, 0.05), iron(), 0.0068, 0.826 + i * 0.007, 0.043).rotation.x = -0.38;
    add(g, new THREE.CylinderGeometry(0.0058, 0.0058, 0.002, 14).rotateZ(PI / 2), brass(), -0.007, 0.842, 0.045);
    return { object: g, edge: [0.76, 0.88], offhand: -0.09 };
  }
  return null;
}

/** Shapes of bows that are not the usual short composite: limb lengths above and below the grip, and the curve of a limb as [along, forward]. */
export interface BowShape { top: number; low: number; limb: [number, number][]; mat: THREE.Material; plume?: boolean; laths?: boolean }
export function bowShape(name: string): BowShape | null {
  const n = name.toLowerCase();
  if (/yew longbow/.test(n)) return { top: 0.92, low: 0.88, limb: [[0, 0], [0.25, 0.004], [0.55, 0.03], [0.82, 0.085], [1, 0.135]], mat: shared("yew", () => M.wood("#9a6238")) };
  if (/kerma bow/.test(n)) return { top: 0.68, low: 0.66, limb: [[0, 0], [0.22, -0.045], [0.5, -0.05], [0.78, 0.035], [1, 0.125]], mat: shared("acacia", () => M.wood("#6b3f22")), plume: true };
  if (/hunnic bow/.test(n)) return { top: 0.74, low: 0.58, limb: [[0, 0], [0.2, -0.04], [0.45, -0.05], [0.72, 0.045], [0.86, 0.12], [1, 0.1]], mat: shared("bowhorn3", () => M.leather("#5a3a22")), laths: true };
  return null;
}
