/** Dust, weapon glints and arrows. Pure decoration driven by the replay clock. */
import * as THREE from "three";

const MAX = 6000;

/** A fixed pool of soft round puffs. Old ones are recycled, so it can never grow or slow down. */
export class Particles {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX);
  private size0 = new Float32Array(MAX);
  private grow = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private next = 0;
  /** The first and the last place in the pool that is in use. Only that part is sent to the graphics card and drawn. */
  private low = MAX;
  private high = -1;
  private material: THREE.ShaderMaterial;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute("tint", new THREE.BufferAttribute(this.col, 4));
    geo.setAttribute("size", new THREE.BufferAttribute(this.size, 1));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: `
        attribute vec4 tint; attribute float size; uniform float uScale; varying vec4 vTint;
        void main() {
          vTint = tint;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(220.0, size * uScale / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec4 vTint;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = (1.0 - smoothstep(0.1, 0.5, d)) * vTint.a;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vTint.rgb, a);
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.send();
  }

  private send() {
    const geo = this.points.geometry, from = Math.min(this.low, MAX), count = Math.max(0, this.high - from + 1);
    geo.setDrawRange(count ? from : 0, count);
    if (!count) return;
    for (const name of ["position", "tint", "size"]) {
      const a = geo.attributes[name] as THREE.BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(from * a.itemSize, count * a.itemSize);
      a.needsUpdate = true;
    }
  }

  /** Call when the canvas size or camera lens changes so puffs keep their real-world size. */
  setScale(pixelHeight: number, fovDegrees: number) {
    this.material.uniforms.uScale.value = pixelHeight / (2 * Math.tan((fovDegrees * Math.PI) / 360));
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, r: number, g: number, b: number, a: number) {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.low = Math.min(this.low, i);
    this.high = Math.max(this.high, i);
    const o = i * 3, c = i * 4;
    this.pos[o] = x;
    this.pos[o + 1] = y;
    this.pos[o + 2] = z;
    this.vel[o] = vx;
    this.vel[o + 1] = vy;
    this.vel[o + 2] = vz;
    this.col[c] = r;
    this.col[c + 1] = g;
    this.col[c + 2] = b;
    this.col[c + 3] = 0;
    this.life[i] = this.span[i] = life;
    this.size0[i] = this.size[i] = size;
    this.grow[i] = grow;
    this.alpha[i] = a;
  }

  /** Dry earth kicked up by feet and hooves. */
  dust(x: number, y: number, z: number, strength: number, rand: () => number, tint: [number, number, number] = [1, 1, 1]) {
    const s = 0.6 + rand() * 0.5;
    this.spawn(x, y + 0.4, z, (rand() - 0.5) * 1.5, 0.6 + rand() * 0.9, (rand() - 0.5) * 1.5, 2.2 + rand() * 1.8, 2.5 * strength, 3.5 * strength, (0.74 * s + 0.2) * tint[0], (0.68 * s + 0.18) * tint[1], (0.52 * s + 0.14) * tint[2], 0.2);
  }

  /** A quick flash of sunlight off metal. */
  glint(x: number, y: number, z: number, rand: () => number) {
    this.spawn(x, y, z, (rand() - 0.5) * 2, rand() * 2, (rand() - 0.5) * 2, 0.16 + rand() * 0.14, 0.7, 0, 1, 0.97, 0.85, 0.9);
  }

  /** Muzzle flash and a rolling puff of black-powder smoke that hangs in the air. `size` 1 = musket, 3 = cannon. */
  gunshot(x: number, y: number, z: number, dirX: number, dirZ: number, size: number, rand: () => number) {
    this.spawn(x, y, z, dirX * 4, 0, dirZ * 4, 0.16, 1.5 * size, 0.8 * size, 1, 0.78, 0.35, 1);
    const push = 3 + rand() * 3 + size, grey = 0.86 + rand() * 0.1;
    this.spawn(x + dirX, y, z + dirZ, dirX * push + 0.5, 0.25 + rand() * 0.35, dirZ * push, 9 + rand() * 5 + size, 1.6 * size, 5 + 2.5 * size, grey, grey, grey * 0.98, 0.62);
  }

  update(dt: number) {
    if (dt <= 0) return;
    const drag = Math.exp(-dt * 0.9), from = this.low, to = this.high;
    this.low = MAX;
    this.high = -1;
    for (let i = from; i <= to; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.col[i * 4 + 3] = 0;
        this.size[i] = 0;
        continue;
      }
      this.low = Math.min(this.low, i);
      this.high = i;
      const o = i * 3;
      this.pos[o] += this.vel[o] * dt;
      this.pos[o + 1] += this.vel[o + 1] * dt;
      this.pos[o + 2] += this.vel[o + 2] * dt;
      this.vel[o] *= drag;
      this.vel[o + 1] *= drag;
      this.vel[o + 2] *= drag;
      const u = 1 - this.life[i] / this.span[i]; // 0 = just born, 1 = gone
      this.size[i] = this.size0[i] + this.grow[i] * u;
      this.col[i * 4 + 3] = this.alpha[i] * Math.min(1, u * 8) * (1 - u);
    }
    this.send();
  }

  clear() {
    this.life.fill(0);
    this.size.fill(0);
    for (let i = 3; i < this.col.length; i += 4) this.col[i] = 0;
    this.low = MAX;
    this.high = -1;
    this.next = 0;
    this.send();
  }
}

const ARROWS = 2400;
const FLIGHT = 1.6; // seconds in the air
const STUCK = 12; // seconds an arrow stays planted in the ground

/** Arrows fly in an arc, then stay stuck in the ground where they landed. */
export class Arrows {
  readonly lines: THREE.LineSegments;
  private data = new Float32Array(ARROWS * 7); // start xyz, end xyz, time loosed
  private used = 0;
  private next = 0;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ARROWS * 6), 3));
    this.lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: "#3a2c1c" }));
    this.lines.frustumCulled = false;
  }

  loose(sx: number, sy: number, sz: number, tx: number, ty: number, tz: number, when: number) {
    this.data.set([sx, sy, sz, tx, ty, tz, when], this.next * 7);
    this.next = (this.next + 1) % ARROWS;
    this.used = Math.min(ARROWS, this.used + 1);
  }

  update(time: number) {
    const out = (this.lines.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const d = this.data;
    for (let n = 0; n < this.used; n++) {
      const o = n * 7, p = n * 6;
      const age = time - d[o + 6];
      if (age < 0 || age > FLIGHT + STUCK) {
        out.fill(0, p, p + 6);
        continue;
      }
      const dx = d[o + 3] - d[o], dy = d[o + 4] - d[o + 1], dz = d[o + 5] - d[o + 2];
      const arc = Math.hypot(dx, dz) * 0.22;
      // Head position `u` and tail a little behind it; a landed arrow freezes at the end of its arc.
      const u = Math.min(1, age / FLIGHT);
      const tail = u - 2.4 / Math.max(10, Math.hypot(dx, dz));
      out[p] = d[o] + dx * u;
      out[p + 1] = d[o + 1] + dy * u + Math.sin(u * Math.PI) * arc;
      out[p + 2] = d[o + 2] + dz * u;
      out[p + 3] = d[o] + dx * tail;
      out[p + 4] = d[o + 1] + dy * tail + Math.sin(tail * Math.PI) * arc;
      out[p + 5] = d[o + 2] + dz * tail;
    }
    this.lines.geometry.setDrawRange(0, this.used * 2);
    this.lines.geometry.attributes.position.needsUpdate = true;
  }

  clear() {
    this.used = 0;
    this.next = 0;
  }
}
