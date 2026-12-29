/** Team tactics in words: what each is called, and who of a team would use it. */
import type { Tactic, Warrior } from "../../data/schemas";
import { TACTICS } from "../../sim/balance";
import type { SquadEvent } from "../../sim/squad/types";

const NAMES: Record<Tactic, { name: string; about: string }> = {
  volley: { name: "Musket Volley", about: "They line up, hold their fire, shoot all at once, and then load again or charge with the bayonet. Weak while loading and against archers." },
  phalanx: { name: "Phalanx", about: "Shoulder to shoulder behind their spears they walk forward as one. Hard to hit from the front, weak at the sides." },
  shieldwall: { name: "Shield Wall", about: "Locked shields stop arrows, and now and then they all shove at once. Musket balls go through, and it breaks if enemies get round it." },
};

/** The tactic this team has enough men for, if any, and how many of them there are. */
export function tacticOf(men: Warrior[]): { name: string; about: string; men: number } | null {
  for (const t of Object.keys(NAMES) as Tactic[]) {
    const n = men.filter((w) => w.tactic === t).length;
    if (n >= TACTICS.ENOUGH) return { ...NAMES[t], men: n };
  }
  return null;
}

/** What the banner says when a line does something. Null for what needs no banner. */
export function announce(e: SquadEvent): string | null {
  if (e.action !== "tactic" || !e.tactic) return null;
  const { name } = NAMES[e.tactic];
  switch (e.what) {
    case "forms": return name;
    case "volley": return "Volley!";
    case "shove": return "Shove!";
    case "charge": return "Bayonet charge!";
    case "broken": return `${name === "Musket Volley" ? "Musket line" : name} broken!`;
    default: return null;
  }
}
