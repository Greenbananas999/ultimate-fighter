/** The random buttons of the set-up screen: each fills all the places at once, with teams of up to `most` fighters. */
import type { Squad } from "../../data/roster";
import type { Warrior } from "../../data/schemas";
import { WARRIOR_GROUPINGS } from "../grouping";
import { styleOf, teamWithDoubles } from "../random";

export interface Fill { label: string; hint: string; deal: () => Squad[] }

const shuffled = <T>(list: T[]): T[] => list.map((x) => ({ x, k: Math.random() })).sort((a, b) => a.k - b.k).map(({ x }) => x);
const oneOf = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const hasGun = (w: Warrior) => w.weapons.some((x) => x.firearm);
const style = styleOf(WARRIOR_GROUPINGS);

/** The first one is what a new screen starts with. `size` is the number of teams. */
export function fillsFor(warriors: Warrior[], squads: Squad[], size: number, most: number): Fill[] {
  const unnamed = (men: Warrior[]): Squad => ({ name: "", men }), each = (make: () => Warrior[]) => Array.from({ length: size }, () => unnamed(make()));
  /** Random teams. One man a team: nobody comes twice, unless there are too few of that kind. */
  const random = (from: Warrior[]) => {
    const pack = shuffled(from);
    return most === 1 ? Array.from({ length: size }, (_, i) => unnamed([pack[i % pack.length]])) : each(() => Array.from({ length: most }, () => oneOf(from)));
  };
  /** Ready-made teams of this many first, and if there are too few, random ones after them. `some`: one man of that kind is enough. */
  const ready = (ok: (w: Warrior) => boolean, some = false) => [...shuffled(squads.filter((s) => s.men.length === most && (some ? s.men.some(ok) : s.men.every(ok)))), ...random(warriors.filter(ok))];
  const sameType = () => {
    const kinds = [...new Set(warriors.map(style))].filter((k) => k !== undefined).map((k) => warriors.filter((w) => style(w) === k)), wide = kinds.filter((k) => k.length >= size);
    return random(oneOf(wide.length ? wide : kinds));
  };
  const all: (Fill & { from: number })[] = [
    { from: 5, label: "READY-MADE", hint: "Ready-made teams from any age", deal: () => ready(() => true) },
    { from: 1, label: "ANYONE", hint: "Anybody at all", deal: () => random(warriors) },
    { from: 1, label: "SAME TYPE", hint: "Everybody has the same kind of weapon: guns, bows, polearms or blades", deal: sameType },
    { from: 1, label: "NO GUNS", hint: "Blades, spears and bows only: closer fights", deal: () => ready((w) => !hasGun(w)) },
    { from: 1, label: "GUNS", hint: "Every team has guns", deal: () => ready(hasGun, true) },
    { from: 2, label: "ALL OF A KIND", hint: "Every team is one warrior several times over, and all teams are different", deal: () => shuffled(warriors).map((w) => unnamed(Array<Warrior>(most).fill(w))) },
    { from: 3, label: "MORE DUPLICATES", hint: "Random warriors, but every team has two or more of the same, and most have more than that", deal: () => each(() => teamWithDoubles(warriors).slice(0, most)) },
    { from: 2, label: "RANDOM SIZES", hint: `Anybody at all, and one to ${most} in each team`, deal: () => each(() => Array.from({ length: 1 + Math.floor(Math.random() * most) }, () => oneOf(warriors))) },
  ];
  return all.filter((f) => most >= f.from);
}
