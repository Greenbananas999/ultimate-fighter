/** The living war map: paper underneath, then the front line, the moving counters and the fighting. It only shows what the simulation worked out. */
import type { FrontOrder } from "../../data/fronts";
import { UNIT_FIELDS, type Round, type Snap } from "../../sim/front/round";
import { isDay, STATUSES, weatherAt, type Clash, type Unit } from "../../sim/front/state";
import type { World } from "../../sim/front/world";
import { arrow, drawCounter, INK, SIDE_INK } from "./counters";
import { FrontLine } from "./frontLine";
import { contours, lines, paintGround } from "./paper";

export interface Scene { units: Unit[]; a: Snap; b: Snap; /** 0 = at the first picture, 1 = at the second. */ t: number; hour: number; /** Big arrows for these orders, this strongly. */ plans?: { orders: [FrontOrder[], FrontOrder[]]; alpha: number }; /** Unit under the mouse and units to pick out. */ hover: number; marked: Set<number> }
interface Spot { i: number; x: number; y: number }

export class WarMap {
  readonly canvas = document.createElement("canvas");
  private still = document.createElement("canvas");
  private g = this.canvas.getContext("2d")!;
  private ground: HTMLCanvasElement;
  private lineOf: FrontLine;
  private hills: { thin: Path2D; thick: Path2D };
  private rivers: { big: Path2D; small: Path2D };
  private roads: { big: Path2D; small: Path2D };
  private scale = 1; private ox = 0; private oy = 0; private least = 1;
  private stale = true;
  private spots: Spot[] = [];
  private fights: { clash: Clash; x: number; y: number }[] = [];
  private frame = new ResizeObserver(() => this.fit());
  private dpr = Math.min(2, window.devicePixelRatio || 1);
  /** Told where the mouse is, and what was clicked. */
  onHover: (unit: number, clash: Clash | null, x: number, y: number) => void = () => {};
  onPick: (clash: Clash | null, unit: number) => void = () => {};

  constructor(private box: HTMLElement, private w: World, /** Pixels covered by panels on the left and right. */ private side: number) {
    const r = w.region;
    this.ground = paintGround(r);
    this.hills = contours(r);
    this.rivers = { big: lines(r.rivers.filter((v) => v.big).flatMap((v) => v.paths)), small: lines(r.rivers.filter((v) => !v.big).flatMap((v) => v.paths)) };
    this.roads = { big: lines(r.roads.filter((v) => v.big).map((v) => v.path)), small: lines(r.roads.filter((v) => !v.big).map((v) => v.path)) };
    this.lineOf = new FrontLine(w);
    box.append(this.canvas);
    this.frame.observe(box);
    this.fit();
    this.mouse();
  }
  dispose() {
    this.frame.disconnect();
    this.canvas.remove();
  }
  private fit() {
    const wide = this.box.clientWidth, tall = this.box.clientHeight, [kw, kh] = this.w.region.km, side = wide > 1000 ? this.side : 0, top = 92, foot = 32;
    this.canvas.width = this.still.width = wide * this.dpr;
    this.canvas.height = this.still.height = tall * this.dpr;
    this.canvas.style.width = `${wide}px`;
    this.canvas.style.height = `${tall}px`;
    this.least = Math.min((wide - side * 2) / kw, (tall - top - foot) / kh);
    this.scale = this.least;
    this.ox = (wide - kw * this.scale) / 2;
    this.oy = top + (tall - top - foot - kh * this.scale) / 2;
    this.stale = true;
  }
  overview() {
    this.fit();
  }
  /** Bring a spot (in kilometres) to the middle, at least this much closer than the whole map. */
  lookAt(x: number, y: number, closer = 1) {
    this.scale = Math.max(this.scale, this.least * closer);
    this.ox = this.box.clientWidth / 2 - x * this.scale;
    this.oy = this.box.clientHeight / 2 - y * this.scale;
    this.stale = true;
  }
  private mouse() {
    let drag: { x: number; y: number; moved: boolean } | null = null;
    const c = this.canvas, at = (e: MouseEvent) => { const b = c.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    c.addEventListener("wheel", (e) => {
      e.preventDefault();
      const p = at(e), k = Math.exp(-e.deltaY * 0.0014), next = Math.max(this.least * 0.8, Math.min(this.least * 9, this.scale * k)), real = next / this.scale;
      this.ox = p.x - (p.x - this.ox) * real;
      this.oy = p.y - (p.y - this.oy) * real;
      this.scale = next;
      this.stale = true;
    }, { passive: false });
    c.addEventListener("pointerdown", (e) => {
      drag = { ...at(e), moved: false };
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener("pointermove", (e) => {
      const p = at(e);
      if (drag) {
        if (Math.hypot(p.x - drag.x, p.y - drag.y) > 3 || drag.moved) (this.ox += p.x - drag.x), (this.oy += p.y - drag.y), (drag = { ...p, moved: true }), (this.stale = true);
        return;
      }
      const f = this.fightAt(p.x, p.y), u = f ? -1 : this.unitAt(p.x, p.y);
      c.style.cursor = f || u >= 0 ? "pointer" : "grab";
      this.onHover(u, f, e.clientX, e.clientY);
    });
    c.addEventListener("pointerup", (e) => {
      const p = at(e);
      if (drag && !drag.moved) this.onPick(this.fightAt(p.x, p.y), this.unitAt(p.x, p.y));
      drag = null;
    });
    c.addEventListener("pointerleave", () => this.onHover(-1, null, 0, 0));
  }
  private unitAt(x: number, y: number): number {
    const s = this.size();
    for (let k = this.spots.length - 1; k >= 0; k--) { const p = this.spots[k]; if (Math.abs(p.x - x) < s * 0.85 && Math.abs(p.y - y) < s * 0.65) return p.i; }
    return -1;
  }
  private fightAt = (x: number, y: number) => this.fights.find((f) => Math.hypot(f.x - x, f.y - y) < 13)?.clash ?? null;
  private size() {
    return Math.max(13, Math.min(24, this.w.front.hexKm * this.scale * 0.5));
  }
  private X = (km: number) => this.ox + km * this.scale;
  private Y = (km: number) => this.oy + km * this.scale;

  /** The parts that never change, redrawn only when the view moves. */
  private drawStill() {
    const g = this.still.getContext("2d")!, { w, scale: s } = this, [kw, kh] = w.region.km, d = this.dpr, px = 1 / s;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.fillStyle = "#1b1610";
    g.fillRect(0, 0, this.still.width, this.still.height);
    g.fillStyle = "#f1e9d2";
    g.fillRect(this.ox - 8, this.oy - 8, kw * s + 16, kh * s + 16);
    g.imageSmoothingQuality = "high";
    g.drawImage(this.ground, this.ox, this.oy, kw * s, kh * s);
    g.save();
    g.beginPath();
    g.rect(this.ox, this.oy, kw * s, kh * s);
    g.clip();
    g.setTransform(d * s, 0, 0, d * s, d * this.ox, d * this.oy);
    g.lineJoin = g.lineCap = "round";
    const line = (p: Path2D, color: string, width: number) => ((g.strokeStyle = color), (g.lineWidth = width * px), g.stroke(p));
    const near = Math.min(1.8, Math.sqrt(s / this.least));
    line(this.hills.thin, "rgba(136,92,48,.22)", 0.7);
    line(this.hills.thick, "rgba(136,92,48,.42)", 0.9);
    line(this.rivers.small, "#6f9fb8", 1.5 * near);
    line(this.rivers.big, "#5b90ad", 3.6 * near);
    line(this.rivers.big, "#8fbbd0", 2.2 * near);
    line(this.roads.small, "rgba(120,84,56,.55)", 0.9 * near);
    line(this.roads.big, "rgba(96,58,36,.85)", 2.5 * near);
    line(this.roads.big, "#d8a05a", 1.3 * near);
    g.restore();
    g.strokeStyle = INK;
    g.lineWidth = 1.2;
    g.strokeRect(this.ox - 3, this.oy - 3, kw * s + 6, kh * s + 6);
    this.trenches(g);
    this.scaleBar(g);
    this.stale = false;
  }
  /** Lines dug before the battle: the toothed line used on old trench maps. */
  private trenches(g: CanvasRenderingContext2D) {
    const f = this.w.front, perLon = 111.32 * Math.cos((((f.region.south + f.region.north) / 2) * Math.PI) / 180);
    g.strokeStyle = "rgba(60,40,28,.6)";
    g.lineWidth = 1.2;
    for (const b of f.belts) {
      const p = b.course.map(([la, lo]) => [this.X((lo - f.region.west) * perLon), this.Y((f.region.north - la) * 111.32)]);
      g.beginPath();
      for (let i = 1; i < p.length; i++) {
        const [ax, ay] = p[i - 1], [bx, by] = p[i], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(len / 9)), nx = -(by - ay) / len, ny = (bx - ax) / len;
        for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, y = ay + ((by - ay) * k) / n, o = k % 2 ? 2.5 : -2.5; i === 1 && !k ? g.moveTo(x + nx * o, y + ny * o) : g.lineTo(x + nx * o, y + ny * o); }
      }
      g.stroke();
    }
  }
  private scaleBar(g: CanvasRenderingContext2D) {
    const km = [2, 5, 10, 20, 50, 100].find((k) => k * this.scale > 70) ?? 100, x = this.X(0) + 14, y = this.Y(this.w.region.km[1]) - 16, l = km * this.scale;
    g.fillStyle = "rgba(244,236,214,.85)";
    g.fillRect(x - 6, y - 16, l + 12, 24);
    g.strokeStyle = g.fillStyle = INK;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y - 4), g.lineTo(x, y), g.lineTo(x + l, y), g.lineTo(x + l, y - 4);
    g.stroke();
    g.font = "11px Georgia, serif";
    g.textAlign = "center";
    g.fillText(`${km} km`, x + l / 2, y - 4);
  }

  draw(v: Scene, now: number) {
    if (this.stale) this.drawStill();
    const { g, w, scale: s } = this, d = this.dpr, [kw, kh] = w.region.km, cut = { x: this.ox, y: this.oy, w: kw * s, h: kh * s };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.still, 0, 0);
    g.setTransform(d, 0, 0, d, 0, 0);
    g.save();
    g.beginPath();
    g.rect(cut.x, cut.y, cut.w, cut.h);
    g.clip();
    this.sky(v.hour);
    // Territory and the front line.
    this.lineOf.set(v.a.owner, v.b.owner, v.t);
    g.save();
    g.setTransform(d * s, 0, 0, d * s, d * this.ox, d * this.oy);
    g.lineJoin = g.lineCap = "round";
    for (const k of [0, 1] as const) (g.fillStyle = k ? "rgba(196,52,36,.15)" : "rgba(38,104,190,.17)"), g.fill(this.lineOf.area(k));
    const bold = Math.min(1.7, Math.sqrt(s / this.least));
    for (const k of [0, 1] as const) (g.strokeStyle = SIDE_INK[k]), (g.lineWidth = (3.4 * bold) / s), g.stroke(this.lineOf.edge(k ? 0.17 : -0.17));
    g.restore();
    this.places(v);
    this.units(v, now);
    this.clashes(v, now);
    this.night(v.hour, cut);
    g.restore();
  }
  private sky(hour: number) {
    const sky = weatherAt(this.w.front, hour).sky, tint = { snow: "rgba(255,255,255,.34)", fog: "rgba(214,214,208,.32)", rain: "rgba(96,112,126,.2)", mud: "rgba(110,88,60,.16)", smoke: "rgba(66,58,50,.26)", cloud: "rgba(120,124,124,.1)", heat: "rgba(255,214,120,.08)", clear: "" }[sky];
    if (!tint) return;
    this.g.fillStyle = tint;
    this.g.fillRect(this.ox, this.oy, this.w.region.km[0] * this.scale, this.w.region.km[1] * this.scale);
  }
  /** Dusk and dawn fade in over an hour. */
  private night(hour: number, c: { x: number; y: number; w: number; h: number }) {
    const f = this.w.front, h = Math.floor(hour), a = isDay(f, h) ? 0 : 1, b = isDay(f, h + 1) ? 0 : 1, dark = a + (b - a) * (hour - h);
    if (!dark) return;
    this.g.fillStyle = `rgba(14,20,52,${0.3 * dark})`;
    this.g.fillRect(c.x, c.y, c.w, c.h);
  }
  private places(v: Scene) {
    const { g, w } = this, zoom = this.scale / this.least, k = Math.min(1.35, 0.9 + zoom * 0.1);
    g.textBaseline = "middle";
    g.lineJoin = "round";
    for (const p of [...w.places].sort((a, b) => a.size + a.worth - b.size - b.worth)) {
      if (!p.worth && ((p.size === 0 && zoom < 1.8) || (p.size === 1 && zoom < 1.25))) continue;
      const x = this.X(p.x), y = this.Y(p.y), side = v.b.owner[p.hex] as 0 | 1, r = 2 + p.size * 0.7, px = Math.round((10 + p.size * 1.6 + (p.worth ? 1.5 : 0)) * k);
      if (p.worth) {
        const R = r + 3.5;
        g.fillStyle = SIDE_INK[side];
        g.strokeStyle = "#f7efd8";
        g.lineWidth = 1.6;
        star(g, x, y, R + 3);
        g.fill();
        g.stroke();
      } else {
        g.fillStyle = "#3a2c1e";
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      g.font = `${p.size >= 3 || p.worth ? "700" : "400"} ${px}px Georgia, "Times New Roman", serif`;
      g.textAlign = "left";
      g.lineWidth = 3.2;
      g.strokeStyle = "rgba(246,238,216,.9)";
      const tx = x + r + (p.worth ? 7 : 4);
      g.strokeText(p.name, tx, y);
      g.fillStyle = INK;
      g.fillText(p.name, tx, y);
    }
  }
  private units(v: Scene, now: number) {
    const { g } = this, size = this.size(), A = v.a.units, B = v.b.units, N = UNIT_FIELDS, spots: (Spot & { u: Unit; status: string; men: number; cut: boolean })[] = [];
    for (const u of v.units) {
      const k = u.i * N, sa = STATUSES[A[k + 7]], sb = STATUSES[B[k + 7]];
      if (sa === "coming" || sa === "gone" || (sb === "gone" && v.t > 0.5)) continue;
      const jump = Math.hypot(B[k] - A[k], B[k + 1] - A[k + 1]) > this.w.front.hexKm * 6 ? Math.round(v.t) : v.t;
      spots.push({ i: u.i, u, x: this.X(A[k] + (B[k] - A[k]) * jump), y: this.Y(A[k + 1] + (B[k + 1] - A[k + 1]) * jump), status: sb, men: B[k + 2] / u.men0, cut: !!B[k + 8] });
    }
    // Counters that would cover each other lean apart.
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
      const p = spots[i], q = spots[j], dx = q.x - p.x, dy = q.y - p.y, ox = size * 1.35 - Math.abs(dx), oy = size * 1.15 - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) { const m = (ox / 2) * (dx >= 0 ? 1 : -1) * 0.7; (p.x -= m), (q.x += m); } else { const m = (oy / 2) * (dy >= 0 ? 1 : -1) * 0.7; (p.y -= m), (q.y += m); }
    }
    if (v.plans && v.plans.alpha > 0) this.plans(v, spots);
    const at = new Map(spots.map((p) => [p.i, p]));
    // Attacks lean on the enemy: an arrow from every attacker to the ground he wants.
    for (const c of v.b.clashes) for (const i of c.attackers) {
      const p = at.get(i);
      if (!p) continue;
      const x = this.X(this.w.x[c.hex]), y = this.Y(this.w.y[c.hex]), pulse = 0.5 + 0.5 * Math.sin(now / 260 + i);
      g.fillStyle = SIDE_INK[c.side];
      g.globalAlpha = 0.5 + 0.3 * pulse;
      arrow(g, p.x, p.y, p.x + (x - p.x) * (0.86 + 0.1 * pulse), p.y + (y - p.y) * (0.86 + 0.1 * pulse), size * 0.38, 0);
      g.fill();
      g.globalAlpha = 1;
    }
    this.spots = spots;
    for (const p of spots) drawCounter(g, p.x, p.y, size, { side: p.u.side, kind: p.u.kind, label: p.u.short, men: p.men, broken: p.status === "broken", spent: p.status === "spent", cut: p.cut, hot: p.i === v.hover || v.marked.has(p.i) });
  }
  /** What each general means to do, as big arrows from his divisions to where they were sent. */
  private plans(v: Scene, spots: { u: Unit; x: number; y: number }[]) {
    const { g, w } = this;
    for (const side of [0, 1] as const) for (const o of v.plans!.orders[side]) {
      if (o.do !== "attack" && o.do !== "surround" && o.do !== "withdraw") continue;
      const goal = w.places.find((p) => p.id === o.at), next = w.places.find((p) => p.id === o.then), groups = new Map<string, { x: number; y: number }[]>();
      for (const p of spots) if (p.u.side === side && (o.who.includes(p.u.id) || o.who.includes(p.u.division))) groups.set(p.u.division, [...(groups.get(p.u.division) ?? []), p]);
      if (!goal) continue;
      g.fillStyle = SIDE_INK[side];
      g.globalAlpha = v.plans!.alpha * (o.do === "withdraw" ? 0.22 : o.effort === "main" ? 0.5 : 0.32);
      for (const ps of groups.values()) {
        const x = ps.reduce((n, p) => n + p.x, 0) / ps.length, y = ps.reduce((n, p) => n + p.y, 0) / ps.length, wide = o.effort === "main" ? 15 : 9;
        arrow(g, x, y, this.X(goal.x), this.Y(goal.y), wide);
        g.fill();
      }
      if (next) arrow(g, this.X(goal.x), this.Y(goal.y), this.X(next.x), this.Y(next.y), o.effort === "main" ? 11 : 7), g.fill();
    }
    g.globalAlpha = 1;
  }
  private clashes(v: Scene, now: number) {
    const { g } = this;
    this.fights = v.b.clashes.map((clash) => {
      const def = this.spots.filter((p) => clash.defenders.includes(p.i)), att = this.spots.filter((p) => clash.attackers.includes(p.i)), m = (ps: Spot[], k: "x" | "y", or: number) => (ps.length ? ps.reduce((n, p) => n + p[k], 0) / ps.length : or), x0 = this.X(this.w.x[clash.hex]), y0 = this.Y(this.w.y[clash.hex]);
      return { clash, x: m(def, "x", x0) * 0.55 + m(att, "x", x0) * 0.45, y: m(def, "y", y0) * 0.55 + m(att, "y", y0) * 0.45 };
    });
    for (const { clash, x, y } of this.fights) {
      const beat = 0.5 + 0.5 * Math.sin(now / 110 + clash.hex * 1.7), r = 7 + beat * 2.5;
      g.save();
      g.translate(x, y);
      g.rotate(((now / 900 + clash.hex) % 7) * 0.2);
      g.fillStyle = beat > 0.5 ? "#ffd34d" : "#ff8a1f";
      g.strokeStyle = "#5a1608";
      g.lineWidth = 1.2;
      burst(g, r);
      g.fill();
      g.stroke();
      g.restore();
    }
  }
  /** Where a cell is on the screen. */
  screen = (hex: number) => ({ x: this.X(this.w.x[hex]), y: this.Y(this.w.y[hex]) });
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; g[i ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath();
}
function burst(g: CanvasRenderingContext2D, r: number) {
  g.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, q = i % 2 ? r * 0.55 : r * (i % 4 ? 0.85 : 1.1); g[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); }
  g.closePath();
}
/** The two pictures either side of a moment in a round. */
export function moment(r: Round, time: number): { a: Snap; b: Snap; t: number } {
  const at = Math.max(0, Math.min(r.snaps.length - 1, time - r.from.hour)), i = Math.min(r.snaps.length - 2, Math.floor(at));
  return { a: r.snaps[i], b: r.snaps[i + 1], t: at - i };
}
