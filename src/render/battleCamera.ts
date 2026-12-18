/**
 * Camera operator. You can always drag, pan and zoom by hand (OrbitControls). On top of that it can:
 *  - follow the fighting (or one regiment) by gliding the look-at point along,
 *  - swoop in low for a dramatic moment and pull back out afterwards,
 *  - shake very slightly when a charge hits.
 * Touching the mouse always wins: a pan turns following off, any drag cancels a swoop.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/** How quickly the camera catches up with what it follows (higher = snappier). */
const FOLLOW_RATE = 1.6;
const SHOT_RATE = 1.8;

export class CameraRig {
  readonly controls: OrbitControls;
  follow = true;
  onFollowChange: (on: boolean) => void = () => {};
  private goalDist: number | null = null;
  private goalPolar: number | null = null;
  private saved: { dist: number; polar: number } | null = null;
  private shake = 0;
  private shakeOffset = new THREE.Vector3();
  private off = new THREE.Vector3();
  private sph = new THREE.Spherical();
  private clock = 0;

  constructor(private camera: THREE.PerspectiveCamera, private dom: HTMLElement) {
    const c = (this.controls = new OrbitControls(camera, dom));
    c.maxPolarAngle = Math.PI * 0.485;
    c.minDistance = 18;
    c.maxDistance = 1700;
    c.enableDamping = true;
    c.zoomToCursor = true;
    dom.addEventListener("pointerdown", this.onPointer);
    dom.addEventListener("wheel", this.onWheel, { passive: true });
  }

  private onPointer = (e: PointerEvent) => {
    // A drag means "I'll take it from here": stop any swoop. A pan (right-drag) also stops following.
    this.goalDist = this.goalPolar = null;
    this.saved = null;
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

  addShake(amount: number) {
    this.shake = Math.max(this.shake, amount);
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
    cam.position.sub(this.shakeOffset);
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
    // A small, quickly fading tremble. Scaled by distance so it looks the same near or far.
    this.clock += dt;
    this.shake *= Math.exp(-dt * 4);
    if (this.shake > 0.002) {
      const s = this.shake * this.distance * 0.012;
      this.shakeOffset.set(Math.sin(this.clock * 47) * s, Math.sin(this.clock * 61 + 1) * s, Math.sin(this.clock * 53 + 2) * s);
      cam.position.add(this.shakeOffset);
    } else this.shakeOffset.set(0, 0, 0);
  }

  dispose() {
    this.dom.removeEventListener("pointerdown", this.onPointer);
    this.dom.removeEventListener("wheel", this.onWheel);
    this.controls.dispose();
  }
}
