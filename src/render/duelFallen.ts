/** Plays back a fall that has been worked out (see duelRagdoll): the body, and the weapon and shield that drop beside it. */
import * as THREE from "three";
import type { Figure } from "./duelFigure";
import type { Dropped } from "./duelDropped";
import { FILM, JOINTS, type Ragdoll } from "./duelRagdoll";

/** Seconds over which small differences between the rehearsal and the real thing are smoothed away. */
const BLEND = 0.15;

export class FallenMan {
  /** True while he is falling or down, and what he held is on the ground. */
  lying = false;
  private bones: THREE.Object3D[];
  /** How far off the rehearsal he was when the fall began. */
  private off: THREE.Quaternion[] = [];
  private offHips = new THREE.Vector3();
  private held: { object: THREE.Object3D; parent: THREE.Object3D; at: THREE.Vector3; turn: THREE.Quaternion }[] = [];
  private q = new THREE.Quaternion();

  /** `from` = when the fall begins (replay clock); `root` = where the figure stands then; `weapon` = what he had in hand. */
  constructor(private fig: Figure, readonly from: number, private root: { at: THREE.Vector3; turn: number }, readonly body: Ragdoll, private dropped: Dropped[], readonly weapon: string, readonly unarmed: boolean) {
    this.bones = JOINTS.map((n) => ({ hips: fig.hips, spine: fig.spine, chest: fig.chest, neck: fig.neck, head: fig.head, upperL: fig.armL.upper, foreL: fig.armL.lower, upperR: fig.armR.upper, foreR: fig.armR.lower, thighL: fig.legL.upper, shinL: fig.legL.lower, footL: fig.legL.end, thighR: fig.legR.upper, shinR: fig.legR.lower, footR: fig.legR.end })[n]);
  }

  /** When his body has come down (replay clock). */
  get down() {
    return this.from + this.body.down;
  }
  /** Everything that strikes the ground: when (replay clock), where, how hard (0 to 1), and what it is. */
  get thuds(): { at: number; x: number; z: number; hard: number; what: "body" | "weapon" | "shield" }[] {
    return [
      ...this.body.thuds.map((t) => ({ at: this.from + t.at, x: t.x, z: t.z, hard: Math.min(1, t.speed / 4), what: "body" as const })),
      ...this.dropped.map((d, i) => ({ at: this.from + d.lands, ...d.spot, hard: 0.15, what: (i || this.unarmed) && !d.object.userData.weapon ? ("shield" as const) : ("weapon" as const) })),
    ];
  }
  /** The middle of his body on the ground. */
  spot(time: number): { x: number; z: number } {
    const f = Math.max(0, Math.min(this.body.balls.length - 1.001, (time - this.from) * FILM)), k = Math.floor(f), u = f - k, mid = (c: number) => {
      const at = (n: number) => (this.body.balls[n][c] + this.body.balls[n][3 + c]) / 2;
      return at(k) + (at(k + 1) - at(k)) * u;
    };
    return { x: mid(0), z: mid(2) };
  }

  show(time: number) {
    const { fig } = this, film = this.body.film, f = Math.max(0, Math.min(film.length - 1.001, (time - this.from) * FILM)), k = Math.floor(f), u = f - k, a = film[k], b = film[k + 1];
    fig.root.position.copy(this.root.at);
    fig.root.rotation.y = this.root.turn;
    if (!this.lying) {
      const near = time - this.from < BLEND;
      this.off = this.bones.map((bone, i) => (near ? film[0].turns[i].clone().invert().multiply(bone.quaternion) : new THREE.Quaternion()));
      this.offHips.copy(near ? fig.hips.position : film[0].hips).sub(film[0].hips);
      this.letGo();
      this.lying = true;
    }
    const left = 1 - THREE.MathUtils.smoothstep(time - this.from, 0, BLEND);
    this.bones.forEach((bone, i) => {
      bone.quaternion.slerpQuaternions(a.turns[i], b.turns[i], u);
      if (left > 0) bone.quaternion.multiply(this.q.identity().slerp(this.off[i], left));
    });
    fig.hips.position.lerpVectors(a.hips, b.hips, u).addScaledVector(this.offHips, left);
    fig.openHands(1 - left);
    for (const d of this.dropped) {
      const g = Math.max(0, Math.min(d.film.length - 1.001, (time - this.from) * FILM)), n = Math.floor(g), p = d.film[n], q = d.film[n + 1];
      d.object.position.lerpVectors(p.at, q.at, g - n).sub(this.root.at).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -this.root.turn);
      d.object.quaternion.slerpQuaternions(p.turn, q.turn, g - n).premultiply(this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -this.root.turn));
    }
    fig.root.updateMatrixWorld(true);
  }

  private letGo() {
    this.held = this.dropped.map(({ object }) => ({ object, parent: object.parent!, at: object.position.clone(), turn: object.quaternion.clone() }));
    for (const { object } of this.held) this.fig.root.add(object);
  }
  /** Back into his hands (the replay has been wound back). */
  pickUp() {
    if (!this.lying) return;
    this.lying = false;
    for (const h of this.held) {
      h.parent.add(h.object);
      h.object.position.copy(h.at);
      h.object.quaternion.copy(h.turn);
    }
  }
}
