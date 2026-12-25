/** Shields of the second dozen world fighters: Assyrian cone, Benin screen, Inca square, Ethiopian gasha and Highland targe. Face towards +Z. */
import * as THREE from "three";
import type { Shield } from "./duelLook";
import { add, board, css, oval, rim, SHIELD_SIZE } from "./duelShields";
import { cutBoard, handle } from "./duelShieldsWorld";
import * as M from "./human/materials";

const PI = Math.PI;
/** A turned, round shield from [radius, height] pairs, centre first. */
const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 64).rotateX(PI / 2);

/** Builds the shields listed here; returns null for all others. */
export function worldShield2(kind: Shield, color: string, trim: string): THREE.Group | null {
  const g = new THREE.Group();
  if (kind === "cone") {
    // Assyria: a wide bronze-faced cone, beaten in rings, with a grip in the middle.
    const { hw } = SHIELD_SIZE.cone, face = M.metal(color, 0.74), pts: [number, number][] = [];
    for (let i = 0; i <= 60; i++) {
      const v = i / 60;
      pts.push([0.002 + v * hw, 0.13 * (1 - v) ** 1.15 + 0.0035 * Math.max(0, Math.sin(v * PI * 10)) ** 3]);
    }
    const skin = lathe(pts.reverse());
    add(g, skin, face);
    add(g, skin.clone().translate(0, 0, -0.012), new THREE.MeshStandardMaterial({ color: "#6b4a2d", roughness: 0.85, side: THREE.BackSide }));
    add(g, rim(oval(hw, hw, () => 0), 0.0095), M.metal("#8d6a35", 0.7));
    add(g, new THREE.SphereGeometry(0.03, 22, 12, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), face, 0, 0, 0.122);
    // A ring of rosettes near the edge.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2;
      add(g, new THREE.SphereGeometry(0.011, 10, 6, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), face, Math.sin(a) * hw * 0.86, Math.cos(a) * hw * 0.86, 0.014);
    }
    handle(g, 0.2);
    return g;
  }
  if (kind === "gasha") {
    // Ethiopia: thick buffalo hide pressed into a cone with a turned-up brim, and strips of beaten silver.
    const { hw } = SHIELD_SIZE.gasha, pts: [number, number][] = [];
    for (let i = 0; i <= 60; i++) {
      const v = i / 60;
      pts.push([0.002 + v * hw, 0.125 * (1 - Math.min(1, v / 0.84)) ** 1.2 + 0.02 * Math.max(0, (v - 0.84) / 0.16) ** 2 + 0.004 * Math.max(0, Math.sin(v * PI * 7)) ** 2]);
    }
    const skin = lathe(pts.reverse()), silver = M.metal(trim === "#a3271f" ? "#c9ced2" : trim, 0.86), hide = M.leather(color);
    add(g, skin, hide);
    add(g, skin.clone().translate(0, 0, -0.011), new THREE.MeshStandardMaterial({ color: "#4a2f1e", roughness: 0.9, side: THREE.BackSide }));
    add(g, rim(oval(hw, hw, () => 0.02), 0.0075), hide);
    add(g, new THREE.ConeGeometry(0.036, 0.05, 26).rotateX(PI / 2), silver, 0, 0, 0.14);
    const at = (v: number) => 0.125 * (1 - Math.min(1, v / 0.84)) ** 1.2 + 0.006;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2, strip = new THREE.PlaneGeometry(0.02, 0.13, 1, 8), p = strip.attributes.position;
      for (let q = 0; q < p.count; q++) {
        const r = p.getY(q) + 0.135;
        p.setXYZ(q, p.getX(q) * (0.6 + r * 3), r, at(r / hw));
      }
      strip.computeVertexNormals();
      add(g, strip.rotateZ(-a), silver);
      for (const r of [0.2, 0.228]) add(g, new THREE.SphereGeometry(0.0085, 10, 6, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), silver, Math.sin(a + 0.39) * r, Math.cos(a + 0.39) * r, at(r / hw) - 0.002);
    }
    handle(g, 0.18);
    return g;
  }
  if (kind === "screen") {
    // Benin: a broad board of light wood and woven palm, wider at the top, as the brass plaques show it.
    const { hw, hh } = SHIELD_SIZE.screen, pts: [number, number][] = [];
    for (let i = 0; i <= 20; i++) pts.push([-hw * 0.98 + (2 * hw * 0.98 * i) / 20, hh * (0.92 + 0.08 * Math.sin((i / 20) * PI))]);
    for (let i = 1; i <= 14; i++) pts.push([hw * (0.98 - 0.2 * (i / 14) ** 2), hh * (0.92 - 1.72 * (i / 14))]);
    for (let i = 1; i <= 20; i++) pts.push([hw * 0.78 * (1 - i / 10), hh * (-0.8 - 0.2 * Math.sin((i / 20) * PI))]);
    for (let i = 1; i < 14; i++) pts.push([-hw * (0.98 - 0.2 * (1 - i / 14) ** 2), hh * (-0.8 + 1.72 * (i / 14))]);
    cutBoard(g, `screen-${color}-${trim}`, pts, hw, hh, (x) => 0.035 - 0.35 * x * x, (c, w, h) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, w, h);
      // Basket weave, then borders of plaited bands.
      for (let y = 0; y < h; y += 26) for (let x = 0; x < w; x += 52) {
        c.fillStyle = `rgba(${(x / 52 + y / 26) % 2 ? "255,220,160,0.16" : "20,8,2,0.22"})`;
        c.fillRect(x + ((y / 26) % 2) * 26, y, 48, 22);
      }
      c.strokeStyle = css(trim);
      c.lineWidth = 14;
      for (const y of [0.1, 0.17, 0.79, 0.86]) {
        c.beginPath();
        for (let x = 0; x <= w; x += 24) c.lineTo(x, h * y + ((x / 24) % 2 ? 14 : -14));
        c.stroke();
      }
      for (const x of [0.12, 0.88]) c.strokeRect(w * x - 6, h * 0.2, 12, h * 0.56);
    }, M.leather("#3a2114"), 0.82, 0.0105);
    const brass = M.metal(trim, 0.8);
    add(g, new THREE.SphereGeometry(0.062, 26, 12, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.55), brass, 0, 0.03, 0.032);
    for (const y of [-0.26, 0.31]) for (const x of [-0.11, 0.11]) add(g, new THREE.SphereGeometry(0.021, 18, 8, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.6), brass, x, y, 0.029);
    handle(g, 0.4);
    return g;
  }
  if (kind === "square") {
    // Inca: a small board covered in deer hide and feathers, with a cloth hanging below that tangles darts.
    const { hw, hh } = SHIELD_SIZE.square, pts: [number, number][] = [], n = 10;
    for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) {
      const t = (i / n) * 2 - 1;
      pts.push(([[t * hw, hh], [hw, -t * hh], [-t * hw, -hh], [-hw, t * hh]] as [number, number][])[s]);
    }
    const steps = (c: CanvasRenderingContext2D, x: number, y: number, s: number, up: number) => {
      for (let i = 0; i < 4; i++) c.fillRect(x - (4 - i) * s, y - (up > 0 ? (i + 1) * s : -i * s), (4 - i) * 2 * s, s + 1);
    };
    const paint = (c: CanvasRenderingContext2D, w: number, h: number) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#e0b23a";
      c.fillRect(0, 0, w, h * 0.09);
      c.fillRect(0, h * 0.91, w, h * 0.09);
      steps(c, w / 2, h * 0.5, w * 0.085, 1);
      c.fillStyle = "#efe6d2";
      steps(c, w / 2, h * 0.5, w * 0.085, -1);
      c.fillStyle = "#1b1716";
      for (const x of [0.12, 0.88]) for (const y of [0.25, 0.5, 0.75]) c.fillRect(w * x - 26, h * y - 26, 52, 52);
    };
    cutBoard(g, `square-${color}`, pts, hw, hh, () => 0.012, paint, M.leather("#6a4527"), 0.85, 0.0095);
    const cloth = new THREE.PlaneGeometry(hw * 1.84, 0.27, 28, 10).translate(0, -hh - 0.13, 0.004), p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.004 + 0.012 * Math.sin(p.getX(i) * 42) * Math.min(1, (-hh - p.getY(i)) * 6));
    cloth.computeVertexNormals();
    add(g, cloth, M.chequered("#ece4d2", "#1b1716", true));
    const fringe = M.fur("#a3271f", "none", true);
    for (let i = 0; i < 22; i++) add(g, new THREE.ConeGeometry(0.0085, 0.06, 5).rotateX(PI), fringe, (i / 21 - 0.5) * hw * 1.8, -hh - 0.29, 0.004);
    handle(g, 0.18);
    return g;
  }
  if (kind === "targe") {
    // Highlands: two crossed layers of oak under tooled leather, patterned with brass nails round a boss.
    const { hw, hh } = SHIELD_SIZE.targe, flat = (x: number, y: number) => 0.012 - 0.12 * (x * x + y * y), { front, back } = board(hw, hh, flat, true, 0.014);
    add(g, front, M.painted(`targe-${color}`, 1024, 1024, (c) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, 1024, 1024);
      // Tooled rings and interlace, pressed darker into the leather.
      c.strokeStyle = "rgba(20,8,3,0.6)";
      c.lineWidth = 7;
      for (const r of [150, 172, 300, 322, 450, 474]) {
        c.beginPath();
        c.arc(512, 512, r, 0, PI * 2);
        c.stroke();
      }
      for (const phase of [0, PI]) for (const [r, d, n] of [[386, 48, 12], [236, 46, 8]]) {
        c.lineWidth = 11;
        c.beginPath();
        for (let i = 0; i <= 240; i++) {
          const a = (i / 240) * PI * 2, q = r + Math.sin(a * n + phase) * d;
          c.lineTo(512 + Math.cos(a) * q, 512 + Math.sin(a) * q);
        }
        c.stroke();
      }
    }, 0.6));
    add(g, back, M.fur("#7a5a3a", "none", true));
    add(g, rim(oval(hw, hh, flat), 0.0095), M.leather("#3a2114"));
    const brass = M.metal("#c59a4a", 0.86), nails = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0052, 8, 5, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), brass.mat, 24 + 40 + 56 + 36), m = new THREE.Matrix4();
    let i = 0;
    const nail = (x: number, y: number) => nails.setMatrixAt(i++, m.setPosition(x, y, flat(x, y)));
    for (const [r, n] of [[0.078, 24], [0.152, 40], [0.226, 56]]) for (let q = 0; q < n; q++) nail(Math.sin((q / n) * PI * 2) * r, Math.cos((q / n) * PI * 2) * r);
    // Six small rosettes between the rings.
    for (let q = 0; q < 6; q++) for (let s = 0; s < 6; s++) nail(Math.sin((q / 6) * PI * 2) * 0.115 + Math.sin((s / 6) * PI * 2) * 0.018, Math.cos((q / 6) * PI * 2) * 0.115 + Math.cos((s / 6) * PI * 2) * 0.018);
    g.add(nails);
    add(g, new THREE.SphereGeometry(0.046, 28, 14, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.75), brass, 0, 0, 0.011);
    add(g, new THREE.SphereGeometry(0.009, 12, 8), brass, 0, 0, 0.049);
    add(g, new THREE.TorusGeometry(0.055, 0.006, 6, 18).scale(1, 1, 3).rotateY(PI / 2), M.leather("#4a2d1a"), 0.04, -0.02, -0.06);
    add(g, new THREE.CapsuleGeometry(0.01, 0.1, 4, 8), M.leather("#4a2d1a"), -0.16, 0, -0.03);
    return g;
  }
  return null;
}
