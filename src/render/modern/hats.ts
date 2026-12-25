/** What the men of each army wear on their heads. Every shape sits on the origin, facing +z. */
import * as THREE from "three";
import type { Company } from "../../data/companies";

type Hat = Company["look"]["hat"];
const dome = (r: number, down = 0.55, high = 0.9) => new THREE.SphereGeometry(r, 9, 5, 0, Math.PI * 2, 0, Math.PI * down).scale(1, high, 1.12);
const disc = (top: number, bottom: number, h: number, y: number) => new THREE.CylinderGeometry(top, bottom, h, 11).scale(1, 1, 1.15).translate(0, y, 0);
const slab = (w: number, h: number, d: number, x: number, y: number, z: number, tilt = 0) => new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z);

const HATS: Record<Hat, () => THREE.BufferGeometry[]> = {
  /** The American and Soviet steel pot. */
  round: () => [dome(0.175), disc(0.17, 0.185, 0.025, -0.02)],
  /** The German helmet with its low brim. */
  flared: () => [dome(0.165, 0.55, 0.95), disc(0.17, 0.215, 0.075, -0.02)],
  /** The British soup plate. */
  brodie: () => [dome(0.17, 0.5, 0.75), disc(0.17, 0.27, 0.035, 0.005)],
  /** The French helmet: a small brim and a comb along the top. */
  crest: () => [dome(0.165), disc(0.165, 0.215, 0.03, -0.01), slab(0.035, 0.07, 0.27, 0, 0.155, -0.01)],
  /** A small helmet or cap with a cloth hanging down over the neck. */
  neckflap: () => [dome(0.165), disc(0.165, 0.18, 0.025, -0.02), slab(0.24, 0.19, 0.02, 0, -0.1, -0.17, 0.18)],
  /** A modern helmet that comes down over the ears. */
  modern: () => [dome(0.185, 0.62, 0.92), slab(0.24, 0.02, 0.06, 0, 0.0, 0.185), slab(0.06, 0.05, 0.03, 0, 0.07, 0.205)],
  /** A soft cap with a peak. */
  cap: () => [disc(0.15, 0.14, 0.1, 0.045), slab(0.2, 0.015, 0.11, 0, 0.0, 0.18, 0.15)],
  /** The sun helmet of the North Vietnamese army. */
  pith: () => [dome(0.165, 0.5, 0.95), disc(0.17, 0.265, 0.07, -0.01)],
  /** The rolled wool hat of the Afghan mountains. */
  pakol: () => [disc(0.165, 0.165, 0.055, 0.025), disc(0.14, 0.15, 0.03, 0.065)],
  /** A scarf wound around head and neck. */
  scarf: () => [dome(0.15, 0.6, 1), disc(0.15, 0.17, 0.09, -0.19), slab(0.11, 0.24, 0.03, 0.06, -0.26, -0.15)],
};
export const hatShape = (hat: Hat): THREE.BufferGeometry[] => HATS[hat]();
