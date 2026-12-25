/** 3D firefight. Replays a FireResult man by man and never changes the outcome. */
import * as THREE from "three";
import type { Company, UnitKind } from "../../data/companies";
import { FIRE, GAS } from "../../sim/balance";
import { LOOKS, MAN_FIELDS, SQUAD_FIELDS, SQUAD_STATES, type FireResult, type ManInfo, type TankInfo } from "../../sim/modern/firefight";
import type { FireField } from "../../sim/modern/ground";
import type { SquadState } from "../../sim/modern/men";
import type { Shot } from "../../sim/modern/shooting";
import { CameraRig } from "../battleCamera";
import { Particles } from "../battleFx";
import { SIDE_COLORS } from "../battleScene";
import { FlagLayer } from "../units/flagLayer";
import { flagOfSquad } from "../units/modern";
import { aimSun, buildLights, seeded } from "../battleWorld";
import { groundHeight, setGround } from "../terrain";
import { buildBocage, type Bocage } from "./bocage";
import { figure, FIGURES, type Figure, type Job } from "./figures";
import { buildLandscape, landscapeOf, type Scenery } from "./landscape";
import { Tanks } from "./tanks";
import { Grenades, THROW_SECONDS, Tracers } from "./tracers";

/** Barrel height above the ground in each pose. */
const MUZZLE: Record<string, number> = { run: 1.1, stand: 1.2, kneel: 1.13, prone: 0.38 };
/** Men are drawn this much bigger than life, so they can be told apart from the air. */
const SCALE = 1.2;
/** Closer than this a battalion shows its squads' flags, further away its companies'. */
const TAGS_SPLIT = 300, TAGS_RIDES = 90;

/** Further away than this the men are drawn with fewer corners; nobody can tell. */
const ROUGH_FROM = 85;
const WHEELED = new Set<UnitKind>(["tank", "car", "carrier"]);

/** Short labels for the kinds of squad that have no number. */
const TAGS: Partial<Record<UnitKind, string>> = { tank: "TANK", car: "CAR", mortar: "MORT", mg: "MG", gun: "AT", engineer: "ENG", scout: "SCOUT", sniper: "SNIPE" };
const RIDES: Partial<Record<TankInfo["model"], string>> = { m3: "HT", sdkfz251: "HT", "sdkfz251-9": "HT 75", gmc: "TRUCK", opel: "TRUCK", jeep: "JEEP", kubelwagen: "CAR", bmp2: "BMP", bmp1: "BMP", bradley: "BRADLEY" };

export interface SquadFrame { ok: number; nerve: number; state: SquadState; pin: number; x: number; z: number }

export class FirefightScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly rig: CameraRig;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.5, 7500);
  private sun: THREE.DirectionalLight;
  /** One mesh for each side, pose and job, with a fine and a rough shape. */
  private meshes = new Map<string, { mesh: THREE.InstancedMesh; fine: THREE.BufferGeometry; rough: THREE.BufferGeometry }>();
  private jobs: Job[];
  private rough = false;
  private discs: THREE.InstancedMesh;
  /** A flag for every squad, then one for every company of a battalion. */
  private flags: FlagLayer;
  private companyFlags: { side: 0 | 1; company: number }[] = [];
  private big = false;
  private company: { side: 0 | 1; company: number } | null = null;
  private particles = new Particles();
  private tracers = new Tracers();
  private grenades = new Grenades();
  private bocage: Bocage;
  private scenery: Scenery;
  private tanks: Tanks;
  /** Bazookas on shoulders, and mortar tubes on the ground. */
  private launchers: THREE.InstancedMesh;
  private mortars: THREE.InstancedMesh;
  private gapsShown = -1;
  private rand = seeded(1944);
  private o = new THREE.Object3D();
  private yaw: Float32Array;
  private stride: Float32Array;
  /** When each man was hit, for the fall. */
  private fell: Float32Array;
  /** Men who carry the squad's machine gun now, whatever they did before. */
  private bigGun: Uint8Array;
  /** Men who took over a dead man's bazooka. */
  private bearers = new Set<number>();
  /** Every smoke bomb of the fight, in order. */
  private clouds: Shot[];
  /** Every gas shell of the fight, in order, with the wind that carries its cloud away. */
  private gasShells: Shot[] = [];
  private wind = { x: 0, z: 0 };
  private nextShot = 0;
  private nextThrow = 0;
  private nextPass = 0;
  private lastTime = 0;
  private lastReal = performance.now();
  private focus = -1;
  private highlight = -1;
  private act = new THREE.Vector3();
  private ro: ResizeObserver;
  frames: SquadFrame[] = [];

  constructor(private box: HTMLElement, private result: FireResult, companies: [Company, Company], field: FireField) {
    setGround(field.base);
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    box.append(this.renderer.domElement);
    this.scene.fog = new THREE.Fog(landscapeOf(field).horizon, 380, 1700);
    this.rig = new CameraRig(this.camera, this.renderer.domElement, groundHeight);
    this.rig.controls.minDistance = 7;
    this.big = !!field.half;
    this.rig.controls.maxDistance = this.big ? 1400 : 800;
    this.sun = buildLights(this.scene);
    this.bocage = buildBocage(field);
    this.tanks = new Tanks(result);
    const steel = new THREE.MeshLambertMaterial({ color: "#3a3d33" });
    this.launchers = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 7).rotateX(Math.PI / 2).translate(0.22, 0, 0.1), steel, Math.max(1, result.men.filter((m) => m.rocket).length + result.rocketPassed.length));
    this.mortars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 1.1, 8).translate(0, 0.55, 0).rotateX(0.42), steel, Math.max(1, result.squads.filter((s) => s.kind === "mortar").length));
    this.launchers.frustumCulled = this.mortars.frustumCulled = false;
    this.launchers.castShadow = this.mortars.castShadow = true;
    this.scenery = buildLandscape(field);
    this.scene.add(...this.scenery.parts, this.bocage.group, this.tanks.group, this.launchers, this.mortars);

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.jobs = result.men.map((m) => jobOf(m, result.squads[m.squad].kind, companies[m.side]));
    for (const side of [0, 1] as const) {
      const heads = new Map<Job, number>([["gunner", result.gunPassed.filter((p) => result.men[p.man].side === side).length]]);
      result.men.forEach((m, i) => m.side === side && heads.set(this.jobs[i], (heads.get(this.jobs[i]) ?? 0) + 1));
      for (const [job, n] of heads)
        for (const f of n ? FIGURES : []) {
          const fine = figure(f, companies[side].look, job), rough = figure(f, companies[side].look, job, true), mesh = new THREE.InstancedMesh(fine, mat, n);
          mesh.castShadow = true;
          mesh.frustumCulled = false;
          mesh.count = 0;
          this.meshes.set(`${side}${f}${job}`, { mesh, fine, rough });
          this.scene.add(mesh);
        }
    }
    this.discs = new THREE.InstancedMesh(new THREE.RingGeometry(0.42, 0.62, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false }), result.men.length);
    const c = new THREE.Color();
    result.men.forEach((m, i) => this.discs.setColorAt(i, c.set(SIDE_COLORS[m.side])));
    this.discs.frustumCulled = false;
    const rides = new Map(result.tanks.map((t) => [t.squad, RIDES[t.model]]));
    const label = (i: number) => {
      const s = result.squads[i];
      return (s.kind === "gun" ? null : rides.get(i)) ?? TAGS[s.kind] ?? (s.kind === "hq" ? (s.platoon ? `${s.platoon} HQ` : "CO") : `${s.platoon}-${s.name.match(/\d+/)?.[0] ?? ""}`);
    };
    companies.forEach((c, side) => c.parts?.forEach((_, k) => this.companyFlags.push({ side: side as 0 | 1, company: k + 1 })));
    this.flags = new FlagLayer([
      ...result.squads.map((s, i) => ({ flag: flagOfSquad(companies[s.side], s.kind), team: SIDE_COLORS[s.side], general: s.kind === "hq" && !s.platoon, label: label(i) })),
      ...this.companyFlags.map((c) => ({ flag: flagOfSquad(companies[c.side], "rifle"), team: SIDE_COLORS[c.side], label: `${companies[c.side].parts![c.company - 1].letter} CO` })),
    ], 160);
    this.scene.add(this.discs, this.tracers.lines, this.grenades.mesh, this.particles.points, this.flags.mesh);

    this.yaw = Float32Array.from(result.men, (_, i) => result.manSnaps[0][i * MAN_FIELDS + 2]);
    this.stride = Float32Array.from(result.men, () => this.rand() * 6);
    this.fell = new Float32Array(result.men.length).fill(-1);
    this.bigGun = this.firstGunners();
    this.clouds = result.shots.filter((s) => s.what === "smoke");
    this.gasShells = result.shots.filter((s) => s.what === "gas");
    this.wind = field.wind ?? { x: 0, z: 0 };
    this.rig.place(new THREE.Vector3(0, 0, this.big ? -60 : -40), this.big ? 430 : 230, this.big ? 0.92 : 1.02, -2.75);
    // From the middle of a battalion field both sides are out of sight, so start above one of the companies.
    if (this.big) this.watchCompany(0, 2);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(box);
    this.resize();
  }
  private firstGunners() {
    return Uint8Array.from(this.result.men, (m) => Number(m.kind === "auto" || m.kind === "mg"));
  }
  resize() {
    const w = this.box.clientWidth, h = this.box.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.particles.setScale(h * this.renderer.getPixelRatio(), this.camera.fov);
  }
  reset(to = 0) {
    this.tracers.clear();
    this.grenades.clear();
    this.particles.clear();
    this.bigGun = this.firstGunners();
    this.fell.fill(-1);
    this.nextShot = this.nextThrow = Math.max(0, this.result.shots.findIndex((s) => s.t >= to));
    this.nextPass = 0;
    this.lastTime = to;
    // Men already down stay down without falling again.
    const snap = this.result.manSnaps[Math.min(this.result.manSnaps.length - 1, Math.floor(to / FIRE.TICK))];
    this.result.men.forEach((_, i) => {
      if (LOOKS[snap[i * MAN_FIELDS + 3]] === "dead" || LOOKS[snap[i * MAN_FIELDS + 3]] === "wounded") this.fell[i] = to - 9;
    });
  }
  /** Follow a whole company, or let go with null. */
  watchCompany(side: 0 | 1 | null, company: number) {
    this.focus = -1;
    this.company = side === null ? null : { side, company };
    this.rig.setFollow(true);
    if (side !== null) this.rig.glideTo(190, 0.95);
  }
  watch(squad: number) {
    this.focus = squad;
    this.company = null;
    this.rig.setFollow(true);
    if (squad >= 0) this.rig.glideTo(48, 1.12);
  }
  overview() {
    this.focus = -1;
    this.company = null;
    this.rig.setFollow(true);
    this.rig.glideTo(this.big ? 760 : 430, 0.75);
  }
  setHighlight(squad: number) {
    this.highlight = squad;
  }

  /** Draw the fight as it was at `time` seconds. */
  render(time: number) {
    const now = performance.now(), real = Math.min(0.1, (now - this.lastReal) / 1000);
    this.lastReal = now;
    if (time < this.lastTime || time - this.lastTime > 4) this.reset(time);
    const dt = Math.max(0, time - this.lastTime);
    this.lastTime = time;
    const snaps = this.result.manSnaps, at = Math.min(snaps.length - 1, time / FIRE.TICK), k = Math.floor(at), a = snaps[k], b = snaps[Math.min(snaps.length - 1, k + 1)], u = at - k;
    while (this.nextPass < this.result.gunPassed.length && this.result.gunPassed[this.nextPass].t <= time) this.bigGun[this.result.gunPassed[this.nextPass++].man] = 1;

    this.bearers.clear();
    for (const p of this.result.rocketPassed) if (p.t <= time) this.bearers.add(p.man);
    this.smoke(time, dt);
    this.gas(time, dt);

    const rough = this.rig.distance > ROUGH_FROM;
    for (const m of this.meshes.values()) {
      m.mesh.count = 0;
      if (rough !== this.rough) m.mesh.geometry = rough ? m.rough : m.fine;
    }
    this.rough = rough;
    this.launchers.count = this.mortars.count = 0;
    const holes = this.result.gaps.filter((g) => g.t <= time);
    if (holes.length !== this.gapsShown) {
      this.bocage.setGaps(holes);
      if (this.gapsShown >= 0 && dt > 0 && holes.length > this.gapsShown) for (const g of holes.slice(this.gapsShown)) this.debris(g.x, g.z);
      this.gapsShown = holes.length;
    }
    this.tanks.update(at, dt, this.particles, this.rand);
    const sums = this.result.squads.map(() => ({ x: 0, z: 0, n: 0 }));
    this.result.men.forEach((man, i) => {
      const o = i * MAN_FIELDS, x = a[o] + (b[o] - a[o]) * u, z = a[o + 1] + (b[o + 1] - a[o + 1]) * u, look = LOOKS[a[o + 3]];
      if (look === "gone") return this.disc(i, x, z, 0);
      if (look === "inside") {
        (sums[man.squad].x += x), (sums[man.squad].z += z), sums[man.squad].n++;
        return this.disc(i, x, z, 0);
      }
      const speed = Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1]) / FIRE.TICK, up = groundHeight(x, z);
      this.yaw[i] += Math.atan2(Math.sin(a[o + 2] - this.yaw[i]), Math.cos(a[o + 2] - this.yaw[i])) * Math.min(1, dt * 9);
      this.stride[i] += dt * (look === "run" ? 3.1 : 1.8);
      let pose: Figure, tilt = 0;
      if (look === "dead" || look === "wounded") {
        if (this.fell[i] < 0) this.fell[i] = time;
        const f = (time - this.fell[i]) / 0.45;
        pose = f < 1 ? "kneel" : "fallen";
        tilt = f < 1 ? -f * 1.2 : 0;
      } else if (look === "captured") pose = "handsUp";
      else if (look === "run" || look === "stand") {
        // Climbing a bank shows as standing still for a moment.
        const beat = Math.floor(this.stride[i] * 2) % 2 === 0;
        pose = look === "run" ? (beat ? "runA" : "runB") : beat ? "walkA" : "walkB";
        if (speed < 0.05) pose = "kneel";
      } else pose = look;
      const mesh = this.meshes.get(`${man.side}${pose}${this.bigGun[i] ? "gunner" : this.jobs[i]}`)!.mesh;
      if (mesh.count < mesh.instanceMatrix.count) {
        this.o.position.set(x, up + (look === "run" && speed > 0.05 ? Math.abs(Math.sin(this.stride[i] * Math.PI * 2)) * 0.07 : 0), z);
        this.o.rotation.set(tilt, this.yaw[i], 0, "YXZ");
        this.o.scale.setScalar(SCALE);
        this.o.updateMatrix();
        mesh.setMatrixAt(mesh.count++, this.o.matrix);
      }
      if ((man.rocket || this.bearers.has(i)) && (pose === "kneel" || pose === "walkA" || pose === "walkB") && !tilt && look !== "dead" && look !== "wounded") {
        this.o.position.set(x, up + (pose === "kneel" ? 1.35 : 1.75), z);
        this.o.rotation.set(0, this.yaw[i], 0);
        this.o.scale.setScalar(SCALE);
        this.o.updateMatrix();
        this.launchers.setMatrixAt(this.launchers.count++, this.o.matrix);
      }
      const fit = look !== "dead" && look !== "wounded" && look !== "captured";
      this.disc(i, x, z, fit ? (man.squad === this.highlight || man.squad === this.focus ? 1.7 : 1) : 0);
      if (fit) (sums[man.squad].x += x), (sums[man.squad].z += z), sums[man.squad].n++;
      if (look === "run" && speed > 1 && this.rand() < dt * 0.7) this.particles.dust(x, up, z, 0.3, this.rand);
    });
    for (const m of this.meshes.values()) m.mesh.instanceMatrix.needsUpdate = true;
    this.discs.instanceMatrix.needsUpdate = true;
    this.result.squads.forEach((q, i) => {
      if (q.kind !== "mortar" || !sums[i].n) return;
      const x = sums[i].x / sums[i].n, z = sums[i].z / sums[i].n + (q.side ? -1.2 : 1.2);
      this.o.position.set(x, groundHeight(x, z), z);
      this.o.rotation.set(0, q.side ? Math.PI : 0, 0);
      this.o.scale.setScalar(SCALE);
      this.o.updateMatrix();
      this.mortars.setMatrixAt(this.mortars.count++, this.o.matrix);
    });
    this.launchers.instanceMatrix.needsUpdate = this.mortars.instanceMatrix.needsUpdate = true;

    this.fireShots(time, a);
    this.tracers.update(time);
    this.grenades.update(time);
    this.particles.update(dt);

    const ss = this.result.squadSnaps[k];
    this.frames = sums.map((s, i) => ({ ok: ss[i * SQUAD_FIELDS], nerve: ss[i * SQUAD_FIELDS + 1], state: SQUAD_STATES[ss[i * SQUAD_FIELDS + 2]], pin: ss[i * SQUAD_FIELDS + 3], x: s.n ? s.x / s.n : 0, z: s.n ? s.z / s.n : 0 }));
    this.placeFlags(sums);
    this.rig.update(real, this.lookAt(sums));
    aimSun(this.sun, this.rig.controls.target, Math.min(420, this.rig.distance));
    this.scenery.lookThrough(this.rig.distance < 100 ? this.rig.distance * 0.93 : 0);
    this.flags.update(time, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  private disc(i: number, x: number, z: number, size: number) {
    this.o.position.set(x, groundHeight(x, z) + 0.07, z);
    this.o.rotation.set(0, 0, 0);
    // From high up the men are specks, so their rings grow to show where everyone is.
    this.o.scale.setScalar(size * Math.max(1, this.rig.distance / 210) || 0.0001);
    this.o.updateMatrix();
    this.discs.setMatrixAt(i, this.o.matrix);
  }

  private fireShots(time: number, snap: Float32Array) {
    const shots = this.result.shots, from = new THREE.Vector3(), to = new THREE.Vector3();
    // Grenades leave the hand a little before the sim says they go off.
    for (; this.nextThrow < shots.length && shots[this.nextThrow].t - THROW_SECONDS <= time; this.nextThrow++) {
      const s = shots[this.nextThrow];
      if (s.rounds || (s.what && s.what !== "grenade" && s.what !== "launched")) continue;
      const o = s.from * MAN_FIELDS, x = snap[o], z = snap[o + 1];
      this.grenades.toss({ ax: x, ay: groundHeight(x, z) + 1.6, az: z, bx: s.x, by: groundHeight(s.x, s.z), bz: s.z, lands: s.t });
    }
    let shown = 0;
    for (; this.nextShot < shots.length && shots[this.nextShot].t <= time; this.nextShot++) {
      const s = shots[this.nextShot], y = groundHeight(s.x, s.z);
      this.act.lerp(to.set(s.x, 0, s.z), 0.012);
      if (!s.rounds) {
        this.explode(s, snap, y);
        continue;
      }
      if (shown++ > 60) continue; // plenty for one frame at high speed
      const o = s.from * MAN_FIELDS, x = snap[o], z = snap[o + 1], d = Math.hypot(s.x - x, s.z - z) || 1, dx = (s.x - x) / d, dz = (s.z - z) / d;
      from.set(x + dx * 1.3, groundHeight(x, z) + (LOOKS[snap[o + 3]] === "inside" ? 2.3 : (MUZZLE[LOOKS[snap[o + 3]]] ?? 1) * SCALE), z + dz * 1.3);
      const bangs = Math.min(5, Math.ceil(s.rounds / 2));
      for (let n = 0; n < bangs; n++) {
        const over = s.hit && n === 0 ? 0 : 6 + this.rand() * 14;
        to.set(s.x + dx * over + (n ? (this.rand() - 0.5) * 2.5 : 0), y + 0.3 + this.rand() * 1.1, s.z + dz * over + (n ? (this.rand() - 0.5) * 2.5 : 0));
        this.tracers.fire(from, to, s.t + n * 0.09, this.result.men[s.from].side === 1);
      }
      this.particles.spawn(from.x, from.y, from.z, dx * 2, 0, dz * 2, 0.09, bangs > 1 ? 1.1 : 0.7, 0.3, 1, 0.85, 0.5, 1);
      this.particles.spawn(from.x + dx * 0.4, from.y, from.z + dz * 0.4, dx * 1.5, 0.5, dz * 1.5, 1.4 + this.rand() * 0.8, 0.45, 2.1, 0.86, 0.86, 0.83, 0.2);
      if (this.rand() < 0.6) this.particles.spawn(s.x + (this.rand() - 0.5) * 2, y + 0.2, s.z + (this.rand() - 0.5) * 2, 0, 1.6 + this.rand() * 1.5, 0, 0.7, 0.4, 1.1, 0.5, 0.43, 0.32, 0.55);
    }
  }

  /** Earth and smoke, bigger for bigger things. Shells and rockets also flash at the gun and leave a streak. */
  private explode(s: Shot, snap: Float32Array, y: number) {
    const fx = this.particles, size = s.what === "mortar" ? 1.7 : s.what === "howitzer" ? 2.6 : s.what === "shell" ? 2 : s.what === "charge" ? 3 : s.what === "piercing" || s.what === "rocket" || s.what === "launched" ? 0.8 : 1;
    if (s.what === "flame") return this.flame(s, snap, y);
    if (s.what === "smoke") return; // see smoke()
    if (s.what === "shell" || s.what === "piercing" || s.what === "rocket") {
      const o = s.from * MAN_FIELDS, x = snap[o], z = snap[o + 1], d = Math.hypot(s.x - x, s.z - z) || 1, dx = (s.x - x) / d, dz = (s.z - z) / d, gun = s.what !== "rocket", from = new THREE.Vector3(x + dx * (gun ? 2.6 : 1), groundHeight(x, z) + (gun ? 2.4 : 1.5), z + dz * (gun ? 2.6 : 1));
      this.tracers.fire(from, new THREE.Vector3(s.x, y + 1, s.z), s.t - 0.05, this.result.men[s.from].side === 1);
      fx.spawn(from.x, from.y, from.z, dx * 3, 0, dz * 3, 0.14, gun ? 3.2 : 1.5, 1, 1, 0.82, 0.5, 1);
      // Smoke goes forward from a gun, backward from a rocket.
      for (let n = 0; n < 6; n++) fx.spawn(from.x, from.y, from.z, dx * (gun ? 5 : -6) * this.rand() + (this.rand() - 0.5) * 3, 0.5 + this.rand(), dz * (gun ? 5 : -6) * this.rand() + (this.rand() - 0.5) * 3, 1.6 + this.rand(), 0.8, 3, 0.8, 0.79, 0.75, 0.35);
    }
    fx.spawn(s.x, y + 0.6, s.z, 0, 0, 0, 0.16 + size * 0.04, 5 * size, 3, 1, 0.8, 0.45, 1);
    for (let n = 0; n < 9 * size; n++) fx.spawn(s.x, y + 0.3, s.z, (this.rand() - 0.5) * 7 * size, (2 + this.rand() * 5) * size, (this.rand() - 0.5) * 7 * size, 1.8 + this.rand() * 1.8, 1.6 * size, 4 * size, 0.33, 0.29, 0.23, 0.6);
  }
  /** Smoke bombs keep pouring out white smoke until they burn out. */
  private smoke(time: number, dt: number) {
    for (const s of this.clouds) {
      if (s.t > time) return;
      const age = time - s.t;
      if (age > FIRE.SMOKE_SECONDS || this.rand() > dt * 7) continue;
      const a = this.rand() * Math.PI * 2, d = Math.min(1, 0.25 + age / 12) * FIRE.SMOKE_RADIUS * Math.sqrt(this.rand()), x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d;
      this.particles.spawn(x, groundHeight(x, z) + 1.5, z, (this.rand() - 0.5) * 0.8, 0.35 + this.rand() * 0.4, (this.rand() - 0.5) * 0.8, 7 + this.rand() * 4, 4, 9, 0.9, 0.9, 0.88, 0.5);
    }
  }
  /** Gas lies low where the shell burst, drifts downwind, spreads and thins out until there is nothing left of it. */
  private gas(time: number, dt: number) {
    for (const s of this.gasShells) {
      if (s.t > time) return;
      const age = time - s.t, thick = 1 - age * GAS.FADES;
      if (thick < 0.08 || this.rand() > dt * 9) continue;
      const r = Math.min(GAS.RADIUS[1], GAS.RADIUS[0] + age * 0.35), a = this.rand() * Math.PI * 2, d = r * Math.sqrt(this.rand());
      const x = s.x + this.wind.x * age + Math.sin(a) * d, z = s.z + this.wind.z * age + Math.cos(a) * d;
      this.particles.spawn(x, groundHeight(x, z) + 0.5, z, this.wind.x * 0.6, 0.1 + this.rand() * 0.25, this.wind.z * 0.6, 9 + this.rand() * 5, 3.5, 8, 0.78, 0.82, 0.44, 0.34 * thick);
    }
  }
  /** A jet of burning fuel from the man to the target, then black smoke. */
  private flame(s: Shot, snap: Float32Array, y: number) {
    const fx = this.particles, o = s.from * MAN_FIELDS, x = snap[o], z = snap[o + 1], from = groundHeight(x, z) + 1.3;
    for (let n = 0; n < 34; n++) {
      const f = 0.1 + this.rand() * 0.9, w = f * 2.2;
      fx.spawn(x + (s.x - x) * f + (this.rand() - 0.5) * w, from + (y + 0.6 - from) * f + this.rand() * w * 0.5, z + (s.z - z) * f + (this.rand() - 0.5) * w, (s.x - x) * 0.25, 0.8 + this.rand() * 1.5, (s.z - z) * 0.25, 0.5 + this.rand() * 0.7, 0.8 + f, 2.2 + f, 1, 0.5 + this.rand() * 0.25, 0.12, 0.85);
    }
    for (let n = 0; n < 10; n++) fx.spawn(s.x + (this.rand() - 0.5) * 3, y + 1, s.z + (this.rand() - 0.5) * 3, 0.5, 2 + this.rand() * 2, 0.3, 3.5 + this.rand() * 2, 1.4, 5, 0.1, 0.1, 0.1, 0.5);
  }
  /** Earth thrown about where a tank bursts through a hedge. */
  private debris(x: number, z: number) {
    const y = groundHeight(x, z);
    for (let n = 0; n < 26; n++) this.particles.spawn(x + (this.rand() - 0.5) * 5, y + this.rand() * 1.6, z + (this.rand() - 0.5) * 3, (this.rand() - 0.5) * 5, 1 + this.rand() * 3, (this.rand() - 0.5) * 5, 1.6 + this.rand() * 1.4, 1, 3, 0.36, 0.32, 0.22, 0.6);
  }

  /** Every squad's flag flies over it and keeps about the same size on screen. */
  private placeFlags(sums: { x: number; z: number; n: number }[]) {
    const eye = this.camera.position, away = (x: number, y: number, z: number) => Math.hypot(x - eye.x, y - eye.y, z - eye.z);
    this.result.squads.forEach((s, i) => {
      const f = this.frames[i], chosen = i === this.focus || i === this.highlight, y = groundHeight(f.x, f.z) + (WHEELED.has(s.kind) ? 3.2 : 2.3), d = away(f.x, y, f.z);
      // Of a battalion seen from far away only the companies' flags are shown. Trucks and half-tracks get one up close: from further off it is the men who matter.
      const shown = sums[i].n > 0 && f.state !== "out" && (chosen || ((!this.big || d <= TAGS_SPLIT) && (s.kind !== "carrier" || d <= TAGS_RIDES)));
      this.flags.set(i, shown ? { x: f.x, y, z: f.z, size: Math.max(2.4, d * (s.kind === "rifle" || s.kind === "tank" ? 0.07 : 0.056)) * (chosen ? 1.25 : 1), tilt: f.state === "fallingBack" ? 0.35 : 0, alpha: f.state === "fallingBack" || f.state === "rallying" ? 0.55 : 1 } : null);
    });
    this.companyFlags.forEach((c, k) => {
      const mine = this.result.squads.flatMap((s, i) => (s.side === c.side && s.company === c.company && (s.kind === "rifle" || s.kind === "mg") && this.frames[i].ok > 0 && this.frames[i].state !== "out" ? [this.frames[i]] : []));
      const x = mine.reduce((n, f) => n + f.x, 0) / (mine.length || 1), z = mine.reduce((n, f) => n + f.z, 0) / (mine.length || 1), y = groundHeight(x, z) + 4, d = away(x, y, z);
      this.flags.set(this.result.squads.length + k, mine.length && d >= TAGS_SPLIT ? { x, y, z, size: d * 0.11, tilt: 0, alpha: 1 } : null);
    });
  }

  /** The chosen squad or company, or a point between where the shooting is and where the men are. */
  private lookAt(sums: { x: number; z: number; n: number }[]) {
    const s = sums[this.focus], p = new THREE.Vector3();
    if (s?.n) p.set(s.x / s.n, 0, s.z / s.n);
    else if (this.company) {
      const { side, company } = this.company, mine = sums.filter((q, i) => q.n && this.result.squads[i].side === side && this.result.squads[i].company === company), n = mine.reduce((t, q) => t + q.n, 0) || 1;
      p.set(mine.reduce((t, q) => t + q.x, 0) / n, 0, mine.reduce((t, q) => t + q.z, 0) / n);
    } else {
      const n = sums.reduce((t, q) => t + q.n, 0) || 1;
      p.set(sums.reduce((t, q) => t + q.x, 0) / n, 0, sums.reduce((t, q) => t + q.z, 0) / n).lerp(this.act, this.nextShot > 20 ? 0.6 : 0);
    }
    p.y = groundHeight(p.x, p.z) + 1;
    return p;
  }

  dispose() {
    this.ro.disconnect();
    this.rig.dispose();
    this.flags.dispose();
    for (const m of this.meshes.values()) (m.fine.dispose(), m.rough.dispose());
    this.scene.traverse((x) => {
      const m = x as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of [m.material].flat()) mat?.dispose?.();
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/** What a man does, as far as it shows. */
function jobOf(m: ManInfo, kind: UnitKind, c: Company): Job {
  if (m.kind === "auto" || m.kind === "mg") return "gunner";
  if (m.kind === "flame") return "flame";
  if (m.kind === "scoped") return "sniper";
  if (/medic|stretcher/i.test(m.role)) return "medic";
  // Before the 1930s signallers had wires, not a set on their back.
  if (/radio|signal/i.test(m.role) && c.war !== "World War I") return "radio";
  if (kind === "engineer" || /engineer|sapper|pioneer/i.test(m.role)) return "engineer";
  if (m.leader || m.kind === "pistol") return "leader";
  return m.kind === "smg" ? "smg" : "rifle";
}
