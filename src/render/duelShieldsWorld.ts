/** More shields: Egyptian, Gallic, Indian and Persian buckler, Han Chinese and Plains. Same rules as duelShields.ts: face towards +Z. */
import * as THREE from "three";
import type { Look, Shield } from "./duelLook";
import { add, board, css, drawEmblem, oval, planks, rim, SHIELD_SIZE, subdivide } from "./duelShields";
import * as M from "./human/materials";

const PI = Math.PI;
type Painter = (c: CanvasRenderingContext2D, w: number, h: number) => void;

/** A board of any outline (points in metres, going round), bent by `depth`, with a painted face, a wooden back and a rim. */
export function cutBoard(g: THREE.Group, name: string, pts: [number, number][], hw: number, hh: number, depth: (x: number, y: number) => number, paint: Painter, edge: M.Stuff, rough = 0.75, edgeR = 0.009) {
  const face = subdivide(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), 1), 3), p = face.attributes.position, uv = face.attributes.uv, W = 768, H = Math.round((768 * hh) / hw);
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, (p.getX(i) / hw + 1) / 2, (p.getY(i) / hh + 1) / 2);
    p.setZ(i, depth(p.getX(i), p.getY(i)));
  }
  face.computeVertexNormals();
  add(g, face, M.painted(name, W, H, (c) => paint(c, W, H), rough));
  add(g, face.clone().translate(0, 0, -0.011), new THREE.MeshStandardMaterial({ color: "#7a5836", roughness: 0.85, side: THREE.BackSide }));
  add(g, rim(pts.map(([x, y]) => new THREE.Vector3(x, y, depth(x, y) - 0.005)), edgeR), edge);
}
/** Short strokes all lying the same way, for hide with the hair left on. */
export function hairs(c: CanvasRenderingContext2D, w: number, h: number, n = 8000) {
  for (let i = 0; i < n; i++) {
    const x = Math.abs(Math.sin(i * 12.99) * 43758.5) % w, y = Math.abs(Math.sin(i * 78.2) * 12543.1) % h;
    c.strokeStyle = i % 2 ? "rgba(255,250,235,0.13)" : "rgba(20,10,5,0.12)";
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 2, y + 18);
    c.stroke();
  }
}
function patches(c: CanvasRenderingContext2D, spots: [number, number, number][]) {
  for (const [x, y, r] of spots) {
    c.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * PI * 2, q = r * (1 + 0.22 * Math.sin(a * 3 + x) + 0.12 * Math.sin(a * 7 + x * 2));
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 1.2);
    }
    c.fill();
  }
}
export const handle = (g: THREE.Group, long: number, upright = true) => add(g, new THREE.CylinderGeometry(0.013, 0.013, long, 10).rotateZ(upright ? 0 : PI / 2), M.wood("#6b4a2d"), 0, 0, -0.04);

/** Builds the shields listed here; returns null for the ones in duelShields.ts. */
export function worldShield(kind: Shield, color: string, trim: string, emblem: Look["emblem"]): THREE.Group | null {
  const g = new THREE.Group();
  if (kind === "arched") {
    // Egypt: cowhide stretched over a wooden frame, round at the top and square at the bottom.
    const { hw, hh } = SHIELD_SIZE.arched, pts: [number, number][] = [], arch = hh - hw * 0.95;
    for (let i = 0; i <= 26; i++) pts.push([-hw * Math.cos((i / 26) * PI), arch + hw * 0.95 * Math.sin((i / 26) * PI)]);
    for (let i = 1; i <= 12; i++) pts.push([hw * (1 - 0.1 * (i / 12)), arch - (arch + hh) * (i / 12)]);
    for (let i = 1; i <= 8; i++) pts.push([hw * 0.9 * (1 - i / 4), -hh]);
    for (let i = 1; i < 12; i++) pts.push([-hw * (0.9 + 0.1 * (i / 12)), -hh + (arch + hh) * (i / 12)]);
    cutBoard(g, `arched-${color}`, pts, hw, hh, (x) => 0.02 - 0.3 * x * x, (c, w, h) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#3a2014";
      patches(c, [[170, h * 0.42, 120], [560, h * 0.5, 165], [230, h * 0.76, 130], [600, h * 0.85, 100], [420, h * 0.22, 95]]);
      hairs(c, w, h);
    }, M.leather("#5a3a22"), 0.85, 0.0115);
    // Boss near the top, as in the tomb paintings.
    add(g, new THREE.SphereGeometry(0.055, 26, 12, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.45), M.metal("#b98445", 0.8), 0, hh * 0.42, 0.018);
    handle(g, 0.6);
    return g;
  }
  if (kind === "thureos") {
    // Gaul: tall flat oval of planks with a long wooden spine swelling over the hand, and an iron strap boss.
    const { hw, hh } = SHIELD_SIZE.thureos, bend = (x: number) => 0.014 - 0.12 * x * x, { front, back } = board(hw, hh, bend, true, 0.012);
    add(g, front, M.painted(`thureos-${color}-${trim}`, 768, 1400, (c) => {
      planks(c, 768, 1400, color, 6);
      // Mirrored curling tendrils in the La Tène manner.
      c.strokeStyle = css(trim);
      c.lineCap = "round";
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const [r, x, y] of [[92, 175, 210], [66, 205, 430]]) {
        c.lineWidth = r * 0.24;
        c.beginPath();
        for (let i = 0; i <= 50; i++) {
          const t = (i / 50) * PI * 3.3, q = r * (1 - i / 62);
          c.lineTo(384 + sx * (x + Math.cos(t) * q), 700 + sy * (y + Math.sin(t) * q));
        }
        c.stroke();
      }
      c.lineWidth = 16;
      c.beginPath();
      c.ellipse(384, 700, 345, 655, 0, 0, PI * 2);
      c.stroke();
    }, 0.72));
    add(g, back, M.wood("#7a5836"));
    add(g, rim(oval(hw, hh, bend), 0.0105), M.leather("#6a4a2d"));
    const iron = M.metal("#80868c", 0.6);
    add(g, new THREE.SphereGeometry(1, 24, 16).scale(0.028, hh * 0.78, 0.02), M.wood("#9a744a"), 0, 0, 0.014);
    add(g, new THREE.SphereGeometry(1, 24, 14, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(0.058, 0.13, 0.05), iron, 0, 0, 0.014);
    add(g, new THREE.BoxGeometry(0.3, 0.085, 0.004), iron, 0, 0, 0.013);
    for (const x of [-0.125, 0.125]) for (const y of [-0.026, 0.026]) add(g, new THREE.SphereGeometry(0.0065, 8, 6), iron, x, y, 0.016);
    handle(g, 0.3, false);
    return g;
  }
  if (kind === "dhal") {
    // India and the Near East: a small domed shield of lacquered hide or steel, with four bosses.
    const { hw, hh } = SHIELD_SIZE.dhal, dome = (x: number, y: number) => 0.075 * (1 - (x * x + y * y) / (hw * hw)) + 0.012 * ((x * x + y * y) / (hw * hw)) ** 4, { front, back } = board(hw, hh, dome, true, 0.008);
    const gold = M.metal(trim, 0.88);
    add(g, front, M.painted(`dhal-${color}-${trim}-${emblem}`, 1024, 1024, (c) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, 1024, 1024);
      c.strokeStyle = c.fillStyle = css(trim);
      if (emblem === "sun") {
        c.save();
        c.translate(512, 512);
        c.scale(0.5, 0.5);
        c.translate(-512, -512);
        drawEmblem(c, "sun", 1024, 1024, trim, trim);
        c.restore();
      }
      // Border of leaves between two lines.
      for (const r of [390, 470]) {
        c.lineWidth = 9;
        c.beginPath();
        c.arc(512, 512, r, 0, PI * 2);
        c.stroke();
      }
      for (let i = 0; i < 30; i++) {
        const a = (i / 30) * PI * 2;
        c.beginPath();
        c.ellipse(512 + Math.cos(a) * 430, 512 + Math.sin(a) * 430, 27, 11, a + 0.9, 0, PI * 2);
        c.fill();
      }
    }, 0.34));
    add(g, back, M.leather("#5a2a20"));
    add(g, rim(oval(hw, hh, dome), 0.0075), gold);
    for (const [x, y] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      add(g, new THREE.SphereGeometry(0.019, 16, 8, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), gold, x * 0.068, y * 0.068, dome(0.068, 0.068) - 0.001);
      add(g, new THREE.TorusGeometry(0.0215, 0.0032, 6, 20), gold, x * 0.068, y * 0.068, dome(0.068, 0.068));
    }
    handle(g, 0.16);
    return g;
  }
  if (kind === "lacquer") {
    // Han China: lacquered wood, straight sides pinched in the middle, painted with curling clouds.
    const { hw, hh } = SHIELD_SIZE.lacquer, n = 14, right: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const v = 1 - (2 * i) / n;
      right.push([hw * (0.86 + 0.14 * Math.abs(Math.sin(v * PI)) - 0.12 * Math.exp(-((v / 0.13) ** 2))), hh * v * 0.9]);
    }
    const top: [number, number][] = [[-0.5, 0.96], [-0.2, 0.93], [0, 1], [0.2, 0.93], [0.5, 0.96]].map(([x, y]) => [x * hw, y * hh]);
    const pts: [number, number][] = [...top, ...right, ...top.map(([x, y]): [number, number] => [-x, -y]), ...right.map(([x, y]): [number, number] => [-x, -y])];
    cutBoard(g, `lacquer-${color}-${trim}`, pts, hw, hh, (x) => 0.045 - 0.55 * x * x, (c, w, h) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, w, h);
      c.strokeStyle = css(trim);
      c.lineCap = "round";
      for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
        const y = h * (0.13 + i * 0.148), s = i % 2 ? 1 : -1;
        c.lineWidth = 15;
        c.beginPath();
        for (let k = 0; k <= 44; k++) {
          const t = (k / 44) * PI * 2.9, q = 78 * (1 - k / 52);
          c.lineTo(w / 2 + sx * (190 + Math.cos(t) * q), y + s * Math.sin(t) * q);
        }
        c.stroke();
        c.lineWidth = 9;
        c.beginPath();
        c.moveTo(w / 2 + sx * 268, y);
        c.quadraticCurveTo(w / 2 + sx * 330, y + s * 60, w / 2 + sx * 110, y + h * 0.075);
        c.stroke();
      }
      c.lineWidth = 12;
      c.strokeRect(w * 0.13, h * 0.06, w * 0.74, h * 0.88);
    }, { mat: M.plain("#1a0f0e", 0.3), size: 0.3 }, 0.3);
    add(g, new THREE.SphereGeometry(1, 20, 14).scale(0.017, hh * 0.82, 0.016), M.plain("#1a0f0e", 0.3), 0, 0, 0.045);
    add(g, new THREE.SphereGeometry(1, 22, 14, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(0.05, 0.085, 0.045), M.metal("#8c7440", 0.75), 0, 0, 0.045);
    handle(g, 0.3);
    return g;
  }
  if (kind === "hide") {
    // Plains: thick smoked bull hide, painted, with red cloth and eagle feathers along the lower edge.
    const { hw, hh } = SHIELD_SIZE.hide, curve = (x: number, y: number) => 0.012 + 0.032 * (1 - (x * x + y * y) / (hw * hw)), { front, back } = board(hw, hh, curve, true, 0.014);
    add(g, front, M.painted(`plains-${color}-${trim}`, 1024, 1024, (c) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, 1024, 1024);
      // Sky above, earth below, a sun and hail between: plain signs, not a copy of any man's own shield.
      c.fillStyle = css(trim);
      c.beginPath();
      c.arc(512, 512, 512, PI * 1.14, PI * 1.86);
      c.fill();
      c.fillStyle = "#7d221a";
      c.beginPath();
      c.arc(512, 560, 128, 0, PI * 2);
      c.fill();
      for (let i = 0; i < 26; i++) {
        c.fillStyle = "#2a2320";
        c.beginPath();
        c.arc(150 + (i % 9) * 90 + (Math.floor(i / 9) % 2) * 45, 780 + Math.floor(i / 9) * 62, 13, 0, PI * 2);
        c.fill();
      }
      for (let i = 0; i < 260; i++) {
        c.fillStyle = `rgba(40,22,8,${0.03 + 0.05 * Math.abs(Math.sin(i * 3.3))})`;
        c.beginPath();
        c.arc(Math.abs(Math.sin(i * 12.9) * 43758) % 1024, Math.abs(Math.sin(i * 78.2) * 9543) % 1024, 6 + 30 * Math.abs(Math.sin(i)), 0, PI * 2);
        c.fill();
      }
    }, 0.86));
    add(g, back, M.leather("#8a6a45"));
    add(g, rim(oval(hw, hh, () => 0.006), 0.009), M.cloth("#8a1f1a", "wool"));
    const white = M.fur("#ece5d6", "none", true), dark = M.fur("#2a211b", "none", true);
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.1, x = Math.sin(a) * hw * 0.98, y = -Math.cos(a) * hh * 0.98;
      for (const [from, to, mat] of [[0, 0.15, white], [0.145, 0.21, dark]] as const) {
        const geo = new THREE.PlaneGeometry(0.036, to - from, 2, 5).translate(0, -(from + to) / 2, 0), p = geo.attributes.position;
        for (let v = 0; v < p.count; v++) {
          const t = -p.getY(v) / 0.21;
          p.setX(v, p.getX(v) * Math.min(1, 0.25 + t * 4) * (t > 0.95 ? 0.35 : 1));
          p.setZ(v, 0.014 * t * t);
        }
        geo.computeVertexNormals();
        add(g, geo, mat, x, y, 0.006 + (i % 2) * 0.004).rotation.z = a * 0.35;
      }
    }
    add(g, new THREE.TorusGeometry(0.055, 0.006, 6, 18).scale(1, 1, 3).rotateY(PI / 2), M.leather("#5a3a22"), 0.04, -0.02, -0.06);
    add(g, new THREE.CapsuleGeometry(0.01, 0.1, 4, 8), M.leather("#5a3a22"), -0.16, 0, -0.03);
    return g;
  }
  return null;
}
