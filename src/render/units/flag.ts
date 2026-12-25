/**
 * How a flag is described and painted. A flag is a shape of cloth plus a list of things painted on it, bottom layer
 * first. Everything is drawn once onto a small picture; the 3D view then only shows that picture (see flagLayer.ts).
 */
import EMBLEMS from "./emblems.json";

export type Emblem = keyof typeof EMBLEMS;
/**
 * flag = the usual oblong, square, wide = a long thin one, swallow = cut to two tails, pennon = tapering to a point,
 * hung = hanging from a crossbar like a Roman vexillum, tall = the narrow upright banners of Japan and China.
 */
export type Shape = "flag" | "square" | "wide" | "swallow" | "pennon" | "hung" | "tall";
/** What is on top of the pole. "tails" = horse tails, as on the steppe. */
export type Top = "spear" | "ball" | "eagle" | "tails" | "none";
/** Paints on a cloth of w by h with its top left corner at 0, 0. */
type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;
export interface Flag { shape: Shape; top: Top; paint: Paint[] }

export const flag = (shape: Shape, top: Top, ...paint: Paint[]): Flag => ({ shape, top, paint });

// ── Things to paint. Places and sizes are shares of the cloth: 0.5, 0.5 is the middle. ──
export const fill = (color: string): Paint => (g, w, h) => { g.fillStyle = color; g.fillRect(-1, -1, w + 2, h + 2); };
/** Bands from top to bottom. */
export const bands = (...colors: string[]): Paint => (g, w, h) => colors.forEach((c, i) => { g.fillStyle = c; g.fillRect(-1, (h * i) / colors.length, w + 2, h / colors.length + 1); });
/** Bands from the pole outwards. */
export const upright = (...colors: string[]): Paint => (g, w, h) => colors.forEach((c, i) => { g.fillStyle = c; g.fillRect((w * i) / colors.length, -1, w / colors.length + 1, h + 2); });
/** Top left, top right, bottom left, bottom right. */
export const quarters = (a: string, b: string, c: string, d: string): Paint => (g, w, h) => [a, b, c, d].forEach((x, i) => { g.fillStyle = x; g.fillRect((i % 2) * w / 2, Math.floor(i / 2) * h / 2, w / 2 + 1, h / 2 + 1); });
/** `at` = how far along the upright arm stands. */
export const cross = (color: string, thick = 0.2, at = 0.5): Paint => (g, w, h) => { const t = h * thick; g.fillStyle = color; g.fillRect(0, h / 2 - t / 2, w, t); g.fillRect(w * at - t / 2, 0, t, h); };
export const saltire = (color: string, thick = 0.2): Paint => (g, w, h) => { g.strokeStyle = color; g.lineWidth = h * thick; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); };
export const edge = (color: string, thick = 0.1): Paint => (g, w, h) => { g.strokeStyle = color; g.lineWidth = h * thick * 2; g.strokeRect(0, 0, w, h); };
export const diamond = (color: string, size = 1): Paint => (g, w, h) => { g.fillStyle = color; g.beginPath(); g.moveTo(w / 2, h / 2 - (h / 2) * size); g.lineTo(w / 2 + (w / 2) * size, h / 2); g.lineTo(w / 2, h / 2 + (h / 2) * size); g.lineTo(w / 2 - (w / 2) * size, h / 2); g.fill(); };
export const disc = (color: string, x = 0.5, y = 0.5, r = 0.3): Paint => (g, w, h) => { g.fillStyle = color; g.beginPath(); g.arc(w * x, h * y, h * r, 0, 7); g.fill(); };
export const ring = (color: string, x = 0.5, y = 0.5, r = 0.3, thick = 0.07): Paint => (g, w, h) => { g.strokeStyle = color; g.lineWidth = h * thick; g.beginPath(); g.arc(w * x, h * y, h * r, 0, 7); g.stroke(); };
export const patch = (color: string, x: number, y: number, pw: number, ph: number): Paint => (g, w, h) => { g.fillStyle = color; g.fillRect(w * x, h * y, w * pw, h * ph); };
export const check = (a: string, b: string, cols = 4, rows = 4): Paint => (g, w, h) => { for (let i = 0; i < cols * rows; i++) { g.fillStyle = (i + Math.floor(i / cols)) % 2 ? b : a; g.fillRect(((i % cols) * w) / cols, (Math.floor(i / cols) * h) / rows, w / cols + 1, h / rows + 1); } };
/** A triangle at the pole. */
export const wedge = (color: string, reach = 0.45): Paint => (g, w, h) => { g.fillStyle = color; g.beginPath(); g.moveTo(0, 0); g.lineTo(w * reach, h / 2); g.lineTo(0, h); g.fill(); };
/** Zigzag line across the cloth. */
export const zigzag = (color: string, y = 0.5, thick = 0.12): Paint => (g, w, h) => { g.strokeStyle = color; g.lineWidth = h * thick; g.beginPath(); for (let i = 0; i <= 6; i++) g[i ? "lineTo" : "moveTo"]((w * i) / 6, h * (y + (i % 2 ? -0.09 : 0.09))); g.stroke(); };
export const words = (text: string, color: string, size = 0.4, x = 0.5, y = 0.5): Paint => (g, w, h) => {
  g.fillStyle = color;
  g.font = `bold ${h * size}px Georgia, "Times New Roman", "Yu Mincho", "MS Mincho", SimSun, serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, w * x, h * (y + size * 0.04), w * 0.94);
};
/** Chinese and Japanese banners read from top to bottom. */
export const column = (text: string, color: string, size: number, x = 0.5): Paint => (g, w, h) => [...text].forEach((c, i) => words(c, color, size, x, 0.5 + (i - (text.length - 1) / 2) * size * 1.08)(g, w, h));
export function star(color: string, x = 0.5, y = 0.5, r = 0.3, points = 5, inner = 0.382): Paint {
  return (g, w, h) => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i * Math.PI) / points, d = h * r * (i % 2 ? inner : 1);
      g.lineTo(w * x + Math.sin(a) * d, h * y - Math.cos(a) * d);
    }
    g.fill();
  };
}
/** Several of anything: `make(x, y)` at each place. */
export const each = (places: [number, number][], make: (x: number, y: number) => Paint): Paint => (g, w, h) => places.forEach(([x, y]) => make(x, y)(g, w, h));
const paths = new Map<Emblem, Path2D>();
/** A picture from emblems.json. Size is its height as a share of the cloth's; `flip` turns it to face the other way. */
export const emblem = (name: Emblem, color: string, size = 0.85, x = 0.5, y = 0.5, flip = false): Paint => (g, w, h) => {
  const path = paths.get(name) ?? new Path2D(EMBLEMS[name]), k = (h * size) / 512;
  paths.set(name, path);
  g.save();
  g.translate(w * x, h * y);
  g.scale(flip ? -k : k, k);
  g.translate(-256, -256);
  g.fillStyle = color;
  g.fill(path);
  g.restore();
};
/** Another flag's paint in the upper corner by the pole. */
export const canton = (paint: Paint[], pw = 0.45, ph = 0.5): Paint => (g, w, h) => {
  g.save();
  g.beginPath();
  g.rect(0, 0, w * pw, h * ph);
  g.clip();
  for (const p of paint) p(g, w * pw, h * ph);
  g.restore();
};

// ── Turning it into a picture ──
/** Where the cloth is on a picture of 100 by 100, and how much it blows about (hung cloth hardly does). */
const CLOTH: Record<Shape, { x: number; y: number; w: number; h: number; pole: number; sway: number }> = {
  flag: { x: 15, y: 9, w: 77, h: 50, pole: 13, sway: 1 },
  square: { x: 20, y: 8, w: 56, h: 53, pole: 18, sway: 1 },
  wide: { x: 9, y: 14, w: 85, h: 38, pole: 7, sway: 1 },
  swallow: { x: 13, y: 9, w: 80, h: 48, pole: 11, sway: 1 },
  pennon: { x: 11, y: 8, w: 83, h: 48, pole: 9, sway: 1 },
  hung: { x: 22, y: 13, w: 56, h: 48, pole: 50, sway: 0.25 },
  tall: { x: 34, y: 7, w: 35, h: 62, pole: 32, sway: 0.4 },
};
export const swayOf = (f: Flag) => CLOTH[f.shape].sway;
/** Where the pole stands on the picture, as a share of its width. */
export const poleAt = (f: Flag) => CLOTH[f.shape].pole / 100;

function outline(shape: Shape, x: number, y: number, w: number, h: number): Path2D {
  const p = new Path2D();
  if (shape === "swallow") for (const [a, b] of [[0, 0], [1, 0], [0.74, 0.5], [1, 1], [0, 1]]) p.lineTo(x + a * w, y + b * h);
  else if (shape === "pennon") for (const [a, b] of [[0, 0], [1, 0.42], [1, 0.58], [0, 1]]) p.lineTo(x + a * w, y + b * h);
  else p.rect(x, y, w, h);
  p.closePath();
  return p;
}

export interface FlagPicture { flag: Flag; /** The army's colour, for the border. */ team: string; general?: boolean; /** A small plate under the flag, such as "MG". */ label?: string }

/** Paint the flag with its pole and a border in the team's colour, on a square of `size` pixels. */
export function paintFlag(g: CanvasRenderingContext2D, size: number, { flag: f, team, general, label }: FlagPicture) {
  const { x, y, w, h, pole } = CLOTH[f.shape], cloth = outline(f.shape, x, y, w, h), foot = label ? 72 : 99;
  g.save();
  g.scale(size / 100, size / 100);
  g.lineJoin = "round";
  g.fillStyle = "#1c140c";
  g.fillRect(pole - 1.7, 6, 3.4, foot - 6);
  g.fillStyle = general ? "#ffd24a" : "#7a5a38";
  g.fillRect(pole - 0.9, 6, 1.8, foot - 7);
  if (f.shape === "hung") {
    g.fillStyle = "#1c140c";
    g.fillRect(x - 4, y - 4.5, w + 8, 3.6);
  }
  g.strokeStyle = "#0b0b0bcc";
  g.lineWidth = 11;
  g.stroke(cloth);
  g.strokeStyle = team;
  g.lineWidth = 8.5;
  g.stroke(cloth);
  g.save();
  g.clip(cloth);
  g.translate(x, y);
  for (const p of f.paint) p(g, w, h);
  g.restore();
  // A thin dark line keeps a red flag apart from a red outline.
  g.strokeStyle = "#0b0b0bb0";
  g.lineWidth = 1.1;
  g.stroke(cloth);
  finial(g, pole, general ? "star" : f.top);
  if (label) {
    g.font = "bold 19px system-ui, sans-serif";
    const wide = Math.max(34, Math.min(92, g.measureText(label).width + 12)), left = Math.max(2, Math.min(98 - wide, x + w / 2 - wide / 2));
    g.fillStyle = "#0b0b0bcc";
    g.beginPath();
    g.roundRect(left - 1.5, 69.5, wide + 3, 26, 6);
    g.fill();
    g.fillStyle = team;
    g.beginPath();
    g.roundRect(left, 71, wide, 23, 5);
    g.fill();
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(label, left + wide / 2, 83.3, wide - 6);
  }
  g.restore();
}

function finial(g: CanvasRenderingContext2D, x: number, top: Top | "star") {
  const gold = "#f2c84b";
  if (top === "star") return star("#ffd24a", 0, 0, 0.085, 5)(translated(g, x, 7), 100, 100), g.restore();
  if (top === "eagle") return emblem("eagle-emblem", gold, 0.17, 0, 0)(translated(g, x, 5), 100, 100), g.restore();
  g.fillStyle = top === "ball" ? gold : "#d9dde2";
  g.beginPath();
  if (top === "ball") g.arc(x, 4.5, 3, 0, 7);
  else if (top === "spear") for (const [dx, y] of [[0, 0], [2.6, 5], [0, 9], [-2.6, 5]]) g.lineTo(x + dx, y);
  else if (top === "tails") {
    g.fillStyle = "#1d1a17";
    g.moveTo(x, 1);
    g.quadraticCurveTo(x - 9, 8, x - 6, 24);
    g.quadraticCurveTo(x, 14, x + 6, 24);
    g.quadraticCurveTo(x + 9, 8, x, 1);
  }
  g.fill();
}
function translated(g: CanvasRenderingContext2D, x: number, y: number) {
  g.save();
  g.translate(x, y);
  return g;
}
