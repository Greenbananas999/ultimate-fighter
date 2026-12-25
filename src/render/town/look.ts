/** What the houses of each town are made of. Where they stand and where their doors and windows are comes from src/sim/town. */
import type { House, TownId } from "../../sim/town/plan";

/** A picture on a surface: its name, how many metres one copy covers, and the colour it is multiplied by. */
export interface Skin { pic: string; tile: number; tint: string }

/** Heights in metres: window sills, the tops of doors and windows, yard walls, and how thick walls are. */
export const SILL = 0.95, HEAD = 2.1, LOW = 1.05, TALL = 2.3, THICK = 0.3;

export interface Look {
  /** One of these for each house. */
  outside: Skin[];
  inside: Skin[];
  /** What shows where a wall is broken through, and the strip of stone along the foot of the walls (its height, 0 = none). */
  core: Skin;
  foot: [Skin, number];
  roof: Skin;
  /** How steep the roof is (metres up for every metre in), or 0 for a flat one. */
  pitch: number;
  /** How thick the roof covering is, and how far it hangs over the walls. */
  cover: [number, number];
  /** Height of the walls, and of the ceiling if there is a floor above it (0 = open to the roof). */
  high: number;
  ceiling: number;
  /** Wooden frame showing in the walls. */
  timber: string;
  framed: boolean;
  floor: Skin;
  /** Colours of doors and shutters. */
  paint: string[];
  yard: Skin;
}

const plaster = (tint: string, tile = 2.6): Skin => ({ pic: "plaster", tile, tint }), wood = (tint: string): Skin => ({ pic: "planks", tile: 1.5, tint });
const stone = (tint: string, tile = 2.2): Skin => ({ pic: "masonry", tile, tint }), brick = (tint: string, tile = 2.1): Skin => ({ pic: "brick", tile, tint });

const LOOKS: Record<TownId, Look> = {
  medieval: {
    outside: [plaster("#e2cfa6"), plaster("#d3b78a"), plaster("#dccdb0"), plaster("#c99f73")], inside: [plaster("#c4ab84")], core: plaster("#8d7350"), foot: [stone("#cfc6b6"), 0.5],
    roof: { pic: "thatch", tile: 2.4, tint: "#c9b795" }, pitch: 1.05, cover: [0.32, 0.5], high: 2.65, ceiling: 0, timber: "#a08468", framed: true, floor: { pic: "packed", tile: 2.4, tint: "#a68a66" }, paint: ["#c4a27c", "#ad8a66", "#c9b295"], yard: stone("#cdc4b2"),
  },
  hamlet: {
    outside: [stone("#e6dac2"), plaster("#f1e8d6"), stone("#dcccaf"), plaster("#e8d4ae")], inside: [plaster("#ddd2ba"), plaster("#cfd2c4")], core: stone("#c9bda6"), foot: [stone("#cfc2aa"), 0.35],
    roof: { pic: "tiles", tile: 2.4, tint: "#ffffff" }, pitch: 0.75, cover: [0.1, 0.35], high: 2.75, ceiling: 0, timber: "#b59a7c", framed: false, floor: wood("#c2a684"), paint: ["#8fb9c0", "#cf7a62", "#a3bd86", "#e3c592"], yard: stone("#ddcfb4"),
  },
  ww2: {
    outside: [brick("#d8c8bc"), plaster("#cfc3ab"), brick("#c4b0a4"), plaster("#b9b6ac"), plaster("#d6bd94")], inside: [plaster("#c9bfa6"), plaster("#a9b3a4"), plaster("#b7a58f")], core: brick("#c9b4a6"), foot: [stone("#a9a499"), 0.45],
    roof: { pic: "tiles", tile: 2.4, tint: "#a79f9b" }, pitch: 0.85, cover: [0.1, 0.3], high: 5.5, ceiling: 2.8, timber: "#97897b", framed: false, floor: wood("#9d8a76"), paint: ["#8aa598", "#b4c2cd", "#a9786a"], yard: brick("#bba99d"),
  },
  iraq: {
    outside: [plaster("#e3c89c"), plaster("#d5b587"), plaster("#ead6b2"), plaster("#c4b69f")], inside: [plaster("#dccaa8"), plaster("#b9c6bd")], core: plaster("#a08d72", 1.6), foot: [plaster("#bfa27a"), 0],
    roof: plaster("#cdb189"), pitch: 0, cover: [0.22, 0], high: 3.65, ceiling: 3, timber: "#c2a783", framed: false, floor: plaster("#b59c78", 1.8), paint: ["#6fc0c6", "#8fc0e6", "#cf7a5c", "#b3c886"], yard: plaster("#d9bd90"),
  },
};
const BARN = { outside: [wood("#d3b894"), wood("#d08a6c")], inside: [wood("#cbb08c")], core: wood("#a58c70"), high: 3.1, framed: false, ceiling: 0 };

export function lookOf(town: TownId, h: House): Look {
  if (h.kind !== "barn") return LOOKS[town];
  // (Nobody painted barns red in the Middle Ages.)
  return { ...LOOKS[town], ...BARN, ...(town === "medieval" && { outside: [BARN.outside[0]] }) };
}
export const yardLook = (town: TownId) => LOOKS[town];
/** Every wall picture a town needs. */
export const picturesOf = (town: TownId) => {
  const { outside, inside, core, foot, roof, floor, yard } = LOOKS[town];
  // (Boards and plaster are in every town. Straw is for the bales and haystacks of the villages.)
  return [...new Set(["planks", "plaster", ...(town === "hamlet" ? ["thatch"] : []), ...[...outside, ...inside, core, foot[0], roof, floor, yard].map((s) => s.pic)])];
};
/** Pick one of a list for a house, the same every time. */
export const choice = <T>(h: House, list: T[], salt = 0): T => list[(h.seed + salt * 7) % list.length];
