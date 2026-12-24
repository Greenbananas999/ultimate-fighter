/**
 * Real measured heights for any place on Earth, from the free Terrain Tiles
 * (Mapzen/Tilezen, on Amazon's open data store). No key needed. The only thing
 * sent is which square of the map we want.
 */
import { inflateSync } from "node:zlib";

const TILE = 256;
const URL_BASE = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium";
export const ELEVATION_SOURCE = "Terrain Tiles (Mapzen/Tilezen: SRTM, USGS 3DEP, ETOPO1 and others), https://registry.opendata.aws/terrain-tiles/";

/** Unpack the one kind of PNG these tiles use: 8-bit RGB (or RGBA), not interlaced. */
export function readPng(png: Buffer): { width: number; height: number; channels: number; data: Buffer } {
  if (png.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20), depth = png[24], color = png[25], interlaced = png[28];
  const channels = color === 2 ? 3 : color === 6 ? 4 : 0;
  if (depth !== 8 || !channels || interlaced) throw new Error("unexpected kind of PNG");
  const parts: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const size = png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + size));
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts)), row = width * channels, data = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const left = x >= channels ? data[y * row + x - channels] : 0, up = y ? data[(y - 1) * row + x] : 0, corner = x >= channels && y ? data[(y - 1) * row + x - channels] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      data[y * row + x] = raw[y * (row + 1) + 1 + x] + guess;
    }
  }
  return { width, height, channels, data };
}

/** Longitude and latitude to a position on the whole-world tile picture. */
function onWorld(lat: number, lon: number, zoom: number) {
  const size = TILE * 2 ** zoom, s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * size, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size };
}

async function tile(zoom: number, x: number, y: number): Promise<Float32Array> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`${URL_BASE}/${zoom}/${x}/${y}.png`, { signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error(`the elevation service answered ${r.status}`);
      const p = readPng(Buffer.from(await r.arrayBuffer()));
      const out = new Float32Array(TILE * TILE);
      for (let i = 0; i < out.length; i++) out[i] = p.data[i * p.channels] * 256 + p.data[i * p.channels + 1] + p.data[i * p.channels + 2] / 256 - 32768;
      return out;
    } catch (err) {
      last = err;
    }
  }
  throw last;
}

export type HeightAt = (lat: number, lon: number) => number;

/** Fetch every tile covering these corners, with detail of about `metres` per dot, and return a lookup in metres above sea level. */
export async function loadHeights(corners: [number, number][], metres: number): Promise<HeightAt> {
  const lat = corners[0][0], ground = 40_075_017 * Math.cos((lat * Math.PI) / 180);
  let zoom = Math.max(6, Math.min(14, Math.ceil(Math.log2(ground / (TILE * metres)))));
  const box = (z: number) => {
    const at = corners.map((c) => onWorld(c[0], c[1], z)), size = 2 ** z;
    const lo = (v: number[]) => Math.floor(Math.min(...v) / TILE - 0.01), hi = (v: number[]) => Math.floor(Math.max(...v) / TILE + 0.01);
    const xs = at.map((p) => p.x), ys = at.map((p) => p.y);
    return { x0: lo(xs), x1: hi(xs), y0: Math.max(0, lo(ys)), y1: Math.min(size - 1, hi(ys)) };
  };
  let b = box(zoom);
  while ((b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) > 36) b = box(--zoom);
  const tiles = new Map<string, Float32Array>(), jobs: Promise<void>[] = [];
  for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) jobs.push(tile(zoom, x, y).then((t) => void tiles.set(`${x}/${y}`, t)));
  await Promise.all(jobs);

  const dot = (x: number, y: number) => {
    const t = tiles.get(`${Math.floor(x / TILE)}/${Math.floor(y / TILE)}`);
    if (!t) throw new Error("asked for a height outside the downloaded area");
    return t[(y % TILE) * TILE + (x % TILE)];
  };
  return (la, lo) => {
    const p = onWorld(la, lo, zoom), x = Math.floor(p.x - 0.5), y = Math.floor(p.y - 0.5), a = p.x - 0.5 - x, c = p.y - 0.5 - y;
    return (dot(x, y) * (1 - a) + dot(x + 1, y) * a) * (1 - c) + (dot(x, y + 1) * (1 - a) + dot(x + 1, y + 1) * a) * c;
  };
}
