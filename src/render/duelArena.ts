/**
 * The duelling ground: one of four places (sea cliffs at dusk, a mountain lake by moonlight, misty autumn woods,
 * a snowy pass), each with its own light. Purely scenery. The place is picked from the fight's seed, so replays
 * of the same fight look the same but different fights vary. The parts live in the arena folder.
 */
import * as THREE from "three";
import { buildCover } from "./coverShapes";
import { buildAir } from "./arena/air";
import { buildTorches } from "./arena/fire";
import { bakeShade, buildGround } from "./arena/ground";
import { noiseTexture } from "./arena/noise";
import { placeFor, type Mood, type Place } from "./arena/places";
import { buildFalling, buildPlants, type Blow } from "./arena/plants";
import { buildBackdrop } from "./arena/sky";
import { buildBanners, buildStones } from "./arena/stones";
import type { Piece } from "../sim/cover/ground";
import { seeded } from "./battleWorld";

export type { Mood } from "./arena/places";

export interface Arena {
  mood: Mood;
  place: Place;
  /** How much bigger than usual the place is (fights that start far apart need more room). */
  scale: number;
  /** Keep the shadow area, the fires, the wind and the weather up to date. */
  update(time: number, focus: THREE.Vector3, camera: THREE.Vector3, men: { x: number; z: number }[]): void;
}

/** How far around the fight fighters throw sharp shadows (metres each way). */
const SHADOW_REACH = 7;

/** `clear` is how far from the centre the fighters start, so nothing is built in their way. Await loadArena(seed) first. */
export function buildArena(renderer: THREE.WebGLRenderer, scene: THREE.Scene, seed: number, clear: number, cover: Piece[] = []): Arena {
  const place = placeFor(seed), mood = place.mood, rand = seeded(seed * 13 + 5), scale = Math.max(1, (clear + 6) / 20);
  const blow: Blow = { time: { value: 0 } }, noiseMap = noiseTexture();
  scene.fog = new THREE.Fog(mood.horizon, 18 * scale, 120 * scale);
  scene.background = new THREE.Color(mood.horizon);

  const backdrop = buildBackdrop(place, scale);
  scene.add(backdrop.object);

  // Lights: a low key light that throws long shadows, a rim light from behind, soft fill.
  // Fill light takes its colour from higher up the sky, so shadows are cooler than the sunlit side.
  scene.add(new THREE.HemisphereLight(new THREE.Color(mood.horizon).lerp(new THREE.Color(mood.skyTop), 0.55).lerp(new THREE.Color("#ffffff"), 0.35), mood.ground, mood.fill * 1.3));
  const keyDir = new THREE.Vector3(Math.cos(0.9), mood.keyHeight * 1.6, Math.sin(0.9)).normalize();
  const key = new THREE.DirectionalLight(mood.key, mood.keyPower);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 60 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight(mood.rim, mood.rimPower);
  scene.add(key, key.target, rim, rim.target);

  // Nothing solid may stand where they fight, where they walk in from (left and right), or where the camera follows.
  const way = (x: number, z: number, from = 13.2) => Math.hypot(x, z) > from * scale && !(Math.abs(z) < 5 && Math.abs(x) < clear + 7) && cover.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 2.5);
  const stones = buildStones(place, scale, rand, way);
  const torches = buildTorches(mood.torches ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => [x * 4.6, z * 4.6]) : [], place.fire, noiseMap, blow, rand);
  const banners = buildBanners(place.id === "woods" ? [] : [[-3.2, -9.6], [5.4, -10.2], [1.6, 10.4]], scale, rand, blow);
  const standing = new THREE.Group();
  standing.add(stones.object, torches.standing, banners.object);
  if (cover.length) standing.add(buildCover(place, cover, seeded(seed * 7 + 3)));
  scene.add(standing, torches.object);

  const shadeSize = 56 * scale, shade = bakeShade(renderer, standing, keyDir, shadeSize);
  const ground = buildGround(place, scale, shade, shadeSize, noiseMap);
  scene.add(ground.mesh);
  const free = (x: number, z: number, from: number) => Math.hypot(x, z) > from && !(from > 0 && Math.abs(z) < 2.5 && Math.abs(x) < clear + 4) && !stones.taken.some(([tx, tz, r]) => Math.hypot(x - tx, z - tz) < r * 0.8) && cover.every((p) => Math.hypot(x - p.x, z - p.z) > p.r * 0.7);
  scene.add(buildPlants(place, scale, rand, blow, shade, shadeSize, free));
  const falling = place.falling ? buildFalling(place.falling, rand, blow) : null, air = buildAir(place, scale, rand, blow);
  if (falling) scene.add(falling.mesh);
  scene.add(air.object);

  return {
    mood, place, scale,
    update(time, focus, camera, men) {
      ground.men.set(men[0].x, men[0].z, (men[1] ?? men[0]).x, men[1]?.z ?? 99);
      blow.time.value = time + 20; // never below zero, not even in the introduction
      key.position.copy(focus).addScaledVector(keyDir, 30);
      key.target.position.copy(focus);
      rim.position.copy(focus).addScaledVector(keyDir, -20).setY(focus.y + 9);
      rim.target.position.copy(focus);
      backdrop.update(camera);
      torches.update(time, camera);
      banners.update(camera);
      air.update(time);
      falling?.update(time);
    },
  };
}
