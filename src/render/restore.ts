/**
 * Windows sometimes takes the graphics card away from a page for a moment (it was busy too long, or the laptop went to sleep)
 * and gives it back empty. The library then sends its own things again, but not what was painted on the card itself or thrown
 * away here to save memory. Without this the men turned black and the ground dark.
 */
import type * as THREE from "three";

let count = 0;
/** How often that has happened since the page was opened (for the speed readout). */
export const restarts = () => count;

/** `again` puts back everything that was lost. */
export function onRestore(renderer: THREE.WebGLRenderer, again: () => void) {
  // (The library listens too, and was first.)
  renderer.domElement.addEventListener("webglcontextrestored", () => {
    count++;
    again();
  });
}
