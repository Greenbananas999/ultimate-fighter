/** One general can lead several armies. These keep them apart on screen. */
import type { Army } from "../../data/schemas";

/** When one general is on both sides, say which army each one is, so the battle and its report make sense. */
export function tellApart(a: Army, b: Army): [Army, Army] {
  if (a.general.id !== b.general.id) return [a, b];
  const named = (x: Army): Army => ({ ...x, general: { ...x.general, name: `${x.general.name} (${x.campaign ?? x.name})` } });
  return [named(a), named(b)];
}

/** Same general side by side, earliest army first. */
export const byGeneral = (a: Army, b: Army) => a.general.name.localeCompare(b.general.name) || (a.year ?? 0) - (b.year ?? 0) || a.name.localeCompare(b.name);
