/** Paints the ground of a region like a printed staff map: shaded hills, woods, water, towns and contour lines. */
import { COVER, type Region } from "../../data/fronts";

const WIDTH = 1500;
type Rgb = [number, number, number];
const LAND: Rgb = [233, 224, 198], HIGH: Rgb = [214, 190, 148], SAND: Rgb = [236, 217, 174], WOOD: Rgb = [176, 194, 142], TOWN: Rgb = [196, 142, 118], WATER: Rgb = [142, 182, 200], MARSH: Rgb = [196, 208, 186];

/** One kind of ground as a soft-edged mask, 0 to 1, a little blurred so the dots don't show. */
function mask(r: Region, kind: number): Float32Array {
  const a = new Float32Array(r.cover.length), out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) a[i] = r.cover[i] === kind ? 1 : 0;
  for (let y = 0; y < r.rows; y++) for (let x = 0; x < r.cols; x++) {
    let s = 0, n = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
      const X = x + p, Y = y + q, k = p || q ? 1 : 3;
      if (X >= 0 && Y >= 0 && X < r.cols && Y < r.rows) (s += a[Y * r.cols + X] * k), (n += k);
    }
    out[y * r.cols + x] = s / n;
  }
  return out;
}
/** Reads a grid between its dots. */
const reader = (r: Region, a: ArrayLike<number>) => (x: number, y: number) => {
  const cx = Math.max(0, Math.min(r.cols - 1.001, x)), cy = Math.max(0, Math.min(r.rows - 1.001, y)), i = cx | 0, j = cy | 0, u = cx - i, v = cy - j, k = j * r.cols + i;
  return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + r.cols] * (1 - u) + a[k + r.cols + 1] * u) * v;
};

export function paintGround(r: Region): HTMLCanvasElement {
  const c = document.createElement("canvas"), W = (c.width = WIDTH), H = (c.height = Math.round((WIDTH * r.rows) / r.cols)), ctx = c.getContext("2d")!, img = ctx.createImageData(W, H), px = img.data;
  let low = Infinity, top = -Infinity;
  for (const h of r.heights) (low = Math.min(low, h)), (top = Math.max(top, h));
  const land = reader(r, r.heights), wood = reader(r, mask(r, COVER.wood)), town = reader(r, mask(r, COVER.town)), water = reader(r, mask(r, COVER.water)), marsh = reader(r, mask(r, COVER.marsh)), bare = reader(r, mask(r, COVER.bare));
  // Flat country gets its slopes exaggerated so the lie of the land still shows.
  const k = r.cols / W, steep = 42 / Math.max(60, top - low);
  const edge = (v: number) => { const t = Math.max(0, Math.min(1, (v - 0.32) / 0.36)); return t * t * (3 - 2 * t); };
  for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
    const gx = x * k, gy = y * k, h = land(gx, gy), rise = Math.max(0, (h - low) / (top - low || 1)), light = Math.max(-0.34, Math.min(0.24, ((land(gx + 0.8, gy) - land(gx - 0.8, gy)) + (land(gx, gy + 0.8) - land(gx, gy - 0.8))) * steep * 0.05));
    const layers: [Rgb, number][] = [[HIGH, rise * 0.75], [SAND, edge(bare(gx, gy))], [MARSH, edge(marsh(gx, gy)) * 0.9], [WOOD, edge(wood(gx, gy)) * 0.85], [TOWN, edge(town(gx, gy) * 1.25) * 0.8]], wet = edge(water(gx, gy));
    const grain = 1 + light + (((x * 73 + y * 151 + ((x * y) % 97)) % 17) - 8) * 0.0022;
    for (let i = 0; i < 3; i++) {
      let v = LAND[i];
      for (const [col, a] of layers) v += (col[i] - v) * a;
      px[o + i] = v * grain * (1 - wet) + WATER[i] * wet;
    }
    px[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Contour lines as one path, in kilometres. Every fifth is heavier, as on a real map. */
export function contours(r: Region): { thin: Path2D; thick: Path2D } {
  let low = Infinity, top = -Infinity;
  for (const h of r.heights) (low = Math.min(low, h)), (top = Math.max(top, h));
  const step = [10, 20, 25, 50, 100, 200].find((s) => (top - low) / s <= 12) ?? 250, thin = new Path2D(), thick = new Path2D(), dx = r.km[0] / r.cols, dy = r.km[1] / r.rows;
  const soft = mean(r);
  for (let y = 0; y < r.rows - 1; y++) for (let x = 0; x < r.cols - 1; x++) {
    const k = y * r.cols + x, v = [soft[k], soft[k + 1], soft[k + r.cols + 1], soft[k + r.cols]], a = Math.min(...v), b = Math.max(...v);
    for (let l = Math.ceil(a / step) * step; l < b; l += step) {
      const cut: [number, number][] = [], P = [[0, 0], [1, 0], [1, 1], [0, 1]];
      for (let e = 0; e < 4; e++) {
        const p = v[e], q = v[(e + 1) % 4];
        if (p < l !== q < l) { const t = (l - p) / (q - p), A = P[e], B = P[(e + 1) % 4]; cut.push([(x + 0.5 + A[0] + (B[0] - A[0]) * t) * dx, (y + 0.5 + A[1] + (B[1] - A[1]) * t) * dy]); }
      }
      const path = (l / step) % 5 ? thin : thick;
      for (let i = 0; i + 1 < cut.length; i += 2) path.moveTo(...cut[i]), path.lineTo(...cut[i + 1]);
    }
  }
  return { thin, thick };
}
function mean(r: Region): Float32Array {
  let a = Float32Array.from(r.heights);
  for (let pass = 0; pass < 2; pass++) {
    const b = a.slice();
    for (let y = 1; y < r.rows - 1; y++) for (let x = 1; x < r.cols - 1; x++) { const k = y * r.cols + x; b[k] = (a[k] * 2 + a[k - 1] + a[k + 1] + a[k - r.cols] + a[k + r.cols]) / 6; }
    a = b;
  }
  return a;
}
export function lines(paths: [number, number][][]): Path2D {
  const p = new Path2D();
  for (const l of paths) l.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  return p;
}
