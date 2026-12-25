/**
 * Being surrounded. Men with enemies on two sides crowd together until they can hardly lift their arms, and men who
 * hear fighting behind them stop thinking about winning and start thinking about getting out. That is what made a
 * strike in the rear decide a battle. Numbers in balance.ts under SURROUNDED.
 */
import * as B from "./balance";
import { active, attackAngle, dist, isRanged, type Reg } from "./battle";
import { isFoot } from "./march";

/** Attacked from two directions at once: 1 = as usual, less = too crowded to use their weapons. */
export function elbowRoom(r: Reg, touching: Reg[]): number {
  if (touching.length < 2 || !isFoot(r) || r.state === "routing") return 1;
  const ways = new Set(touching.filter(active).map((f) => attackAngle(f, r)));
  return ways.size > 1 ? B.HEMMED_IN : 1;
}

/** Is a fighting enemy loose behind this regiment, close enough to hear? */
export function cutOff(r: Reg, regs: Reg[]): boolean {
  if (!isFoot(r) || r.state !== "engaged") return false;
  return regs.some((f) => {
    if (f.info.side === r.info.side || !active(f) || f.away || isRanged(f) || dist(r, f) > B.HEARD_BEHIND + r.info.width / 2) return false;
    const back = -((f.x - r.x) * Math.sin(r.facing) + (f.z - r.z) * Math.cos(r.facing));
    return back > r.info.depth / 2 && (f.state === "engaged" || f.state === "charging");
  });
}
