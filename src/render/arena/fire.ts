/** Iron torches with living flames, and the warm light they throw. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { picture } from "./load";
import type { Blow } from "./plants";

const POST = 1.75;
const POWER = 26;

/** Thin things melt away when the camera comes right up to them, so a pole never blocks the fight. 1 = fully there. */
export function clearView(camera: THREE.Vector3, x: number, z: number): number {
  const t = Math.min(1, Math.max(0, (Math.hypot(camera.x - x, camera.z - z) - 2.2) / 1.4));
  return t * t * (3 - 2 * t);
}

/** One soft round spot of light, used for glows and drifting specks. */
export function softDot(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!, fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [[0, 1], [0.2, 0.62], [0.45, 0.22], [0.75, 0.05], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function flameMaterial(noiseMap: THREE.Texture, blow: Blow, phase: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { noiseMap: { value: noiseMap }, time: blow.time, phase: { value: phase }, show: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // Always turned to face the camera, but standing upright.
        vec3 mid = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, to = normalize(cameraPosition - mid), side = normalize(vec3(to.z, 0.0, -to.x));
        gl_Position = projectionMatrix * viewMatrix * vec4(mid + side * position.x + vec3(0.0, position.y, 0.0), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D noiseMap; uniform float time, phase, show; varying vec2 vUv;
      void main() {
        float y = vUv.y, t = time * 0.85 + phase;
        float big = texture2D(noiseMap, vec2(vUv.x * 0.22 + phase, y * 0.24 - t * 0.55)).r - 0.5;
        float fine = texture2D(noiseMap, vec2(vUv.x * 0.62 - phase, y * 0.5 - t * 1.25)).g - 0.5;
        float x = (vUv.x - 0.5) * 2.0 + big * 1.5 * y + fine * 0.35 * y + y * y * 0.18;
        float wide = 0.5 * pow(max(0.0, 1.0 - y), 0.75) * smoothstep(-0.12, 0.16, y) + 0.015;
        float body = 1.0 - abs(x) / wide + fine * 1.6 * smoothstep(0.1, 0.8, y);
        float a = smoothstep(0.0, 0.55, body) * smoothstep(1.0, 0.7, y);
        float hot = smoothstep(0.25, 1.05, body) * (1.0 - y * 0.75);
        vec3 col = mix(vec3(1.0, 0.16, 0.015), vec3(1.0, 0.56, 0.1), smoothstep(0.0, 0.5, hot));
        col = mix(col, vec3(1.0, 0.9, 0.55), smoothstep(0.45, 1.0, hot));
        gl_FragColor = vec4(col * a * 1.15 * show, a * show);
        #include <colorspace_fragment>
      }`,
  });
}

export function buildTorches(spots: [number, number][], color: string, noiseMap: THREE.Texture, blow: Blow, rand: () => number) {
  const object = new THREE.Group(), standing = new THREE.Group(), glow = softDot(), lights: { light: THREE.PointLight; halo: THREE.Sprite; flame: THREE.ShaderMaterial; solid: THREE.Material[]; phase: number }[] = [];
  // Post, iron bands, and a basket of bars that holds the fire.
  const wood = new THREE.MeshLambertMaterial({ map: picture("bark"), normalMap: picture("bark-n"), color: "#8a7a6c", alphaHash: true });
  const iron = new THREE.MeshStandardMaterial({ color: "#3a3633", roughness: 0.6, metalness: 0.8, alphaHash: true });
  const post = new THREE.CylinderGeometry(0.042, 0.06, POST, 9, 4).translate(0, POST / 2, 0);
  const metal: THREE.BufferGeometry[] = [0.5, POST - 0.12, POST].map((y, i) => new THREE.CylinderGeometry(i === 2 ? 0.075 : 0.056, i === 2 ? 0.05 : 0.06, 0.05, 10).translate(0, y, 0));
  for (let i = 0; i < 6; i++) {
    const bar = new THREE.CylinderGeometry(0.009, 0.011, 0.3, 5).translate(0, 0.15, 0).rotateZ(-0.42).translate(0.05, POST, 0).rotateY((i / 6) * Math.PI * 2);
    metal.push(bar);
  }
  metal.push(new THREE.TorusGeometry(0.165, 0.011, 5, 16).rotateX(Math.PI / 2).translate(0, POST + 0.24, 0), new THREE.TorusGeometry(0.105, 0.009, 5, 14).rotateX(Math.PI / 2).translate(0, POST + 0.12, 0));
  const basket = mergeGeometries(metal), coals = new THREE.SphereGeometry(0.11, 10, 7).scale(1, 0.75, 1).translate(0, POST + 0.12, 0), ember = new THREE.MeshBasicMaterial({ map: noiseMap, color: "#ff6a1a", fog: false, alphaHash: true }), sheet = new THREE.PlaneGeometry(0.78, 1.0).translate(0, 0.42, 0);
  for (const [x, z] of spots) {
    const torch = new THREE.Group();
    torch.position.set(x, 0, z);
    torch.rotation.set((rand() - 0.5) * 0.07, rand() * 6, (rand() - 0.5) * 0.07);
    const solid = [wood.clone(), iron.clone(), ember.clone()], fire = flameMaterial(noiseMap, blow, rand() * 10);
    torch.add(new THREE.Mesh(post, solid[0]), new THREE.Mesh(basket, solid[1]), new THREE.Mesh(coals, solid[2]));
    standing.add(torch);
    const flame = new THREE.Mesh(sheet, fire), light = new THREE.PointLight(color, POWER, 15, 2);
    flame.position.set(x, POST + 0.1, z);
    flame.renderOrder = 2;
    light.position.set(x, POST + 0.55, z);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: "#ff7a26", transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    halo.position.set(x, POST + 0.42, z);
    halo.renderOrder = 1;
    object.add(flame, light, halo);
    lights.push({ light, halo, flame: fire, solid, phase: rand() * 10 });
  }
  return {
    object, standing,
    update(time: number, camera: THREE.Vector3) {
      for (const f of lights) {
        const show = clearView(camera, f.light.position.x, f.light.position.z);
        for (const m of f.solid) m.opacity = show;
        f.flame.uniforms.show.value = show;
        f.halo.material.opacity = 0.3 * show;
        const flick = 0.84 + 0.1 * Math.sin(time * 11 + f.phase) * Math.sin(time * 6.3 + f.phase * 2) + 0.06 * Math.sin(time * 17 + f.phase * 3);
        f.light.intensity = POWER * flick;
        f.halo.scale.setScalar(2.1 * (0.85 + flick * 0.18));
      }
    },
  };
}
