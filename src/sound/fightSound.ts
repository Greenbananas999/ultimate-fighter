/** The sound of one fight while it plays: starts each sound as the picture reaches it. Never changes the fight. */
import type * as THREE from "three";
import type { Place } from "../render/arena/places";
import type { Cue } from "./cues";
import { EASE_OUT, ECHO, SLOW_PITCH } from "./levels";
import { fetchSounds, Mixer, type From } from "./mixer";

/** The fight never waits longer than this for its sounds (milliseconds). Any that come later just join in. */
const PATIENCE = 8000;
/** A bigger step than this (seconds) is a jump to another part of the fight, not the next picture. */
const JUMP = 0.3;

/** Standing still for this long (seconds) means that the fight is paused. */
const PAUSED = 0.12;

/** The earliest it could have to start: that is when the replay runs at double speed. */
const soonest = (c: Cue) => c.at - c.lead * 2;

export class FightSound {
  private mixer: Mixer;
  private next = 0;
  /** Sounds whose moment is close, but that must not start too early (see `lead`). */
  private close: Cue[] = [];
  /** How long the picture has stood still (seconds). It doesn't count until the fight has begun to move. */
  private stood = -Infinity;

  private cues: Cue[];
  /** The time of the previous picture. The sound keeps this for itself, because the scene starts afresh when the replay is wound back. */
  private last: number | null = null;

  constructor(cues: Cue[], place: Place, private end: number) {
    this.cues = [...cues].sort((a, b) => soonest(a) - soonest(b));
    this.mixer = new Mixer(ECHO[place.id]);
  }

  /** Fetches only what this fight needs. */
  async load(): Promise<void> {
    const names = new Set(this.cues.map((c) => c.sound));
    await Promise.race([Promise.all([fetchSounds(names), this.mixer.awake()]), new Promise((done) => setTimeout(done, PATIENCE))]);
  }
  /**
   * `dt` is the real seconds since the previous picture. `pace` is the slow motion (1 = none).
   * `men` is where everyone is, `over` is true once the replay has come to its end.
   */
  update(time: number, dt: number, pace: number, men: THREE.Vector3[], camera: THREE.PerspectiveCamera, over: boolean) {
    const { mixer } = this, last = this.last ?? time;
    this.last = time;
    // Paused: the clock stands still for longer than a hiccup of the picture lasts.
    this.stood = time === last && !over ? this.stood + dt : 0;
    mixer.pause(this.stood > PAUSED);
    if (time === last) return;
    if (time < last || time - last > JUMP) {
      mixer.cut();
      this.close = [];
      this.next = this.cues.findIndex((c) => soonest(c) > time - 0.05);
      if (this.next < 0) this.next = this.cues.length;
    }
    if (time > this.end - EASE_OUT) mixer.dieAway();
    const film = Math.min(1, pace) ** SLOW_PITCH, run = time > last && time - last <= JUMP ? (time - last) / Math.max(0.001, dt) : 1;
    mixer.setFilm(film);
    // Everything is played a little early, by as long as the loudspeakers take.
    const { delay } = mixer;
    while (this.next < this.cues.length && soonest(this.cues[this.next]) <= time + delay * 2) this.close.push(this.cues[this.next++]);
    this.close = this.close.filter((c) => {
      // In slow motion the picture slows down more than the sound does, so a swing has to start later.
      const wait = (c.at - time) / run - c.lead / film - delay;
      if (wait > 0) return true;
      // (Shots that fall between two pictures keep their rhythm.)
      mixer.play(c.sound, this.from(c.spot ?? men[c.who], camera), c.loud, c.rate, Math.max(0, wait + dt));
      return false;
    });
  }

  private from(at: { x: number; y?: number; z: number }, camera: THREE.PerspectiveCamera): From {
    const m = camera.matrixWorld.elements, dx = at.x - camera.position.x, dy = (at.y ?? 0) - camera.position.y, dz = at.z - camera.position.z, far = Math.hypot(dx, dy, dz);
    // How far along the camera's own left-to-right line it lies.
    return { far, side: (dx * m[0] + dy * m[1] + dz * m[2]) / Math.max(1.5, far) };
  }

  dispose() {
    this.mixer.dispose();
  }
}
