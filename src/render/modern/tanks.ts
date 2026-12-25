/** Every tank, half-track, truck, car and gun in the fight, moved along with the replay. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TANK_FIELDS, type FireResult, type TankInfo } from "../../sim/modern/firefight";
import type { Particles } from "../battleFx";
import { groundHeight } from "../terrain";
import { lightGun, m1Gun, pak40, recoilless } from "./gunModels";
import { abrams, bmp1, bmp2, bradley, chiha, m13, m48, r35, t34, t55, t72 } from "./moreTanks";
import { a7v, markIV, markIVFemale, renaultFT } from "./greatWarTanks";
import { panzer4, sherman, stug } from "./tankModels";
import type { Model } from "./vehicleParts";
import { gmc, jeep, kubelwagen, m3, m8, opel, sdkfz222, sdkfz251, sdkfz2519 } from "./wheelModels";

/** Drawn a little bigger than life, like the men. */
const SCALE = 1.15;
const MODELS: Record<TankInfo["model"], () => Model> = {
  "mark4": markIV, "mark4-female": markIVFemale, a7v, "renault-ft": renaultFT,
  sherman, stug, panzer4, m3, sdkfz251, "sdkfz251-9": sdkfz2519, m8, sdkfz222, gmc, opel, jeep, kubelwagen, t34, chiha, m13, r35, m48, abrams, bmp2, bmp1, t72, t55, bradley, "m1-57": m1Gun, pak40, "light-at": lightGun, recoilless,
};

/** These are pushed by hand and raise no dust. */
const GUNS = new Set<TankInfo["model"]>(["m1-57", "pak40", "light-at", "recoilless"]);

interface Shape { body: THREE.BufferGeometry; turret: THREE.BufferGeometry | null; at: THREE.Vector3; long: number }

/** Melts all the parts of a model into one shape with painted corners. A battalion brings dozens of vehicles, and drawing each bolt by itself would be slow. */
function melt(root: THREE.Object3D, skip: THREE.Object3D | null): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert();
  const visit = (o: THREE.Object3D) => {
    if (o === skip) return;
    if (o instanceof THREE.Mesh) {
      const flat = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(back.clone().multiply(o.matrixWorld)) as THREE.BufferGeometry;
      const { r, g, b } = (o.material as THREE.MeshLambertMaterial).color, n = flat.attributes.position.count, paint = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) paint.set([r, g, b], i * 3);
      flat.deleteAttribute("uv");
      flat.setAttribute("color", new THREE.BufferAttribute(paint, 3));
      flat.computeVertexNormals();
      parts.push(flat);
      o.geometry.dispose();
    }
    o.children.forEach(visit);
  };
  visit(root);
  return mergeGeometries(parts)!;
}
function shapeOf(model: TankInfo["model"]): Shape {
  const { body, turret } = MODELS[model](), at = turret?.position.clone() ?? new THREE.Vector3(), top = turret ? melt(turret, null) : null, hull = melt(body, turret);
  hull.computeBoundingBox();
  return { body: hull, turret: top, at, long: -hull.boundingBox!.min.z };
}

export class Tanks {
  readonly group = new THREE.Group();
  private models: { body: THREE.Mesh; turret: THREE.Mesh | null; char: boolean; paint: THREE.MeshLambertMaterial; long: number; dusty: boolean }[];

  constructor(private result: FireResult) {
    const made = new Map<string, Shape>(), shapeFor = (m: TankInfo["model"]) => made.get(m) ?? made.set(m, shapeOf(m)).get(m)!;
    this.models = result.tanks.map((t) => {
      // One coat of paint per vehicle, so that a burnt one can turn black by itself.
      const shape = shapeFor(t.model), paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), body = new THREE.Mesh(shape.body, paint), turret = shape.turret && new THREE.Mesh(shape.turret, paint);
      if (turret) turret.position.copy(shape.at), body.add(turret);
      body.castShadow = body.receiveShadow = true;
      if (turret) turret.castShadow = turret.receiveShadow = true;
      body.scale.setScalar(SCALE);
      body.rotation.order = "YXZ";
      this.group.add(body);
      return { body, turret, char: false, paint, long: shape.long, dusty: !GUNS.has(t.model) };
    });
  }

  update(at: number, dt: number, fx: Particles, rand: () => number) {
    const snaps = this.result.tankSnaps;
    if (!snaps.length) return;
    const k = Math.floor(at), a = snaps[k], b = snaps[Math.min(snaps.length - 1, k + 1)], u = at - k;
    this.models.forEach((m, i) => {
      const o = i * TANK_FIELDS, mix = (n: number) => a[o + n] + (b[o + n] - a[o + n]) * u, x = mix(0), z = mix(1), yaw = a[o + 2] + bend(a[o + 2], b[o + 2]) * u, aim = a[o + 3] + bend(a[o + 3], b[o + 3]) * u, state = a[o + 4];
      const s = Math.sin(yaw), c = Math.cos(yaw), front = groundHeight(x + s * 2, z + c * 2), back = groundHeight(x - s * 2, z - c * 2), left = groundHeight(x + c, z - s), right = groundHeight(x - c, z + s);
      m.body.position.set(x, (front + back) / 2, z);
      m.body.rotation.set(-Math.atan2(front - back, 4), yaw, Math.atan2(left - right, 2));
      if (m.turret) m.turret.rotation.set(0, bend(yaw, aim), 0);
      if (state > 0 !== m.char) {
        m.char = state > 0;
        m.paint.color.setScalar(m.char ? 0.35 : 1);
      }
      const up = m.body.position.y;
      const moving = Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1]) > 0.1;
      if (moving && m.dusty && rand() < dt * 9) fx.dust(x - s * m.long + (rand() - 0.5) * 2, up, z - c * m.long + (rand() - 0.5) * 2, 0.7, rand);
      if (state === 2) {
        if (rand() < dt * 16) fx.spawn(x + (rand() - 0.5), up + 2, z + (rand() - 0.5), 0.7, 3 + rand() * 2, 0.4, 5 + rand() * 3, 1.6, 7, 0.09, 0.09, 0.09, 0.55);
        if (rand() < dt * 14) fx.spawn(x + (rand() - 0.5) * 1.4, up + 1.9, z + (rand() - 0.5) * 1.4, 0, 2.2 + rand(), 0, 0.5 + rand() * 0.3, 1.3, 0.5, 1, 0.55, 0.15, 0.9);
      } else if (state === 1 && rand() < dt * 4) fx.spawn(x, up + 2, z, 0.5, 1.6, 0.3, 3.5, 0.8, 3, 0.3, 0.3, 0.3, 0.35);
    });
  }
}
const bend = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
