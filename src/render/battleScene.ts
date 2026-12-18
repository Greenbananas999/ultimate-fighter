/**
 * 3D battlefield. Replays a BattleResult's snapshots; never changes the outcome.
 * Every soldier is a capsule in an InstancedMesh so thousands stay fast.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { MEN_PER_CAPSULE, BATTLE_TICK, FIELD_HALF_DEPTH, FIELD_HALF_WIDTH } from "../sim/balance";
import { SNAP_FIELDS, STATE_CODES, type BattleResult, type RegState } from "../sim/battle";
import { formationFor, type Formation } from "../sim/formation";
import { groundHeight } from "./terrain";

export const SIDE_COLORS = ["#3d7bff", "#e0412f"];
const TYPE_SHADE: Record<string, number> = { infantry: 0, spear: -0.12, cavalry: 0.12, archer: 0.22, skirmisher: 0.18, elephant: -0.2, artillery: -0.25 };

interface RegView {
  form: Formation;
  mounted: boolean;
  scale: number;
  firstInstance: number;
  banner: THREE.Group;
  flag: THREE.Mesh;
  routStart: number;
  corpses: number;
  // Seeded per-soldier randomness (jitter phase, scatter direction).
  phase: Float32Array;
  scatter: Float32Array;
}

export interface FrameState {
  x: number;
  z: number;
  facing: number;
  alive: number;
  morale: number;
  state: RegState;
  target: number;
}

/** Interpolated state of one regiment at a given time. */
export function regimentAt(result: BattleResult, i: number, time: number): FrameState {
  const snaps = result.snapshots;
  const f = Math.max(0, Math.min(snaps.length - 1, time / BATTLE_TICK));
  const k = Math.floor(f);
  const k2 = Math.min(snaps.length - 1, k + 1);
  const a = snaps[k], b = snaps[k2], o = i * SNAP_FIELDS, u = f - k;
  let df = b[o + 2] - a[o + 2];
  if (df > Math.PI) df -= Math.PI * 2;
  if (df < -Math.PI) df += Math.PI * 2;
  return {
    x: a[o] + (b[o] - a[o]) * u,
    z: a[o + 1] + (b[o + 1] - a[o + 1]) * u,
    facing: a[o + 2] + df * u,
    alive: a[o + 3] + (b[o + 3] - a[o + 3]) * u,
    morale: a[o + 4] + (b[o + 4] - a[o + 4]) * u,
    state: STATE_CODES[a[o + 5]],
    target: a[o + 6],
  };
}

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export class BattleScene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private foot: THREE.InstancedMesh;
  private horse: THREE.InstancedMesh;
  private footDead: THREE.InstancedMesh;
  private horseDead: THREE.InstancedMesh;
  private arrows: THREE.LineSegments;
  private arrowData: { sx: number; sy: number; sz: number; tx: number; ty: number; tz: number; born: number }[] = [];
  private views: RegView[] = [];
  private tmp = new THREE.Object3D();
  private lastTime = 0;
  private resizeObs: ResizeObserver;

  constructor(private container: HTMLElement, private result: BattleResult) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.append(this.renderer.domElement);

    this.scene.background = new THREE.Color("#9fb8c9");
    this.scene.fog = new THREE.Fog("#9fb8c9", 900, 2600);
    this.camera = new THREE.PerspectiveCamera(50, 1, 1, 4000);
    this.camera.position.set(-230, 170, -330);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0, 0);
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 30;
    this.controls.maxDistance = 1600;
    this.controls.enableDamping = true;

    this.scene.add(new THREE.HemisphereLight("#dfefff", "#4a6b33", 1.6));
    const sun = new THREE.DirectionalLight("#fff4dd", 1.8);
    sun.position.set(300, 500, 200);
    this.scene.add(sun);
    this.buildGround();

    // Soldier geometry: foot = upright capsule; horse = long body + small rider.
    const footGeo = new THREE.CapsuleGeometry(0.35, 1.0, 3, 6).translate(0, 0.85, 0);
    const body = new THREE.CapsuleGeometry(0.5, 1.5, 3, 6).rotateX(Math.PI / 2).translate(0, 1.0, 0);
    const rider = new THREE.CapsuleGeometry(0.3, 0.7, 3, 6).translate(0, 2.0, -0.1);
    const horseGeo = mergeGeometries([body, rider])!;
    const mat = new THREE.MeshLambertMaterial();

    let footCount = 0, horseCount = 0;
    result.regiments.forEach((r) => {
      const n = formationFor({ type: r.type, count: r.start }).capsules;
      if (r.type === "cavalry" || r.type === "elephant") horseCount += n;
      else footCount += n;
    });
    this.foot = new THREE.InstancedMesh(footGeo, mat, Math.max(1, footCount));
    this.horse = new THREE.InstancedMesh(horseGeo, mat, Math.max(1, horseCount));
    this.footDead = new THREE.InstancedMesh(footGeo, mat, Math.max(1, footCount));
    this.horseDead = new THREE.InstancedMesh(horseGeo, mat, Math.max(1, horseCount));
    for (const m of [this.foot, this.horse, this.footDead, this.horseDead]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      this.scene.add(m);
    }

    // Per-regiment setup: colors, banners, random seeds.
    let fi = 0, hi = 0;
    const color = new THREE.Color();
    result.regiments.forEach((r, idx) => {
      const form = formationFor({ type: r.type, count: r.start });
      const mounted = r.type === "cavalry" || r.type === "elephant";
      const first = mounted ? hi : fi;
      color.set(SIDE_COLORS[r.side]).offsetHSL(0, 0, TYPE_SHADE[r.type] ?? 0);
      const mesh = mounted ? this.horse : this.foot;
      const dead = mounted ? this.horseDead : this.footDead;
      const deadColor = color.clone().multiplyScalar(0.45);
      for (let k = 0; k < form.capsules; k++) {
        mesh.setColorAt(first + k, color);
        dead.setColorAt(first + k, deadColor);
      }
      if (mounted) hi += form.capsules;
      else fi += form.capsules;

      const rand = seeded(idx * 7919 + 17);
      const phase = new Float32Array(form.capsules);
      const scatter = new Float32Array(form.capsules * 2);
      for (let k = 0; k < form.capsules; k++) {
        phase[k] = rand() * Math.PI * 2;
        scatter[k * 2] = rand() * 2 - 1;
        scatter[k * 2 + 1] = rand();
      }
      const { banner, flag } = this.makeBanner(r.side, r.isGeneral);
      this.scene.add(banner);
      this.views.push({ form, mounted, scale: r.type === "elephant" ? 2.2 : 1, firstInstance: first, banner, flag, routStart: -1, corpses: 0, phase, scatter });
    });
    for (const m of [this.foot, this.horse, this.footDead, this.horseDead]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
    this.footDead.count = 0;
    this.horseDead.count = 0;

    // Arrows: a pool of short line segments.
    const arrowGeo = new THREE.BufferGeometry();
    arrowGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(1500 * 6), 3));
    this.arrows = new THREE.LineSegments(arrowGeo, new THREE.LineBasicMaterial({ color: "#2b1d0e" }));
    this.arrows.frustumCulled = false;
    this.scene.add(this.arrows);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();
  }

  private buildGround() {
    const w = FIELD_HALF_WIDTH * 2 + 900, d = FIELD_HALF_DEPTH * 2 + 900;
    const geo = new THREE.PlaneGeometry(w, d, 120, 90).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const h = groundHeight(pos.getX(i), pos.getZ(i));
      pos.setY(i, h);
      c.set("#5f8f3e").offsetHSL(0, 0, h * 0.006 + (Math.sin(pos.getX(i) * 0.05) * Math.cos(pos.getZ(i) * 0.04)) * 0.02);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
  }

  private makeBanner(side: 0 | 1, general: boolean) {
    const banner = new THREE.Group();
    const h = general ? 16 : 11;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, h, 5).translate(0, h / 2, 0), new THREE.MeshLambertMaterial({ color: "#3b2a1a" }));
    const flagColor = new THREE.Color(SIDE_COLORS[side]);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(general ? 6 : 4, general ? 3.5 : 2.5).translate(general ? 3 : 2, h - (general ? 1.75 : 1.25), 0),
      new THREE.MeshLambertMaterial({ color: general ? new THREE.Color("#ffcc33") : flagColor, side: THREE.DoubleSide }),
    );
    banner.add(pole, flag);
    return { banner, flag };
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  /** Reset corpses and routs (for a replay from the start). */
  reset() {
    for (const v of this.views) {
      v.corpses = 0;
      v.routStart = -1;
    }
    this.footDead.count = 0;
    this.horseDead.count = 0;
    this.arrowData = [];
    this.lastTime = 0;
  }

  /** Draw the battle as it was at `time` seconds. */
  render(time: number) {
    const dt = Math.max(0, time - this.lastTime);
    this.lastTime = time;
    const tmp = this.tmp;
    const states = this.result.regiments.map((_, i) => regimentAt(this.result, i, time));

    this.result.regiments.forEach((info, i) => {
      const v = this.views[i];
      const s = states[i];
      const mesh = v.mounted ? this.horse : this.foot;
      const dead = v.mounted ? this.horseDead : this.footDead;
      const { cols, spacing, capsules } = v.form;
      const gone = s.state === "fled" || s.state === "destroyed";
      const living = gone ? 0 : Math.min(capsules, Math.ceil(s.alive / MEN_PER_CAPSULE));
      const sin = Math.sin(s.facing), cos = Math.cos(s.facing);
      if (s.state === "routing" && v.routStart < 0) v.routStart = time;
      const routT = v.routStart >= 0 ? time - v.routStart : 0;
      const engaged = s.state === "engaged";
      const moving = s.state === "moving" || s.state === "charging" || s.state === "routing";
      const rows = Math.ceil(living / cols);

      // Living soldiers, packed from the front rank backwards.
      for (let k = 0; k < capsules; k++) {
        const inst = v.firstInstance + k;
        if (k >= living) {
          tmp.position.set(0, -50, 0);
          tmp.scale.setScalar(0.001);
          tmp.updateMatrix();
          mesh.setMatrixAt(inst, tmp.matrix);
          continue;
        }
        const row = Math.floor(k / cols), col = k % cols;
        const ph = v.phase[k];
        let lx = (col - (cols - 1) / 2) * spacing + Math.sin(time * 1.3 + ph) * 0.15;
        let lz = (rows / 2 - row) * spacing + Math.cos(time * 1.1 + ph) * 0.15;
        if (engaged && row < 2) lz += 0.8 + Math.sin(time * 4 + ph) * 0.6; // front ranks surge into the enemy
        if (routT > 0) {
          // Scatter: spread sideways and string out as they flee.
          const spread = Math.min(1, routT / 4);
          lx += v.scatter[k * 2] * 30 * spread;
          lz += (v.scatter[k * 2 + 1] - 0.5) * 50 * spread;
        }
        const wx = s.x + lx * cos + lz * sin;
        const wz = s.z - lx * sin + lz * cos;
        const bob = moving ? Math.abs(Math.sin(time * (v.mounted ? 9 : 7) + ph)) * (v.mounted ? 0.35 : 0.2) : 0;
        tmp.position.set(wx, groundHeight(wx, wz) + bob, wz);
        tmp.rotation.set(0, s.facing + (engaged && row < 2 ? Math.sin(time * 5 + ph) * 0.3 : 0), 0);
        tmp.scale.setScalar(v.scale);
        tmp.updateMatrix();
        mesh.setMatrixAt(inst, tmp.matrix);
      }

      // Corpses: one per 10 men lost, left lying where the fighting is (the front, or anywhere if shot).
      const corpseTarget = Math.min(capsules, Math.floor((info.start - s.alive) / MEN_PER_CAPSULE));
      while (v.corpses < corpseTarget) {
        const k = v.corpses++;
        const ph = v.phase[k];
        const col = Math.floor(((Math.sin(ph * 13.7) + 1) / 2) * cols);
        const lx = (col - (cols - 1) / 2) * spacing + Math.cos(ph * 7) * 0.8;
        const lz = (engaged ? rows / 2 + 0.5 : (Math.sin(ph * 3) * rows) / 2) * spacing + Math.sin(ph * 5) * 1.5;
        const wx = s.x + lx * cos + lz * sin;
        const wz = s.z - lx * sin + lz * cos;
        tmp.position.set(wx, groundHeight(wx, wz) + 0.3, wz);
        tmp.rotation.set(Math.PI / 2, ph * 3, 0, "YXZ");
        tmp.scale.setScalar(v.scale);
        tmp.updateMatrix();
        const n = dead.count;
        dead.setMatrixAt(n, tmp.matrix);
        dead.setColorAt(n, (mesh.instanceColor ? new THREE.Color().fromBufferAttribute(mesh.instanceColor, v.firstInstance) : new THREE.Color("#333")).multiplyScalar(0.45));
        dead.count = n + 1;
        dead.instanceMatrix.needsUpdate = true;
        if (dead.instanceColor) dead.instanceColor.needsUpdate = true;
      }

      // Banner above the regiment; it droops when they run.
      v.banner.visible = !gone && living > 0;
      const back = (rows / 2) * spacing * 0.3;
      const bx = s.x - sin * back, bz = s.z - cos * back;
      v.banner.position.set(bx, groundHeight(bx, bz) + 1, bz);
      v.banner.rotation.set(routT > 0 ? 0.9 : Math.sin(time * 2 + i) * 0.05, s.facing + Math.PI / 2, 0, "YXZ");

      // Archers and slingers send arrows at their target.
      if (s.state === "shooting" && s.target >= 0 && living > 0 && dt > 0) {
        const tgt = states[s.target];
        const shots = Math.min(6, Math.round(living / 20)) * dt * 6;
        for (let n = 0; n < shots; n++) {
          if (this.arrowData.length >= 1500) break;
          const k = Math.floor(Math.random() * living);
          const row = Math.floor(k / cols), col = k % cols;
          const lx = (col - (cols - 1) / 2) * spacing, lz = (rows / 2 - row) * spacing;
          const sx = s.x + lx * cos + lz * sin, sz = s.z - lx * sin + lz * cos;
          const tx = tgt.x + (Math.random() - 0.5) * 30, tz = tgt.z + (Math.random() - 0.5) * 12;
          this.arrowData.push({ sx, sy: groundHeight(sx, sz) + 1.6, sz, tx, ty: groundHeight(tx, tz) + 0.5, tz, born: time });
        }
      }
    });

    // Fly arrows along an arc.
    const FLIGHT = 1.4;
    this.arrowData = this.arrowData.filter((a) => time - a.born < FLIGHT && time >= a.born);
    const arr = (this.arrows.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
    this.arrowData.forEach((a, n) => {
      const u = (time - a.born) / FLIGHT;
      const u2 = Math.min(1, u + 0.04);
      const p = (uu: number) => {
        const arc = Math.hypot(a.tx - a.sx, a.tz - a.sz) * 0.25;
        return [a.sx + (a.tx - a.sx) * uu, a.sy + (a.ty - a.sy) * uu + Math.sin(uu * Math.PI) * arc, a.sz + (a.tz - a.sz) * uu];
      };
      arr.set([...p(u), ...p(u2)], n * 6);
    });
    this.arrows.geometry.setDrawRange(0, this.arrowData.length * 2);
    (this.arrows.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    this.foot.instanceMatrix.needsUpdate = true;
    this.horse.instanceMatrix.needsUpdate = true;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.resizeObs.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
