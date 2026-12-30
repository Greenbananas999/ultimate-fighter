/**
 * The duelling ground: one of the places in arena/places.ts, each with its own light. Which stone stands where comes
 * from the fight's seed, so replays of the same fight look the same. The parts live in the arena and town folders.
 */
import * as THREE from "three";
import { buildCover } from "./coverShapes";
import { buildAir } from "./arena/air";
import { buildTorches } from "./arena/fire";
import { bakeShade, buildGround } from "./arena/ground";
import { noiseTexture } from "./arena/noise";
import { TOWN_SCALE, type Mood, type Place } from "./arena/places";
import { buildFalling, buildPlants, type Blow } from "./arena/plants";
import { buildBackdrop } from "./arena/sky";
import { buildBanners, buildStones } from "./arena/stones";
import type { Piece } from "../sim/cover/ground";
import type { Town } from "../sim/town/plan";
import { seeded } from "./battleWorld";
import { SHADOW_ONLY } from "./squad/lighter";
import type { Solid } from "./town/solid";
import { buildTown } from "./town/town";

export type { Mood } from "./arena/places";

export interface Arena {
  mood: Mood;
  place: Place;
  /** How much bigger than usual the place is (fights that start far apart need more room). */
  scale: number;
  /** The walls and roofs of the town, if there is one. */
  solid: Solid | null;
  /** The big scenery round the fight (boulders, lanterns, ruins), for a camera that has to look past it. */
  scenery: Piece[];
  /** The way to the sun, for working out where shadows fall. */
  sun: THREE.Vector3;
  /** Paint again what the graphics card has lost. */
  restore(): void;
  /** Keep the shadow area, the fires, the wind and the weather up to date. */
  update(time: number, focus: THREE.Vector3, camera: THREE.Vector3, men: { x: number; z: number }[]): void;
}

/** How far around the fight fighters throw sharp shadows (metres each way). */
const SHADOW_REACH = 7;
/** In a town the houses throw them as well, so the area takes in the whole street, and needs a bigger picture. */
const TOWN_SHADOWS = 25;
/** Round a squad: enough for everybody in the picture. */
const SQUAD_SHADOWS = 13;

/** The shadow picture is this many dots wide. (It was 4096 for squads as well, which is four times the work, and built-in graphics feel it.) */
const SHADOW_DOTS = 2048, TOWN_DOTS = 4096;

/** `clear` is how far from the centre the fighters start, so nothing is built in their way. Await loadArena(place) first.
 * `squad`: more than two men, so the shadows reach further; and in a town they fight on the open green, where the cover stands as well. */
export function buildArena(renderer: THREE.WebGLRenderer, scene: THREE.Scene, place: Place, seed: number, clear: number, cover: Piece[] = [], town: Town | null = null, squad = false): Arena {
  const mood = place.mood, rand = seeded(seed * 13 + 5), size = place.size ?? 1, scale = town ? TOWN_SCALE : Math.max(1, size * 1.05, (clear + 6) / 20), reach = town ? TOWN_SHADOWS : squad ? SQUAD_SHADOWS : SHADOW_REACH;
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
  key.shadow.camera.layers.enable(SHADOW_ONLY);
  key.shadow.mapSize.setScalar(town ? TOWN_DOTS : SHADOW_DOTS);
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: town ? 90 : 60 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  // The shadow picture goes along with the fight in steps of exactly one of its dots. Without that the dots fall somewhere else
  // on the ground in every picture, and the edges of all the shadows crawl.
  const dot = (2 * reach) / key.shadow.mapSize.x, across = new THREE.Vector3(0, 1, 0).cross(keyDir).normalize(), along = new THREE.Vector3().crossVectors(keyDir, across);
  const settle = (v: THREE.Vector3) => {
    for (const way of [across, along]) v.addScaledVector(way, Math.round(v.dot(way) / dot) * dot - v.dot(way));
  };
  const rim = new THREE.DirectionalLight(mood.rim, mood.rimPower);
  scene.add(key, key.target, rim, rim.target);

  // Nothing solid may stand where they fight, where they walk in from (left and right), or where the camera follows.
  const way = (x: number, z: number, from = 13.2) => Math.hypot(x, z) > from * scale && !(Math.abs(z) < 5 * size && Math.abs(x) < clear + 7 * size) && cover.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + (size > 1 ? 5.2 : 2.5));
  const stones = buildStones(place, scale, rand, way);
  const torches = buildTorches(mood.torches ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => [x * 4.6 * size, z * 4.6 * size]) : [], place.fire, noiseMap, blow, rand);
  const banners = buildBanners(([[-3.2, -9.6], [5.4, -10.2], [1.6, 10.4]] as [number, number][]).slice(0, place.banners), scale, rand, blow);
  const standing = new THREE.Group();
  standing.add(stones.object, torches.standing, banners.object);
  const built = town && buildTown(town, seed, blow);
  if (built) {
    standing.add(built.object);
    for (const l of built.leaves) scene.add(l);
  }
  if (cover.length && (!built || squad)) {
    const { object, leaves } = buildCover(place, cover, seeded(seed * 7 + 3), blow);
    standing.add(object);
    for (const l of leaves) scene.add(l);
  }
  // Solid scenery is drawn after the men, so that what they hide of it is not worked out for nothing.
  standing.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) o.renderOrder = 2;
  });
  scene.add(standing, torches.object);

  const shadeSize = 56 * scale, baked = bakeShade(renderer, standing, keyDir, shadeSize), shade = baked.texture;
  const ground = buildGround(place, scale, shade, shadeSize, noiseMap);
  scene.add(ground.mesh);
  const free = built ? (x: number, z: number) => built.open(x, z) && (Math.abs(z) > place.worn + 0.2 || rand() < 0.03) : (x: number, z: number, from: number) => Math.hypot(x, z) > from && !(from > 0 && Math.abs(z) < 2.5 * size && Math.abs(x) < clear + 4) && !stones.taken.some(([tx, tz, r]) => Math.hypot(x - tx, z - tz) < r * 0.8) && cover.every((p) => Math.hypot(x - p.x, z - p.z) > p.r * 0.7);
  scene.add(buildPlants(place, scale, rand, blow, shade, shadeSize, free, built?.corner));
  const falling = place.falling ? buildFalling(place, rand, blow) : null, air = buildAir(place, scale, rand, blow);
  if (falling) scene.add(falling.mesh);
  scene.add(air.object);

  const drift = new THREE.Vector3();
  return {
    mood, place, scale, sun: keyDir, solid: built?.solid ?? null, scenery: stones.taken.map(([x, z, r]) => ({ x, z, r, tall: true, stuff: "stone" })),
    restore: () => void bakeShade(renderer, standing, keyDir, shadeSize, baked),
    update(time, focus, camera, men) {
      ground.men.forEach((pair, i) => pair.set(men[i * 2]?.x ?? 99, men[i * 2]?.z ?? 99, men[i * 2 + 1]?.x ?? 99, men[i * 2 + 1]?.z ?? 99));
      blow.time.value = time + 20; // never below zero, not even in the introduction
      // (A town's shadows don't follow the men: the area covers all of it.)
      if (town) key.target.position.set(0, 0, 0);
      else settle(key.target.position.copy(focus));
      key.position.copy(key.target.position).addScaledVector(keyDir, town ? 45 : 30);
      rim.position.copy(focus).addScaledVector(keyDir, -20).setY(focus.y + 9);
      rim.target.position.copy(focus);
      backdrop.update(camera);
      torches.update(time, camera);
      banners.update(camera);
      // On a big map the specks, the snow and the falling leaves go along with the camera; elsewhere they fill the middle anyway.
      if (size > 1) drift.copy(focus).sub(camera).setY(0).clampLength(0, 9).add(camera);
      air.update(time, drift);
      falling?.update(time, drift);
    },
  };
}
