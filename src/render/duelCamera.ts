/**
 * The duel's camera operator. In "director" mode it picks film-style shots by itself:
 * a hero shot of each fighter before the bell, over-the-shoulder shots while they close in,
 * a low circling two-shot for the fighting, a push-in on heavy hits, and a slow orbit on the kill.
 * Drag with the mouse at any time to take the camera yourself.
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Piece } from "../sim/cover/ground";
import type { Stance } from "./duelChoreo";
import type { Shot } from "./town/shots";

export interface ShotInfo {
  /** Fight seconds (negative during the intro). */
  time: number;
  /** Length of the intro in seconds. */
  intro: number;
  stances: [Stance, Stance];
  chests: [THREE.Vector3, THREE.Vector3];
  /** When the killing blow lands, and who dies (null if nobody). */
  killTime: number | null;
  loser: 0 | 1 | null;
  /** When his body has come to the ground (null if nobody dies). */
  down: number | null;
  /** 0..1 "punch" from a recent heavy hit. */
  punch: number;
  /** Which of them is in the middle of reloading a gun (worth a closer look). */
  loading: [boolean, boolean];
  /** True when either man has a gun (only then are there shots of a man brought down from far away). */
  guns: boolean;
  /** Who is on a run worth following, if anyone. */
  runner: 0 | 1 | null;
  /** True in the quiet between two exchanges of blows. */
  calm: boolean;
  /** Who throws or shoots next while they are far apart (the camera sits behind him). */
  shooter: 0 | 1;
  seed: number;
  /** Trees and walls to keep out of the way of (gun duels only). */
  cover: Piece[];
  /** The same in a fight without guns: they stand well to the side of it. */
  props: Piece[];
}

/** How quickly the camera settles on a moving shot (higher = tighter). */
const SETTLE = 3.2;
/** The shortest a shot is held before the director may cut to another one (real seconds). */
const MIN_HOLD = 2;
/** Cutting from one fighter's shoulder to the other's is jarring, so that waits longer. */
const SHOULDER_HOLD = 2.5;
/** Over one man's shoulder this long (real seconds) with nothing new happening, the camera goes to the other man. */
const SHOULDER_LONG = 7;
/** No new shot this close to a killing blow from far off (seconds): it would be cut short. */
const KILL_NEAR = 1.4;
/** Hand to hand, the camera changes angle in a breather once it has held the same one this long (real seconds). */
const ANGLE_HOLD = 9;
/** ...going this far round (radians, about 26 degrees) to look past one of them at the other. */
const ANGLE_TURN = 0.45;
/** The fight shot stays until this long after the body is down (seconds), and so long after the kill at least; then it turns to the winner. */
const AFTER_DOWN = 0.55;
const BODY_DOWN = 2.2;
const downAt = (s: ShotInfo) => Math.max(s.killTime! + BODY_DOWN, (s.down ?? 0) + AFTER_DOWN);
/** The usual lens (degrees from top to bottom of the picture). A smaller number magnifies, like a telephoto lens. */
export const LENS = 38;
/** The lens over the shoulder when they are far apart, so the enemy is more than a dot; and the distances (metres) between which it changes. */
const LONG_LENS = 19;
const LENS_FROM = 11;
const LENS_TO = 34;
/** On the big maps they start further apart still: from there to this distance (metres) the lens goes on getting longer, so the enemy stays the same size. */
const FAR_LENS = 11;
const FAR_TO = 60;
/** After a man is shot down from a distance, the camera stays with him this long before turning to the winner (seconds). */
const FALLEN_HOLD = 2.6;
/** While both men are loading, the camera looks from one to the other this often (real seconds). */
const LOADING_HOLD = 3.6;
/** One man loading alone: this long on his hands, then this long on the man coming for him (real seconds). */
const LOADING_LONG = 6;
const LOADING_AWAY = 3.5;
/** Distance between the fighters at which the camera goes to the side-on fight shot, and back out of it. */
const FIGHT_NEAR = 9;
const FIGHT_FAR = 11.5;
/** Among cover they have to be closer, or the trees and walls between them get in the way. */
const COVER_NEAR = 6.5;
const COVER_FAR = 8.5;
/** Only swap to the other fighter's shoulder while they are still at least this far apart (so the shot has time to play). */
const SHOULDER_SWAP = 18;
/**
 * During the fight the camera lets the pair turn in front of it rather than swinging round with
 * every step. Only when they have turned more than this (radians, about 30 degrees) does it follow.
 */
const TURN_SLACK = 0.4;
/** The fastest it follows them round (radians a second). */
const TURN_FASTEST = 0.8;
/** Further than this from side-on (radians) one man starts to hide the other, so it may hurry this many times faster. */
const HIDING = 0.75;
const HURRY = 1.3;
/** How quickly it swings round something that gets in the way (higher = quicker). Any quicker and the picture jolts at every step. */
const SWING = 5;

/** Once the mouse has it: how closely the camera goes along with the fight (higher = closer). */
const KEEPS_UP = 6;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class DuelCamera {
  readonly controls: OrbitControls;
  /** True while the director is choosing shots. */
  auto = true;
  onAutoChange: (on: boolean) => void = () => {};
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private wantPos = new THREE.Vector3();
  private wantLook = new THREE.Vector3();
  private shot = "";
  /** Real seconds the current shot has been on screen. */
  private held = 0;
  private lastTime = 0;
  /** How far it wants to be swung round to see past cover (it picks that in steps), and how far it is by now. */
  private swung = 0;
  private swing = 0;
  private side = 1;
  /** How far round from side-on the last "fightNear" was; the next one goes the other way. */
  private turned = 0;
  /** Which way the fight shot looks from (compass angle around the pair). */
  private ang = 0;
  private shake = 0;
  private clock = 0;
  private mid = new THREE.Vector3();
  private lastMid = new THREE.Vector3();
  /** Among houses the shots are planned beforehand (see town/shots.ts). */
  plan: Shot[] | null = null;
  /** The lens the shot asks for. */
  private wantLens = LENS;

  /** The man a running shot is with, if that is the shot. */
  get following(): 0 | 1 | null {
    return this.shot === "run0" ? 0 : this.shot === "run1" ? 1 : null;
  }

  constructor(private camera: THREE.PerspectiveCamera, private dom: HTMLElement) {
    this.controls = new OrbitControls(camera, dom);
    this.controls.enableDamping = true;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 40;
    dom.addEventListener("pointerdown", this.takeOver);
    dom.addEventListener("wheel", this.takeOver, { passive: true });
  }

  private takeOver = () => this.setAuto(false);

  setAuto(on: boolean) {
    if (this.auto === on) return;
    this.auto = on;
    if (!on) {
      this.controls.target.copy(this.look);
    }
    else this.shot = ""; // cut straight back to the director's shot
    this.onAutoChange(on);
  }

  addShake(amount: number) {
    this.shake = Math.max(this.shake, amount);
  }

  /** Which shot the director would like right now. */
  private choose(s: ShotInfo, gap: number): string {
    if (s.time < -0.05) return s.time < -s.intro / 2 ? "hero0" : "hero1";
    if (s.guns && s.killTime !== null && s.loser !== null && gap > (s.cover.length ? COVER_FAR : FIGHT_FAR) && s.time > s.killTime - 0.02 && s.time < Math.max(s.killTime + FALLEN_HOLD, downAt(s))) return "fallen";
    if (s.killTime !== null && s.loser !== null && s.time > downAt(s)) return "aftermath";
    const [closeBy, farOff] = s.cover.length ? [COVER_NEAR, COVER_FAR] : [FIGHT_NEAR, FIGHT_FAR], far = this.close ? gap > farOff : gap > closeBy;
    if (!far) {
      // One long fight from one angle gets dull: now and then a breather brings a new one.
      if (!this.close) return "fight";
      const ending = s.killTime !== null && s.time > s.killTime - 2;
      return this.held > ANGLE_HOLD && s.calm && !ending ? (this.shot === "fight" ? "fightNear" : "fight") : this.shot;
    }
    if (s.killTime !== null && s.time > s.killTime) return this.shot;
    // Somebody breaks cover: run along beside him.
    if (s.runner !== null && s.time > -0.05) return `run${s.runner}`;
    if (s.loading[0] || s.loading[1]) {
      const on = this.shot === "load0" ? 0 : this.shot === "load1" ? 1 : null;
      if (s.loading[0] && s.loading[1]) {
        // Both at it: look from one to the other to see who will be first.
        return on === null ? "load0" : this.held > LOADING_HOLD ? `load${1 - on}` : this.shot;
      }
      const who = s.loading[0] ? 0 : 1, away = `shoulder${1 - who}`;
      if (on === who) return this.held > LOADING_LONG ? away : this.shot;
      return this.shot === away && this.held < LOADING_AWAY ? this.shot : `load${who}`;
    }
    if (this.shot.startsWith("shoulder") && this.held > SHOULDER_LONG) return this.shot === "shoulder0" ? "shoulder1" : "shoulder0";
    if (this.shot.startsWith("shoulder") && gap < SHOULDER_SWAP) return this.shot;
    return `shoulder${s.shooter}`;
  }

  /** Is this one of the two side-on fight shots? */
  private get close(): boolean {
    return this.shot.startsWith("fight");
  }

  /** May the director go from the current shot to `next` yet? Every change of shot, cut or glide, waits its turn. */
  private allowed(next: string, s: ShotInfo): boolean {
    if (this.shot === "" || next === "fallen" || this.shot.startsWith("hero")) return true;
    if (s.killTime !== null && !next.startsWith("fight") && !this.close && s.time < s.killTime && s.time > s.killTime - KILL_NEAR) return false;
    return this.held >= (next.startsWith("shoulder") && this.shot.startsWith("shoulder") ? SHOULDER_HOLD : MIN_HOLD);
  }
  private glides(next: string): boolean {
    return next === "fight" && (this.shot.startsWith("shoulder") || this.shot === "fallen");
  }

  update(realDt: number, s: ShotInfo) {
    const [a, b] = s.stances;
    this.mid.set((a.x + b.x) / 2, 1.15, (a.z + b.z) / 2);
    const gap = Math.hypot(b.x - a.x, b.z - a.z);

    if (!this.auto) {
      // Free camera: keep the fight centred, leave the rest to the mouse. (Gently: the middle leaps a little when one of them falls.)
      this.wantLook.copy(this.mid).sub(this.lastMid).multiplyScalar(1 - Math.exp(-realDt * KEEPS_UP));
      this.controls.target.add(this.wantLook);
      this.camera.position.add(this.wantLook);
      this.lastMid.add(this.wantLook);
      this.controls.update();
      this.zoom(LENS, 1 - Math.exp(-realDt * SETTLE));
      return;
    }
    this.lastMid.copy(this.mid);

    if (this.plan) return this.follow(this.plan, realDt, s);

    // Pick the shot, but never chop between shots faster than the eye can follow.
    let shot = this.choose(s, gap);
    if (shot !== this.shot && !this.allowed(shot, s)) shot = this.shot;
    const cut = shot !== this.shot && !this.glides(shot);
    this.held = shot === this.shot ? this.held + (s.time === this.lastTime ? 0 : realDt) : 0; // (a paused fight stays on its shot)
    this.lastTime = s.time;
    this.wantLens = LENS;
    this.frame(shot, s, gap, cut, realDt);

    // A new kind of shot is a cut; within a shot the camera glides.
    if (cut) {
      this.pos.copy(this.wantPos);
      this.look.copy(this.wantLook);
      this.zoom(this.wantLens, 1);
    } else {
      // A fresh shot eases into its move over the first second rather than lurching off.
      const k = 1 - Math.exp(-realDt * SETTLE * Math.min(1, 0.08 + this.held * 0.6));
      this.pos.lerp(this.wantPos, k);
      this.look.lerp(this.wantLook, k);
      this.zoom(this.wantLens, k);
    }
    this.shot = shot;
    this.aim(realDt);
  }

  /** Put the real camera where the shot wants it, shaking after a heavy blow. */
  private aim(realDt: number) {
    this.camera.position.copy(this.pos);
    this.clock += realDt;
    this.shake *= Math.exp(-realDt * 7);
    if (this.shake > 0.003) {
      const k = this.shake * 0.09;
      this.camera.position.x += Math.sin(this.clock * 61) * k;
      this.camera.position.y += Math.sin(this.clock * 73 + 1) * k;
    }
    this.camera.lookAt(this.look);
  }

  /** Move the lens towards what is wanted by the share `k`. */
  private zoom(lens: number, k: number) {
    if (Math.abs(this.camera.fov - lens) < 0.01) return;
    this.camera.fov += (lens - this.camera.fov) * k;
    this.camera.updateProjectionMatrix();
  }

  /** Which side of the line between the two men the camera is on now. Staying there keeps left on the left after a cut. */
  private lineSide(s: ShotInfo): 1 | -1 {
    const [a, b] = s.stances;
    return (this.pos.x - this.mid.x) * (a.z - b.z) + (this.pos.z - this.mid.z) * (b.x - a.x) > 0 ? -1 : 1;
  }

  /** A planned shot: the camera's place is known, and it turns to keep the man (or both) in the picture. */
  private follow(plan: Shot[], realDt: number, s: ShotInfo) {
    let k = plan.findIndex((p) => s.time < p.to);
    if (k < 0) k = plan.length - 1;
    const p = plan[k], u = Math.max(0, Math.min(1, (s.time - p.from) / Math.max(0.1, Math.min(p.to, p.from + 6) - p.from))), cut = this.shot !== `${p.kind}${k}`, [a, b] = s.stances;
    this.held = cut ? 0 : this.held + realDt;
    this.shot = `${p.kind}${k}`;
    const me = p.on === null ? null : s.chests[p.on], foe = p.on === null ? null : s.chests[1 - p.on];
    this.pos.set(...p.at);
    this.pos.x += p.drift[0] * u;
    this.pos.y += p.drift[1] * u;
    this.pos.z += p.drift[2] * u;
    if (p.rides && p.on !== null) {
      this.pos.x += s.stances[p.on].x - p.origin[0];
      this.pos.z += s.stances[p.on].z - p.origin[2];
    }
    if (me && foe) {
      // He stands to one side of the picture, with room in the direction he looks or runs.
      const to = Math.atan2(me.x - this.pos.x, me.z - this.pos.z), f = s.stances[p.on!], lead = p.kind === "run" ? wrap(f.yaw - to) : wrap(Math.atan2(foe.x - this.pos.x, foe.z - this.pos.z) - to), far = Math.hypot(me.x - this.pos.x, me.z - this.pos.z);
      const turn = to + Math.sign(lead) * Math.min(p.kind === "shoulder" ? 0.24 : 0.1, Math.abs(Math.sin(lead)) * 0.5);
      this.wantLook.set(this.pos.x + Math.sin(turn) * far, me.y + (p.kind === "hero" ? 0.12 : p.kind === "aftermath" ? -0.25 : 0), this.pos.z + Math.cos(turn) * far);
    } else this.wantLook.set((a.x + b.x) / 2, p.kind === "wide" ? 0.8 : (s.chests[0].y + s.chests[1].y) / 2 - 0.1, (a.z + b.z) / 2);
    if (cut) this.look.copy(this.wantLook);
    else this.look.lerp(this.wantLook, 1 - Math.exp(-realDt * (p.on !== null && s.stances[p.on].running ? 9 : 5)));
    this.zoom(p.lens, 1);
    this.aim(realDt);
  }

  /** Work out where a shot puts the camera (wantPos) and what it looks at (wantLook). */
  private frame(shot: string, s: ShotInfo, gap: number, entering: boolean, realDt: number) {
    const [a, b] = s.stances;
    const half = s.intro / 2;
    if (shot.startsWith("hero")) {
      // Hero shots: low, close, slowly pushing in on each fighter in turn.
      const who = shot === "hero0" ? 0 : 1;
      const f = s.stances[who], chest = s.chests[who];
      const u = Math.min(1.3, who === 0 ? (s.time + s.intro) / half : (s.time + half) / half);
      const ang = f.yaw + (who ? -0.6 : 0.6);
      const dist = 3.1 - u * 0.5;
      this.wantPos.set(chest.x + Math.sin(ang) * dist, chest.y - 0.45, chest.z + Math.cos(ang) * dist);
      this.wantLook.set(chest.x, chest.y + 0.12, chest.z);
    } else if (shot.startsWith("load")) {
      // Loading: close on the busy hands, creeping round him, with the enemy somewhere beyond.
      const who = shot === "load0" ? 0 : 1, f = s.stances[who], chest = s.chests[who];
      // (Behind cover, from beside him.)
      const ang = f.yaw + (who ? 1 : -1) * ((s.cover.length ? 1.6 : 0.85) + Math.min(0.5, this.held * 0.07));
      this.wantPos.set(chest.x + Math.sin(ang) * 2.7, chest.y + 0.12, chest.z + Math.cos(ang) * 2.7);
      this.wantLook.set(chest.x + Math.sin(f.yaw) * 0.25, chest.y - 0.02, chest.z + Math.cos(f.yaw) * 0.25);
    } else if (shot.startsWith("run")) {
      // Alongside a running man, a little ahead of him and low, with the enemy's end of the field beyond.
      const who = shot === "run0" ? 0 : 1, f = s.stances[who], foe = s.stances[1 - who], to = Math.atan2(foe.x - f.x, foe.z - f.z);
      if (this.shot !== shot) this.side = wrap(f.yaw - to) > 0 ? -1 : 1; // from the side he is running away from
      const ang = to + Math.PI + this.side * 0.85;
      this.wantPos.set(f.x + Math.sin(ang) * 4.4, 1.05, f.z + Math.cos(ang) * 4.4);
      this.wantLook.set(f.x + Math.sin(to) * 1.1, 0.95, f.z + Math.cos(to) * 1.1);
    } else if (shot === "fallen" && s.loser !== null) {
      // Shot from a distance: we are beside the man who is hit.
      if (entering) this.side = this.lineSide(s);
      const f = s.stances[s.loser], ang = f.yaw + 0.75 * this.side * (s.loser ? -1 : 1);
      this.wantPos.set(f.x + Math.sin(ang) * 3.6, 0.85, f.z + Math.cos(ang) * 3.6);
      this.wantLook.set(f.x, s.chests[s.loser].y * 0.7 + 0.2, f.z);
    } else if (shot === "aftermath" && s.loser !== null && s.killTime !== null) {
      // Aftermath: the winner seen from beyond the fallen, slowly pulling back.
      const w = s.stances[s.loser === 0 ? 1 : 0], chest = s.chests[s.loser === 0 ? 1 : 0], fallen = s.stances[s.loser];
      if (entering) this.side = this.lineSide(s);
      const apart = s.guns && gap > (s.cover.length ? COVER_NEAR : FIGHT_FAR), towards = apart ? 0 : 0.45; // too far off to get both men in
      const dist = (apart ? 4.6 : Math.max(4.6, gap + 2.4)) + Math.min(2.5, (s.time - downAt(s)) * 0.5);
      const ang = w.yaw + 0.5 * this.side * (s.loser ? 1 : -1);
      this.wantPos.set(chest.x + Math.sin(ang) * dist, 0.6, chest.z + Math.cos(ang) * dist);
      this.wantLook.set(chest.x + (fallen.x - chest.x) * towards, chest.y - 0.3, chest.z + (fallen.z - chest.z) * towards);
    } else if (shot.startsWith("shoulder")) {
      // Closing in: over the shoulder of whoever acts next.
      const who = shot === "shoulder0" ? 0 : 1;
      const f = s.stances[who], chest = s.chests[who];
      const foe = s.stances[1 - who], to = s.cover.length ? Math.atan2(foe.x - f.x, foe.z - f.z) : f.yaw;
      const fx = Math.sin(to), fz = Math.cos(to);
      // (Behind cover we look past the shoulder he leans out from.)
      const sideways = s.cover.length ? -0.95 : who ? -0.9 : 0.9;
      // Far apart, step back and use a longer lens: he stays the same size and the enemy grows.
      const long = Math.max(0, Math.min(1, (gap - LENS_FROM) / (LENS_TO - LENS_FROM)));
      this.wantLens = LENS + (LONG_LENS - LENS) * long + (FAR_LENS - LONG_LENS) * Math.max(0, Math.min(1, (gap - LENS_TO) / (FAR_TO - LENS_TO)));
      const back = (2.6 * Math.tan((LENS * Math.PI) / 360)) / Math.tan((this.wantLens * Math.PI) / 360), ahead = 7 + long * 9;
      this.wantPos.set(chest.x - fx * back + fz * sideways, Math.max(chest.y, s.cover.length ? 1.05 : 0) + 0.5, chest.z - fz * back - fx * sideways);
      this.wantLook.set(chest.x + fx * ahead, 1.1, chest.z + fz * ahead);
    } else {
      // The fight: a low two-shot from the side, drifting round and breathing with the action.
      // "fightNear" is the same from further round and closer in, looking past one man at the other.
      const axis = Math.atan2(b.x - a.x, b.z - a.z), near = shot === "fightNear";
      const killing = s.killTime !== null && s.time > s.killTime - 0.7;
      const sway = 0.3 * Math.sin(s.time * 0.23 + s.seed) * (near ? 0.4 : 1) + (killing ? Math.min(0.5, (s.time - s.killTime! + 0.7) * 0.28) : 0);
      if (!this.close) this.side = entering && this.shot.startsWith("hero") ? (s.seed % 2 ? 1 : -1) : this.lineSide(s);
      if (this.shot !== shot && near) this.turned = this.turned > 0 ? -ANGLE_TURN : ANGLE_TURN;
      const ideal = axis + this.side * (Math.PI / 2 + sway) + (near ? this.turned : 0);
      if (this.shot !== shot) this.ang = ideal;
      // Side-on is the ideal; the camera only follows once the pair has turned well away from it.
      const off = wrap(ideal - this.ang);
      const slack = killing ? 0.1 : near ? TURN_SLACK / 2 : TURN_SLACK;
      const hurry = Math.abs(wrap(axis + (this.side * Math.PI) / 2 - this.ang)) > HIDING ? HURRY : 1, most = TURN_FASTEST * hurry * realDt;
      if (Math.abs(off) > slack) this.ang += Math.max(-most, Math.min(most, (off - Math.sign(off) * slack) * (1 - Math.exp(-realDt * 2.2 * hurry))));
      let dist = Math.max(4.3, gap * 0.8 + 3.1) * (near ? 0.92 : 1);
      if (killing) dist = Math.min(dist, s.cover.length ? Math.max(4.5, gap * 0.9 + 1.2) : 4.5);
      // As the dying man goes down the two are further apart: ease back so both stay in the picture.
      const down = s.killTime !== null && s.loser !== null ? Math.max(0, Math.min(1, (s.time - s.killTime) / 1.1)) : 0;
      dist += Math.max(0, gap + 2.9 - dist) * down;
      dist *= 1 - 0.14 * s.punch;
      const height = killing ? 0.8 : 0.95 + dist * 0.07;
      this.wantPos.set(this.mid.x + Math.sin(this.ang) * dist, height, this.mid.z + Math.cos(this.ang) * dist);
      this.wantLook.copy(this.mid);
      // Follow the dying man down.
      if (down > 0) {
        const f = s.stances[s.loser!];
        this.wantLook.set(this.mid.x + (f.x - this.mid.x) * 0.4 * down, this.mid.y - 0.35 * down, this.mid.z + (f.z - this.mid.z) * 0.4 * down);
      }
    }
    if (s.cover.length + s.props.length && !shot.startsWith("hero")) this.stepClear(s, shot, entering ? 1 : 1 - Math.exp(-realDt * SWING));
  }

  /** Swing round, a little at a time (`share` of what is left to go), until nothing stands between the camera and those it is looking at. */
  private stepClear(s: ShotInfo, shot: string, share: number) {
    const at = this.wantLook, dx = this.wantPos.x - at.x, dz = this.wantPos.z - at.z, ang = Math.atan2(dx, dz), far = Math.hypot(dx, dz), y = this.wantPos.y;
    const shoulder = shot.startsWith("shoulder"), seen = shot.startsWith("fight") ? s.chests : shoulder ? [s.chests[shot === "shoulder0" ? 0 : 1]] : [at], step = shoulder ? 0.06 : 0.17;
    const things = [...s.cover, ...s.props];
    const blocked = (a: number) => {
      const cx = at.x + Math.sin(a) * far, cz = at.z + Math.cos(a) * far;
      return things.some((p) => {
        if (Math.hypot(cx - p.x, cz - p.z) < p.r + 0.5) return true;
        return seen.some((m) => {
          const ex = m.x - cx, ez = m.z - cz, long = Math.hypot(ex, ez), u = ((p.x - cx) * ex + (p.z - cz) * ez) / (long * long);
          // Something low is only in the way if the line of sight passes below its top.
          return u > 0 && u < 1 - 0.3 / long && Math.abs((p.x - cx) * ez - (p.z - cz) * ex) / long < p.r + 0.25 && (p.tall || y + (m.y - y) * u < 1.2);
        });
      });
    };
    // (The nearest clear view, and rather the side it already swung to.)
    const tries = Array.from({ length: 17 }, (_, k) => (k - 8) * step).sort((p, q) => Math.abs(p) - Math.abs(q) + (p * this.swung < 0 ? 0.35 : 0) - (q * this.swung < 0 ? 0.35 : 0));
    const free = tries.find((t) => !blocked(ang + t));
    this.swung = free ?? 0;
    this.swing += (this.swung - this.swing) * share;
    this.wantPos.x = at.x + Math.sin(ang + this.swing) * far;
    this.wantPos.z = at.z + Math.cos(ang + this.swing) * far;
  }

  dispose() {
    this.dom.removeEventListener("pointerdown", this.takeOver);
    this.dom.removeEventListener("wheel", this.takeOver);
    this.controls.dispose();
  }
}
