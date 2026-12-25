/** Building blocks for the vehicle and gun models. */
import * as THREE from "three";

export type P = [number, number];
export const TRACK = "#2b2a27", STEEL = "#33342f";
/** Paint: olive drab for the Americans, sand yellow with green for the Germans, and so on. "sand" is the desert colour of modern American vehicles. */
export const PAINT = { us: { hull: "#59603a", trim: "#474c2e", canvas: "#7b7a55", man: "#6f6a48", helmet: "#4a4f31" }, de: { hull: "#a08d5d", trim: "#6d6a43", canvas: "#8d8a6c", man: "#5e6452", helmet: "#474c43" },
  su: { hull: "#5c6a43", trim: "#495436", canvas: "#6e6b4b", man: "#7a6f4a", helmet: "#454b31" }, jp: { hull: "#7f7647", trim: "#5b5a35", canvas: "#8a825a", man: "#8a7d50", helmet: "#6a6440" },
  iq: { hull: "#a5935f", trim: "#7d7448", canvas: "#98895e", man: "#8a7f56", helmet: "#6f6a48" },
  it: { hull: "#a8956a", trim: "#7b7550", canvas: "#a59a78", man: "#6f7360", helmet: "#5b604c" }, fr: { hull: "#5f6748", trim: "#6e5a3a", canvas: "#8d8661", man: "#6d6547", helmet: "#565a44" }, uk: { hull: "#6d6a4a", trim: "#55523a", canvas: "#8a8463", man: "#7a7452", helmet: "#55553f" }, ru: { hull: "#5a6240", trim: "#464d32", canvas: "#7c7855", man: "#8a7f58", helmet: "#4e5436" }, sand: { hull: "#b8a581", trim: "#a08e6d", canvas: "#a89a78", man: "#a79a78", helmet: "#9c8e6c" } };
export type Army = keyof typeof PAINT;
/** The whole vehicle, and the part that turns with the gun (null when it has no turret). Facing +z. */
export interface Model { body: THREE.Group; turret: THREE.Group | null }

export const mat = (hex: string) => new THREE.MeshLambertMaterial({ color: hex, flatShading: true });
/** A slab with the given side view ([forward, up] points), `width` across. */
export function slab(side: P[], width: number, m: THREE.Material, x = 0): THREE.Mesh {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(side.map(([f, u]) => new THREE.Vector2(f, u))), { depth: width, bevelEnabled: false });
  // The outline is drawn facing +x; swing it round to face +z.
  return shade(new THREE.Mesh(g.translate(0, 0, -width / 2).rotateY(-Math.PI / 2).translate(x, 0, 0), m));
}
export function shade(m: THREE.Mesh) {
  m.castShadow = m.receiveShadow = true;
  return m;
}
export const tube = (r: number, len: number, m: THREE.Material, y: number, z: number, r2 = r) => shade(new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 10).rotateX(Math.PI / 2).translate(0, y, z + len / 2), m));
export const block = (size: [number, number, number], at: [number, number, number], m: THREE.Material) => shade(new THREE.Mesh(new THREE.BoxGeometry(...size).translate(...at), m));

export function tracks(g: THREE.Group, half: number, length: number, m: THREE.Material, wheel: THREE.Material, wheels: number, at = 0) {
  const l = length / 2, side: P[] = [[-l + 0.45, 0.02], [l - 0.65, 0.02], [l, 0.45], [l - 0.1, 0.85], [-l + 0.15, 0.85], [-l, 0.5]];
  for (const s of [-1, 1]) {
    g.add(slab(side.map(([f, u]): P => [f + at, u]), 0.42, m, s * half));
    for (let i = 0; i < wheels; i++) g.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.12, 10).rotateZ(Math.PI / 2).translate(s * (half + 0.2), 0.32, at - l + 0.75 + (i * (length - 1.6)) / (wheels - 1)), wheel)));
  }
}

/** A road wheel with its hub. */
export function wheel(g: THREE.Group, x: number, z: number, r: number, wide = 0.24, hub = "#4d4d3a") {
  g.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(r, r, wide, 14).rotateZ(Math.PI / 2).translate(x, r, z), mat(TRACK))));
  g.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, wide + 0.05, 10).rotateZ(Math.PI / 2).translate(x, r, z), mat(hub))));
}
/** Head and shoulders of a crewman looking out. `y` is his collar. */
export function crewman(g: THREE.Group, x: number, y: number, z: number, side: "us" | "de") {
  const p = PAINT[side];
  g.add(block([0.42, 0.5, 0.26], [x, y - 0.25, z], mat(p.man)));
  g.add(shade(new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6).translate(x, y + 0.14, z), mat("#c99a76"))));
  g.add(shade(new THREE.Mesh(new THREE.SphereGeometry(0.18, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.55).translate(x, y + 0.18, z), mat(p.helmet))));
}
/** The American star, on both sides at once. */
export const stars = (r: number, half: number, y: number, z: number) => [-1, 1].map((s) => new THREE.Mesh(star(r).rotateY((s * Math.PI) / 2).translate(s * half, y, z), mat("#d9d9cf")));
function star(r: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5, d = i % 2 ? r * 0.4 : r;
    s[i ? "lineTo" : "moveTo"](Math.sin(a) * d, Math.cos(a) * d);
  }
  return new THREE.ShapeGeometry(s);
}
