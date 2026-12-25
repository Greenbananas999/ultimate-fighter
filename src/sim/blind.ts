/**
 * Blind tests for AI generals. The model has read about Cannae, so if it knew it was there it could simply copy
 * the answer. Before a historical battle its briefing is disguised: no names of places, armies or regiments, no
 * date, no name for the enemy, and none of the general's methods that come from this very battle.
 * He keeps his own name and character, since playing him is the point.
 */
import type { HistoricalBattle } from "../data/history";
import type { Army, Regiment } from "../data/schemas";
import { briefing } from "./brief";
import type { Side } from "./lab";

const KIND: Record<Regiment["type"], string> = { infantry: "Swordsmen", spear: "Spearmen", line: "Musket infantry", cavalry: "Horse", archer: "Archers", skirmisher: "Light troops", elephant: "Elephants", artillery: "Guns" };

export function blindBriefing(b: HistoricalBattle, side: Side): string {
  const tells = [b.name.replace(/^(The )?Battle of (the )?/, ""), ...b.aliases].map((s) => s.toLowerCase());
  const known = (line: string) => !tells.some((t) => line.toLowerCase().includes(t));
  const hide = (army: Army, own: boolean): Army => {
    const seen: Record<string, number> = {};
    const { style, ...man } = army.general;
    return {
      ...army,
      name: own ? "your army" : "the enemy army",
      era: "date withheld",
      general: {
        ...man,
        name: own ? man.name : "an enemy commander you have not fought before",
        habits: own ? man.habits : undefined,
        style: own && style ? { ...style, tactics: style.tactics.filter(known), adapts: style.adapts?.filter((a) => known(a.because)) } : undefined,
      },
      regiments: army.regiments.map((r) => ({ ...r, name: `${KIND[r.type]} ${(seen[r.type] = (seen[r.type] ?? 0) + 1)}` })),
    };
  };
  const count = { hill: 0, wood: 0, river: 0, marsh: 0, village: 0, wall: 0 };
  const field = { name: "the field", features: b.field.features.map((f) => ({ ...f, name: `${f.kind} ${++count[f.kind]}` })) };
  const armies: [Army, Army] = [hide(b.armies[0], side === 0), hide(b.armies[1], side === 1)];
  return briefing(armies, side, field).replace("Nothing on file. Use what history records about him.", "Nothing is known about him.");
}
