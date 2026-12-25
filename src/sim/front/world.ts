/** The board Front mode is played on: a hidden grid of six-sided cells, read off the real map once. */
import { COVER, type Front, type Region, type Side } from "../../data/fronts";
import { FRONT as F } from "../balance";

export type Mode = "foot" | "wheels" | "tracks" | "air" | "truck";
export interface World {
  front: Front; region: Region;
  cols: number; rows: number; n: number;
  /** Middle of each cell, in kilometres from the north-west corner of the map. */
  x: Float32Array; y: Float32Array;
  /** Six neighbours each: east, north-east, north-west, west, south-west, south-east. -1 = off the map. */
  near: Int16Array;
  /** Metres above sea level, and how much the ground rises and falls inside the cell. */
  high: Float32Array; rough: Float32Array;
  /** Shares of the cell, 0 to 1. */
  wood: Float32Array; town: Float32Array; marsh: Float32Array;
  sea: Uint8Array;
  /** The land within three cells of each cell, itself included. */
  disk: Int16Array[];
  /** By cell and direction: 0 = no road, 1 = a road, 2 = a main road. */
  road: Uint8Array;
  /** By cell and direction: 0 = no river between them, 1 = a small one, 2 = a big one. */
  river: Uint8Array;
  belt: [Float32Array, Float32Array];
  /** Places, with the cell each one is in. */
  places: { id: string; name: string; x: number; y: number; hex: number; size: number; worth: number }[];
  /** A place in this cell, or -1. */
  placeAt: Int16Array;
  owner: Int8Array;
  supply: { hex: number; rate: number }[][];
}

export function project(f: Front) {
  const { west, south, north } = f.region, perLon = 111.32 * Math.cos((((south + north) / 2) * Math.PI) / 180);
  return ([lat, lon]: readonly [number, number]): [number, number] => [(lon - west) * perLon, (north - lat) * 111.32];
}

export function makeWorld(front: Front, region: Region): World {
  const hex = front.hexKm, tall = hex * Math.sqrt(0.75), [wide, deep] = region.km, cols = Math.floor(wide / hex - 0.5), rows = Math.floor((deep - hex * 0.3) / tall), n = cols * rows;
  const offX = (wide - (cols + 0.5) * hex) / 2, offY = (deep - rows * tall) / 2;
  const x = new Float32Array(n), y = new Float32Array(n), near = new Int16Array(n * 6).fill(-1);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const h = r * cols + c, odd = r & 1;
      x[h] = offX + (c + 0.5 + odd / 2) * hex;
      y[h] = offY + (r + 0.5) * tall;
      [[c + 1, r], [c + odd, r - 1], [c - 1 + odd, r - 1], [c - 1, r], [c - 1 + odd, r + 1], [c + odd, r + 1]].forEach(([p, q], d) => p >= 0 && q >= 0 && p < cols && q < rows && (near[h * 6 + d] = q * cols + p));
    }
  const w: World = {
    front, region, cols, rows, n, x, y, near, high: new Float32Array(n), rough: new Float32Array(n), wood: new Float32Array(n), town: new Float32Array(n), marsh: new Float32Array(n), sea: new Uint8Array(n), disk: [],
    road: new Uint8Array(n * 6), river: new Uint8Array(n * 6), belt: [new Float32Array(n), new Float32Array(n)], places: [], placeAt: new Int16Array(n).fill(-1), owner: new Int8Array(n), supply: [],
  };
  land(w);
  lines(w);
  const at = project(front);
  front.places.forEach((p, i) => {
    const [px, py] = at(p.at), h = hexAt(w, px, py);
    w.places.push({ id: p.id, name: p.name, x: px, y: py, hex: h, size: p.size, worth: p.worth ?? 0 });
    w.town[h] = Math.max(w.town[h], [0, 0.25, 0.5, 0.75, 1][p.size]);
    w.sea[h] = 0;
    w.placeAt[h] = i;
  });
  const course = front.line.course.map(at), flat = front.line.west === undefined, first = flat ? front.line.south! : front.line.west!;
  for (let h = 0; h < n; h++) {
    const k = flat ? 0 : 1, along = flat ? x[h] : y[h], across = flat ? y[h] : x[h], sorted = course[0][k] > course.at(-1)![k] ? [...course].reverse() : course;
    let i = sorted.findIndex((p) => p[k] >= along);
    if (i < 0) i = sorted.length - 1;
    const a = sorted[Math.max(0, i - 1)], b = sorted[i], t = b[k] === a[k] ? 0 : Math.max(0, Math.min(1, (along - a[k]) / (b[k] - a[k]))), line = a[1 - k] + (b[1 - k] - a[1 - k]) * t;
    w.owner[h] = (flat ? across > line : across < line) ? first : 1 - first;
  }
  for (const b of front.belts) walk(b.course.map(at), hex * 0.25, (px, py) => { const h = hexAt(w, px, py); w.belt[b.side][h] = Math.max(w.belt[b.side][h], b.strength); });
  for (let h = 0; h < n; h++) {
    const near3 = new Set([h]);
    let ring = [h];
    for (let k = 0; k < 3; k++) ring = ring.flatMap((o) => around(w, o).filter((q) => !near3.has(q) && near3.add(q)));
    w.disk.push(Int16Array.from([...near3].filter((o) => !w.sea[o] || o === h)));
  }
  w.supply = front.sides.map((s) => s.supply.map((v) => ({ hex: findSpot(w, v.at), rate: v.rate })));
  return w;
}

/** Average the map's dots that fall in each cell. */
function land(w: World) {
  const { region: r, n } = w, count = new Float32Array(n), square = new Float32Array(n), wet = new Float32Array(n), dx = r.km[0] / r.cols, dy = r.km[1] / r.rows;
  for (let j = 0; j < r.rows; j++)
    for (let i = 0; i < r.cols; i++) {
      const h = hexAt(w, (i + 0.5) * dx, (j + 0.5) * dy), k = j * r.cols + i, v = r.heights[k], c = r.cover[k];
      count[h]++;
      w.high[h] += v;
      square[h] += v * v;
      if (c === COVER.wood) w.wood[h]++;
      else if (c === COVER.town) w.town[h]++;
      else if (c === COVER.marsh) w.marsh[h]++;
      else if (c === COVER.water) wet[h]++;
    }
  for (let h = 0; h < n; h++) {
    const c = count[h] || 1;
    w.high[h] /= c;
    w.rough[h] = 2 * Math.sqrt(Math.max(0, square[h] / c - w.high[h] ** 2));
    for (const a of [w.wood, w.town, w.marsh]) a[h] /= c;
    w.town[h] = Math.min(1, w.town[h] * 1.5);
    w.sea[h] = wet[h] / c > 0.6 ? 1 : 0;
  }
}

/** Roads join the cells they run through; rivers lie between the cells whose middles they separate. */
function lines(w: World) {
  const { front, region } = w, step = front.hexKm * 0.15;
  for (const r of region.roads) {
    let last = -1;
    walk(r.path, step, (x, y) => {
      const h = hexAt(w, x, y), d = last < 0 || h === last ? -1 : direction(w, last, h);
      if (d >= 0) {
        const big = r.big ? 2 : 1;
        w.road[last * 6 + d] = Math.max(w.road[last * 6 + d], big);
        w.road[h * 6 + ((d + 3) % 6)] = Math.max(w.road[h * 6 + ((d + 3) % 6)], big);
      }
      last = h;
    });
  }
  for (const r of region.rivers)
    for (const path of r.paths)
      for (let i = 1; i < path.length; i++) {
        const [ax, ay] = path[i - 1], [bx, by] = path[i], h0 = hexAt(w, ax, ay), h1 = hexAt(w, bx, by), close = new Set([h0, h1, ...around(w, h0), ...around(w, h1)]);
        for (const h of close)
          for (let d = 0; d < 6; d++) {
            const o = w.near[h * 6 + d];
            if (o >= 0 && crosses(w.x[h], w.y[h], w.x[o], w.y[o], ax, ay, bx, by)) {
              w.river[h * 6 + d] = Math.max(w.river[h * 6 + d], r.big ? 2 : 1);
              w.river[o * 6 + ((d + 3) % 6)] = w.river[h * 6 + d];
            }
          }
      }
}
const crosses = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) => {
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  return side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0;
};
function walk(path: readonly (readonly [number, number])[], step: number, visit: (x: number, y: number) => void) {
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1], [bx, by] = path[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) visit(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
  }
}

/** The cell a point is in: the one whose middle is nearest. */
export function hexAt(w: World, px: number, py: number): number {
  const tall = w.front.hexKm * Math.sqrt(0.75), r0 = Math.round((py - w.y[0]) / tall);
  let best = 0, least = Infinity;
  for (let r = Math.max(0, Math.min(w.rows - 1, r0 - 1)); r <= Math.max(0, Math.min(w.rows - 1, r0 + 1)); r++) {
    const c = Math.max(0, Math.min(w.cols - 1, Math.round((px - w.x[r * w.cols]) / w.front.hexKm))), h = r * w.cols + c, d = (w.x[h] - px) ** 2 + (w.y[h] - py) ** 2;
    if (d < least) [best, least] = [h, d];
  }
  return best;
}
export function findSpot(w: World, at: string | readonly [number, number]): number {
  if (typeof at === "string") return w.places.find((p) => p.id === at)?.hex ?? hexAt(w, ...project(w.front)(w.front.places.find((p) => p.id === at)!.at));
  return hexAt(w, ...project(w.front)(at));
}
export function around(w: World, h: number): number[] {
  const out: number[] = [];
  for (let d = 0; d < 6; d++) if (w.near[h * 6 + d] >= 0) out.push(w.near[h * 6 + d]);
  return out;
}
export function direction(w: World, a: number, b: number): number {
  for (let d = 0; d < 6; d++) if (w.near[a * 6 + d] === b) return d;
  return -1;
}
/** How many cells apart. */
export function apart(w: World, a: number, b: number): number {
  const q = (h: number) => (h % w.cols) - (Math.floor(h / w.cols) - (Math.floor(h / w.cols) & 1)) / 2, ra = Math.floor(a / w.cols), rb = Math.floor(b / w.cols), dq = q(a) - q(b), dr = ra - rb;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

/** Hours from a cell to its neighbour, in peace. */
export function hours(w: World, a: number, d: number, mode: Mode): number {
  const b = w.near[a * 6 + d], [road, open, wood] = F.PACE[mode], km = w.front.hexKm, r = w.road[a * 6 + d], river = w.river[a * 6 + d];
  if (mode === "air") return km / road;
  const trees = (w.wood[a] + w.wood[b]) / 2, steep = 1 + (w.rough[a] + w.rough[b]) / 2 / F.STEEP, bog = 1 - (1 - F.MARSH) * Math.min(1, w.marsh[a] + w.marsh[b]);
  const across = ((open * (1 - trees) + wood * trees) / steep) * bog, along = (r === 2 ? road : road * 0.75) / (1 + (steep - 1) * 0.3), vehicles = mode === "foot" ? 0 : 1;
  const wet = !river ? 0 : r ? 0.3 : F.RIVER[river === 2 ? "big" : "small"][vehicles];
  return km / ((r ? Math.max(along, across) : across) * w.front.pace) + wet;
}

/** Name a spot the way an officer would: "3 km north-west of Bastogne". */
export function nameSpot(w: World, h: number): string {
  let best = w.places[0], least = Infinity;
  for (const p of w.places) {
    const d = Math.hypot(p.x - w.x[h], p.y - w.y[h]) * (p.size ? 1 : 1.4);
    if (d < least) [best, least] = [p, d];
  }
  const dx = w.x[h] - best.x, dy = w.y[h] - best.y, km = Math.hypot(dx, dy);
  if (km < w.front.hexKm * 0.75) return best.name;
  const way = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"][Math.round((Math.atan2(dy, dx) / (Math.PI / 4) + 8)) % 8];
  return `${Math.max(1, Math.round(km))} km ${way} of ${best.name}`;
}
export const other = (s: Side): Side => (s ? 0 : 1);

/** A unit's name for the news. Names that several divisions use, like "1st Brigade", get the division added. */
export function title(w: World, u: { side: Side; division: string; name: string }): string {
  const all = w.front.sides[u.side].divisions, twice = all.filter((d) => d.units.some((x) => x.name === u.name)).length > 1;
  return twice ? `${u.name}, ${all.find((d) => d.id === u.division)!.name.replace(/ \(.*/, "")},` : u.name;
}
/** Some counters are several brigades: "the 59th and 70th Brigades break", not "breaks". */
export const plural = (name: string) => / and |(Brigades|Regiments|Groups|Grenadiers|Fusiliers|Marines|Battalions|Forces|Panzergrenadiers)$/i.test(name);
export const says = (w: World, u: { side: Side; division: string; name: string }, one: string, many: string) => `${title(w, u)} ${plural(u.name) ? many : one}`;
