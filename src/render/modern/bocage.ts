/** Draws the lines of cover of a firefight field: hedgerows, walls, ditches, trenches, wire, shell holes, bamboo and houses. Looks only. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { CoverLine, FireField } from "../../sim/modern/ground";
import { seeded } from "../battleWorld";
import { groundHeight } from "../terrain";
import { buildHouses } from "./houses";
import { landscapeOf } from "./landscape";
import { buildWire } from "./wire";

const length = (l: CoverLine) => Math.hypot(l.bx - l.ax, l.bz - l.az);

/** A long low shape following a line: cross-section points are [sideways, up]. */
function ridge(l: CoverLine, section: [number, number][], hex: string, rand: () => number, rough = 0.12): THREE.BufferGeometry {
  const len = length(l), n = Math.max(1, Math.round(len / 3)), ux = (l.bx - l.ax) / len, uz = (l.bz - l.az) / len, pos: number[] = [], col: number[] = [], c = new THREE.Color();
  const rings = Array.from({ length: n + 1 }, (_, i) => {
    const x = l.ax + ux * (len * i) / n, z = l.az + uz * (len * i) / n, y = groundHeight(x, z);
    return section.map(([s, h]) => [x - uz * s + (rand() - 0.5) * rough, y + h * (1 + (rand() - 0.5) * rough * 2), z + ux * s + (rand() - 0.5) * rough]);
  });
  const face = (p: number[], q: number[], r: number[]) => {
    pos.push(...p, ...q, ...r);
    c.set(hex).multiplyScalar(0.85 + rand() * 0.3);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < n; i++)
    for (let k = 1; k < section.length; k++) {
      face(rings[i][k - 1], rings[i][k], rings[i + 1][k]);
      face(rings[i][k - 1], rings[i + 1][k], rings[i + 1][k - 1]);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Shell holes: a dark bowl of churned earth with a lighter rim of spoil thrown out around it. */
function buildCraters(holes: { x: number; z: number; r: number }[], rand: () => number): THREE.Group {
  const g = new THREE.Group(), o = new THREE.Object3D();
  if (!holes.length) return g;
  const flat = (geo: THREE.BufferGeometry, hex: string, up: number) => {
    const m = new THREE.InstancedMesh(geo.rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: hex, polygonOffset: true, polygonOffsetFactor: -2 }), holes.length);
    holes.forEach((h, i) => {
      o.position.set(h.x, groundHeight(h.x, h.z) + up, h.z);
      o.rotation.set(0, rand() * 6, 0);
      o.scale.set(h.r, 1, h.r);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  };
  g.add(flat(new THREE.CircleGeometry(1, 10), "#4c4030", 0.04), flat(new THREE.RingGeometry(0.92, 1.22, 12), "#8a7a55", 0.07));
  return g;
}

/** The hedgerows, and a way to show the holes tanks have broken in them so far. */
export interface Bocage { group: THREE.Group; setGaps: (gaps: { x: number; z: number }[]) => void }

export function buildBocage(field: FireField): Bocage {
  const group = new THREE.Group(), rand = seeded(1944), solid: THREE.BufferGeometry[] = [], look = landscapeOf(field);
  const hedges = field.lines.filter((l) => l.style === "hedge" && length(l) > 1);
  for (const l of field.lines) {
    if (length(l) < 1 || l.style === "house" || l.style === "bamboo") continue;
    if (l.style === "hedge") solid.push(ridge(l, [[-1.15, -0.1], [-0.7, 0.75], [0.7, 0.75], [1.15, -0.1]], "#6f6440", rand));
    else if (l.style === "wall") solid.push(ridge(l, [[-0.32, -0.1], [-0.26, 1.05], [0.26, 1.05], [0.32, -0.1]], look.wall, rand, 0.07));
    // A trench: a parapet of piled earth and sandbags each side, with the dark floor of the trench between them.
    else if (l.style === "trench") solid.push(ridge(l, [[-2.3, 0], [-1.6, 0.8], [-1, 0.75], [-1, 0.02], [1, 0.02], [1, 0.75], [1.6, 0.8], [2.3, 0]], "#6b5f42", rand, 0.16));
    else if (l.style !== "wire") solid.push(ridge(l, [[-1.7, 0], [-1, 0.28], [-0.7, 0.05], [0.7, 0.05], [1, 0.28], [1.7, 0]], look.ditch, rand, 0.08));
  }
  let banks: THREE.BufferGeometry | null = null;
  if (solid.length) {
    const mesh = new THREE.Mesh(mergeGeometries(solid)!, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    mesh.castShadow = mesh.receiveShadow = true;
    banks = mesh.geometry;
    group.add(mesh);
  }
  // Leaves: rough blobs along the top of each bank, with a proper tree every so often.
  const blob = new THREE.IcosahedronGeometry(1, 1), p = blob.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.82 + 0.36 * Math.abs(Math.sin(p.getX(i) * 7.1 + p.getY(i) * 5.3 + p.getZ(i) * 9.7));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  blob.computeVertexNormals();
  const spots: { x: number; y: number; z: number; r: number; h: number; tone: number }[] = [], trunks: { x: number; z: number; h: number }[] = [];
  for (const l of hedges) {
    const len = length(l);
    for (let d = 0.4; d < len; d += 0.95 + rand() * 0.5) {
      const x = l.ax + ((l.bx - l.ax) * d) / len + (rand() - 0.5) * 0.5, z = l.az + ((l.bz - l.az) * d) / len + (rand() - 0.5) * 0.5, y = groundHeight(x, z);
      spots.push({ x, y: y + 1.15 + rand() * 0.35, z, r: 0.75 + rand() * 0.35, h: 0.7 + rand() * 0.6, tone: rand() });
      if (rand() < 0.045) {
        const h = 5 + rand() * 3.5;
        trunks.push({ x, z, h });
        for (let k = 0; k < 6; k++) spots.push({ x: x + (rand() - 0.5) * 3.4, y: y + h + (rand() - 0.4) * 2.4, z: z + (rand() - 0.5) * 3.4, r: 1.5 + rand() * 0.8, h: 1.3 + rand() * 0.6, tone: rand() });
      }
    }
  }
  // Bamboo: thin canes standing close together, with light green leaves at the top.
  const canes: { x: number; z: number; h: number }[] = [], soft = spots.length;
  for (const l of field.lines) {
    if (l.style !== "bamboo") continue;
    const len = length(l);
    for (let d = 0.2; d < len; d += 0.42) {
      const x = l.ax + ((l.bx - l.ax) * d) / len + (rand() - 0.5) * 1.3, z = l.az + ((l.bz - l.az) * d) / len + (rand() - 0.5) * 1.3, h = 4 + rand() * 2.5;
      canes.push({ x, z, h });
      if (rand() < 0.4) spots.push({ x, y: groundHeight(x, z) + h * (0.45 + rand() * 0.5), z, r: 0.5 + rand() * 0.5, h: 0.5 + rand() * 0.6, tone: rand() });
    }
  }
  const leaves = new THREE.InstancedMesh(blob, new THREE.MeshLambertMaterial({ color: "#ffffff" }), Math.max(1, spots.length)), o = new THREE.Object3D(), tint = new THREE.Color();
  spots.forEach((s, i) => {
    o.position.set(s.x, s.y, s.z);
    o.rotation.set(0, s.tone * 40, 0);
    o.scale.set(s.r, s.h, s.r);
    o.updateMatrix();
    leaves.setMatrixAt(i, o.matrix);
    leaves.setColorAt(i, tint.setHSL((i < soft ? look.leaf[0] : 0.21) + s.tone * 0.05, i < soft ? look.leaf[1] : 0.45, (i < soft ? look.leaf[2] : 0.28) + ((s.tone * 7) % 1) * 0.09));
  });
  leaves.castShadow = leaves.receiveShadow = true;
  leaves.frustumCulled = false;
  const wood = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.3, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: "#54432f" }), Math.max(1, trunks.length));
  trunks.forEach((t, i) => {
    o.position.set(t.x, groundHeight(t.x, t.z), t.z);
    o.rotation.set(0, 0, 0);
    o.scale.set(1, t.h, 1);
    o.updateMatrix();
    wood.setMatrixAt(i, o.matrix);
  });
  wood.castShadow = true;
  wood.frustumCulled = false;
  const bamboo = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.05, 1, 5).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: "#9aa653" }), Math.max(1, canes.length)), stalks = canes.map((c, i) => {
    o.position.set(c.x, groundHeight(c.x, c.z), c.z);
    o.rotation.set((rand() - 0.5) * 0.25, 0, (rand() - 0.5) * 0.25);
    o.scale.set(1, c.h, 1);
    o.updateMatrix();
    bamboo.setMatrixAt(i, o.matrix);
    return o.matrix.clone();
  });
  bamboo.count = canes.length;
  leaves.count = spots.length;
  wood.count = trunks.length;
  bamboo.castShadow = true;
  bamboo.frustumCulled = false;
  const houses = buildHouses(field.lines.filter((l) => l.style === "house"), rand);
  const wire = buildWire(field.lines.filter((l) => l.style === "wire"), rand);
  group.add(leaves, wood, bamboo, houses.mesh, wire.group, buildCraters(field.craters ?? [], rand));

  const whole = banks && Float32Array.from(banks.attributes.position.array), trees = trunks.map((_, i) => (wood.getMatrixAt(i, o.matrix), o.matrix.clone())), bushes = spots.map((_, i) => (leaves.getMatrixAt(i, o.matrix), o.matrix.clone())), none = new THREE.Matrix4().makeScale(0, 0, 0);
  const setGaps = (gaps: { x: number; z: number }[]) => {
    const open = (x: number, z: number, r: number) => gaps.some((g) => Math.hypot(g.x - x, g.z - z) < r);
    if (banks && whole) {
      const pos = banks.attributes.position.array as Float32Array;
      pos.set(whole);
      // The bank is ploughed almost flat inside the hole.
      for (let i = 0; i < pos.length; i += 3) if (open(pos[i], pos[i + 2], 3)) pos[i + 1] = groundHeight(pos[i], pos[i + 2]) + (pos[i + 1] - groundHeight(pos[i], pos[i + 2])) * 0.12;
      banks.attributes.position.needsUpdate = true;
    }
    spots.forEach((s, i) => leaves.setMatrixAt(i, open(s.x, s.z, 3.2) ? none : bushes[i]));
    trunks.forEach((t, i) => wood.setMatrixAt(i, open(t.x, t.z, 3.2) ? none : trees[i]));
    canes.forEach((c, i) => bamboo.setMatrixAt(i, open(c.x, c.z, 3) ? none : stalks[i]));
    houses.open((x, z) => open(x, z, 2.6));
    wire.open((x, z) => open(x, z, 4));
    bamboo.instanceMatrix.needsUpdate = leaves.instanceMatrix.needsUpdate = wood.instanceMatrix.needsUpdate = true;
  };
  return { group, setGaps };
}
