/** The things that stand about on the bigger maps: how big the fight takes them to be, and which of them come in groups. */
import type { MAP_COVER } from "../balance";
import { DUEL_COVER as C } from "../balance";
import { between, type Rng } from "../rng";
import type { Piece } from "./ground";

export type MapName = keyof typeof MAP_COVER;
export type Look = "boulder" | "stone" | "wall" | "logs" | "tree" | "leafy" | "palm" | "bamboo" | "barrels" | "crates" | "hay" | "ruin" | "chimney" | "charred" | "drystone" | "breastwork" | "stump" | "wire" | "house";

const low = { r: C.LOW_RADIUS, tall: false }, trunk = { r: C.TALL_RADIUS, tall: true, stuff: "wood" as const };
export const THINGS: Record<Look, Pick<Piece, "r" | "tall" | "stuff" | "use">> = {
  boulder: { ...low, stuff: "stone" }, wall: { ...low, stuff: "stone" }, ruin: { ...low, stuff: "stone" },
  logs: { ...low, stuff: "wood" }, barrels: { ...low, stuff: "wood" }, crates: { ...low, stuff: "wood" }, hay: { ...low, stuff: "wood" },
  // (Earth and sandbags stop a rifle bullet, as stone does.)
  drystone: { r: 1.15, tall: false, stuff: "stone" }, breastwork: { r: 1.15, tall: false, stuff: "stone" },
  stone: { r: C.TALL_RADIUS, tall: true, stuff: "stone" }, chimney: { r: 0.6, tall: true, stuff: "stone" },
  tree: trunk, leafy: trunk, palm: trunk, charred: trunk, stump: trunk, bamboo: { ...trunk, r: 0.55 },
  wire: { r: 0.95, tall: false, stuff: "wood", use: "wire" },
  house: { r: 2.9, tall: true, stuff: "stone", use: "house" },
};

/** One thing in a group: what it is and how far from the middle of the group it stands (x along the fight, z across it). */
export interface Part { look: Look; x: number; z: number; turn?: number }
export interface Group {
  parts(rng: Rng): Part[];
  /** How far from the middle of the map it may stand, as a share of the way to a fighter's start. */
  from: [number, number];
  /** It always lies across the way the fighters come, instead of off to one side. */
  across?: true;
  /** There is one, in the very middle, instead of one for each side. */
  single?: true;
}
/** `n` lengths of wall in a row across the fight, `step` metres from one to the next, each a little out of line. */
const row = (look: Look, n: number, step: number, slant: number, wobble: number, rng: Rng): Part[] =>
  Array.from({ length: n }, (_, i) => ({ look, x: (i - (n - 1) / 2) * step * slant + between(rng, -wobble, wobble), z: (i - (n - 1) / 2) * step }));

export const GROUPS: Record<"burntHouse" | "trench" | "wireLine" | "village" | "fieldWall", Group> = {
  // The chimney stands at one corner and looks towards the middle of the house, so the picture knows where the floor was.
  burntHouse: { from: [0.12, 0.72], parts: () => [{ look: "ruin", x: -1.9, z: 1.65 }, { look: "ruin", x: 1.9, z: 1.65 }, { look: "ruin", x: 1.9, z: -1.65 }, { look: "chimney", x: -1.9, z: -1.65, turn: Math.atan2(1.9, 1.65) }] },
  trench: { from: [0.76, 0.8], across: true, parts: (rng) => row("breastwork", 4, 3.75, 0, 0.45, rng) },
  wireLine: { from: [0.24, 0.6], across: true, parts: (rng) => row("wire", 3, 4.6, 0.1, 0.6, rng) },
  village: { from: [0.3, 0.42], parts: () => [{ look: "house", x: 0, z: 0, turn: Math.PI }, { look: "wall", x: 4.5, z: -2.6 }, { look: "barrels", x: -4.6, z: -2.5 }] },
  fieldWall: { from: [0, 0], across: true, single: true, parts: () => row("drystone", 4, 3.7, 0.12, 0, () => 0.5) },
};
