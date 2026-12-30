/** Grass, ferns and fallen leaves: thousands of small pictures standing (or lying) on the ground, drawn in one go. */
import * as THREE from "three";
import { heightAt } from "./ground";
import { picture } from "./load";
import type { Place } from "./places";

/** The square of the plant picture with the leaf that arches over (fern or banana). */
const ARCHING = 3;

/** Colours of fallen and falling leaves. Petals keep their own colour. */
const LYING = { plants: ["#d9a441", "#b8692c", "#8a4a26", "#c9832f", "#6d4128", "#e0bb55"], lush: ["#ffffff", "#fff4f6", "#f3e2e6"], field: ["#d8cf9a", "#c9b98a", "#b7bd80"] };
const FALLING = { plants: ["#e2b04a", "#c97a33", "#a85a2c", "#e6c766"], lush: ["#ffffff", "#fff0f4"], field: ["#ffffff", "#e8e2b8"] };
/** Petals are smaller than leaves, and not as bright. */
const SMALL = { plants: 1, lush: 0.5, field: 1.25 }, BRIGHT = { plants: 1.3, lush: 0.85, field: 0.8 };

export interface Blow {
  time: { value: number };
}

/** Two or three crossed sheets; the picture is chosen per plant in the shader. */
export function tuft(sheets: number, tall: boolean): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], index: number[] = [], rows = tall ? 3 : 2;
  for (let s = 0; s < sheets; s++) {
    const a = (s / sheets) * Math.PI, c = Math.cos(a) / 2, d = Math.sin(a) / 2;
    for (let r = 0; r < rows; r++) {
      const v = r / (rows - 1), k = pos.length / 3;
      // A lying leaf curls up a little at its edges.
      if (tall) pos.push(-c, v, -d, c, v, d);
      else pos.push(-0.5, 0.05 + v * 0.12, v - 0.5, 0.5, 0.14 - v * 0.08, v - 0.5);
      uv.push(0, v, 1, v);
      if (r) index.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // lit like the ground they grow from
  g.setIndex(index);
  return g;
}

/** One fern frond, arching up and over. */
export function frond(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], normal: number[] = [], index: number[] = [];
  for (let r = 0; r < 5; r++) {
    const v = r / 4, bend = v * 1.5;
    for (const x of [-0.5, 0.5]) pos.push(x * 0.62, Math.sin(bend) * 0.66 - v * v * 0.08, (1 - Math.cos(bend)) * 0.72 + v * 0.22), uv.push(x + 0.5, v), normal.push(0, 1, 0);
    if (r) index.push(r * 2 - 2, r * 2 - 1, r * 2, r * 2 - 1, r * 2 + 1, r * 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** Material for plants. `shade` is the picture of the stones' shadows. */
export function leafy(greenery: string, blow: Blow, sway: number, shade?: THREE.Texture, shadeSize = 1): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ map: picture(greenery), alphaToCoverage: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { time: blow.time, shadeMap: { value: shade ?? null }, shadeSize: { value: shadeSize } });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float cell; uniform float time; varying float vLow; varying vec2 vShade; uniform float shadeSize;")
      .replace("#include <uv_vertex>", "vMapUv = (vec2(mod(cell, 4.0), cell < 3.5 ? 1.0 : 0.0) + mix(vec2(0.01), vec2(0.99), uv)) * vec2(0.25, 0.5);\nvLow = uv.y;")
      .replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        vShade = root.xz / shadeSize + 0.5;
        // Wind: gusts roll across the field, and only the tops of plants move.
        float gust = sin(time * 1.3 + root.x * 0.35 + root.z * 0.2) * 0.6 + sin(time * 3.1 + root.x * 1.7 + root.z * 1.1) * 0.3 + 0.45;
        vec3 push = vec3(0.8, 0.0, 0.6) * gust * uv.y * uv.y * ${sway.toFixed(3)};
        transformed += transpose(mat3(instanceMatrix)) * push / max(0.0001, dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz));`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLow; varying vec2 vShade; uniform sampler2D shadeMap;")
      .replace("#include <alphatest_fragment>", "diffuseColor.a = smoothstep(0.05, 0.5, diffuseColor.a);\nif (diffuseColor.a < 0.1) discard;")
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;")
      .replace("#include <lights_fragment_end>", /* glsl */ `#include <lights_fragment_end>
        ${shade ? "reflectedLight.directDiffuse *= mix(0.25, 1.0, texture2D(shadeMap, vec2(vShade.x, 1.0 - vShade.y), 2.0).r);" : ""}
        // Darker down among the stalks.
        ${sway ? "float deep = mix(0.72, 1.12, smoothstep(0.0, 0.6, vLow)); reflectedLight.directDiffuse *= deep; reflectedLight.indirectDiffuse *= deep;" : ""}`);
  };
  mat.customProgramCacheKey = () => `leafy ${sway} ${!!shade}`;
  return mat;
}

/** Scatter `list` over the ground. */
export function scatter(geo: THREE.BufferGeometry, mat: THREE.Material, list: { matrix: THREE.Matrix4; cell: number; color: THREE.Color }[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((p, i) => {
    mesh.setMatrixAt(i, p.matrix);
    mesh.setColorAt(i, p.color);
  });
  geo.setAttribute("cell", new THREE.InstancedBufferAttribute(Float32Array.from(list, (p) => p.cell), 1));
  mesh.name = "plants";
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** `free` says whether something may stand at a spot (not in the fighters' way, not inside a stone). In a town, `corner` names spots at the foot of a wall, where most of the weeds grow. */
export function buildPlants(place: Place, scale: number, rand: () => number, blow: Blow, shade: THREE.Texture, shadeSize: number, free: (x: number, z: number, from: number) => boolean, corner?: () => [number, number]): THREE.Group {
  const group = new THREE.Group(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
  const land = (x: number, z: number) => heightAt(x, z, place.town ? Infinity : scale);
  const grown = [], ferns = [], kind = place.greenery, green = leafy(kind, blow, 0.11, shade, shadeSize);
  for (const p of place.plants) {
    const color = new THREE.Color(p.color);
    let heart: [number, number] = [0, 0];
    for (let i = 0; i < p.count * scale; i++) {
      // Plants grow in clumps: every few plants pick a new spot, the rest gather round it.
      const loose = i % 7 === 0;
      if (loose) {
        const r = (p.from + (24 - p.from) * Math.sqrt(rand())) * scale, a = rand() * Math.PI * 2;
        heart = corner && rand() < 0.6 ? corner() : [Math.sin(a) * r, Math.cos(a) * r];
      }
      const spread = loose ? 0 : 0.25 + rand() * 1.5, b = rand() * Math.PI * 2, x = heart[0] + Math.sin(b) * spread, z = heart[1] + Math.cos(b) * spread;
      // They thin out towards the trampled middle.
      if (!free(x, z, p.from) || (!place.town && rand() > (Math.hypot(x, z) / scale - p.from) / 4 + 0.12)) continue;
      const h = (p.height[0] + (p.height[1] - p.height[0]) * rand() ** 1.6) * (0.8 + spread * -0.15 + 0.3), w = h * (p.cell === 2 || p.cell === 0 ? 1.5 : 1) * (0.85 + rand() * 0.4);
      const tone = color.clone().multiplyScalar(0.75 + rand() * 0.5);
      if (p.cell === ARCHING) {
        const fronds = 6 + Math.floor(rand() * 4);
        for (let k = 0; k < fronds; k++) {
          const s = h * (0.75 + rand() * 0.5) * 1.3;
          turn.setFromAxisAngle(up, (k / fronds) * Math.PI * 2 + rand() * 0.6);
          ferns.push({ matrix: new THREE.Matrix4().compose(at.set(x, land(x, z) - 0.02, z), turn, size.set(s, s * (0.7 + rand() * 0.6), s)), cell: p.cell, color: tone });
        }
        continue;
      }
      turn.setFromAxisAngle(up, rand() * Math.PI);
      grown.push({ matrix: new THREE.Matrix4().compose(at.set(x, land(x, z) - 0.02, z), turn, size.set(w, h, w)), cell: p.cell, color: tone });
    }
  }
  if (grown.length) group.add(scatter(tuft(3, true), green, grown));
  if (ferns.length) group.add(scatter(frond(), green, ferns));

  const lying = [], tint = LYING[kind], tip = new THREE.Euler();
  for (let i = 0; i < place.leaves * scale; i++) {
    const r = (0.3 + 23 * Math.sqrt(rand())) * scale, a = rand() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r, s = (0.07 + rand() * 0.075) * SMALL[kind];
    if (!free(x, z, 0)) continue;
    turn.setFromEuler(tip.set((rand() - 0.5) * 0.5, rand() * 6.3, (rand() - 0.5) * 0.5));
    lying.push({ matrix: new THREE.Matrix4().compose(at.set(x, land(x, z) + 0.002, z), turn, size.setScalar(s)), cell: 4 + Math.floor(rand() * 3), color: new THREE.Color(tint[Math.floor(rand() * tint.length)]).multiplyScalar(BRIGHT[kind]) });
  }
  if (lying.length) group.add(scatter(tuft(1, false), leafy(kind, blow, 0, shade, shadeSize), lying));
  return group;
}

/** Leaves or petals drifting down from the trees. */
export function buildFalling({ falling: count, greenery }: Place, rand: () => number, blow: Blow) {
  const tint = FALLING[greenery];
  const bits = Array.from({ length: count }, () => ({ x: (rand() - 0.5) * 24, y: rand() * 9, z: (rand() - 0.5) * 24, fall: 0.45 + rand() * 0.5, spin: 0.7 + rand() * 1.8, phase: rand() * 6.3, size: (0.07 + rand() * 0.06) * SMALL[greenery] * 1.15 }));
  const mesh = scatter(tuft(1, false), leafy(greenery, blow, 0), bits.map(() => ({ matrix: new THREE.Matrix4(), cell: 4 + Math.floor(rand() * 3), color: new THREE.Color(tint[Math.floor(rand() * tint.length)]).multiplyScalar(BRIGHT[greenery] * 1.08) })));
  mesh.receiveShadow = false;
  const m = new THREE.Matrix4(), at = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
  // (A bit that drifts out of the box, which goes along with `c`, comes back in on the other side.)
  const inBox = (v: number, c: number) => ((((v - c + 12) % 24) + 24) % 24) - 12 + c;
  return {
    mesh,
    update(time: number, c: THREE.Vector3) {
      bits.forEach((b, i) => {
        const y = 9 - ((((9 - b.y + time * b.fall) % 9) + 9) % 9), sway = Math.sin(time * b.spin + b.phase);
        at.set(inBox(b.x, c.x) + sway * 0.5 - y * 0.25, y, inBox(b.z, c.z) + Math.cos(time * b.spin * 0.8 + b.phase) * 0.4);
        q.setFromEuler(e.set(sway * 0.9 + b.phase, time * b.spin + b.phase, Math.cos(time * b.spin + b.phase) * 0.8));
        mesh.setMatrixAt(i, m.compose(at, q, s.setScalar(b.size)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
