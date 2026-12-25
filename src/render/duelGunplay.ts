/**
 * How a gunfight is acted out. Reads the finished fight and works out, for each man and each moment:
 * is he aiming, has he just fired, is he loading, and how far along is he? Then puts the gun and the
 * loading hand in the right place. Only staging: every shot, miss and misfire comes from the sim.
 */
import * as THREE from "three";
import type { Warrior } from "../data/schemas";
import { GUN_REPRIME_SECONDS } from "../sim/balance";
import type { GunParts } from "./duelGuns";

/** What a gunman is doing right now. */
export interface GunMoment {
  /** 0 = gun held ready, 1 = levelled at the enemy. */
  aim: number;
  /** Seconds since the last shot (big number = long ago). */
  sinceShot: number;
  /** Loading or clearing a misfire: how far along (0 to 1), and how much of the body is given over to it. */
  busy: { u: number; weight: number; what: "load" | "prime" } | null;
}
/** Something the smoke and the sound of the fight need to know about. */
export interface GunEvent {
  actor: number;
  at: number;
  what: "shot" | "misfire";
  /** One of the later rounds of a burst. */
  follow?: boolean;
}
/** Seconds between the rounds of a burst. */
export const BURST_GAP = 0.085;

/** Seconds (on the replay clock) that he levels the gun before a shot, and keeps it level after. */
const RAISE = 2.4;
const STAY = 0.65;
/** Two shots closer than this: the gun stays up between them. */
const STAY_UP = 3.2;
/** Seconds to bring the gun up or down. */
const EASE = 0.45;

const ease = (v: number) => {
  const u = Math.max(0, Math.min(1, v));
  return u * u * (3 - 2 * u);
};

/** What is read of a finished fight: a duel's or a squad duel's. */
interface Log {
  events: { t: number; actor: number; action: string; weapon?: string; rounds?: number }[];
  duration: number;
  cover?: unknown;
}

interface Span {
  from: number;
  to: number;
}

/** Hands full. `t0` and `lasts` are fight seconds; `finished` is false when something interrupted him. */
interface Busy extends Span {
  t0: number;
  lasts: number;
  what: "load" | "prime";
  finished: boolean;
}

/** The same moment as it fades: `left` runs from 1 (as it was) to 0 (the gun hangs from his hand). */
export function lettingGo(now: GunMoment, left: number): GunMoment {
  return { ...now, aim: now.aim * left, busy: now.busy && { ...now.busy, weight: now.busy.weight * left } };
}

export class Gunplay {
  readonly events: GunEvent[] = [];
  private aims: Span[][];
  private shots: number[][];
  private busy: Busy[][];

  constructor(fight: Log, warriors: Warrior[], toStage: (t: number) => number, private toFight: (t: number) => number) {
    this.aims = warriors.map(() => []);
    this.shots = warriors.map(() => []);
    this.busy = warriors.map(() => []);
    for (let who = 0; who < warriors.length; who++) {
      const guns = new Map(warriors[who].weapons.filter((w) => w.firearm).map((w) => [w.name, w.firearm!]));
      if (!guns.size) continue;
      const mine = fight.events.filter((e) => e.actor === who);
      mine.forEach((e, i) => {
        const gun = guns.get(e.weapon ?? "");
        if (!gun) return;
        const at = toStage(e.t);
        if (e.action === "attack" || e.action === "misfire") {
          this.events.push({ actor: who, at, what: e.action === "attack" ? "shot" : "misfire" });
          const tail = ((e.rounds ?? 1) - 1) * BURST_GAP;
          if (e.action === "attack") for (let r = 0; r < (e.rounds ?? 1); r++) {
            this.shots[who].push(at + r * BURST_GAP);
            if (r) this.events.push({ actor: who, at: at + r * BURST_GAP, what: "shot", follow: true });
          }
          const last = this.aims[who][this.aims[who].length - 1];
          // Keep it up between quick shots, but not across a reload.
          if (last && at - last.to < STAY_UP - STAY && !mine.slice(0, i).some((x) => x.action === "reload" && toStage(x.t) > last.to - STAY - 0.01 && x.t < e.t)) last.to = at + tail + STAY;
          else this.aims[who].push({ from: Math.max(at - RAISE, last ? last.to + 0.3 : -0.4), to: at + tail + STAY });
        }
        if (e.action === "reload" || e.action === "misfire") {
          const lasts = e.action === "reload" ? gun.reload : GUN_REPRIME_SECONDS;
          const next = mine.slice(i + 1).find((x) => x.action === "reloaded" || x.action === "attack" || x.action === "switchWeapon" || x.action === "advance" || x.action === "dash" || x.action === "charge" || x.action === "flee");
          const until = Math.min(e.t + lasts, next?.t ?? fight.duration);
          this.busy[who].push({ from: at + (e.action === "reload" ? 0.35 : STAY), to: toStage(until), t0: e.t, lasts, finished: next?.action === "reloaded" || (next?.action === "attack" && next.weapon === e.weapon), what: e.action === "reload" ? "load" : "prime" });
        }
      });
      if (fight.cover) this.behindCover(who, mine, toStage);
      // He can't be levelling the gun while his hands are full. If the shot comes hard on the heels of the
      // loading, the hands finish a little sooner, so the gun is up and steady when it goes off.
      for (const a of this.aims[who]) for (const b of this.busy[who]) {
        const shot = this.shotsIn(who, a);
        if (b.from >= shot || b.to <= a.from) continue;
        b.to = Math.max(b.from + 0.1, Math.min(b.to, shot - 2 * EASE));
        a.from = Math.max(a.from, b.to);
      }
    }
    this.events.sort((a, b) => a.at - b.at);
  }

  /** With cover, the gun only comes up once he has stopped running or risen from hiding, stays up while he watches, and drops as he ducks. */
  private behindCover(who: number, mine: Log["events"], toStage: (t: number) => number) {
    const moves = mine.filter((e) => ["dash", "rush", "charge", "arrive", "duck", "up", "reload", "flee"].includes(e.action)), at = moves.map((e) => toStage(e.t));
    for (const a of this.aims[who]) {
      const shot = this.shotsIn(who, a), before = at.filter((t) => t <= shot + 0.01).pop(), after = at.find((t) => t > shot + 0.01);
      if (before !== undefined) a.from = Math.max(a.from, Math.min(before + 0.05, shot - EASE));
      if (after !== undefined) a.to = Math.min(a.to, Math.max(shot + 0.1, after));
    }
    moves.forEach((e, i) => {
      if (e.action === "up") this.aims[who].push({ from: at[i] + 0.05, to: at[i + 1] ?? toStage(e.t + 60) });
    });
  }

  /** When the first shot (or misfire) of this spell of aiming goes off. */
  private shotsIn(who: number, a: Span): number {
    return this.events.find((e) => e.actor === who && e.at >= a.from - 0.01 && e.at <= a.to)?.at ?? a.to - STAY;
  }

  at(who: number, time: number): GunMoment | null {
    let aim = 0;
    for (const a of this.aims[who]) aim = Math.max(aim, Math.min(ease((time - a.from) / EASE), 1 - ease((time - a.to) / EASE)));
    let sinceShot = 99;
    for (const s of this.shots[who]) if (time >= s) sinceShot = time - s;
    let busy: GunMoment["busy"] = null;
    for (const b of this.busy[who]) {
      if (time < b.from || time > b.to + EASE) continue;
      busy = { u: this.progress(b, time), weight: Math.min(ease((time - b.from) / EASE), 1 - ease((time - b.to) / EASE)), what: b.what };
    }
    return aim > 0 || busy || sinceShot < 3 ? { aim: busy ? aim * (1 - busy.weight) : aim, sinceShot, busy } : null;
  }

  /** Every noise his hands make while he loads, and when. `gun` tells which gun he holds at a moment. */
  noises(who: number, gun: (time: number) => GunParts | undefined): { at: number; what: Noise }[] {
    return this.busy[who].flatMap((b) => {
      const held = gun(b.from);
      if (!held) return [];
      const left = noisesOf(held, b.what), out: { at: number; what: Noise }[] = [];
      for (let t = b.from; t <= b.to && left.length; t += 1 / 60) {
        const u = this.progress(b, t);
        while (left.length && left[0][0] <= u) out.push({ at: t, what: left.shift()![1] });
      }
      return out;
    });
  }

  /** How far through the drill he is (0 to 1). */
  private progress(b: Busy, time: number): number {
    const part = (t: number) => (this.toFight(t) - b.t0) / b.lasts, whole = b.finished ? Math.max(0.05, part(b.to)) : 1;
    return Math.max(0, Math.min(1, part(Math.min(time, b.to)) / whole));
  }

  /** Is he loading for a good while yet? (The camera likes to watch.) */
  loading(who: number, time: number): boolean {
    return this.busy[who].some((b) => b.what === "load" && time > b.from && time < b.to - 0.9 && b.to - b.from > 2.5);
  }
}

// ── Loading drill ──────────────────────────────────────────────────────
/** Where the gun is: held across the hip, stood on its butt in front of him, or across the chest while he runs. */
type Hold = "hip" | "ground" | "high" | "ready" | "low" | "run";
/** Where the loading hand is. "top" and "home" are the ramrod drawn right out and pushed right down. */
type Reach = "grip" | "pouch" | "mouth" | "lock" | "muzzle" | "top" | "home" | "bolt" | "back" | "feed" | "belt";
type Step = [until: number, hold: Hold, hand: Reach];

/** Prime the pan, tear the cartridge, pour, ram three times, and shoulder it. */
const FLINT: Step[] = [
  [0.04, "hip", "grip"], [0.1, "hip", "pouch"], [0.16, "hip", "mouth"], [0.25, "hip", "lock"], [0.33, "ground", "lock"], [0.41, "ground", "muzzle"], [0.46, "ground", "muzzle"],
  [0.52, "ground", "top"], [0.58, "ground", "home"], [0.63, "ground", "top"], [0.68, "ground", "home"], [0.73, "ground", "top"], [0.79, "ground", "home"], [0.86, "ground", "muzzle"], [0.93, "hip", "lock"], [1, "hip", "grip"],
];
/** The same with a percussion cap: powder and ball first, cap last. */
const CAP: Step[] = [
  [0.03, "hip", "grip"], [0.13, "ground", "pouch"], [0.2, "ground", "mouth"], [0.29, "ground", "muzzle"], [0.36, "ground", "muzzle"],
  [0.43, "ground", "top"], [0.49, "ground", "home"], [0.54, "ground", "top"], [0.59, "ground", "home"], [0.64, "ground", "top"], [0.69, "ground", "home"], [0.75, "ground", "muzzle"], [0.82, "hip", "pouch"], [0.9, "hip", "lock"], [0.95, "hip", "lock"], [1, "hip", "grip"],
];
/** Clip from the belt, thumb it down, let the bolt go. */
const CLIP: Step[] = [[0.12, "high", "bolt"], [0.2, "high", "back"], [0.42, "high", "pouch"], [0.62, "high", "lock"], [0.72, "high", "lock"], [0.82, "high", "back"], [0.92, "high", "bolt"], [1, "high", "grip"]];
/** The left hand pulls the empty magazine, stows it, brings a full one from his belt and pushes it home. */
const MAGAZINE: Step[] = [[0.14, "high", "feed"], [0.32, "high", "belt"], [0.46, "high", "belt"], [0.68, "high", "feed"], [0.8, "high", "feed"], [1, "high", "grip"]];
/** When the empty one leaves the gun, when the full one is in his hand, and when it is in. */
const MAG_OUT = 0.15, MAG_NEW = 0.38, MAG_IN = 0.67;
/** Loose cartridges, pushed in one after another. */
const SHELLS: Step[] = [...[0, 1, 2, 3].flatMap((i): Step[] => [[0.06 + i * 0.22, "high", "belt"], [0.17 + i * 0.22, "high", "feed"], [0.21 + i * 0.22, "high", "feed"]]), [1, "high", "grip"]];
const PRIME: Step[] = [[0.2, "hip", "lock"], [0.35, "hip", "pouch"], [0.6, "hip", "lock"], [0.85, "hip", "lock"], [1, "hip", "grip"]];

const stepsOf = (gun: GunParts, what: "load" | "prime") => (what === "prime" ? PRIME : gun.load === "clip" ? CLIP : gun.load === "mag" ? MAGAZINE : gun.load === "shells" ? SHELLS : gun.pan ? FLINT : CAP);

/** Something in the drill that can be heard. The names are those of the sounds (src/sound). */
export type Noise = "mag-out" | "mag-in" | "slide" | "bolt-open" | "bolt-close" | "shell-in" | "ramrod" | "butt-down" | "cock";
/** How far through the drill (0 to 1) each noise comes. */
function noisesOf(gun: GunParts, what: "load" | "prime"): [number, Noise][] {
  const steps = stepsOf(gun, what);
  if (steps === MAGAZINE) return [[MAG_OUT, "mag-out"], [MAG_IN, "mag-in"], [0.84, "slide"]];
  if (steps === CLIP) return [[0.17, "bolt-open"], [0.62, "shell-in"], [0.71, "shell-in"], [0.83, "bolt-close"]];
  const out: [number, Noise][] = [];
  steps.forEach(([until, hold, hand], i) => {
    const [start, was, before] = steps[i - 1] ?? [0, hold, "grip"];
    if (hold === "ground" && was !== "ground") out.push([until, "butt-down"]);
    if (hand === "home") out.push([start, "ramrod"]);
    if (hand === "lock" && before !== "lock") out.push([until, "cock"]);
    if (hand === "feed" && before === "feed") out.push([start, "shell-in"]);
  });
  return out;
}

/** How far above the muzzle the hand is when the rod is right out, and right down. */
const ROD_OUT = 0.42;
const ROD_IN = 0.05;

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Gun positions in the fighter's own frame (his left +X, forward +Z): where the hand-hold is, and which way the muzzle points. */
const HOLDS: Record<Hold, { at: THREE.Vector3; to: THREE.Vector3; top: THREE.Vector3 }> = {
  hip: { at: V(-0.12, 1.02, 0.24), to: V(0.42, 0.3, 0.86).normalize(), top: V(-0.35, 0.9, 0) },
  high: { at: V(-0.12, 1.14, 0.27), to: V(0.3, 0.42, 0.86).normalize(), top: V(-0.3, 0.9, 0) },
  ready: { at: V(-0.13, 0.98, 0.2), to: V(0.52, 0.8, 0.24).normalize(), top: V(-0.4, 0.3, -0.85) },
  run: { at: V(-0.19, 1.0, 0.25), to: V(0.8, 0.58, 0.12).normalize(), top: V(-0.35, 0.5, 0.75) },
  low: { at: V(-0.17, 1.12, 0.17), to: V(0.62, -0.5, 0.55).normalize(), top: V(0.35, 0.8, 0.3) },
  ground: { at: V(0.13, 0.37, 0.3), to: V(-0.02, 1, 0.06).normalize(), top: V(0, 0, -1) },
};
/** Down behind cover the butt stands to his right, so the barrel clears his bent head. */
const GROUND_LOW = { at: V(-0.2, 0.37, 0.36), to: V(-0.12, 1, -0.05).normalize(), top: V(0, 0, -1) };
/** With a tree or a wall right in front of him the gun lies across his body. */
const ACROSS = V(0.86, 0.4, 0.25).normalize();
/** How much lower everything is when he is right down. */
const SUNK = 0.5;
/** Where a hold is when he crouches by `crouch` and is tucked in behind something by `tuck` (both 0 to 1). */
function held(h: Hold, root: THREE.Matrix4, crouch: number, tuck: number): THREE.Matrix4 {
  const { at, to, top } = HOLDS[h], ground = h === "ground";
  const p = ground ? at.clone().lerp(GROUND_LOW.at, crouch) : at.clone().setY(at.y - SUNK * crouch), d = ground ? to.clone().lerp(GROUND_LOW.to, crouch).normalize() : h === "ready" || h === "run" ? to.clone() : to.clone().lerp(ACROSS, tuck).normalize();
  return pointing(p.applyMatrix4(root), d.transformDirection(root), top.clone().transformDirection(root));
}

export interface GunPlacing {
  /** The gun's place in the world. */
  gun: THREE.Matrix4;
  /** Where the right hand is and how its handle runs, when it is not on the grip. */
  hand: { at: THREE.Vector3; axis: THREE.Vector3 } | null;
  /** How far up the gun the left hand holds. */
  left: number;
  /** The hand that loads is the left one: the right keeps its grip. */
  byLeft: boolean;
}

/** A gun pointing along `to` with its sights towards `top`, its hand-hold at `at`. */
export function pointing(at: THREE.Vector3, to: THREE.Vector3, top: THREE.Vector3): THREE.Matrix4 {
  const y = to.clone().normalize(), z = top.clone().addScaledVector(y, -top.dot(y)).normalize().negate();
  return new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(at);
}
export function between(a: THREE.Matrix4, b: THREE.Matrix4, k: number): THREE.Matrix4 {
  const [p, q, s, p2, q2, s2] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  a.decompose(p, q, s);
  b.decompose(p2, q2, s2);
  return new THREE.Matrix4().compose(p.lerp(p2, k), q.slerp(q2, k), s.set(1, 1, 1));
}

/** The gun held ready across the body, muzzle up, when there is nobody to shoot yet. */
export const ready = (root: THREE.Matrix4, gun: GunParts, crouch = 0, tuck = 0, running = 0) => {
  // (A short gun with a pistol grip is carried muzzle down, so it doesn't stand in front of his face.)
  const still = held(gun.foregrip || (gun.fore ?? 0) < -0.04 ? "low" : "ready", root, crouch, tuck);
  return running > 0 ? between(still, held("run", root, 0, 0), running) : still;
};

/** Work out one instant of the drill. `root` is the fighter's place in the world, `head` and `hips` his. */
export function drill(gun: GunParts, busy: NonNullable<GunMoment["busy"]>, root: THREE.Matrix4, head: THREE.Vector3, hips: THREE.Vector3, crouch = 0, tuck = 0): GunPlacing {
  const steps = stepsOf(gun, busy.what);
  // With a lever or a loading gate on the right side the right hand loads; otherwise the left does.
  const byLeft = steps === MAGAZINE || (steps === SHELLS && !gun.lever);
  let i = 0;
  while (i < steps.length - 1 && steps[i][0] < busy.u) i++;
  const [end, hold, hand] = steps[i], [start, hold0, hand0] = i ? steps[i - 1] : ([0, steps[0][1], "grip"] as Step);
  // Hands move quickly and then pause, rather than drifting.
  const k = ease(((busy.u - start) / (end - start)) * 1.25);
  const place = (h: Hold) => held(h, root, crouch, tuck), rodOut = ROD_OUT - 0.24 * crouch; // (he can't reach as high from down there)
  const m = hold === hold0 ? place(hold) : between(place(hold0), place(hold), k);
  const along = V(0, 1, 0).transformDirection(m), up = V(0, 0, -1).transformDirection(m);
  const onGun = (p: THREE.Vector3) => p.clone().applyMatrix4(m), local = (x: number, y: number, z: number) => V(x, y, z).transformDirection(root).multiplyScalar(Math.hypot(x, y, z));
  const where = (r: Reach): THREE.Vector3 => {
    switch (r) {
      case "grip": return byLeft && gun.butt ? onGun(V(0, FORE, gun.fore ?? 0)) : byLeft ? head.clone().add(local(0.2, -0.42, 0.24)) : onGun(V(0, 0, 0));
      case "belt": return hips.clone().add(byLeft ? local(0.2, 0.03, 0.12) : local(-0.2, 0.03, 0.05));
      case "feed": return onGun(gun.feed ?? gun.lock);
      case "pouch": return hips.clone().add(local(gun.load === "clip" ? -0.13 : -0.2, 0.04, gun.load === "clip" ? 0.17 : 0.03));
      case "mouth": return head.clone().add(local(-0.06, -0.035, 0.135));
      case "lock": return onGun(gun.lock).addScaledVector(up, 0.03);
      case "bolt": return onGun(gun.lock).add(local(-0.035, 0, 0));
      case "back": return onGun(gun.lock).add(local(-0.035, 0, 0)).addScaledVector(along, -0.085);
      case "muzzle": return onGun(gun.muzzle).addScaledVector(along, 0.03);
      case "top": return onGun(gun.muzzle).addScaledVector(along, rodOut);
      case "home": return onGun(gun.muzzle).addScaledVector(along, ROD_IN);
    }
  };
  const at = where(hand0).lerp(where(hand), k), axisOf = (r: Reach) => (r === "top" || r === "home" || r === "muzzle" ? along.clone() : r === "grip" ? V(0, 0.86, -0.5).transformDirection(m) : local(0.55, 0.8, 0.2).normalize());
  // The rod: in his hand while he rams, otherwise in its pipes.
  const ramming = [hand0, hand].some((r) => r === "top" || r === "home");
  if (gun.rod && gun.stowed) {
    gun.rod.visible = ramming;
    gun.stowed.visible = !ramming;
    gun.rod.position.y = gun.muzzle.y + Math.max(0.01, at.clone().sub(onGun(gun.muzzle)).dot(along)) + 0.05;
  }
  if (gun.mag) {
    // The magazine goes with the hand while it is out of the gun.
    const rest = (gun.mag.userData.rest ??= gun.mag.position.clone()) as THREE.Vector3, out = busy.what === "load" && busy.u > MAG_OUT && busy.u < MAG_IN;
    gun.mag.position.copy(rest);
    gun.mag.visible = !(out && busy.u > 0.33 && busy.u < MAG_NEW);
    if (out) gun.mag.position.add(at.clone().applyMatrix4(m.clone().invert()).sub(gun.feed ?? gun.lock));
  }
  if (gun.breech) gun.breech.rotation.x = busy.u > 0.16 && busy.u < 0.8 ? -1.5 : 0;
  if (gun.bolt) gun.bolt.position.y = busy.u > 0.16 && busy.u < 0.86 ? -0.075 : 0;
  const l = hold === hold0 ? LEFT[hold] : LEFT[hold0] + (LEFT[hold] - LEFT[hold0]) * k;
  return { gun: m, hand: hand === "grip" && hand0 === "grip" ? null : { at, axis: axisOf(hand0).lerp(axisOf(hand), k).normalize() }, left: gun.load === "clip" ? Math.min(l, 0.32) : gun.butt && gun.load !== "ram" ? FORE : l, byLeft };
}
const LEFT: Record<Hold, number> = { hip: 0.34, high: 0.32, ready: 0.36, low: 0.3, run: 0.36, ground: 0.72 };
/** Where the left hand holds a gun with a magazine while it isn't loading. */
const FORE = 0.3;

/** Something that works by itself or in a flick: 0 to 1 and back in the first moments after a shot. */
export const recoilStroke = (since: number) => (since < 0 || since > 0.08 ? 0 : Math.sin((since / 0.08) * Math.PI));
/** Throwing a lever or working a pump: out and back, quicker than a bolt. */
export function quickStroke(since: number): number {
  const t = (since - 0.32) / 0.55;
  return t <= 0 || t >= 1 ? 0 : t < 0.5 ? ease(t / 0.42) : 1 - ease((t - 0.52) / 0.44);
}

/** Working a bolt after a shot: 0 to 1 along lift, back, forward, down. Returns the hand and how far back the bolt is. */
export function boltStroke(since: number): { hand: number; back: number } {
  const t = (since - 0.45) / 0.95;
  if (t <= 0 || t >= 1) return { hand: 0, back: 0 };
  return { hand: Math.min(ease(t / 0.22), 1 - ease((t - 0.8) / 0.2)), back: t < 0.55 ? ease((t - 0.22) / 0.22) : 1 - ease((t - 0.56) / 0.2) };
}
