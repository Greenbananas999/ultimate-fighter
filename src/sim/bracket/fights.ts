/** The two kinds of fight in a bracket: one man against one man goes by the rules of the duel (with cover, and house to house in a town), everything else by those of the squads. */
import type { Warrior } from "../../data/schemas";
import { simulateDuel, type DuelResult } from "../duel";
import type { DuelSliders } from "../sliders";
import { simulateSquads } from "../squad/fight";
import type { SquadResult, SquadSetup, Team } from "../squad/types";
import type { TownId } from "../town/plan";
import type { Fight } from "./dice";

type Teams = SquadSetup["teams"];
export const isDuel = (teams: Teams): boolean => teams.every((men) => men.length === 1);

/** The same man, but his weapons do this many times the harm. */
const harder = (w: Warrior, by: number): Warrior => ({ ...w, weapons: w.weapons.map((x) => ({ ...x, damage: x.damage * by })) });

export const duelFight = ([[a], [b]]: Teams, sliders: DuelSliders, town?: TownId): Fight<DuelResult> => (seed, record, luck) => {
  const by = (side: Team) => (!luck ? 1 : luck.team === side ? luck.by : 1 / luck.by);
  return simulateDuel(luck ? harder(a, by(0)) : a, luck ? harder(b, by(1)) : b, sliders, seed, record, town);
};
export const squadFight = (setup: SquadSetup): Fight<SquadResult> => (seed, record, luck) => simulateSquads(luck ? { ...setup, luck } : setup, seed, record);
