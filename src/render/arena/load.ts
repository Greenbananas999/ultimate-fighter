/** Fetches the pictures a place needs. Only the place being fought in is kept, and each picture is fetched only once. */
import * as THREE from "three";
import { picturesOf } from "../town/look";
import type { Place } from "./places";

const files = import.meta.glob("./assets/*.{webp,bin}", { eager: true, query: "?url&no-inline", import: "default" }) as Record<string, string>;
const urlOf = (file: string) => {
  const url = files[`./assets/${file}`];
  if (!url) throw new Error(`The scenery file ${file} is missing.`);
  return url;
};

export interface Rock {
  position: Float32Array;
  uv: Float32Array;
  index: Uint16Array;
}
const pictures = new Map<string, THREE.Texture>();
const waiting = new Map<string, Promise<void>>();
let rocks: Rock[] = [];

/** Fetch something once. If it fails, the next try starts afresh. */
function once(name: string, get: () => Promise<void>): Promise<void> {
  let p = waiting.get(name);
  if (!p) {
    p = get().catch(() => {
      waiting.delete(name);
      throw new Error(`Could not load the scenery (${name}).`);
    });
    waiting.set(name, p);
  }
  return p;
}
const loadPicture = (name: string) => once(name, async () => {
  const t = await new THREE.TextureLoader().loadAsync(urlOf(`${name}.webp`));
  // Names ending in "-n" are bump pictures (which way the surface leans), not colours.
  t.colorSpace = name.endsWith("-n") ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = /-(far|near)$/.test(name) ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.anisotropy = name.endsWith("-n") ? 2 : 4; // how carefully it is read where it is seen at a slant
  pictures.set(name, t);
});
const loadRocks = () => once("rocks.bin", async () => {
  const answer = await fetch(urlOf("rocks.bin"));
  if (!answer.ok) throw new Error(String(answer.status));
  const buf = await answer.arrayBuffer(), size = new DataView(buf).getUint32(0, true);
  let at = 4 + size;
  rocks = (JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as { points: number; corners: number }[]).map(({ points, corners }) => {
    const position = Float32Array.from(new Int16Array(buf, at, points * 3), (v) => v / 16000);
    // Small arrays sit back to back, two bytes a number.
    const uv = Float32Array.from(new Uint16Array(buf, (at += points * 6), points * 2), (v) => v / 65535);
    const index = new Uint16Array(buf, (at += points * 4), corners);
    at += corners * 2;
    return { position, uv, index };
  });
});

/** Everything needed to draw this place. */
export async function loadArena({ id, ground, greenery, bare, town, extra = [] }: Place): Promise<void> {
  const walls = town ? picturesOf(town) : extra.flatMap((x) => (x === "town" ? picturesOf("hamlet") : x === "foliage" ? [] : [x])), names = new Set([`${id}-far`, greenery, "rocks", "stone", "bark", ...ground, ...walls]);
  if (!bare) names.add(`${id}-near`);
  if (town || extra.includes("foliage")) names.add("foliage");
  for (const n of ["rocks", "stone", "bark", ...ground, ...walls]) names.add(`${n}-n`);
  // Let go of the last place's pictures: they are large, and twenty-six places' worth would fill the memory.
  for (const n of [...waiting.keys(), ...pictures.keys()]) {
    if (names.has(n) || n === "rocks.bin") continue;
    pictures.get(n)?.dispose();
    pictures.delete(n);
    waiting.delete(n);
  }
  await Promise.all([loadRocks(), ...[...names].map(loadPicture)]);
}
export function picture(name: string): THREE.Texture {
  const t = pictures.get(name);
  if (!t) throw new Error(`Scenery picture ${name} is not loaded yet: await loadArena() first.`);
  return t;
}
export const scannedRocks = () => rocks;
