/** The Sherman and the StuG III: simple models, and moving them along with the replay. */
import * as THREE from "three";
import { TANK_FIELDS, type FireResult } from "../../sim/modern/firefight";
import type { Particles } from "../battleFx";
import { groundHeight } from "../terrain";

type P = [number, number];
/** Drawn a little bigger than life, like the men. */
const SCALE = 1.15;
const TRACK = "#2b2a27", STEEL = "#33342f";

interface Look { hull: string; trim: string }
const LOOKS: Record<"sherman" | "stug", Look> = { sherman: { hull: "#59603a", trim: "#474c2e" }, stug: { hull: "#a08d5d", trim: "#6d6a43" } };

const mat = (hex: string) => new THREE.MeshLambertMaterial({ color: hex, flatShading: true });
/** A slab with the given side view ([forward, up] points), `width` across. */
function slab(side: P[], width: number, m: THREE.Material, x = 0): THREE.Mesh {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(side.map(([f, u]) => new THREE.Vector2(f, u))), { depth: width, bevelEnabled: false });
  // The outline is drawn facing +x; swing it round to face +z.
  return shade(new THREE.Mesh(g.translate(0, 0, -width / 2).rotateY(-Math.PI / 2).translate(x, 0, 0), m));
}
function shade(m: THREE.Mesh) {
  m.castShadow = m.receiveShadow = true;
  return m;
}
const tube = (r: number, len: number, m: THREE.Material, y: number, z: number, r2 = r) => shade(new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 10).rotateX(Math.PI / 2).translate(0, y, z + len / 2), m));
const block = (size: [number, number, number], at: [number, number, number], m: THREE.Material) => shade(new THREE.Mesh(new THREE.BoxGeometry(...size).translate(...at), m));

function tracks(g: THREE.Group, half: number, length: number, m: THREE.Material, wheel: THREE.Material, wheels: number) {
  const l = length / 2, side: P[] = [[-l + 0.45, 0.02], [l - 0.65, 0.02], [l, 0.45], [l - 0.1, 0.85], [-l + 0.15, 0.85], [-l, 0.5]];
  for (const s of [-1, 1]) {
    g.add(slab(side, 0.42, m, s * half));
    for (let i = 0; i < wheels; i++) g.add(shade(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.12, 10).rotateZ(Math.PI / 2).translate(s * (half + 0.2), 0.32, -l + 0.75 + (i * (length - 1.6)) / (wheels - 1)), wheel)));
  }
}

/** Returns the whole vehicle, and the part that turns with the gun (null when it has no turret). */
export function buildTank(model: "sherman" | "stug"): { body: THREE.Group; turret: THREE.Group | null } {
  const look = LOOKS[model], hull = mat(look.hull), trim = mat(look.trim), dark = mat(TRACK), steel = mat(STEEL), body = new THREE.Group();
  if (model === "sherman") {
    tracks(body, 1.1, 5.7, dark, trim, 6);
    body.add(slab([[-2.6, 0.5], [2.35, 0.5], [2.75, 0.85], [2.5, 1.2], [1.55, 1.85], [-2.2, 1.85], [-2.75, 1.45]], 2.35, hull));
    body.add(block([0.5, 0.3, 0.4], [-0.6, 1.72, 1.85], hull), block([0.5, 0.3, 0.4], [0.6, 1.72, 1.85], hull), tube(0.035, 0.6, steel, 1.45, 2.2));
    // Steel teeth for tearing through hedgerow banks.
    for (const x of [-0.9, -0.3, 0.3, 0.9]) body.add(block([0.08, 0.3, 0.75], [x, 0.6, 3.0], steel));
    body.add(block([1.5, 0.35, 0.5], [0, 2.0, -2.0], trim));
    const turret = new THREE.Group();
    const dome = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.08, 0.78, 12).scale(1, 1, 1.18).translate(0, 0.39, -0.1), hull));
    turret.add(dome, block([1.05, 0.55, 0.35], [0, 0.4, 1.1], trim), tube(0.085, 2.1, steel, 0.42, 1.1, 0.07));
    const hatch = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.18, 10).translate(0.35, 0.86, -0.25), trim)), top = tube(0.04, 1.1, steel, 1.12, -0.4);
    top.position.x = -0.35;
    turret.add(hatch, top);
    // The white star.
    for (const s of [-1, 1]) turret.add(new THREE.Mesh(star(0.3).rotateY((s * Math.PI) / 2).translate(s * 1.09, 0.4, -0.1), new THREE.MeshBasicMaterial({ color: "#d9d9cf", side: THREE.DoubleSide })));
    turret.position.y = 1.85;
    body.add(turret);
    return { body, turret };
  }
  tracks(body, 1.2, 5.3, dark, trim, 6);
  body.add(slab([[-2.6, 0.5], [2.4, 0.5], [2.7, 0.8], [2.3, 1.15], [1.2, 1.3], [-2.65, 1.35]], 2.2, hull));
  body.add(slab([[-1.0, 1.3], [1.35, 1.3], [1.0, 1.95], [-0.7, 2.0]], 2.5, hull));
  body.add(tube(0.3, 0.55, trim, 1.6, 1.1, 0.22), tube(0.085, 2.5, steel, 1.6, 1.5, 0.075), tube(0.13, 0.32, steel, 1.6, 3.95));
  body.add(block([0.5, 0.16, 0.5], [-0.6, 2.06, -0.25], trim), block([0.45, 0.4, 0.04], [0.5, 2.18, 0.15], trim), tube(0.03, 0.7, steel, 2.2, 0.15));
  // Side skirts, with a splash of green over the sand yellow.
  for (const s of [-1, 1]) for (const [z, m] of [[-1.7, hull], [-0.6, trim], [0.5, hull], [1.5, trim]] as const) body.add(block([0.04, 0.65, 1.02], [s * 1.48, 0.92, z], m));
  body.add(block([1.9, 0.3, 0.7], [0, 1.5, -2.0], trim));
  return { body, turret: null };
}
function star(r: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5, d = i % 2 ? r * 0.4 : r;
    s[i ? "lineTo" : "moveTo"](Math.sin(a) * d, Math.cos(a) * d);
  }
  return new THREE.ShapeGeometry(s);
}

export class Tanks {
  readonly group = new THREE.Group();
  private models: { body: THREE.Group; turret: THREE.Group | null; char: boolean; mats: { m: THREE.MeshLambertMaterial; was: THREE.Color }[] }[];

  constructor(private result: FireResult) {
    this.models = result.tanks.map((t) => {
      const m = buildTank(t.model), mats = new Map<THREE.MeshLambertMaterial, THREE.Color>();
      m.body.scale.setScalar(SCALE);
      m.body.rotation.order = "YXZ";
      m.body.traverse((o) => {
        const mm = (o as THREE.Mesh).material;
        if (mm instanceof THREE.MeshLambertMaterial) mats.set(mm, mm.color.clone());
      });
      this.group.add(m.body);
      return { ...m, char: false, mats: [...mats].map(([mm, was]) => ({ m: mm, was })) };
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
        for (const q of m.mats) q.m.color.copy(q.was).multiplyScalar(m.char ? 0.35 : 1);
      }
      const up = m.body.position.y;
      const moving = Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1]) > 0.1;
      if (moving && rand() < dt * 9) fx.dust(x - s * 2.8 + (rand() - 0.5) * 2, up, z - c * 2.8 + (rand() - 0.5) * 2, 0.7, rand);
      if (state === 2) {
        if (rand() < dt * 16) fx.spawn(x + (rand() - 0.5), up + 2, z + (rand() - 0.5), 0.7, 3 + rand() * 2, 0.4, 5 + rand() * 3, 1.6, 7, 0.09, 0.09, 0.09, 0.55);
        if (rand() < dt * 14) fx.spawn(x + (rand() - 0.5) * 1.4, up + 1.9, z + (rand() - 0.5) * 1.4, 0, 2.2 + rand(), 0, 0.5 + rand() * 0.3, 1.3, 0.5, 1, 0.55, 0.15, 0.9);
      } else if (state === 1 && rand() < dt * 4) fx.spawn(x, up + 2, z, 0.5, 1.6, 0.3, 3.5, 0.8, 3, 0.3, 0.3, 0.3, 0.35);
    });
  }
}
const bend = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
