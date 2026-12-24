/**
 * What armour reflects. Real metal has no colour of its own, it mirrors its surroundings, so this
 * takes the painted view all round the arena, plus the sun and the torches, for steel and bronze to reflect.
 */
import * as THREE from "three";
import type { Place } from "./arena/places";
import { buildDome } from "./arena/sky";

export function surroundings(renderer: THREE.WebGLRenderer, scene: THREE.Scene, place: Place) {
  const room = new THREE.Scene(), mood = place.mood, dome = buildDome(place, 50), ground = new THREE.Mesh(new THREE.CircleGeometry(49, 24).rotateX(-Math.PI / 2).translate(0, -4, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(mood.ground).multiplyScalar(0.45 * mood.fill) }));
  (dome.material as THREE.MeshBasicMaterial).color.setScalar(place.reflect);
  room.add(dome, ground);
  // Bright patches: the sun, the cool light behind, and the torches.
  const glow = (color: string, power: number, at: [number, number, number], size: number) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }));
    m.position.set(...at);
    room.add(m);
  };
  glow(mood.key, 7, [22, 40 * mood.keyHeight * 1.2, 28], 7);
  glow(mood.rim, 3, [-24, 14, -30], 7);
  if (mood.torches) for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) glow("#ff9a4a", 3.5, [x * 30, 4, z * 30], 3);
  const maker = new THREE.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(room, 0.02).texture;
  maker.dispose();
}
