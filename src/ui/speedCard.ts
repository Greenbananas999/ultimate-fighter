/**
 * A small readout of how smoothly a fight is being drawn on this computer. Press F2 during a replay to show or hide it.
 * It only reads numbers; it changes nothing about the fight or how it is drawn.
 */
import type * as THREE from "three";

// ── Knobs ──
/** The numbers are worked out over this many seconds, and written this often. */
const OVER = 2;
/** A picture that took longer than this (milliseconds) counts as a stutter. */
const STUTTER = 34;

let box: HTMLElement | null = null, shown = false, card = "";
/** When each of the latest pictures came (milliseconds), and how long the program itself worked on each. */
const came: number[] = [], worked: number[] = [];
let wrote = 0;

window.addEventListener("keydown", (e) => {
  if (e.code !== "F2") return;
  e.preventDefault();
  shown = !shown;
  if (!box) {
    box = document.createElement("pre");
    box.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:8px 10px;background:rgba(0,0,0,.78);color:#9f9;font:12px/1.45 monospace;pointer-events:none;white-space:pre";
    document.body.append(box);
  }
  box.style.display = shown ? "block" : "none";
});

/** The name of the graphics card, as far as the browser will say. */
function cardName(renderer: THREE.WebGLRenderer): string {
  const gl = renderer.getContext(), more = gl.getExtension("WEBGL_debug_renderer_info");
  return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/**
 * Call once for every picture, after it has been drawn. `now` is the moment the browser gave for this picture, `began` is
 * `performance.now()` from before the fight was moved on and drawn, and `note` is anything else worth a line.
 */
export function speedCard(now: number, began: number, renderer: THREE.WebGLRenderer, note = "") {
  if (!shown || !box) return;
  came.push(now);
  worked.push(performance.now() - began);
  while (came.length > 2 && now - came[0] > OVER * 1000) came.shift(), worked.shift();
  if (now - wrote < 500 || came.length < 3) return;
  wrote = now;
  const gaps = came.slice(1).map((t, i) => t - came[i]).sort((a, b) => a - b), n = gaps.length;
  const mean = (came[n] - came[0]) / n, work = worked.reduce((a, b) => a + b, 0) / worked.length;
  const { calls, triangles } = renderer.info.render, canvas = renderer.domElement;
  card ||= cardName(renderer);
  box.textContent = [
    `pictures a second   ${(1000 / mean).toFixed(0)}   (F2 hides this)`,
    `usual / slowest     ${gaps[n >> 1].toFixed(1)} / ${gaps[n - 1].toFixed(1)} ms`,
    `stutters in ${OVER} s     ${gaps.filter((g) => g > STUTTER).length}`,
    `program's own work  ${work.toFixed(1)} ms a picture`,
    `drawing commands    ${calls}`,
    `triangles           ${Math.round(triangles / 1000)} thousand`,
    `picture size        ${canvas.width} x ${canvas.height}  (sharpness ${renderer.getPixelRatio().toFixed(2)}, screen ${window.devicePixelRatio.toFixed(2)})`,
    `graphics card       ${card}`,
    note,
  ].filter(Boolean).join("\n");
}
