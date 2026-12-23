/**
 * Weapon and shield models for the duel. Every weapon is built pointing UP from the hand
 * (the grip is at the origin), so the fighter's wrist decides where it points.
 */
import * as THREE from "three";
import type { Shield, WeaponKind } from "./duelLook";

const wood = new THREE.MeshLambertMaterial({ color: "#5d4127" });
const leather = new THREE.MeshLambertMaterial({ color: "#2e221a" });
const steel = new THREE.MeshPhongMaterial({ color: "#cfd6dc", specular: "#ffffff", shininess: 90 });
const dark = new THREE.MeshPhongMaterial({ color: "#1c1c22", specular: "#8899aa", shininess: 60 });
const gold = new THREE.MeshPhongMaterial({ color: "#c9a24a", specular: "#fff2c0", shininess: 70 });

function add(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  g.add(m);
  return m;
}
const shaft = (from: number, to: number, r = 0.022) => new THREE.CylinderGeometry(r, r, to - from, 6).translate(0, (from + to) / 2, 0);
/** A flat leaf-shaped blade from y0 to y1. */
function leaf(y0: number, y1: number, width: number): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(0.004, width / 2, y1 - y0, 4).scale(1, 1, 0.22).translate(0, (y0 + y1) / 2, 0);
}

export interface WeaponModel {
  object: THREE.Group;
  /** Where the striking part starts and ends along the weapon (metres from the hand), for the swing trail. */
  edge: [number, number];
  /** Where the other hand grips a two-handed weapon (metres from the main hand; negative = below). */
  offhand: number;
}

export function buildWeapon(kind: WeaponKind, name: string): WeaponModel {
  const g = new THREE.Group();
  const n = name.toLowerCase();
  switch (kind) {
    case "saber": {
      // Curved blade made of short straight pieces, each leaning a little further back.
      const long = /katana|tachi/.test(n);
      add(g, shaft(long ? -0.2 : -0.1, 0.06, 0.02), leather);
      add(g, new THREE.CylinderGeometry(0.05, 0.05, 0.012, 10).translate(0, 0.07, 0), long ? dark : gold);
      let y = 0.08, z = 0;
      for (let k = 0; k < 6; k++) {
        const piece = add(g, new THREE.BoxGeometry(0.008, 0.15, 0.036 - k * 0.003).translate(0, 0.07, 0), steel);
        piece.position.set(0, y, z);
        piece.rotation.x = -k * 0.05;
        y += 0.14 * Math.cos(k * 0.05);
        z -= 0.14 * Math.sin(k * 0.05);
      }
      return { object: g, edge: [0.15, 0.9], offhand: -0.14 };
    }
    case "shortsword": {
      add(g, shaft(-0.1, 0.05, 0.02), wood);
      add(g, new THREE.SphereGeometry(0.03, 8, 6).translate(0, -0.11, 0), gold);
      add(g, new THREE.BoxGeometry(0.03, 0.03, 0.14).translate(0, 0.06, 0), gold);
      add(g, new THREE.BoxGeometry(0.012, 0.42, 0.06).translate(0, 0.28, 0), steel);
      add(g, leaf(0.49, 0.62, 0.06).rotateY(Math.PI / 2), steel);
      return { object: g, edge: [0.12, 0.62], offhand: -0.1 };
    }
    case "axe":
    case "greataxe": {
      const top = kind === "greataxe" ? 1.15 : 0.6;
      add(g, shaft(kind === "greataxe" ? -0.45 : -0.12, top, 0.022), wood);
      const size = kind === "greataxe" ? 1.5 : 1;
      const head = new THREE.Shape();
      head.moveTo(0, 0.04 * size);
      head.lineTo(0.2 * size, 0.13 * size);
      head.quadraticCurveTo(0.25 * size, 0, 0.2 * size, -0.15 * size);
      head.lineTo(0, -0.04 * size);
      add(g, new THREE.ExtrudeGeometry(head, { depth: 0.014, bevelEnabled: false }).translate(0, 0, -0.007).rotateY(-Math.PI / 2).translate(0, top - 0.1, 0), steel);
      return { object: g, edge: [top - 0.3, top + 0.05], offhand: -0.4 };
    }
    case "club": {
      if (/macuahuitl/.test(n)) {
        // Flat wooden paddle edged with obsidian.
        add(g, shaft(-0.1, 0.2, 0.022), wood);
        add(g, new THREE.BoxGeometry(0.03, 0.6, 0.1).translate(0, 0.5, 0), wood);
        add(g, new THREE.BoxGeometry(0.012, 0.56, 0.15).translate(0, 0.5, 0), dark);
        return { object: g, edge: [0.2, 0.8], offhand: -0.1 };
      }
      add(g, shaft(-0.12, 0.6, 0.02), wood);
      if (/mace|morning|hammer/.test(n)) add(g, new THREE.DodecahedronGeometry(0.075).translate(0, 0.64, 0), steel);
      else add(g, new THREE.SphereGeometry(0.075, 10, 8).translate(0, 0.64, 0), wood);
      return { object: g, edge: [0.45, 0.72], offhand: -0.1 };
    }
    case "spear":
    case "javelin": {
      const thin = kind === "javelin";
      add(g, shaft(thin ? -0.6 : -0.85, thin ? 0.75 : 1.25, thin ? 0.014 : 0.02), wood);
      add(g, leaf(thin ? 0.75 : 1.25, thin ? 0.95 : 1.6, thin ? 0.035 : 0.07), steel);
      return { object: g, edge: thin ? [0.7, 0.95] : [1.2, 1.6], offhand: 0.55 };
    }
    case "shortspear": {
      add(g, shaft(-0.35, 0.5, 0.02), wood);
      add(g, leaf(0.5, 0.95, 0.09), steel);
      return { object: g, edge: [0.5, 0.95], offhand: -0.25 };
    }
    case "polearm": {
      add(g, shaft(-0.75, 1.15, 0.022), wood);
      add(g, leaf(1.15, 1.5, 0.05), steel);
      add(g, new THREE.BoxGeometry(0.014, 0.2, 0.2).translate(0, 1.08, 0.1), steel);
      add(g, new THREE.ConeGeometry(0.03, 0.14, 4).rotateX(-Math.PI / 2).translate(0, 1.08, -0.09), steel);
      return { object: g, edge: [0.95, 1.5], offhand: 0.6 };
    }
    case "bow": {
      // Built for the LEFT hand: limbs run along X (which is "up" when that arm points at the target).
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.72, 0.14, 0), new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(0.72, 0.14, 0));
      add(g, new THREE.TubeGeometry(curve, 14, 0.016, 5), wood);
      add(g, new THREE.CylinderGeometry(0.003, 0.003, 1.44, 3).rotateZ(Math.PI / 2).translate(0, 0.14, 0), leather);
      return { object: g, edge: [0, 0], offhand: 0 };
    }
    default: {
      // Straight double-edged sword.
      add(g, shaft(-0.16, 0.05, 0.018), leather);
      add(g, new THREE.SphereGeometry(0.032, 8, 6).translate(0, -0.17, 0), steel);
      add(g, new THREE.BoxGeometry(0.03, 0.03, 0.24).translate(0, 0.06, 0), steel);
      add(g, new THREE.BoxGeometry(0.01, 0.72, 0.05).translate(0, 0.43, 0), steel);
      add(g, leaf(0.79, 0.93, 0.05).rotateY(Math.PI / 2), steel);
      return { object: g, edge: [0.15, 0.93], offhand: -0.13 };
    }
  }
}

/** An arrow or thrown spear in flight, pointing along +Z. */
export function buildMissile(kind: WeaponKind): THREE.Group {
  const g = new THREE.Group();
  if (kind === "bow") {
    add(g, new THREE.CylinderGeometry(0.008, 0.008, 0.8, 4).rotateX(Math.PI / 2), wood);
    add(g, new THREE.ConeGeometry(0.02, 0.07, 4).rotateX(Math.PI / 2).translate(0, 0, 0.43), steel);
    add(g, new THREE.BoxGeometry(0.06, 0.002, 0.12).translate(0, 0, -0.34), new THREE.MeshLambertMaterial({ color: "#e8e0c8" }));
  } else {
    const w = buildWeapon("javelin", "").object;
    w.rotation.x = Math.PI / 2;
    g.add(w);
  }
  return g;
}

/** A shield with its face towards +Z and its centre at the origin. */
/**
 * How big each shield is for collision purposes, in its own frame: half its width, half its height,
 * and how far its face sits in front of the strap (metres). `round` says whether it is an oval or a rectangle.
 */
export const SHIELD_SIZE: Record<Exclude<Shield, "none">, { hw: number; hh: number; front: number; round: boolean }> = {
  round: { hw: 0.42, hh: 0.42, front: 0.11, round: true },
  tower: { hw: 0.31, hh: 0.53, front: 0.05, round: false },
  kite: { hw: 0.28, hh: 0.52, front: 0.04, round: true },
  oval: { hw: 0.28, hh: 0.58, front: 0.02, round: true },
};

export function buildShield(kind: Shield, color: string, trim: string): THREE.Group {
  const g = new THREE.Group();
  const face = new THREE.MeshPhongMaterial({ color, specular: "#554433", shininess: 25, side: THREE.DoubleSide });
  const rim = new THREE.MeshPhongMaterial({ color: trim, specular: "#fff2c0", shininess: 60 });
  if (kind === "round") {
    add(g, new THREE.SphereGeometry(0.62, 20, 6, 0, Math.PI * 2, 0, 0.72).rotateX(Math.PI / 2).translate(0, 0, -0.47), face);
    add(g, new THREE.TorusGeometry(0.41, 0.02, 6, 24), rim);
    add(g, new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0, 0.13), rim);
  } else if (kind === "tower") {
    // Tall curved rectangle.
    add(g, new THREE.CylinderGeometry(0.45, 0.45, 1.05, 12, 1, true, -0.75, 1.5).translate(0, 0, -0.4), new THREE.MeshPhongMaterial({ color, side: THREE.DoubleSide, specular: "#443322", shininess: 20 }));
    add(g, new THREE.SphereGeometry(0.09, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0, 0.05), rim);
    add(g, new THREE.BoxGeometry(0.5, 0.03, 0.02).translate(0, 0.5, 0.02), rim);
    add(g, new THREE.BoxGeometry(0.5, 0.03, 0.02).translate(0, -0.5, 0.02), rim);
  } else if (kind === "kite") {
    const s = new THREE.Shape();
    s.moveTo(-0.3, 0.4);
    s.quadraticCurveTo(0, 0.52, 0.3, 0.4);
    s.quadraticCurveTo(0.3, -0.2, 0, -0.6);
    s.quadraticCurveTo(-0.3, -0.2, -0.3, 0.4);
    add(g, new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), face);
    add(g, new THREE.BoxGeometry(0.06, 0.9, 0.01).translate(0, -0.05, 0.035), rim);
    add(g, new THREE.BoxGeometry(0.5, 0.06, 0.01).translate(0, 0.15, 0.035), rim);
  } else if (kind === "oval") {
    // Cowhide: pale with dark blotches and a central stick.
    add(g, new THREE.CylinderGeometry(0.5, 0.5, 0.02, 20).rotateX(Math.PI / 2).scale(0.55, 1.15, 1), face);
    const blotch = new THREE.MeshLambertMaterial({ color: "#2a1c14" });
    for (const [x, y, r] of [[-0.1, 0.25, 0.09], [0.12, -0.05, 0.11], [-0.08, -0.3, 0.07], [0.1, 0.33, 0.05]]) {
      add(g, new THREE.CylinderGeometry(r, r, 0.004, 10).rotateX(Math.PI / 2).translate(x, y, 0.013), blotch);
    }
    add(g, shaft(-0.7, 0.75, 0.012), wood).position.z = 0.02;
  }
  return g;
}
