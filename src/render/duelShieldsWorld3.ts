/** Shields of the fighters who fill the gaps in time: Shang hide, Macedonian bronze, Anglo-Saxon linden, Maya mat, and a Florida trash can lid. Face towards +Z. */
import * as THREE from "three";
import type { Shield } from "./duelLook";
import { add, board, css, oval, planks, rim, SHIELD_SIZE } from "./duelShields";
import { cutBoard, handle } from "./duelShieldsWorld";
import * as M from "./human/materials";

const PI = Math.PI;
const dome = (r: number) => new THREE.SphereGeometry(r, 26, 14, 0, PI * 2, 0, PI / 2).rotateX(PI / 2);
const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), 64).rotateX(PI / 2);

/** Builds the shields listed here; returns null for all others. */
export function worldShield3(kind: Shield, color: string, trim: string): THREE.Group | null {
  const g = new THREE.Group();
  if (kind === "spined") {
    // Shang: hide stretched on a frame round a central pole, narrower at the top, with tigers face to face.
    const { hw, hh } = SHIELD_SIZE.spined, pts: [number, number][] = [], half = (y: number) => hw * (0.92 - 0.08 * (y / hh)), n = 12;
    for (let i = 0; i < n; i++) pts.push([half(hh) * ((i / n) * 2 - 1), hh * (0.95 + 0.05 * Math.sin((i / n) * PI))]);
    for (let i = 0; i < n; i++) pts.push([half(hh * (1 - (i / n) * 2)), hh * 0.95 * (1 - (i / n) * 2)]);
    for (let i = 0; i < n; i++) pts.push([half(-hh) * (1 - (i / n) * 2), -hh * 0.95]);
    for (let i = 0; i < n; i++) pts.push([-half(hh * ((i / n) * 2 - 1)), hh * 0.95 * ((i / n) * 2 - 1)]);
    const bend = (x: number) => 0.035 - 0.5 * x * x;
    cutBoard(g, `spined-${color}-${trim}`, pts, hw, hh, bend, (c, w, h) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, w, h);
      c.strokeStyle = c.fillStyle = "#17110e";
      c.lineCap = "round";
      c.lineWidth = 16;
      c.strokeRect(46, 46, w - 92, h - 92);
      c.lineWidth = 7;
      c.strokeRect(74, 74, w - 148, h - 148);
      for (const s of [-1, 1]) {
        // A tiger standing up along the pole, tail curled.
        const x = (q: number) => w / 2 + s * q;
        c.lineWidth = 46;
        c.beginPath();
        c.moveTo(x(125), h * 0.28);
        c.bezierCurveTo(x(230), h * 0.4, x(90), h * 0.55, x(165), h * 0.7);
        c.stroke();
        c.lineWidth = 20;
        c.beginPath();
        c.moveTo(x(165), h * 0.7);
        c.bezierCurveTo(x(250), h * 0.82, x(120), h * 0.9, x(95), h * 0.8);
        c.stroke();
        for (const y of [0.36, 0.62]) {
          c.beginPath();
          c.moveTo(x(150), h * y);
          c.lineTo(x(70), h * (y + 0.02));
          c.lineTo(x(64), h * (y + 0.06));
          c.stroke();
        }
        c.beginPath();
        c.ellipse(x(118), h * 0.235, 54, 42, s * 0.4, 0, PI * 2);
        c.fill();
        c.fillStyle = css(color);
        c.beginPath();
        c.arc(x(104), h * 0.226, 11, 0, PI * 2);
        c.fill();
        c.strokeStyle = css(color);
        c.lineWidth = 9;
        for (let i = 0; i < 7; i++) {
          c.beginPath();
          c.moveTo(x(118 + 16 * Math.sin(i)), h * (0.32 + i * 0.052));
          c.lineTo(x(182), h * (0.335 + i * 0.052));
          c.stroke();
        }
        c.strokeStyle = c.fillStyle = "#17110e";
      }
    }, M.leather("#2a1a12"), 0.5, 0.0095);
    add(g, new THREE.CapsuleGeometry(0.013, hh * 1.98, 6, 14), M.wood("#3a2114"), 0, 0, 0.038);
    const bronze = M.metal("#a67c40", 0.72);
    add(g, dome(0.05).scale(1, 1, 0.5), bronze, 0, 0.02, 0.04);
    for (const y of [-0.5, 0.5]) add(g, dome(0.024).scale(1, 1, 0.6), bronze, 0, y * hh, 0.044);
    handle(g, hh * 1.9);
    return g;
  }
  if (kind === "pelta") {
    // Macedon: a shallow bronze bowl without the wide rim of the old hoplite shield, embossed with the star of the kings.
    const { hw } = SHIELD_SIZE.pelta, at = (r: number) => 0.075 * Math.sqrt(Math.max(0, 1 - (r / hw) ** 2 * 0.98)), pts: [number, number][] = [];
    for (let i = 0; i <= 50; i++) pts.push([0.002 + (1 - i / 50) * (hw - 0.002), at((1 - i / 50) * hw)]);
    const skin = lathe(pts), bronze = M.metal(color, 0.86), gold = M.metal("#dcb35a", 0.95);
    add(g, skin, bronze);
    add(g, skin.clone().translate(0, 0, -0.01), new THREE.MeshStandardMaterial({ color: "#6b4a2d", roughness: 0.85, side: THREE.BackSide }));
    add(g, rim(oval(hw, hw, () => 0.004), 0.0085), bronze);
    const spot = (r: number, a: number, up = 0.001): [number, number, number] => [Math.sin(a) * r, Math.cos(a) * r, at(r) + up];
    // Sixteen rays, long and short by turns.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * PI * 2, long = i % 2 ? 0.075 : 0.108, ray = new THREE.ConeGeometry(0.0125, long, 4, 8).scale(1, 1, 0.3).translate(0, 0.05 + long / 2, 0), p = ray.attributes.position;
      for (let q = 0; q < p.count; q++) p.setZ(q, p.getZ(q) + at(p.getY(q)) + 0.001);
      ray.computeVertexNormals();
      add(g, ray.rotateZ(-a), gold);
    }
    add(g, dome(0.028).scale(1, 1, 0.4), gold, 0, 0, at(0) - 0.001);
    // Half circles round the edge, each holding a small star.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2 + PI / 8;
      for (const r of [0.052, 0.042]) add(g, new THREE.TorusGeometry(r, 0.0028, 6, 26, PI), gold, ...spot(hw * 0.94, a, -0.012)).rotation.set(0, 0, -a + PI);
      add(g, dome(0.0125).scale(1, 1, 0.5), gold, ...spot(hw * 0.86, a));
    }
    add(g, new THREE.TorusGeometry(0.06, 0.006, 6, 18).scale(1, 1, 3).rotateY(PI / 2), M.leather("#4a2d1a"), 0.03, -0.02, -0.02);
    add(g, new THREE.CapsuleGeometry(0.01, 0.1, 4, 8), M.leather("#4a2d1a"), -0.2, 0, -0.03);
    return g;
  }
  if (kind === "linden") {
    // Sutton Hoo: limewood under hide, a high iron boss, and gilt mounts of a dragon and a bird of prey.
    const { hw, hh } = SHIELD_SIZE.linden, bend = (x: number, y: number) => 0.02 - 0.1 * (x * x + y * y), { front, back } = board(hw, hh, bend, true, 0.012);
    add(g, front, M.painted(`linden-${color}`, 1024, 1024, (c) => {
      planks(c, 1024, 1024, color, 7);
      c.strokeStyle = css(trim);
      c.lineWidth = 9;
      for (const r of [452, 482]) {
        c.beginPath();
        c.arc(512, 512, r, 0, PI * 2);
        c.stroke();
      }
    }, 0.7));
    add(g, back, M.wood("#8a6440"));
    const gold = M.metal("#d0a047", 0.92), iron = M.metal("#7c8186", 0.66), garnet = new THREE.MeshPhysicalMaterial({ color: "#7c1018", roughness: 0.12, clearcoat: 1 });
    add(g, rim(oval(hw, hh, bend), 0.008), M.metal("#b08a48", 0.8));
    // Boss: flange with five gilt studs, waist, dome and button.
    add(g, lathe([[0.012, 0.105], [0.014, 0.097], [0.006, 0.09], [0.03, 0.084], [0.066, 0.058], [0.074, 0.044], [0.067, 0.032], [0.069, 0.012], [0.098, 0.005], [0.1, 0]].reverse() as [number, number][]), iron, 0, 0, 0.016);
    add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.004, 20).rotateX(PI / 2), garnet, 0, 0, 0.122);
    for (let i = 0; i < 5; i++) add(g, dome(0.0115).scale(1, 1, 0.6), gold, Math.sin((i / 5) * PI * 2) * 0.085, Math.cos((i / 5) * PI * 2) * 0.085, 0.022);
    const mount = (pts: [number, number][]) => new THREE.ExtrudeGeometry(new THREE.Shape(new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, "catmullrom", 0.35).getPoints(70).map((p) => new THREE.Vector2(p.x, p.y))), { depth: 0.003, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 });
    add(g, mount([[0.31, 0.02], [0.27, 0.04], [0.23, 0.028], [0.19, 0.045], [0.155, 0.03], [0.13, 0.04], [0.118, 0.012], [0.15, -0.002], [0.19, 0.012], [0.23, -0.006], [0.275, 0.006]]), gold, 0, 0, 0.012); // the dragon, wings folded
    for (const x of [0.17, 0.21, 0.25]) add(g, dome(0.0075).scale(1, 1, 0.5), garnet, x, 0.02, 0.0165);
    add(g, mount([[-0.13, 0.03], [-0.16, 0.055], [-0.2, 0.05], [-0.25, 0.075], [-0.31, 0.06], [-0.27, 0.03], [-0.29, -0.01], [-0.24, 0.005], [-0.21, -0.035], [-0.185, 0.005], [-0.155, 0.012], [-0.15, -0.012], [-0.125, 0.004]]), gold, 0, 0, 0.012); // the bird, beak curled down
    add(g, dome(0.0085).scale(1, 1, 0.5), garnet, -0.152, 0.034, 0.0165);
    for (const a of [0.2, PI - 0.2, PI + 0.2, -0.2]) add(g, new THREE.CapsuleGeometry(0.0085, 0.1, 6, 12).scale(1, 1, 0.45), gold, Math.sin(a) * 0.29, Math.cos(a) * 0.29, 0.012).rotation.z = -a;
    handle(g, 0.3);
    return g;
  }
  if (kind === "mat") {
    // Maya: a long flexible shield of plaited cane with a fringe of feathers, rolled up when not in use.
    const { hw, hh } = SHIELD_SIZE.mat, n = 12, pts: [number, number][] = [];
    for (let i = 0; i < n; i++) pts.push([hw * ((i / n) * 2 - 1), hh]);
    for (let i = 0; i < n; i++) pts.push([hw, hh * (1 - (i / n) * 2)]);
    for (let i = 0; i < n; i++) pts.push([hw * (1 - (i / n) * 2), -hh]);
    for (let i = 0; i < n; i++) pts.push([-hw, hh * ((i / n) * 2 - 1)]);
    const bend = (x: number, y: number) => 0.05 - 1.3 * x * x + 0.012 * Math.cos(y * 5);
    cutBoard(g, `mat-${color}-${trim}`, pts, hw, hh, bend, (c, w, h) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, w, h);
      // Plaited strips, over two and under two.
      const s = 32;
      for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
        const flat = (((x + y) / s) % 4) < 2;
        c.fillStyle = flat ? "rgba(255,240,200,0.22)" : "rgba(50,25,5,0.24)";
        c.fillRect(x + 1.5, y + 1.5, s - 3, s - 3);
        c.strokeStyle = "rgba(40,20,5,0.4)";
        for (let q = 6; q < s; q += 8) {
          c.beginPath();
          if (flat) c.moveTo(x, y + q), c.lineTo(x + s, y + q);
          else c.moveTo(x + q, y), c.lineTo(x + q, y + s);
          c.stroke();
        }
      }
      c.fillStyle = css(trim);
      for (const y of [0.06, 0.88]) c.fillRect(0, h * y, w, h * 0.06);
      c.strokeStyle = "#8a1f1a";
      c.lineWidth = 26;
      c.strokeRect(w * 0.2, h * 0.2, w * 0.6, h * 0.6);
    }, M.leather("#8a5a30"), 0.85, 0.009);
    // Jaguar god in the middle: round eyes, a cord twisted over the nose.
    const jade = new THREE.MeshPhysicalMaterial({ color: "#3f9a80", roughness: 0.2, clearcoat: 0.8 }), shell = M.plain("#efe6d0", 0.35), z = 0.058;
    add(g, dome(0.082).scale(1, 1.1, 0.3), M.fur("#c88a35", "jaguar"), 0, 0.02, 0.052);
    for (const x of [-0.032, 0.032]) add(g, dome(0.018).scale(1, 1, 0.5), shell, x, 0.045, z + 0.01), add(g, dome(0.0085).scale(1, 1, 0.6), jade, x, 0.045, z + 0.018);
    add(g, new THREE.TorusGeometry(0.017, 0.0042, 8, 24), jade, 0, 0.015, z + 0.018);
    add(g, new THREE.BoxGeometry(0.05, 0.014, 0.01), shell, 0, -0.028, z + 0.01);
    const fringe = M.fur("#1d7a4e", "none", true);
    for (let i = 0; i < 20; i++) {
      const x = (i / 19 - 0.5) * hw * 1.92;
      add(g, new THREE.ConeGeometry(0.012, 0.13, 5).scale(1, 1, 0.3).rotateX(PI), fringe, x, -hh - 0.06, bend(x, -hh)).rotation.z = x * 0.5;
    }
    handle(g, 0.3);
    return g;
  }
  if (kind === "trashlid") {
    // A dented lid of galvanised steel with a loop handle, borrowed from the kerb.
    const { hw } = SHIELD_SIZE.trashlid, pts: [number, number][] = [], at = (r: number) => (r > 0.93 ? 0 : 0.045 * (1 - r * r) + 0.018 + 0.006 * Math.max(0, Math.sin(r * PI * 5)) ** 4);
    for (let i = 0; i <= 60; i++) pts.push([0.002 + (1 - i / 60) * hw, at(1 - i / 60)]);
    const skin = lathe(pts), p = skin.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      p.setZ(i, p.getZ(i) - 0.02 * Math.exp(-((x - 0.09) ** 2 + (y - 0.07) ** 2) / 0.0022) - 0.014 * Math.exp(-((x + 0.11) ** 2 + (y + 0.05) ** 2) / 0.0014));
    }
    skin.computeVertexNormals();
    const tin = M.metal(color, 0.62);
    add(g, skin, tin);
    add(g, skin.clone().translate(0, 0, -0.003), new THREE.MeshStandardMaterial({ color: "#70767a", roughness: 0.6, metalness: 0.6, side: THREE.BackSide }));
    add(g, rim(oval(hw, hw, () => 0), 0.0065), tin);
    for (let i = 0; i < 8; i++) add(g, new THREE.CapsuleGeometry(0.0055, hw * 0.4, 4, 8), tin, Math.sin((i / 8) * PI * 2) * hw * 0.62, Math.cos((i / 8) * PI * 2) * hw * 0.62, at(0.62) - 0.002).rotation.z = -(i / 8) * PI * 2;
    handle(g, 0.14);
    return g;
  }
  return null;
}
