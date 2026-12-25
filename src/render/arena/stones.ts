/** Things built or lying about: scanned boulders, standing stones, ruined walls, fallen trunks and old banners. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clearView } from "./fire";
import { heightAt } from "./ground";
import { picture, scannedRocks } from "./load";
import { noise3 } from "./noise";
import type { Place } from "./places";
import type { Blow } from "./plants";

type Rand = () => number;

/** Stone with whatever has settled on top of it (snow, moss, lichen). */
export function stoneMaterial(place: Place, name: string): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ map: picture(name), normalMap: picture(`${name}-n`), color: place.stone, vertexColors: name === "stone" });
  const [color, amount] = place.cap;
  mat.onBeforeCompile = (s) => {
    s.uniforms.capColor = { value: new THREE.Color(color) };
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 capColor;")
      .replace("#include <map_fragment>", `#include <map_fragment>\nfloat grain = diffuseColor.g;${name === "stone" ? " diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.45);" : ""}`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
        float lying = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) + (grain - 0.3) * 0.5;
        float cap = smoothstep(${(0.95 - amount * 0.6).toFixed(3)}, ${(1.08 - amount * 0.42).toFixed(3)}, lying) * ${Math.min(1, amount * 1.2).toFixed(2)};
        diffuseColor.rgb = mix(diffuseColor.rgb, capColor * (0.8 + grain * 0.5), cap);`);
  };
  mat.customProgramCacheKey = () => `stone ${name} ${amount}`;
  return mat;
}

/** Push the points of a plain shape about so it looks hewn and weathered, then smooth the shading across its edges. */
function craggy(g: THREE.BufferGeometry, rand: Rand, amount: number, grain: number, tile: number): THREE.BufferGeometry {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, ox = rand() * 9, oy = rand() * 9, oz = rand() * 9, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Lay the stone picture on flat from whichever side this face looks to.
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ay > ax && ay > az) uv.setXY(i, v.x / tile + ox, v.z / tile + oz);
    else if (ax > az) uv.setXY(i, v.z / tile + oz, v.y / tile + oy);
    else uv.setXY(i, v.x / tile + ox, v.y / tile + oy);
    const x = v.x * grain + ox, y = v.y * grain + oy, z = v.z * grain + oz;
    p.setXYZ(i, v.x + noise3(x, y, z, 0) * amount, v.y + noise3(y, z, x, 1) * amount * 0.7, v.z + noise3(z, x, y, 2) * amount);
  }
  // No two stones are quite the same shade.
  const shade = 0.78 + rand() * 0.4, warm = 1 + (rand() - 0.5) * 0.12;
  g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: p.count * 3 }, (_, i) => shade * [warm, 1, 2 - warm][i % 3]), 3));
  g.computeVertexNormals();
  // Points that touch share one direction, which rounds off the corners.
  const sums = new Map<string, THREE.Vector3>(), key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) sums.set(key(i), (sums.get(key(i)) ?? new THREE.Vector3()).add(v.fromBufferAttribute(n, i)));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(n, i).multiplyScalar(0.55).add(sums.get(key(i))!.clone().normalize().multiplyScalar(0.8)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** A tall rough standing stone, narrower at the top. */
export function standingStone(rand: Rand, w: number, h: number, d: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d, 5, 12, 4).translate(0, h / 2, 0), p = g.attributes.position, taper = 0.12 + rand() * 0.25, skew = (rand() - 0.5) * 0.5;
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i) / h, sx = p.getX(i) / (w / 2), sz = p.getZ(i) / (d / 2), round = 1 - 0.16 * Math.abs(sx * sz) ** 1.5 - 0.1 * Math.max(0, u - 0.86) * 7 * Math.max(Math.abs(sx), Math.abs(sz));
    p.setXYZ(i, p.getX(i) * round * (1 - taper * u), p.getY(i) - Math.max(0, u - 0.8) * 5 * (sx * skew + 0.12 * (sx * sx + sz * sz)) * 0.35, p.getZ(i) * round * (1 - taper * 0.7 * u));
  }
  return craggy(g, rand, 0.09, 0.42, 1.7);
}
/** One squared block for walls. */
export const block = (rand: Rand, w: number, h: number, d: number) => craggy(new THREE.BoxGeometry(w * 0.985, h * 0.975, d, 3, 2, 2), rand, 0.022, 1.6, 1.3);

/** A smooth heap of snow. */
const heap = (rand: Rand, w: number, h: number, d: number) => craggy(new THREE.SphereGeometry(0.5, 14, 8).scale(w, h * 2, d), rand, 0.05, 0.9, 3);

/** Snow lying along a ledge. */
export const ledge = (rand: Rand, w: number, h: number, d: number) => craggy(new THREE.BoxGeometry(w, h, d, 4, 2, 4), rand, 0.02, 1.4, 3);

/** A broken length of wall, laid block by block. `tops` gives its height along the way (metres). Snow for its ledges goes into `snow`. */
function brokenWall(rand: Rand, long: number, tops: (u: number) => number, snow: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  const laid: { x: number; w: number; y: number; h: number; row: number }[] = [];
  for (let y = 0, row = 0; y < 5; row++) {
    const h = 0.3 + rand() * 0.12;
    for (let x = (row % 2 ? -0.3 : 0) - long / 2; x < long / 2; ) {
      const w = 0.38 + rand() * 0.6, mid = x + w / 2, u = mid / long + 0.5;
      // A block needs something under it, and stops where the wall has crumbled.
      const held = row === 0 || laid.some((b) => b.row === row - 1 && Math.abs(b.x - mid) < b.w / 2);
      if (u > 0 && u < 1 && held && y + h < tops(u) + (rand() - 0.5) * 0.45) laid.push({ x: mid, w, y, h, row });
      x += w;
    }
    y += h;
  }
  return laid.map((b) => {
    if (!laid.some((o) => o.row === b.row + 1 && Math.abs(o.x - b.x) < o.w / 2)) snow.push(ledge(rand, b.w * 0.99, 0.09, 0.76).translate(b.x, b.y + b.h + 0.03, 0));
    return block(rand, b.w, b.h, 0.72 + rand() * 0.07).rotateY((rand() - 0.5) * 0.03).translate(b.x, b.y + b.h / 2, (rand() - 0.5) * 0.05);
  });
}
/** A gateway whose arch has half fallen in. */
function brokenArch(rand: Rand, snow: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [], wide = 1.55, spring = 2.3;
  for (const side of [-1, 1]) for (let y = 0; y < (side < 0 ? 4.4 : 3.1); ) {
    const h = 0.34 + rand() * 0.1;
    // Above where the arch springs from, the pier steps outward to make room for it.
    const inner = y < spring ? wide : Math.max(wide, Math.sqrt(Math.max(0, (wide + 0.5) ** 2 - (y + h / 2 - spring) ** 2)));
    out.push(block(rand, wide + 1.05 - inner + rand() * 0.12, h, 0.95).translate(side * ((wide + 1.05 + inner) / 2), y + h / 2, 0));
    y += h;
    if (y >= (side < 0 ? 4.4 : 3.1)) snow.push(ledge(rand, 1.05, 0.1, 0.97).translate(side * ((wide + 1.05 + inner) / 2), y + 0.03, 0));
  }
  for (let i = 0; i < 11; i++) {
    const a = ((i + 0.5) / 11) * Math.PI;
    if (i < 4) continue; // these have come down
    if (i < 8) snow.push(ledge(rand, 0.08, 0.48, 0.92).translate(wide + 0.53, 0, 0).rotateZ(a).translate(0, spring, 0));
    out.push(block(rand, 0.5, 0.47, 0.9).translate(wide + 0.25, 0, 0).rotateZ(a).translate(0, spring, 0));
  }
  return out;
}

export interface Built {
  object: THREE.Group;
  /** Circles nothing else may stand in: x, z, radius. */
  taken: [number, number, number][];
}

/** Everything that stands around the ring of this place. `way` says whether a spot is clear of the fighters and the camera. */
export function buildStones(place: Place, scale: number, rand: Rand, way: (x: number, z: number, from?: number) => boolean): Built {
  const object = new THREE.Group(), taken: Built["taken"] = [], hewn: THREE.BufferGeometry[] = [], snow: THREE.BufferGeometry[] = [];
  const spot = (turn: number, r: number): [number, number] => [Math.sin(turn) * r * scale, -Math.cos(turn) * r * scale];
  const put = (g: THREE.BufferGeometry, [x, z]: [number, number], turn: number, sink = 0.12, pile = hewn) => pile.push(g.rotateY(turn).translate(x, heightAt(x, z, scale) - sink, z));

  if (place.id === "cliff") {
    // An old stone circle. The sun goes down through the great gate.
    const count = 13, sun = 2.47;
    for (let i = 0; i < count; i++) {
      const a = sun + ((i + 0.5) / count) * Math.PI * 2, at = spot(a, 14.3 + rand() * 1.2), h = 2.3 + rand() * 1.5, down = i === 4 || i === 9, gate = i === 0 || i === count - 1;
      if (!way(...at)) continue;
      if (gate) continue;
      const g = standingStone(rand, 1 + rand() * 0.5, h, 0.55 + rand() * 0.25);
      if (down) g.rotateX(Math.PI / 2 - 0.08).translate(0, 0.35, -h / 2);
      else g.rotateX((rand() - 0.5) * 0.16).rotateZ((rand() - 0.5) * 0.16);
      put(g, at, -a + (down ? rand() * 3 : (rand() - 0.5) * 0.3), 0.15);
      taken.push([at[0], at[1], down ? 1.6 : 0.8]);
    }
    const gate = [standingStone(rand, 1.15, 3.7, 0.8).translate(-1.65, 0, 0), standingStone(rand, 1.2, 3.65, 0.85).translate(1.65, 0, 0), craggy(new THREE.BoxGeometry(4.9, 0.72, 0.95, 12, 3, 4), rand, 0.07, 0.5, 1.7).rotateZ(0.02).translate(0.05, 3.9, 0)];
    const at = spot(sun, 14.8);
    for (const g of gate) put(g, at, -sun);
    taken.push([at[0], at[1], 2.6]);
  }
  if (place.id === "pass") {
    // What is left of a border fort: a gateway and lengths of wall.
    const arch = 5.35, at = spot(arch, 15);
    const ledges: THREE.BufferGeometry[] = [];
    for (const g of brokenArch(rand, ledges)) put(g, at, -arch);
    for (const side of [-1.9, 1.9]) ledges.push(heap(rand, 2.4, 0.42, 2.1).translate(side, 0.1, 0.1));
    for (const g of ledges) put(g, at, -arch, 0.12, snow);
    taken.push([at[0], at[1], 3]);
    for (const [turn, r, long, high] of [[arch + 0.42, 15.4, 5, 2.4], [arch - 0.4, 15.4, 4.4, 1.6], [arch - 1.15, 16.5, 5.5, 2.1], [2.9, 16.5, 6, 1.9], [0.55, 17, 5, 1.3], [2.0, 17, 4, 2.6]]) {
      const w = spot(turn, r), lean = rand() * 3, drift: THREE.BufferGeometry[] = [heap(rand, long * 0.8, 0.5, 2).translate(long * 0.12, 0.06, 0.25), heap(rand, long * 0.45, 0.6, 1.7).translate(-long * 0.36, 0.06, 0)];
      if (!way(...w)) continue;
      for (const g of brokenWall(rand, long, (u) => high * (0.55 + 0.45 * Math.sin(u * 2.6 + lean)) + 0.25, drift)) put(g, w, -turn);
      for (const g of drift) put(g, w, -turn, 0.12, snow);
      taken.push([w[0], w[1], long / 2]);
    }
    // Blocks that have tumbled off.
    for (let i = 0; i < 26; i++) {
      const [turn, r] = [[arch, arch + 0.42, arch - 0.4, 2.9][i % 4] + (rand() - 0.5) * 0.35, 13.4 + rand() * 1.4], b = spot(turn, r);
      if (way(...b)) put(block(rand, 0.4 + rand() * 0.45, 0.35, 0.5).rotateX((rand() - 0.5) * 0.9).rotateZ((rand() - 0.5) * 0.9), b, rand() * 6, -0.08);
    }
  }
  if (place.id === "woods" || place.id === "pines") {
    // A few old way-stones half lost among the trees.
    for (let i = 0; i < 4; i++) {
      const a = 0.35 + i * 1.62 + rand() * 0.4, at = spot(a, 14 + rand() * 3), h = 1.3 + rand() * 1.1;
      if (!way(...at)) continue;
      put(standingStone(rand, 0.7 + rand() * 0.3, h, 0.4 + rand() * 0.15).rotateX((rand() - 0.5) * 0.3).rotateZ((rand() - 0.5) * 0.35), at, -a + (rand() - 0.5) * 0.8);
      taken.push([at[0], at[1], 0.7]);
    }
    object.add(trunks(place, scale, rand, spot, way, taken));
  }
  if (hewn.length) object.add(new THREE.Mesh(mergeGeometries(hewn), stoneMaterial(place, "stone")));
  if (snow.length) object.add(new THREE.Mesh(mergeGeometries(snow), new THREE.MeshLambertMaterial({ map: picture(place.ground[0]), color: new THREE.Color(...place.tint[0]).multiplyScalar(1.05) })));

  // Boulders: three real rocks, scanned from photographs, turned and sized differently each time.
  const lying = stoneMaterial(place, "rocks"), many = place.id === "cliff" ? 16 : 22, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const groups: THREE.Matrix4[][] = [[], [], []];
  for (let i = 0; i < many * 3; i++) {
    const big = i < many, a = rand() * Math.PI * 2, [x, z] = spot(a, big ? 13.5 + rand() * 9 : 8 + rand() * 13), s = big ? 0.9 + rand() * 1.7 : 0.14 + rand() * 0.34;
    if (!way(x, z, big ? undefined : 8) || taken.some(([tx, tz, r]) => Math.hypot(x - tx, z - tz) < r + s * 0.4)) continue;
    q.setFromEuler(e.set((rand() - 0.5) * 0.4, rand() * 6.3, (rand() - 0.5) * 0.4));
    groups[big ? i % 3 : Math.floor(rand() * 3)].push(m.compose(at.set(x, heightAt(x, z, scale) - s * 0.2, z), q, size.set(s, s * (0.6 + rand() * 0.4), s)).clone());
    if (big) taken.push([x, z, s * 0.5]);
  }
  scannedRocks().forEach((rock, k) => {
    if (!groups[k].length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(rock.position, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(rock.uv, 2));
    g.setIndex(new THREE.BufferAttribute(rock.index, 1));
    g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, lying, groups[k].length);
    groups[k].forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.frustumCulled = false;
    object.add(mesh);
  });
  return { object, taken };
}

/** Fallen trunks and stumps. */
function trunks(place: Place, scale: number, rand: Rand, spot: (turn: number, r: number) => [number, number], way: (x: number, z: number) => boolean, taken: Built["taken"]): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = [];
  const trunk = (long: number, thick: number) => {
    const g = new THREE.CylinderGeometry(thick * 0.8, thick, long, 16, Math.ceil(long * 3)), p = g.attributes.position, uv = g.attributes.uv, k = rand() * 9;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), bump = 1 + noise3(p.getX(i) * 0.7 + k, y * 0.23 + k, p.getZ(i) * 0.7) * 0.2;
      p.setXYZ(i, p.getX(i) * bump + Math.sin(y * 0.5 + k) * 0.08, y, p.getZ(i) * bump);
      uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(thick * 5)), (y / 1.6) % 50);
    }
    g.computeVertexNormals();
    return g;
  };
  for (const [turn, r, long, thick, up] of [[0.95, 14.2, 5.4, 0.36, 0], [3.7, 14.4, 6.5, 0.42, 0], [5.3, 15.6, 4, 0.3, 0], [2.2, 13.8, 0.62, 0.4, 1], [4.6, 13.6, 0.5, 0.34, 1]]) {
    const [x, z] = spot(turn, r);
    if (!way(x, z)) continue;
    const g = trunk(long, thick);
    if (up) g.translate(0, long / 2 - 0.05, 0);
    else g.rotateZ(Math.PI / 2 + 0.02).rotateY(-turn + (rand() - 0.5) * 0.9).translate(0, thick * 0.72, 0);
    parts.push(g.translate(x, heightAt(x, z, scale), z));
    if (up) taken.push([x, z, 0.6]);
    else for (const u of [-0.35, 0, 0.35]) taken.push([x + Math.cos(turn) * long * u, z + Math.sin(turn) * long * u, 0.7]);
  }
  const moss = { ...place, stone: "#a39a8c" }, mat = stoneMaterial(moss, "bark");
  return new THREE.Mesh(mergeGeometries(parts), mat);
}

/** A tall tattered banner on a pole, moving in the wind. */
export function buildBanners(spots: [number, number][], scale: number, rand: Rand, blow: Blow) {
  const group = new THREE.Group(), solid: THREE.Material[][] = [];
  const pole = mergeGeometries([new THREE.CylinderGeometry(0.03, 0.045, 3.7, 8).translate(0, 1.85, 0), new THREE.CylinderGeometry(0.02, 0.02, 0.98, 6).rotateZ(Math.PI / 2).translate(0.45, 3.45, 0), new THREE.ConeGeometry(0.05, 0.22, 8).translate(0, 3.8, 0)]);
  spots.forEach(([x, z], i) => {
    const cloth = new THREE.PlaneGeometry(0.86, 2.1, 8, 20).translate(0.47, 2.38, 0), mat = new THREE.MeshLambertMaterial({ map: bannerPicture(i, rand), side: THREE.DoubleSide, alphaHash: true }), wood = new THREE.MeshLambertMaterial({ map: picture("bark"), color: "#8a7a6c", alphaHash: true });
    solid.push([mat, wood]);
    mat.onBeforeCompile = (s) => {
      s.uniforms.time = blow.time;
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float time;").replace("#include <beginnormal_vertex>", /* glsl */ `
        float hang = 1.0 - uv.y, wave = time * 3.2 - hang * 5.0 + uv.x * 2.2 + ${(i * 1.7).toFixed(1)};
        vec3 objectNormal = normalize(vec3(-cos(wave) * 0.35 * hang, 0.0, 1.0));`).replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
        transformed.z += (sin(wave) * 0.11 + sin(wave * 0.43) * 0.16 + 0.22) * hang;
        transformed.y += hang * hang * 0.05;`);
    };
    const banner = new THREE.Group();
    banner.add(new THREE.Mesh(pole, wood), new THREE.Mesh(cloth, mat));
    banner.position.set(x, heightAt(x, z, scale), z);
    banner.rotation.set((rand() - 0.5) * 0.1, Math.atan2(-x, -z) + (rand() - 0.5) * 0.6, (rand() - 0.5) * 0.12);
    group.add(banner);
  });
  return {
    object: group,
    update(camera: THREE.Vector3) {
      spots.forEach(([x, z], i) => solid[i].forEach((m) => (m.opacity = clearView(camera, x, z))));
    },
  };
}
/** Weathered cloth with a plain woven device on it. The devices are made up. */
function bannerPicture(kind: number, rand: Rand): THREE.CanvasTexture {
  const w = 256, h = 620, c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!, [base, mark] = [["#5c1a17", "#b08d4c"], ["#22304a", "#a9a493"], ["#3d3a22", "#b39a5a"]][kind % 3];
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(w, 0);
  g.lineTo(w, h * 0.86);
  for (let x = w; x >= 0; x -= 9) g.lineTo(x, h * (0.8 + 0.16 * Math.abs(Math.sin(x * 0.024 + kind))) + (rand() - 0.5) * 46); // torn lower edge
  g.closePath();
  g.fillStyle = base;
  g.fill();
  g.globalCompositeOperation = "source-atop";
  g.strokeStyle = g.fillStyle = mark;
  g.lineWidth = 9;
  g.strokeRect(17, 17, w - 34, h * 1.2);
  g.translate(w / 2, h * 0.36);
  if (kind % 3 === 0) for (let i = 0; i < 8; i++) g.rotate(Math.PI / 4), g.fillRect(-6, 34, 12, 42); // a sun
  if (kind % 3 === 0) g.beginPath(), g.arc(0, 0, 24, 0, 7), g.fill();
  if (kind % 3 === 1) for (const y of [-55, 0, 55]) g.beginPath(), g.moveTo(-62, y + 26), g.lineTo(0, y - 26), g.lineTo(62, y + 26), g.stroke(); // three peaks
  if (kind % 3 === 2) g.beginPath(), g.arc(0, 0, 52, 0.6, 5.7), g.stroke(), g.beginPath(), g.arc(0, 0, 14, 0, 7), g.fill(); // a broken ring
  g.setTransform(1, 0, 0, 1, 0, 0);
  // Stains, fading and the weave.
  for (let i = 0; i < 900; i++) {
    g.fillStyle = rand() < 0.6 ? `rgba(15,10,8,${rand() * 0.13})` : `rgba(230,215,190,${rand() * 0.07})`;
    g.fillRect(rand() * w, rand() * h, 2 + rand() * 26, 1 + rand() * 46);
  }
  for (let y = 0; y < h; y += 3) (g.fillStyle = "rgba(0,0,0,0.09)"), g.fillRect(0, y, w, 1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
