/**
 * 3D replay of one duel, staged like a film fight. Reads the fight's event log and per-tick
 * frames and acts them out; it never changes who hits, how hard, or who wins.
 * `time` everywhere here is the replay clock: fight seconds plus the breathers the choreography
 * adds between exchanges (see duelTempo). Use `fightClock` to turn it back into fight seconds.
 */
import * as THREE from "three";
import type { Warrior } from "../data/schemas";
import { TICK_SECONDS } from "../sim/balance";
import type { DuelEvent, DuelResult } from "../sim/duel";
import type { Piece } from "../sim/cover/ground";
import { layMap } from "../sim/cover/lay";
import { makeRng } from "../sim/rng";
import { layTown } from "../sim/town/lay";
import { Particles } from "./battleFx";
import { seeded } from "./battleWorld";
import { mapName, startGap, type Place } from "./arena/places";
import { buildArena, type Arena } from "./duelArena";
import { DuelCamera, LENS } from "./duelCamera";
import { BLOW_DELAY, Choreo } from "./duelChoreo";
import { Contacts } from "./duelContact";
import { FilmEdit } from "./duelEdit";
import { Effects } from "./duelEffects";
import { Fighter } from "./duelFighter";
import { obstaclesAmong } from "./coverShapes";
import { Trail } from "./duelFx";
import { surroundings } from "./duelLight";
import { lookFor } from "./duelLook";
import { GunSmoke } from "./duelSmoke";
import { Sharpness } from "./smoothRun";
import { Lighter } from "./squad/lighter";
import { onRestore } from "./restore";
import { Sheet } from "./squad/sheet";
import { planCues } from "../sound/cues";
import { FightSound } from "../sound/fightSound";
import { planShots } from "./town/shots";
import { warmUp } from "./warmUp";

export const FIGHTER_COLORS = ["#4dff8a", "#ffb547"];

// ── Pacing knobs (how the replay is shown; the fight itself is untouched) ──
/** Seconds of build-up before the fight starts: a hero shot of each fighter. */
export const INTRO_SECONDS = 4.4;
/** Seconds the camera lingers after the kill at least, and once the body is down. */
export const OUTRO_SECONDS = 5.4;
/** When each man has his moment in the introduction. */
const saluteAt = (who: number) => -INTRO_SECONDS + (who * INTRO_SECONDS) / 2 + 0.25;
/** How wide a strip in the middle is kept clear when they fight without guns (metres to either side). */
const LANE = 4.5;
const AFTER_FALL = 3.2;

export class DuelScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly cam: DuelCamera;
  readonly choreo: Choreo;
  readonly sound: FightSound;
  /** Which blows get slow motion (the knobs are in duelEdit), and what is worth a shot of its own. */
  private edit: FilmEdit;
  /** Slow motion on the big blows. */
  slowMotion = true;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(LENS, 1, 0.1, 600);
  private lens = LENS;
  private arena: Arena;
  private fighters: [Fighter, Fighter];
  private lighter: Lighter[];
  private contacts: Contacts;
  private trails: [Trail, Trail];
  private particles = new Particles();
  private smoke: GunSmoke;
  private effects: Effects;
  private rand = seeded(77); // decoration only: which way a spark flies
  private lastTime = -INTRO_SECONDS;
  private lastReal = performance.now();
  private sharpness: Sharpness;
  private warm = false;
  private chests: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private focus = new THREE.Vector3();
  private resizeObs: ResizeObserver;
  /** Called when a damage number should pop up: world position + text. */
  onPopup?: (pos: THREE.Vector3, text: string, crit: boolean) => void;

  /** In a fight without guns: scenery for the camera to look past. */
  private props: Piece[] = [];

  constructor(private container: HTMLElement, private fight: DuelResult, a: Warrior, b: Warrior, place: Place) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.append(this.renderer.domElement);
    this.cam = new DuelCamera(this.camera, this.renderer.domElement);

    const looks = [lookFor(a), lookFor(b)] as [ReturnType<typeof lookFor>, ReturnType<typeof lookFor>];
    this.choreo = new Choreo(fight, [a, b], looks, place.id);
    // (On the bigger maps the things they would hide behind stand there without guns as well, out of their way.)
    const map = fight.cover ? undefined : mapName(place);
    if (map) this.props = layMap(map, startGap(place), makeRng(fight.seed), LANE);
    // (Without guns they fight on an open green between the houses.)
    this.arena = buildArena(this.renderer, this.scene, place, fight.seed, this.choreo.startReach, fight.cover ?? this.props, place.town ? layTown(place.town, fight.seed, !fight.town) : null);
    this.cam.controls.maxDistance = 17 * this.arena.scale; // stay inside the ring of trees
    surroundings(this.renderer, this.scene, this.arena.place);
    this.fighters = [new Fighter(0, a, FIGHTER_COLORS[0], this.choreo, looks[0]), new Fighter(1, b, FIGHTER_COLORS[1], this.choreo, looks[1])];
    this.contacts = new Contacts(this.fighters, this.choreo);
    this.contacts.rehearse();
    this.edit = new FilmEdit(this.choreo);
    this.rehearseDeath();
    if (fight.town) {
      this.cam.plan = planShots(this.choreo, (t) => this.places(t), this.fallen?.down ?? null, this.edit, this.arena.solid!, INTRO_SECONDS, this.endTime, fight.seed);
      if (this.cam.plan.some((s) => s.kind === "fallen")) this.edit.cutsToKill();
    }
    // (Joined up only now: how the hands and the fall work out is measured on the separate pieces.)
    const sheet = new Sheet();
    this.lighter = this.fighters.map((f) => new Lighter(f, sheet, Infinity));
    sheet.close();
    onRestore(this.renderer, () => {
      sheet.close();
      this.arena.restore();
      surroundings(this.renderer, this.scene, this.arena.place);
    });
    this.trails = [new Trail("#ffffff"), new Trail("#ffffff")];
    for (const f of this.fighters) this.scene.add(f.figure.root);
    for (const t of this.trails) this.scene.add(t.mesh);
    this.scene.add(this.particles.points);
    this.smoke = new GunSmoke(this.particles, this.arena.mood, this.rand);
    // (Without guns there is no light to add, and the other fights are drawn exactly as before.)
    if (this.choreo.guns) this.scene.add(this.smoke.object);
    this.effects = new Effects(this.scene, this.arena, this.fighters, this.chests, this.choreo, this.contacts, this.particles, this.smoke, this.rand, fight.cover ?? []);
    this.effects.shake = (amount) => this.cam.addShake(amount);
    this.effects.popup = (at, text, crit) => this.onPopup?.(at, text, crit);

    this.choreo.place(0); // (works out the footsteps)
    this.sound = new FightSound(planCues(this.choreo, this.fighters, fight.events.map((e) => ({ ...e, at: this.choreo.toStage(e.t) })), this.arena.place, fight.cover ?? [], fight.seed, { cards: [0, 1].map((i) => ({ at: -INTRO_SECONDS + (i * INTRO_SECONDS) / 2, men: [i] })), salutes: [0, 1].map(saluteAt), end: this.endTime }), this.arena.place, this.endTime);

    this.sharpness = new Sharpness(this.renderer, () => this.resize(), 2);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.particles.setScale(h * this.renderer.getPixelRatio(), this.camera.fov);
  }

  /** The man who has died, or is about to. */
  private get fallen() {
    return this.choreo.loser === null ? null : this.fighters[this.choreo.loser].fallen;
  }
  /** Where both men are. (One who was thrown off his feet is where his body is, not where he stood.) */
  private places(time: number) {
    const stances = this.choreo.place(time), fallen = this.fallen;
    if (fallen && time > fallen.from) Object.assign(stances[this.choreo.loser!], fallen.spot(time));
    return stances;
  }
  private rehearseDeath() {
    const { loser, killTime } = this.choreo;
    if (loser === null || killTime === null) return;
    const f = this.fighters[loser], obstacles = obstaclesAmong(this.arena.solid, this.arena.solid ? [] : (this.fight.cover ?? []), this.arena.place.id);
    f.rehearseFall((time, dt) => {
      const v = this.vitals(time);
      f.update(time, dt, this.choreo.place(time)[loser], v.hp[loser] / f.warrior.stats.health, v.stamina[loser] / 100, -1);
      f.finish();
    }, this.choreo.place(killTime)[loser === 0 ? 1 : 0], obstacles);
  }

  /** When the replay should stop: after the winner has had his moment. */
  get endTime() {
    return Math.max((this.choreo.killTime ?? this.choreo.end) + OUTRO_SECONDS, (this.fallen?.down ?? 0) + AFTER_FALL);
  }
  /** The fight's own clock (sim seconds) at a replay time. It runs slow during breathers. */
  fightClock(time: number) {
    return Math.min(this.fight.duration, this.choreo.toFight(time));
  }

  reset() {
    for (const f of this.fighters) f.reset();
    for (const t of this.trails) t.clear();
    this.effects.reset();
    this.particles.clear();
    this.lastTime = -INTRO_SECONDS;
  }

  /** Health and stamina at a moment (shown a beat late so the bar drops as the blow lands). */
  vitals(time: number) {
    const fr = this.fight.frames;
    const f = fr[Math.max(0, Math.min(fr.length - 1, Math.floor(this.choreo.toFight(time - BLOW_DELAY) / TICK_SECONDS)))];
    return time < BLOW_DELAY || !f ? { hp: [this.fighters[0].warrior.stats.health, this.fighters[1].warrior.stats.health], stamina: [100, 100] } : f;
  }

  /** Events that have happened by `time` (for the play-by-play). */
  eventsUntil(time: number): DuelEvent[] {
    return this.fight.events.filter((e) => this.choreo.toStage(e.t) + BLOW_DELAY <= time);
  }

  /** Playback speed multiplier at this moment: eases down for the blows that matter, most of all the kill. */
  pace(time: number): number {
    return this.slowMotion ? this.edit.pace(time) : 1;
  }

  /** Which fighter the intro is presenting right now (for the name card), or null. */
  presenting(time: number): 0 | 1 | null {
    if (time >= -0.3 || time < -INTRO_SECONDS) return null;
    return time < -INTRO_SECONDS / 2 ? 0 : 1;
  }

  /** `realDt` is the real seconds since the last picture. The camera has to move by the same clock as the men, or it trembles. */
  render(time: number, realDt = Math.min(0.1, (performance.now() - this.lastReal) / 1000)) {
    this.lastReal = performance.now();
    this.sharpness.keepUp(realDt);
    if (time < this.lastTime || time - this.lastTime > 2) this.reset();
    const dt = Math.max(0, time - this.lastTime);
    const ch = this.choreo;
    const stances = this.places(time);
    const fallen = this.fallen, v = this.vitals(time);

    this.fighters.forEach((f, i) => {
      const flourish = time < 0 ? time - saluteAt(i) : -1;
      f.update(time, dt, stances[i], v.hp[i] / f.warrior.stats.health, v.stamina[i] / 100, flourish);
      f.chest(this.chests[i]);
    });
    // Solid objects: steer blows onto shields, blades and bodies, and keep weapons from passing through them.
    if (time > 0) this.contacts.apply(time);
    for (const f of this.fighters) f.finish();
    this.fighters.forEach((f, i) => {
      if (f.swinging) {
        f.edge(this.v1, this.v2);
        this.trails[i].update(time, this.v1, this.v2);
      } else this.trails[i].update(time, null, null);
    });

    this.effects.update(time, this.lastTime);
    let punch = 0;
    for (const b of ch.beats) {
      const since = time - b.impact;
      if (b.hit && since > -0.1 && since < 0.5) punch = Math.max(punch, (b.crit || b.kill ? 1 : 0.5) * (1 - Math.abs(since - 0.05) / 0.45));
    }
    this.smoke.update(time);
    this.particles.update(dt);

    // Who shoots next while they are still far apart? The camera sits behind him.
    const next = ch.beats.find((b) => b.release > time - 0.4);
    const shooter = next?.actor ? 1 : 0;
    this.cam.update(realDt, { time, intro: INTRO_SECONDS, stances, chests: this.chests, guns: !!ch.guns, loading: [!!ch.guns?.loading(0, time), !!ch.guns?.loading(1, time)], killTime: ch.killTime, down: fallen?.down ?? null, loser: ch.loser, punch, shooter, runner: this.edit.runner(time, this.cam.following), calm: this.edit.calm(time), seed: this.fight.seed, cover: this.fight.cover ?? [], props: this.props });
    if (this.camera.fov !== this.lens) {
      this.lens = this.camera.fov;
      this.particles.setScale(this.container.clientHeight * this.renderer.getPixelRatio(), this.lens);
    }
    this.focus.set((stances[0].x + stances[1].x) / 2, 0, (stances[0].z + stances[1].z) / 2);
    // Far apart, only one of them can be in close view: that is where the sharp shadows go.
    if (Math.hypot(stances[0].x - stances[1].x, stances[0].z - stances[1].z) > 10) {
      const near = stances.reduce((p, q) => (Math.hypot(p.x - this.camera.position.x, p.z - this.camera.position.z) < Math.hypot(q.x - this.camera.position.x, q.z - this.camera.position.z) ? p : q));
      this.focus.set(near.x, 0, near.z);
    }
    for (const l of this.lighter) l.update(this.camera, undefined, this.sharpness.plain);
    this.arena.update(time, this.focus, this.camera.position, stances);
    this.camera.updateMatrixWorld();
    this.sound.update(time, realDt, this.pace(time), this.chests, this.camera, time >= this.endTime);
    this.lastTime = time;
    if (!this.warm) warmUp(this.renderer, this.scene, this.camera, this.fighters.flatMap((f) => f.arms.map((w) => w.object).filter((o) => !o.parent)));
    this.warm = true;
    this.renderer.render(this.scene, this.camera);
  }

  /** Screen position (px) of a world point, for HTML popups. */
  project(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    return { x: ((v.x + 1) / 2) * this.container.clientWidth, y: ((1 - v.y) / 2) * this.container.clientHeight };
  }

  dispose() {
    this.sound.dispose();
    this.resizeObs.disconnect();
    this.cam.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // hand the graphics memory back now, not whenever the browser gets round to it
    this.renderer.domElement.remove();
  }
}
