/**
 * The duelling ground: a ring of old standing stones under a dramatic sky, with torches,
 * drifting embers and long shadows. Purely scenery. The time of day ("mood") is picked from
 * the fight's seed so replays of the same fight look the same but different fights vary.
 */
import * as THREE from "three";
import { seeded } from "./battleWorld";

export interface Mood {
  name: string;
  skyTop: string;
  horizon: string;
  ground: string;
  /** Main light (sun or moon): colour, strength and how high it sits (0 = on the horizon, 1 = overhead). */
  key: string;
  keyPower: number;
  keyHeight: number;
  /** Light from behind that picks out the fighters' outlines. */
  rim: string;
  rimPower: number;
  fill: number;
  torches: boolean;
}

export const MOODS: Mood[] = [
  { name: "dusk", skyTop: "#2a2545", horizon: "#c98a62", ground: "#6f6456", key: "#ffc79a", keyPower: 2.8, keyHeight: 0.28, rim: "#8aa2ff", rimPower: 1.5, fill: 0.75, torches: true },
  { name: "moonlight", skyTop: "#05070f", horizon: "#1a2740", ground: "#3d4450", key: "#9fb6ff", keyPower: 1.9, keyHeight: 0.6, rim: "#ff9a4a", rimPower: 1.3, fill: 0.45, torches: true },
  { name: "misty dawn", skyTop: "#7f8fa3", horizon: "#e8d9c0", ground: "#6c6a58", key: "#fff0cf", keyPower: 2.6, keyHeight: 0.38, rim: "#bcd0ff", rimPower: 1.0, fill: 1.05, torches: false },
  { name: "storm light", skyTop: "#1b1e24", horizon: "#77808a", ground: "#55524a", key: "#e9eef5", keyPower: 2.4, keyHeight: 0.5, rim: "#ffd9a0", rimPower: 1.4, fill: 0.7, torches: true },
];

export interface Arena {
  mood: Mood;
  /** Keep the shadow area and flicker up to date. */
  update(time: number, focus: THREE.Vector3): void;
}

function groundTexture(base: string, seed: number): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const rand = seeded(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  // Speckle: pebbles, tufts and scuffs.
  for (let i = 0; i < 16000; i++) {
    const v = rand();
    g.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.05 + rand() * 0.13})` : `rgba(255,240,210,${0.03 + rand() * 0.09})`;
    g.fillRect(rand() * 512, rand() * 512, 1 + rand() * 3, 1 + rand() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(14, 14);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** `clear` is how far from the centre the fighters start, so nothing is built in their way. */
export function buildArena(scene: THREE.Scene, seed: number, clear: number): Arena {
  const ring = Math.max(13, clear + 5);
  const mood = MOODS[seed % MOODS.length];
  const rand = seeded(seed * 13 + 5);
  scene.fog = new THREE.Fog(mood.horizon, 18, ring * 2 + 55);

  // Sky dome fading from the horizon colour up to the zenith.
  const skyGeo = new THREE.SphereGeometry(300, 24, 14);
  const sp = skyGeo.attributes.position;
  const skyCol = new Float32Array(sp.count * 3);
  const low = new THREE.Color(mood.horizon), high = new THREE.Color(mood.skyTop), c = new THREE.Color();
  for (let i = 0; i < sp.count; i++) {
    c.copy(low).lerp(high, Math.min(1, Math.max(0, sp.getY(i) / 300) * 2.4) ** 0.6);
    skyCol.set([c.r, c.g, c.b], i * 3);
  }
  skyGeo.setAttribute("color", new THREE.BufferAttribute(skyCol, 3));
  scene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));

  const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#ffffff", map: groundTexture(mood.ground, seed) }));
  ground.receiveShadow = true;
  scene.add(ground);

  // Lights: a low key light that throws long shadows, a rim light from behind, soft fill.
  // Fill light takes its colour from higher up the sky, so shadows are cooler than the sunlit side.
  scene.add(new THREE.HemisphereLight(new THREE.Color(mood.horizon).lerp(new THREE.Color(mood.skyTop), 0.55).lerp(new THREE.Color("#ffffff"), 0.35), mood.ground, mood.fill * 1.3));
  const keyDir = new THREE.Vector3(Math.cos(0.9), mood.keyHeight * 1.6, Math.sin(0.9)).normalize();
  const key = new THREE.DirectionalLight(mood.key, mood.keyPower);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 80 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight(mood.rim, mood.rimPower);
  scene.add(key, key.target, rim, rim.target);
  // The sun or moon itself, low in the sky where the key light comes from.
  const orb = new THREE.Mesh(new THREE.SphereGeometry(mood.name === "moonlight" ? 7 : 12, 20, 12), new THREE.MeshBasicMaterial({ color: mood.key, fog: false }));
  orb.position.copy(keyDir).multiplyScalar(270);
  scene.add(orb);

  // Standing stones: an inner broken ring and bigger shapes looming in the haze.
  const stone = new THREE.MeshLambertMaterial({ color: new THREE.Color(mood.ground).multiplyScalar(0.75) });
  const stones = 34;
  for (let i = 0; i < stones; i++) {
    const far = i >= 16;
    const a = (i / (far ? 18 : 16)) * Math.PI * 2 + rand() * 0.25;
    const r = far ? ring + 14 + rand() * 14 : ring + rand() * 2.5;
    const h = far ? 4 + rand() * 6 : 1.6 + rand() * 2.6;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.9 + rand() * 0.9, h, 0.6 + rand() * 0.6), stone);
    m.position.set(Math.cos(a) * r, h / 2 - 0.1, Math.sin(a) * r);
    m.rotation.set((rand() - 0.5) * 0.14, rand() * 3, (rand() - 0.5) * 0.14);
    if (!far && rand() < 0.2) {
      m.rotation.z = Math.PI / 2 - 0.1; // toppled
      m.position.y = 0.4;
    }
    m.castShadow = !far;
    m.receiveShadow = true;
    scene.add(m);
  }
  // Old spears and a tattered banner or two left standing in the ground.
  const woodMat = new THREE.MeshLambertMaterial({ color: "#3b2a1a" });
  for (let i = 0; i < 9; i++) {
    const a = 0.5 + rand() * 2.1 + (i % 2) * Math.PI, r = 7 + rand() * 5; // kept off the line the fighters approach along
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.3, 5).translate(0, 1.1, 0), woodMat);
    pole.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    pole.rotation.set((rand() - 0.5) * 0.5, rand() * 3, (rand() - 0.5) * 0.5);
    pole.castShadow = true;
    if (i < 3) {
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9).translate(0.37, 1.8, 0), new THREE.MeshLambertMaterial({ color: ["#5a1f1f", "#2f3d5a", "#4f4a2a"][i], side: THREE.DoubleSide }));
      flag.castShadow = true;
      pole.add(flag);
    }
    scene.add(pole);
  }

  // Torches: a warm flickering pool of light around the fight.
  const flames: { light: THREE.PointLight; flame: THREE.Mesh; phase: number }[] = [];
  if (mood.torches) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4, r = 6.5;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.9, 6).translate(0, 0.95, 0), woodMat);
      post.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      post.castShadow = true;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.4, 7).translate(0, 2.1, 0), new THREE.MeshBasicMaterial({ color: "#ffb347", fog: false }));
      const light = new THREE.PointLight("#ff8a3c", 26, 15, 2);
      light.position.set(0, 2.2, 0);
      post.add(flame, light);
      scene.add(post);
      flames.push({ light, flame, phase: rand() * 10 });
    }
  }

  // Embers and dust motes drifting on the air.
  const N = 260;
  const base = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) base.set([(rand() - 0.5) * 26, rand() * 6, (rand() - 0.5) * 26, 0.15 + rand() * 0.5], i * 4);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: mood.torches ? "#ffb060" : "#fff6dd", size: 0.045, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
  motes.frustumCulled = false;
  scene.add(motes);

  return {
    mood,
    update(time, focus) {
      key.position.copy(focus).addScaledVector(keyDir, 30);
      key.target.position.copy(focus);
      rim.position.copy(focus).addScaledVector(keyDir, -20).setY(focus.y + 9);
      rim.target.position.copy(focus);
      for (const f of flames) {
        const flick = 0.8 + 0.2 * Math.sin(time * 13 + f.phase) * Math.sin(time * 7.3 + f.phase * 2);
        f.light.intensity = 26 * flick;
        f.flame.scale.set(1, 0.85 + flick * 0.3, 1);
      }
      const p = moteGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < N; i++) {
        const rise = base[i * 4 + 3];
        p[i * 3] = base[i * 4] + Math.sin(time * 0.4 + i) * 0.6;
        p[i * 3 + 1] = (base[i * 4 + 1] + time * rise) % 6;
        p[i * 3 + 2] = base[i * 4 + 2] + Math.cos(time * 0.3 + i * 1.7) * 0.6;
      }
      moteGeo.attributes.position.needsUpdate = true;
    },
  };
}
