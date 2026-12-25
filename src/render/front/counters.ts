/** Unit counters in the style of a staff map: a box with the symbol for its kind of troops, a name, and a bar for the men it has left. */
import type { UnitKind } from "../../data/fronts";

export const INK = "#2a2118", SIDE_INK = ["#1c5aa6", "#b02a1e"] as const;
const PAPER = ["#d3e4f7", "#f7d6cf"] as const;
export interface CounterLook { side: 0 | 1; kind: UnitKind; label: string; /** Share of its men left. */ men: number; broken: boolean; spent: boolean; cut: boolean; hot: boolean }

export function drawCounter(g: CanvasRenderingContext2D, x: number, y: number, s: number, u: CounterLook) {
  const w = s * 1.5, h = s, l = x - w / 2, t = y - h / 2;
  g.save();
  g.globalAlpha = u.broken ? 0.45 : 1;
  g.fillStyle = "rgba(30,20,10,.35)";
  g.fillRect(l + 1.5, t + 2, w, h);
  g.fillStyle = PAPER[u.side];
  g.fillRect(l, t, w, h);
  g.strokeStyle = SIDE_INK[u.side];
  g.lineWidth = u.hot ? 2.4 : 1.4;
  if (u.broken) g.setLineDash([3, 2]);
  g.strokeRect(l, t, w, h);
  g.setLineDash([]);
  g.lineWidth = 1.1;
  g.beginPath();
  const cross = () => (g.moveTo(l, t), g.lineTo(l + w, t + h), g.moveTo(l + w, t), g.lineTo(l, t + h)), oval = () => (g.moveTo(x + w * 0.31, y), g.ellipse(x, y, w * 0.31, h * 0.27, 0, 0, Math.PI * 2));
  if (u.kind === "infantry" || u.kind === "airborne" || u.kind === "airmobile" || u.kind === "mech") cross();
  if (u.kind === "armor" || u.kind === "mech") oval();
  if (u.kind === "recon" || u.kind === "cavalry") g.moveTo(l, t + h), g.lineTo(l + w, t);
  // A pair of wings for parachute troops, rotor blades for those who come by helicopter.
  if (u.kind === "airborne") g.moveTo(x - w * 0.16, t + h - 1), g.quadraticCurveTo(x - w * 0.08, t + h * 0.68, x, t + h - 1), g.quadraticCurveTo(x + w * 0.08, t + h * 0.68, x + w * 0.16, t + h - 1);
  if (u.kind === "airmobile") g.moveTo(x - w * 0.2, t + h * 0.72), g.lineTo(x + w * 0.2, t + h * 0.95), g.lineTo(x + w * 0.2, t + h * 0.72), g.lineTo(x - w * 0.2, t + h * 0.95), g.closePath();
  g.stroke();
  // Men left, as a bar under the box.
  g.fillStyle = "rgba(40,28,16,.55)";
  g.fillRect(l, t + h + 1.5, w, 3);
  g.fillStyle = u.men > 0.7 ? "#2f8f3f" : u.men > 0.45 ? "#d08a12" : "#c22d1c";
  g.fillRect(l, t + h + 1.5, w * Math.max(0.03, u.men), 3);
  if (u.cut) {
    g.strokeStyle = "#d9480f";
    g.lineWidth = 1.8;
    g.setLineDash([4, 3]);
    g.strokeRect(l - 3.5, t - 3.5, w + 7, h + 11);
    g.setLineDash([]);
  }
  if (s >= 13) {
    g.font = `700 ${Math.round(s * 0.62)}px "Arial Narrow", Arial, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "bottom";
    g.lineWidth = 2.6;
    g.lineJoin = "round";
    g.strokeStyle = "rgba(244,236,214,.92)";
    g.strokeText(u.label, x, t - 1);
    g.fillStyle = SIDE_INK[u.side];
    g.fillText(u.label, x, t - 1);
  }
  g.restore();
}

/** A swept arrow, thin at the tail and broad at the head, bending a little to one side. */
export function arrow(g: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, width: number, bend = 0.12) {
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
  if (len < 4) return;
  const mx = (ax + bx) / 2 - dy * bend, my = (ay + by) / 2 + dx * bend, head = Math.min(width * 2.2, len * 0.5), ex = bx - mx, ey = by - my, el = Math.hypot(ex, ey) || 1, ux = ex / el, uy = ey / el, nx = -uy, ny = ux, hx = bx - ux * head, hy = by - uy * head, sx = -dy / len, sy = dx / len;
  g.beginPath();
  g.moveTo(ax + sx * width * 0.18, ay + sy * width * 0.18);
  g.quadraticCurveTo(mx + sx * width * 0.35, my + sy * width * 0.35, hx + nx * width * 0.5, hy + ny * width * 0.5);
  g.lineTo(hx + nx * width * 1.15, hy + ny * width * 1.15);
  g.lineTo(bx, by);
  g.lineTo(hx - nx * width * 1.15, hy - ny * width * 1.15);
  g.lineTo(hx - nx * width * 0.5, hy - ny * width * 0.5);
  g.quadraticCurveTo(mx - sx * width * 0.35, my - sy * width * 0.35, ax - sx * width * 0.18, ay - sy * width * 0.18);
  g.closePath();
}
