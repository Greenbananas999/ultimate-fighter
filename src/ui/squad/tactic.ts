/** Team tactics in words: what each is called, and who of a team would use it. */
import type { Tactic, Warrior } from "../../data/schemas";
import { teamTactic } from "../../data/tactic";
import type { SquadEvent } from "../../sim/squad/types";

const NAMES: Record<Tactic, { name: string; about: string; volley?: string; charge?: string }> = {
  shieldwall: { name: "Shield Wall", about: "Anyone with a shield. They lock shields, walk forward as one and shove. It stops most arrows, but bullets go through, and it breaks if enemies get round it." },
  volley: { name: "Firing Line", volley: "Volley!", charge: "Bayonet charge!", about: "Anyone with a slow, single-shot long gun. They line up, hold their fire, shoot all at once, and then load again or charge. Weak while loading." },
  arrows: { name: "Arrow Volley", volley: "Loose!", about: "Anyone with a bow. They stand back and shoot at the same moment. Shield walls stop most of it." },
  coverfire: { name: "Cover Fire", about: "Anyone with a modern gun. Half of them shoot while the other half run to better cover, and then they change places." },
  charge: { name: "Wild Charge", charge: "Charge!", about: "Men with no shield, bow or long gun. They come on together and all run in at once. The first blow is harder and helps to break a shield wall. Not against guns." },
};

/** The tactic this team has enough men for, if any, and how many of them there are. */
export function tacticOf(men: Warrior[]): { name: string; about: string; men: number } | null {
  const found = teamTactic(men);
  return found && { ...NAMES[found.tactic], men: found.who.length };
}

/** What the banner says when men do something together. Null for what needs no banner. */
export function announce(e: SquadEvent): string | null {
  if (e.action !== "tactic" || !e.tactic) return null;
  const { name, volley, charge } = NAMES[e.tactic];
  switch (e.what) {
    case "forms": return name;
    case "volley": return volley ?? null;
    case "shove": return "Shove!";
    case "charge": return charge ?? null;
    case "bound": return "Moving up!";
    case "broken": return `${name} broken!`;
    default: return null;
  }
}
