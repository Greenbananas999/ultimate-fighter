/** The battlefield itself: sky, late-afternoon sun, grass and a ring of trees. Looks only. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FIELD_HALF_DEPTH, FIELD_HALF_WIDTH } from "../sim/balance";
import { closest, groundAt, heightAt, riverAt, riverPoint, riverSpan, type Field } from "../sim/field";
import { groundHeight, landHeight, seaLevel, WATER_DROP } from "./terrain";

export const HORIZON = "#c9cfc4";

/** A tiny repeatable random source so the scenery is the same every time. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

/** A big dome painted from horizon haze up to blue, so the far edge of the field melts into the sky. */
export function buildSky(horizon = HORIZON, above = "#5f8fc4"): THREE.Mesh {
  const geo = new THREE.SphereGeometry(4200, 24, 16);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const low = new THREE.Color(horizon), high = new THREE.Color(above), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const up = Math.max(0, pos.getY(i) / 4200);
    c.copy(low).lerp(high, Math.min(1, up * 2.2) ** 0.7);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}

/** Fine speckle so the grass has grain and you can feel speed and scale when the camera moves. */
function grassGrain(): THREE.Texture {
  const { c, g } = canvas(256, 256);
  const rand = seeded(99);
  g.fillStyle = "#f0f0f0";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 195 + Math.floor(rand() * 60);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(70, 55);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const HILLTOP = new THREE.Color("#c2ad66"), FOREST_FLOOR = new THREE.Color("#5b6236"), BANK = new THREE.Color("#7d6b48"), FORD_SAND = new THREE.Color("#cbb27c");
const DIRT = new THREE.Color("#a58a5c"), BOG = new THREE.Color("#5a6b3a"), POOL = new THREE.Color("#4a6a6a");
/** How far a spot is from a path made of straight pieces. */
export const toPath = (points: [number, number][], x: number, z: number) => closest(points, x, z).off;
/** Map -1..1 to the full ground, giving three quarters of it to the field itself. */
function bunch(u: number, inner: number, outer: number) {
  const a = Math.abs(u);
  return Math.sign(u) * (a < 0.75 ? (a / 0.75) * inner : inner + ((a - 0.75) / 0.25) * (outer - inner));
}

/** One steady direction out to sea (right hand of the shoreline as a whole), so the water's strips never cross. */
function seaward(c: [number, number][]): [number, number] {
  const dx = c.at(-1)![0] - c[0][0], dz = c.at(-1)![1] - c[0][1], k = Math.hypot(dx, dz) || 1;
  return [-dz / k, dx / k];
}

/** A ribbon of water along each river. */
export function buildRivers(field: Field): THREE.Mesh[] {
  return field.features.flatMap((f) => {
    if (f.kind !== "river") return [];
    const pos: number[] = [], index: number[] = [], reach = 1500, side = f.width / 2 + 5, [from, to] = riverSpan(f, reach);
    let k = 0;
    for (let a = from; a <= to; a += 12, k++) {
      const { x, z, dx, dz } = riverPoint(f, a);
      // A real river that starts or ends on the field narrows to a trickle there.
      const spring = f.course ? Math.min(1, 0.3 + (a - from) / 110, 0.3 + (to - a) / 110) : 1;
      // A river is a ribbon to both sides of its middle. A sea starts at the shore and goes on out of sight.
      const edges = f.wet ? [-8, 1700].map((d) => d * f.wet!) : [-side, side].map((d) => d * spring), level = f.wet ? seaLevel(f) : landHeight(x, z) - WATER_DROP;
      const out = f.wet ? seaward(f.course!) : [-dz, dx];
      for (const d of edges) pos.push(x + out[0] * d, level, z + out[1] * d);
      if (k) index.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2 - 1, k * 2 + 1, k * 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const water = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: "#3f7f9e", specular: "#8f8468", shininess: 90, transparent: true, opacity: 0.78, side: THREE.DoubleSide }));
    water.receiveShadow = true;
    return [water];
  });
}

/** Other ground than a meadow: its colours, and a last touch of paint for each spot. */
export interface GroundLook { grass: string; high: string; paint?: (c: THREE.Color, x: number, z: number) => void }
export function buildGround(field: Field, look?: GroundLook): THREE.Mesh {
  const grass = look?.grass ?? "#7fa650", hilltop = look ? new THREE.Color(look.high) : HILLTOP;
  const w = FIELD_HALF_WIDTH * 2 + 1800, d = FIELD_HALF_DEPTH * 2 + 1800;
  const geo = new THREE.PlaneGeometry(w, d, 260, 210).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    // Finer squares inside the field, where river banks need them; coarse ones in the distance.
    const x = bunch(pos.getX(i) / (w / 2), FIELD_HALF_WIDTH + 40, w / 2), z = bunch(pos.getZ(i) / (d / 2), FIELD_HALF_DEPTH + 40, d / 2);
    pos.setX(i, x);
    pos.setZ(i, z);
    const h = groundHeight(x, z);
    pos.setY(i, h);
    // Patchy meadow: big soft blotches of drier and greener grass.
    const patch = Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.014) + Math.sin(x * 0.031 + z * 0.027) * 0.5;
    c.set(grass).offsetHSL(patch * 0.012, -0.05 + patch * 0.05, h * 0.005 + patch * 0.035);
    c.lerp(hilltop, Math.min(0.55, heightAt(field, x, z) * 0.028)); // drier grass higher up, so hills read from far away
    for (const f of field.features) {
      if (f.kind === "wood") c.lerp(FOREST_FLOOR, 0.6 * Math.max(0, Math.min(1, (f.r + 12 - Math.hypot(x - f.x, z - f.z)) / 24)));
      if (f.kind === "marsh") c.lerp(Math.sin(x * 0.19) * Math.cos(z * 0.23) > 0.35 ? POOL : BOG, 0.75 * Math.max(0, Math.min(1, (f.r + 10 - Math.hypot(x - f.x, z - f.z)) / 30)));
      if (f.kind === "village") c.lerp(DIRT, 0.4 * Math.max(0, Math.min(1, (f.r - Math.hypot(x - f.x, z - f.z)) / 25)));
      if (f.kind !== "river") continue;
      const r = riverAt(f, x, z);
      c.lerp(r.ford || r.bridge ? FORD_SAND : BANK, Math.max(0, Math.min(1, (f.width / 2 + (r.ford ? 16 : 9) - r.off) / 9)));
    }
    for (const road of field.roads ?? []) c.lerp(DIRT, 0.75 * Math.max(0, Math.min(1, (10 - toPath(road.points, x, z)) / 7)));
    look?.paint?.(c, x, z);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: grassGrain() }));
  mesh.receiveShadow = true;
  return mesh;
}

/** Trees outside the fighting area, so the field has edges and a sense of scale, plus the woods the armies fight in. */
export interface TreeLook { shape: "fir" | "round"; leaves: string; /** How many stand in the distance. */ far: number; size?: number }
export function buildTrees(field: Field, look: TreeLook = { shape: "fir", leaves: "#3d5f33", far: 520 }): THREE.InstancedMesh {
  const trunk = new THREE.CylinderGeometry(0.5, 0.7, 5, 5).translate(0, 2.5, 0);
  const crown = look.shape === "fir" ? new THREE.ConeGeometry(4.2, 13, 6).translate(0, 10.5, 0) : new THREE.IcosahedronGeometry(4.4, 1).scale(1, 0.85, 1).translate(0, 8, 0).deleteAttribute("uv");
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const col = new THREE.Color(hex);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([col.r, col.g, col.b], i);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return g;
  };
  const geo = mergeGeometries([paint(look.shape === "fir" ? trunk : trunk.toNonIndexed().deleteAttribute("uv"), "#4a3524"), paint(crown, look.leaves)])!;
  const woods = field.features.filter((f) => f.kind === "wood");
  const far = look.far, each = (r: number) => Math.round((r * r) / 95);
  const count = far + woods.reduce((s, w) => s + each(w.r), 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), count);
  const rand = seeded(4242);
  const o = new THREE.Object3D();
  const tint = new THREE.Color();
  let n = 0;
  const plant = (x: number, z: number, scale: number) => {
    const size = scale * (look.size ?? 1);
    o.position.set(x, groundHeight(x, z), z);
    o.rotation.y = rand() * 6.28;
    o.scale.setScalar(size);
    o.updateMatrix();
    mesh.setMatrixAt(n, o.matrix);
    mesh.setColorAt(n++, tint.setScalar(0.75 + rand() * 0.5));
  };
  // Woods on the field: spaced wide enough to see the men between the trunks.
  for (const w of woods)
    for (let k = each(w.r); k > 0; k--) {
      const a = rand() * 6.28, d = Math.sqrt(rand()) * w.r;
      const x = w.x + Math.cos(a) * d, z = w.z + Math.sin(a) * d;
      plant(x, z, groundAt(field, x, z) === "wood" ? 0.7 + rand() * 0.6 : 0.001);
    }
  while (n < count) {
    const x = (rand() * 2 - 1) * (FIELD_HALF_WIDTH + 800);
    const z = (rand() * 2 - 1) * (FIELD_HALF_DEPTH + 800);
    if (Math.abs(x) < FIELD_HALF_WIDTH + 30 && Math.abs(z) < FIELD_HALF_DEPTH + 30) continue;
    // Clump into woods rather than an even sprinkle.
    if (Math.sin(x * 0.012) * Math.cos(z * 0.015) + rand() * 0.6 < 0.25) continue;
    if (field.features.some((f) => f.kind === "river" && riverAt(f, x, z).off < f.width)) continue;
    if (field.roads?.some((r) => toPath(r.points, x, z) < 12)) continue;
    plant(x, z, 0.8 + rand() * 0.9);
  }
  mesh.castShadow = true;
  return mesh;
}

/** Warm, low sun plus soft sky light. The sun's shadow box is moved to wherever the camera looks. */
export function buildLights(scene: THREE.Scene): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight("#e6eeff", "#6b7d48", 1.9));
  const sun = new THREE.DirectionalLight("#ffe6bd", 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0015;
  sun.shadow.normalBias = 0.4;
  scene.add(sun, sun.target);
  return sun;
}

const SUN_DIR = new THREE.Vector3(0.55, 0.62, 0.35).normalize();

/** Keep the shadow box centred on what the camera is looking at, sized to how far away it is. */
export function aimSun(sun: THREE.DirectionalLight, target: THREE.Vector3, cameraDistance: number) {
  const ext = Math.max(90, Math.min(520, cameraDistance * 0.9));
  sun.position.copy(target).addScaledVector(SUN_DIR, 900);
  sun.target.position.copy(target);
  const cam = sun.shadow.camera;
  if (Math.abs(cam.right - ext) > ext * 0.08) {
    cam.left = -ext;
    cam.right = ext;
    cam.top = ext;
    cam.bottom = -ext;
    cam.near = 100;
    cam.far = 1800;
    cam.updateProjectionMatrix();
  }
}
