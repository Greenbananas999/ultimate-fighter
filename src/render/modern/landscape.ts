/** How each kind of ground looks: its colours, its sky, its trees, and the growth of a jungle. Looks only. */
import * as THREE from "three";
import type { GroundKind } from "../../data/companies";
import { sizeOf, type FireField } from "../../sim/modern/ground";
import { buildGround, buildSky, buildTrees, seeded, type TreeLook } from "../battleWorld";
import { groundHeight } from "../terrain";

interface Landscape {
  ground: string;
  /** Colour of the higher ground. */
  high: string;
  horizon: string;
  sky: string;
  trees: TreeLook;
  wall: string;
  ditch: string;
  /** Hue, saturation and lightness of the hedges and bushes. */
  leaf: [number, number, number];
}
const FIR: TreeLook = { shape: "fir", leaves: "#3d5f33", far: 520 }, SCRUB: TreeLook = { shape: "round", leaves: "#77763f", far: 170, size: 0.35 };
const LOOKS: Record<GroundKind, Landscape> = {
  bocage: { ground: "#7fa650", high: "#c2ad66", horizon: "#c9cfc4", sky: "#5f8fc4", trees: FIR, wall: "#a39c8c", ditch: "#5e5235", leaf: [0.25, 0.36, 0.2] },
  farmland: { ground: "#a3a35a", high: "#c6b06c", horizon: "#d2d0bf", sky: "#6b98c6", trees: { shape: "round", leaves: "#56703a", far: 420 }, wall: "#8f7a55", ditch: "#6a5836", leaf: [0.22, 0.34, 0.22] },
  desert: { ground: "#d2b57c", high: "#c79f66", horizon: "#e3d6b6", sky: "#7fa9cc", trees: { ...SCRUB, far: 90 }, wall: "#b39468", ditch: "#ab8b58", leaf: [0.17, 0.25, 0.3] },
  jungle: { ground: "#5c7a38", high: "#6b7d3c", horizon: "#c3cfc0", sky: "#7d9fb5", trees: { shape: "round", leaves: "#355c28", far: 900, size: 1.15 }, wall: "#6d5b3a", ditch: "#4f4229", leaf: [0.27, 0.42, 0.18] },
  hills: { ground: "#a39159", high: "#b89a68", horizon: "#d0cdc0", sky: "#6f94bd", trees: { ...FIR, leaves: "#48592f", far: 260, size: 0.7 }, wall: "#94866c", ditch: "#75603c", leaf: [0.18, 0.28, 0.23] },
  mountains: { ground: "#a99973", high: "#a08a72", horizon: "#d9d1bf", sky: "#5d8dc2", trees: { ...SCRUB, leaves: "#667240", far: 140 }, wall: "#8d7c66", ditch: "#85704f", leaf: [0.2, 0.3, 0.24] },
  town: { ground: "#bda77f", high: "#c0a87a", horizon: "#ddd0b4", sky: "#7ba3c4", trees: { shape: "round", leaves: "#6b7a45", far: 150, size: 0.6 }, wall: "#b09f83", ditch: "#8f7b57", leaf: [0.2, 0.28, 0.25] },
};
export const landscapeOf = (f: FireField): Landscape => LOOKS[f.kind ?? "bocage"];

const ASPHALT = new THREE.Color("#85807a"), YARD = new THREE.Color("#a4937a"), PADDY = new THREE.Color("#93a457");
/** `lookThrough`: tree tops nearer than this many metres are left out, so that they don't hide the squad the camera is watching. */
export interface Scenery { parts: THREE.Object3D[]; lookThrough: (metres: number) => void }
/** Sky, ground and trees for this field. */
export function buildLandscape(f: FireField): Scenery {
  const look = landscapeOf(f), { width } = sizeOf(f), clear = f.thick?.clearings ?? [];
  const paint = (c: THREE.Color, x: number, z: number) => {
    // The main street, and trodden ground between the houses.
    if (f.kind === "town" && Math.abs(x) < width + 60) c.lerp(Math.abs(z) < 24 ? ASPHALT : YARD, Math.abs(z) < 24 ? 0.85 : 0.35);
    for (const k of clear) c.lerp(PADDY, 0.8 * Math.max(0, Math.min(1, (k.r + 4 - Math.hypot(x - k.x, z - k.z)) / 9)));
  };
  const near = { value: 0 };
  return { parts: [buildSky(look.horizon, look.sky), buildGround(f.base, { grass: look.ground, high: look.high, paint }), buildTrees(f.base, look.trees), ...(f.thick ? buildJungle(f, near) : [])], lookThrough: (metres) => (near.value = metres) };
}

/** Long leaves arching out from one root. */
function fernShape(): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), w = 0.13, long = 0.75 + (k % 3) * 0.18, tip = [x * long, 0.35, z * long], l = [x * long * 0.55 + z * w, 0.55, z * long * 0.55 - x * w], r = [x * long * 0.55 - z * w, 0.55, z * long * 0.55 + x * w];
    pos.push(0, 0, 0, ...l, ...r, ...l, ...tip, ...r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Tall trees with their crowns high up, and ferns at knee height. Thinner than a real jungle, so the men can be seen from the air. */
function buildJungle(f: FireField, near: { value: number }): THREE.Object3D[] {
  const { width, depth } = sizeOf(f), rand = seeded(1967), W = width + 90, D = depth + 90, clear = f.thick!.clearings, o = new THREE.Object3D(), tint = new THREE.Color();
  const open = (x: number, z: number) => clear.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < c.r * c.r);
  const spots = (perMan: number) => Array.from({ length: Math.round((W * D * 4) / perMan) }, () => ({ x: (rand() * 2 - 1) * W, z: (rand() * 2 - 1) * D })).filter((p) => !open(p.x, p.z));
  const many = (geo: THREE.BufferGeometry, color: string, n: number, shadow: boolean) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color }), Math.max(1, n));
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  };
  const trees = spots(240), ferns = spots(38);
  const trunks = many(new THREE.CylinderGeometry(0.14, 0.34, 1, 6).translate(0, 0.5, 0), "#84735a", trees.length, true), crowns = many(new THREE.IcosahedronGeometry(1, 1), "#ffffff", trees.length * 3, true);
  const fern = many(fernShape(), "#ffffff", ferns.length, false);
  (fern.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
  (crowns.material as THREE.MeshLambertMaterial).onBeforeCompile = (s) => {
    s.uniforms.near = near;
    s.fragmentShader = s.fragmentShader.replace("void main() {", "uniform float near;\nvoid main() {\n  if (length(vViewPosition) < near) discard;");
  };
  trees.forEach((p, i) => {
    const y = groundHeight(p.x, p.z), h = 9 + rand() * 7;
    o.rotation.set((rand() - 0.5) * 0.12, rand() * 6, (rand() - 0.5) * 0.12);
    o.position.set(p.x, y, p.z);
    o.scale.set(1, h, 1);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    for (const k of [0, 1, 2]) {
      const r = 1.9 + rand() * 1.7;
      o.position.set(p.x + (rand() - 0.5) * 4.5, y + h - k * 1.1 + rand(), p.z + (rand() - 0.5) * 4.5);
      o.scale.set(r, r * 0.38, r);
      o.updateMatrix();
      crowns.setMatrixAt(i * 3 + k, o.matrix);
      crowns.setColorAt(i * 3 + k, tint.setHSL(0.26 + rand() * 0.05, 0.42, 0.17 + rand() * 0.09));
    }
  });
  ferns.forEach((p, i) => {
    o.position.set(p.x, groundHeight(p.x, p.z) - 0.05, p.z);
    o.rotation.set(0, rand() * 6, 0);
    o.scale.setScalar(0.6 + rand() * 0.8);
    o.updateMatrix();
    fern.setMatrixAt(i, o.matrix);
    fern.setColorAt(i, tint.setHSL(0.23 + rand() * 0.06, 0.42, 0.22 + rand() * 0.12));
  });
  return [trunks, crowns, fern];
}
