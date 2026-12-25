/** The squad duel's camera: follows the planned film, or the mouse once somebody drags the picture. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { SquadChoreo } from "./choreo";
import type { Film } from "./shots";

export class SquadCamera {
  readonly controls: OrbitControls;
  auto = true;
  onAutoChange: (on: boolean) => void = () => {};
  /** What it is looking at. */
  readonly look = new THREE.Vector3(0, 1, 0);
  private pos = new THREE.Vector3();
  private want = new THREE.Vector3();
  private last = new THREE.Vector3();
  private shake = 0;
  private clock = 0;

  constructor(private camera: THREE.PerspectiveCamera, private dom: HTMLElement, private film: Film, private choreo: SquadChoreo) {
    this.controls = new OrbitControls(camera, dom);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 1.5;
    dom.addEventListener("pointerdown", this.takeOver);
    dom.addEventListener("wheel", this.takeOver, { passive: true });
  }

  private takeOver = () => this.setAuto(false);
  setAuto(on: boolean) {
    if (this.auto === on) return;
    this.auto = on;
    if (!on) this.controls.target.copy(this.look);
    this.onAutoChange(on);
  }
  addShake(amount: number) {
    this.shake = Math.max(this.shake, amount);
  }

  update(realDt: number, time: number) {
    const up = this.choreo.men.map((_, i) => i).filter((i) => this.choreo.up(i, time)), mid = this.film.middle(up.length ? up : [0], time);
    this.want.set(mid.x, 1.1, mid.z);
    if (!this.auto) {
      // Taken over: it keeps up with the fight, the rest is the mouse's.
      const by = this.want.clone().sub(this.last).clampLength(0, 1);
      this.controls.target.add(by);
      this.camera.position.add(by);
      this.last.copy(this.want);
      this.controls.update();
      this.look.copy(this.controls.target);
      return;
    }
    this.last.copy(this.want);
    const s = this.film.at(time);
    if (s.kind === "team") {
      // Before the fight: slowly past the faces of one team.
      const { eye, look } = this.film.line(this.choreo.team(s.men[0]), s.far, s.angle, (time - s.from) / (s.to - s.from));
      this.pos.set(eye.x, s.high, eye.z);
      this.look.set(look.x, 1.15, look.z);
    } else {
      const m = this.film.middle(s.men, time), angle = s.angle + s.drift * (time - (s.from + s.to) / 2), far = s.far * (1 - 0.05 * Math.min(1, (time - s.from) / 5));
      this.pos.set(m.x + Math.sin(angle) * far, s.high, m.z + Math.cos(angle) * far);
      this.look.set(m.x, s.kind === "wide" ? 0.8 : 0.98, m.z);
    }
    this.camera.position.copy(this.pos);
    this.clock += realDt;
    this.shake *= Math.exp(-realDt * 7);
    if (this.shake > 0.003) {
      this.camera.position.x += Math.sin(this.clock * 61) * this.shake * 0.09;
      this.camera.position.y += Math.sin(this.clock * 73 + 1) * this.shake * 0.09;
    }
    this.camera.lookAt(this.look);
  }

  dispose() {
    this.dom.removeEventListener("pointerdown", this.takeOver);
    this.dom.removeEventListener("wheel", this.takeOver);
    this.controls.dispose();
  }
}
