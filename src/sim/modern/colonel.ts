/** What the battalion's commander and his captains decide while the fight is going on. */
import { FIRE } from "../balance";
import { inFight, standing, type Side, type Squad } from "./men";
import type { SquadStep } from "./orders";
import { ahead, enter, withCompany, type Battle } from "./squad";

export interface Colonel { /** When his reserve went in, or -1. */ sentAt: number; /** Nothing left to try. */ quit: boolean }

const step = (when: SquadStep["when"], what: SquadStep["do"], at: { x: number; z: number } | null, note = "", value = 0): SquadStep => ({ when, do: what, x: at?.x ?? null, z: at?.z ?? null, note, value });
/** Tear up a squad's orders and give it new ones, starting now. */
function newOrders(b: Battle, s: Squad, steps: SquadStep[]) {
  s.orders = { ...s.orders!, steps };
  enter(b, s, 0);
}

/** A captain who has lost too many men stops attacking and holds what he has. */
export function haltTheSpent(b: Battle) {
  b.companies.forEach((c, side) => c.parts?.forEach((p, k) => {
    const n = b.news[side][k + 1];
    if (n.halted || !b.attacking[side] || n.lost < FIRE.ATTACK_CALLED_OFF) return;
    n.halted = true;
    b.log(side as Side, "halt", `${p.captain.name}: ${p.letter} Company can't go on, and digs in where it is.`);
    for (const s of b.squads) if (s.side === side && s.orders && s.kind !== "mortar" && inFight(s) && withCompany(s) === k + 1) newOrders(b, s, [step("start", "support", { x: s.x, z: s.z })]);
  }));
}

/** Every so often the colonel looks at how it is going, and sends in his reserve where it will do the most good. */
export function colonelsLook(b: Battle) {
  if (Math.round(b.t / b.dt) % Math.round(FIRE.COLONEL_LOOKS / b.dt)) return;
  for (const side of [0, 1] as const) {
    const c = b.companies[side], me = b.colonels[side];
    if (!c.parts || me.quit) continue;
    const reserve = b.squads.filter((s) => s.side === side && s.orders?.reserve && standing(s)), busy = c.parts.map((_, k) => k + 1).filter((k) => !reserve.some((s) => withCompany(s) === k));
    if (me.sentAt >= 0 || !reserve.length) {
      // Every company that was attacking has stopped: there is no point in going on.
      if (b.attacking[side] && c.parts.every((_, k) => b.news[side][k + 1].halted)) me.quit = true;
      continue;
    }
    if (b.t < FIRE.COLONEL_WAITS) continue;
    const middle = (k: number) => {
      const ss = b.squads.filter((s) => s.side === side && s.kind === "rifle" && withCompany(s) === k && standing(s));
      return ss.length ? { x: ss.reduce((n, s) => n + s.x, 0) / ss.length, z: ss.reduce((n, s) => n + s.z, 0) / ss.length } : null;
    };
    let best: { k: number; at: { x: number; z: number }; worth: number; won: boolean } | null = null;
    for (const k of busy) {
      const at = middle(k);
      if (!at) continue;
      const breaks = b.breaks.filter((q) => q.side !== side && b.t - q.t < 400 && Math.abs(q.x - at.x) < FIRE.EARSHOT * 0.75).length, lost = b.news[side][k].lost;
      const won = b.attacking[side] && breaks >= FIRE.RESERVE_BREAKTHROUGH, worth = won ? 1 + breaks : lost > FIRE.RESERVE_RESCUE ? lost * 2 : 0;
      if (worth > (best?.worth ?? 0)) best = { k, at, worth, won };
    }
    // Nothing has happened for a long time: an attacker gives it a push.
    if (!best && b.attacking[side] && b.t > FIRE.COLONEL_WAITS * 4) {
      const k = busy.sort((p, q) => b.news[side][p].lost - b.news[side][q].lost)[0], at = k ? middle(k) : null;
      if (at) best = { k, at, worth: 0.1, won: false };
    }
    if (!best) continue;
    me.sentAt = b.t;
    const letter = c.parts[best.k - 1].letter, fresh = c.parts[withCompany(reserve[0]) - 1], dir = ahead(side), mid = reserve.reduce((n, s) => n + s.x, 0) / reserve.length;
    b.log(side, "reserve", `${c.captain.name} sends in ${fresh.letter} Company ${best.won ? `where ${letter} Company is breaking through` : `to help ${letter} Company`}.`, reserve[0].i);
    for (const s of reserve) {
      s.orders!.reserve = false;
      const to = { x: s.x - mid + best.at.x, z: b.attacking[side] ? best.at.z - dir * 45 : -dir * 100 };
      newOrders(b, s, s.kind === "mortar" ? [step("start", "support", null)] : [step("start", "move", to, s === reserve[0] ? "up, and through them" : ""), step("arrived", "assault", null), step("time", "assault", null, "", 400)]);
    }
  }
}
