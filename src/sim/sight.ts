/**
 * Who can see whom. Hills, woods, fog, smoke and failing light hide troops, so regiments fight the enemies
 * they know about and generals learn the rest from reports. All numbers live in balance.ts under LINE OF SIGHT.
 */
import * as B from "./balance";
import { active, dist, type Reg } from "./battle";
import { groundAt, heightAt, type Field } from "./field";

export interface Report { x: number; z: number; /** When he was last seen. */ t: number; /** When this unbroken sighting began, or -1 when out of sight. */ since: number }

export class Sight {
  private n: number;
  private sees: Uint8Array;
  private knows: Uint8Array;
  private hills: boolean;
  private next = 0;
  /** Latest news of each regiment, as known to the enemy army. */
  readonly reports: Report[];

  constructor(private regs: Reg[], private field: Field) {
    this.n = regs.length;
    this.sees = new Uint8Array(this.n * this.n);
    this.knows = new Uint8Array(this.n * this.n);
    this.hills = !!field.relief || field.features.some((f) => f.kind !== "wall"); // open flat ground hides nobody
    // Scouts have found the enemy camp, so both sides know roughly where the other formed up.
    this.reports = regs.map((r) => ({ x: r.x, z: r.z, t: 0, since: -1 }));
  }

  update(t: number, range: number) {
    if (t < this.next) return;
    this.next = t + B.LOOK_EVERY;
    const { regs, n } = this;
    this.sees.fill(0);
    this.knows.fill(0);
    const up = regs.filter((r) => r.state !== "destroyed" && r.state !== "fled" && r.state !== "withdrawn");
    for (const a of up) for (const b of up) if (a.info.side !== b.info.side && a.state !== "routing" && this.canSee(a, b, range, t)) this.sees[a.i * n + b.i] = 1;
    // Word passes quickly between neighbours.
    for (const a of up) for (const o of up) {
      if (a.info.side !== o.info.side || (a !== o && dist(a, o) > B.WORD_PASSES)) continue;
      for (const b of up) if (this.sees[o.i * n + b.i]) this.knows[a.i * n + b.i] = 1;
    }
    for (const b of up) {
      const rep = this.reports[b.i];
      if (up.some((a) => this.sees[a.i * n + b.i])) {
        if (rep.since < 0) rep.since = t;
        rep.x = b.x;
        rep.z = b.z;
        rep.t = t;
      } else rep.since = -1;
    }
  }

  /** Does this regiment know where that enemy is? */
  known(r: Reg, foe: Reg): boolean {
    return this.knows[r.i * this.n + foe.i] === 1 || dist(r, foe) < B.ALWAYS_SEEN;
  }
  /** Did this regiment see that enemy coming, or did he appear out of nowhere? */
  knewOf(r: Reg, foe: Reg, t: number): boolean {
    const rep = this.reports[foe.i];
    return this.knows[r.i * this.n + foe.i] === 1 && rep.since >= 0 && t - rep.since > B.SURPRISE_SECONDS;
  }
  /** Has word of this enemy had time to reach the other army's general? */
  reported(foe: Reg, t: number): boolean {
    const r = this.reports[foe.i];
    return r.since >= 0 && t - r.since >= B.REPORT_SECONDS;
  }
  /** Where to look for the enemy when none is in sight. */
  lastPlace(r: Reg, foes: Reg[]): Report | null {
    const d = (p: Report) => Math.hypot(p.x - r.x, p.z - r.z);
    return foes.filter(active).map((f) => this.reports[f.i]).filter((p) => d(p) > 30).sort((p, q) => d(p) - d(q))[0] ?? null;
  }

  private canSee(a: Reg, b: Reg, range: number, t: number): boolean {
    const d = dist(a, b) - (a.info.depth + b.info.depth) / 2;
    // Gun smoke blinds the men behind it, but the flashes give them away.
    const far = range * (1 - B.SMOKE_HIDES * a.smoke);
    const loud = b.volleys > 0 && b.flashUntil > t;
    if (d > (loud ? Math.max(far, B.FLASH_SEEN) : far)) return false;
    if (d < B.ALWAYS_SEEN) return true;
    if (groundAt(this.field, b.x, b.z) === "wood" && !loud && b.state !== "engaged" && d > B.WOOD_HIDES) return false;
    return !this.hills || clearView(this.field, a, b);
  }
}

/** Can someone at one point see someone at another, or is there higher ground in between? */
export function clearView(field: Field, a: { x: number; z: number }, b: { x: number; z: number }): boolean {
  const ha = heightAt(field, a.x, a.z) + B.EYE_HEIGHT, hb = heightAt(field, b.x, b.z) + B.EYE_HEIGHT;
  for (let k = 1; k < 8; k++) {
    const u = k / 8;
    if (heightAt(field, a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u) > ha + (hb - ha) * u) return false;
  }
  return true;
}
