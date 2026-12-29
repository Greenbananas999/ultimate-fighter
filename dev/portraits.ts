/**
 * Takes the pictures on the cards of the featured fights: warriors cut out against nothing, and maps without anybody. Only for development:
 * scripts/portraits.mjs opens this page and saves what window.warrior(id) and window.map(id) give back.
 */
import * as THREE from "three";
import { WarriorSchema } from "../src/data/schemas";
import { loadArena } from "../src/render/arena/load";
import { PLACES } from "../src/render/arena/places";
import { buildArena } from "../src/render/duelArena";
import type { Choreo } from "../src/render/duelChoreo";
import { Fighter } from "../src/render/duelFighter";
import { surroundings } from "../src/render/duelLight";
import { loadHuman } from "../src/render/human/data";
import { layTown } from "../src/sim/town/lay";

const files = import.meta.glob("../data/warriors/*.json", { eager: true, import: "default" }) as Record<string, unknown>;
/** Whoever looks better with another weapon than his first one in hand. */
const WEAPON: Record<string, number> = { "roman-legionary": 1, samurai: 2, "knight-templar": 1, "caribbean-pirate": 1, "scottish-highlander": 1, "viking-berserker": 1, shinobi: 1, mamluk: 2, "aztec-jaguar-warrior": 2, "lakota-warrior": 1, "zulu-impi": 1 };
/** (In a fight the sash shows which side a man is on. Here he may be on either.) */
const SASH = "#5a3d28", TALL = 800;
const HIGH = 640, still = { closeness: () => 1, rest: () => 0, wonAt: () => null, beats: [], beatsOf: () => [], feints: [], steps: () => null, guns: null };

function stage(w: number, h: number) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  return { renderer, scene: new THREE.Scene() };
}
async function setting(id: string, w: number, h: number) {
  const place = PLACES.find((p) => p.id === id)!;
  await Promise.all([loadHuman(), loadArena(place)]);
  const { renderer, scene } = stage(w, h), arena = buildArena(renderer, scene, place, 3, 10, [], place.town ? layTown(place.town, 1, true) : null);
  surroundings(renderer, scene, arena.place);
  return { renderer, scene, arena };
}

async function warrior(id: string): Promise<string> {
  // (The light of the savanna suits everybody. Its scenery is hidden.)
  const { renderer, scene, arena } = await setting("savanna", 900, HIGH * 1.5), man = WarriorSchema.parse(files[`../data/warriors/${id}.json`]), weapon = man.weapons[WEAPON[id] ?? 0].name;
  const f = new Fighter(0, man, SASH, { ...still, weaponAt: () => weapon } as unknown as Choreo), camera = new THREE.PerspectiveCamera(24, 900 / (HIGH * 1.5), 0.05, 600);
  scene.add(f.figure.root);
  f.update(1, 0, { x: 0, z: 0, yaw: 0 }, 1, 1, -1);
  f.finish();
  camera.position.set(2.6, 1.35, 6.2);
  camera.lookAt(0, 1.12, 0);
  arena.update(1, new THREE.Vector3(0, 1, 0), camera.position, [{ x: 0, z: 0 }] as never);
  scene.traverse((o) => {
    if ((o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite) && !within(o, f.figure.root)) o.visible = o.children.length > 0 && !(o instanceof THREE.Mesh);
  });
  scene.background = null;
  scene.fog = null;
  renderer.setClearColor(0, 0);
  renderer.render(scene, camera);
  const url = cut(renderer.domElement);
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
}
const within = (o: THREE.Object3D | null, root: THREE.Object3D): boolean => !!o && (o === root || within(o.parent, root));

/** Trims the empty sides, but leaves him in the middle, with his feet at the very bottom. All the pictures are equally high, so all men are to the same scale. */
function cut(from: HTMLCanvasElement): string {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  [c.width, c.height] = [from.width, from.height];
  g.drawImage(from, 0, 0);
  const { data } = g.getImageData(0, 0, c.width, c.height);
  const mid = c.width / 2;
  let [half, b] = [0, 0];
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 24) [half, b] = [Math.max(half, Math.abs(x - mid)), Math.max(b, y)];
  const out = document.createElement("canvas");
  [out.width, out.height] = [Math.ceil(half * 2), TALL];
  out.getContext("2d")!.drawImage(c, half - mid, TALL - 1 - b);
  return out.toDataURL("image/webp", 0.86);
}

async function map(id: string): Promise<string> {
  const { renderer, scene, arena } = await setting(id, 1040, 460), camera = new THREE.PerspectiveCamera(34, 1040 / 460, 0.1, 600), eye = new THREE.Vector3(1.5, 1.7, 9);
  camera.position.copy(eye);
  camera.lookAt(0, 1.6, 0);
  arena.update(1, new THREE.Vector3(0, 1, 0), eye, []);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL("image/webp", 0.72);
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
}
Object.assign(window, { warrior, map });
document.body.dataset.ready = "yes";
