/**
 * Camps and ammunition. Every army has a camp behind it with spare arrows and cartridges. A regiment running low sends back
 * for more, and the wagons take time to come up. Lose the camp and there is no more. Numbers in balance.ts under SUPPLY.
 */
import * as B from "./balance";
import { active, type BattleEvent, type Reg, type Side } from "./battle";

type Log = (t: number, side: Side, kind: BattleEvent["kind"], text: string) => unknown;
const full = (r: Reg) => r.data.ranged?.ammo ?? 0;
/** Share of a full load still in the pouches (1 for troops who don't shoot). */
export const ammoLeft = (r: Reg) => (full(r) ? r.ammo / full(r) : 1);
/** Men nearly out make every shot last. */
export const saving = (r: Reg) => (full(r) && ammoLeft(r) < B.AMMO_LOW ? B.SAVING_SHOTS : 1);

export class Supply {
  /** Loads left in each camp, counted in regiments' full loads. */
  private stock: [number, number];
  private told = new Set<number>();
  constructor(private regs: Reg[], private log: Log) {
    this.stock = [0, 1].map((s) => regs.filter((r) => r.info.side === s && full(r)).length * B.SPARE_LOADS) as [number, number];
  }
  camp(side: Side) {
    return { x: 0, z: (side === 0 ? -1 : 1) * (B.FIELD_HALF_DEPTH - B.CAMP_EDGE) };
  }
  lose(side: Side) {
    this.stock[side] = 0;
    for (const r of this.regs) if (r.info.side === side) r.wagonAt = -1;
  }
  update(r: Reg, t: number) {
    if (!full(r) || !active(r) || r.away) return;
    const s = r.info.side, c = this.camp(s);
    if (r.wagonAt < 0) {
      if (ammoLeft(r) >= B.AMMO_LOW || this.stock[s] < B.WAGON_LOAD) return;
      this.stock[s] -= B.WAGON_LOAD;
      r.wagonAt = t + B.WAGON_LOADING + Math.hypot(c.x - r.x, c.z - r.z) / B.WAGON_SPEED;
      return;
    }
    // Nobody hands out cartridges in the middle of a melee.
    if (t < r.wagonAt || r.state === "engaged" || r.state === "charging") return;
    r.wagonAt = -1;
    r.ammo = Math.min(full(r), r.ammo + Math.round(full(r) * B.WAGON_LOAD));
    if (!this.told.has(r.i)) this.log(t, s, "supply", `Fresh ammunition reaches ${r.info.name}.`);
    this.told.add(r.i);
  }
}
