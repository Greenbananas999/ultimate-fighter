/**
 * Works out what a warrior should LOOK like from the data we already have: where they are from,
 * how much armour they wear, what they carry. Nothing here affects a fight.
 * A warrior file can also carry an optional "look" block to override any of these guesses.
 */
import type { Warrior, Weapon } from "../data/schemas";

export type Helmet = "none" | "cap" | "crested" | "kabuto" | "greathelm" | "nasal" | "furcap" | "headdress" | "headband";
export type Shield = "none" | "round" | "tower" | "kite" | "oval";
/** How they carry themselves: drilled and economical, wild and heavy, or light on their feet. */
export type FightStyle = "disciplined" | "wild" | "agile";
export type Armor = "none" | "light" | "medium" | "heavy";

export interface Look {
  cloth: string;
  trim: string;
  metal: string;
  skin: string;
  hair: string;
  helmet: Helmet;
  crest: string | null;
  shield: Shield;
  shieldColor: string;
  cape: string | null;
  beard: boolean;
  /** Covered legs (trousers, hakama, leg armour) instead of bare. */
  trousers: boolean;
  armor: Armor;
  style: FightStyle;
}

/** Recognisable cultures. First match wins; anything else gets a sensible generic soldier. */
const CULTURES: { match: RegExp; look: Partial<Look> }[] = [
  { match: /spart|hoplite|greek|greece|macedon|athen/, look: { cloth: "#8f1d1d", trim: "#c9a24a", metal: "#b58a3c", helmet: "crested", crest: "#b3201f", shield: "round", shieldColor: "#b58a3c", cape: "#8f1d1d", skin: "#c99a73", hair: "#2b1d14" } },
  { match: /roman|legion|rome|praetorian|gladiator/, look: { cloth: "#9a2a22", trim: "#d1b05a", metal: "#aeb4ba", helmet: "crested", crest: "#b3201f", shield: "tower", shieldColor: "#8f1f1c", skin: "#c99a73", hair: "#2b1d14" } },
  { match: /samurai|japan|ronin|ninja|ashigaru/, look: { cloth: "#23263d", trim: "#b3272d", metal: "#34343c", helmet: "kabuto", crest: "#d4af37", skin: "#d9b48f", hair: "#101014" } },
  { match: /viking|norse|berserk|scandinav|dane|saxon|celt|gaul|german/, look: { cloth: "#4a3a2a", trim: "#7a5a3a", metal: "#8d949b", helmet: "none", cape: "#4f3d2b", beard: true, skin: "#e0b895", hair: "#b98a45", shieldColor: "#3d5a80" } },
  { match: /knight|england|english|france|french|crusad|templar|teuton|medieval/, look: { cloth: "#8c1c1c", trim: "#e8e2d0", metal: "#c3c9cf", helmet: "greathelm", crest: "#8c1c1c", skin: "#dcb192", hair: "#5a3d24", shieldColor: "#8c1c1c" } },
  { match: /mongol|steppe|hun|tatar|turk|scyth|cossack/, look: { cloth: "#2c5a86", trim: "#c9a24a", metal: "#70757b", helmet: "furcap", skin: "#c8996b", hair: "#15110e", beard: false, shieldColor: "#6b4a2b" } },
  { match: /aztec|jaguar|eagle warrior|maya|mexic|tenoch|inca/, look: { cloth: "#c8902e", trim: "#2aa39a", metal: "#2e2e33", helmet: "headdress", crest: "#2aa39a", shield: "round", shieldColor: "#2aa39a", skin: "#a8703f", hair: "#0f0d0c" } },
  { match: /zulu|impi|africa|maasai|nubia/, look: { cloth: "#6b4a2b", trim: "#e9e4d8", metal: "#8d949b", helmet: "headband", crest: "#e9e4d8", shield: "oval", shieldColor: "#e9e4d8", skin: "#5a3a26", hair: "#0d0b0a" } },
  { match: /persia|immortal|arab|saracen|mamluk|ottoman|janissar|egypt/, look: { cloth: "#2f6f62", trim: "#d4af37", metal: "#b9a36a", helmet: "cap", crest: null, skin: "#b98a5e", hair: "#17120e", beard: true, shieldColor: "#7a2f2f" } },
  { match: /china|chinese|han |ming|qin|shaolin|korea/, look: { cloth: "#7a1f1f", trim: "#d4af37", metal: "#4a4a50", helmet: "cap", crest: "#b3201f", skin: "#d9b48f", hair: "#101014" } },
];

/** A steady colour picked from the warrior's id, for cultures we don't recognise. */
function hashHue(id: string): number {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

const SHIELD_WORD = /shield|aspis|scutum|buckler|chimalli|isihlangu|pavise|targe/;

/** The way a weapon is drawn and swung. */
export type WeaponKind = "sword" | "saber" | "shortsword" | "axe" | "greataxe" | "club" | "spear" | "shortspear" | "polearm" | "bow" | "javelin" | "shield";

export function weaponKind(name: string, range: Weapon["range"]): WeaponKind {
  const n = name.toLowerCase();
  if (/shield bash|\bbash\b/.test(n) || (SHIELD_WORD.test(n) && range !== "long")) return "shield";
  if (/bow|yumi/.test(n)) return "bow";
  if (range === "long") return "javelin"; // thrown: javelins, darts, assegai, sling stones
  if (/poleaxe|halberd|naginata|glaive|bill\b|tepoztopilli/.test(n)) return "polearm";
  if (/iklwa|stabbing spear/.test(n)) return "shortspear";
  if (/spear|dory|yari|pilum|javelin|lance|pike|sarissa|assegai|trident/.test(n) || range === "mid") return "spear";
  if (/dane axe|great ?axe|two-handed axe|bardiche/.test(n)) return "greataxe";
  if (/axe|tomahawk|francisca/.test(n)) return "axe";
  if (/mace|club|hammer|knobkerrie|iwisa|macuahuitl|morning ?star|flail|cudgel/.test(n)) return "club";
  if (/katana|sabre|saber|scimitar|tachi|shamshir|falchion|kopis|kilij/.test(n)) return "saber";
  if (/gladius|xiphos|seax|dagger|knife|short sword|wakizashi|tanto/.test(n)) return "shortsword";
  return "sword";
}

/** Weapons held in both hands (when there is no shield on the other arm). */
export const TWO_HANDED: WeaponKind[] = ["greataxe", "polearm", "spear", "bow"];

export function lookFor(w: Warrior): Look {
  const text = `${w.id} ${w.name} ${w.origin}`.toLowerCase();
  const culture = CULTURES.find((c) => c.match.test(text))?.look ?? {};
  const armorStat = w.stats.armor;
  const armor: Armor = armorStat >= 78 ? "heavy" : armorStat >= 50 ? "medium" : armorStat >= 22 ? "light" : "none";
  const hue = hashHue(w.id);
  const carriesShield = w.weapons.some((x) => SHIELD_WORD.test(x.name.toLowerCase()));
  const { training, speed, strength } = w.stats;
  const style: FightStyle = training >= 80 ? "disciplined" : strength > speed ? "wild" : "agile";
  const guess: Look = {
    cloth: `hsl(${hue} 45% 30%)`,
    trim: `hsl(${(hue + 40) % 360} 50% 55%)`,
    metal: "#a9afb5",
    skin: "#cfa07a",
    hair: "#2b1d14",
    helmet: armor === "none" ? "none" : armor === "light" ? "cap" : "nasal",
    crest: null,
    shield: "none",
    shieldColor: `hsl(${hue} 45% 30%)`,
    cape: null,
    beard: false,
    trousers: armor === "heavy" || /samurai|japan|viking|norse|berserk|scandinav|knight|england|mongol|steppe|china|persia|arab|ottoman/.test(text),
    armor,
    style,
    ...culture,
  };
  // A shield is only drawn if the warrior actually carries one (or the culture always does).
  if (carriesShield && guess.shield === "none") guess.shield = "round";
  if (!carriesShield && !/aztec|jaguar|zulu|impi/.test(text)) guess.shield = "none";
  return { ...guess, ...(w.look ?? {}) };
}
