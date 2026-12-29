/**
 * Cover fire: three or more men with modern guns split into two halves. One half shoots to keep the enemy's heads down while
 * the other runs to better cover, and then they change places. Nobody stands in a line. The numbers are under TACTICS in balance.ts.
 */
import type { Tactic } from "../../data/schemas";
import { teamTactic } from "../../data/tactic";
import { TACTICS as T } from "../balance";
import { standing, type Fight, type Man } from "./man";
import { loses, tell } from "./tactics";
import type { Team } from "./types";

export interface Halves {
  tactic: Tactic;
  men: Man[];
  /** Which half moves now, and since when. */
  turn: 0 | 1;
  since: number;
}

export function inHalves(f: Fight, team: Team): Halves | null {
  const mine = f.men.filter((m) => m.team === team), found = teamTactic(mine.map((m) => m.w));
  if (found?.tactic !== "coverfire" || !f.pieces.length) return null;
  const h: Halves = { tactic: "coverfire", men: found.who.map((k) => mine[k]), turn: 0, since: 0 };
  tell(f, h, "forms");
  return h;
}
export function takeTurns(f: Fight, team: Team) {
  const h = f.halves[team];
  if (!h) return;
  const before = h.men;
  h.men = before.filter(standing);
  if (h.men.length < T.LEAST || loses(f, before, h.men)) {
    if (h.men.length) tell(f, h, "broken");
    f.halves[team] = null;
  } else if (f.t - h.since > T.TURN) {
    h.turn = h.turn ? 0 : 1;
    h.since = f.t;
  }
}
/** (The fallen are taken out, so that neither half dies out.) */
const half = (h: Halves, m: Man) => h.men.indexOf(m) % 2;
export function moves(f: Fight, m: Man): boolean {
  const h = f.halves[m.team];
  return !!h && h.men.includes(m) && half(h, m) === h.turn;
}
export function covering(f: Fight, m: Man): boolean {
  const h = f.halves[m.team];
  return !!h && h.men.includes(m) && half(h, m) !== h.turn;
}
