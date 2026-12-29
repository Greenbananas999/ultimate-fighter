/** Team tactics in words, for the set-up screen and the team card: what each is called, and who of a team would use it. */
import type { Tactic, Warrior } from "../../data/schemas";
import { teamTactic } from "../../data/tactic";

const NAMES: Record<Tactic, { name: string; about: string }> = {
  shieldwall: { name: "Shield Wall", about: "Anyone with a shield. They lock shields, walk forward as one and shove. It stops most arrows, but bullets go through, and it breaks if enemies get round it. Well-trained men hold it longer." },
  volley: { name: "Firing Line", about: "Anyone with a slow, single-shot long gun. They line up, hold their fire, shoot all at once, and then load again or charge. Weak while loading. Poorly trained men may scatter when one falls." },
  arrows: { name: "Arrow Volley", about: "Anyone with a bow. They stand back and shoot at the same moment. Shield walls stop most of it. Poorly trained men may scatter when one falls." },
  coverfire: { name: "Cover Fire", about: "Anyone with a modern gun. Half of them shoot while the other half run to better cover, and then they change places. Poorly trained men may stop working together when one falls." },
  charge: { name: "Wild Charge", about: "Men with no shield, bow or long gun. They come on together and all run in at once. The first blow is harder and helps to break a shield wall. Not against guns." },
};

/** The tactic this team has enough men for, if any, and how many of them there are. */
export function tacticOf(men: Warrior[]): { name: string; about: string; men: number } | null {
  const found = teamTactic(men);
  return found && { ...NAMES[found.tactic], men: found.who.length };
}
