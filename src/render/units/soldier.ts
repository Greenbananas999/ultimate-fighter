/**
 * Builds a low-poly man, rider, chariot or elephant from a Dress. Real colors are painted on the corners of the shape,
 * so a whole regiment is still one draw call and needs no textures. Everyone faces +z and stands on the ground.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Dress, Hat, Weapon } from "./dress";

const SKIN = "#cf9f7c", HAIR = "#3a2a1e", STEEL = "#b9bfc6", WOOD = "#5b3f26", LEATHER = "#3b2a1d";
type Parts = THREE.BufferGeometry[];

/** One color for the whole part. `swing` marks legs: 1 and -1 step in turn (see `strideMaterial`). */
function paint(g: THREE.BufferGeometry, hex: string, swing = 0): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.deleteAttribute("uv");
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.setAttribute("swing", new THREE.BufferAttribute(new Float32Array(n).fill(swing), 1));
  return g;
}
/** An open tube standing up; sides nobody sees are left out. */
const tube = (top: number, bottom: number, h: number, y: number, sides = 6, open = true) => new THREE.CylinderGeometry(top, bottom, h, sides, 1, open).translate(0, y + h / 2, 0);
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const ball = (r: number, y: number, squash = 1) => new THREE.SphereGeometry(r, 6, 4).scale(1, squash, 1).translate(0, y, 0);
const dome = (r: number, y: number, high = 1, sides = 7) => new THREE.SphereGeometry(r, sides, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, high, 1.08).translate(0, y, 0);
const UP = new THREE.Vector3(0, 1, 0);
function rod(a: [number, number, number], b: [number, number, number], r: number, r2 = r, sides = 4): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(from), len = d.length();
  return new THREE.CylinderGeometry(r2, r, len, sides, 1, true).translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())).translate(...a);
}

/** Hats sit on a head whose middle is at 0. */
function hat(kind: Hat, color: string, plume = "#a5281f"): Parts {
  const p: Parts = [], add = (g: THREE.BufferGeometry, c = color) => p.push(paint(g, c));
  switch (kind) {
    case "none": break;
    case "hair": add(dome(0.245, 0.0, 1)); break;
    case "cap": add(dome(0.25, 0.01, 0.95)); if (plume !== "#a5281f") add(box(0.05, 0.3, 0.06, 0, 0.36, 0), plume); break;
    case "helm": add(dome(0.26, 0, 1.1)); add(tube(0.26, 0.31, 0.09, -0.06)); break;
    case "crest": add(dome(0.26, 0, 1.1)); add(tube(0.26, 0.3, 0.09, -0.06)); add(box(0.08, 0.26, 0.6, 0, 0.32, -0.03), plume); break;
    case "corinthian": add(tube(0.25, 0.26, 0.4, -0.24)); add(dome(0.25, 0.14, 0.9)); add(box(0.08, 0.28, 0.66, 0, 0.4, -0.05), plume); break;
    case "conical": add(new THREE.ConeGeometry(0.27, 0.5, 7, 1, true).translate(0, 0.2, 0)); break;
    case "pot": add(tube(0.24, 0.27, 0.48, -0.24, 7, false)); add(box(0.36, 0.05, 0.06, 0, 0.04, 0.24), "#22242a"); break;
    case "kettle": add(dome(0.25, 0.04, 1)); add(tube(0.25, 0.4, 0.09, -0.02)); if (plume !== "#a5281f") add(box(0.06, 0.26, 0.4, 0, 0.32, -0.08), plume); break;
    case "turban": add(ball(0.31, 0.13, 0.62)); break;
    case "tricorne": add(dome(0.22, 0.08, 0.9)); add(new THREE.CylinderGeometry(0.42, 0.3, 0.13, 3, 1, false).translate(0, 0.12, 0)); add(box(0.05, 0.16, 0.05, 0.2, 0.22, 0.1), plume); break;
    case "shako": add(tube(0.29, 0.24, 0.42, 0.04, 7, false)); add(box(0.07, 0.24, 0.07, 0, 0.56, 0.16), plume); add(box(0.2, 0.14, 0.04, 0, 0.22, 0.27), "#c9a24a"); break;
    case "bearskin": add(tube(0.25, 0.27, 0.56, -0.02, 7, false)); add(box(0.08, 0.3, 0.08, 0.24, 0.42, 0), plume); break;
    case "mitre": add(tube(0.12, 0.27, 0.58, 0, 6, false)); add(box(0.24, 0.38, 0.04, 0, 0.26, 0.2), plume); break;
    case "kepi": add(tube(0.21, 0.26, 0.22, 0.03, 7, false)); add(box(0.32, 0.03, 0.18, 0, 0.05, 0.28), plume); break;
    case "slouch": add(tube(0.18, 0.24, 0.22, 0.06, 6, false)); add(new THREE.CylinderGeometry(0.44, 0.44, 0.03, 8).translate(0, 0.07, 0)); break;
    case "feathers": add(dome(0.27, 0.02, 1)); for (const [x, t] of [[-0.14, 0.3], [0, 0], [0.14, -0.3]]) add(box(0.09, 0.44, 0.04).rotateZ(t).translate(x * 1.6, 0.42, -0.06), plume); break;
    case "hood": add(tube(0.2, 0.36, 0.42, -0.26)); add(dome(0.27, 0.06, 1)); break;
    case "bonnet": add(new THREE.CylinderGeometry(0.33, 0.24, 0.15, 7).translate(0, 0.16, 0)); add(ball(0.07, 0.27), plume); break;
    case "bork": add(tube(0.2, 0.25, 0.5, 0.03, 6, false)); add(box(0.32, 0.6, 0.07, 0, 0.2, -0.26)); add(tube(0.265, 0.265, 0.1, 0.02), "#d9a92e"); break;
    case "kabuto": add(dome(0.27, 0.02, 1.05)); add(tube(0.28, 0.42, 0.2, -0.18)); for (const s of [-1, 1]) add(box(0.05, 0.4, 0.04).rotateZ(-s * 0.5).translate(s * 0.15, 0.36, 0.22), plume); break;
    case "jingasa": add(new THREE.ConeGeometry(0.44, 0.24, 8).translate(0, 0.16, 0)); break;
    case "fur": add(tube(0.24, 0.29, 0.2, 0.0, 7, false)); add(new THREE.ConeGeometry(0.15, 0.24, 5, 1, true).translate(0, 0.3, 0), plume); break;
    case "cuirassier": add(dome(0.25, 0.02, 1.15)); add(box(0.1, 0.26, 0.5, 0, 0.32, -0.08), plume); add(box(0.12, 0.5, 0.07, 0, -0.06, -0.3), plume); break;
    case "nemes": add(tube(0.2, 0.36, 0.44, -0.24)); add(dome(0.24, 0.1, 0.8)); break;
    case "phrygian": add(dome(0.26, 0, 1.1)); add(ball(0.12, 0.3)); add(tube(0.26, 0.29, 0.1, -0.07)); break;
  }
  return p;
}

const OVAL = (w: number, h: number, sides = 8) => new THREE.CylinderGeometry(1, 1, 0.07, sides).rotateX(Math.PI / 2).scale(w, h, 1);
function shield(d: Dress): Parts {
  const c = d.shieldColor ?? "#a5803a", m = d.mark ?? c, at = (g: THREE.BufferGeometry, y: number, hex: string, z = 0.42) => paint(g.translate(-0.32, y, z), hex);
  switch (d.shield) {
    case "round": return [at(OVAL(0.44, 0.44), 1.15, c), at(OVAL(0.14, 0.14, 6), 1.15, m, 0.46)];
    case "big": return [at(OVAL(0.55, 0.55, 9), 1.1, c), at(OVAL(0.24, 0.24, 5), 1.1, m, 0.46)];
    case "scutum": return [at(box(0.72, 1.1, 0.08), 0.98, c), at(box(0.1, 0.86, 0.04), 0.98, m, 0.48), at(box(0.44, 0.12, 0.04), 0.98, m, 0.48)];
    case "oval": return [at(OVAL(0.36, 0.62), 1.0, c), at(box(0.1, 0.8, 0.04), 1.0, m, 0.46)];
    case "kite": return [at(OVAL(0.36, 0.36, 7), 1.3, c), at(new THREE.ConeGeometry(0.36, 0.8, 4).rotateX(Math.PI).scale(1, 1, 0.12), 0.88, c), at(box(0.52, 0.1, 0.04), 1.28, m, 0.47)];
    case "heater": return [at(box(0.52, 0.36, 0.07), 1.32, c), at(new THREE.ConeGeometry(0.36, 0.42, 4).rotateY(Math.PI / 4).rotateX(Math.PI).scale(1, 1, 0.14), 0.94, c), at(box(0.1, 0.5, 0.04), 1.2, m, 0.47)];
    case "small": return [at(OVAL(0.29, 0.29, 7), 1.25, c)];
    case "cowhide": return [at(OVAL(0.38, 0.72), 0.95, c), at(box(0.09, 0.96, 0.04), 0.95, m, 0.46)];
    case "feathered": return [at(OVAL(0.38, 0.38), 1.2, c), at(box(0.5, 0.3, 0.03), 0.78, m), at(OVAL(0.18, 0.18, 6), 1.2, m, 0.46)];
    case "square": return [at(box(0.6, 0.72, 0.07), 1.05, c), at(box(0.24, 0.26, 0.04), 1.05, m, 0.46)];
    case "crescent": return [at(OVAL(0.42, 0.3), 1.15, c), at(OVAL(0.2, 0.14, 6), 1.36, m === c ? "#2a1f18" : m, 0.44)];
    default: return [];
  }
}

/** Weapon in the right hand, which is at (0.4, 1.15, 0.25). `aim` = musket levelled, bayonet forward. */
function weapon(kind: Weapon, aim: boolean): Parts {
  const steel = (g: THREE.BufferGeometry) => paint(g, STEEL), wood = (g: THREE.BufferGeometry) => paint(g, WOOD);
  switch (kind) {
    case "sword": return [steel(box(0.08, 0.8, 0.04, 0.42, 1.6, 0.3)), wood(box(0.22, 0.05, 0.06, 0.42, 1.2, 0.3))];
    case "sabre": return [steel(box(0.06, 0.95, 0.04).rotateX(0.5).translate(0.42, 1.65, 0.5))];
    case "spear": return [wood(rod([0.42, 0.1, -0.1], [0.42, 2.9, 0.5], 0.035)), steel(new THREE.ConeGeometry(0.07, 0.32, 4).rotateX(0.2).translate(0.42, 3.03, 0.53))];
    case "pike": return [wood(rod([0.42, 0.3, -0.5], [0.42, 4.4, 1.5], 0.035)), steel(new THREE.ConeGeometry(0.07, 0.32, 4).rotateX(0.45).translate(0.42, 4.5, 1.55))];
    case "lance": return [wood(rod([0.42, 0.6, -0.7], [0.42, 2.3, 2.3], 0.035)), steel(new THREE.ConeGeometry(0.07, 0.3, 4).rotateX(1.05).translate(0.42, 2.37, 2.42))];
    case "javelin": return [wood(rod([0.42, 1.0, -0.6], [0.42, 1.75, 1.0], 0.03)), steel(new THREE.ConeGeometry(0.06, 0.24, 4).rotateX(1.13).translate(0.42, 1.79, 1.1))];
    case "halberd": return [wood(rod([0.42, 0.2, 0.1], [0.42, 2.6, 0.45], 0.035)), steel(box(0.05, 0.4, 0.36, 0.42, 2.4, 0.56)), steel(new THREE.ConeGeometry(0.06, 0.3, 4).translate(0.42, 2.72, 0.46))];
    case "axe": return [wood(rod([0.42, 0.9, 0.2], [0.42, 2.2, 0.4], 0.035)), steel(box(0.05, 0.34, 0.34, 0.42, 2.05, 0.54))];
    case "club": return [wood(box(0.13, 0.8, 0.07, 0.42, 1.6, 0.3)), paint(box(0.2, 0.6, 0.02, 0.42, 1.68, 0.3), "#1d1d20")];
    case "bow": return [wood(rod([-0.42, 0.65, 0.35], [-0.42, 1.25, 0.6], 0.035)), wood(rod([-0.42, 1.25, 0.6], [-0.42, 1.85, 0.35], 0.035)), paint(box(0.2, 0.6, 0.14, 0.14, 1.25, -0.32), LEATHER)];
    case "crossbow": return [wood(box(0.07, 0.08, 0.85, 0.2, 1.3, 0.55)), wood(box(0.85, 0.05, 0.06, 0.2, 1.3, 0.92)), paint(box(0.2, 0.4, 0.14, 0.3, 0.8, -0.2), LEATHER)];
    case "sling": return [paint(rod([0.42, 1.25, 0.25], [0.5, 1.95, -0.25], 0.025), "#d9c9a5"), paint(box(0.26, 0.26, 0.14, -0.3, 0.85, 0.1), LEATHER)];
    case "musket": {
      const gun = [paint(box(0.07, 1.35, 0.09, 0, 0, 0), WOOD), paint(box(0.035, 0.5, 0.035, 0, 0.92, 0), "#d9dee3")];
      return gun.map((g) => (aim ? g.rotateX(Math.PI / 2).translate(0.2, 1.5, 0.85) : g.rotateX(-0.12).translate(0.38, 1.7, 0.08)));
    }
    case "none": return [];
  }
}

/** Everything above the hips, so that riders can share it. */
function upperBody(d: Dress, aim: boolean): Parts {
  const skin = d.skin ?? SKIN, chest = d.armour ?? d.cloth, p: Parts = [];
  p.push(paint(tube(0.3, 0.25, 0.62, 0.92), chest), paint(new THREE.ConeGeometry(0.31, 0.16, 6, 1, true).translate(0, 1.62, 0), chest));
  p.push(paint(new THREE.SphereGeometry(0.21, 6, 4).translate(0, 1.84, 0), skin));
  const [left, right]: [number, number, number][] = d.shield || d.weapon === "bow" ? [[-0.36, 1.2, 0.34], [0.42, 1.15, 0.26]] : aim ? [[-0.02, 1.4, 0.8], [0.22, 1.4, 0.4]] : [[-0.42, 0.95, 0.1], [0.42, 1.15, 0.24]];
  p.push(paint(rod([-0.31, 1.5, 0], left, 0.09, 0.075), d.cloth), paint(rod([0.31, 1.5, 0], right, 0.09, 0.075), d.cloth));
  p.push(...hat(d.hat, d.hatColor ?? HAIR, d.plume).map((g) => g.translate(0, 1.88, 0)), ...shield(d), ...weapon(d.weapon, aim));
  if (d.belts) p.push(paint(box(0.09, 0.78, 0.03).rotateZ(0.6).translate(0, 1.26, 0.28), d.belts), paint(box(0.09, 0.78, 0.03).rotateZ(-0.6).translate(0, 1.26, 0.275), d.belts));
  if (d.cape) p.push(paint(box(0.56, 0.95, 0.05).rotateX(0.14).translate(0, 1.12, -0.36), d.cape));
  return p;
}
function onFoot(d: Dress, aim = false): Parts {
  const legs = d.legs ?? d.skin ?? SKIN, p = upperBody(d, aim);
  for (const s of [-1, 1]) p.push(paint(tube(0.12, 0.09, 0.8, 0, 4).translate(s * 0.14, 0, 0), legs, s));
  // The skirt of the tunic or coat; robes and mail reach the shins.
  p.push(paint(d.long ? tube(0.27, 0.36, 0.72, 0.26) : tube(0.27, 0.34, 0.4, 0.58), d.long && d.armour ? d.armour : d.cloth));
  return p;
}

/** A horse with its middle at x. */
function horse(color: string, cloth?: string, x = 0, z = 0): Parts {
  const mane = "#1f1712", p: Parts = [];
  p.push(paint(new THREE.CylinderGeometry(0.4, 0.42, 1.7, 7).rotateX(Math.PI / 2).translate(0, 1.3, 0), color));
  p.push(paint(rod([0, 1.45, 0.65], [0, 2.15, 1.2], 0.28, 0.17, 5), color), paint(box(0.24, 0.27, 0.62).rotateX(0.55).translate(0, 2.15, 1.42), color));
  p.push(paint(box(0.07, 0.75, 0.16).rotateX(0.66).translate(0, 1.98, 0.84), mane), paint(rod([0, 1.5, -0.8], [0, 0.75, -1.12], 0.1, 0.05), mane));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(paint(tube(0.1, 0.07, 1.05, 0, 4).translate(sx * 0.24, 0, sz * 0.62), color, sx * sz));
  if (cloth) p.push(paint(tube(0.47, 0.5, 1.5, -0.75, 7).rotateX(Math.PI / 2).translate(0, 1.28, 0), cloth));
  return p.map((g) => g.translate(x, 0, z));
}
/** Sits a rider on something `y` high: upper body and two legs astride. */
function astride(d: Dress, y: number): Parts {
  const legs = d.legs ?? d.skin ?? SKIN;
  const p = upperBody(d, false).map((g) => g.translate(0, y - 0.9, 0));
  for (const s of [-1, 1]) p.push(paint(rod([s * 0.2, y + 0.1, 0], [s * 0.48, y - 0.62, 0.14], 0.14, 0.09), legs));
  p.push(paint(tube(0.27, 0.4, 0.22, y - 0.08), d.cloth));
  return p;
}
function elephant(d: Dress): Parts {
  const grey = d.horse ?? "#77716a", p: Parts = [];
  p.push(paint(new THREE.SphereGeometry(1, 8, 6).scale(0.95, 1.05, 1.55).translate(0, 2.3, 0), grey), paint(new THREE.SphereGeometry(0.62, 7, 5).translate(0, 2.75, 1.75), grey));
  p.push(paint(rod([0, 2.6, 2.2], [0, 1.3, 2.65], 0.26, 0.17, 5), grey), paint(rod([0, 1.3, 2.65], [0, 0.6, 2.4], 0.17, 0.1, 5), grey));
  for (const s of [-1, 1]) {
    p.push(paint(box(0.1, 1.0, 0.85).rotateY(s * 0.5).translate(s * 0.75, 2.7, 1.45), "#6a645d"), paint(rod([s * 0.32, 2.3, 2.2], [s * 0.4, 1.9, 3.05], 0.09, 0.03), "#efe6cf"));
    for (const z of [-1, 1]) p.push(paint(tube(0.3, 0.27, 1.6, 0, 6).translate(s * 0.55, 0, z * 0.9), grey, s * z * 0.4));
  }
  const cloth = d.barding ?? d.cloth;
  p.push(paint(new THREE.SphereGeometry(1.04, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.97, 1.04, 1.05).translate(0, 2.32, -0.1), cloth));
  p.push(paint(tube(0.75, 0.68, 0.75, 3.25, 4).rotateY(Math.PI / 4).translate(0, 0, -0.15), WOOD), paint(tube(0.77, 0.77, 0.14, 3.86, 4).rotateY(Math.PI / 4).translate(0, 0, -0.15), "#d9a92e"));
  const crew = { ...d, shield: undefined };
  p.push(...upperBody(crew, false).map((g) => g.translate(0.22, 2.55, -0.35)), ...upperBody(crew, false).map((g) => g.translate(-0.25, 2.55, 0.15)), ...astride({ ...crew, weapon: "none" }, 3.15).map((g) => g.scale(0.8, 0.8, 0.8).translate(0, 0.65, 1.45)));
  return p;
}
function chariot(d: Dress): Parts {
  const p: Parts = [...horse(d.horse ?? "#6a4228", d.barding, -0.5, 1.7), ...horse(d.horse ?? "#6a4228", d.barding, 0.5, 1.7)];
  p.push(paint(box(1.25, 0.08, 1.0, 0, 0.75, -0.6), WOOD), paint(tube(0.72, 0.66, 0.7, 0.78, 6).translate(0, 0, -0.55), d.barding ?? d.cloth), paint(rod([0, 0.75, -0.4], [0, 1.2, 2.0], 0.05), WOOD));
  for (const s of [-1, 1]) p.push(paint(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 10).rotateZ(Math.PI / 2).translate(s * 0.78, 0.55, -0.6), "#c9a24a"));
  p.push(...upperBody(d, false).map((g) => g.translate(0.25, 0.1, -0.6)), ...upperBody({ ...d, weapon: "none", armour: undefined }, false).map((g) => g.translate(-0.28, 0.1, -0.45)));
  return p;
}
/** One field gun and two of its crew. */
function cannon(d: Dress): Parts {
  const p: Parts = [paint(new THREE.CylinderGeometry(0.16, 0.25, 2.3, 8).rotateX(Math.PI / 2 - 0.08).translate(0, 1.15, 0.5), "#a5813f"), paint(new THREE.BoxGeometry(0.25, 0.2, 2.2).rotateX(-0.35).translate(0, 0.6, -1.0), "#6a5a3f")];
  for (const s of [-1, 1]) {
    p.push(paint(new THREE.TorusGeometry(0.68, 0.07, 4, 12).rotateY(Math.PI / 2).translate(s * 0.65, 0.72, 0), "#5a4a34"));
    for (const k of [0, 1]) p.push(paint(new THREE.BoxGeometry(0.05, 1.3, 0.07).rotateX((k * Math.PI) / 2).translate(s * 0.65, 0.72, 0), "#5a4a34"));
  }
  for (const [x, z] of [[-1.35, -0.4], [1.35, -0.9]]) p.push(...onFoot({ ...d, weapon: "none" }).map((g) => g.translate(x, 0, z)));
  return p;
}

/** The same man or rider with only his main shapes and colors, for when he is a few dots on the screen. */
function fromAfar(d: Dress, aim: boolean): Parts {
  const riding = d.mount === "horse", legs = d.legs ?? d.skin ?? SKIN, coat = d.long && d.armour ? d.armour : d.cloth, p: Parts = [];
  p.push(paint(tube(0.3, 0.25, 0.72, 0.92, 4), d.armour ?? d.cloth), paint(box(0.34, 0.3, 0.34, 0, 1.78, 0), d.skin ?? SKIN), paint(box(0.42, 0.3, 0.42, 0, 2.06, 0), d.hatColor ?? HAIR));
  p.push(...weapon(d.weapon, aim).slice(0, 1), ...(d.shield ? [paint(box(0.62, 0.8, 0.06, -0.32, 1.1, 0.42), d.shieldColor ?? "#a5803a")] : []));
  p.push(paint(riding || !d.long ? tube(0.27, 0.34, 0.4, 0.58, 4) : tube(0.27, 0.36, 0.72, 0.26, 4), coat));
  if (!riding) return [...p, ...[-1, 1].map((s) => paint(tube(0.12, 0.09, 0.8, 0, 3).translate(s * 0.14, 0, 0), legs, s))];
  const color = d.horse ?? "#5a3b26";
  p.forEach((g) => g.translate(0, 0.72, 0));
  p.push(paint(box(0.75, 0.75, 1.75, 0, 1.3, 0), d.barding ?? color), paint(rod([0, 1.4, 0.65], [0, 2.3, 1.4], 0.3, 0.2, 4), color));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push(paint(tube(0.1, 0.07, 1.05, 0, 3).translate(sx * 0.24, 0, sz * 0.62), color, sx * sz));
  return p;
}

export type Pose = "stand" | "aim" | "cannon";
export function unitGeometry(d: Dress, pose: Pose, far = false): THREE.BufferGeometry {
  if (far && pose !== "cannon" && d.mount !== "elephant" && d.mount !== "chariot") return mergeGeometries(fromAfar(d, pose === "aim"))!;
  const parts = pose === "cannon" ? cannon(d) : d.mount === "elephant" ? elephant(d) : d.mount === "chariot" ? chariot(d) : d.mount === "horse" ? [...horse(d.horse ?? "#5a3b26", d.barding), ...astride(d, 1.62)] : onFoot(d, pose === "aim");
  return mergeGeometries(parts)!;
}
/** Men in greys and whites, to be tinted: the walking wounded, and the gold messengers. */
export const plainMan = () => unitGeometry({ cloth: "#dcdcdc", legs: "#a5a5a5", hat: "hair", hatColor: "#5a5a5a", weapon: "none" }, "stand");
export const plainRider = () => unitGeometry({ cloth: "#ffffff", legs: "#c9c9c9", hat: "hair", hatColor: "#8a8a8a", weapon: "none", mount: "horse", horse: "#8f8f8f", cape: "#ffffff" }, "stand");

/** Painted cloth and metal, with legs that step: each man's `gait` says how far his legs are apart right now. */
export function strideMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float swing;\nattribute float gait;").replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.z += swing * gait * max(0.0, 1.0 - position.y) * 0.62;");
  };
  return m;
}
