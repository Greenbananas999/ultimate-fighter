/**
 * 3D replay of one duel. Reads the event log and per-tick frames; never changes the outcome.
 * Fighters are capsule bodies with sphere heads and a simple shape for the weapon in hand.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Warrior } from "../data/schemas";
import type { DuelEvent, DuelResult } from "../sim/duel";

export const FIGHTER_COLORS = ["#4dff8a", "#ffb547"];
type WeaponKind = "spear" | "sword" | "axe" | "bow" | "shield";

/** Guess a weapon's look from its name and range. */
export function weaponKind(name: string, range: string): WeaponKind {
  const n = name.toLowerCase();
  if (/bow|yumi|sling/.test(n)) return "bow";
  if (/shield|aspis|scutum/.test(n)) return "shield";
  if (/axe/.test(n)) return "axe";
  if (/spear|dory|yari|pilum|javelin|lance|pike|naginata/.test(n) || range === "mid") return "spear";
  return "sword";
}

function weaponMesh(kind: WeaponKind): THREE.Object3D {
  const wood = new THREE.MeshLambertMaterial({ color: "#6b4a2b" });
  const steel = new THREE.MeshLambertMaterial({ color: "#c9d1d9" });
  const g = new THREE.Group();
  switch (kind) {
    case "spear": {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.4, 6).rotateX(Math.PI / 2).translate(0, 0, 0.6), wood));
      g.add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 6).rotateX(Math.PI / 2).translate(0, 0, 1.9), steel));
      break;
    }
    case "axe": {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6).translate(0, 0.5, 0), wood));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.3, 0.28).translate(0, 1.1, 0.14), steel));
      break;
    }
    case "bow": {
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.025, 4, 16, Math.PI * 0.8).rotateZ(Math.PI * 0.6).rotateY(Math.PI / 2), wood));
      break;
    }
    case "shield": {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.06, 16).rotateX(Math.PI / 2).translate(0, 0, 0.15), new THREE.MeshLambertMaterial({ color: "#a37a2c" })));
      break;
    }
    default: {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 0.02).translate(0, 0.55, 0), steel));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05).translate(0, 0.1, 0), wood));
    }
  }
  return g;
}

interface Anim {
  kind: "attack" | "hit" | "miss" | "kill";
  start: number;
  weapon?: WeaponKind;
  crit?: boolean;
}

class Fighter {
  root = new THREE.Group();
  body: THREE.Group;
  arm = new THREE.Group();
  weapon: THREE.Object3D = new THREE.Group();
  weaponKind: WeaponKind = "sword";
  material: THREE.MeshLambertMaterial;
  anims: Anim[] = [];

  constructor(color: string, readonly w: Warrior) {
    this.material = new THREE.MeshLambertMaterial({ color });
    const skin = new THREE.MeshLambertMaterial({ color: "#d8b08c" });
    this.body = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.8, 4, 10).translate(0, 1.0, 0), this.material);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10).translate(0, 1.85, 0), skin);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.9, 0), this.material);
    const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.5, 3, 6).translate(-0.14, 0.35, 0), this.material);
    const legR = legL.clone();
    legR.position.x = 0.28;
    legL.name = "legL";
    legR.name = "legR";
    this.arm.position.set(0.38, 1.4, 0.05);
    this.arm.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.45, 3, 6).translate(0, -0.25, 0), this.material));
    this.body.add(torso, head, helmet, legL, legR, this.arm);
    this.root.add(this.body);
    const first = w.weapons.find((x) => x.range === "long") ?? w.weapons[0];
    this.setWeapon(first.name);
  }

  setWeapon(name: string) {
    const def = this.w.weapons.find((x) => x.name === name);
    this.weaponKind = weaponKind(name, def?.range ?? "short");
    this.arm.remove(this.weapon);
    this.weapon = weaponMesh(this.weaponKind);
    this.weapon.position.set(0, -0.5, 0);
    if (this.weaponKind === "sword" || this.weaponKind === "axe") this.weapon.rotation.x = Math.PI / 2.2;
    this.arm.add(this.weapon);
  }

  /** Pose the fighter for this moment. */
  update(time: number, x: number, facing: 1 | -1, walking: boolean) {
    this.root.position.x = x;
    this.root.rotation.y = facing === 1 ? Math.PI / 2 : -Math.PI / 2;
    const legL = this.body.getObjectByName("legL")!, legR = this.body.getObjectByName("legR")!;
    const step = walking ? Math.sin(time * 9) * 0.5 : 0;
    legL.rotation.x = step;
    legR.rotation.x = -step;
    this.body.position.set(0, walking ? Math.abs(Math.sin(time * 9)) * 0.05 : 0, 0);
    this.body.rotation.set(0, 0, 0);
    this.arm.rotation.set(-0.4, 0, 0);
    this.material.emissive.setRGB(0, 0, 0);

    this.anims = this.anims.filter((a) => time - a.start < (a.kind === "kill" ? 999 : 0.6));
    for (const a of this.anims) {
      const u = (time - a.start) / 0.35; // 0..1 over the move
      if (u < 0) continue;
      if (a.kind === "attack") {
        const p = Math.sin(Math.min(1, u) * Math.PI);
        if (a.weapon === "spear") {
          this.arm.rotation.x = -Math.PI / 2;
          this.arm.position.z = 0.05 + p * 0.6; // thrust
        } else if (a.weapon === "bow") {
          this.arm.rotation.x = -Math.PI / 2;
        } else if (a.weapon === "shield") {
          this.body.position.z = p * 0.4;
        } else {
          this.arm.rotation.x = -2.6 + p * 2.6; // overhead swing down
        }
      } else if (a.kind === "hit") {
        const p = Math.max(0, 1 - u);
        this.material.emissive.setRGB(p * (a.crit ? 1 : 0.8), 0, 0);
        this.body.position.z = -p * (a.crit ? 0.6 : 0.3); // knockback
        this.body.rotation.x = -p * 0.25;
      } else if (a.kind === "miss") {
        this.body.position.x = Math.sin(Math.min(1, u) * Math.PI) * 0.5; // sidestep
      } else if (a.kind === "kill") {
        const p = Math.min(1, (time - a.start) / 0.8);
        this.body.rotation.x = -p * (Math.PI / 2);
        this.body.position.y = p * 0.2;
      }
    }
    if (!this.anims.some((a) => a.kind === "attack")) this.arm.position.z = 0.05;
  }
}

interface Missile { mesh: THREE.Object3D; from: number; to: number; start: number; dur: number }

export class DuelScene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
  private controls: OrbitControls;
  private fighters: [Fighter, Fighter];
  private missiles: Missile[] = [];
  private eventIndex = 0;
  private lastTime = 0;
  private offset: number;
  private resizeObs: ResizeObserver;
  /** Called when a damage number should pop up: world position + text. */
  onPopup?: (pos: THREE.Vector3, text: string, crit: boolean) => void;

  constructor(private container: HTMLElement, private fight: DuelResult, a: Warrior, b: Warrior) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.append(this.renderer.domElement);
    this.scene.background = new THREE.Color("#07100b");
    this.scene.fog = new THREE.Fog("#07100b", 25, 70);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.camera.position.set(0, 4, 12);

    this.scene.add(new THREE.HemisphereLight("#cfe8ff", "#203020", 1.5));
    const key = new THREE.DirectionalLight("#fff0d0", 2);
    key.position.set(5, 10, 6);
    this.scene.add(key);
    // Arena: a sand disc with a lab grid.
    const sand = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#3a3326" }));
    const grid = new THREE.GridHelper(60, 60, "#4dff8a", "#1d3b29");
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.35;
    grid.position.y = 0.01;
    this.scene.add(sand, grid);

    this.fighters = [new Fighter(FIGHTER_COLORS[0], a), new Fighter(FIGHTER_COLORS[1], b)];
    this.scene.add(this.fighters[0].root, this.fighters[1].root);
    const first = fight.frames[0];
    this.offset = first ? (first.pos[0] + first.pos[1]) / 2 : 0;

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  get duration() {
    return this.fight.duration;
  }

  reset() {
    this.eventIndex = 0;
    this.lastTime = 0;
    this.missiles.forEach((m) => this.scene.remove(m.mesh));
    this.missiles = [];
    for (const f of this.fighters) f.anims = [];
    for (const f of this.fighters) f.setWeapon((f.w.weapons.find((x) => x.range === "long") ?? f.w.weapons[0]).name);
  }

  /** Fighter positions at a moment, from the per-tick frames. */
  positions(time: number): [number, number] {
    const fr = this.fight.frames;
    if (!fr.length) return [-2, 2];
    const k = Math.max(0, Math.min(fr.length - 1, Math.floor(time / 0.25)));
    const k2 = Math.min(fr.length - 1, k + 1);
    const u = Math.max(0, Math.min(1, time / 0.25 - k));
    return [0, 1].map((s) => fr[k].pos[s] + (fr[k2].pos[s] - fr[k].pos[s]) * u - this.offset) as [number, number];
  }

  /** Health and stamina at a moment. */
  vitals(time: number) {
    const fr = this.fight.frames;
    const f = fr[Math.max(0, Math.min(fr.length - 1, Math.floor(time / 0.25)))];
    return f ?? { hp: [100, 100], stamina: [100, 100] };
  }

  /** Events that have happened by `time` (for the play-by-play). */
  eventsUntil(time: number): DuelEvent[] {
    return this.fight.events.filter((e) => e.t <= time);
  }

  render(time: number) {
    if (time < this.lastTime) this.reset();
    const [x0, x1] = this.positions(time);
    const prev = this.positions(Math.max(0, time - 0.25));

    // Trigger animations for events we just passed.
    const ev = this.fight.events;
    while (this.eventIndex < ev.length && ev[this.eventIndex].t <= time) {
      const e = ev[this.eventIndex++];
      const me = this.fighters[e.actor];
      const foe = this.fighters[e.actor === 0 ? 1 : 0];
      const start = e.t;
      if (e.action === "switchWeapon" && e.weapon) me.setWeapon(e.weapon);
      if (e.action === "attack") {
        me.anims.push({ kind: "attack", start, weapon: me.weaponKind });
        if (Math.abs(x1 - x0) > 4) this.launchMissile(me, e.actor === 0 ? x0 : x1, e.actor === 0 ? x1 : x0, start);
      }
      const delay = Math.abs(x1 - x0) > 4 ? Math.min(1.2, Math.abs(x1 - x0) / 25) : 0.15;
      if (e.action === "hit") {
        foe.anims.push({ kind: "hit", start: start + delay, crit: e.crit });
        const pos = foe.root.position.clone().add(new THREE.Vector3(0, 2.4, 0));
        this.onPopup?.(pos, `-${e.damage}${e.crit ? " CRIT" : ""}`, !!e.crit);
      }
      if (e.action === "miss") foe.anims.push({ kind: "miss", start: start + delay });
      if (e.action === "kill") foe.anims.push({ kind: "kill", start: start + delay + 0.1 });
    }

    const winnerDown = (i: 0 | 1) => this.fighters[i].anims.some((a) => a.kind === "kill");
    this.fighters[0].update(time, x0, x1 >= x0 ? 1 : -1, !winnerDown(0) && Math.abs(x0 - prev[0]) > 0.05);
    this.fighters[1].update(time, x1, x0 > x1 ? 1 : -1, !winnerDown(1) && Math.abs(x1 - prev[1]) > 0.05);

    // Thrown weapons and arrows fly in an arc.
    this.missiles = this.missiles.filter((m) => {
      const u = (time - m.start) / m.dur;
      if (u > 1 || u < 0) {
        this.scene.remove(m.mesh);
        return u < 0;
      }
      m.mesh.position.set(m.from + (m.to - m.from) * u, 1.6 + Math.sin(u * Math.PI) * Math.abs(m.to - m.from) * 0.12, 0);
      m.mesh.rotation.set(0, m.to > m.from ? 0 : Math.PI, -Math.cos(u * Math.PI) * 0.5);
      return true;
    });

    // Camera keeps both fighters in view.
    const mid = (x0 + x1) / 2;
    const gap = Math.abs(x1 - x0);
    this.controls.target.lerp(new THREE.Vector3(mid, 1.2, 0), 0.08);
    const want = Math.max(7, gap * 0.9 + 4);
    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.length() < want * 0.8 || dir.length() > want * 1.6) this.camera.position.copy(this.controls.target).add(dir.setLength(want));
    this.controls.update();
    this.lastTime = time;
    this.renderer.render(this.scene, this.camera);
  }

  /** Screen position (px) of a world point, for HTML popups. */
  project(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    return { x: ((v.x + 1) / 2) * this.container.clientWidth, y: ((1 - v.y) / 2) * this.container.clientHeight };
  }

  private launchMissile(me: Fighter, from: number, to: number, start: number) {
    const mesh = me.weaponKind === "bow"
      ? new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 4).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#e8e0c8" }))
      : weaponMesh("spear").rotateY(Math.PI / 2);
    this.scene.add(mesh);
    this.missiles.push({ mesh, from, to, start, dur: Math.min(1.2, Math.abs(to - from) / 25) });
  }

  dispose() {
    this.resizeObs.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
