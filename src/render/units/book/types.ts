import type { Dress } from "../dress";
import type { Flag } from "../flag";

/** One unit's looks. The words are looked for in the unit's name; the first line that fits is used, so put the general case last. */
export type Line = [words: RegExp, flag: Flag, dress: Dress];
/** Lines for each army, by the id of its file. The troop types of the historical battles are under "troops". */
export type Book = Record<string, Line[]>;
