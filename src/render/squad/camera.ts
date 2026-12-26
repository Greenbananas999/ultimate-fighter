/** The squad duel's camera: follows the planned film, or the mouse once somebody drags the picture. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { LENS } from "./angles";
import type { SquadChoreo } from "./choreo";
import type { Film } from "./shots";

/** Once the mouse has it: how closely the camera goes along with the fight (higher = closer). */
const KEEPS_UP = 4;

export class SquadCamera {
  readonly controls: OrbitControls;
  auto = true;
  onAutoChange: (on: boolean) => void = () => {};
  /** What it is looking at. */
  readonly look = new THREE.Vector3(0, 1, 0);
  private pos = new THREE.Vector3();
  private want = new THREE.Vector3();
  private last = new THREE.Vector3();
  private by = new THREE.Vector3();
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

  private zoom(lens: number) {
    if (Math.abs(this.camera.fov - lens) < 0.01) return;
    this.camera.fov = lens;
    this.camera.updateProjectionMatrix();
  }

  update(realDt: number, time: number) {
    const up = this.choreo.men.map((_, i) => i).filter((i) => this.choreo.up(i, time)), mid = this.film.angles.middle(up.length ? up : [0], time);
    this.want.set(mid.x, 1.1, mid.z);
    if (!this.auto) {
      this.zoom(this.camera.fov + (LENS - this.camera.fov) * (1 - Math.exp(-realDt * 4)));
      // Taken over: it keeps up with the fight, the rest is the mouse's. (Gently: the middle of the men leaps when one of them dies.)
      const by = this.by.subVectors(this.want, this.last).multiplyScalar(1 - Math.exp(-realDt * KEEPS_UP));
      this.controls.target.add(by);
      this.camera.position.add(by);
      this.last.add(by);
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
      this.zoom(s.lens);
    } else {
      const { eye, look, lens } = this.film.angles.view(s, time);
      this.pos.set(eye.x, eye.y, eye.z);
      this.look.set(look.x, look.y, look.z);
      this.zoom(lens);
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
