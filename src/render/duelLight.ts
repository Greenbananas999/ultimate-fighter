/**
 * What armour reflects. Real metal has no colour of its own, it mirrors its surroundings, so this
 * paints a rough picture of the arena (sky, ground, sun and torches) for steel and bronze to reflect.
 */
import * as THREE from "three";
import type { Mood } from "./duelArena";

export function surroundings(renderer: THREE.WebGLRenderer, scene: THREE.Scene, mood: Mood) {
  const room = new THREE.Scene();
  const geo = new THREE.SphereGeometry(50, 32, 24), p = geo.attributes.position, col = new Float32Array(p.count * 3);
  const low = new THREE.Color(mood.horizon), high = new THREE.Color(mood.skyTop).lerp(low, 0.25), ground = new THREE.Color(mood.ground).multiplyScalar(0.45), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 50;
    if (y >= 0) c.copy(low).lerp(high, Math.min(1, y * 2) ** 0.7);
    else c.copy(low).lerp(ground, Math.min(1, -y * 9));
    c.multiplyScalar(mood.fill * 1.1).toArray(col, i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  room.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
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
  geo.dispose();
}
