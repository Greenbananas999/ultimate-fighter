/**
 * Shields for the duel: curved boards with painted faces, metal rims, bosses and rivets.
 * Every shield is modelled with its face towards +Z and its centre at the origin.
 */
import * as THREE from "three";
import type { Look, Shield } from "./duelLook";
import { worldShield } from "./duelShieldsWorld";
import { worldShield2 } from "./duelShieldsWorld2";
import { worldShield3 } from "./duelShieldsWorld3";
import * as M from "./human/materials";

type Kind = Exclude<Shield, "none">;
/**
 * How big each shield is for collision purposes, in its own frame: half its width, half its height,
 * and how far its face sits in front of the strap (metres). `round` says whether it is an oval or a rectangle.
 */
export const SHIELD_SIZE: Record<Kind, { hw: number; hh: number; front: number; round: boolean }> = {
  round: { hw: 0.42, hh: 0.42, front: 0.11, round: true },
  roundwood: { hw: 0.41, hh: 0.41, front: 0.06, round: true },
  tower: { hw: 0.33, hh: 0.53, front: 0.05, round: false },
  kite: { hw: 0.28, hh: 0.52, front: 0.04, round: true },
  oval: { hw: 0.28, hh: 0.58, front: 0.02, round: true },
  feathered: { hw: 0.31, hh: 0.31, front: 0.04, round: true },
  wicker: { hw: 0.29, hh: 0.5, front: 0.05, round: false },
  // The next five are built in duelShieldsWorld.ts.
  arched: { hw: 0.25, hh: 0.45, front: 0.03, round: false },
  thureos: { hw: 0.3, hh: 0.56, front: 0.05, round: true },
  dhal: { hw: 0.23, hh: 0.23, front: 0.08, round: true },
  lacquer: { hw: 0.24, hh: 0.42, front: 0.06, round: false },
  hide: { hw: 0.25, hh: 0.25, front: 0.05, round: true },
  // And these five in duelShieldsWorld2.ts.
  cone: { hw: 0.4, hh: 0.4, front: 0.12, round: true },
  screen: { hw: 0.27, hh: 0.5, front: 0.05, round: false },
  square: { hw: 0.24, hh: 0.24, front: 0.04, round: false },
  gasha: { hw: 0.29, hh: 0.29, front: 0.12, round: true },
  targe: { hw: 0.25, hh: 0.25, front: 0.06, round: true },
  // And these in duelShieldsWorld3.ts.
  spined: { hw: 0.3, hh: 0.4, front: 0.05, round: false },
  pelta: { hw: 0.34, hh: 0.34, front: 0.08, round: true },
  linden: { hw: 0.42, hh: 0.42, front: 0.05, round: true },
  mat: { hw: 0.22, hh: 0.36, front: 0.06, round: false },
  trashlid: { hw: 0.25, hh: 0.25, front: 0.07, round: true },
};

/**
 * How the left arm carries each shield, in the shield's own frame (his left is +X): where the fist is,
 * which way the handle and the knuckles point, and roughly where the elbow goes.
 */
type V3 = [number, number, number];
const STRAPPED = { fist: [-0.2, 0.01, -0.035] as V3, axis: [0, 1, 0] as V3, fingers: [-1, 0, 0.12] as V3, elbow: [0.14, -0.05, -0.09] as V3 };
const GRIPPED = { fist: [0, 0, -0.045] as V3, axis: [0, 1, 0] as V3, fingers: [0, 0, 1] as V3, elbow: [0.14, -0.14, -0.3] as V3 };
export const SHIELD_HOLD: Record<Kind, { fist: V3; axis: V3; fingers: V3; elbow: V3 }> = {
  round: { ...STRAPPED, fist: [-0.25, 0.01, 0.0] },
  roundwood: GRIPPED,
  tower: { ...GRIPPED, axis: [-1, 0, 0] },
  kite: { ...STRAPPED, fist: [-0.14, 0.12, -0.035] },
  oval: GRIPPED,
  feathered: STRAPPED,
  wicker: GRIPPED,
  arched: GRIPPED,
  thureos: { ...GRIPPED, axis: [-1, 0, 0] },
  dhal: GRIPPED,
  lacquer: GRIPPED,
  hide: { ...STRAPPED, fist: [-0.16, 0, -0.035] },
  cone: GRIPPED,
  screen: GRIPPED,
  square: GRIPPED,
  gasha: GRIPPED,
  targe: { ...STRAPPED, fist: [-0.16, 0, -0.035] },
  spined: GRIPPED,
  pelta: { ...STRAPPED, fist: [-0.2, 0, -0.035] },
  linden: GRIPPED,
  mat: GRIPPED,
  trashlid: GRIPPED,
};

const PI = Math.PI;
export function add(g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | M.Stuff, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, "mat" in mat ? mat.mat : mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

/** A curved board: `at(x, y)` gives its depth; `inside(u, v)` is above zero where there is board (u, v from -1 to 1). */
export function board(hw: number, hh: number, depth: (x: number, y: number) => number, round: boolean, thick = 0.012): { front: THREE.BufferGeometry; back: THREE.BufferGeometry } {
  const N = 40, make = (dz: number, flip: boolean) => {
    const pos: number[] = [], uv: number[] = [], index: number[] = [];
    for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) {
      let x = (c / N) * 2 - 1, y = (r / N) * 2 - 1;
      if (round) [x, y] = [x * Math.sqrt(1 - (y * y) / 2), y * Math.sqrt(1 - (x * x) / 2)]; // squeeze a square grid into a circle
      pos.push(x * hw, y * hh, depth(x * hw, y * hh) + dz);
      uv.push((x + 1) / 2, (y + 1) / 2);
    }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const a = r * (N + 1) + c, q = [a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1];
      index.push(...(flip ? q.reverse() : q));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  return { front: make(0, false), back: make(-thick, true) };
}
/** A raised rim following the edge of a board. */
export function rim(pts: THREE.Vector3[], r: number, closed = true) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, "catmullrom", 0.05), pts.length * 2, r, 8, closed);
}
export const oval = (hw: number, hh: number, z: (x: number, y: number) => number, n = 48) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * PI * 2, x = Math.sin(a) * hw, y = Math.cos(a) * hh;
  return new THREE.Vector3(x, y, z(x, y));
});
export const css = (c: string, by = 1) => `#${new THREE.Color(c).multiplyScalar(by).getHexString()}`;

/** Boards running up and down, with gaps, grain and grime. */
export function planks(g: CanvasRenderingContext2D, w: number, h: number, color: string, n: number) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = css(color, 0.86 + 0.24 * Math.abs(Math.sin(i * 5.7)));
    g.fillRect((i / n) * w, 0, w / n, h);
    for (let k = 0; k < 26; k++) {
      g.fillStyle = `rgba(20,10,4,${0.03 + 0.05 * Math.abs(Math.sin(k * 3.1 + i))})`;
      g.fillRect(((i + Math.abs(Math.sin(k * 9.7 + i * 2.1))) / n) * w, 0, 1.5, h);
    }
    g.fillStyle = "rgba(10,5,2,0.6)";
    g.fillRect((i / n) * w - 1.5, 0, 3, h);
  }
}

export function buildShield(kind: Shield, color: string, trim: string, emblem: Look["emblem"] = "none"): THREE.Group {
  const g = new THREE.Group();
  if (kind === "none") return g;
  const special = worldShield(kind, color, trim, emblem) ?? worldShield2(kind, color, trim) ?? worldShield3(kind, color, trim);
  if (special) return special;
  const size = SHIELD_SIZE[kind], wood = M.wood("#6b4a2d"), strap = M.leather("#3a2415");
  const back = () => M.wood("#7a5836").mat;
  /** Strap for the forearm and a cord to grip near the edge. */
  const straps = (x: number, y = 0, z = -0.02) => {
    add(g, new THREE.TorusGeometry(0.062, 0.006, 6, 18).scale(1, 1, 3.4).rotateY(PI / 2), strap, 0.04, y - 0.02, z - 0.045);
    add(g, new THREE.CapsuleGeometry(0.011, 0.1, 4, 8), strap, x, y, z - 0.012);
  };
  if (kind === "round") {
    // Greek aspis: a deep bronze-faced bowl with a broad flat rim.
    const dish = (x: number, y: number) => {
      const r = Math.hypot(x, y) / size.hw;
      return r > 0.88 ? 0.012 : 0.012 + 0.1 * Math.sqrt(Math.max(0, 1 - (r / 0.88) ** 2.6));
    };
    const { front, back: rear } = board(size.hw, size.hh, dish, true, 0.01);
    const face = M.metal(color, 0.72).mat.clone();
    if (emblem !== "none") {
      const paint = (draw: (c: CanvasRenderingContext2D) => void, name: string) => (M.painted(name, 1024, 1024, draw).map as THREE.CanvasTexture);
      const lambda = (c: CanvasRenderingContext2D, fill: string) => {
        c.strokeStyle = fill;
        c.lineWidth = 96;
        c.lineJoin = "miter";
        c.miterLimit = 6;
        c.beginPath();
        c.moveTo(262, 800);
        c.lineTo(512, 215);
        c.lineTo(762, 800);
        c.stroke();
      };
      const shape = emblem === "lambda" ? lambda : (c: CanvasRenderingContext2D, fill: string) => drawEmblem(c, emblem, 1024, 1024, fill, fill);
      face.map = paint((c) => {
        c.fillStyle = "#f4efe6";
        c.fillRect(0, 0, 1024, 1024);
        // Beaten rings and tarnish.
        for (let i = 0; i < 26; i++) {
          c.strokeStyle = i % 2 ? "rgba(60,40,15,0.07)" : "rgba(255,240,200,0.09)";
          c.lineWidth = 5;
          c.beginPath();
          c.arc(512, 512, 14 + i * 18, 0, PI * 2);
          c.stroke();
        }
        shape(c, "#8a120c");
      }, "aspis");
      const mask = paint((c) => {
        c.fillStyle = "rgb(255,95,255)";
        c.fillRect(0, 0, 1024, 1024);
        shape(c, "rgb(255,165,10)");
      }, "aspis-mask");
      mask.colorSpace = THREE.NoColorSpace;
      face.roughnessMap = face.metalnessMap = mask;
      face.normalMap = null;
      face.roughness = 1;
    }
    add(g, front, face);
    add(g, rear, back());
    add(g, rim(oval(size.hw * 0.995, size.hh * 0.995, () => 0.006), 0.011), M.metal(color, 0.85));
    add(g, rim(oval(size.hw * 0.885, size.hh * 0.885, () => 0.02), 0.005), M.metal(color, 0.85));
    straps(-0.25, 0.01, 0.02);
  } else if (kind === "roundwood" || kind === "feathered") {
    const curve = (x: number, y: number) => 0.012 + 0.03 * (1 - (x * x + y * y) / (size.hw * size.hw));
    const { front, back: rear } = board(size.hw, size.hh, curve, true, 0.012);
    const paint = M.painted(`${kind}-${color}-${emblem}`, 1024, 1024, (c) => {
      if (kind === "feathered") {
        c.fillStyle = css(color);
        c.fillRect(0, 0, 1024, 1024);
        // Feather mosaic: rows of small overlapping barbs under the design.
        drawEmblem(c, emblem, 1024, 1024, trim, "#d9a53a");
        for (let r = 0; r < 64; r++) for (let q = 0; q < 64; q++) {
          c.fillStyle = `rgba(${(r + q) % 2 ? "255,255,240" : "0,10,10"},0.09)`;
          c.beginPath();
          c.ellipse(q * 16 + (r % 2) * 8, r * 16, 6, 12, 0, 0, PI * 2);
          c.fill();
        }
      } else {
        planks(c, 1024, 1024, color, 8);
        drawEmblem(c, emblem, 1024, 1024, "#c9bd9c", trim);
        planksGaps(c, 1024, 8);
      }
    }, 0.72);
    add(g, front, paint);
    add(g, rear, back());
    if (kind === "roundwood") {
      add(g, rim(oval(size.hw, size.hh, () => 0.006), 0.011), M.leather("#8a6a45"));
      const iron = M.metal("#7e848a", 0.55);
      add(g, new THREE.SphereGeometry(0.075, 28, 14, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.92), iron, 0, 0, 0.04);
      add(g, new THREE.TorusGeometry(0.083, 0.012, 8, 32).scale(1, 1, 0.45), iron, 0, 0, 0.043);
      for (let i = 0; i < 6; i++) add(g, new THREE.SphereGeometry(0.0075, 8, 6), iron, Math.sin((i / 6) * PI * 2) * 0.084, Math.cos((i / 6) * PI * 2) * 0.084, 0.049);
      for (let i = 0; i < 20; i++) add(g, new THREE.SphereGeometry(0.005, 6, 5), iron, Math.sin((i / 20) * PI * 2) * 0.392, Math.cos((i / 20) * PI * 2) * 0.392, 0.018);
      add(g, new THREE.BoxGeometry(0.03, 0.6, 0.02), wood, 0, 0, -0.012);
    } else {
      add(g, rim(oval(size.hw, size.hh, () => 0.008), 0.009), M.metal("#c9a24a", 0.8));
      // A curtain of long feathers along the lower edge.
      const quill = [M.fur(color, "none", true), M.fur("#b3271e", "none", true), M.fur("#d9b04a", "none", true)];
      for (let i = 0; i < 25; i++) {
        const a = (i / 24 - 0.5) * 2.25, long = 0.25 + 0.05 * Math.cos(a * 2), geo = new THREE.PlaneGeometry(0.036, long, 2, 8).translate(0, -long / 2, 0), p = geo.attributes.position;
        for (let v = 0; v < p.count; v++) {
          const t = -p.getY(v) / long;
          p.setX(v, p.getX(v) * (0.55 + 0.9 * t) * (t > 0.9 ? 0.45 : 1));
          p.setZ(v, 0.018 * t * t + (Math.abs(p.getX(v)) > 0.001 ? -0.003 : 0));
        }
        geo.computeVertexNormals();
        const f = add(g, geo, quill[i % 5 === 2 ? 1 : i % 5 === 4 ? 2 : 0], Math.sin(a) * size.hw * 0.97, -Math.cos(a) * size.hh * 0.97, 0.004 + (i % 2) * 0.004);
        f.rotation.z = a * 0.5;
      }
      straps(-0.2);
    }
  } else if (kind === "tower") {
    // Roman scutum: a tall curved sheet of plywood, painted leather face, brass edging and boss.
    const bend = (x: number) => 0.05 - 1.02 * x * x;
    const { front, back: rear } = board(size.hw, size.hh, bend, false, 0.012);
    add(g, front, M.painted(`scutum-${color}`, 1024, 1640, (c) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, 1024, 1640);
      drawEmblem(c, emblem, 1024, 1640, "#d8a93f", "#efe2bd");
      c.strokeStyle = "#d8a93f";
      c.lineWidth = 12;
      c.strokeRect(46, 46, 932, 1548);
    }, 0.62));
    add(g, rear, back());
    const edge: THREE.Vector3[] = [];
    const n = 14, pt = (x: number, y: number) => edge.push(new THREE.Vector3(x * size.hw, y * size.hh, bend(x * size.hw) - 0.006));
    for (let i = 0; i < n; i++) pt(-1 + (2 * i) / n, 1);
    for (let i = 0; i < n; i++) pt(1, 1 - (2 * i) / n);
    for (let i = 0; i < n; i++) pt(1 - (2 * i) / n, -1);
    for (let i = 0; i < n; i++) pt(-1, -1 + (2 * i) / n);
    const brass = M.metal("#c79a48", 0.75), iron = M.metal("#a9aeb3", 0.75);
    add(g, rim(edge, 0.0095), brass);
    add(g, new THREE.BoxGeometry(0.2, 0.225, 0.007, 8, 1, 1), iron, 0, 0, 0.05);
    add(g, new THREE.SphereGeometry(0.074, 30, 14, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.92), iron, 0, 0, 0.05);
    add(g, new THREE.TorusGeometry(0.076, 0.006, 8, 32), brass, 0, 0, 0.054);
    for (const x of [-0.088, 0.088]) for (const y of [-0.1, 0.1]) add(g, new THREE.SphereGeometry(0.0075, 10, 8), brass, x, y, 0.054);
    add(g, new THREE.CylinderGeometry(0.014, 0.014, 0.5, 10).rotateZ(PI / 2), wood, 0, 0, -0.045);
  } else if (kind === "kite") {
    const bend = (x: number) => 0.04 - 0.55 * x * x, outline: THREE.Vector3[] = [], shape = new THREE.Shape();
    const pts: [number, number][] = [];
    for (let i = 0; i <= 24; i++) pts.push([-0.28 + (0.56 * i) / 24, 0.38 + 0.09 * Math.sqrt(1 - (-1 + i / 12) ** 2)]);
    for (let i = 1; i <= 26; i++) pts.push([0.28 * Math.cos((i / 26) * (PI / 2)) ** 0.75, 0.38 - 0.92 * (i / 26)]);
    for (let i = 25; i >= 1; i--) pts.push([-0.28 * Math.cos((i / 26) * (PI / 2)) ** 0.75, 0.38 - 0.92 * (i / 26)]);
    pts.forEach(([x, y], i) => {
      if (i) shape.lineTo(x, y);
      else shape.moveTo(x, y);
      outline.push(new THREE.Vector3(x, y, bend(x) - 0.005));
    });
    const face = new THREE.ShapeGeometry(shape, 1), dense = subdivide(face, 3), p = dense.attributes.position, uv = dense.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      uv.setXY(i, (p.getX(i) + 0.28) / 0.56, (p.getY(i) + 0.54) / 1.01);
      p.setZ(i, bend(p.getX(i)));
    }
    dense.computeVertexNormals();
    const paint = M.painted(`kite-${color}-${emblem}`, 768, 1385, (c) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, 768, 1385);
      drawEmblem(c, emblem, 768, 1385, trim, trim);
    }, 0.66);
    add(g, dense, paint);
    add(g, dense.clone().translate(0, 0, -0.012), new THREE.MeshStandardMaterial({ color: "#6b4a2d", roughness: 0.8, side: THREE.BackSide }));
    add(g, rim(outline, 0.0095), M.leather("#4a2f1c"));
    const iron = M.metal("#8a9096", 0.6);
    for (let i = 0; i < pts.length; i += 5) add(g, new THREE.SphereGeometry(0.0055, 8, 6), iron, pts[i][0] * 0.93, pts[i][1] * 0.95 - 0.004, bend(pts[i][0]) + 0.003);
    straps(-0.14, 0.12);
  } else if (kind === "oval") {
    // Zulu cowhide: stiff dappled hide laced to a stick with strips threaded through two rows of slits.
    const bend = (x: number, y: number) => 0.016 - 0.35 * x * x - 0.02 * y * y;
    const { front, back: rear } = board(size.hw, size.hh, bend, true, 0.008);
    // Hide shields come to a soft point at top and bottom.
    for (const geo of [front, rear]) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 - 0.16 * Math.abs(p.getY(i) / size.hh) ** 3));
    }
    const hide = M.painted(`hide-${color}`, 768, 1536, (c) => {
      c.fillStyle = css(color);
      c.fillRect(0, 0, 768, 1536);
      const patch = (x: number, y: number, r: number, seed: number) => {
        c.beginPath();
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * PI * 2, q = r * (1 + 0.22 * Math.sin(a * 3 + seed) + 0.12 * Math.sin(a * 7 + seed * 2));
          c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 1.25);
        }
        c.fill();
      };
      c.fillStyle = "#24160f";
      for (const [x, y, r] of [[170, 380, 130], [590, 640, 165], [200, 1010, 120], [560, 1190, 120], [520, 210, 90], [120, 700, 46], [640, 960, 40]]) patch(x, y, r, x);
      // Hair lying down the hide.
      for (let i = 0; i < 9000; i++) {
        const x = Math.abs(Math.sin(i * 12.99) * 43758.5) % 768, y = Math.abs(Math.sin(i * 78.2) * 12543.1) % 1536;
        c.strokeStyle = i % 2 ? "rgba(255,250,235,0.12)" : "rgba(20,10,5,0.1)";
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 2, y + 18);
        c.stroke();
      }
      // Lacing strips.
      for (const x of [322, 446]) for (let y = 90; y < 1450; y += 52) {
        c.fillStyle = "#1c120c";
        c.fillRect(x - 30, y, 60, 21);
        c.fillStyle = "rgba(255,245,225,0.75)";
        c.fillRect(x - 27, y + 24, 54, 6);
      }
    }, 0.82);
    hide.side = THREE.DoubleSide;
    add(g, front, hide);
    add(g, rear, M.leather("#a98f6c"));
    add(g, new THREE.CylinderGeometry(0.0105, 0.012, 1.42, 10), wood, 0, 0.01, -0.03);
    add(g, new THREE.SphereGeometry(0.03, 12, 10).scale(0.8, 2.2, 0.8), M.fur("#5a4028", "leopard"), 0, 0.68, -0.03);
  } else {
    // Wicker: woven reeds with a leather edge (Persian).
    const bend = (x: number) => 0.05 - 0.75 * x * x;
    const { front, back: rear } = board(size.hw, size.hh, bend, false, 0.012);
    const weave = M.painted(`wicker-${color}`, 768, 1320, (c) => {
      for (let r = 0; r < 66; r++) for (let q = 0; q < 24; q++) {
        const over = (r + q) % 2;
        c.fillStyle = css(color, over ? 1.05 : 0.62);
        c.fillRect(q * 32, r * 20, 32, 20);
        c.fillStyle = "rgba(20,10,4,0.45)";
        c.fillRect(q * 32, r * 20 + 17, 32, 3);
        if (over) c.fillRect(q * 32, r * 20, 3, 20);
      }
      c.fillStyle = css(trim, 0.9);
      for (const y of [150, 640, 1130]) c.fillRect(0, y, 768, 34);
    }, 0.85);
    add(g, front, weave);
    add(g, rear, weave);
    const edge = [[-1, 1], [0, 1.02], [1, 1], [1, 0], [1, -1], [0, -1.02], [-1, -1], [-1, 0]].map(([x, y]) => new THREE.Vector3(x * size.hw, y * size.hh, bend(x * size.hw) - 0.006));
    add(g, rim(edge, 0.012), M.leather("#5a3a22"));
    add(g, new THREE.SphereGeometry(0.07, 24, 12, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).scale(1, 1, 0.7), M.metal("#b08f4a", 0.75), 0, 0, 0.05);
  }
  return g;
}
function planksGaps(c: CanvasRenderingContext2D, w: number, n: number) {
  c.fillStyle = "rgba(10,5,2,0.4)";
  for (let i = 1; i < n; i++) c.fillRect((i / n) * w - 1, 0, 2.5, w);
}
/** Split every triangle into four, a few times over. */
export function subdivide(geo: THREE.BufferGeometry, times: number): THREE.BufferGeometry {
  let g = geo.toNonIndexed();
  for (let t = 0; t < times; t++) {
    const p = g.attributes.position.array, out: number[] = [];
    for (let i = 0; i < p.length; i += 9) {
      const v = [0, 1, 2].map((k) => [p[i + k * 3], p[i + k * 3 + 1], 0]), m = [0, 1, 2].map((k) => v[k].map((x, d) => (x + v[(k + 1) % 3][d]) / 2));
      for (const tri of [[v[0], m[0], m[2]], [m[0], v[1], m[1]], [m[2], m[1], v[2]], [m[0], m[1], m[2]]]) for (const q of tri) out.push(...q);
    }
    g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  }
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
  return g;
}

/** Badges, drawn in two colours on a w by h picture. */
export function drawEmblem(c: CanvasRenderingContext2D, emblem: Look["emblem"], w: number, h: number, a: string, b: string) {
  const x0 = w / 2, y0 = h / 2;
  c.fillStyle = c.strokeStyle = a;
  c.lineCap = "round";
  if (emblem === "cross") {
    c.fillRect(x0 - w * 0.085, 0, w * 0.17, h);
    c.fillRect(0, h * 0.36 - w * 0.085, w, w * 0.17);
  } else if (emblem === "wings") {
    // Eagle wings and thunderbolts spreading from the boss (legionary shields on Trajan's Column).
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const t = i / 6, len = w * (0.36 - 0.13 * t), y = y0 + sy * (w * (0.2 + 0.075 * i));
        c.lineWidth = w * 0.036;
        c.strokeStyle = i % 2 ? b : a;
        c.beginPath();
        c.moveTo(x0 + sx * w * 0.045, y - sy * w * 0.02);
        c.quadraticCurveTo(x0 + sx * len * 0.55, y - sy * w * 0.075, x0 + sx * (w * 0.05 + len), y + sy * w * (0.02 + 0.05 * t));
        c.stroke();
      }
    }
    c.strokeStyle = a;
    c.fillStyle = a;
    for (const sy of [-1, 1]) {
      c.lineWidth = w * 0.03;
      c.beginPath();
      c.moveTo(x0, y0 + sy * w * 0.16);
      c.lineTo(x0, y0 + sy * h * 0.44);
      c.stroke();
      c.beginPath();
      c.moveTo(x0 - w * 0.05, y0 + sy * h * 0.41);
      c.lineTo(x0, y0 + sy * h * 0.475);
      c.lineTo(x0 + w * 0.05, y0 + sy * h * 0.41);
      c.fill();
    }
    for (const sx of [-1, 1]) {
      c.lineWidth = w * 0.022;
      c.beginPath();
      c.moveTo(x0 + sx * w * 0.17, y0);
      for (let i = 1; i <= 5; i++) c.lineTo(x0 + sx * w * (0.17 + i * 0.05), y0 + (i % 2 ? -1 : 1) * w * 0.03);
      c.stroke();
    }
  } else if (emblem === "spiral") {
    // Curved segments sweeping out from the boss, as on Gokstad-era painted shields.
    const n = 6;
    for (let i = 0; i < n; i++) {
      const at = (r: number, k: number): [number, number] => {
        const t = ((i + k * 0.5) / n) * PI * 2 + r * 1.15;
        return [x0 + Math.sin(t) * r * w * 0.5, y0 + Math.cos(t) * r * w * 0.5];
      };
      c.beginPath();
      for (let q = 0; q <= 20; q++) c.lineTo(...at(0.17 + (q / 20) * 0.85, 0));
      for (let q = 20; q >= 0; q--) c.lineTo(...at(0.17 + (q / 20) * 0.85, 1));
      c.globalAlpha = 0.9;
      c.fill();
      c.globalAlpha = 1;
    }
  } else if (emblem === "steps") {
    // Stepped fret and discs of a Mexica shield.
    c.fillStyle = b;
    c.beginPath();
    c.arc(x0, y0, w * 0.44, 0, PI * 2);
    c.fill();
    c.fillStyle = "#8f1f19";
    c.beginPath();
    c.arc(x0, y0, w * 0.4, 0, PI * 2);
    c.fill();
    c.fillStyle = a;
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) c.fillRect(s > 0 ? x0 - w * 0.29 + i * w * 0.07 : x0 + w * 0.29 - i * w * 0.07 - w * 0.28 + i * w * 0.07, y0 + s * (i * w * 0.07 + (s > 0 ? 0.02 * w : 0.09 * w)), w * 0.28 - i * w * 0.07 + (s > 0 ? 0 : 0), w * 0.07);
    c.fillStyle = b;
    for (const [dx, dy] of [[0.2, 0.18], [-0.2, -0.18], [0.24, -0.12], [-0.24, 0.14]]) {
      c.beginPath();
      c.arc(x0 + dx * w, y0 + dy * w, w * 0.045, 0, PI * 2);
      c.fill();
    }
  } else if (emblem === "sun") {
    for (let i = 0; i < 16; i++) {
      const t = (i / 16) * PI * 2;
      c.beginPath();
      c.moveTo(x0 + Math.cos(t - 0.12) * w * 0.16, y0 + Math.sin(t - 0.12) * w * 0.16);
      c.lineTo(x0 + Math.cos(t) * w * 0.4, y0 + Math.sin(t) * w * 0.4);
      c.lineTo(x0 + Math.cos(t + 0.12) * w * 0.16, y0 + Math.sin(t + 0.12) * w * 0.16);
      c.fill();
    }
  } else if (emblem === "dragon") {
    // Two-legged winged beast, as painted on shields in the Bayeux Tapestry.
    const p = (x: number, y: number): [number, number] => [x0 + x * w, h * 0.36 + y * w], line = (width: number, ...pts: [number, number][]) => {
      c.lineWidth = w * width;
      c.beginPath();
      c.moveTo(...p(...pts[0]));
      for (let i = 1; i + 2 < pts.length + 1; i += 3) c.bezierCurveTo(...p(...pts[i]), ...p(...pts[i + 1]), ...p(...pts[i + 2]));
      c.stroke();
    };
    line(0.075, [0.16, -0.24], [0.02, -0.3], [-0.02, -0.12], [0.06, 0]);
    line(0.09, [0.06, 0], [0.14, 0.14], [-0.06, 0.24], [-0.14, 0.14]);
    line(0.045, [-0.14, 0.14], [-0.24, 0], [-0.3, 0.26], [-0.12, 0.36], [0.02, 0.44], [0.1, 0.34], [0.02, 0.3]);
    line(0.035, [0.15, -0.25], [0.22, -0.27], [0.25, -0.24], [0.29, -0.2]);
    line(0.03, [0.15, -0.21], [0.2, -0.2], [0.22, -0.18], [0.24, -0.14]);
    line(0.03, [0.13, -0.27], [0.1, -0.32], [0.08, -0.34], [0.04, -0.35]);
    line(0.038, [0.08, 0.08], [0.16, 0.14], [0.2, 0.2], [0.16, 0.27]);
    line(0.038, [-0.02, 0.16], [0.02, 0.22], [0.04, 0.26], [0, 0.31]);
    c.strokeStyle = b;
    for (let i = 0; i < 4; i++) line(0.034, [0.02, -0.02 + i * 0.02], [-0.08, -0.06 - i * 0.01], [-0.2, -0.24 + i * 0.07], [-0.3 + i * 0.02, -0.26 + i * 0.09]);
    c.strokeStyle = a;
  } else if (emblem === "lambda") {
    c.lineWidth = w * 0.09;
    c.beginPath();
    c.moveTo(w * 0.27, h * 0.78);
    c.lineTo(w * 0.5, h * 0.22);
    c.lineTo(w * 0.73, h * 0.78);
    c.stroke();
  }
}
