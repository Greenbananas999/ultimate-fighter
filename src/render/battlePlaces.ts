/** Things people built on a real battlefield: houses and bridges. Looks only. */
import * as THREE from "three";
import { groundAt, riverPoint, type Field } from "../sim/field";
import { seeded, toPath } from "./battleWorld";
import { groundHeight } from "./terrain";

/** A plain house: four walls and a pitched roof. */
function house(): { walls: THREE.BufferGeometry; roof: THREE.BufferGeometry } {
  const walls = new THREE.BoxGeometry(9, 6, 13).translate(0, 2, 0); // sunk a little, so it sits on slopes
  const shape = new THREE.Shape([new THREE.Vector2(-5.4, 0), new THREE.Vector2(5.4, 0), new THREE.Vector2(0, 4.6)]);
  const roof = new THREE.ExtrudeGeometry(shape, { depth: 14.4, bevelEnabled: false }).translate(0, 5, -7.2);
  return { walls, roof };
}

export function buildPlaces(field: Field): THREE.Object3D[] {
  return [...houses(field), ...bridges(field)];
}

function houses(field: Field): THREE.Object3D[] {
  const rand = seeded(777), spots: THREE.Matrix4[] = [], o = new THREE.Object3D();
  for (const v of field.features) {
    if (v.kind !== "village") continue;
    const placed: [number, number][] = [];
    for (let tries = 0, want = Math.max(2, Math.round((v.r * v.r) / 420)); tries < want * 6 && placed.length < want; tries++) {
      const a = rand() * 6.28, d = Math.sqrt(rand()) * v.r * 0.92, x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d;
      if (groundAt(field, x, z) !== "village" || placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 17)) continue;
      if (field.roads?.some((r) => toPath(r.points, x, z) < 13)) continue;
      placed.push([x, z]);
      o.position.set(x, groundHeight(x, z), z);
      o.rotation.y = Math.round(rand() * 4) * (Math.PI / 2) + (rand() - 0.5) * 0.4;
      o.scale.setScalar(0.8 + rand() * 0.45);
      o.updateMatrix();
      spots.push(o.matrix.clone());
    }
  }
  if (!spots.length) return [];
  const { walls, roof } = house();
  return [[walls, "#cfc2a6"] as const, [roof, "#8a4f38"] as const].map(([geo, color]) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color }), spots.length);
    spots.forEach((s, i) => m.setMatrixAt(i, s));
    m.castShadow = m.receiveShadow = true;
    return m;
  });
}

/** The ground already carries the roadway across; this adds the side walls. */
function bridges(field: Field): THREE.Object3D[] {
  const out: THREE.Object3D[] = [], mat = new THREE.MeshLambertMaterial({ color: "#a79b84" });
  for (const r of field.features) {
    if (r.kind !== "river") continue;
    for (const b of r.bridges ?? []) {
      const p = riverPoint(r, b), long = r.width + 22;
      for (const s of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(long, 5, 2), mat);
        wall.position.set(p.x + p.dx * s * 13, groundHeight(p.x, p.z), p.z + p.dz * s * 13);
        wall.rotation.y = Math.atan2(-p.dx, -p.dz); // long side points across the river
        wall.castShadow = true;
        out.push(wall);
      }
    }
  }
  return out;
}
