/** The painted surroundings: a far view with the sky all round, and a ring of nearer trees in front of it. */
import * as THREE from "three";
import { picture } from "./load";
import type { Place } from "./places";

/** The far picture runs from 10 degrees below the horizon to 80 above it, the near one from -8 to 42. */
export const FAR = { low: -10, high: 80 };
const NEAR = { low: -8, high: 42 };
/** Height the pictures were painted from, and how far away the near ring stands (metres). */
export const EYE = 1.6;
export const RING = 26.5;

/** A sheet wrapped all the way round. `at` says where a point goes, given its compass angle and its tilt in degrees. */
function wrapped(tilts: number[], range: { low: number; high: number }, at: (turn: number, tilt: number) => [number, number, number]): THREE.BufferGeometry {
  const cols = 96, pos: number[] = [], uv: number[] = [], index: number[] = [];
  tilts.forEach((tilt, r) => {
    for (let c = 0; c <= cols; c++) {
      pos.push(...at((c / cols - 0.5) * Math.PI * 2, tilt));
      uv.push(c / cols, Math.min(1, Math.max(0, (tilt - range.low) / (range.high - range.low))));
      const i = r * (cols + 1) + c;
      if (r && c < cols) index.push(i, i + 1, i - cols - 1, i + 1, i - cols, i - cols - 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
const RAD = Math.PI / 180;

export function buildDome(place: Place, radius: number): THREE.Mesh {
  const tilts = [-90, -40, -10];
  for (let t = -6; t < 80; t += 4) tilts.push(t);
  tilts.push(80, 85, 90);
  const geo = wrapped(tilts, FAR, (turn, tilt) => [Math.sin(turn) * Math.cos(tilt * RAD) * radius, Math.sin(tilt * RAD) * radius, -Math.cos(turn) * Math.cos(tilt * RAD) * radius]);
  const mat = new THREE.MeshBasicMaterial({ map: picture(`${place.id}-far`), side: THREE.DoubleSide, fog: false, depthWrite: false });
  // A trace of grain hides the faint steps between shades that picture files leave in a smooth sky.
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", "gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.011;");
  };
  const dome = new THREE.Mesh(geo, mat);
  dome.name = "sky";
  dome.renderOrder = 5; // after the solid things, so only the part that shows is drawn
  dome.frustumCulled = false;
  return dome;
}

/** `scale` makes the place bigger for fights that start far apart. */
export function buildBackdrop(place: Place, scale: number) {
  const object = new THREE.Group(), dome = buildDome(place, place.wall ? place.wall * scale : 400);
  dome.position.y = EYE * scale;
  object.add(dome);
  const tilts = Array.from({ length: 26 }, (_, i) => NEAR.low + (i / 25) * (NEAR.high - NEAR.low));
  const ring = place.bare ? null : new THREE.Mesh(
    wrapped(tilts, NEAR, (turn, tilt) => [Math.sin(turn) * RING * scale, (EYE + Math.tan(tilt * RAD) * RING) * scale, -Math.cos(turn) * RING * scale]),
    new THREE.MeshBasicMaterial({ map: picture(`${place.id}-near`), side: THREE.DoubleSide, forceSinglePass: true, fog: false, transparent: true, depthWrite: false }),
  );
  if (ring) {
    ring.name = "sky";
    ring.renderOrder = -5; // before smoke and mist
    object.add(ring);
  }
  return {
    object,
    update(camera: THREE.Vector3) {
      if (!place.wall) dome.position.copy(camera);
    },
  };
}
