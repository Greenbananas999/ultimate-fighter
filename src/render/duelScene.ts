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
import { layTown } from "../sim/town/lay";
import { Particles } from "./battleFx";
import { seeded } from "./battleWorld";
import type { Place } from "./arena/places";
import { buildArena, type Arena } from "./duelArena";
import { bulkOf, surface } from "./coverShapes";
import { DuelCamera, LENS } from "./duelCamera";
import { BLOW_DELAY, Choreo, type Beat } from "./duelChoreo";
import { Contacts } from "./duelContact";
import { FilmEdit } from "./duelEdit";
import { Fighter } from "./duelFighter";
import type { Obstacles } from "./duelRagdoll";
import { Trail } from "./duelFx";
import { buildBullet } from "./duelGuns";
import { BURST_GAP } from "./duelGunplay";
import { surroundings } from "./duelLight";
import { lookFor } from "./duelLook";
import { isStopped } from "./duelPose";
import { GunSmoke } from "./duelSmoke";
import { buildMissile } from "./duelWeapons";
import { planShots } from "./town/shots";

export const FIGHTER_COLORS = ["#4dff8a", "#ffb547"];

// ── Pacing knobs (how the replay is shown; the fight itself is untouched) ──
/** Seconds of build-up before the fight starts: a hero shot of each fighter. */
export const INTRO_SECONDS = 4.4;
/** Seconds the camera lingers after the kill at least, and once the body is down. */
export const OUTRO_SECONDS = 5.4;
const AFTER_FALL = 3.2;
/** Below this many pictures a second, the replay is drawn a little coarser so it keeps moving smoothly. */
const SMOOTH_FPS = 32;

export class DuelScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly cam: DuelCamera;
  readonly choreo: Choreo;
  /** Which blows get slow motion (the knobs are in duelEdit), and what is worth a shot of its own. */
  private edit: FilmEdit;
  /** Slow motion on the big blows. */
  slowMotion = true;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(LENS, 1, 0.1, 600);
  private lens = LENS;
  private arena: Arena;
  private fighters: [Fighter, Fighter];
  private contacts: Contacts;
  private trails: [Trail, Trail];
  private particles = new Particles();
  private smoke: GunSmoke;
  /** Where bullets strike the cover or a wall, and whether it is wood. */
  private struck = new Map<Beat, { at: THREE.Vector3; wood: boolean }>();
  private missiles = new Map<Beat, THREE.Group>();
  private followUps: Beat[] = [];
  private rand = seeded(77); // decoration only: which way a spark flies
  private lastTime = -INTRO_SECONDS;
  private lastReal = performance.now();
  /** Average real seconds per picture lately, and how many were drawn since the sharpness last changed. */
  private pictureTime = 1 / 60;
  private drawn = 0;
  private chests: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(), new THREE.Vector3()];
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private focus = new THREE.Vector3();
  private resizeObs: ResizeObserver;
  /** Called when a damage number should pop up: world position + text. */
  onPopup?: (pos: THREE.Vector3, text: string, crit: boolean) => void;

  constructor(private container: HTMLElement, private fight: DuelResult, a: Warrior, b: Warrior, place: Place) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.append(this.renderer.domElement);
    this.cam = new DuelCamera(this.camera, this.renderer.domElement);

    const looks = [lookFor(a), lookFor(b)] as [ReturnType<typeof lookFor>, ReturnType<typeof lookFor>];
    this.choreo = new Choreo(fight, [a, b], looks, place.id);
    // (Without guns they fight on an open green between the houses.)
    this.arena = buildArena(this.renderer, this.scene, place, fight.seed, this.choreo.startReach, fight.cover, place.town ? layTown(place.town, fight.seed, !fight.town) : null);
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
    this.trails = [new Trail("#ffffff"), new Trail("#ffffff")];
    for (const f of this.fighters) this.scene.add(f.figure.root);
    for (const t of this.trails) this.scene.add(t.mesh);
    this.scene.add(this.particles.points);
    this.smoke = new GunSmoke(this.particles, this.arena.mood, this.rand);
    // (Without guns there is no light to add, and the other fights are drawn exactly as before.)
    if (this.choreo.guns) this.scene.add(this.smoke.object);
    for (const beat of this.choreo.beats) {
      if (!beat.ranged) continue;
      const m = beat.shot ? buildBullet() : buildMissile(beat.kind, this.choreo.weaponAt(beat.actor, beat.release));
      m.visible = false;
      this.scene.add(m);
      this.missiles.set(beat, m);
      // The rest of a burst: each bullet flies by itself, the ones that hit first.
      for (let i = 1; i < beat.rounds; i++) {
        const late = i * BURST_GAP, next: Beat = { ...beat, release: beat.release + late, impact: beat.impact + late, hit: i < beat.hits, pick: beat.pick + i * 3 }, bullet = buildBullet();
        bullet.visible = false;
        this.scene.add(bullet);
        this.missiles.set(next, bullet);
        this.followUps.push(next);
      }
    }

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

  /** Slower computers get a coarser picture instead of a jerky one. */
  private keepUp(realDt: number) {
    this.drawn++;
    if (this.drawn < 20) return; // the first few are always slow
    this.pictureTime += (realDt - this.pictureTime) * 0.04;
    const sharp = this.renderer.getPixelRatio();
    if (this.drawn < 70 || this.pictureTime < 1 / SMOOTH_FPS || sharp <= 0.6) return;
    this.renderer.setPixelRatio(Math.max(0.6, sharp * 0.8));
    this.resize();
    this.pictureTime = 1 / 60;
    this.drawn = 0;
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
    const f = this.fighters[loser], solid = this.arena.solid, cover = solid ? [] : (this.fight.cover ?? []).map((p) => ({ p, bulk: bulkOf(p, this.arena.place.id) }));
    const obstacles: Obstacles = (at, r) => {
      solid?.keepOut(at, r);
      for (const { p, bulk } of cover) {
        const dx = at.x - p.x, dz = at.z - p.z, d = Math.hypot(dx, dz) || 1e-3, need = surface(bulk, dx, dz) + r;
        if (d < need && at.y < bulk.high) (at.x = p.x + (dx / d) * need), (at.z = p.z + (dz / d) * need);
      }
    };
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
    for (const m of this.missiles.values()) m.userData.from = undefined;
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

  render(time: number) {
    const nowReal = performance.now();
    const realDt = Math.min(0.1, (nowReal - this.lastReal) / 1000);
    this.lastReal = nowReal;
    this.keepUp(realDt);
    if (time < this.lastTime || time - this.lastTime > 2) this.reset();
    const dt = Math.max(0, time - this.lastTime);
    const ch = this.choreo;
    const stances = this.places(time);
    const fallen = this.fallen, v = this.vitals(time);

    this.fighters.forEach((f, i) => {
      const half = INTRO_SECONDS / 2;
      const flourish = time < 0 ? time + INTRO_SECONDS - i * half - 0.25 : -1;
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

    // Things that happen once, as the clock passes each blow.
    let punch = 0;
    for (const b of ch.beats) {
      const since = time - b.impact;
      if (b.hit && since > -0.1 && since < 0.5) punch = Math.max(punch, (b.crit || b.kill ? 1 : 0.5) * (1 - Math.abs(since - 0.05) / 0.45));
      if (b.impact > this.lastTime && b.impact <= time) this.onImpact(b);
      this.flyMissile(b, time);
    }
    for (const b of this.followUps) this.flyMissile(b, time);
    for (const t of fallen?.thuds ?? []) {
      if (t.at <= this.lastTime || t.at > time) continue;
      this.puffAt({ ...t, yaw: 0 }, Math.round(3 + 13 * t.hard)); // a knee, his back, his sword hits the ground
      if (t.hard > 0.4) this.cam.addShake(0.45 * t.hard);
    }
    for (const g of ch.guns?.events ?? []) {
      if (g.at <= this.lastTime || g.at > time) continue;
      const from = this.fighters[g.actor].muzzle();
      if (!from) continue;
      if (g.what === "misfire") {
        this.smoke.panFlash(time, from.pan ?? from.at);
        this.onPopup?.(from.at.clone().setY(from.at.y + 0.5), "MISFIRE", false);
      } else {
        this.smoke.shot(time, from.at, from.dir, from.smoke, from.pan, from.quiet);
        this.cam.addShake((this.fighters[g.actor].weapon.gun!.butt ? 0.5 : 0.35) * (g.follow || from.quiet ? 0.4 : 1));
      }
    }
    this.smoke.update(time);
    this.particles.update(dt);

    // Who shoots next while they are still far apart? The camera sits behind him.
    const next = ch.beats.find((b) => b.release > time - 0.4);
    const shooter = next ? next.actor : 0;
    this.cam.update(realDt, { time, intro: INTRO_SECONDS, stances, chests: this.chests, guns: !!ch.guns, loading: [!!ch.guns?.loading(0, time), !!ch.guns?.loading(1, time)], killTime: ch.killTime, down: fallen?.down ?? null, loser: ch.loser, punch, shooter, runner: this.edit.runner(time, this.cam.following), calm: this.edit.calm(time), seed: this.fight.seed, cover: this.fight.cover ?? [] });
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
    this.arena.update(time, this.focus, this.camera.position, stances);
    this.lastTime = time;
    this.renderer.render(this.scene, this.camera);
  }

  /** Sparks, blood, dust, camera shake and the damage number for one landed (or stopped) blow. */
  private onImpact(b: Beat) {
    const foe = b.actor === 0 ? 1 : 0;
    // Where it touched: the contact point for hand weapons, the shield for a blocked missile, else the chest.
    const at = this.v1.copy(this.chests[foe]);
    const touched = this.contacts.pointOf(b);
    const stopped = !b.hit && isStopped(b.reaction);
    if (touched) at.copy(touched);
    else if (stopped) this.fighters[foe].shieldPoint(at);
    const from = this.chests[b.actor];
    const dx = at.x - from.x, dz = at.z - from.z, d = Math.hypot(dx, dz) || 1;
    const rand = this.rand, p = this.particles;
    if (b.hit) {
      // A short spray away from the attacker.
      const n = b.crit || b.kill ? 16 : 9;
      for (let i = 0; i < n; i++) {
        const sp = 0.6 + rand() * 1.6;
        p.spawn(at.x, at.y + (rand() - 0.3) * 0.3, at.z, (dx / d) * sp + (rand() - 0.5) * 1.2, rand() * 1.2 - 0.3, (dz / d) * sp + (rand() - 0.5) * 1.2, 0.16 + rand() * 0.2, 0.04, 0.02, 0.42, 0.02, 0.02, 0.85);
      }
      this.cam.addShake(b.kill ? 1 : b.crit ? 0.8 : 0.4);
      this.onPopup?.(at.clone().setY(at.y + 0.9), `-${b.damage}${b.crit ? " CRIT" : ""}`, b.crit);
    } else if (stopped) {
      // Steel on steel (or on a shield): a burst of sparks right where they met.
      const sx = touched || b.ranged ? at.x : at.x - (dx / d) * 0.45, sz = touched || b.ranged ? at.z : at.z - (dz / d) * 0.45;
      for (let i = 0; i < 14; i++) p.spawn(sx, at.y + (touched ? 0 : 0.1), sz, (rand() - 0.5) * 6, rand() * 4, (rand() - 0.5) * 6, 0.12 + rand() * 0.2, 0.06, 0, 1, 0.85, 0.5, 1);
      this.cam.addShake(0.25);
    }
    if (!b.ranged) this.puffAt({ x: at.x, z: at.z, yaw: 0 }, 3);
  }

  private puffAt(s: { x: number; z: number; yaw: number }, n: number) {
    for (let i = 0; i < n; i++) this.particles.dust(s.x + (this.rand() - 0.5) * 0.8, 0, s.z + (this.rand() - 0.5) * 0.8, 0.14, this.rand, this.arena.place.dust);
  }

  /** Arrows and javelins: fly in an arc from the hand; a miss carries on and sticks in the ground. */
  private flyMissile(b: Beat, time: number) {
    const m = this.missiles.get(b);
    if (!m) return;
    if (time < b.release) {
      m.visible = false;
      return;
    }
    const foe = b.actor === 0 ? 1 : 0;
    const flight = b.impact - b.release;
    const from = m.userData.from as THREE.Vector3 | undefined;
    if (!from && b.piece !== undefined && b.shot) {
      const muzzle = this.fighters[b.actor].muzzle()?.at ?? this.chests[b.actor], p = this.arena.solid ? this.onWall(b, muzzle) : this.onCover(b, muzzle);
      if (p) this.struck.set(b, { at: p, wood: this.fight.cover![b.piece].stuff === "wood" });
    }
    if (!from || time - b.release < 0.05) {
      // Remember where it left the hand and where it is going.
      m.userData.from = (b.shot && this.fighters[b.actor].muzzle()?.at) || this.chests[b.actor].clone().setY(this.chests[b.actor].y + 0.25);
      const to = this.chests[foe].clone();
      const hits = this.struck.get(b)?.at;
      if (hits && !b.hit) to.copy(hits);
      else if (!b.hit) {
        const side = b.pick % 2 ? 1 : -1;
        const dir = to.clone().sub(m.userData.from).setY(0).normalize();
        to.addScaledVector(dir, 3.5 + (b.pick % 5)).add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(side * (0.5 + (b.pick % 3) * 0.3))).setY(0.02);
        // (Among houses it doesn't get further than the first wall.)
        const wall = this.arena.solid?.between(m.userData.from, to, true) ?? 1;
        if (wall < 1) {
          to.lerpVectors(m.userData.from, to, wall);
          if (b.shot) this.struck.set(b, { at: to, wood: this.arena.place.town === "medieval" });
        }
      }
      m.userData.to = to;
    }
    const struck = this.struck.get(b), a = m.userData.from as THREE.Vector3, to = m.userData.to as THREE.Vector3;
    // A missile caught on a shield homes on the shield as it comes up, and stops there.
    const caught = !b.hit && isStopped(b.reaction) && this.fighters[foe].shieldPoint(to);
    const full = b.hit || caught ? flight : flight * (a.distanceTo(to) / Math.max(1, a.distanceTo(this.chests[foe])));
    const u = Math.min(1, (time - b.release) / full);
    m.visible = !((b.hit || caught || b.shot) && u >= 1);
    if (b.shot && time >= b.release + full && this.lastTime < b.release + full) {
      // (A bullet that went through the wood into him throws splinters as well.)
      if (struck) this.smoke.chips(struck.at, this.v2.copy(a).sub(struck.at).setY(0).normalize(), struck.wood, b.rounds > 1 ? 0.7 : 1);
      else if (!b.hit) this.smoke.dirt(to);
    }
    const arc = b.shot ? 0 : a.distanceTo(to) * 0.07;
    const point = (uu: number, out: THREE.Vector3) => out.copy(a).lerp(to, uu).setY(a.y + (to.y - a.y) * uu + Math.sin(uu * Math.PI) * arc);
    point(u, m.position);
    m.lookAt(point(u + 0.02, this.v2));
  }

  /** The point on a piece of cover where a shot from `from` meets it (null if it would pass by). */
  private onCover(b: Beat, from: THREE.Vector3): THREE.Vector3 | null {
    const p = this.fight.cover?.[b.piece!], foe = this.chests[b.actor === 0 ? 1 : 0];
    if (!p) return null;
    const bulk = bulkOf(p, this.arena.place.id), dx = from.x - p.x, dz = from.z - p.z, d = Math.hypot(dx, dz) || 1, near = surface(bulk, dx, dz);
    // Somewhere on the side that faces the gun, near whatever shows of the man behind it.
    const wide = Math.max(-1, Math.min(1, ((foe.x - p.x) * -dz + (foe.z - p.z) * dx) / d / surface(bulk, -dz, dx))) * 0.5 + ((b.pick % 7) - 3) * 0.1, w = wide * surface(bulk, -dz, dx) * 0.8;
    const high = p.tall ? 1.05 + (b.pick % 5) * 0.16 : bulk.high * (0.5 + (b.pick % 5) * 0.11);
    return new THREE.Vector3(p.x + (dx / d) * near * (1 - 0.3 * wide * wide) - (dz / d) * w, high, p.z + (dz / d) * near * (1 - 0.3 * wide * wide) + (dx / d) * w);
  }

  /** The same in a town: the wall next to the window, doorway or corner that he fires at (null if he shoots clean through the opening). */
  private onWall(b: Beat, from: THREE.Vector3): THREE.Vector3 | null {
    const p = this.fight.cover![b.piece!], foe = this.chests[b.actor === 0 ? 1 : 0], to = new THREE.Vector3(), d = Math.hypot(p.x - from.x, p.z - from.z) || 1;
    for (let i = 0; i < 6; i++) {
      // A little to the side, or low, and more so each time, until there is something in the way close to him.
      const side = ((b.pick + i) % 2 ? 1 : -1) * (0.25 + i * 0.16), high = p.tall ? 1.1 + ((b.pick + i) % 5) * 0.16 : 0.45 + ((b.pick + i) % 5) * 0.11;
      to.set(foe.x + ((p.z - from.z) / d) * side, high, foe.z - ((p.x - from.x) / d) * side);
      const u = this.arena.solid!.between(from, to, true);
      if (u < 1 && (1 - u) * d < 3) return to.lerpVectors(from, to, u);
    }
    return null;
  }

  /** Screen position (px) of a world point, for HTML popups. */
  project(p: THREE.Vector3): { x: number; y: number } {
    const v = p.clone().project(this.camera);
    return { x: ((v.x + 1) / 2) * this.container.clientWidth, y: ((1 - v.y) / 2) * this.container.clientHeight };
  }

  dispose() {
    this.resizeObs.disconnect();
    this.cam.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // hand the graphics memory back now, not whenever the browser gets round to it
    this.renderer.domElement.remove();
  }
}
