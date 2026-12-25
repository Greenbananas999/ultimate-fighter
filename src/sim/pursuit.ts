/**
 * Troops who get out of hand. Men who have just broken an enemy want to chase him, and an undefended camp is
 * hard to ride past. Steady troops resist it better. Numbers in balance.ts under OUT OF HAND.
 */
import type { Army } from "../data/schemas";
import * as B from "./balance";
import { active, dist, isRanged, type BattleEvent, type Reg, type Side } from "./battle";
import { marchTo } from "./march";
import type { Rng } from "./rng";
import type { Supply } from "./supply";

export interface Wild { kind: "chase" | "loot"; until: number; prey: number }
type Log = (t: number, side: Side, kind: BattleEvent["kind"], text: string) => unknown;

export class Pursuit {
  readonly looted: [boolean, boolean] = [false, false];
  constructor(private armies: Army[], private regs: Reg[], private supply: Supply, private rng: Rng, private log: Log) {}

  /** `broken` has just run. Does the regiment that broke it lose its head? */
  tempt(r: Reg, broken: Reg, t: number) {
    if (r.wild || r.away || isRanged(r) || !active(r)) return;
    const horse = r.data.type === "cavalry";
    const chance = (horse ? B.CHASE_HORSE : B.CHASE_FOOT) * (r.combat.aggression / 50) * (1.3 - r.form.cohesion / 100) * (1.3 - (0.6 * this.armies[r.info.side].general.leadership) / 100);
    if (this.rng() > chance) return;
    r.wild = { kind: "chase", until: t + (horse ? B.CHASE_LASTS_HORSE : B.CHASE_LASTS_FOOT), prey: broken.i };
    this.log(t, r.info.side, "chase", `${r.info.name} break ranks to chase ${broken.info.name}!`);
  }

  /** One step of chasing or looting. `tooDeep`: well past the front line, where wiser heads call them back. False once they have come to their senses. */
  run(r: Reg, t: number, dt: number, tooDeep: boolean): boolean {
    const w = r.wild!, foeSide: Side = r.info.side ? 0 : 1, camp = this.supply.camp(foeSide);
    const toCamp = Math.hypot(camp.x - r.x, camp.z - r.z);
    // Real danger brings men to their senses.
    const threat = this.regs.some((f) => f.info.side === foeSide && active(f) && f.i !== w.prey && dist(r, f) < B.SOBER_DISTANCE + (r.info.depth + f.info.depth) / 2 && f.state !== "rallying" && !f.away);
    if (threat) return this.stop(r);
    if (w.kind === "loot") {
      if (toCamp > B.CAMP_SIZE) {
        r.state = "charging";
        marchTo(r, camp.x, camp.z, dt, B.CHARGE_SPEED);
        return t < w.until + 120 || this.stop(r);
      }
      if (r.state !== "looting") {
        r.state = "looting";
        w.until = t + B.LOOT_SECONDS;
        if (!this.looted[foeSide]) {
          this.looted[foeSide] = true;
          this.supply.lose(foeSide);
          for (const f of this.regs) if (f.info.side === foeSide && active(f)) f.morale -= B.CAMP_LOST_MORALE;
          this.log(t, r.info.side, "loot", `${r.info.name} plunder ${this.armies[foeSide].general.name}'s camp!`);
        }
      }
      return t < w.until || this.stop(r);
    }
    const prey = this.regs[w.prey];
    // The camp lies open ahead: greed takes over.
    if (!this.looted[foeSide] && toCamp < B.CAMP_TEMPTS && this.rng() < B.LOOT_CHANCE * (1.3 - r.form.cohesion / 100) * dt) {
      r.wild = { kind: "loot", until: t + 60, prey: w.prey };
      return true;
    }
    if (t > w.until || tooDeep || prey.state !== "routing") return this.stop(r);
    r.state = "charging";
    r.target = prey.i;
    marchTo(r, prey.x, prey.z, dt, B.CHARGE_SPEED);
    return true;
  }
  private stop(r: Reg) {
    r.wild = null;
    r.disorder = Math.max(r.disorder, B.CHASE_DISORDER);
    r.state = "idle";
    return false;
  }
}
