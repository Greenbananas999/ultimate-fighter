/**
 * 3D battlefield. Replays a BattleResult's snapshots; never changes the outcome.
 * The sim only knows regiments. Everything about individual men here (jostling, lunging,
 * falling, scattering) is acting: it is driven by the regiment's recorded state and nothing else.
 */
import * as THREE from "three";
import type { Army, Firearm } from "../data/schemas";
import { ABOUT_FACE_ANGLE, BATTLE_TICK, frontPieces, LINE_RANKS, LULL_GAP, MEN_PER_CAPSULE, PIECE_STAGGER, VOLLEY_SECONDS } from "../sim/balance";
import { SNAP_FIELDS, STATE_CODES, type BattleResult, type RegState } from "../sim/battle";
import { formationFor, type Formation } from "../sim/formation";
import type { Field } from "../sim/field";
import { groundHeight, setGround } from "./terrain";
import { CameraRig } from "./battleCamera";
import { Arrows, Particles } from "./battleFx";
import { Markers } from "./battleMarkers";
import { findMoments, momentAt, slowMotion, type Moment } from "./battleMoments";
import { corpseGeometry, kindOf } from "./battleSoldiers";
import { looksOf } from "./units";
import { FlagLayer } from "./units/flagLayer";
import { strideMaterial, unitGeometry, type Pose } from "./units/soldier";
import { Wounded } from "./battleWounded";
import { buildCamps, buildWalls, Riders } from "./battleProps";
import { WeatherLook } from "./battleWeather";
import { buildPlaces } from "./battlePlaces";
import { aimSun, buildGround, buildLights, buildRivers, buildTrees, buildSky, HORIZON, seeded } from "./battleWorld";

export const SIDE_COLORS = ["#3d7bff", "#e0412f"];

// ── Feel knobs (looks only; none of these touch the result) ──
/** How quickly a soldier closes on his place in the ranks. Higher = stiffer, more drilled. */
const KEEP_RANK = 4;
/** On the march men are freer: files trail a little behind a turn, so the block bends and flows. */
const MARCH_RANK = 2.2;
/** No man ever moves faster than this many times his regiment's marching speed... */
const JOG = 1.7;
/** ...or this many when charging or running away. */
const SPRINT = 2.6;
/** Fleeing men react slowly and individually, so the block dissolves instead of sliding away. */
const FLEE_RANK = 1.1;
/** Seconds for a struck man to fall. */
const FALL_SECONDS = 0.6;
/** Seconds a charge's shock ripples through the ranks after impact. */
const SHOCK_SECONDS = 1.6;
/** A volley ripples down the line over this many seconds. */
const VOLLEY_RIPPLE = 0.7;
/** Muskets come up to the shoulder this long before the volley. */
const AIM_SECONDS = 2;
/** One body on the ground stands for this many dead. */
const DEAD_PER_BODY = 5;
/** Out of every hundred men in the front ranks, this many are actually going for the enemy at any moment. The rest guard themselves. */
const BOLD = 0.3;
/** A man presses his attack for about this many seconds, then someone else does. */
const BOLD_SECONDS = 5;
/** Flags keep about this share of the view's height, but are never smaller or bigger than these many metres. */
const FLAG_SHARE = 0.085, FLAG_METRES = [7, 62];
/** Beyond this many metres men are drawn with fewer shapes; there they are only a few dots tall. */
const SIMPLE_FROM = 220;
/** During a breather each regiment throws this many javelins or stones a second per 100 men of front. */
const TAUNT_RATE = 1.2;
/** Repeatable "random" number from 0 to 1 for one man at one moment. */
const chance = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

interface RegView {
  form: Formation;
  mounted: boolean;
  scale: number;
  mesh: THREE.InstancedMesh;
  /** Second shape with muskets levelled, for line infantry and riflemen. */
  aimMesh: THREE.InstancedMesh | null;
  weapon?: Firearm;
  /** Time of the last gunpowder volley, and how many of its shots have gone off so far. */
  firedAt: number;
  shotsOut: number;
  dead: THREE.InstancedMesh;
  first: number;
  general: boolean;
  /** The army's color, for the marking on the ground. */
  team: THREE.Color;
  /** How light or dark each man is, so that a regiment isn't made of copies. */
  shade: Float32Array;
  deadColor: THREE.Color;
  // Where each soldier actually is right now (they chase their slot in the formation).
  px: Float32Array;
  pz: Float32Array;
  heading: Float32Array;
  // Fixed per-soldier randomness so each man has his own rhythm.
  phase: Float32Array;
  scatter: Float32Array;
  snap: boolean;
  /** True after an about-face: the old rear rank is now the front rank. */
  flipped: boolean;
  lastFacing: number;
  prev: RegState;
  routStart: number;
  engageStart: number;
  charged: boolean;
  corpses: number;
  /** Wounded men sent to the rear so far. */
  walked: number;
  throwDebt: number;
  lastVolley: number;
  dustDebt: number;
  glintDebt: number;
}

interface Fall {
  mesh: THREE.InstancedMesh;
  slot: number;
  born: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
}

export interface FrameState {
  x: number;
  z: number;
  /** Speed across the ground, units per second. */
  vx: number;
  vz: number;
  facing: number;
  /** How fast the regiment is turning, radians per second. */
  spin: number;
  alive: number;
  morale: number;
  state: RegState;
  target: number;
  /** Volleys fired so far (gunpowder troops). */
  volleys: number;
  /** Changing front in pieces: share done (0 = not doing it) and the whole turn in radians. */
  reform: number;
  reformTurn: number;
  /** 0 = neat ranks, 1 = a crowd. */
  disorder: number;
  /** 0 = fresh, 1 = spent. */
  tired: number;
  /** 0 = not in a face-to-face fight, 1 = clashing, 2 = drawn apart to catch breath. */
  phase: number;
  dead: number;
  /** Share of a full load of ammunition left. */
  ammo: number;
}

/** A bigger change of heading than this in one sim step is an about-face, not a wheel. */
const FLIP = ABOUT_FACE_ANGLE - 0.2;
const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Interpolated state of one regiment at a given time. */
export function regimentAt(result: BattleResult, i: number, time: number): FrameState {
  const snaps = result.snapshots;
  const f = Math.max(0, Math.min(snaps.length - 1, time / BATTLE_TICK));
  const k = Math.floor(f);
  const k2 = Math.min(snaps.length - 1, k + 1);
  const a = snaps[k], b = snaps[k2], o = i * SNAP_FIELDS, u = f - k;
  const df = turnBetween(a[o + 2], b[o + 2]);
  // Speed is averaged over a second and a half so the men don't jerk from one sim step to the next.
  const k0 = Math.max(0, k - 1), k3 = Math.min(snaps.length - 1, k + 2), span = Math.max(1, k3 - k0) * BATTLE_TICK;
  let spin = 0;
  for (let n = k0; n < k3; n++) {
    const d = turnBetween(snaps[n][o + 2], snaps[n + 1][o + 2]);
    if (Math.abs(d) < FLIP) spin += d / span;
  }
  return {
    x: a[o] + (b[o] - a[o]) * u,
    z: a[o + 1] + (b[o + 1] - a[o + 1]) * u,
    vx: (snaps[k3][o] - snaps[k0][o]) / span,
    vz: (snaps[k3][o + 1] - snaps[k0][o + 1]) / span,
    facing: Math.abs(df) < FLIP ? a[o + 2] + df * u : a[o + 2], // an about-face happens in place, not by swinging round
    spin,
    alive: a[o + 3] + (b[o + 3] - a[o + 3]) * u,
    morale: a[o + 4] + (b[o + 4] - a[o + 4]) * u,
    state: STATE_CODES[a[o + 5]],
    target: a[o + 6],
    volleys: a[o + 7],
    reform: b[o + 8] > a[o + 8] ? a[o + 8] + (b[o + 8] - a[o + 8]) * u : a[o + 8],
    reformTurn: a[o + 8] > 0 ? a[o + 9] : b[o + 9],
    disorder: a[o + 10] + (b[o + 10] - a[o + 10]) * u,
    tired: a[o + 11] + (b[o + 11] - a[o + 11]) * u,
    phase: a[o + 12],
    dead: a[o + 13] + (b[o + 13] - a[o + 13]) * u,
    ammo: a[o + 14],
  };
}

const NO_LINES: number[] = [];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class BattleScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly rig: CameraRig;
  /** Slow motion and close-ups on big moments. */
  cinematic = true;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  /** One mesh for every different kind of man: legionaries, redcoats, elephants and so on. */
  private live: THREE.InstancedMesh[] = [];
  private flags: FlagLayer;
  private footDead: THREE.InstancedMesh;
  private horseDead: THREE.InstancedMesh;
  private particles = new Particles();
  private arrows = new Arrows();
  private wounded = new Wounded();
  private riders: Riders;
  private weather: WeatherLook;
  private markers: Markers;
  private moments: Moment[];
  private shot: Moment | null = null;
  private views: RegView[] = [];
  private falls: Fall[] = [];
  private tmp = new THREE.Object3D();
  private lookAt = new THREE.Vector3();
  private white = new THREE.Color("#ffffff");
  private markerColor = new THREE.Color();
  private rand = seeded(2024); // for decoration only (which man kicks up dust, where an arrow lands)
  private lastTime = 0;
  private lastReal = performance.now();
  private focus = -1;
  private detail: { mesh: THREE.InstancedMesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry; who: number[] }[] = [];
  private highlight = -1;
  private slowFrames = 0;
  private reach = 150;
  private resizeObs: ResizeObserver;

  constructor(private container: HTMLElement, private result: BattleResult, field: Field, armies: [Army, Army]) {
    setGround(field); // before anything asks how high the ground is
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.append(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(HORIZON, 700, 2300);
    this.camera = new THREE.PerspectiveCamera(42, 1, 2, 7500);
    this.rig = new CameraRig(this.camera, this.renderer.domElement, groundHeight);
    this.sun = buildLights(this.scene);
    const dome = buildSky();
    this.scene.add(dome, buildGround(field), buildTrees(field), ...buildRivers(field), ...buildPlaces(field), buildWalls(field), buildCamps(SIDE_COLORS));
    this.weather = new WeatherLook(field.sky, this.scene, this.sun, dome);
    this.riders = new Riders(result);
    this.scene.add(this.riders.mesh);
    this.moments = findMoments(result);

    // One instanced mesh per kind of dress, shared by every regiment that wears it.
    const forms = result.regiments.map((r) => formationFor({ type: r.type, count: r.start }));
    const looks = armies.flatMap(looksOf), kinds = result.regiments.map(kindOf), mat = strideMaterial();
    const piles = new Map<string, { size: number; mesh: THREE.InstancedMesh; aim: THREE.InstancedMesh | null; used: number }>();
    const keys = result.regiments.map((_, i) => `${kinds[i]}${JSON.stringify(looks[i].dress)}`);
    keys.forEach((key, i) => {
      const size = keys.reduce((n, k, j) => (k === key ? n + forms[j].capsules : n), 0);
      if (piles.has(key)) return;
      const make = (pose: Pose) => {
        const near = unitGeometry(looks[i].dress, pose), far = unitGeometry(looks[i].dress, pose, true), m = new THREE.InstancedMesh(near, mat, size);
        const gait = new THREE.InstancedBufferAttribute(new Float32Array(size), 1).setUsage(THREE.DynamicDrawUsage);
        near.setAttribute("gait", gait);
        far.setAttribute("gait", gait);
        this.detail.push({ mesh: m, near, far, who: keys.flatMap((k, j) => (k === key ? [j] : [])) });
        m.castShadow = true;
        this.live.push(m);
        return m;
      };
      // Every musket man has a levelled twin; only one of the two is shown.
      piles.set(key, { size, mesh: make(kinds[i] === "cannon" ? "cannon" : "stand"), aim: kinds[i] === "musket" ? make("aim") : null, used: 0 });
    });
    const deadMat = new THREE.MeshLambertMaterial(), ridden = (i: number) => kinds[i] === "horse", total = (on: boolean) => forms.reduce((n, f, i) => (ridden(i) === on ? n + f.capsules : n), 0);
    this.footDead = new THREE.InstancedMesh(corpseGeometry(false), deadMat, Math.max(1, total(false)));
    this.horseDead = new THREE.InstancedMesh(corpseGeometry(true), deadMat, Math.max(1, total(true)));
    for (const m of [...this.live, this.footDead, this.horseDead]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      this.scene.add(m);
    }

    result.regiments.forEach((r, idx) => {
      const form = forms[idx], pile = piles.get(keys[idx])!, mounted = ridden(idx), first = pile.used, dress = looks[idx].dress;
      pile.used += form.capsules;
      const rand = seeded(idx * 7919 + 17);
      const phase = new Float32Array(form.capsules), shade = new Float32Array(form.capsules);
      const scatter = new Float32Array(form.capsules * 2);
      for (let k = 0; k < form.capsules; k++) {
        phase[k] = rand() * Math.PI * 2;
        scatter[k * 2] = rand() * 2 - 1;
        scatter[k * 2 + 1] = rand();
        shade[k] = 0.82 + 0.3 * chance(phase[k], 3);
      }
      this.views.push({
        form, mounted, scale: r.type === "elephant" ? 1.35 : 1, mesh: pile.mesh, aimMesh: pile.aim, weapon: r.weapon, firedAt: -99, shotsOut: 0, dead: mounted ? this.horseDead : this.footDead, first, general: r.isGeneral,
        team: new THREE.Color(SIDE_COLORS[r.side]), shade, deadColor: new THREE.Color(mounted ? (dress.horse ?? dress.cloth) : dress.cloth).multiplyScalar(0.6),
        px: new Float32Array(form.capsules), pz: new Float32Array(form.capsules), heading: new Float32Array(form.capsules), phase, scatter,
        snap: true, flipped: false, lastFacing: 0, prev: "idle", routStart: -1, engageStart: -1, charged: false, corpses: 0, walked: 0, throwDebt: 0, lastVolley: -1, dustDebt: 0, glintDebt: 0,
      });
    });
    this.flags = new FlagLayer(result.regiments.map((r, i) => ({ flag: looks[i].flag, team: SIDE_COLORS[r.side], general: r.isGeneral })));
    this.footDead.count = 0;
    this.horseDead.count = 0;
    this.paintAll();

    this.markers = new Markers(result.regiments.length);
    this.scene.add(this.wounded.mesh, this.markers.mesh, this.arrows.lines, this.particles.points, this.flags.mesh);

    // Opening view: both armies in frame, from behind the first army's left shoulder.
    let reach = this.reach;
    result.regiments.forEach((_, i) => {
      const s = regimentAt(result, i, 0);
      reach = Math.max(reach, Math.hypot(s.x, s.z) + forms[i].width / 2);
    });
    this.reach = reach;
    this.rig.place(new THREE.Vector3(0, 2, 0), reach * 1.75, 1.08, -2.6);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();
  }

  /** Men who have broken go pale; otherwise everyone wears his own colors, some a little more faded than others. */
  private paintAll() {
    for (const v of this.views) this.paint(v);
  }
  private paint(v: RegView, light = 1) {
    const c = new THREE.Color();
    for (const mesh of v.aimMesh ? [v.mesh, v.aimMesh] : [v.mesh]) {
      for (let k = 0; k < v.form.capsules; k++) mesh.setColorAt(v.first + k, c.setScalar(v.shade[k] * light));
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.particles.setScale(h * this.renderer.getPixelRatio(), this.camera.fov);
  }

  /** Clear everything that builds up over a battle (for a replay from the start). */
  reset() {
    for (const v of this.views) {
      Object.assign(v, { snap: true, flipped: false, prev: "idle", routStart: -1, engageStart: -1, charged: false, corpses: 0, walked: 0, throwDebt: 0, lastVolley: -1, dustDebt: 0, glintDebt: 0, firedAt: -99, shotsOut: 0 });
    }
    this.paintAll();
    this.footDead.count = 0;
    this.horseDead.count = 0;
    this.falls = [];
    this.arrows.clear();
    this.wounded.clear();
    this.particles.clear();
    this.shot = null;
    this.lastTime = 0;
  }

  // ── What the HUD can ask for ──
  /** Playback speed multiplier right now (below 1 during a slow-motion moment). */
  pace(time: number): number {
    return this.cinematic ? slowMotion(this.moments, time) : 1;
  }
  /** Caption for the big moment happening now, if any. */
  caption(time: number): string | null {
    return this.cinematic ? (momentAt(this.moments, time)?.caption ?? null) : null;
  }
  /** Follow one regiment (or -1 to follow the fighting in general). */
  watch(regiment: number) {
    this.focus = regiment;
    this.rig.setFollow(true);
    if (regiment >= 0) this.rig.glideTo(Math.max(95, Math.min(260, this.views[regiment].form.width * 1.5)), null);
  }
  /** Pull back to see the whole field. */
  overview() {
    this.focus = -1;
    this.rig.setFollow(true);
    this.rig.glideTo(this.reach * 1.75, 1.08);
  }
  setHighlight(regiment: number) {
    this.highlight = regiment;
  }

  /** Draw the battle as it was at `time` seconds. */
  render(time: number) {
    const nowReal = performance.now();
    const realDt = Math.min(0.1, (nowReal - this.lastReal) / 1000);
    this.lastReal = nowReal;
    if (time < this.lastTime || time - this.lastTime > 4) this.reset(); // jumped: start the acting afresh
    const dt = Math.max(0, time - this.lastTime);
    this.lastTime = time;
    const states = this.result.regiments.map((_, i) => regimentAt(this.result, i, time));

    let actX = 0, actZ = 0, actW = 0;
    this.result.regiments.forEach((info, i) => {
      const v = this.views[i], s = states[i];
      this.drawRegiment(i, info.start, v, s, states, time, dt);
      // The "centre of the action" the camera drifts towards.
      const w = (s.state === "engaged" ? 4 : s.state === "charging" ? 3 : s.state === "moving" || s.state === "shooting" ? 1 : s.state === "idle" ? 0.3 : 0) * Math.sqrt(s.alive);
      actX += s.x * w;
      actZ += s.z * w;
      actW += w;
    });
    this.updateFalls(time);
    this.markers.commit();
    this.arrows.update(time);
    this.wounded.update(time);
    this.riders.update(time);
    this.particles.update(dt);
    for (const m of this.live) m.instanceMatrix.needsUpdate = m.geometry.attributes.gait.needsUpdate = true;

    this.directCamera(states, time, realDt, actW > 0 ? { x: actX / actW, z: actZ / actW } : null);
    this.chooseDetail(states);
    this.weather.update(time, this.camera.position);
    aimSun(this.sun, this.rig.controls.target, this.rig.distance);
    this.watchFrameRate(realDt);
    this.flags.update(time, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  /** Regiments far from the camera are drawn with simpler men, so that big battles stay smooth. */
  private chooseDetail(states: FrameState[]) {
    const eye = this.camera.position;
    for (const { mesh, near, far, who } of this.detail) {
      const away = Math.min(...who.map((i) => Math.hypot(states[i].x - eye.x, eye.y - groundHeight(states[i].x, states[i].z), states[i].z - eye.z) - this.views[i].form.width / 2));
      mesh.geometry = away > SIMPLE_FROM ? far : near;
    }
  }

  private drawRegiment(i: number, startMen: number, v: RegView, s: FrameState, states: FrameState[], time: number, dt: number) {
    const tmp = this.tmp, rand = this.rand;
    const { spacing, capsules } = v.form;
    const gone = s.state === "fled" || s.state === "destroyed" || s.state === "withdrawn";
    const living = gone ? 0 : Math.min(capsules, Math.ceil(s.alive / MEN_PER_CAPSULE));
    const thin = this.result.regiments[i].type === "line";
    // Musket lines close ranks towards the centre as men fall; other blocks just lose their rear ranks.
    const cols = thin ? Math.max(1, Math.ceil(living / LINE_RANKS)) : v.form.cols;
    const rows = Math.max(1, Math.ceil(living / cols));
    const sin = Math.sin(s.facing), cos = Math.cos(s.facing);
    const front = (rows / 2) * spacing;

    // ── State changes: the cues for impacts and routs ──
    if (s.state !== v.prev) {
      if (s.state === "engaged") {
        v.engageStart = time;
        v.charged = v.prev === "charging";
        if (dt > 0) {
          // The crash: a wall of dust along the line.
          const puffs = Math.min(70, cols * 0.5) * (v.charged ? 1 : 0.4);
          for (let n = 0; n < puffs; n++) {
            const lx = (rand() - 0.5) * cols * spacing, wx = s.x + lx * cos + front * sin, wz = s.z - lx * sin + front * cos;
            this.particles.dust(wx, groundHeight(wx, wz), wz, v.mounted ? 2 : 1.4, rand);
          }
        }
      }
      if (s.state === "routing" && v.routStart < 0) {
        v.routStart = time;
        this.paint(v, 1.5); // men who have broken go pale
      }
      if (s.state !== "routing" && s.state !== "fled" && s.state !== "destroyed" && v.routStart >= 0) {
        // Rallied: colour comes back and the crowd finds its places again.
        v.routStart = -1;
        this.paint(v);
      }
      v.prev = s.state;
    }
    const routT = v.routStart >= 0 ? time - v.routStart : -1;
    const routing = routT >= 0;
    const engaged = s.state === "engaged";
    const resting = engaged && s.phase === 2;
    const charging = s.state === "charging";
    const speed = Math.hypot(s.vx, s.vz);
    const moving = s.state === "moving" || s.state === "withdrawing" || charging || routing || (!engaged && (speed > 0.3 || Math.abs(s.spin) * v.form.width > 0.5));
    if (!v.snap && Math.abs(turnBetween(v.lastFacing, s.facing)) > FLIP) v.flipped = !v.flipped;
    v.lastFacing = s.facing;
    const topSpeed = this.result.regiments[i].speed * (charging || routing ? SPRINT : JOG);
    const shock = engaged ? time - v.engageStart : 99;
    // Shaken regiments stand looser: you can see a line waver before it breaks.
    const loose = 0.12 + 0.45 * clamp01((55 - s.morale) / 55) + (charging ? 0.25 : 0) + 0.8 * s.disorder + 0.25 * s.tired;
    const running = speed > this.result.regiments[i].speed * 1.3;
    const stride = v.mounted ? (running ? 11 : 8) : running ? 8.6 : 5.8; // 5.8 = 110 steps a minute, 8.6 = the 165 of the double quick
    const pieces = s.reform > 0 ? this.frontBlocks(i, s, cols * spacing) : null;
    const lean = routing ? 0.22 : charging ? (v.mounted ? 0.12 : 0.28) : 0;
    const turn = Math.min(1, dt * 7);
    const square = s.state === "square";
    const side = Math.max(2, Math.ceil(living / 8)); // men per face of a square, two ranks deep
    if (v.weapon) this.musketry(i, v, s, time);
    const levelled = !!v.aimMesh && (engaged || charging || this.aboutToFire(i, s, time) || time - v.firedAt < 0.9);
    const lines = engaged ? this.battleLines(i, s, states) : NO_LINES;

    for (let k = 0; k < capsules; k++) {
      const inst = v.first + k;
      if (k >= living) {
        tmp.position.set(0, -50, 0);
        tmp.scale.setScalar(0.001);
        tmp.updateMatrix();
        v.mesh.setMatrixAt(inst, tmp.matrix);
        v.aimMesh?.setMatrixAt(inst, tmp.matrix);
        continue;
      }
      const row = v.flipped ? rows - 1 - Math.floor(k / cols) : Math.floor(k / cols), col = v.flipped ? cols - 1 - (k % cols) : k % cols;
      const ph = v.phase[k], sa = v.scatter[k * 2], sb = v.scatter[k * 2 + 1];
      // His place in the ranks (front rank first), nudged so no line is ruler-straight.
      let lx = (col - (cols - 1) / 2) * spacing + sa * spacing * loose;
      let lz = front - row * spacing + (sb - 0.5) * 2 * spacing * loose;
      let turnOut = 0;
      if (square) {
        // Hollow square: four faces, everyone looking outwards.
        const face4 = k % 4, rank = Math.floor(k / 4 / side), along = (Math.floor(k / 4) % side) - (side - 1) / 2;
        const out = (side / 2 + 0.5 - rank) * spacing, across = along * spacing;
        turnOut = (face4 * Math.PI) / 2;
        lx = across * Math.cos(turnOut) + out * Math.sin(turnOut);
        lz = -across * Math.sin(turnOut) + out * Math.cos(turnOut);
      }
      const piece = pieces ? pieces[Math.min(pieces.length - 1, Math.max(0, Math.floor(((s.reformTurn > 0 ? cols - 1 - col : col) / cols) * pieces.length)))] : null;
      if (engaged) {
        lz = front - (front - lz) * (resting ? 1 : 0.84) + Math.sin(time * 0.6 + i * 1.7) * 0.5; // ranks press up; the line heaves to and fro
        if (shock < SHOCK_SECONDS) {
          // Shock of impact travels back through the ranks: chargers pile in, defenders are driven back a step.
          const wave = Math.sin(Math.max(0, Math.min(Math.PI, shock * 4 - row * 0.3))) * Math.exp(-shock * 1.5);
          lz += v.charged ? wave * 1.8 : -wave * 1.5;
        }
        // A line is so thin that the sim stops it well short of the enemy's front rank: close the gap.
        if (thin && lines.length) lz += Math.max(0, (lines[0] - s.x) * sin + (lines[1] - s.z) * cos - front - (resting ? LULL_GAP / 2 : 0));
      }
      if (routing) {
        const spread = Math.min(1, routT / 4);
        lx += sa * 30 * spread;
        lz += (sb - 0.5) * 50 * spread;
      }
      const rate = (routing ? FLEE_RANK : moving ? MARCH_RANK : KEEP_RANK) * (0.7 + 0.6 * sb);
      // Aim slightly ahead of the slot while marching so the men keep up instead of trailing.
      const lead = routing ? 0 : 1 / rate;
      // In a wheel each man's place moves at its own speed: slow near the inner end, quick on the outer wing.
      const px = lx * cos + lz * sin, pz = -lx * sin + lz * cos;
      let tx = s.x + px + (s.vx + pz * s.spin) * lead;
      let tz = s.z + pz + (s.vz - px * s.spin) * lead;
      if (piece) {
        // Changing front: he belongs to a block with its own place and heading for now.
        const ps = Math.sin(piece.facing), pc = Math.cos(piece.facing), ox = lx - piece.lx;
        tx = piece.x + ox * pc + lz * ps + piece.vx * lead;
        tz = piece.z - ox * ps + lz * pc + piece.vz * lead;
      }
      // Men can't walk through the enemy: anyone past a battle line is packed back against it.
      for (let n = 0; n < lines.length; n += 4) {
        const over = (tx - lines[n]) * lines[n + 2] + (tz - lines[n + 1]) * lines[n + 3] + 0.6;
        if (over > 0) {
          tx -= lines[n + 2] * over * (1.05 + sb * 0.5);
          tz -= lines[n + 3] * over * (1.05 + sb * 0.5);
        }
      }

      let face = (piece ? piece.facing : s.facing) + turnOut;
      if (v.snap) {
        v.px[k] = tx;
        v.pz[k] = tz;
        v.heading[k] = face;
      } else if (dt > 0) {
        const a = 1 - Math.exp(-dt * rate);
        let mx = (tx - v.px[k]) * a, mz = (tz - v.pz[k]) * a;
        const moved = Math.hypot(mx, mz), most = topSpeed * (0.9 + 0.2 * sb) * dt;
        if (moved > most) {
          mx *= most / moved;
          mz *= most / moved;
        }
        v.px[k] += mx;
        v.pz[k] += mz;
        if (routing && mx * mx + mz * mz > 1e-5) face = Math.atan2(mx, mz); // each man runs his own way
        else if (moving && moved > 0.5 * dt) face += Math.max(-0.7, Math.min(0.7, turnBetween(face, Math.atan2(mx, mz)))); // and looks where he is walking
        let d = face - v.heading[k];
        d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
        v.heading[k] += d * turn;
      }

      let x = v.px[k], z = v.pz[k], y = 0, tilt = lean, yaw = v.heading[k];
      if (moving) {
        y = Math.abs(Math.sin(time * stride + ph)) * (v.mounted ? 0.3 : 0.16);
        if (v.mounted) tilt += Math.sin(time * stride + ph) * 0.07; // gallop rock
      } else if (engaged) {
        if (resting) {
          // Drawn apart: shields down, chests heaving. The more tired, the more men bend double.
          y = Math.sin(time * (1.6 + s.tired) + ph) * 0.03;
          if (sb < 0.25 + s.tired * 0.6) tilt += 0.22 + 0.08 * Math.sin(time * 1.8 + ph);
          yaw += Math.sin(time * 0.5 + ph) * 0.35; // looking about, talking to the next man
          if (row === 0 && chance(ph, Math.floor(time / 6 + sb)) < 0.12) {
            // A few step out to shout and shake a weapon at the enemy.
            const out = Math.sin(((time / 6 + sb) % 1) * Math.PI);
            x += Math.sin(s.facing) * out * 2.2;
            z += Math.cos(s.facing) * out * 2.2;
            tilt = 0.12 * Math.sin(time * 6 + ph) * out;
          }
        } else if (row < 2) {
          // The front ranks: a few men press in and trade blows while the rest stay behind their shields.
          const turnOf = time / BOLD_SECONDS + ph, u = turnOf % 1;
          if (chance(ph + sa, Math.floor(turnOf)) < BOLD) {
            const inn = Math.min(1, u * 5, (1 - u) * 5); // step in, hold, step back out
            const cyc = (time * (0.85 - 0.35 * s.tired) + ph) % 1, hit = cyc < 0.3 ? Math.sin((cyc / 0.3) * Math.PI) : 0;
            const reach = inn * (0.7 + hit * 0.7);
            x += Math.sin(yaw) * reach;
            z += Math.cos(yaw) * reach;
            tilt += hit * inn * 0.42;
            yaw += Math.sin(time * 2.3 + ph) * 0.25;
          } else {
            const give = 0.35 + 0.2 * Math.sin(time * 1.1 + ph); // on guard, giving a little, swaying
            x -= Math.sin(yaw) * give;
            z -= Math.cos(yaw) * give;
            tilt += 0.1;
            yaw += Math.sin(time * 1.2 + ph) * 0.15;
          }
        } else y = Math.abs(Math.sin(time * 3 + ph)) * 0.05; // rear ranks shove and shuffle
      } else if (levelled && row === 0 && thin && !square) y = -0.45; // front rank kneels to fire
      if (v.weapon === "cannon") {
        const kick = time - v.firedAt - v.scatter[k * 2 + 1] * VOLLEY_RIPPLE;
        if (kick > 0 && kick < 1.2) {
          x -= Math.sin(yaw) * Math.sin((kick / 1.2) * Math.PI) * 1.1; // recoil, then run back up
          z -= Math.cos(yaw) * Math.sin((kick / 1.2) * Math.PI) * 1.1;
        }
        y = 0;
        tilt = 0;
      }
      // Legs: a full stride on the march, a shuffle in the press.
      const step = moving ? Math.sin(time * stride + ph) * (running ? 1.15 : 0.8) : engaged && !resting ? Math.sin(time * 3 + ph) * 0.3 : 0;
      const gait = (levelled ? v.aimMesh! : v.mesh).geometry.attributes.gait as THREE.InstancedBufferAttribute;
      gait.array[inst] = step;
      tmp.position.set(x, groundHeight(x, z) + y, z);
      tmp.rotation.set(tilt, yaw, 0, "YXZ");
      tmp.scale.setScalar(v.scale);
      tmp.updateMatrix();
      const shown = levelled ? v.aimMesh! : v.mesh;
      shown.setMatrixAt(inst, tmp.matrix);
      if (v.aimMesh) {
        tmp.position.set(0, -50, 0);
        tmp.scale.setScalar(0.001);
        tmp.updateMatrix();
        (levelled ? v.mesh : v.aimMesh).setMatrixAt(inst, tmp.matrix);
      }
    }
    v.snap = false;

    // ── The fallen: one body per few men killed, dropping where the fighting is ──
    const corpseTarget = Math.min(capsules, Math.floor(s.dead / DEAD_PER_BODY));
    while (v.corpses < corpseTarget) {
      const ph = v.phase[v.corpses++];
      const col = Math.floor(((Math.sin(ph * 13.7) + 1) / 2) * cols);
      const lx = (col - (cols - 1) / 2) * spacing + Math.cos(ph * 7) * 0.8;
      const lz = (engaged ? rows / 2 + 0.3 : (Math.sin(ph * 3) * rows) / 2) * spacing + Math.sin(ph * 5) * 1.5;
      const wx = s.x + lx * cos + lz * sin, wz = s.z - lx * sin + lz * cos;
      const slot = v.dead.count;
      v.dead.count = slot + 1;
      v.dead.setColorAt(slot, v.deadColor);
      v.dead.instanceColor!.needsUpdate = true;
      this.falls.push({ mesh: v.dead, slot, born: time, x: wx, y: groundHeight(wx, wz), z: wz, yaw: s.facing + Math.sin(ph * 9) * 1.2, scale: v.scale });
    }

    // ── The wounded who can still walk go back through the ranks ──
    const hurt = Math.floor((startMen - s.alive - s.dead) / MEN_PER_CAPSULE);
    if (v.walked < hurt) {
      if (dt > 0 && !v.mounted && !routing && !gone && v.weapon !== "cannon")
        for (let n = Math.min(4, hurt - v.walked); n > 0; n--) {
          const lx = (rand() - 0.5) * cols * spacing;
          this.wounded.add(s.x + lx * cos + front * sin, s.z - lx * sin + front * cos, -sin, -cos, time, v.deadColor.clone().multiplyScalar(1.4), rand);
        }
      v.walked = hurt;
    }

    // ── Flag: flies over the regiment, goes down when they break ──
    const bx = s.x - sin * front * 0.3, bz = s.z - cos * front * 0.3, by = groundHeight(bx, bz) + (v.mounted ? 2.6 : 1.8) * v.scale;
    const away = Math.hypot(bx - this.camera.position.x, by - this.camera.position.y, bz - this.camera.position.z);
    this.flags.set(i, living > 0 && (!routing || routT < 3) ? {
      x: bx, y: by, z: bz, size: Math.max(FLAG_METRES[0], Math.min(FLAG_METRES[1], away * FLAG_SHARE)) * (v.general ? 1.25 : 1) * (i === this.highlight || i === this.focus ? 1.2 : 1),
      tilt: routing ? Math.min(1.45, routT * 0.9) : Math.sin(time * 1.4 + i) * 0.03, alpha: routing ? clamp01(3 - routT) : 1,
    } : null);

    // ── Ground marking ──
    this.markers.set(i, {
      x: s.x, z: s.z, facing: s.facing, width: square ? (side + 1) * spacing : Math.min(living, cols) * spacing, depth: square ? (side + 1) * spacing : rows * spacing,
      color: this.markerColor.copy(v.team).lerp(this.white, routing ? 0.7 : 0),
      alpha: living === 0 ? 0 : pieces ? 0.35 : routing ? Math.max(0, 1 - routT / 3) : 1,
      heat: resting ? 0.15 : engaged ? 0.55 + 0.35 * Math.sin(time * 5 + i) : 0,
      aim: charging && s.target >= 0 ? states[s.target] : null,
      highlight: i === this.highlight || i === this.focus,
    }, time);

    if (dt <= 0 || living === 0) return;

    // ── Dust from marching feet and hooves, glints and haze along a fighting line ──
    if (moving) {
      v.dustDebt += Math.min(30, living * 0.04) * (charging ? 2.5 : 1) * (v.mounted ? 1.8 : 1) * dt;
      for (; v.dustDebt >= 1; v.dustDebt--) {
        const k = Math.floor(rand() * living);
        this.particles.dust(v.px[k], groundHeight(v.px[k], v.pz[k]), v.pz[k], v.mounted ? 1.3 : 1, rand);
      }
    } else if (resting) {
      // Stones and javelins still fly between the lines (muskets: they are too busy reloading).
      const foe = s.target >= 0 && !v.weapon ? states[s.target] : null;
      if (foe) v.throwDebt += (cols / 100) * MEN_PER_CAPSULE * TAUNT_RATE * dt * 0.25;
      for (; foe && v.throwDebt >= 1; v.throwDebt--) {
        const k = Math.floor(rand() * Math.min(living, cols)), far = 12 + rand() * 9;
        const hx = v.px[k] + sin * far + (rand() - 0.5) * 5, hz = v.pz[k] + cos * far + (rand() - 0.5) * 5;
        this.arrows.loose(v.px[k], groundHeight(v.px[k], v.pz[k]) + 1.8, v.pz[k], hx, groundHeight(hx, hz) + 0.2, hz, time);
      }
    } else if (engaged) {
      v.glintDebt += Math.min(22, cols * 0.22) * dt;
      for (; v.glintDebt >= 1; v.glintDebt--) {
        const k = Math.floor(rand() * Math.min(living, cols));
        const gx = v.px[k] + sin * 0.9, gz = v.pz[k] + cos * 0.9;
        if (rand() < 0.75) this.particles.glint(gx, groundHeight(gx, gz) + 1.5 + rand() * 0.5, gz, rand);
        else this.particles.dust(gx, groundHeight(gx, gz), gz, 1.1, rand);
      }
    }

    // ── Volleys: the whole regiment looses together, every few seconds ──
    if (s.state === "shooting" && s.target >= 0 && !v.weapon) {
      const volley = Math.floor((time + i * 1.3) / VOLLEY_SECONDS);
      if (volley !== v.lastVolley) {
        v.lastVolley = volley;
        const tgt = states[s.target], tf = this.views[s.target].form;
        const ts = Math.sin(tgt.facing), tc = Math.cos(tgt.facing);
        const shots = Math.min(30, Math.ceil(living * 0.2));
        for (let n = 0; n < shots; n++) {
          const k = Math.floor(rand() * living);
          const ax = (rand() - 0.5) * tf.width * 1.1, az = (rand() - 0.5) * (tf.depth + 8);
          const hx = tgt.x + ax * tc + az * ts, hz = tgt.z - ax * ts + az * tc;
          this.arrows.loose(v.px[k], groundHeight(v.px[k], v.pz[k]) + 1.7, v.pz[k], hx, groundHeight(hx, hz) + 0.2, hz, time + rand() * 0.5);
        }
      }
    }
  }

  /**
   * Where each block of a regiment is while it changes front. The block at the hinge sets the new line and the
   * others march across to it one after another, each stepping off a little later. Listed from the hinge outwards.
   */
  private frontBlocks(i: number, s: FrameState, width: number) {
    const info = this.result.regiments[i], n = frontPieces(info.formation.flexibility);
    const side = Math.sign(s.reformTurn) || 1;
    const hx = s.x + (Math.cos(s.facing) * side * info.width) / 2, hz = s.z - (Math.sin(s.facing) * side * info.width) / 2;
    const from = s.facing - s.reformTurn * s.reform, to = from + s.reformTurn;
    const seconds = Math.abs(s.reformTurn / (s.spin || 1)); // the outline turns steadily, so this is the length of the whole move
    return Array.from({ length: n }, (_, k) => {
      const out = ((k + 0.5) / n) * width + (info.width - width) / 2;
      const begin = (PIECE_STAGGER * k) / n, length = (1 - PIECE_STAGGER) * ((k + 1) / n);
      const u = clamp01((s.reform - begin) / length);
      const ax = hx - Math.cos(from) * side * out, az = hz + Math.sin(from) * side * out;
      const bx = hx - Math.cos(to) * side * out, bz = hz + Math.sin(to) * side * out;
      const rate = u > 0 && u < 1 && s.spin ? 1 / (length * seconds) : 0;
      return {
        lx: side * (info.width / 2 - out), x: ax + (bx - ax) * u, z: az + (bz - az) * u, vx: (bx - ax) * rate, vz: (bz - az) * rate,
        // Half-wheel, march over, then line up.
        facing: from + s.reformTurn * (u < 0.25 ? u * 2 : u > 0.75 ? 1 - (1 - u) * 2 : 0.5),
      };
    });
  }

  /** Will this regiment fire within the next couple of seconds? (The replay already knows.) */
  private aboutToFire(i: number, s: FrameState, time: number): boolean {
    if (s.state !== "shooting" && s.state !== "square") return false;
    return regimentAt(this.result, i, time + AIM_SECONDS).volleys > s.volleys;
  }

  /** Flashes and smoke for a gunpowder volley, rippling along the front at the moment the sim fired it. */
  private musketry(i: number, v: RegView, s: FrameState, time: number) {
    if (s.volleys !== v.lastVolley) {
      if (v.lastVolley >= 0 && s.volleys > v.lastVolley) {
        v.firedAt = time;
        v.shotsOut = 0;
      }
      v.lastVolley = s.volleys;
    }
    const living = Math.min(v.form.capsules, Math.ceil(s.alive / MEN_PER_CAPSULE));
    const big = v.weapon === "cannon";
    const line = this.result.regiments[i].type === "line";
    const shooters = line ? Math.ceil(living / LINE_RANKS) : living;
    const due = Math.min(shooters, Math.ceil(((time - v.firedAt) / VOLLEY_RIPPLE) * shooters));
    if (time - v.firedAt > 3) return;
    const mark = s.target >= 0 ? regimentAt(this.result, s.target, time) : null;
    for (; v.shotsOut < due; v.shotsOut++) {
      const k = v.shotsOut, dx = Math.sin(v.heading[k]), dz = Math.cos(v.heading[k]), reach = big ? 1.9 : 1.6;
      if (mark && dx * (mark.x - s.x) + dz * (mark.z - s.z) <= 0) continue; // the far faces of a square hold fire
      const x = v.px[k] + dx * reach, z = v.pz[k] + dz * reach;
      this.particles.gunshot(x, groundHeight(x, z) + (big ? 1.3 : 1.4), z, dx, dz, big ? 2.4 : 1, this.rand);
      // Cannonballs and canister throw up earth where they strike.
      if (big && mark) {
        const t = mark, f = this.views[s.target].form;
        const ax = (this.rand() - 0.5) * f.width, c = Math.cos(t.facing), sn = Math.sin(t.facing);
        const hx = t.x + ax * c + (this.rand() - 0.5) * 8, hz = t.z - ax * sn + (this.rand() - 0.5) * 8;
        for (let n = 0; n < 3; n++) this.particles.dust(hx, groundHeight(hx, hz), hz, 1.5, this.rand);
      }
    }
  }

  /**
   * The sim lets two fighting regiments overlap (it only tracks their centres). On screen we draw a
   * battle line halfway between them and keep each side's men on their own side of it.
   * Returns [point x, point z, direction x, direction z] for every enemy this regiment is locked with.
   */
  private battleLines(i: number, s: FrameState, states: FrameState[]): number[] {
    const side = this.result.regiments[i].side;
    const lines: number[] = [];
    states.forEach((f, j) => {
      if (f.state !== "engaged" || this.result.regiments[j].side === side || (f.target !== i && s.target !== j)) return;
      const dx = f.x - s.x, dz = f.z - s.z, d = Math.hypot(dx, dz);
      if (d > 1) lines.push(s.x + dx / 2, s.z + dz / 2, dx / d, dz / d);
    });
    return lines;
  }

  /** Men who were just struck topple over, then lie still. */
  private updateFalls(time: number) {
    if (!this.falls.length) return;
    const tmp = this.tmp;
    for (const f of this.falls) {
      const u = clamp01((time - f.born) / FALL_SECONDS);
      tmp.position.set(f.x, f.y + 0.3 * u, f.z);
      tmp.rotation.set((Math.PI / 2) * u * u, f.yaw, 0, "YXZ");
      tmp.scale.setScalar(f.scale);
      tmp.updateMatrix();
      f.mesh.setMatrixAt(f.slot, tmp.matrix);
    }
    this.footDead.instanceMatrix.needsUpdate = true;
    this.horseDead.instanceMatrix.needsUpdate = true;
    this.falls = this.falls.filter((f) => time - f.born < FALL_SECONDS);
  }

  /** Decide where a following camera should look, and run close-ups for big moments. */
  private directCamera(states: FrameState[], time: number, realDt: number, action: { x: number; z: number } | null) {
    const rig = this.rig;
    const moment = this.cinematic && rig.follow ? momentAt(this.moments, time) : null;
    if (moment !== this.shot) {
      if (moment) rig.beginShot(Math.max(85, Math.min(170, this.views[moment.reg].form.width * 1.1)), 1.28);
      else rig.endShot();
      this.shot = moment;
    }
    const watched = moment ? moment.reg : this.focus;
    let spot = action;
    if (watched >= 0 && states[watched].state !== "fled" && states[watched].state !== "withdrawn" && states[watched].state !== "destroyed") spot = states[watched];
    else if (watched >= 0 && !moment) this.focus = -1;
    rig.update(realDt, spot ? this.lookAt.set(spot.x, groundHeight(spot.x, spot.z) + 2, spot.z) : null);
  }

  /** If the computer can't keep up, drop the shadows (the most expensive nicety) and carry on. */
  private watchFrameRate(realDt: number) {
    if (!this.sun.castShadow) return;
    this.slowFrames = realDt > 1 / 22 ? this.slowFrames + 1 : 0;
    if (this.slowFrames > 90) this.sun.castShadow = false;
  }

  dispose() {
    this.resizeObs.disconnect();
    this.rig.dispose();
    this.flags.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
