/** Counts what every weapon did in a fight, for the battle log (docs/battle-log.md). It only counts: it never changes a fight. */

/** Attacks made (a burst is one), how many of them hit, the damage they did and the men they killed. */
export interface Use { attacks: number; hits: number; damage: number; kills: number }
/** By weapon name. */
export type Arms = Record<string, Use>;

export const useOf = (arms: Arms, weapon: string): Use => (arms[weapon] ??= { attacks: 0, hits: 0, damage: 0, kills: 0 });

/** Count one event of a duel or squad duel. */
export function count(arms: Arms, e: { action: string; weapon?: string; damage?: number }) {
  if (e.weapon === undefined) return;
  if (e.action === "attack") useOf(arms, e.weapon).attacks++;
  else if (e.action === "kill") useOf(arms, e.weapon).kills++;
  else if (e.action === "hit") {
    const u = useOf(arms, e.weapon);
    u.hits++;
    u.damage += e.damage ?? 0;
  }
}
/** Add one fight's count to a running total. */
export function addArms(total: Arms, more: Arms) {
  for (const weapon in more) {
    const t = useOf(total, weapon), m = more[weapon];
    t.attacks += m.attacks;
    t.hits += m.hits;
    t.damage += m.damage;
    t.kills += m.kills;
  }
}

/** What became of one regiment or squad, added up over any number of battles. */
export interface UnitSum {
  /** Men killed, wounded or taken, and how many of those are dead. */
  lost: number;
  dead: number;
  /** Enemies it killed or wounded. */
  kills: number;
  /** Times it broke or was wiped out. */
  broke: number;
}
export function addUnits(total: UnitSum[], more: UnitSum[]) {
  more.forEach((m, i) => {
    const t = (total[i] ??= { lost: 0, dead: 0, kills: 0, broke: 0 });
    t.lost += m.lost;
    t.dead += m.dead;
    t.kills += m.kills;
    t.broke += m.broke;
  });
}
/** One battle or firefight in a line. The seed is enough to fight it again. */
export interface OneFight { seed: number; winner: 0 | 1 | null; seconds: number; ending?: string; ground?: string; weather?: string; hour?: number; lost: [number, number]; dead: [number, number] }
