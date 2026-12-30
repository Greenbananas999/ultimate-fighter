/**
 * Loads the human body the duel fighters are built on: one real body mesh, a set of shape changes
 * (ancestry, age, muscle, noses, jaws...), and hair, eyebrows and eyes that fit whichever shape is chosen.
 * The files come from MakeHuman and are public domain (see CREDITS.md); scripts/human/bake.py packs them.
 */
import * as THREE from "three";
import { thinReady } from "../squad/thin";
import packUrl from "./assets/human.bin.gz?url&no-inline";

/** Something fitted onto the body (hair, eyes, eyebrows): every point is pinned to three skin points. */
export interface Fit {
  scale: [number, number, number][];
  count: number;
  refs: Uint16Array;
  w: Float32Array;
  off: Float32Array;
  tri: Uint16Array;
  triUV: Uint16Array;
  uv: Float32Array;
}
export interface HumanData {
  bones: string[];
  joints: string[];
  /** How many points are skin; how many including the helper points hair hangs on. Joints come after those. */
  body: number;
  points: number;
  base: Int16Array;
  faces: Uint16Array;
  faceUV: Uint16Array;
  uv: Uint16Array;
  bone: Uint8Array;
  weight: Uint8Array;
  shapes: Map<string, { i: Uint16Array; d: Int16Array }>;
  fits: Map<string, Fit>;
}

const TYPES = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, float32: Float32Array } as const;

let human: HumanData | null = null;
const textures = new Map<string, THREE.Texture>();
const pictures = import.meta.glob("./assets/*.{jpg,webp}", { eager: true, query: "?url&no-inline", import: "default" }) as Record<string, string>;

function parse(buf: ArrayBuffer): HumanData {
  const headLength = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, headLength)));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const read = (name: string): any => {
    const [type, length, at] = head.arrays[name] as [keyof typeof TYPES, number, number];
    return new TYPES[type](buf, 4 + headLength + at, length);
  };
  const shapes: HumanData["shapes"] = new Map();
  for (const name of Object.keys(head.shapes)) {
    const steps = read(`${name}.i`) as Uint16Array, i = new Uint16Array(steps.length);
    for (let k = 0, at = 0; k < steps.length; k++) i[k] = at += steps[k];
    const d = read(`${name}.d`) as Int16Array;
    for (let k = 0; k < d.length; k++) if (k % i.length) d[k] += d[k - 1]; // stored as differences
    shapes.set(name, { i, d });
  }
  const fits: HumanData["fits"] = new Map();
  for (const [name, f] of Object.entries(head.fits as Record<string, Pick<Fit, "scale" | "count">>)) {
    fits.set(name, { ...f, refs: read(`${name}.refs`), w: read(`${name}.w`), off: read(`${name}.off`), tri: read(`${name}.tri`), triUV: read(`${name}.triUV`), uv: read(`${name}.uv`) });
  }
  // Four extra bones carry the front and back of skirts and robes on each side.
  return { bones: [...head.bones, "skirtF.R", "skirtF.L", "skirtB.R", "skirtB.L"], joints: head.joints, body: head.body, points: head.points, base: read("base"), faces: read("faces"), faceUV: read("faceUV"), uv: read("uv"), bone: read("bone"), weight: read("weight"), shapes, fits };
}

let loading: Promise<void> | null = null;
/** Fetch everything once. Later fights reuse it, so only the first replay waits (a moment). A failed try can be repeated. */
export function loadHuman(): Promise<void> {
  loading ??= load().catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}
async function load(): Promise<void> {
  await thinReady();
  const body = await fetch(packUrl);
  if (!body.ok) throw new Error(`Could not load the fighter model (${body.status}).`);
  // Some servers unpack .gz files on the way; only unpack it here if that hasn't happened.
  const raw = await body.arrayBuffer();
  const zipped = new Uint8Array(raw, 0, 2);
  const isZip = zipped[0] === 0x1f && zipped[1] === 0x8b;
  const data = isZip ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : raw;
  const loader = new THREE.TextureLoader();
  await Promise.all(Object.entries(pictures).map(async ([path, url]) => {
    const t = await loader.loadAsync(url).catch(() => {
      throw new Error(`Could not load the picture ${path.replace(/^.*\//, "")}.`);
    });
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    textures.set(path.replace(/^.*\/|\.\w+$/g, ""), t);
  }));
  human = parse(data);
}
export function humanData(): HumanData {
  if (!human) throw new Error("Fighter model not loaded yet: await loadHuman() first.");
  return human;
}
export function picture(name: string): THREE.Texture {
  const t = textures.get(name);
  if (!t) throw new Error(`No fighter picture called ${name}`);
  return t;
}
