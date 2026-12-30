/**
 * A small readout of how smoothly a fight is being drawn on this computer. Press F2 during a replay to show or hide it.
 * F4 runs a test: it switches parts of the picture off in turn for a few seconds each (see speedTest.ts) and lists how fast
 * the fight ran without each, which shows what this computer finds hard. Nothing here changes how a fight comes out.
 */
import type * as THREE from "three";
import { Camera } from "three";
import { ChipClock } from "./chipClock";
import { SpeedTest } from "./speedTest";
import { getDetail } from "../render/detail";
import { restarts } from "../render/restore";

// ── Knobs ──
/** The numbers are worked out over this many seconds, and written this often. */
const OVER = 2;
/** A picture that took longer than this (milliseconds) counts as a stutter. */
const STUTTER = 34;

let box: HTMLElement | null = null, shown = false, card = "", test: SpeedTest | null = null, wanted = false;
/** When each of the latest pictures came (milliseconds), how long the program worked on each, and how much of that was handing it to the graphics card. */
const came: number[] = [], worked: number[] = [], drew: number[] = [];
let wrote = 0, drawing = 0, results = "";
/** The renderer whose drawing is being timed, and what it was last asked to draw. */
let chip: ChipClock | null = null, bare: ((o: THREE.Object3D) => void) | null = null;
let timed: THREE.WebGLRenderer | null = null, world: THREE.Object3D | null = null;

window.addEventListener("keydown", (e) => {
  if (e.code !== "F2" && e.code !== "F4") return;
  e.preventDefault();
  if (e.code === "F4") wanted = shown = true;
  else shown = !shown;
  if (!box) {
    box = document.createElement("pre");
    box.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:8px 10px;background:rgba(0,0,0,.85);color:#9f9;font:12px/1.45 monospace;pointer-events:none;white-space:pre";
    document.body.append(box);
  }
  box.style.display = shown ? "block" : "none";
});

/** The name of the graphics card, as far as the browser will say. */
function cardName(renderer: THREE.WebGLRenderer): string {
  const gl = renderer.getContext(), more = gl.getExtension("WEBGL_debug_renderer_info");
  return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/** From now on, note how long this renderer takes over each picture and what it draws. */
function time(renderer: THREE.WebGLRenderer) {
  timed = renderer;
  chip = new ChipClock(renderer);
  const draw = renderer.render.bind(renderer);
  const eye = new Camera();
  bare = (o) => draw(o, eye);
  renderer.render = (scene, camera) => {
    const from = performance.now();
    chip?.start();
    if (test) test.draw(() => draw(scene, camera));
    else draw(scene, camera);
    chip?.stop();
    drawing += performance.now() - from;
    world = scene;
  };
}

/** While the F4 test runs the fight stands still, so that every step is measured on the same picture. */
export const holdsStill = () => test !== null;

const mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / Math.max(1, all.length);

/**
 * Call once for every picture, after it has been drawn. `now` is the moment the browser gave for this picture and `began`
 * is `performance.now()` from before the fight was moved on and drawn.
 */
export function speedCard(now: number, began: number, renderer: THREE.WebGLRenderer) {
  if (!shown || !box) return;
  if (timed !== renderer) time(renderer);
  came.push(now);
  worked.push(performance.now() - began);
  drew.push(drawing);
  drawing = 0;
  while (came.length > 2 && now - came[0] > OVER * 1000) came.shift(), worked.shift(), drew.shift();
  if (wanted && world) {
    test ??= new SpeedTest(renderer, world, (o) => bare?.(o));
    wanted = false;
  }
  if (test) {
    results = test.picture(now, worked[worked.length - 1], drew[drew.length - 1], chip!);
    if (test.done) test = null;
  }
  if (now - wrote < 500 || came.length < 3) return;
  wrote = now;
  const gaps = came.slice(1).map((t, i) => t - came[i]).sort((a, b) => a - b), n = gaps.length;
  const { calls, triangles } = renderer.info.render, canvas = renderer.domElement;
  card ||= cardName(renderer);
  box.textContent = [
    `pictures a second   ${(1000 / ((came[n] - came[0]) / n)).toFixed(0)}   (F2 hides this, F4 runs the test)`,
    `usual / slowest     ${gaps[n >> 1].toFixed(1)} / ${gaps[n - 1].toFixed(1)} ms`,
    `stutters in ${OVER} s     ${gaps.filter((g) => g > STUTTER).length}`,
    `program's own work  ${mean(worked).toFixed(1)} ms a picture, of which drawing ${mean(drew).toFixed(1)}`,
    `graphics chip       ${chip?.say() ?? ""} ms a picture`,
    `drawing commands    ${calls}`,
    `triangles           ${Math.round(triangles / 1000)} thousand`,
    `picture size        ${canvas.width} x ${canvas.height}  (sharpness ${renderer.getPixelRatio().toFixed(2)}, screen ${window.devicePixelRatio.toFixed(2)})`,
    `card restarts       ${restarts()}  (times Windows took the graphics card away)`,
    `men drawn           ${canvas.dataset.plain ? "plainly" : "in full"}  (Detail: ${getDetail()})`,
    `graphics card       ${card}`,
    results,
  ].filter(Boolean).join("\n");
}
