/**
 * Camera operator. You can always drag, pan and zoom by hand (OrbitControls). On top of that it can:
 *  - follow the fighting (or one regiment) by gliding the look-at point along,
 *  - swoop in low for a dramatic moment and pull back out afterwards.
 * W A S D slide it over the field and Q E turn it, for as long as they are held.
 * The person always wins: a pan or W A S D turns following off, any drag or key cancels a swoop.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/** How quickly the camera catches up with what it follows (higher = snappier). */
const FOLLOW_RATE = 1.6;
const SHOT_RATE = 1.8;
/** W A S D: how much of the distance to the ground it covers each second, so it feels the same near and far. */
const PAN_RATE = 0.7;
/** Q E: how far it turns each second, in radians (about 80 degrees). */
const TURN_RATE = 1.4;
/** By place on the keyboard, so other keyboard layouts work too. */
const CAMERA_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"]);

export class CameraRig {
  readonly controls: OrbitControls;
  follow = true;
  onFollowChange: (on: boolean) => void = () => {};
  private goalDist: number | null = null;
  private goalPolar: number | null = null;
  private saved: { dist: number; polar: number } | null = null;
  private held = new Set<string>();
  private off = new THREE.Vector3();
  private sph = new THREE.Spherical();

  /** `ground` gives the height of the land, so the camera rides over hills instead of through them. */
  constructor(private camera: THREE.PerspectiveCamera, private dom: HTMLElement, private ground: (x: number, z: number) => number) {
    const c = (this.controls = new OrbitControls(camera, dom));
    c.maxPolarAngle = Math.PI * 0.485;
    c.minDistance = 18;
    c.maxDistance = 1700;
    c.enableDamping = true;
    c.zoomToCursor = true;
    dom.addEventListener("pointerdown", this.onPointer);
    dom.addEventListener("wheel", this.onWheel, { passive: true });
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.letGo);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    // Leave shortcuts such as Ctrl+S and typing in a box alone.
    if (!CAMERA_KEYS.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select")) return;
    this.held.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent) => this.held.delete(e.code);
  private letGo = () => this.held.clear();

  private dropShot() {
    this.goalDist = this.goalPolar = null;
    this.saved = null;
  }

  /** Move and turn by whichever keys are down. */
  private steer(dt: number) {
    const down = (code: string) => (this.held.has(code) ? 1 : 0);
    const ahead = down("KeyW") - down("KeyS"), aside = down("KeyD") - down("KeyA"), turn = down("KeyQ") - down("KeyE");
    if (!ahead && !aside && !turn) return;
    this.dropShot();
    const target = this.controls.target;
    this.readOffset();
    if (turn) {
      this.sph.theta += turn * TURN_RATE * dt;
      this.camera.position.copy(target).add(this.off.setFromSpherical(this.sph));
    }
    if (ahead || aside) {
      this.setFollow(false);
      const step = (PAN_RATE * this.sph.radius * dt) / Math.hypot(ahead, aside), sin = Math.sin(this.sph.theta), cos = Math.cos(this.sph.theta);
      const x = target.x + (aside * cos - ahead * sin) * step, z = target.z - (aside * sin + ahead * cos) * step;
      this.off.set(x, target.y + this.ground(x, z) - this.ground(target.x, target.z), z).sub(target);
      target.add(this.off);
      this.camera.position.add(this.off);
    }
  }

  private onPointer = (e: PointerEvent) => {
    // A drag means "I'll take it from here": stop any swoop. A pan (right-drag) also stops following.
    this.dropShot();
    if (e.button === 2 || e.ctrlKey || e.metaKey || e.shiftKey) this.setFollow(false);
  };
  private onWheel = () => {
    this.goalDist = null;
    if (this.saved) this.saved = null;
  };

  setFollow(on: boolean) {
    if (this.follow === on) return;
    this.follow = on;
    this.onFollowChange(on);
  }

  /** Jump straight to a view (used once at the start). */
  place(target: THREE.Vector3, dist: number, polar: number, azimuth: number) {
    this.controls.target.copy(target);
    this.camera.position.copy(target).add(this.off.setFromSphericalCoords(dist, polar, azimuth));
    this.controls.update();
  }

  /** Glide to a distance / height angle over the next second or two. */
  glideTo(dist: number | null, polar: number | null) {
    this.goalDist = dist;
    this.goalPolar = polar;
  }

  /** Start a close-up: remember the current view so endShot can return to it. */
  beginShot(dist: number, polar: number) {
    this.readOffset();
    if (!this.saved) this.saved = { dist: this.sph.radius, polar: this.sph.phi };
    this.glideTo(Math.min(dist, this.sph.radius), Math.max(polar, this.sph.phi));
  }
  endShot() {
    if (!this.saved) return;
    this.glideTo(this.saved.dist, this.saved.polar);
    this.saved = null;
  }

  get distance() {
    return this.camera.position.distanceTo(this.controls.target);
  }

  private readOffset() {
    this.off.copy(this.camera.position).sub(this.controls.target);
    this.sph.setFromVector3(this.off);
  }

  /** `dt` is real seconds since the last frame; `lookAt` is where a following camera wants to look. */
  update(dt: number, lookAt: THREE.Vector3 | null) {
    const cam = this.camera, target = this.controls.target;
    this.steer(dt);
    if (this.follow && lookAt) {
      const k = 1 - Math.exp(-dt * FOLLOW_RATE);
      this.off.copy(lookAt).sub(target).multiplyScalar(k);
      target.add(this.off);
      cam.position.add(this.off);
    }
    if (this.goalDist !== null || this.goalPolar !== null) {
      this.readOffset();
      const k = 1 - Math.exp(-dt * SHOT_RATE);
      if (this.goalDist !== null) {
        this.sph.radius += (this.goalDist - this.sph.radius) * k;
        if (Math.abs(this.goalDist - this.sph.radius) < 0.5) this.goalDist = null;
      }
      if (this.goalPolar !== null) {
        this.sph.phi += (this.goalPolar - this.sph.phi) * k;
        if (Math.abs(this.goalPolar - this.sph.phi) < 0.004) this.goalPolar = null;
      }
      cam.position.copy(target).add(this.off.setFromSpherical(this.sph));
    }
    this.controls.update();
  }

  dispose() {
    this.dom.removeEventListener("pointerdown", this.onPointer);
    this.dom.removeEventListener("wheel", this.onWheel);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.letGo);
    this.controls.dispose();
  }
}
