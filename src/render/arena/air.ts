/** What hangs in the air: glowing embers or dust, falling snow, and banks of low mist. */
import * as THREE from "three";
import { softDot } from "./fire";
import { noise } from "./noise";
import type { Place } from "./places";
import type { Blow } from "./plants";

/** Specks that drift in a box and come back in on the other side; all the moving happens on the graphics card. */
function specks(count: number, box: [number, number, number], rand: () => number, blow: Blow, middle: { value: THREE.Vector2 }, o: { color: string; size: [number, number]; drift: [number, number, number]; wander: number; opacity: number; add: boolean }) {
  const pos = new Float32Array(count * 3), own = new Float32Array(count * 2), geo = new THREE.BufferGeometry();
  for (let i = 0; i < count; i++) {
    pos.set([rand() * box[0], rand() * box[1], rand() * box[2]], i * 3);
    own.set([rand(), o.size[0] + (o.size[1] - o.size[0]) * rand() ** 2], i * 2);
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("own", new THREE.BufferAttribute(own, 2));
  const tall = { value: 1000 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: blow.time, box: { value: new THREE.Vector3(...box) }, drift: { value: new THREE.Vector3(...o.drift) }, color: { value: new THREE.Color(o.color) }, dot: { value: softDot() }, tall, middle },
    transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: /* glsl */ `
      attribute vec2 own; uniform float time, tall; uniform vec3 box, drift; uniform vec2 middle; varying float vFade;
      void main() {
        vec3 p = position + drift * time * (0.6 + own.x * 0.8);
        p += vec3(sin(time * (0.5 + own.x) + own.x * 40.0), 0.0, cos(time * (0.4 + own.x * 0.8) + own.x * 90.0)) * ${o.wander.toFixed(2)};
        p.xz -= middle;
        p = mod(p, box) - vec3(box.x * 0.5, 0.0, box.z * 0.5);
        vec4 mv = viewMatrix * vec4(p.x + middle.x, p.y, p.z + middle.y, 1.0);
        // Fade out near the edges of the box and right in front of the lens.
        vFade = smoothstep(box.x * 0.5, box.x * 0.4, max(abs(p.x), abs(p.z))) * smoothstep(0.6, 1.8, -mv.z) * smoothstep(box.y, box.y * 0.8, p.y);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, own.y * tall / max(0.1, -mv.z));
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D dot; uniform vec3 color; varying float vFade;
      void main() {
        gl_FragColor = vec4(color, texture2D(dot, gl_PointCoord).a * vFade * ${o.opacity.toFixed(2)});
        #include <colorspace_fragment>
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 3;
  // Specks are sized in metres, so they need to know how tall the screen is.
  points.onBeforeRender = (renderer, _s, camera) => {
    tall.value = renderer.domElement.height * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5] * 0.5;
  };
  return points;
}

/** A ragged, see-through bank of mist. */
function mistPicture(): THREE.CanvasTexture {
  const w = 256, h = 64, c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!, img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x / (w - 1)) * 2 - 1, v = (y / (h - 1)) * 2 - 1, fade = Math.max(0, 1 - u * u) ** 1.5 * Math.max(0, 1 - v * v) ** 1.5;
    img.data.set([255, 255, 255, 255 * fade * Math.max(0, Math.min(1, noise(x / 230, y / 110) * 1.5 - 0.2))], (y * w + x) * 4);
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

export function buildAir(place: Place, scale: number, rand: () => number, blow: Blow) {
  const object = new THREE.Group(), middle = { value: new THREE.Vector2() };
  if (place.mood.torches) object.add(specks(120, [24, 6, 24], rand, blow, middle, { color: "#ff9a45", size: [0.02, 0.055], drift: [0.25, 0.55, 0.15], wander: 0.5, opacity: 0.9, add: true }));
  else object.add(specks(260, [24, 6, 24], rand, blow, middle, { color: "#fff3d6", size: [0.015, 0.04], drift: [0.12, 0.04, 0.08], wander: 0.6, opacity: 0.55, add: true }));
  if (place.snow) object.add(specks(place.snow, [30, 9, 30], rand, blow, middle, { color: "#f1f5fb", size: [0.03, 0.085], drift: [0.9, -1.15, 0.5], wander: 0.35, opacity: 1, add: false }));

  if (place.ash) object.add(specks(place.ash, [30, 9, 30], rand, blow, middle, { color: "#8f8782", size: [0.03, 0.08], drift: [0.35, -0.42, 0.2], wander: 0.6, opacity: 0.85, add: false }));

  const [banks, strength, color] = place.mist, sheets: { sprite: THREE.Sprite; turn: number; far: number; speed: number; phase: number }[] = [];
  if (banks) {
    const map = mistPicture();
    for (let i = 0; i < banks; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, fog: false }));
      sprite.scale.set((13 + rand() * 9) * scale, 2.2 + rand() * 1.6, 1);
      sprite.renderOrder = -4;
      object.add(sprite);
      sheets.push({ sprite, turn: ((i + rand() * 0.6) / banks) * Math.PI * 2, far: (12 + rand() * 11) * scale, speed: 0.006 + rand() * 0.01, phase: rand() * 6 });
    }
  }
  return {
    object,
    /** `at` is the middle of the box the specks and the snow are in. */
    update(time: number, at: THREE.Vector3) {
      middle.value.set(at.x, at.z);
      for (const m of sheets) {
        const a = m.turn + time * m.speed;
        m.sprite.position.set(Math.sin(a) * m.far, 0.75 + Math.sin(time * 0.1 + m.phase) * 0.15, Math.cos(a) * m.far);
        m.sprite.material.opacity = strength * (0.75 + 0.25 * Math.sin(time * 0.17 + m.phase * 2));
      }
    },
  };
}
