/** Sorts the cards on the two select screens into groups, all on one page. */
import type { Army, Regiment, Warrior } from "../data/schemas";
import { el } from "./dom";

export interface Grouping<T> {
  label: string;
  /** The group headings, in the order they appear. */
  groups: string[];
  /** Which heading an item goes under. Anything else, or nothing, lands in "OTHER" at the bottom. */
  of: (item: T) => string | undefined;
}
/** Where and when, from the data file. Both can be missing. */
interface Placed { id: string; continent?: string; year?: number }

const OTHER = "OTHER";
const CONTINENTS: Record<string, string> = { europe: "EUROPE", asia: "ASIA", africa: "AFRICA", "north-america": "NORTH AMERICA", "south-america": "SOUTH AMERICA", oceania: "OCEANIA" };
/** Each period runs up to (not including) `until`. */
const PERIODS = [
  { until: -1000, label: "STONE AGE AND BRONZE AGE · BEFORE 1000 BC" },
  { until: 500, label: "ANCIENT WORLD · 1000 BC TO AD 500" },
  { until: 1450, label: "MIDDLE AGES · 500 TO 1450" },
  { until: 1750, label: "EARLY GUNPOWDER AGE · 1450 TO 1750" },
  { until: 1900, label: "AGE OF MUSKETS AND RIFLES · 1750 TO 1900" },
  { until: Infinity, label: "MODERN · 1900 ON" },
];

const byContinent: Grouping<Placed> = {
  label: "CONTINENT",
  groups: Object.values(CONTINENTS),
  of: (x) => (x.continent ? CONTINENTS[x.continent] : undefined),
};
const byPeriod: Grouping<Placed> = {
  label: "TIME PERIOD",
  groups: PERIODS.map((p) => p.label),
  of: ({ year }) => (year === undefined ? undefined : PERIODS.find((p) => year < p.until)?.label),
};

const ARMOR = ["HEAVY ARMOR", "MEDIUM ARMOR", "LITTLE OR NO ARMOR"];
const WEAPONS = { guns: "GUNS", bows: "BOWS", poles: "SPEARS, POLEARMS AND STAFFS", blades: "SWORDS, AXES AND CLUBS" };
export const WARRIOR_GROUPINGS: Grouping<Warrior>[] = [
  byContinent,
  byPeriod,
  {
    label: "FIGHTING STYLE",
    groups: Object.values(WEAPONS),
    // A gun or a bow decides it. Otherwise it is whatever he hits hardest with.
    of: (w) => {
      if (w.weapons.some((x) => x.firearm)) return WEAPONS.guns;
      if (w.weapons.some((x) => x.range === "long" && /bow\b/i.test(x.name))) return WEAPONS.bows;
      const best = w.weapons.reduce((a, b) => (b.damage > a.damage ? b : a));
      return best.range === "mid" ? WEAPONS.poles : best.range === "short" ? WEAPONS.blades : undefined;
    },
  },
  { label: "ARMOR", groups: ARMOR, of: ({ stats }) => ARMOR[stats.armor >= 60 ? 0 : stats.armor >= 30 ? 1 : 2] },
];

const SIZES = ["HUGE · 40,000 MEN OR MORE", "LARGE · 20,000 TO 40,000", "SMALL · UNDER 20,000"];
const TROOPS: Partial<Record<Regiment["type"], string>> = { line: "MUSKETS AND RIFLES", cavalry: "MOSTLY HORSEMEN", archer: "MOSTLY ARCHERS", spear: "MOSTLY SPEARMEN", infantry: "MOSTLY OTHER FOOT SOLDIERS" };
const countMen = (rs: Regiment[]) => rs.reduce((sum, r) => sum + r.count, 0);
export const ARMY_GROUPINGS: Grouping<Army>[] = [
  byContinent,
  byPeriod,
  {
    label: "FIGHTING STYLE",
    groups: Object.values(TROOPS),
    // Whichever kind of troops it has the most of.
    of: ({ regiments }) => {
      const men = (type: string) => countMen(regiments.filter((r) => r.type === type));
      return TROOPS[regiments.reduce((a, b) => (men(b.type) > men(a.type) ? b : a)).type];
    },
  },
  {
    label: "ARMY SIZE",
    groups: SIZES,
    of: ({ regiments }) => {
      const men = countMen(regiments);
      return SIZES[men >= 40_000 ? 0 : men >= 20_000 ? 1 : 2];
    },
  },
];

/** The last choice on each screen, kept until the page is reloaded. */
const chosen = new Map<string, string>();

/** A row of "group by" buttons above the cards. Every card stays on the page; choosing only moves them under headings. */
export function groupedCards<T extends { id: string }>(screen: string, items: T[], cards: Map<string, HTMLElement>, groupings: Grouping<T>[]): HTMLElement {
  const row = el("div", { class: "ground-pick group-pick" }, el("span", { class: "meta" }, "GROUP BY:"));
  const body = el("div", {});
  const grid = (list: T[]) => el("div", { class: "pick-grid" }, ...list.map((x) => cards.get(x.id)));
  const show = (label: string) => {
    chosen.set(screen, label);
    row.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.textContent === label));
    const by = groupings.find((g) => g.label === label);
    if (!by) return body.replaceChildren(grid(items));
    const under = (x: T) => by.of(x) ?? OTHER;
    body.replaceChildren(...[...by.groups, OTHER].flatMap((name) => {
      const list = items.filter((x) => under(x) === name);
      return list.length ? [el("h2", {}, `${name} (${list.length})`), grid(list)] : [];
    }));
  };
  for (const label of ["A TO Z", ...groupings.map((g) => g.label)]) {
    const b = el("button", {}, label);
    b.addEventListener("click", () => show(label));
    row.append(b);
  }
  show(chosen.get(screen) ?? "A TO Z");
  return el("section", {}, row, body);
}
