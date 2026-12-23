/** The battlefield itself: sky, late-afternoon sun, grass and a ring of trees. Looks only. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FIELD_HALF_DEPTH, FIELD_HALF_WIDTH } from "../sim/balance";
import { groundHeight } from "./terrain";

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
export function buildSky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(4200, 24, 16);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const low = new THREE.Color(HORIZON), high = new THREE.Color("#5f8fc4"), c = new THREE.Color();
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

export function buildGround(): THREE.Mesh {
  const w = FIELD_HALF_WIDTH * 2 + 1800, d = FIELD_HALF_DEPTH * 2 + 1800;
  const geo = new THREE.PlaneGeometry(w, d, 150, 120).rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = groundHeight(x, z);
    pos.setY(i, h);
    // Patchy meadow: big soft blotches of drier and greener grass.
    const patch = Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.014) + Math.sin(x * 0.031 + z * 0.027) * 0.5;
    c.set("#7fa650").offsetHSL(patch * 0.012, -0.05 + patch * 0.05, h * 0.005 + patch * 0.035);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: grassGrain() }));
  mesh.receiveShadow = true;
  return mesh;
}

/** Trees outside the fighting area, so the field has edges and a sense of scale. */
export function buildTrees(): THREE.InstancedMesh {
  const trunk = new THREE.CylinderGeometry(0.5, 0.7, 5, 5).translate(0, 2.5, 0);
  const crown = new THREE.ConeGeometry(4.2, 13, 6).translate(0, 10.5, 0);
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const col = new THREE.Color(hex);
    const a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([col.r, col.g, col.b], i);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    return g;
  };
  const geo = mergeGeometries([paint(trunk, "#4a3524"), paint(crown, "#3d5f33")])!;
  const count = 520;
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }), count);
  const rand = seeded(4242);
  const o = new THREE.Object3D();
  const tint = new THREE.Color();
  let n = 0;
  while (n < count) {
    const x = (rand() * 2 - 1) * (FIELD_HALF_WIDTH + 800);
    const z = (rand() * 2 - 1) * (FIELD_HALF_DEPTH + 800);
    if (Math.abs(x) < FIELD_HALF_WIDTH + 30 && Math.abs(z) < FIELD_HALF_DEPTH + 30) continue;
    // Clump into woods rather than an even sprinkle.
    if (Math.sin(x * 0.012) * Math.cos(z * 0.015) + rand() * 0.6 < 0.25) continue;
    o.position.set(x, groundHeight(x, z), z);
    o.rotation.y = rand() * 6.28;
    o.scale.setScalar(0.8 + rand() * 0.9);
    o.updateMatrix();
    mesh.setMatrixAt(n, o.matrix);
    mesh.setColorAt(n, tint.setScalar(0.75 + rand() * 0.5));
    n++;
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
