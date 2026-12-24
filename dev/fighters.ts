/**
 * Fighter workshop: look at any duel fighter up close, without running a fight. Only for development
 * (open /dev/fighters.html while `npm run dev` is running); it is not part of the built app.
 *
 * In the address: ?ids=samurai,zulu-impi &view=full|face|chest|legs|back|side &weapon=0 &mood=0..3
 * &aim=0..1 (guns: level it) &load=0..1 (guns: how far through reloading)
 * &noshield (see what is behind it) &clean (no buttons) &still (one picture)
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { WarriorSchema } from "../src/data/schemas";
import { loadArena } from "../src/render/arena/load";
import { buildArena } from "../src/render/duelArena";
import type { Choreo } from "../src/render/duelChoreo";
import { Fighter } from "../src/render/duelFighter";
import { surroundings } from "../src/render/duelLight";
import { FIGHTER_COLORS } from "../src/render/duelScene";
import { loadHuman } from "../src/render/human/data";

const files = import.meta.glob("../data/warriors/*.json", { eager: true, import: "default" }) as Record<string, unknown>;
const all = Object.keys(files).map((f) => f.replace(/^.*\/|\.json$/g, ""));
const q = new URLSearchParams(location.search);
const ids = (q.get("ids") ?? all.join(",")).split(",");
const num = (name: string, or: number) => Number(q.get(name) ?? or);

/** Where the camera stands for each view: [turn, distance, height it looks at, height it stands at]. */
const VIEWS: Record<string, [number, number, number, number]> = {
  full: [0.35, 5.2, 0.98, 1.35],
  back: [Math.PI + 0.45, 5.2, 0.98, 1.35],
  side: [1.45, 5.2, 0.98, 1.35],
  face: [0.3, 1.5, 1.6, 1.62],
  chest: [0.3, 2.3, 1.25, 1.35],
  legs: [0.35, 2.6, 0.45, 0.8],
};

async function main() {
  await Promise.all([loadHuman(), loadArena(num("mood", 2))]);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.append(renderer.domElement);
  const scene = new THREE.Scene(), arena = buildArena(renderer, scene, num("mood", 2), 10);
  surroundings(renderer, scene, arena.place);

  const gap = num("gap", 1.35), fighters: Fighter[] = [];
  ids.forEach((id, i) => {
    const warrior = WarriorSchema.parse(files[`../data/warriors/${id}.json`]);
    const weapon = warrior.weapons[Math.min(num("weapon", 0), warrior.weapons.length - 1)].name;
    const still = { weaponAt: () => weapon, closeness: () => 1, rest: () => 0, beats: [], feints: [], guns: q.has("aim") || q.has("load") ? { at: () => ({ aim: q.has("load") ? 0 : num("aim", 1), sinceShot: num("shot", 99), busy: q.has("load") ? { u: num("load", 0.5), weight: 1, what: "load" } : null }) } : null } as unknown as Choreo;
    const side = (i % 2) as 0 | 1, started = performance.now(), f = new Fighter(side, warrior, FIGHTER_COLORS[side], still);
    let triangles = 0, meshes = 0;
    f.figure.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      meshes++;
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    });
    console.log(`${id}: built in ${Math.round(performance.now() - started)} ms, ${meshes} parts, ${Math.round(triangles)} triangles`);
    if (q.has("noshield") && f.figure.shieldObject) f.figure.shieldObject.visible = false;
    scene.add(f.figure.root);
    fighters.push(f);
  });

  const camera = new THREE.PerspectiveCamera(num("fov", 28), innerWidth / innerHeight, 0.05, 600);
  const orbit = new OrbitControls(camera, renderer.domElement);
  const look = (name: string) => {
    const [turn, dist, aim, eye] = VIEWS[name] ?? VIEWS.full, wide = name === "full" || name === "back" ? 1 + (ids.length - 1) * 0.22 : 1;
    const x = (num("at", 0) - (ids.length > 1 && !q.has("at") ? 0 : (ids.length - 1) / 2)) * gap;
    orbit.target.set(x, num("aim", aim), 0);
    camera.position.set(x + Math.sin(num("turn", turn)) * num("dist", dist * wide), num("eye", eye), Math.cos(num("turn", turn)) * num("dist", dist * wide));
    orbit.update();
  };
  look(q.get("view") ?? "full");
  if (!q.has("clean")) {
    const bar = document.getElementById("bar")!, go = (key: string, value: string) => {
      q.set(key, value);
      location.search = q.toString();
    };
    const pick = document.createElement("select");
    for (const id of ["(everyone)", ...all]) pick.append(new Option(id, id, false, ids.length === 1 && ids[0] === id));
    pick.onchange = () => go("ids", pick.value === "(everyone)" ? all.join(",") : pick.value);
    bar.append(pick);
    const button = (label: string, act: () => void) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.onclick = act;
      bar.append(b);
    };
    for (const v of Object.keys(VIEWS)) button(v, () => look(v));
    button("next weapon", () => go("weapon", String((num("weapon", 0) + 1) % 4)));
    button("next place", () => go("mood", String((num("mood", 2) + 1) % 4)));
  }
  const draw = (t: number, dt: number) => {
    fighters.forEach((f, i) => {
      f.update(t, dt, { x: (i - (ids.length - 1) / 2) * gap, z: 0, yaw: 0 }, 1, 1, -1);
      f.finish(dt);
    });
    arena.update(t, orbit.target, camera.position, ids.map((_, i) => ({ x: (i - (ids.length - 1) / 2) * gap, z: 0 })));
    renderer.render(scene, camera);
  };
  draw(1, 0);
  let last = performance.now();
  if (!q.has("still")) renderer.setAnimationLoop((now) => {
    draw(1 + now / 1000, Math.min(0.1, (now - last) / 1000));
    last = now;
  });
  document.body.dataset.ready = "yes"; // for screenshot tools
}
main().catch((e: unknown) => {
  document.getElementById("error")!.textContent = String(e);
  document.body.dataset.ready = "failed";
  throw e;
});
