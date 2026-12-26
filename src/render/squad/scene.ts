/**
 * 3D replay of a squad duel: up to ten fighters. The same fighters, places, blood and smoke as in a duel, acted out by
 * the squad's own choreography and filmed by its own camera. It never changes who hits, how hard, or who wins.
 */
import * as THREE from "three";
import { SQUAD } from "../../sim/balance";
import type { SquadEvent, SquadResult, SquadSetup, Team } from "../../sim/squad/types";
import { layTown } from "../../sim/town/lay";
import type { Place } from "../arena/places";
import { RING } from "../arena/sky";
import { Particles } from "../battleFx";
import { seeded } from "../battleWorld";
import { buildArena, type Arena } from "../duelArena";
import { LENS } from "../duelCamera";
import { BLOW_DELAY } from "../duelChoreo";
import { obstaclesAmong } from "../coverShapes";
import { Contacts } from "../duelContact";
import { CRIT, KILL, paceAt, type SlowMoment } from "../duelEdit";
import { Effects } from "../duelEffects";
import { Fighter } from "../duelFighter";
import { Trail } from "../duelFx";
import { surroundings } from "../duelLight";
import { lookFor } from "../duelLook";
import { FIGHTER_COLORS } from "../duelScene";
import { GunSmoke } from "../duelSmoke";
import { planCues } from "../../sound/cues";
import { FightSound } from "../../sound/fightSound";
import { SquadCamera } from "./camera";
import { SquadChoreo } from "./choreo";
import { Lighter } from "./lighter";
import { OnCamera, type Watched } from "./onCamera";
import { Film } from "./shots";

/** Seconds of build-up: the camera goes past each team in turn. */
export const INTRO_SECONDS = 6;
/** The cheering: the best man, then the whole field. */
const OUTRO_SECONDS = 7.5;
/** At least this long (seconds) between two slow-downs. */
const SLOW_APART = 6;
/** Below this many pictures a second the replay is drawn a little coarser, down to one dot for every dot of the screen... */
const SMOOTH_FPS = 50;
/** ...and below this many, coarser still. */
const JERKY_FPS = 30;

export class SquadScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly cam: SquadCamera;
  readonly choreo: SquadChoreo;
  readonly sound: FightSound;
  private onCamera: OnCamera;
  slowMotion = true;
  onPopup?: (pos: THREE.Vector3, text: string, crit: boolean) => void;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(LENS, 1, 0.1, 600);
  private arena: Arena;
  private fighters: Fighter[];
  private contacts: Contacts;
  private lighter: Lighter[];
  private trails: Trail[];
  private tags: THREE.Sprite[];
  private particles = new Particles();
  private smoke: GunSmoke;
  private effects: Effects;
  private chests: THREE.Vector3[];
  private slows: SlowMoment[] = [];
  private lastTime = -INTRO_SECONDS;
  private lastReal = performance.now();
  private pictureTime = 1 / 60;
  private drawn = 0;
  private warm = false;
  private lens = 0;
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private resizeObs: ResizeObserver;

  constructor(private container: HTMLElement, private fight: SquadResult, teams: SquadSetup["teams"], place: Place, names: string[]) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.append(this.renderer.domElement);

    const men = teams.flat(), looks = men.map((w) => lookFor(w)), ch = (this.choreo = new SquadChoreo(fight, teams, looks, place.id));
    const start = Math.max(...fight.frames[0].men.map((m) => Math.abs(m.x)));
    // (In a town they fight on the open green between the houses.)
    this.arena = buildArena(this.renderer, this.scene, place, fight.seed, start, fight.cover, place.town ? layTown(place.town, fight.seed, true) : null, true);
    surroundings(this.renderer, this.scene, this.arena.place);
    // The second and third of the same kind get faces of their own.
    this.fighters = men.map((w, i) => {
      const before = men.slice(0, i).filter((o) => o.id === w.id).length;
      return new Fighter(i, w, FIGHTER_COLORS[ch.team(i)], ch, looks[i], before ? `${w.id} ${before}` : undefined);
    });
    this.contacts = new Contacts(this.fighters, ch);
    this.contacts.rehearse();
    this.rehearseDeaths();
    this.lighter = this.fighters.map((f) => new Lighter(f));
    this.chests = men.map(() => new THREE.Vector3());
    this.trails = men.map(() => new Trail("#ffffff"));
    this.tags = men.map((_, i) => tag(ch.team(i)));
    for (const f of this.fighters) this.scene.add(f.figure.root);
    for (const t of this.trails) this.scene.add(t.mesh);
    this.scene.add(...this.tags, this.particles.points);
    const rand = seeded(77);
    this.smoke = new GunSmoke(this.particles, this.arena.mood, rand);
    if (ch.guns) this.scene.add(this.smoke.object);
    this.effects = new Effects(this.scene, this.arena, this.fighters, this.chests, ch, this.contacts, this.particles, this.smoke, rand, fight.cover);
    this.effects.popup = (at, text, crit) => this.onPopup?.(at, text, crit);
    this.pickSlows();

    const film = new Film(ch, [...fight.cover, ...this.arena.scenery], this.arena.solid, INTRO_SECONDS, this.endTime, this.room(place), place.size);
    this.cam = new SquadCamera(this.camera, this.renderer.domElement, film, ch);
    this.onCamera = new OnCamera(ch, film, names);
    this.cam.controls.maxDistance = 17 * this.arena.scale;
    this.effects.shake = (amount) => this.cam.addShake(amount * 0.8);
    ch.stances(0); // (works out the footsteps)
    this.sound = new FightSound(planCues(ch, this.fighters, fight.events.map((e) => ({ ...e, at: e.t })), this.arena.place, fight.cover, fight.seed, { cards: [0, 1].map((team) => ({ at: -INTRO_SECONDS + (team * INTRO_SECONDS) / 2, men: this.fighters.map((_, i) => i).filter((i) => ch.team(i) === team) })), salutes: this.fighters.map((_, i) => this.saluteAt(i)), end: this.endTime }), this.arena.place, this.endTime);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();
  }

  /** How far from the middle the camera can go before it runs into the painted trees or the wall of the place. */
  private room({ wall, bare }: Place): number {
    return Math.min(wall || Infinity, bare ? Infinity : RING) * this.arena.scale - 1.5;
  }

  /** How everybody who dies goes down, worked out beforehand. */
  private rehearseDeaths() {
    const ch = this.choreo, obstacles = obstaclesAmong(this.arena.solid, this.fight.cover, this.arena.place.id);
    this.fighters.forEach((f, i) => {
      const death = ch.dies(i);
      if (!death) return;
      const killer = ch.beats.find((b) => b.kill && b.target === i)!.actor;
      f.rehearseFall((time, dt) => {
        const v = this.vitals(time)[i];
        f.update(time, dt, ch.stances(time)[i], v.hp / f.warrior.stats.health, v.stamina / 100, -1);
        f.finish();
      }, ch.stances(death.at)[killer], obstacles);
      ch.lay(i, f.fallen!);
    });
  }

  /** Slow motion for the last man to fall, and for the heaviest of the killing blows before that. */
  private pickSlows() {
    const kills = this.choreo.beats.filter((b) => b.kill), last = kills[kills.length - 1];
    if (last) this.slows.push({ at: last.impact, slow: KILL });
    for (const b of kills.filter((k) => k.crit).sort((p, q) => q.damage - p.damage)) if (this.slows.every((s) => Math.abs(s.at - b.impact) > SLOW_APART)) this.slows.push({ at: b.impact, slow: CRIT });
  }
  pace(time: number): number {
    return this.slowMotion ? paceAt(this.slows, time) : 1;
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.particles.setScale(h * this.renderer.getPixelRatio(), this.camera.fov);
  }
  /** Slower computers get a coarser picture instead of a jerky one. */
  private keepUp(realDt: number) {
    if (++this.drawn < 20) return;
    this.pictureTime += (realDt - this.pictureTime) * 0.04;
    const sharp = this.renderer.getPixelRatio();
    const least = this.pictureTime > 1 / JERKY_FPS ? 0.6 : 1;
    if (this.drawn < 70 || this.pictureTime < 1 / SMOOTH_FPS || sharp <= least) return;
    this.renderer.setPixelRatio(Math.max(least, sharp * 0.8));
    this.resize();
    this.pictureTime = 1 / 60;
    this.drawn = 0;
  }

  /** When each man has his moment in the introduction: one team, then the other, man after man. */
  private saluteAt(who: number) {
    return -INTRO_SECONDS + (this.choreo.team(who) * INTRO_SECONDS) / 2 + 0.3 + (who % 5) * 0.25;
  }
  get endTime() {
    const ch = this.choreo, kills = ch.beats.filter((b) => b.kill).map((b) => Math.max(b.impact, ch.down(b.target) - 2)), cheers = this.choreo.men.map((_, i) => this.choreo.wonAt(i) ?? 0);
    return Math.max(...(this.fight.winner === null ? [this.choreo.end] : cheers), ...kills) + OUTRO_SECONDS;
  }
  reset() {
    for (const f of this.fighters) f.reset();
    for (const t of this.trails) t.clear();
    this.effects.reset();
    this.particles.clear();
    this.lastTime = -INTRO_SECONDS;
  }

  /** How everyone is doing at a moment (shown a beat late, so the bar drops as the blow lands). */
  vitals(time: number) {
    const fr = this.fight.frames;
    return fr[Math.max(0, Math.min(fr.length - 1, Math.floor((time - BLOW_DELAY) / SQUAD.TICK)))].men;
  }
  eventsUntil(time: number): SquadEvent[] {
    return time < 0 ? [] : this.fight.events.filter((e) => e.t + BLOW_DELAY <= time);
  }
  /** Which team the introduction is showing (null once the fight is on). */
  presenting(time: number): Team | null {
    return time >= -0.3 ? null : time < -INTRO_SECONDS / 2 ? 0 : 1;
  }

  /** The men in the picture (null: the whole field, or somebody has taken the camera). */
  watched(time: number): Watched | null {
    return this.cam.auto ? this.onCamera.at(time) : null;
  }
  /** What he has in his hands in the picture. */
  weapon(who: number): string {
    return this.fighters[who].using;
  }
  /** What he is doing, in a few words. */
  doing(who: number, time: number): string {
    return this.onCamera.doing(who, time);
  }

  render(time: number) {
    const now = performance.now(), realDt = Math.min(0.1, (now - this.lastReal) / 1000), ch = this.choreo;
    this.lastReal = now;
    this.keepUp(realDt);
    if (time < this.lastTime || time - this.lastTime > 2) this.reset();
    const dt = Math.max(0, time - this.lastTime), stances = ch.stances(time), v = this.vitals(time);

    this.fighters.forEach((f, i) => {
      const won = ch.wonAt(i);
      this.tags[i].visible = time > 0 && !ch.fallen(i, time) && (won === null || time < won);
      const flourish = time < 0 ? time - this.saluteAt(i) : -1;
      f.update(time, dt, stances[i], v[i].hp / f.warrior.stats.health, v[i].stamina / 100, flourish);
      f.chest(this.chests[i]);
    });
    if (time > 0) this.contacts.apply(time);
    this.fighters.forEach((f, i) => {
      f.finish();
      if (f.swinging) {
        f.edge(this.v1, this.v2);
        this.trails[i].update(time, this.v1, this.v2);
      } else this.trails[i].update(time, null, null);
      this.tags[i].position.set(this.chests[i].x, this.chests[i].y + 1, this.chests[i].z);
    });
    this.effects.update(time, this.lastTime);
    this.smoke.update(time);
    this.particles.update(dt);
    this.cam.update(realDt, time);
    if (this.camera.fov !== this.lens) {
      this.lens = this.camera.fov;
      this.particles.setScale(this.container.clientHeight * this.renderer.getPixelRatio(), this.lens);
    }
    this.lighter.forEach((l) => l.update(this.camera));
    this.arena.update(time, this.cam.look, this.camera.position, stances);
    this.camera.updateMatrixWorld();
    this.sound.update(time, realDt, this.pace(time), this.chests, this.camera, time >= this.endTime);
    this.lastTime = time;
    if (!this.warm) this.warmUp();
    this.renderer.render(this.scene, this.camera);
  }

  /** Send every man and every weapon to the graphics card once, before the curtain goes up, so nothing has to be fetched in the middle of the fight. */
  private warmUp() {
    this.warm = true;
    const spare = this.fighters.flatMap((f) => f.arms.map((w) => w.object).filter((o) => !o.parent)), hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = [];
    this.scene.add(...spare);
    this.scene.traverse((o) => {
      if (o instanceof THREE.Light) return;
      if (!o.visible) hidden.push(o);
      if (o.frustumCulled) culled.push(o);
      o.visible = true;
      o.frustumCulled = false;
    });
    this.renderer.render(this.scene, this.camera);
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    this.scene.remove(...spare);
  }

  /** Screen position (px) of a world point, for HTML popups. */
  project(p: THREE.Vector3): { x: number; y: number } | null {
    const v = p.clone().project(this.camera);
    return v.z > 1 ? null : { x: ((v.x + 1) / 2) * this.container.clientWidth, y: ((1 - v.y) / 2) * this.container.clientHeight };
  }

  dispose() {
    this.sound.dispose();
    this.resizeObs.disconnect();
    this.cam.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

/** The little arrow over a man's head that says whose side he is on. */
function tag(team: Team): THREE.Sprite {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = c.height = 64;
  g.beginPath();
  g.moveTo(10, 14);
  g.lineTo(54, 14);
  g.lineTo(32, 50);
  g.closePath();
  g.fillStyle = FIGHTER_COLORS[team];
  g.strokeStyle = "rgba(0,0,0,0.6)";
  g.lineWidth = 5;
  g.stroke();
  g.fill();
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
  s.scale.setScalar(0.17);
  return s;
}
