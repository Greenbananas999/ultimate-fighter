/** The ground: real photographs of earth, leaves or snow, worn down in the middle, melting into the painted view further out. */
import * as THREE from "three";
import { picture } from "./load";
import { noise } from "./noise";
import type { Place } from "./places";
import { EYE, FAR } from "./sky";

/** Where the real ground starts and finishes melting into the painted ground (metres from the middle). */
const MELT = [17, 25.5];

/** How high the ground is at a spot. Dead flat where they fight, gently uneven outside. (In towns it is flat throughout: pass `Infinity` as the scale.) */
export function heightAt(x: number, z: number, scale: number): number {
  const r = Math.hypot(x, z) / scale, ease = (a: number, b: number) => {
    const t = Math.min(1, Math.max(0, (r - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // The strip along which fighters walk in from far away stays flat too.
  const lane = Math.min(1, Math.max(0, (Math.abs(z) - 3) / 4));
  return (noise(x * 0.045, z * 0.045) - 0.42) * 0.75 * ease(8, 13) * (1 - ease(19, 24)) * lane;
}

export function buildGround(place: Place, scale: number, shade: THREE.Texture, shadeSize: number, noiseMap: THREE.Texture): { mesh: THREE.Mesh; men: THREE.Vector4[] } {
  const edge = place.wall ? place.wall * 1.02 : 34;
  const rings = [0, 1.5, 3, 5, 7, 9, 10.5, 12, 13.5, 15, 16.5, 18, 19.5, 21, 22.5, 24, 27, 30, 34, 40, 48, 61].filter((r) => r < edge).concat(edge).map((r) => r * scale);
  const cols = 96, bumps = place.town ? Infinity : scale, pos: number[] = [], turn: number[] = [], index: number[] = [];
  rings.forEach((r, i) => {
    for (let c = 0; c <= cols; c++) {
      const a = (c / cols - 0.5) * Math.PI * 2, x = Math.sin(a) * r, z = -Math.cos(a) * r, k = i * (cols + 1) + c;
      pos.push(x, heightAt(x, z, bumps), z);
      turn.push(c / cols);
      if (i && c < cols) index.push(k, k - cols - 1, k + 1, k + 1, k - cols - 1, k - cols);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("turn", new THREE.Float32BufferAttribute(turn, 1));
  g.setIndex(index);
  g.computeVertexNormals();

  // Where the fighters stand (two to a vector, ten at most), for the soft dark patch at their feet.
  const men = Array.from({ length: 5 }, () => new THREE.Vector4(99, 99, 99, 99));
  const [outer, inner] = place.ground;
  const mat = new THREE.MeshLambertMaterial({ fog: false });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      outer: { value: picture(outer) }, outerN: { value: picture(`${outer}-n`) }, inner: { value: picture(inner) }, innerN: { value: picture(`${inner}-n`) },
      painted: { value: picture(`${place.id}-far`) }, noiseMap: { value: noiseMap }, shadeMap: { value: shade }, shadeSize: { value: shadeSize },
      tile: { value: new THREE.Vector2(...place.tile) }, tintA: { value: new THREE.Vector3(...place.tint[0]) }, tintB: { value: new THREE.Vector3(...place.tint[1]) }, worn: { value: place.worn }, lane: { value: place.town ? 1 : 0 },
      melt: { value: new THREE.Vector2(MELT[0], MELT[1]).multiplyScalar(scale) }, eye: { value: EYE * scale }, men: { value: men }, sun: { value: new THREE.Vector2(...place.sun) },
    });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float turn; varying float vTurn; varying vec3 vSpot;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTurn = turn; vSpot = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", /* glsl */ `#include <common>
        uniform sampler2D outer, outerN, inner, innerN, painted, noiseMap, shadeMap;
        uniform vec2 tile, melt, sun; uniform vec4 men[5]; uniform vec3 tintA, tintB; uniform float worn, lane, shadeSize, eye;
        varying float vTurn; varying vec3 vSpot;
        vec3 lean;
        vec3 bumps(sampler2D pic, vec2 at) { vec3 n = texture2D(pic, at).xyz * 2.0 - 1.0; return vec3(n.x, n.z, n.y); }`)
      .replace("#include <map_fragment>", /* glsl */ `
        vec3 big = texture2D(noiseMap, vSpot.xz * 0.023).rgb, mid = texture2D(noiseMap, vSpot.xz * 0.11 + 0.4).rgb;
        float patchy = smoothstep(0.38, 0.62, big.g * 0.7 + mid.r * 0.3), far = length(vSpot.xz);
        float painting = smoothstep(melt.x, melt.y, far + (mid.r - 0.5) * 7.0);
        // Worn in the middle. In a town it is the street that is worn, all the way along.
        float trampled = 1.0 - smoothstep(-2.4, 2.4, mix(far + (big.r - 0.5) * 7.0 + (mid.b - 0.5) * 7.0 - worn, (abs(vSpot.z) + (mid.b - 0.5) * 2.4 - worn) * 5.0, lane));
        vec2 a = vSpot.xz / tile.x, b = vSpot.xz / tile.y + 0.21;
        // The outer picture is laid twice, the second time turned and at another size, in soft patches: hides the repeat.
        vec3 around = mix(texture2D(outer, a).rgb, texture2D(outer, vec2(-a.y, a.x) * 0.73 + 0.37).rgb, patchy) * tintA * (0.78 + 0.44 * big.b);
        vec3 middle = texture2D(inner, b).rgb * tintB * (0.82 + 0.36 * mid.g);
        diffuseColor.rgb = mix(around, middle, trampled);
        lean = mix(bumps(outerN, a), bumps(innerN, b), trampled);`)
      .replace("#include <normal_fragment_maps>", "normal = normalize(normal + (viewMatrix * vec4(lean.x, 0.0, lean.z, 0.0)).xyz * 1.1);")
      .replace("#include <lights_fragment_end>", /* glsl */ `#include <lights_fragment_end>
        // Soft shadows of the stones, worked out once when the place is built.
        float shade = texture2D(shadeMap, vec2(vSpot.x, -vSpot.z) / shadeSize + 0.5, 2.0).r;
        float under = 1.0;
        for (int i = 0; i < 5; i++) {
          // (Two men at once. A soft bell shape, without the costly exp().)
          vec4 off = vSpot.xzxz - men[i], sq = off * off;
          vec2 bell = max(1.0 - vec2(sq.x + sq.y, sq.z + sq.w) * 0.75, 0.0);
          bell *= bell * bell;
          under -= 0.5 * dot(bell, bell);
        }
        under = max(under, 0.3);
        reflectedLight.directDiffuse *= mix(0.25, 1.0, shade) * sun.x * under;
        reflectedLight.indirectDiffuse *= mix(0.7, 1.0, shade) * sun.y * under;`)
      .replace("#include <opaque_fragment>", /* glsl */ `#include <opaque_fragment>
        // Further out, show the painted ground instead, laid flat where it was painted from.
        // (Not looked up where it doesn't show, which is most of the ground. It is always seen about as large as it is, so its finest version will do.)
        if (painting > 0.0) {
          float down = degrees(atan(eye, max(far, 0.1)));
          vec3 view = textureLod(painted, vec2(vTurn, (-down - ${FAR.low.toFixed(1)}) / ${(FAR.high - FAR.low).toFixed(1)}), 0.0).rgb;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, view, painting);
        }`);
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = "ground";
  mesh.receiveShadow = true;
  mesh.renderOrder = 4; // after the men and the stones, so that only the part that shows is worked out: it is the dearest thing in the picture
  return { mesh, men };
}

/**
 * The soft shadow picture: squash everything that stands about flat onto the ground, away from the light,
 * and look at it from above. White is lit, black is shadow. `target`: paint it again on the one from last time.
 */
export function bakeShade(renderer: THREE.WebGLRenderer, standing: THREE.Object3D, toLight: THREE.Vector3, size: number, target = new THREE.WebGLRenderTarget(2048, 2048, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false })): THREE.WebGLRenderTarget {
  const flat = new THREE.Scene(), squash = new THREE.Group(), above = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0, 20);
  above.position.y = 10;
  above.up.set(0, 0, -1);
  above.lookAt(0, 0, 0);
  // Long evening shadows are kept to a length that still looks tidy.
  const slope = Math.max(toLight.y / Math.hypot(toLight.x, toLight.z), 0.4), side = Math.hypot(toLight.x, toLight.z);
  squash.matrixAutoUpdate = false;
  squash.matrix.set(1, -toLight.x / side / slope, 0, 0, 0, 0.0001, 0, 0, 0, -toLight.z / side / slope, 1, 0, 0, 0, 0, 1);
  const home = standing.parent;
  squash.add(standing);
  flat.add(squash);
  flat.background = new THREE.Color("#ffffff");
  flat.overrideMaterial = new THREE.MeshBasicMaterial({ color: "#000000", side: THREE.DoubleSide });
  renderer.setRenderTarget(target);
  renderer.render(flat, above);
  renderer.setRenderTarget(null);
  flat.overrideMaterial.dispose();
  squash.remove(standing);
  home?.add(standing);
  return target;
}
