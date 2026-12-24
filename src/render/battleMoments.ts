/**
 * Picks the handful of moments worth slowing down for: a charge crashing home, a regiment
 * breaking, the general's guard giving way. It only READS the finished battle, so it cannot
 * change who wins. It decides where the camera looks and when the replay eases into slow motion.
 */
import { BATTLE_TICK } from "../sim/balance";
import { SNAP_FIELDS, STATE_CODES, type BattleResult } from "../sim/battle";

export interface Moment {
  /** Battle clock time of the event, in seconds. */
  t: number;
  /** Regiment the camera should watch. */
  reg: number;
  kind: "impact" | "rout" | "general" | "turn";
  caption: string;
}

/** Slow motion starts this long before the moment and lasts this long after (battle seconds). */
export const MOMENT_LEAD = 1.0;
export const MOMENT_TAIL = 1.4;
/** How slow: 0.3 means the action plays at 30% speed at the heart of the moment. */
const SLOWEST = 0.3;
/** Never show two moments closer together than this (battle seconds), and cap the total. */
const MIN_GAP = 22;
const MAX_MOMENTS = 8;

export function findMoments(result: BattleResult): Moment[] {
  const found: (Moment & { weight: number })[] = [];
  const snaps = result.snapshots;
  let firstImpact = true;
  let firstVolley = true;
  for (let k = 1; k < snaps.length; k++) {
    result.regiments.forEach((info, i) => {
      const o = i * SNAP_FIELDS;
      if (firstVolley && info.type === "line" && snaps[k][o + 7] > 0) {
        firstVolley = false;
        found.push({ t: k * BATTLE_TICK, reg: i, kind: "impact", caption: `${info.name} open fire`, weight: 4 });
      }
      const was = STATE_CODES[snaps[k - 1][o + 5]], now = STATE_CODES[snaps[k][o + 5]];
      if (was === now) return;
      const t = k * BATTLE_TICK;
      if (was === "charging" && now === "engaged") {
        const foe = result.regiments[snaps[k][o + 6]];
        const horse = info.type === "cavalry" || info.type === "elephant";
        found.push({ t, reg: i, kind: "impact", caption: `${info.name} crash into ${foe ? foe.name : "the enemy"}`, weight: (horse ? 3 : 2) + (firstImpact ? 3 : 0) });
        firstImpact = false;
      } else if (now === "routing") {
        if (info.isGeneral) found.push({ t, reg: i, kind: "general", caption: `${info.name} break — the general flees`, weight: 6 });
        else found.push({ t, reg: i, kind: "rout", caption: `${info.name} break and run`, weight: 1.5 });
      }
    });
  }
  // Turning points the sim noted: these say who did it, so the camera watches that side's general (or the regiment named).
  const WEIGHT: Partial<Record<string, number>> = { retreat: 5, loot: 5, ambush: 4, rally: 2, chase: 2 };
  for (const e of result.events) {
    const weight = WEIGHT[e.kind];
    if (!weight) continue;
    const own = result.regiments.map((r, i) => ({ r, i })).filter((x) => x.r.side === e.side);
    const who = own.find((x) => e.text.startsWith(x.r.name)) ?? own.find((x) => x.r.isGeneral);
    if (who) found.push({ t: e.t, reg: who.i, kind: "turn", caption: e.text.replace(/[.!]$/, ""), weight });
  }
  // Keep the most important moments, dropping any that would crowd a better one.
  const kept: Moment[] = [];
  for (const m of found.sort((a, b) => b.weight - a.weight)) {
    if (kept.length >= MAX_MOMENTS) break;
    if (kept.every((x) => Math.abs(x.t - m.t) >= MIN_GAP)) kept.push(m);
  }
  return kept.sort((a, b) => a.t - b.t);
}

/** The moment happening at this time, if any. */
export function momentAt(moments: Moment[], time: number): Moment | null {
  return moments.find((m) => time >= m.t - MOMENT_LEAD && time <= m.t + MOMENT_TAIL) ?? null;
}

/** Playback speed multiplier at this time: 1 normally, easing down to SLOWEST around a moment. */
export function slowMotion(moments: Moment[], time: number): number {
  const m = momentAt(moments, time);
  if (!m) return 1;
  // 0 at the edges of the window, 1 at the event itself: ease in, hold, ease out.
  const u = time < m.t ? (time - (m.t - MOMENT_LEAD)) / MOMENT_LEAD : (m.t + MOMENT_TAIL - time) / MOMENT_TAIL;
  const ease = Math.min(1, u * 2.5);
  return 1 - (1 - SLOWEST) * ease;
}
