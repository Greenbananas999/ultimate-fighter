import type { Warrior } from "./schemas";

const SHIELD_WORD = /shield|aspis|scutum|buckler|chimalli|isihlangu|pavise|targe|dhal/i;
/** Peoples who always carry one, even where their file doesn't say so (the same ones as in src/render/duelLook.ts). */
const ALWAYS = /aztec|jaguar|zulu|impi/i;

/** Does he have a shield on his arm? Read from his weapons, or from the `look` block in his file. */
export const carriesShield = (w: Warrior): boolean =>
  w.look?.shield !== undefined ? w.look.shield !== "none" : w.weapons.some((x) => SHIELD_WORD.test(x.name)) || ALWAYS.test(`${w.id} ${w.name} ${w.origin}`);
