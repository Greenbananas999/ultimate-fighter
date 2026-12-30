/**
 * What flies about in a fight: arrows, javelins and bullets, sparks, blood, dust, splinters and muzzle flashes.
 * Shared by the duel and the squad duel. Decoration only.
 */
import * as THREE from "three";
import type { Piece } from "../sim/cover/ground";
import type { Particles } from "./battleFx";
import { bulkOf, surface } from "./coverShapes";
import type { Arena } from "./duelArena";
import type { Beat, Script } from "./duelChoreo";
import type { Contacts } from "./duelContact";
import type { Fighter } from "./duelFighter";
import { buildBullet } from "./duelGuns";
import { BURST_GAP } from "./duelGunplay";
import { isStopped } from "./duelPose";
import type { GunSmoke } from "./duelSmoke";
import { buildMissile } from "./duelWeapons";
import { joinHard } from "./squad/lighter";

export class Effects {
  /** The camera shakes, and a number pops up. */
  shake: (amount: number) => void = () => {};
  popup: (at: THREE.Vector3, text: string, crit: boolean) => void = () => {};
  /** Where bullets strike the cover or a wall, and whether it is wood. */
  private struck = new Map<Beat, { at: THREE.Vector3; wood: boolean }>();
  private missiles = new Map<Beat, THREE.Group>();
  private followUps: Beat[] = [];
  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();

  constructor(scene: THREE.Scene, private arena: Arena, private fighters: Fighter[], private chests: THREE.Vector3[], private choreo: Script, private contacts: Contacts, private particles: Particles, private smoke: GunSmoke, private rand: () => number, private cover: Piece[]) {
    // One of each kind is made, and the rest are copies of it that share its shape.
    const made = new Map<string, THREE.Group>(), another = (name: string, make: () => THREE.Group) => {
      if (!made.has(name)) made.set(name, joinHard(make()));
      return made.get(name)!.clone();
    };
    for (const beat of choreo.beats) {
      if (!beat.ranged) continue;
      const thrown = choreo.weaponAt(beat.actor, beat.release), m = beat.shot ? another("bullet", buildBullet) : another(`${beat.kind} ${thrown}`, () => buildMissile(beat.kind, thrown));
      m.visible = false;
      scene.add(m);
      this.missiles.set(beat, m);
      // The rest of a burst: each bullet flies by itself, the ones that hit first.
      for (let i = 1; i < beat.rounds; i++) {
        const late = i * BURST_GAP, next: Beat = { ...beat, release: beat.release + late, impact: beat.impact + late, hit: i < beat.hits, pick: beat.pick + i * 3 }, bullet = another("bullet", buildBullet);
        bullet.visible = false;
        scene.add(bullet);
        this.missiles.set(next, bullet);
        this.followUps.push(next);
      }
    }
  }

  reset() {
    for (const m of this.missiles.values()) m.userData.from = undefined;
  }

  /** Everything that happens once, as the clock passes each blow, and whatever is in the air. `last` is the time of the last picture. */
  update(time: number, last: number) {
    for (const b of this.choreo.beats) {
      if (b.impact > last && b.impact <= time) this.onImpact(b);
      this.flyMissile(b, time, last);
    }
    for (const b of this.followUps) this.flyMissile(b, time, last);
    for (const f of this.fighters) for (const t of f.fallen && time > f.fallen.from ? f.fallen.thuds : []) {
      if (t.at <= last || t.at > time) continue;
      this.puffAt(t, Math.round(3 + 13 * t.hard)); // a knee, his back, his sword hits the ground
      if (t.hard > 0.4) this.shake(0.45 * t.hard);
    }
    for (const g of this.choreo.guns?.events ?? []) {
      if (g.at <= last || g.at > time) continue;
      const from = this.fighters[g.actor].muzzle();
      if (!from) continue;
      if (g.what === "misfire") {
        this.smoke.panFlash(time, from.pan ?? from.at);
        this.popup(from.at.clone().setY(from.at.y + 0.5), "MISFIRE", false);
      } else {
        this.smoke.shot(time, from.at, from.dir, from.smoke, from.pan, from.quiet);
        this.shake((this.fighters[g.actor].weapon.gun!.butt ? 0.5 : 0.35) * (g.follow || from.quiet ? 0.4 : 1));
      }
    }
  }

  /** Sparks, blood, dust, camera shake and the damage number for one landed (or stopped) blow. */
  private onImpact(b: Beat) {
    const foe = b.target;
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
      const n = b.kind === "fists" ? (b.crit || b.kill ? 5 : 2) : b.crit || b.kill ? 16 : 9;
      for (let i = 0; i < n; i++) {
        const sp = 0.6 + rand() * 1.6;
        p.spawn(at.x, at.y + (rand() - 0.3) * 0.3, at.z, (dx / d) * sp + (rand() - 0.5) * 1.2, rand() * 1.2 - 0.3, (dz / d) * sp + (rand() - 0.5) * 1.2, 0.16 + rand() * 0.2, 0.04, 0.02, 0.42, 0.02, 0.02, 0.85);
      }
      this.shake(b.kill ? 1 : b.crit ? 0.8 : 0.4);
      this.popup(at.clone().setY(at.y + 0.9), `-${b.damage}${b.crit ? " CRIT" : ""}`, b.crit);
    } else if (stopped) {
      // Steel on steel (or on a shield): a burst of sparks right where they met.
      const sx = touched || b.ranged ? at.x : at.x - (dx / d) * 0.45, sz = touched || b.ranged ? at.z : at.z - (dz / d) * 0.45;
      for (let i = 0; i < (b.kind === "fists" ? 0 : 14); i++) p.spawn(sx, at.y + (touched ? 0 : 0.1), sz, (rand() - 0.5) * 6, rand() * 4, (rand() - 0.5) * 6, 0.12 + rand() * 0.2, 0.06, 0, 1, 0.85, 0.5, 1);
      this.shake(0.25);
    }
    if (!b.ranged) this.puffAt({ x: at.x, z: at.z }, 3);
  }

  puffAt(s: { x: number; z: number }, n: number) {
    for (let i = 0; i < n; i++) this.particles.dust(s.x + (this.rand() - 0.5) * 0.8, 0, s.z + (this.rand() - 0.5) * 0.8, 0.14, this.rand, this.arena.place.dust);
  }

  /** Arrows and javelins: fly in an arc from the hand; a miss carries on and sticks in the ground. */
  private flyMissile(b: Beat, time: number, last: number) {
    const m = this.missiles.get(b);
    if (!m) return;
    if (time < b.release) {
      m.visible = false;
      return;
    }
    const foe = b.target;
    const flight = b.impact - b.release;
    const from = m.userData.from as THREE.Vector3 | undefined;
    if (!from && b.piece !== undefined && b.shot) {
      const muzzle = this.fighters[b.actor].muzzle()?.at ?? this.chests[b.actor], p = this.arena.solid ? this.onWall(b, muzzle) : this.onCover(b, muzzle);
      if (p) this.struck.set(b, { at: p, wood: this.cover[b.piece].stuff === "wood" });
    }
    if (!from || time - b.release < 0.05) {
      // Remember where it left the hand and where it is going.
      // (A thrown weapon goes on from the very place his hand let go of it. Just after that the hand is somewhere else.)
      const thrown = b.clip === "throw" && time - b.release < 0.05 ? (from ?? this.fighters[b.actor].hand(new THREE.Vector3())) : null;
      m.userData.from = thrown ?? ((b.shot && this.fighters[b.actor].muzzle()?.at) || this.chests[b.actor].clone().setY(this.chests[b.actor].y + 0.25));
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
    if (b.shot && time >= b.release + full && last < b.release + full) {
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
    const p = this.cover[b.piece!], foe = this.chests[b.target];
    if (!p) return null;
    const bulk = bulkOf(p, this.arena.place.id), dx = from.x - p.x, dz = from.z - p.z, d = Math.hypot(dx, dz) || 1, near = surface(bulk, dx, dz);
    // Somewhere on the side that faces the gun, near whatever shows of the man behind it.
    const wide = Math.max(-1, Math.min(1, ((foe.x - p.x) * -dz + (foe.z - p.z) * dx) / d / surface(bulk, -dz, dx))) * 0.5 + ((b.pick % 7) - 3) * 0.1, w = wide * surface(bulk, -dz, dx) * 0.8;
    const high = p.tall ? 1.05 + (b.pick % 5) * 0.16 : bulk.high * (0.5 + (b.pick % 5) * 0.11);
    return new THREE.Vector3(p.x + (dx / d) * near * (1 - 0.3 * wide * wide) - (dz / d) * w, high, p.z + (dz / d) * near * (1 - 0.3 * wide * wide) + (dx / d) * w);
  }

  /** The same in a town: the wall next to the window, doorway or corner that he fires at (null if he shoots clean through the opening). */
  private onWall(b: Beat, from: THREE.Vector3): THREE.Vector3 | null {
    const p = this.cover[b.piece!], foe = this.chests[b.target], to = new THREE.Vector3(), d = Math.hypot(p.x - from.x, p.z - from.z) || 1;
    for (let i = 0; i < 6; i++) {
      // A little to the side, or low, and more so each time, until there is something in the way close to him.
      const side = ((b.pick + i) % 2 ? 1 : -1) * (0.25 + i * 0.16), high = p.tall ? 1.1 + ((b.pick + i) % 5) * 0.16 : 0.45 + ((b.pick + i) % 5) * 0.11;
      to.set(foe.x + ((p.z - from.z) / d) * side, high, foe.z - ((p.x - from.x) / d) * side);
      const u = this.arena.solid!.between(from, to, true);
      if (u < 1 && (1 - u) * d < 3) return to.lerpVectors(from, to, u);
    }
    return null;
  }
}
