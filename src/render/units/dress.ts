/**
 * What a unit's men look like from the air: a handful of colours, a hat, a shield and a weapon.
 * It is only meant to be recognizable, so every man is built from about 150 triangles.
 */
export type Hat = "none" | "hair" | "cap" | "helm" | "crest" | "corinthian" | "conical" | "pot" | "kettle" | "turban" | "tricorne" | "shako" | "bearskin" | "mitre" | "kepi" | "slouch" | "feathers" | "hood" | "bonnet" | "bork" | "kabuto" | "jingasa" | "fur" | "cuirassier" | "nemes" | "phrygian";
export type Shield = "round" | "big" | "scutum" | "oval" | "kite" | "heater" | "small" | "cowhide" | "feathered" | "square" | "crescent";
export type Weapon = "sword" | "spear" | "pike" | "axe" | "bow" | "crossbow" | "javelin" | "sling" | "musket" | "lance" | "sabre" | "club" | "halberd" | "none";

export interface Dress {
  /** Tunic, coat or robe. */
  cloth: string;
  /** Trousers or bare legs. Left out = bare. */
  legs?: string;
  skin?: string;
  /** Metal, linen or leather over the chest. */
  armour?: string;
  /** Robe or mail down to the shins. */
  long?: boolean;
  hat: Hat;
  hatColor?: string;
  /** Crest, feathers, hat band or plate. */
  plume?: string;
  shield?: Shield;
  shieldColor?: string;
  /** Boss, cross or stripe in the middle of the shield. */
  mark?: string;
  weapon: Weapon;
  /** Crossed belts. */
  belts?: string;
  cape?: string;
  mount?: "horse" | "elephant" | "chariot";
  horse?: string;
  /** Horse cloth, or the tower on an elephant. */
  barding?: string;
}
