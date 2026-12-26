/**
 * Sends everything a fight will ever show to the graphics card once, before the curtain goes up: every man, every weapon he
 * may draw, every arrow, flash and trail. Otherwise the card has to prepare each of them the first time it is seen, and the
 * picture stands still for a moment in the middle of the fight.
 */
import * as THREE from "three";

/** `spare` are things that are not in the scene yet (the weapons that nobody holds at the start). */
export function warmUp(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, spare: THREE.Object3D[]) {
  const hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = [], empty: THREE.BufferGeometry[] = [];
  scene.add(...spare);
  scene.traverse((o) => {
    if (o instanceof THREE.Light) return;
    if (!o.visible) hidden.push(o);
    if (o.frustumCulled) culled.push(o);
    if (o instanceof THREE.Points && !o.geometry.drawRange.count) empty.push(o.geometry); // (no dust in the air yet)
    o.visible = true;
    o.frustumCulled = false;
  });
  for (const g of empty) g.setDrawRange(0, 1);
  renderer.render(scene, camera);
  for (const g of empty) g.setDrawRange(0, 0);
  for (const o of hidden) o.visible = false;
  for (const o of culled) o.frustumCulled = true;
  scene.remove(...spare);
}
