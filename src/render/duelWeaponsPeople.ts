/** Weapons of the famous people: bare fists, nunchaku, a curved Arab dagger, wooden sword and a pair of swords. */
import * as THREE from "three";
import { add, ball, blade, bone, brass, buildWeapon, cord, iron, point, rod, shared, steel, turned, wound, type WeaponModel } from "./duelWeapons";
import * as M from "./human/materials";

const PI = Math.PI, UP = new THREE.Vector3(0, 1, 0);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function peopleWeapon(name: string): WeaponModel | null {
  const n = name.toLowerCase(), g = new THREE.Group();
  if (/\bfists?\b/.test(n)) {
    // Nothing to see. (A speck, so that everything that measures a weapon has something to measure.)
    const speck = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.06, 0.01));
    speck.visible = false;
    g.add(speck);
    return { object: g, edge: [0.02, 0.1], offhand: 0 };
  }
  if (/nunchaku/.test(n)) return nunchaku();
  if (/jambiya/.test(n)) {
    // Wasp-waisted hilt with silver caps, and a short, sharply curved blade with a rib down each side.
    add(g, turned([[0.003, -0.082], [0.027, -0.078], [0.026, -0.062], [0.013, -0.035], [0.0125, 0.0], [0.015, 0.03], [0.026, 0.05], [0.027, 0.062], [0.012, 0.066]]).scale(0.62, 1, 1.15), bone());
    for (const [y, r] of [[-0.07, 0.0275], [0.055, 0.0275], [0, 0.0138]]) add(g, new THREE.CylinderGeometry(r, r, 0.012, 24).scale(0.66, 1, 1.17), shared("oldsilver", () => M.metal("#c4c2ba", 0.8)), 0, y, 0);
    const curve = (v: number) => -0.012 + 0.09 * v * v;
    add(g, blade({ from: 0.062, to: 0.285, width: (v) => (0.052 - 0.02 * v) * point(v, 0.35, 0.85), thick: (v) => 0.009 - 0.005 * v, bend: (v) => -curve(v) }, 34), steel());
    return { object: g, edge: [0.1, 0.28], offhand: -0.08 };
  }
  if (/bokken/.test(n)) {
    // Whittled out of a boat's oar on the way to the duel: longer than a sword, rough, and still oar-shaped at the grip.
    const oar = shared("oarwood", () => M.wood("#7b5a38"));
    add(g, rod(-0.24, 0.12, 0.0165, 0.0175, 9).scale(0.85, 1, 1.15), oar);
    wound(g, -0.2, 0.06, 0.0185, cord(), 16);
    add(g, blade({ from: 0.1, to: 1.05, width: (v) => (0.043 - 0.009 * v) * point(v, 0.95, 0.5), thick: (v) => 0.026 - 0.008 * v, bend: (v) => 0.05 * v * v, single: true }, 40), oar);
    return { object: g, edge: [0.2, 1.05], offhand: -0.15 };
  }
  if (/one in each hand/.test(n)) return { ...buildWeapon("saber", "katana"), left: wakizashi() };
  if (/wakizashi short sword/.test(n)) return { object: wakizashi(), edge: [0.12, 0.58], offhand: -0.08 };
  return null;
}

/** The samurai's shorter sword: the katana's little brother. */
function wakizashi(): THREE.Group {
  const g = new THREE.Group(), black = shared("silkcord", () => M.cloth("#16161d", "silk"));
  add(g, rod(-0.105, 0.05, 0.0125, 0.0135).scale(0.82, 1, 1.2), shared("rayskin", () => M.plain("#d9d2c0", 0.7)));
  for (const s of [1, -1]) {
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 51 }, (_, i) => V(Math.cos((i / 50) * PI * 5) * 0.0118, -0.1 + (0.142 * i) / 50, s * Math.sin((i / 50) * PI * 5) * 0.017)));
    add(g, new THREE.TubeGeometry(path, 100, 0.0048, 5), black);
  }
  add(g, ball(0.017, 0.82, 0.75, 1.15), iron(), 0, -0.107, 0);
  add(g, new THREE.CylinderGeometry(0.033, 0.033, 0.005, 36), iron(), 0, 0.056, 0);
  add(g, new THREE.BoxGeometry(0.009, 0.022, 0.029), brass(), 0, 0.07, 0);
  add(g, blade({ from: 0.064, to: 0.58, width: (v) => (0.028 - 0.006 * v) * point(v, 0.93, 0.6), thick: (v) => 0.0068 - 0.002 * v, bend: (v) => 0.026 * v * v, single: true, groove: 0.3, grooveTo: 0.7 }, 40), steel());
  return g;
}

/** Two hardwood sticks on a short chain. The loose one hangs and swings by itself, and flies out straight in a blow. */
function nunchaku(): WeaponModel {
  const g = new THREE.Group(), loose = new THREE.Group(), wood = shared("nunchakuwood", () => {
    const m = M.wood("#2b1a12");
    m.mat.roughness = 0.3;
    return m;
  }), top = 0.17, chain = 0.1, long = 0.3;
  const stick = (o: THREE.Object3D, from: number, chainAt: 1 | -1) => {
    const to = from + long, r = (v: number) => 0.0165 - 0.0025 * v, a = chainAt > 0 ? 1 : 0;
    add(o, new THREE.CylinderGeometry(r(a), r(1 - a), long, 8, 1).translate(0, from + long / 2, 0), wood);
    const cap = chainAt > 0 ? to : from;
    add(o, new THREE.CylinderGeometry(0.0148, 0.0148, 0.016, 20), steel(), 0, cap, 0);
    add(o, ball(0.008), steel(), 0, cap + chainAt * 0.01, 0);
  };
  stick(g, top - long, 1);
  loose.position.y = top + 0.01;
  g.add(loose);
  for (let i = 0; i < 8; i++) add(loose, new THREE.TorusGeometry(0.0068, 0.0017, 6, 14).scale(0.7, 1.15, 1).rotateY((i % 2) * (PI / 2)), steel(), 0, 0.006 + i * 0.0118, 0);
  stick(loose, chain, -1);
  const way = V(0, -1, 0), speed = V(0, 0, 0), pull = V(0, 0, 0), turn = new THREE.Quaternion();
  let fresh = true;
  return {
    object: g, edge: [top + chain, top + chain + long], offhand: 0,
    swing(dt, taut) {
      // A pendulum: gravity draws it down, the blow throws it out along the first stick.
      pull.copy(UP);
      if (taut > 0) pull.transformDirection(g.matrixWorld);
      else pull.negate();
      if (fresh || dt <= 0) way.copy(pull), speed.set(0, 0, 0), (fresh = false);
      else if (taut > 0) way.lerp(pull, 1 - Math.exp(-dt * 45)).normalize(), speed.set(0, 0, 0);
      else for (let left = Math.min(dt, 0.05); left > 0; left -= 0.004) {
        const s = Math.min(left, 0.004);
        speed.addScaledVector(V(0, 0, 0).copy(pull).sub(way), 60 * s).multiplyScalar(1 - 4.5 * s);
        way.addScaledVector(speed, s).normalize();
      }
      loose.quaternion.setFromUnitVectors(UP, pull.copy(way).applyQuaternion(g.getWorldQuaternion(turn).invert()));
    },
  };
}
