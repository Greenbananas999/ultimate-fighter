/** Muzzle flash, powder smoke and the dirt a stray bullet kicks up. Decoration only. */
import * as THREE from "three";
import type { Particles } from "./battleFx";
import type { Mood } from "./duelArena";

/** Seconds the flash lights up the ground and the men. */
const FLASH = 0.07;

export class GunSmoke {
  readonly object = new THREE.Group();
  private light = new THREE.PointLight("#ffb45a", 0, 14, 1.6);
  private flame: THREE.Mesh;
  private glow: THREE.Sprite;
  private until = -99;
  private since = -99;
  private tint: THREE.Color;

  constructor(private particles: Particles, mood: Mood, private rand: () => number) {
    // Smoke takes the colour of the sky, so it doesn't glow at night.
    this.tint = new THREE.Color("#e9e7e2").lerp(new THREE.Color(mood.horizon), 0.35).multiplyScalar(Math.min(1, 0.35 + mood.fill * 0.62));
    // The flame: a few crossed tongues of fire, longest along the barrel (+Z).
    const pos: number[] = [], col: number[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, long = i % 3 === 0 ? 0.55 : 0.3 + (i % 2) * 0.1, out = i % 3 === 0 ? 0.02 : 0.07, w = 0.02, s = Math.sin(a), c = Math.cos(a);
      pos.push(-s * w, c * w, 0, s * w, -c * w, 0, c * out, s * out, long);
      col.push(1, 0.92, 0.62, 1, 0.92, 0.62, 0.9, 0.3, 0.05);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    this.flame = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, fog: false }));
    this.flame.visible = false;
    // A soft ball of light round the muzzle takes the hard edges off it.
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!, fade = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, color] of [[0, "#ffe9b0"], [0.12, "#e39a3c"], [0.3, "#7a3a10"], [0.55, "#2c1204"], [0.8, "#0a0401"], [1, "#000000"]] as const) fade.addColorStop(at, color);
    x.fillStyle = fade;
    x.fillRect(0, 0, 64, 64);
    const soft = new THREE.CanvasTexture(c);
    soft.colorSpace = THREE.SRGBColorSpace;
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    this.glow.visible = false;
    this.object.add(this.light, this.flame, this.glow);
  }

  private strength = 1;

  private puff(at: THREE.Vector3, dir: THREE.Vector3, push: number, spread: number, life: number, size: number, grow: number, alpha: number) {
    const r = this.rand, shade = 0.9 + r() * 0.14, q = () => (r() - 0.5) * spread;
    this.particles.spawn(at.x + dir.x * r() * 0.15, at.y + dir.y * r() * 0.15, at.z + dir.z * r() * 0.15, dir.x * push + q() + 0.12, dir.y * push + q() * 0.6 + 0.1, dir.z * push + q(), life, size, grow, this.tint.r * shade, this.tint.g * shade, this.tint.b * shade, alpha);
  }

  /** A shot. `smoke` 1 = a musket's cloud of black powder, 0 = modern powder. `pan` is where a flintlock flashes too. */
  shot(time: number, muzzle: THREE.Vector3, dir: THREE.Vector3, smoke: number, pan: THREE.Vector3 | null, quiet = false) {
    const r = this.rand, p = this.particles;
    this.since = time;
    this.until = time + FLASH;
    this.light.position.copy(muzzle).addScaledVector(dir, 0.25);
    this.flame.position.copy(muzzle);
    this.glow.position.copy(muzzle).addScaledVector(dir, 0.14);
    this.glow.scale.setScalar(smoke > 0 ? 0.5 + smoke * 0.45 : 0.55);
    this.flame.lookAt(muzzle.clone().add(dir));
    this.flame.rotateZ(r() * 6);
    this.flame.scale.setScalar(smoke > 0 ? 0.8 + smoke * 0.45 : 0.75);
    this.strength = quiet ? 0.08 : 1;
    if (quiet) {
      // A silencer hides nearly all of the flash.
      this.flame.scale.setScalar(0.12);
      this.glow.scale.setScalar(0.12);
    }
    if (smoke > 0) {
      const n = Math.round(54 * smoke);
      // A jet out in front that slows and rolls up into a hanging cloud.
      for (let i = 0; i < n; i++) this.puff(muzzle, dir, 0.4 + (i / n) ** 1.5 * 4.6, 0.5, 2.6 + r() * 3.6, 0.12 + r() * 0.12, 0.7 + r() * 0.9, 0.36 + r() * 0.2);
      for (let i = 0; i < 10; i++) p.spawn(muzzle.x, muzzle.y, muzzle.z, dir.x * (4 + r() * 7) + (r() - 0.5) * 2, dir.y + (r() - 0.5) * 2, dir.z * (4 + r() * 7) + (r() - 0.5) * 2, 0.14 + r() * 0.25, 0.025, 0, 1, 0.65, 0.25, 1);
      if (pan) this.panFlash(time, pan, false);
    } else {
      for (let i = 0; i < 6; i++) this.puff(muzzle, dir, 0.6 + r() * 2.4, 0.4, 0.5 + r() * 0.7, 0.06, 0.4, 0.16);
      // The spent case spins out to the right.
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      p.spawn(muzzle.x - dir.x * 0.6 + side.x * 0.06, muzzle.y + 0.02, muzzle.z - dir.z * 0.6 + side.z * 0.06, side.x * 2.4, 1.4, side.z * 2.4, 0.5, 0.03, 0, 0.9, 0.7, 0.3, 1);
    }
  }

  /** Powder going off in the pan: with the shot, or instead of it. */
  panFlash(time: number, pan: THREE.Vector3, alone = true) {
    const r = this.rand, up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 6; i++) this.particles.spawn(pan.x, pan.y, pan.z, (r() - 0.5) * 1.6, 0.8 + r() * 1.8, (r() - 0.5) * 1.6, 0.1 + r() * 0.16, 0.03, 0, 1, 0.75, 0.35, 1);
    for (let i = 0; i < (alone ? 9 : 6); i++) this.puff(pan, up, 0.3 + r() * 0.8, 0.4, 1.2 + r() * 1.6, 0.05, 0.35 + r() * 0.35, 0.3);
    if (!alone) return;
    this.since = time;
    this.until = time + FLASH * 0.7;
    this.strength = 1;
    this.light.position.copy(pan);
    this.flame.scale.setScalar(0.001);
    this.glow.position.copy(pan);
    this.glow.scale.setScalar(0.4);
  }

  /** A bullet hits cover: splinters or stone chips fly back towards the man who fired, and dust hangs where it struck. */
  chips(at: THREE.Vector3, back: THREE.Vector3, wood: boolean, many: number) {
    const r = this.rand, [red, green, blue] = wood ? [0.55, 0.4, 0.24] : [0.62, 0.6, 0.57];
    for (let i = 0; i < 16 * many; i++) {
      const sp = 1.2 + r() * 3.4;
      this.particles.spawn(at.x, at.y, at.z, back.x * sp + (r() - 0.5) * 2.6, 0.6 + r() * 2.8, back.z * sp + (r() - 0.5) * 2.6, 0.35 + r() * 0.5, wood ? 0.035 : 0.028, 0, red, green, blue, 1);
    }
    for (let i = 0; i < 7 * many; i++) this.particles.spawn(at.x, at.y, at.z, back.x * (0.3 + r()) + (r() - 0.5) * 0.7, 0.2 + r() * 0.7, back.z * (0.3 + r()) + (r() - 0.5) * 0.7, 0.6 + r() * 0.8, 0.12, 0.35, red, green, blue, 0.35);
  }

  /** A bullet hits the ground. */
  dirt(at: THREE.Vector3) {
    const r = this.rand;
    for (let i = 0; i < 12; i++) this.particles.spawn(at.x, 0.03, at.z, (r() - 0.5) * 1.6, 1 + r() * 2.6, (r() - 0.5) * 1.6, 0.3 + r() * 0.45, 0.05, 0.22, 0.4, 0.35, 0.28, 0.55);
  }

  update(time: number) {
    const on = time >= this.since && time < this.until, k = on ? 1 - (time - this.since) / (this.until - this.since) : 0;
    this.light.intensity = 26 * k * this.strength;
    this.flame.visible = this.glow.visible = on;
    (this.flame.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.6 * k;
  }
}
