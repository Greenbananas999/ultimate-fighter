/** Who won, and how close it came to what really happened. */
import type { Front, Side } from "../../data/fronts";
import type { State } from "./state";
import { other, type World } from "./world";

export interface Verdict { winner: Side | null; points: number; of: number; text: string; places: { id: string; name: string; worth: number; holder: Side; really: Side | null }[]; lost: [number, number]; captured: [number, number]; wrecked: [number, number] }

export const points = (w: World, s: State, side: Side) => w.places.reduce((n, p) => n + (s.owner[p.hex] === side ? p.worth : 0), 0);

export function verdict(w: World, s: State): Verdict {
  const f: Front = w.front, g = f.goal, got = points(w, s, g.side), winner = got >= g.win ? g.side : got <= g.lose ? other(g.side) : null;
  return {
    winner, points: got, of: w.places.reduce((n, p) => n + p.worth, 0), text: winner === null ? g.draw : winner === g.side ? g.won : g.lost,
    places: w.places.filter((p) => p.worth || p.id in f.history.held).map((p) => ({ id: p.id, name: p.name, worth: p.worth, holder: s.owner[p.hex] as Side, really: f.history.held[p.id] ?? null })),
    lost: [Math.round(s.lost[0]), Math.round(s.lost[1])], captured: [Math.round(s.captured[0]), Math.round(s.captured[1])], wrecked: [Math.round(s.wrecked[0]), Math.round(s.wrecked[1])],
  };
}
