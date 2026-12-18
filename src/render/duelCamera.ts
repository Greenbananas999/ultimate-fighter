/**
 * The duel's camera operator. In "director" mode it picks film-style shots by itself:
 * a hero shot of each fighter before the bell, over-the-shoulder shots while they close in,
 * a low circling two-shot for the fighting, a push-in on heavy hits, and a slow orbit on the kill.
 * Drag with the mouse at any time to take the camera yourself.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Stance } from "./duelChoreo";

export interface ShotInfo {
  /** Fight seconds (negative during the intro). */
  time: number;
  /** Length of the intro in seconds. */
  intro: number;
  stances: [Stance, Stance];
  chests: [THREE.Vector3, THREE.Vector3];
  /** When the killing blow lands, and who dies (null if nobody). */
  killTime: number | null;
  loser: 0 | 1 | null;
  /** 0..1 "punch" from a recent heavy hit. */
  punch: number;
  /** Who throws or shoots next while they are far apart (the camera sits behind him). */
  shooter: 0 | 1;
  seed: number;
}

/** How quickly the camera settles on a moving shot (higher = tighter). */
const SETTLE = 3.2;

export class DuelCamera {
  readonly controls: OrbitControls;
  /** True while the director is choosing shots. */
  auto = true;
  onAutoChange: (on: boolean) => void = () => {};
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private wantPos = new THREE.Vector3();
  private wantLook = new THREE.Vector3();
  private shot = "";
  private side = 1;
  private shake = 0;
  private clock = 0;
  private mid = new THREE.Vector3();
  private lastMid = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera, private dom: HTMLElement) {
    this.controls = new OrbitControls(camera, dom);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 40;
    dom.addEventListener("pointerdown", this.takeOver);
    dom.addEventListener("wheel", this.takeOver, { passive: true });
  }

  private takeOver = () => this.setAuto(false);

  setAuto(on: boolean) {
    if (this.auto === on) return;
    this.auto = on;
    if (!on) this.controls.target.copy(this.look);
    else this.shot = ""; // cut straight back to the director's shot
    this.onAutoChange(on);
  }

  addShake(amount: number) {
    this.shake = Math.max(this.shake, amount);
  }

  update(realDt: number, s: ShotInfo) {
    const [a, b] = s.stances;
    this.mid.set((a.x + b.x) / 2, 1.15, (a.z + b.z) / 2);
    const gap = Math.hypot(b.x - a.x, b.z - a.z);

    if (!this.auto) {
      // Free camera: keep the fight centred, leave the rest to the mouse.
      this.wantLook.copy(this.mid).sub(this.lastMid);
      this.controls.target.add(this.wantLook);
      this.camera.position.add(this.wantLook);
      this.lastMid.copy(this.mid);
      this.controls.update();
      return;
    }
    this.lastMid.copy(this.mid);

    let shot: string;
    const half = s.intro / 2;
    if (s.time < -0.05) {
      // Hero shots: low, close, slowly pushing in on each fighter in turn.
      const who = s.time < -half ? 0 : 1;
      const f = s.stances[who], chest = s.chests[who];
      const u = who === 0 ? (s.time + s.intro) / half : (s.time + half) / half;
      const ang = f.yaw + (who ? -0.6 : 0.6);
      const dist = 3.1 - u * 0.5;
      shot = `hero${who}`;
      this.wantPos.set(chest.x + Math.sin(ang) * dist, chest.y - 0.45, chest.z + Math.cos(ang) * dist);
      this.wantLook.set(chest.x, chest.y + 0.12, chest.z);
    } else if (s.killTime !== null && s.loser !== null && s.time > s.killTime + 1.3) {
      // Aftermath: the winner seen from beyond the fallen, slowly pulling back.
      const w = s.stances[s.loser === 0 ? 1 : 0], chest = s.chests[s.loser === 0 ? 1 : 0], fallen = s.stances[s.loser];
      const dist = 4.6 + Math.min(2.5, (s.time - s.killTime - 1.3) * 0.5);
      const ang = w.yaw + 0.5 * this.side;
      shot = "aftermath";
      this.wantPos.set(chest.x + Math.sin(ang) * dist, 0.6, chest.z + Math.cos(ang) * dist);
      this.wantLook.set(chest.x + (fallen.x - chest.x) * 0.35, chest.y - 0.3, chest.z + (fallen.z - chest.z) * 0.35);
    } else if (gap > 9) {
      // Closing in: over the shoulder of whoever acts next.
      const f = s.stances[s.shooter], chest = s.chests[s.shooter];
      const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
      const sideways = s.shooter ? -0.9 : 0.9;
      shot = `shoulder${s.shooter}`;
      this.wantPos.set(chest.x - fx * 2.6 + fz * sideways, chest.y + 0.5, chest.z - fz * 2.6 - fx * sideways);
      this.wantLook.set(chest.x + fx * 7, 1.1, chest.z + fz * 7);
    } else {
      // The fight: a low two-shot from the side, drifting round and breathing with the action.
      if (!this.shot.startsWith("fight")) {
        // Pick the side of the line that needs the smaller camera move.
        const px = -(b.z - a.z), pz = b.x - a.x;
        this.side = (this.pos.x - this.mid.x) * px + (this.pos.z - this.mid.z) * pz >= 0 ? 1 : -1;
        if (this.shot === "" || this.shot.startsWith("hero")) this.side = s.seed % 2 ? 1 : -1;
      }
      shot = "fight";
      const axis = Math.atan2(b.x - a.x, b.z - a.z);
      const killing = s.killTime !== null && s.time > s.killTime - 0.7;
      const sway = 0.5 * Math.sin(s.time * 0.23 + s.seed) + (killing ? (s.time - s.killTime! + 0.7) * 0.28 : 0);
      const ang = axis + this.side * (Math.PI / 2 + sway);
      let dist = Math.max(4.3, gap * 0.8 + 3.1);
      if (killing) dist = Math.min(dist, 4.5);
      dist *= 1 - 0.14 * s.punch;
      const height = killing ? 0.8 : 0.95 + dist * 0.07;
      this.wantPos.set(this.mid.x + Math.sin(ang) * dist, height, this.mid.z + Math.cos(ang) * dist);
      this.wantLook.copy(this.mid);
    }

    // A new kind of shot is a cut; within a shot the camera glides.
    if (shot !== this.shot && !(shot === "fight" && this.shot.startsWith("shoulder"))) {
      this.pos.copy(this.wantPos);
      this.look.copy(this.wantLook);
    } else {
      const k = 1 - Math.exp(-realDt * SETTLE);
      this.pos.lerp(this.wantPos, k);
      this.look.lerp(this.wantLook, k);
    }
    this.shot = shot;
    this.camera.position.copy(this.pos);
    this.clock += realDt;
    this.shake *= Math.exp(-realDt * 7);
    if (this.shake > 0.003) {
      const k = this.shake * 0.09;
      this.camera.position.x += Math.sin(this.clock * 61) * k;
      this.camera.position.y += Math.sin(this.clock * 73 + 1) * k;
    }
    this.camera.lookAt(this.look);
  }

  dispose() {
    this.dom.removeEventListener("pointerdown", this.takeOver);
    this.dom.removeEventListener("wheel", this.takeOver);
    this.controls.dispose();
  }
}
