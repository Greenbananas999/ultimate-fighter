import type { Warrior } from "../../data/schemas";
import type { SquadResult } from "../../sim/squad/types";

/** The two teams of one fight. */
export interface SquadState { teams: [Warrior[], Warrior[]] }

/** What everybody is called. Men of the same kind on one team are numbered: "Samurai 1", "Samurai 2". */
export const namesOf = (teams: SquadState["teams"]): string[] =>
  teams.flatMap((team) => team.map((w, i) => (team.filter((o) => o.id === w.id).length > 1 ? `${w.name} ${team.slice(0, i + 1).filter((o) => o.id === w.id).length}` : w.name)));

/** A team in a few words: "3 Samurai, Shinobi". */
export const teamLine = (team: Warrior[]): string =>
  [...new Set(team)].map((w) => ({ w, n: team.filter((o) => o.id === w.id).length })).map(({ w, n }) => (n > 1 ? `${n} × ${w.name}` : w.name)).join(", ");

/** The best man of one fight: most kills, then most damage. */
export const bestOf = (tally: SquadResult["tally"]): number => tally.map((_, i) => i).sort((a, b) => tally[b].kills - tally[a].kills || tally[b].damage - tally[a].damage)[0];
