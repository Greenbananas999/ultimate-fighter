/** Things standing on the field: walls, fences, trenches, the two camps, and the riders carrying orders. Looks only. */
import * as THREE from "three";
import { CAMP_EDGE, FIELD_HALF_DEPTH } from "../sim/balance";
import type { BattleResult } from "../sim/battle";
import type { Field } from "../sim/field";
import { regimentAt } from "./battleScene";
import { soldierGeometry } from "./battleSoldiers";
import { seeded } from "./battleWorld";
import { groundHeight } from "./terrain";

const box = new THREE.BoxGeometry(1, 1, 1);

/** Many copies of one box, each with its own place, size and shade. */
class Boxes {
  private list: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  private o = new THREE.Object3D();
  add(x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw: number, color: string, shade = 1, tilt = 0) {
    this.o.position.set(x, y, z);
    this.o.rotation.set(tilt, yaw, 0, "YXZ");
    this.o.scale.set(sx, sy, sz);
    this.o.updateMatrix();
    this.list.push({ m: this.o.matrix.clone(), c: new THREE.Color(color).multiplyScalar(shade) });
  }
  mesh(): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), Math.max(1, this.list.length));
    mesh.count = this.list.length;
    this.list.forEach((b, i) => {
      mesh.setMatrixAt(i, b.m);
      mesh.setColorAt(i, b.c);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }
}

export function buildWalls(field: Field): THREE.InstancedMesh {
  const out = new Boxes(), rand = seeded(31);
  for (const w of field.features) {
    if (w.kind !== "wall") continue;
    for (let i = 1; i < w.points.length; i++) {
      const [ax, az] = w.points[i - 1], [bx, bz] = w.points[i];
      const len = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az) + Math.PI / 2; // box length runs along its own x
      const step = w.style === "stone" ? 1.5 : 4;
      for (let d = step / 2; d < len; d += step) {
        const x = ax + ((bx - ax) * d) / len, z = az + ((bz - az) * d) / len, y = groundHeight(x, z);
        if (w.style === "stone") {
          const tall = 1.25 + rand() * 0.35;
          out.add(x, y + tall / 2 - 0.1, z, 1.7, tall, 1 + rand() * 0.3, yaw + (rand() - 0.5) * 0.12, "#a7a294", 0.75 + rand() * 0.4);
        } else if (w.style === "fence") {
          out.add(x - ((bx - ax) / len) * 2, y + 0.8, z - ((bz - az) / len) * 2, 0.25, 1.7, 0.25, yaw, "#7b5c3b", 0.9 + rand() * 0.2);
          for (const h of [0.5, 1, 1.45]) out.add(x, y + h, z, 4.2, 0.16, 0.14, yaw, "#8d6d48", 0.8 + rand() * 0.35);
        } else {
          // A dark ditch between two banks of thrown-up earth.
          const nx = -(bz - az) / len, nz = (bx - ax) / len;
          out.add(x, y + 0.06, z, 4.2, 0.14, 2.6, yaw, "#2e2418", 0.9 + rand() * 0.2);
          for (const s of [-1, 1]) out.add(x + nx * s * 2.1, y + 0.4, z + nz * s * 2.1, 4.3, 0.9 + rand() * 0.35, 1.5, yaw, "#7a5f3e", 0.8 + rand() * 0.35, s * 0.25);
        }
      }
    }
  }
  return out.mesh();
}

/** Rows of tents and a few carts behind each army. */
export function buildCamps(colors: string[]): THREE.Group {
  const group = new THREE.Group(), rand = seeded(5), carts = new Boxes();
  const cone = new THREE.ConeGeometry(4, 4.6, 4).rotateY(Math.PI / 4);
  for (const side of [0, 1]) {
    const back = side ? 1 : -1, z0 = back * (FIELD_HALF_DEPTH - CAMP_EDGE);
    const tents = new THREE.InstancedMesh(cone, new THREE.MeshLambertMaterial(), 22), o = new THREE.Object3D();
    const cloth = new THREE.Color("#e5dcc2");
    for (let i = 0; i < 22; i++) {
      const x = ((i % 11) - 5) * 13 + (rand() - 0.5) * 4, z = z0 + (Math.floor(i / 11) - 0.2) * back * 14 + (rand() - 0.5) * 3;
      o.position.set(x, groundHeight(x, z) + 2.2, z);
      o.rotation.y = rand() * 0.5;
      o.scale.setScalar(0.85 + rand() * 0.35);
      o.updateMatrix();
      tents.setMatrixAt(i, o.matrix);
      tents.setColorAt(i, cloth.clone().lerp(new THREE.Color(colors[side]), i % 4 === 0 ? 0.55 : 0.08));
    }
    tents.castShadow = true;
    tents.frustumCulled = false;
    group.add(tents);
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 19 + (rand() - 0.5) * 6, z = z0 - back * (13 + rand() * 4), y = groundHeight(x, z), yaw = rand() * 6;
      carts.add(x, y + 1.2, z, 2.2, 1, 4.4, yaw, "#6e5133", 0.85 + rand() * 0.3);
      carts.add(x, y + 1.95, z, 1.9, 0.6, 3.6, yaw, "#b9a57c", 0.85 + rand() * 0.3);
    }
  }
  group.add(carts.mesh());
  return group;
}

/** Messengers galloping from the general to a regiment, at the moment the sim sent them. */
export class Riders {
  readonly mesh: THREE.InstancedMesh;
  private o = new THREE.Object3D();
  constructor(private result: BattleResult) {
    this.mesh = new THREE.InstancedMesh(soldierGeometry("horse"), new THREE.MeshLambertMaterial({ vertexColors: true }), 24);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    const gold = new THREE.Color("#ffd84d");
    for (let i = 0; i < 24; i++) this.mesh.setColorAt(i, gold);
    this.mesh.count = 0;
  }
  update(time: number) {
    let n = 0;
    for (const r of this.result.rides) {
      if (time < r.leaves || time > r.arrives || n >= 24) continue;
      const a = regimentAt(this.result, r.from, r.leaves), b = regimentAt(this.result, r.to, time), u = (time - r.leaves) / (r.arrives - r.leaves);
      const x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u;
      this.o.position.set(x, groundHeight(x, z) + Math.abs(Math.sin(time * 9)) * 0.35, z);
      this.o.rotation.set(Math.sin(time * 9) * 0.08, Math.atan2(b.x - a.x, b.z - a.z), 0, "YXZ");
      this.o.scale.setScalar(1.15);
      this.o.updateMatrix();
      this.mesh.setMatrixAt(n++, this.o.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
