/** The sound of one fight while it plays: starts each sound as the picture reaches it. Never changes the fight. */
import type * as THREE from "three";
import type { Place } from "../render/arena/places";
import type { Cue } from "./cues";
import { AIR, ROAR, ROAR_LASTS, SLOW_PITCH } from "./levels";
import { fetchSounds, Mixer, type From } from "./mixer";

/** The fight never waits longer than this for its sounds (milliseconds). Any that come later just join in. */
const PATIENCE = 4000;

/** The earliest it could have to start: that is when the replay runs at double speed. */
const soonest = (c: Cue) => c.at - c.lead * 2;

export class FightSound {
  private mixer: Mixer;
  private next = 0;
  /** Sounds whose moment is close, but that must not start too early (see `lead`). */
  private close: Cue[] = [];
  private stills = 0;

  private cues: Cue[];
  private gone = false;

  constructor(cues: Cue[], private kills: number[], private place: Place) {
    this.cues = [...cues].sort((a, b) => soonest(a) - soonest(b));
    this.mixer = new Mixer(AIR[place.id]);
  }

  /** Fetches only what this fight needs. */
  async load(): Promise<void> {
    const names = new Set([...this.cues.map((c) => c.sound), ...AIR[this.place.id].air.map(([n]) => `air-${n}`)]);
    const all = fetchSounds(names).then(() => this.gone || this.mixer.startAir());
    await Promise.race([all, new Promise((done) => setTimeout(done, PATIENCE))]);
  }
  /**
   * `last` is the time of the previous picture and `dt` the real seconds since. `pace` is the slow motion (1 = none).
   * `men` is where everyone is, `over` is true once the replay has come to its end.
   */
  update(time: number, last: number, dt: number, pace: number, men: THREE.Vector3[], camera: THREE.PerspectiveCamera, over: boolean) {
    const { mixer } = this;
    // Paused: the clock stands still for two pictures running.
    this.stills = time === last && !over ? this.stills + 1 : 0;
    mixer.pause(this.stills > 1);
    if (time === last) return;
    if (time < last || time - last > 2) {
      mixer.hush();
      this.close = [];
      this.next = this.cues.findIndex((c) => soonest(c) > time - 0.05);
      if (this.next < 0) this.next = this.cues.length;
    }
    const film = Math.min(1, pace) ** SLOW_PITCH, run = time > last && time - last <= 2 ? (time - last) / Math.max(0.001, dt) : 1;
    mixer.setFilm(film);
    while (this.next < this.cues.length && soonest(this.cues[this.next]) <= time) this.close.push(this.cues[this.next++]);
    this.close = this.close.filter((c) => {
      // In slow motion the picture slows down more than the sound does, so a swing has to start later.
      const wait = (c.at - time) / run - c.lead / film;
      if (wait > 0) return true;
      // (Shots that fall between two pictures keep their rhythm.)
      mixer.play(c.sound, this.from(c.spot ?? men[c.who], camera), c.loud, c.rate, Math.max(0, wait + dt));
      return false;
    });
    if (this.kills.some((k) => k > last && k <= time)) mixer.swell("crowd", ROAR, ROAR_LASTS);
  }

  private from(at: { x: number; y?: number; z: number }, camera: THREE.PerspectiveCamera): From {
    const m = camera.matrixWorld.elements, dx = at.x - camera.position.x, dy = (at.y ?? 0) - camera.position.y, dz = at.z - camera.position.z, far = Math.hypot(dx, dy, dz);
    // How far along the camera's own left-to-right line it lies.
    return { far, side: (dx * m[0] + dy * m[1] + dz * m[2]) / Math.max(1.5, far) };
  }

  dispose() {
    this.gone = true;
    this.mixer.dispose();
  }
}
