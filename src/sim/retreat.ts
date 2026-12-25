/**
 * Knowing when to stop. Each general keeps weighing the battle, and pulls his army out in good order when it is
 * being lost, or when both sides are worn out and nothing is moving. Numbers in balance.ts under BREAKING OFF.
 */
import type { Army } from "../data/schemas";
import * as B from "./balance";
import { active, dist, type BattleEvent, type Reg, type Side } from "./battle";
import { isFoot, marchTo } from "./march";
import type { BattlePlan } from "./plan";
import { between, type Rng } from "./rng";

type Log = (t: number, side: Side, kind: BattleEvent["kind"], text: string) => unknown;

/** Fighting strength as a general would judge it: men, their quality, their spirits and how tired they look. */
const power = (rs: Reg[]) => rs.reduce((s, r) => s + r.alive * (r.data.attack + r.data.defense) * (0.4 + 0.6 * Math.min(1, r.morale / 70)) * (1 - B.TIRED_COST * r.tired), 0);

export class Resolve {
  readonly leaving: [boolean, boolean] = [false, false];
  /** Did he leave because he was losing (rather than because nobody was winning)? */
  readonly beaten: [boolean, boolean] = [false, false];
  readonly since: [number, number] = [Infinity, Infinity];
  private doubts: [number, number] = [0, 0];
  private next = B.WEIGH_EVERY;
  /** Each army's strength when it formed up. A general who chose to fight two to one doesn't lose heart because it is still two to one. */
  private full: [number, number] = [1, 1];
  private joined = -1;
  /** Since when the retreating army has been out of reach, or -1. */
  private clearSince = -1;

  constructor(private armies: Army[], private plans: (BattlePlan | undefined)[], private regs: Reg[], private rng: Rng, private log: Log) {
    this.full = [0, 1].map((s) => power(regs.filter((r) => r.info.side === s))) as [number, number];
  }

  update(t: number) {
    if (this.joined < 0 && this.regs.some((r) => r.alive < r.info.start * 0.98)) this.joined = t;
    if (t < this.next) return;
    this.next = t + B.WEIGH_EVERY;
    if (this.joined < 0) return;
    for (const s of [0, 1] as Side[]) {
      if (this.leaving[s]) continue;
      const own = this.regs.filter((r) => r.info.side === s), foes = this.regs.filter((r) => r.info.side !== s);
      const gone = (rs: Reg[]) => 1 - rs.reduce((n, r) => n + r.alive, 0) / rs.reduce((n, r) => n + r.info.start, 0);
      const lost = gone(own), trading = lost < gone(foes) * B.TRADING_WELL;
      const up = own.filter(active), fog = B.MISJUDGE * (1.2 - this.armies[s].general.tactics / 100);
      const mine = power(up), theirs = power(foes.filter(active)) * between(this.rng, 1 - fog, 1 + fog);
      // He weighs up two things and trusts the better one: who is stronger now, and who has lost more of what he came with.
      const left = mine / this.full[s], leftHim = theirs / this.full[s ? 0 : 1];
      const odds = Math.max(mine / Math.max(1, mine + theirs), left / Math.max(0.01, left + leftHim));
      const stand = B.STAND[this.plans[s]?.stand ?? this.armies[s].general.style?.stand ?? "normal"];
      const men = up.reduce((n, r) => n + r.alive, 0), spent = up.reduce((n, r) => n + r.tired * r.alive, 0) / Math.max(1, men);
      const losing = lost > stand.losses && odds < stand.odds + (lost - stand.losses) * B.LOSSES_WEIGH;
      // Nobody walks away from a fight in which the enemy is bleeding far faster.
      const breaking = foes.some((f) => f.brokeAt >= 0 && t - f.brokeAt < B.GETTING_SOMEWHERE && f.data.type !== "archer" && f.data.type !== "skirmisher");
      const stuck = !trading && !breaking && t - this.joined > B.STALEMATE_SECONDS && lost > stand.losses * 0.75 && spent > B.SPENT && odds < B.STUCK_ODDS && !this.leaving[s ? 0 : 1];
      this.doubts[s] = losing || stuck ? this.doubts[s] + 1 : 0;
      if (this.doubts[s] < B.DOUBTS) continue;
      this.leaving[s] = true;
      this.beaten[s] = losing;
      this.since[s] = t;
      for (const r of up) r.away = true;
      this.log(t, s, "retreat", `${this.armies[s].general.name} ${losing ? "sees the day is lost and pulls his army back" : "calls off the attack. Both armies are worn out"}.`);
    }
  }

  /** Has the retreating army got away? */
  gotAway(t: number): boolean {
    const s = this.leaving[0] ? 0 : 1;
    if (!this.leaving[s]) return false;
    const own = this.regs.filter((r) => r.info.side === s && active(r)), foes = this.regs.filter((r) => r.info.side !== s && active(r));
    const clear = own.every((r) => r.state !== "engaged" && foes.every((f) => dist(r, f) > B.CLEAR_AWAY));
    this.clearSince = clear ? (this.clearSince < 0 ? t : this.clearSince) : -1;
    // A last regiment or two cut off from the rest doesn't keep the battle going.
    if (t - this.since[s] > B.RETREAT_LASTS) return true;
    return clear && t - this.clearSince > B.CLEAR_SECONDS;
  }

  /** The men already in the fight act as the rear guard: they hold until the rest are on their way. */
  maySlip(r: Reg, t: number, phase: number) {
    return t - this.since[r.info.side] > B.REAR_GUARD_SECONDS && (phase === 2 || !isFoot(r));
  }
  /** March for the rear. Off the edge of the field, they are safe. */
  march(r: Reg, dt: number) {
    r.state = "withdrawing";
    const back = r.info.side === 0 ? -1 : 1;
    marchTo(r, r.x, back * (B.FIELD_HALF_DEPTH + 60), dt, B.RETREAT_PACE);
    if (Math.abs(r.z) > B.FIELD_HALF_DEPTH) r.state = "withdrawn";
  }
}
