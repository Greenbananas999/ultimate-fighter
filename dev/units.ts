/**
 * Every unit's flag and the man who carries it, side by side. Only for development (open /dev/units.html while
 * `npm run dev` is running); it is not part of the built app. In the address: ?only=napoleon shows the armies whose id
 * contains that word, ?only=modern the firefight companies.
 */
import * as THREE from "three";
import { loadRoster } from "../src/data/loader";
import { loadModern } from "../src/data/modernFiles";
import { SIDE_COLORS } from "../src/render/battleScene";
import { figure, type Job } from "../src/render/modern/figures";
import { kindOf } from "../src/render/battleSoldiers";
import { looksOf } from "../src/render/units";
import { paintFlag, type Flag } from "../src/render/units/flag";
import { flagOfSquad } from "../src/render/units/modern";
import { strideMaterial, unitGeometry } from "../src/render/units/soldier";

const only = new URLSearchParams(location.search).get("only") ?? "";
const { armies, battles } = loadRoster(), W = 300, H = 164;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(H, H);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100), mat = strideMaterial();
scene.add(new THREE.HemisphereLight("#dfe9ff", "#6a6a4a", 1.7));
const sun = new THREE.DirectionalLight("#fff2d8", 2.4);
sun.position.set(-3, 6, 5);
scene.add(sun);

function unit(row: HTMLElement, name: string, flag: Flag, geo: THREE.BufferGeometry, far: number, side: number) {
  const box = document.createElement("div"), c = document.createElement("canvas"), g = c.getContext("2d")!;
  box.className = "unit";
  box.title = `${(geo.index?.count ?? geo.attributes.position.count) / 3} triangles`;
  c.width = W;
  c.height = H;
  paintFlag(g, H, { flag, team: SIDE_COLORS[side] });
  const m = new THREE.Mesh(geo, mat);
  scene.add(m);
  camera.position.set(far * 0.5, far * 0.45, far);
  camera.lookAt(0, far * 0.17, 0);
  renderer.render(scene, camera);
  g.drawImage(renderer.domElement, W - H, 0, H, H);
  scene.remove(m);
  geo.dispose();
  box.append(c, `${name} (${box.title.split(" ")[0]})`);
  row.append(box);
}
function heading(text: string) {
  const h = document.createElement("h2"), row = document.createElement("div");
  h.textContent = text;
  row.className = "row";
  document.body.append(h, row);
  return row;
}
[...armies, ...battles.flatMap((b) => b.armies)].filter((a) => a.id.includes(only)).forEach((a, n) => {
  const row = heading(`${a.name} (${a.id})`);
  looksOf(a).forEach((l, i) => {
    const r = a.regiments[i], cannon = kindOf({ type: r.type, weapon: r.ranged?.weapon }) === "cannon";
    unit(row, r.name, l.flag, unitGeometry(l.dress, cannon ? "cannon" : "stand"), l.dress.mount === "elephant" ? 13 : l.dress.mount || cannon ? 9.5 : l.dress.weapon === "pike" ? 9 : 6.5, n % 2);
  });
});
if ("modern".includes(only) || !only) loadModern().companies.forEach((c, n) => {
  const row = heading(`${c.name} (${c.id})`), kinds = [...new Set(c.units.map((u) => u.kind))];
  const jobs: Job[] = ["rifle", "gunner", "smg", "leader", "engineer", "sniper", "radio", "flame", "medic"];
  jobs.forEach((job, i) => unit(row, `${kinds[i] ?? "rifle"} flag, ${job}`, flagOfSquad(c, kinds[i] ?? "rifle"), figure(i % 2 ? "kneel" : "walkA", c.look, job, i > 6), 4.6, n % 2));
});
