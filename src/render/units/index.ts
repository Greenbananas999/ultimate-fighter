/** Looks up the flag and the dress of any unit. Looks only: nothing here is known to the sim. */
import type { Army, Regiment } from "../../data/schemas";
import { ANCIENT } from "./book/ancient";
import { GUNPOWDER } from "./book/gunpowder";
import { MEDIEVAL } from "./book/medieval";
import type { Book, Line } from "./book/types";
import type { Dress } from "./dress";
import { bands, cross, diamond, edge, emblem, fill, flag, quarters, type Emblem, type Flag } from "./flag";

const BOOKS: Book[] = [ANCIENT, MEDIEVAL, GUNPOWDER];
export interface UnitLook { flag: Flag; dress: Dress }

/** Every regiment of an army, in order. */
export function looksOf(army: Army): UnitLook[] {
  return army.regiments.map((r, i) => {
    // A regiment of a historical battle is modelled on one from an army file or on a troop type.
    const kin = army.kin?.[i] ?? `${army.id}/${r.name}`, cut = kin.indexOf("/");
    const home = cut < 0 ? "troops" : kin.slice(0, cut), name = `${kin.slice(cut + 1)}|${r.name}`;
    const line = find(home, name) ?? strangers(army, r);
    return { flag: line[0], dress: withWeapon(line[1], r) };
  });
}
function find(home: string, name: string): [Flag, Dress] | null {
  for (const book of BOOKS) for (const [words, f, d] of book[home] ?? ([] as Line[])) if (words.test(name)) return [f, d];
  return null;
}
/** A unit's weapon on screen has to be the one it fights with. */
function withWeapon(d: Dress, r: Regiment): Dress {
  if (r.type === "artillery" && r.ranged?.weapon) return { ...d, weapon: "none", mount: undefined };
  if (r.type === "line" && d.weapon !== "musket") return { ...d, weapon: "musket" };
  return d;
}

// ── Armies nobody has made flags for yet, such as new ones from /add-army ──
const CLOTHS = ["#9a2f2a", "#1f4f8c", "#2f6b45", "#c9982e", "#5a2f6b", "#26262b", "#c9672a", "#2f7a7a"];
const MARKS: Record<Regiment["type"], Emblem> = { infantry: "crossed-swords", spear: "spears", line: "musket", cavalry: "horse-head", archer: "high-shot", skirmisher: "winchester-rifle", elephant: "elephant", artillery: "pirate-cannon" };
const made = new Map<string, [Flag, Dress]>();
/** Colors picked from the names, so that a unit always gets the same flag; a hat and shield that suit the century. */
function strangers(army: Army, r: Regiment): [Flag, Dress] {
  const key = `${army.id}/${r.name}`, old = made.get(key);
  if (old) return old;
  const seed = [...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7), year = army.year ?? 0;
  const own = [...army.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % CLOTHS.length, field = CLOTHS[own], second = CLOTHS[(own + 1 + (seed % (CLOTHS.length - 1))) % CLOTHS.length];
  const light = "#f1ede2", pattern = [[fill(field), edge(second, 0.12)], [bands(field, second, field)], [quarters(field, second, second, field)], [fill(field), cross(second, 0.3)], [fill(second), diamond(field)]][seed % 5];
  const mounted = r.type === "cavalry", mark = r.ranged?.weapon ? MARKS[r.type] : r.type === "skirmisher" ? "sling" : MARKS[r.type];
  const f = flag(mounted ? "swallow" : "square", year > 1500 ? "spear" : "ball", ...pattern, emblem(mark, light, 0.66, mounted ? 0.36 : 0.5));
  const gun = !!r.ranged?.weapon, weapon: Dress["weapon"] = r.type === "elephant" ? "javelin" : gun ? "musket" : r.type === "archer" ? "bow" : r.type === "skirmisher" ? "javelin" : r.type === "spear" ? "spear" : mounted ? "lance" : "sword";
  const d: Dress = {
    cloth: field, legs: year > 400 ? "#6b5a42" : undefined, weapon,
    hat: year > 1840 ? "kepi" : year > 1795 ? "shako" : year > 1650 ? "tricorne" : year > 900 ? "conical" : r.type === "archer" ? "hair" : "helm",
    hatColor: year > 1650 ? "#26262b" : "#9aa0a8", armour: year > 1650 || r.type === "archer" || r.type === "skirmisher" ? undefined : "#8d9299", belts: year > 1650 ? light : undefined,
    shield: gun || year > 1450 || weapon === "bow" ? undefined : year > 1000 ? "kite" : "oval", shieldColor: second, mark: light,
    ...(mounted ? { mount: "horse" as const, horse: "#5a3b26" } : r.type === "elephant" ? { mount: "elephant" as const, horse: "#77716a", barding: field } : {}),
  };
  made.set(key, [f, d]);
  return [f, d];
}
