/** Which sound belongs to which gun, weapon, shield and armour. Works from names, so a new fighter needs no extra work. */
import type { Weapon } from "../data/schemas";
import type { Look, Shield, WeaponKind } from "../render/duelLook";

/** The shot, and how much higher or lower it is played. The recordings are of real guns; the nearest relative stands in for the rest. */
export function gunSound({ name, firearm }: Weapon): [sound: string, rate: number] {
  const n = name.toLowerCase(), old = firearm!.lock === "flintlock" || firearm!.lock === "matchlock";
  if (/silence|suppress/.test(n)) return ["gun-silenced", 1];
  if (firearm!.pistol) {
    if (old || firearm!.lock === "percussion") return ["gun-blackpistol", old ? 0.92 : 1.08];
    if (/revolver/.test(n)) return ["gun-revolver", 1];
    return [/1911|\.45/.test(n) ? "gun-45" : "gun-9mm", 1];
  }
  if (old) return ["gun-musket", 1];
  if (firearm!.lock === "percussion") return ["gun-riflemusket", 1];
  if (/shotgun/.test(n)) return ["gun-shotgun", 1];
  if (/thompson/.test(n)) return ["gun-thompson", 1];
  if (/ppsh/.test(n)) return ["gun-ppsh", 1];
  if (/submachine|\bmp ?\d|\bsmg\b/.test(n)) return ["gun-smg", 1];
  // (The AK-74 and its cousins fire a smaller, faster bullet than the AK-47: a sharper crack.)
  if (/ak-?74|type 88/.test(n)) return ["gun-ak", 1.1];
  if (/\bak\b|ak-?47|tabuk/.test(n)) return ["gun-ak", 1];
  if (/ar-?15|\bm16|\bm4|mk ?18/.test(n)) return ["gun-ar", 1];
  if (/\bsks\b/.test(n)) return ["gun-sks", 1];
  if (/arisaka/.test(n)) return ["gun-arisaka", 1];
  if (/mosin|m\/28/.test(n)) return ["gun-mosin", 1];
  if (/winchester|lever/.test(n)) return ["gun-lever", 1];
  if (/lebel|carbine/.test(n)) return ["gun-rifle", 0.92];
  return [(firearm!.burst ?? 1) > 1 ? "gun-ar" : "gun-rifle", 1];
}

/** What is heard of a weapon when it strikes another. */
type Edge = "blade" | "light" | "heavy" | "mace" | "wood";
const isMetal = (name: string) => /mace|hammer|nadziak|steel|iron|bronze/i.test(name);
function edge(kind: WeaponKind, name: string): Edge {
  if (kind === "fists" || /bokken/i.test(name)) return "wood";
  if (kind === "club") return isMetal(name) ? "mace" : "wood";
  if (kind === "butt" || /staff|taiaha/i.test(name)) return "wood";
  if (kind === "shield") return "mace";
  if (kind === "shortsword" || kind === "shortspear" || kind === "bayonet") return "light";
  return kind === "sword" || kind === "saber" ? "blade" : "heavy";
}
/** Weapon on weapon. A man with a spear, an axe or a gun wards off a blow with the wooden part. */
export function clash(kind: WeaponKind, name: string, foe: WeaponKind, foeName: string): string {
  const a = edge(kind, name), shaft = !(foe === "sword" || foe === "saber" || foe === "shortsword" || (foe === "club" && isMetal(foeName)));
  if (a === "wood" || (shaft && a === "mace")) return "clash-wood";
  if (shaft) return "clash-haft";
  return a === "mace" ? "clash-mace" : a === "heavy" ? "clash-heavy" : a === "light" || foe === "shortsword" ? "clash-light" : "clash-blade";
}
export const isBlunt = (kind: WeaponKind, name: string) => ["mace", "wood"].includes(edge(kind, name));

const METAL_SHIELDS: Shield[] = ["round", "dhal", "pelta", "trashlid"], SOFT_SHIELDS: Shield[] = ["oval", "hide", "feathered", "wicker", "cone", "screen", "spined", "mat"];
export const shieldSound = (s: Shield) => (METAL_SHIELDS.includes(s) ? "shield-metal" : SOFT_SHIELDS.includes(s) ? "shield-hide" : "shield-wood");

const METAL_COATS: Look["torso"][] = ["muscle", "banded", "lacquered", "mail", "scale", "plate", "surcoat", "mailplates", "mirrors", "hussar", "kelly", "dendra", "clibanarius", "mingguang", "hauberk"];
export const inMetal = (look: Look) => METAL_COATS.includes(look.torso);

export const swingSound: Record<WeaponKind, string> = {
  sword: "swing-blade", saber: "swing-blade", shortsword: "swing-light", shortspear: "swing-light", bayonet: "swing-spear", spear: "swing-spear", polearm: "swing-spear", javelin: "swing-spear",
  fists: "swing-light", axe: "swing-heavy", greataxe: "swing-heavy", club: "swing-heavy", butt: "swing-heavy", shield: "swing-heavy", bow: "swing-light", longgun: "swing-heavy", pistol: "swing-light",
};
