/**
 * Flags and dress up to about AD 500. Few of these armies carried flags as we know them, so most of these are made up
 * from emblems they did use on shields, coins and standards. Real: the Roman legions' vexilla and animals, the Spartan
 * lambda, the owl of Athens and the pegasus of Corinth (shields and coins), the Macedonian sun, Egypt's divisions named
 * after gods, the red banners of Han, the Gallic boar, Pompey's lion.
 */
import type { Dress } from "../dress";
import { bands, column, disc, edge, emblem, fill, flag, patch, quarters, star, upright, words, type Emblem } from "../flag";
import type { Book } from "./types";

const GOLD = "#e9bd45", RED = "#a51f1f", BRONZE = "#b98a3e", IRON = "#8d9299", LINEN = "#e6dcc0", PURPLE = "#5a2466", TAN = "#b98b62", DARK = "#6b4a30";

// ── Macedon and the Greeks ──
const sun = (cloth: string, rays: string, trim = rays) => flag("square", "ball", fill(cloth), edge(trim, 0.07), star(rays, 0.5, 0.5, 0.4, 16, 0.42), disc(cloth, 0.5, 0.5, 0.11), disc(rays, 0.5, 0.5, 0.08));
const greek = (cloth: string, color: string, mark: Emblem) => flag("square", "spear", fill(cloth), edge(color, 0.06), emblem(mark, color, 0.76));
const lambda = (cloth: string, color: string) => flag("square", "spear", fill(cloth), edge(color, 0.07), words("Λ", color, 0.95));
const hoplite = (cloth: string, face: string, mark: string, plume = "#7d1f1c"): Dress => ({ cloth, armour: LINEN, hat: "corinthian", hatColor: BRONZE, plume, shield: "big", shieldColor: face, mark, weapon: "spear" });
const phalanx: Dress = { cloth: "#7a3b34", armour: LINEN, hat: "phrygian", hatColor: BRONZE, shield: "round", shieldColor: BRONZE, mark: "#e8d9a0", weapon: "pike" };
const companion: Dress = { cloth: PURPLE, armour: LINEN, hat: "kettle", hatColor: BRONZE, plume: GOLD, cape: "#d9a62e", weapon: "lance", mount: "horse", horse: "#4a3020", barding: "#c9a36a" };
const hypaspist: Dress = { cloth: "#8a2a3a", armour: BRONZE, hat: "crest", hatColor: BRONZE, plume: "#efe6d2", shield: "big", shieldColor: "#d8dadd", mark: GOLD, weapon: "spear" };
const peltast = (cloth: string, shield = "#8d6a45"): Dress => ({ cloth, hat: "phrygian", hatColor: "#7c4a3a", shield: "crescent", shieldColor: shield, weapon: "javelin" });
const archer = (cloth: string, skin = TAN): Dress => ({ cloth, skin, hat: "hair", weapon: "bow" });
const slinger = (cloth: string, skin = TAN): Dress => ({ cloth, skin, hat: "hair", weapon: "sling" });
const rider = (cloth: string, armour: string | undefined, hat: Dress["hat"], hatColor: string, horse: string, more: Partial<Dress> = {}): Dress => ({ cloth, armour, hat, hatColor, weapon: "javelin", mount: "horse", horse, ...more });
const steppe = (cloth: string, horse = "#7b5a3a", more: Partial<Dress> = {}): Dress => ({ cloth, legs: "#5a4734", hat: "fur", hatColor: "#5b3d26", weapon: "bow", mount: "horse", horse, ...more });

const macedon: Book[string] = [
  [/Alexander's Companions|Companion Cavalry/, sun(PURPLE, GOLD), companion],
  [/Coenus's (Squadrons|squadrons)/, sun("#7d1f2c", GOLD), companion],
  [/Dahae/, flag("pennon", "tails", fill("#3d6b8c"), emblem("high-shot", "#f0e2bd", 0.62, 0.3)), steppe("#7a4a35")],
  [/Bactrian/, flag("swallow", "tails", bands("#8c2f22", "#d9a441"), emblem("horse-head", "#2c1a12", 0.7, 0.35)), steppe("#a8562f", "#8a6a45", { weapon: "lance", armour: "#8f8a7c" })],
  [/Hypaspists/, sun("#e9e2cf", "#7d1f2c"), hypaspist],
  [/Coenus/, sun("#1f4f86", GOLD), phalanx],
  [/Perdiccas/, sun("#a51f1f", "#f2ead6"), phalanx],
  [/Meleager/, sun("#2f6b3c", GOLD), phalanx],
  [/Craterus/, sun("#22262e", GOLD), phalanx],
  [/Phalanx/, sun("#1f4f86", GOLD), phalanx],
  [/Thessalian/, flag("swallow", "ball", fill("#5d2a78"), edge("#f2ead6", 0.05), emblem("horse-head", "#f2ead6", 0.78, 0.36)), rider("#5d2a78", LINEN, "kettle", BRONZE, "#33251c", { cape: "#6b3f86", weapon: "lance" })],
  [/Greek Allied Cavalry/, flag("swallow", "ball", fill("#e8e0cc"), edge("#1f4f86", 0.07), emblem("horse-head", "#1f4f86", 0.76, 0.36)), rider("#e0d6bd", undefined, "kettle", BRONZE, "#6d4a2f")],
  [/Scouts/, flag("pennon", "spear", fill("#c9572a"), emblem("horse-head", "#f7ead0", 0.6, 0.27)), rider("#c07a4a", undefined, "kettle", "#cfc3a3", "#8a6542", { weapon: "lance" })],
  [/Mercenary/, greek("#8a5a1f", "#f4e8c8", "trident"), hoplite("#8d6a45", "#8a5a1f", "#f4e8c8", "#2b2b2b")],
  [/Hoplites/, greek("#1f4f86", "#f2ead6", "greek-sphinx"), hoplite("#c8bfa6", "#1f4f86", "#f2ead6")],
  [/Agrianian/, flag("pennon", "spear", bands("#d8b24a", "#6b2f24"), emblem("spears", "#23180f", 0.62, 0.28)), peltast("#a86a3a")],
  [/Cretan|Archers/, greek("#e9dfc4", "#8e2a1e", "minotaur"), archer("#d9cba8")],
  [/Thracian/, flag("swallow", "spear", fill("#3f2a5c"), emblem("falcon-moon", "#e8d28a", 0.74, 0.36)), { ...peltast("#6b4a6a", "#a8482f"), cape: "#7a4a35" }],
];

// ── Rome ──
/** A red cloth on a crossbar, gold letters, the legion's own animal, an eagle on top. */
const legion = (number: string, mark: Emblem, cloth = RED) => flag("hung", "eagle", fill(cloth), edge(GOLD, 0.07), emblem(mark, GOLD, 0.6, 0.5, 0.4), words(number, GOLD, 0.24, 0.5, 0.82));
const auxilia = (mark: Emblem, cloth: string, color = GOLD) => flag("hung", "ball", fill(cloth), edge(color, 0.06), emblem(mark, color, 0.76));
const legionary: Dress = { cloth: "#9e2b25", armour: IRON, hat: "helm", hatColor: "#b08a4a", shield: "scutum", shieldColor: "#a8261f", mark: GOLD, weapon: "sword" };
const veteran: Dress = { ...legionary, hat: "crest", plume: "#1f1b19" };
const lightFoot: Dress = { cloth: "#b9a27a", hat: "cap", hatColor: "#7b5a3a", shield: "oval", shieldColor: "#6b7f4a", mark: "#d8c48c", weapon: "javelin" };
const gallicRider = rider("#4f7a4a", IRON, "helm", BRONZE, "#5a3b26", { legs: "#8a5a3a", shield: "oval", shieldColor: "#3f6b8a", mark: GOLD, weapon: "spear" });
const germanRider = rider("#5d5340", undefined, "hair", "#c79a52", "#3a2a1f", { legs: "#6b5a42", cape: "#4a3a2a", shield: "oval", shieldColor: "#a33a2a", mark: "#efe2c2", weapon: "spear" });
const caesar: Book[string] = [
  [/\|Legions III and V/, legion("III · V", "elephant"), legionary],
  [/\|Legions II and VI/, legion("II · VI", "wolf-head"), legionary],
  [/\|Legions XXI/, legion("XXI", "capricorn"), legionary],
  [/\|Legion XXX/, legion("LEG XXX", "trident"), legionary],
  [/Third Line/i, flag("hung", "eagle", fill(RED), edge(GOLD, 0.07), emblem("laurels", GOLD, 0.8), words("III", GOLD, 0.3)), legionary],
  [/Fourth Line/i, flag("hung", "eagle", fill("#5c1518"), edge(GOLD, 0.07), emblem("laurels", GOLD, 0.8), words("IV", GOLD, 0.3)), veteran],
  [/Legio X\b|Legio X Equestris/, legion("LEG X", "charging-bull"), veteran],
  [/Legio VII\b/, legion("LEG VII", "charging-bull"), legionary],
  [/Legio VIII\b/, legion("LEG VIII", "charging-bull"), legionary],
  [/Legio IX\b/, legion("LEG IX", "charging-bull"), legionary],
  [/XIII and VI|Legio XIII\b/, legion("LEG XIII", "lion"), legionary],
  [/XI and XII|Legio XII\b/, legion("LEG XII", "lightning-trio"), legionary],
  [/Legio XI\b/, legion("LEG XI", "trident"), legionary],
  [/Legio XIV\b/, legion("LEG XIV", "capricorn"), legionary],
  [/Legio XV\b/, legion("LEG XV", "sun"), legionary],
  [/Legio VI\b/, legion("LEG VI", "wolf-head"), legionary],
  [/German/, auxilia("wolf-howl", "#2d2a26", "#e6dcc0"), germanRider],
  [/Commius|Gallic|Riders/, auxilia("horse-head", "#2f5d3a"), gallicRider],
  [/Cretan/, auxilia("minotaur", "#e9dfc4", "#8e2a1e"), archer("#d9cba8")],
  [/Archers/, auxilia("high-shot", "#27497a"), archer("#7a8a9a")],
  [/Slingers/, auxilia("sling", "#c98a2e", "#3a2413"), slinger("#cdbb95")],
  [/./, auxilia("spears", "#4d6b3a"), lightFoot],
];

// ── Carthage and Hannibal's allies ──
/** The sign of the goddess Tanit: a triangle, a bar and a disc. */
const tanit = (color: string) => [emblemless(color)];
function emblemless(color: string) {
  return (g: CanvasRenderingContext2D, w: number, h: number) => {
    disc(color, 0.5, 0.26, 0.12)(g, w, h);
    patch(color, 0.28, 0.4, 0.44, 0.07)(g, w, h);
    g.beginPath();
    g.moveTo(w * 0.5, h * 0.44);
    g.lineTo(w * 0.72, h * 0.88);
    g.lineTo(w * 0.28, h * 0.88);
    g.fill();
  };
}
const punic = (cloth: string, color: string) => flag("square", "ball", fill(cloth), edge(color, 0.06), ...tanit(color));
const libyan: Dress = { cloth: "#b53a2c", armour: "#a7abb0", hat: "helm", hatColor: BRONZE, plume: "#8e1f1a", shield: "oval", shieldColor: "#e2d6b8", mark: "#8e1f1a", weapon: "spear" };
const gaul = (cloth: string, shield: string, mark = GOLD): Dress => ({ cloth, legs: "#7a5f3a", skin: "#d8a884", hat: "hair", hatColor: "#c98a3f", shield: "oval", shieldColor: shield, mark, weapon: "sword" });
const iberian: Dress = { cloth: "#efe8da", hat: "cap", hatColor: "#7b4a33", plume: "#a51f1f", shield: "oval", shieldColor: "#b0402c", mark: "#efe2c2", weapon: "sword" };
const numidian = rider("#e8dcc0", undefined, "hair", "#1d1613", "#7d5a3a", { skin: "#8a5a3a", shield: "small", shieldColor: "#b08a5a" });
const elephants = (barding: string): Dress => ({ cloth: "#b53a2c", skin: DARK, hat: "cap", hatColor: BRONZE, weapon: "javelin", mount: "elephant", horse: "#77716a", barding });
const punicHorse = rider("#8e2f6a", BRONZE, "crest", BRONZE, "#2f2219", { plume: "#efe2c2", shield: "round", shieldColor: "#e2d6b8", mark: "#8e2f6a", weapon: "lance" });
const hannibal: Book[string] = [
  [/Elephants \(Right|Elephants/, flag("square", "ball", fill("#5a2466"), edge(GOLD, 0.06), emblem("elephant", GOLD, 0.8)), elephants("#5a2466")],
  [/Libyan|Old Guard|old guard/, punic("#7a1d4a", GOLD), libyan],
  [/Boii/, flag("swallow", "spear", bands("#2f5d3a", "#d8b24a", "#2f5d3a"), emblem("boar", "#22160d", 0.7, 0.36)), gaul("#4f7a4a", "#7a2f24")],
  [/Insubres|Ligurians|Ligurian/, flag("swallow", "spear", bands("#8a4a1f", "#e8d9a8", "#8a4a1f"), emblem("light-thorny-triskelion", "#22160d", 0.7, 0.36)), gaul("#a8683a", "#2f5d7a")],
  [/Iberian.*(Cavalry|horse)/, flag("swallow", "spear", fill("#efe8da"), edge("#a51f1f", 0.08), emblem("horse-head", "#a51f1f", 0.7, 0.36)), rider("#efe8da", undefined, "helm", BRONZE, "#5a3b26", { shield: "small", shieldColor: "#b0402c", weapon: "spear" })],
  [/Iberian/, flag("square", "spear", fill("#efe8da"), edge("#a51f1f", 0.1), emblem("bull-horns", "#a51f1f", 0.72)), iberian],
  [/Balearic/, flag("pennon", "spear", fill("#2f7f86"), emblem("sling", "#f4e8c8", 0.62, 0.28)), slinger("#cdbb95")],
  [/Javelin|Moorish Javelin/, flag("pennon", "spear", fill("#d9a441"), emblem("spears", "#4a2413", 0.62, 0.28)), { cloth: "#e0cfa8", skin: "#8a5a3a", hat: "hair", shield: "small", shieldColor: "#9a6a3f", weapon: "javelin" }],
  [/Citizens/, punic("#f0e6d0", "#7a1d4a"), { cloth: "#f0e6d0", armour: LINEN, hat: "helm", hatColor: BRONZE, shield: "big", shieldColor: "#f0e6d0", mark: "#7a1d4a", weapon: "spear" }],
  [/Levies/, punic("#c9782f", "#2c1a12"), { cloth: "#c49a62", skin: "#8a5a3a", hat: "cap", hatColor: "#7a4a33", shield: "oval", shieldColor: "#c9782f", weapon: "spear" }],
  [/Gallic/, flag("swallow", "spear", bands("#7a2f24", "#d8b24a"), emblem("boar-ensign", "#22160d", 0.7, 0.36)), gallicRider],
  [/Numidian/, flag("pennon", "tails", fill("#f1e6cb"), emblem("horse-head", "#8a3a1f", 0.62, 0.28)), numidian],
  [/./, flag("swallow", "ball", fill("#7a1d4a"), edge(GOLD, 0.06), emblem("palm-tree", GOLD, 0.74, 0.36)), punicHorse],
];

// ── Everyone else ──
const GAUL_CLOAKS: Dress = gaul("#7a5f86", "#2f5d3a");
const tribe = (a: string, b: string, mark: Emblem, color = "#22160d") => flag("square", "spear", quarters(a, b, b, a), emblem(mark, color, 0.74));
const chariot = (cloth: string): Dress => ({ cloth: "#f2ecdd", skin: "#9a6038", armour: cloth, hat: "nemes", hatColor: cloth, weapon: "bow", mount: "chariot", horse: "#6a4228", barding: cloth });
const egyptian = (stripe: string): Dress => ({ cloth: "#f2ecdd", skin: "#9a6038", hat: "hair", hatColor: "#1d1613", shield: "oval", shieldColor: "#e8dcc0", mark: stripe, weapon: "spear" });
const god = (cloth: string, color: string, mark: Emblem, shape: "square" | "swallow" = "square") => flag(shape, "ball", fill(cloth), patch(color, 0, 0, 1, 0.09), patch(color, 0, 0.91, 1, 0.09), emblem(mark, color, 0.72, shape === "square" ? 0.5 : 0.36));
const AMUN = god("#1f5a8c", GOLD, "ram-profile"), RE = god("#c8472c", "#ffe08a", "egyptian-bird"), PTAH = god("#1f7a5a", "#f4e8c8", "ankh"), SET = god("#7a2f1f", "#f0c26a", "anubis");
const han = (text: string, cloth = "#b3241c", color = "#f4d780") => flag("tall", "spear", fill(cloth), edge(color, 0.03), column(text, color, 0.38));
const hanMan = (weapon: Dress["weapon"], more: Partial<Dress> = {}): Dress => ({ cloth: "#a3362a", legs: "#6b5a42", armour: "#4a4440", hat: "helm", hatColor: "#4a4440", plume: "#c8302a", weapon, ...more });
const spartan: Dress = { ...hoplite("#a51f1f", "#c79a45", "#8e1a1a"), armour: BRONZE, cape: "#a51f1f" };
const hun = (cloth: string, a: string, b: string, mark: Emblem) => flag("swallow", "tails", bands(a, b, a), emblem(mark, cloth, 0.7, 0.34));
const goth = (cloth: string, shield: string): Dress => ({ cloth, legs: "#6b5a42", skin: "#dcb090", hat: "hair", hatColor: "#c79a52", shield: "round", shieldColor: shield, mark: "#d9dadb", weapon: "spear" });

export const ANCIENT: Book = {
  "alexander-macedon": macedon,
  "alexander-hydaspes": macedon,
  "caesar-rome": caesar,
  "caesar-britain": caesar,
  "caesar-pharsalus": caesar,
  "hannibal-carthage": hannibal,
  "hannibal-zama": hannibal,
  "pausanias-greeks": [
    [/Spartiates/, lambda("#a51f1f", "#f2e3b6"), spartan],
    [/Perioikoi/, lambda("#f0e6cf", "#a51f1f"), { ...spartan, cape: undefined, armour: LINEN }],
    [/Tegeans/, greek("#2f6b3c", "#f2ead6", "stag-head"), hoplite("#c8bfa6", "#2f6b3c", "#f2ead6")],
    [/Athenians and/, greek("#efe6d0", "#1f4f86", "owl"), hoplite("#d8cdb2", "#efe6d0", "#1f4f86", "#1f4f86")],
    [/Athenian Archers/, flag("pennon", "spear", fill("#1f4f86"), emblem("high-shot", "#f2ead6", 0.6, 0.28)), archer("#7f97ad")],
    [/Athenians/, greek("#1f4f86", "#f2ead6", "owl"), hoplite("#d8cdb2", "#1f4f86", "#f2ead6", "#1f4f86")],
    [/Corinthians/, greek("#e0c15a", "#5a2466", "pegasus"), hoplite("#d8cdb2", "#e0c15a", "#5a2466", "#5a2466")],
    [/Megarians/, greek("#1f7a7a", "#f2ead6", "harp"), hoplite("#d8cdb2", "#1f7a7a", "#f2ead6")],
    [/Peloponnesian/, greek("#7a3b24", "#f4e0a8", "wolf-head"), hoplite("#c8bfa6", "#7a3b24", "#f4e0a8")],
    [/Island/, greek("#2a7fa8", "#f2ead6", "sea-turtle"), hoplite("#c8bfa6", "#2a7fa8", "#f2ead6")],
    [/./, flag("pennon", "spear", fill("#8a6a45"), words("Λ", "#f2e3b6", 0.62, 0.26)), { cloth: "#a58a64", hat: "phrygian", hatColor: "#7b5a3a", weapon: "javelin" }],
  ],
  "pyrrhus-epirus": [
    [/Agema/, flag("swallow", "ball", fill("#1f3f77"), edge(GOLD, 0.07), emblem("eagle-emblem", GOLD, 0.76, 0.36)), { ...companion, cloth: "#1f3f77", cape: "#e9e2cf" }],
    [/Thessalian/, macedon[10][1], macedon[10][2]],
    [/Horse/, flag("swallow", "ball", fill("#e8e0cc"), edge("#1f3f77", 0.07), emblem("horse-head", "#1f3f77", 0.76, 0.36)), rider("#c8bfa6", undefined, "kettle", BRONZE, "#6d4a2f", { shield: "round", shieldColor: "#1f3f77" })],
    [/Elephants/, flag("square", "ball", fill("#8e1f2a"), edge(GOLD, 0.07), emblem("elephant", GOLD, 0.8)), elephants("#8e1f2a")],
    [/Hypaspists/, sun("#e9e2cf", "#1f3f77"), hypaspist],
    [/Molossians/, greek("#1f3f77", GOLD, "eagle-emblem"), phalanx],
    [/Chaonians/, greek("#7d1f2c", GOLD, "oak-leaf"), phalanx],
    [/Thesprotians/, greek("#2f6b3c", "#f2ead6", "lightning-trio"), phalanx],
    [/Macedonian/, sun("#22262e", GOLD), phalanx],
    [/Tarentine/, greek("#efe6d0", "#1f6f9a", "dolphin"), { ...hoplite("#f0e8d8", "#e8edf0", "#1f6f9a"), weapon: "pike" }],
    [/Peltasts/, flag("swallow", "spear", fill("#3f2a5c"), emblem("falcon-moon", "#e8d28a", 0.74, 0.36)), peltast("#8a5a3a")],
    [/Archers/, flag("pennon", "spear", fill("#8e2a1e"), emblem("high-shot", "#f2ead6", 0.6, 0.28)), archer("#cdbb95")],
    [/./, flag("pennon", "spear", fill("#2f7f86"), emblem("sling", "#f4e8c8", 0.62, 0.28)), slinger("#b9a27a")],
  ],
  "ramesses-egypt": [
    [/Pharaoh/, flag("swallow", "ball", fill("#142a5c"), edge(GOLD, 0.08), emblem("eye-of-horus", GOLD, 0.82, 0.38)), chariot("#d8a92e")],
    [/Archers of Amun/, god("#1f5a8c", GOLD, "high-shot"), { ...egyptian("#1f5a8c"), shield: undefined, weapon: "bow" }],
    [/Archers/, god("#1f7a5a", "#f4e8c8", "high-shot"), { ...egyptian("#1f7a5a"), shield: undefined, weapon: "bow" }],
    [/Chariots of Amun/, god("#1f5a8c", GOLD, "ram-profile", "swallow"), chariot("#1f5a8c")],
    [/Chariots of Re/, god("#c8472c", "#ffe08a", "egyptian-bird", "swallow"), chariot("#c8472c")],
    [/Chariots of Ptah/, god("#1f7a5a", "#f4e8c8", "ankh", "swallow"), chariot("#1f7a5a")],
    [/Chariots/, god("#7a2f1f", "#f0c26a", "anubis", "swallow"), chariot("#7a2f1f")],
    [/Sherden/, god("#e8dcc0", "#8e2a1e", "bull-horns"), { cloth: "#f2ecdd", armour: "#b98a3e", hat: "conical", hatColor: BRONZE, shield: "round", shieldColor: "#b98a3e", mark: "#e8dcc0", weapon: "sword" }],
    [/Ne'arin/, god("#5a3f86", GOLD, "scarab-beetle"), egyptian("#5a3f86")],
    [/Amun/, AMUN, egyptian("#1f5a8c")],
    [/\bRe\b/, RE, egyptian("#c8472c")],
    [/Ptah/, PTAH, egyptian("#1f7a5a")],
    [/./, SET, egyptian("#7a2f1f")],
  ],
  "han-xin-han": [
    [/Guard/, han("韓信"), hanMan("halberd", { cape: "#7a1c18", armour: "#3a3634" })],
    [/Riverbank.*Right/, han("漢", "#1f1f22", "#e9d9a8"), hanMan("spear", { shield: "square", shieldColor: "#7a2f24" })],
    [/Riverbank/, han("漢", "#f0e4c4", "#8e1f1a"), hanMan("spear", { shield: "square", shieldColor: "#7a2f24" })],
    [/Halberds/, han("漢"), hanMan("halberd")],
    [/Spears/, han("漢", "#8a5a1f", "#fff0c4"), hanMan("spear")],
    [/Crossbowmen/, han("弩"), hanMan("crossbow", { armour: undefined, hat: "hair" })],
    [/Red Banner/, flag("wide", "spear", fill("#c5221b"), edge("#f4d780", 0.06), words("漢", "#f4d780", 0.8, 0.25)), hanMan("lance", { mount: "horse", horse: "#6a4228" })],
    [/./, flag("wide", "spear", fill("#22222a"), edge("#c5221b", 0.08), words("騎", "#f4d780", 0.8, 0.25)), hanMan("lance", { cloth: "#5a4a42", mount: "horse", horse: "#8a6542" })],
  ],
  "vercingetorix-gauls": [
    [/Arverni/, tribe("#d8a92e", "#8e2a1e", "boar"), gaul("#b98a2e", "#8e2a1e")],
    [/Bituriges/, tribe("#2f5d7a", "#e8d9a8", "wolf-head"), gaul("#4a708c", "#2f5d7a")],
    [/Carnutes/, tribe("#2f6b3c", "#d8b24a", "heavy-thorny-triskelion"), gaul("#5a7a3f", "#2f6b3c")],
    [/Aedui/, tribe("#e8dcc0", "#a5402a", "stag-head"), gaul("#a5603a", "#e8dcc0", "#a5402a")],
    [/Vercassivellaunus/, tribe("#1f1f22", "#d8a92e", "boar-ensign", "#f4e8c8"), { ...gaul("#5a4a42", "#1f1f22"), armour: IRON, hat: "helm", hatColor: BRONZE }],
    [/Cadurci/, tribe("#c9672a", "#5a3a24", "bull-horns", "#f4e8c8"), gaul("#c98a4a", "#c9672a")],
    [/Sworn/, flag("swallow", "ball", fill("#7a1d3a"), edge(GOLD, 0.08), emblem("horse-head", GOLD, 0.74, 0.36)), { ...gallicRider, cape: "#7a1d3a" }],
    [/Horse/, flag("swallow", "spear", bands("#2f5d3a", "#d8b24a"), emblem("horse-head", "#22160d", 0.7, 0.36)), gallicRider],
    [/Archers/, flag("pennon", "spear", fill("#5a7a3f"), emblem("high-shot", "#f4e8c8", 0.6, 0.28)), { ...GAUL_CLOAKS, shield: undefined, weapon: "bow" }],
    [/./, flag("pennon", "spear", fill("#a5603a"), emblem("spears", "#f4e8c8", 0.6, 0.28)), { ...gaul("#8a7a5a", "#5a3a24"), weapon: "javelin" }],
  ],
  "attila-huns": [
    [/Household/, hun("#1c1410", "#d8a92e", "#8e1f1a", "falcon-moon"), steppe("#8e1f2a", "#2b211b", { armour: "#a8894a", weapon: "sword" })],
    [/Archers IV/, hun("#1c1410", "#7a5a86", "#e8dcc0", "high-shot"), steppe("#7a5a86")],
    [/Archers III/, hun("#1c1410", "#3f7a4a", "#e8dcc0", "high-shot"), steppe("#4f6b3f", "#9a7a52")],
    [/Archers II/, hun("#1c1410", "#2f6b8c", "#e8dcc0", "high-shot"), steppe("#3f6076", "#5a3f2a")],
    [/Archers/, hun("#1c1410", "#b5492a", "#e8dcc0", "high-shot"), steppe("#8a4a30")],
    [/Ostrogoth Lancers/, flag("swallow", "ball", fill("#1f4f3a"), edge(GOLD, 0.07), emblem("eagle-emblem", GOLD, 0.76, 0.36)), rider("#3f5a4a", IRON, "conical", IRON, "#3a2a1f", { legs: "#6b5a42", weapon: "lance", shield: "round", shieldColor: "#1f4f3a" })],
    [/Ostrogoth/, flag("square", "spear", fill("#1f4f3a"), edge(GOLD, 0.07), emblem("eagle-emblem", GOLD, 0.8)), goth("#5a7a5a", "#1f4f3a")],
    [/Gepids/, flag("square", "spear", fill("#6b2430"), edge("#e8dcc0", 0.07), emblem("boar", "#e8dcc0", 0.78)), goth("#8a4a4a", "#6b2430")],
    [/./, flag("square", "spear", upright("#3a4a6b", "#c9b27a", "#3a4a6b"), emblem("wolf-howl", "#1c1410", 0.8)), { ...goth("#6b7086", "#3a4a6b"), weapon: "axe" }],
  ],
  troops: [
    // The armies the great generals fought in the History Lab.
    [/persian-horse/, flag("swallow", "ball", fill("#7a2468"), edge(GOLD, 0.08), emblem("horse-head", GOLD, 0.72, 0.36)), rider("#b5653a", "#8f8a5a", "hood", "#d9a441", "#6a4228", { legs: "#7a2468", weapon: "javelin" })],
    [/bactrian-horse/, macedon[3][1], macedon[3][2]],
    [/persian-guard/, flag("square", "ball", fill("#a51f2a"), edge(GOLD, 0.09), emblem("hawk-emblem", GOLD, 0.8)), { cloth: "#c98a2e", long: true, legs: "#7a2468", skin: "#a8744c", hat: "hood", hatColor: "#c98a2e", shield: "oval", shieldColor: "#b58a4a", mark: "#7a2468", weapon: "spear" }],
    [/kardakes/, flag("square", "spear", quarters("#1f5a8c", "#d9a441", "#d9a441", "#1f5a8c"), emblem("griffin-symbol", "#2a140c", 0.8)), { cloth: "#4a6f94", legs: "#8a5a2f", skin: "#a8744c", hat: "hood", hatColor: "#d9a441", shield: "round", shieldColor: "#1f5a8c", mark: GOLD, weapon: "spear" }],
    [/persian-levy/, flag("square", "spear", bands("#c9672a", "#f0e2bd", "#2f6b6b"), emblem("bull", "#2a140c", 0.8)), { cloth: "#b99a6a", long: true, skin: "#a8744c", hat: "cap", hatColor: "#7a4a33", shield: "square", shieldColor: "#a58452", weapon: "spear" }],
    [/persian-archers/, flag("pennon", "spear", fill("#2f6b6b"), emblem("high-shot", "#f0e2bd", 0.6, 0.28)), { cloth: "#a85a7a", long: true, skin: "#a8744c", hat: "hood", hatColor: "#d9c08a", weapon: "bow" }],
    [/scythed-chariots/, flag("swallow", "ball", fill("#22222a"), edge(GOLD, 0.08), emblem("scythe", GOLD, 0.76, 0.36)), { ...chariot("#a51f2a"), cloth: "#c98a2e", hat: "hood", hatColor: "#c98a2e", weapon: "spear" }],
    [/indian-chariots/, flag("swallow", "ball", fill("#e08a1f"), edge("#7a1d1d", 0.08), emblem("chariot", "#7a1d1d", 0.7, 0.36)), { ...chariot("#e08a1f"), hat: "turban", hatColor: "#f2ecdd", skin: "#7a4a2f" }],
    [/indian-horse/, flag("swallow", "ball", fill("#1f7a5a"), edge("#f2c84b", 0.08), emblem("horse-head", "#f2c84b", 0.72, 0.36)), rider("#f2ecdd", undefined, "turban", "#1f7a5a", "#8a6542", { skin: "#7a4a2f", shield: "small", shieldColor: "#1f7a5a" })],
    [/indian-foot/, flag("square", "ball", bands("#e08a1f", "#f2ecdd", "#7a1d1d"), emblem("lotus", "#7a1d1d", 0.5)), { cloth: "#f2ecdd", skin: "#7a4a2f", hat: "turban", hatColor: "#e08a1f", weapon: "bow" }],
    [/war-elephants.*(left\)|right\))|young-elephants/, hannibal[0][1], hannibal[0][2]],
    [/war-elephants/, flag("square", "ball", fill("#b3281f"), edge("#f2c84b", 0.08), emblem("elephant-head", "#f2c84b", 0.8)), { ...elephants("#b3281f"), cloth: "#f2ecdd", hat: "turban", hatColor: "#e08a1f", skin: "#7a4a2f" }],
    [/roman-legion.*(rear|right centre)/, flag("hung", "eagle", fill(RED), edge(GOLD, 0.07), emblem("wolf-head", GOLD, 0.76)), legionary],
    [/roman-legion/, flag("hung", "eagle", fill(RED), edge(GOLD, 0.07), emblem("eagle-emblem", GOLD, 0.8)), legionary],
    [/allied-legion/, flag("hung", "ball", fill("#e6dcc0"), edge("#7a1d1d", 0.07), emblem("bull-horns", "#7a1d1d", 0.74)), { ...legionary, cloth: "#d8cba8", shieldColor: "#d8cba8", mark: "#7a1d1d" }],
    [/scipio-veterans.*VI/, legion("LEG VI", "wolf-head"), veteran],
    [/scipio-veterans/, legion("LEG V", "eagle-emblem"), veteran],
    [/velites/, flag("pennon", "spear", fill(RED), emblem("wolf-howl", GOLD, 0.62, 0.28)), { cloth: "#c8b48a", hat: "cap", hatColor: "#6b5a4a", shield: "round", shieldColor: "#a8261f", weapon: "javelin" }],
    [/roman-horse/, flag("hung", "ball", fill(PURPLE), edge(GOLD, 0.07), emblem("horse-head", GOLD, 0.76)), rider("#efe6d2", "#9a7a4a", "crest", BRONZE, "#5a3b26", { plume: "#efe6d2", cape: "#8e1f1a", shield: "round", shieldColor: "#a8261f", weapon: "spear" })],
    [/carthage-citizens.*levies/, punic("#c9782f", "#2c1a12"), hannibal[8][2]],
    [/carthage-citizens/, hannibal[7][1], hannibal[7][2]],
    [/carthage-horse/, hannibal[11][1], hannibal[11][2]],
    [/helvetian.*Boii/, hannibal[2][1], hannibal[2][2]],
    [/helvetian.*Tulingi/, tribe("#5a3a24", "#c9b27a", "wolf-head", "#f4e8c8"), gaul("#8a7a5a", "#5a3a24")],
    [/helvetian/, tribe("#a5281f", "#efe2c2", "bear-head"), gaul("#a55a3a", "#a5281f")],
    [/pompeian-horse/, flag("hung", "ball", fill("#1f3f77"), edge(GOLD, 0.07), emblem("horse-head", GOLD, 0.76)), rider("#4a6a94", "#9a7a4a", "helm", BRONZE, "#5a3b26", { shield: "oval", shieldColor: "#1f3f77", weapon: "spear" })],
    [/pompeian-veterans/, legion("PRIMA", "lion", "#1f3f77"), { ...veteran, cloth: "#3f5f8c", shieldColor: "#1f3f77" }],
    [/pompeian/, flag("hung", "eagle", fill("#1f3f77"), edge(GOLD, 0.07), emblem("lion", GOLD, 0.78)), { ...legionary, cloth: "#3f5f8c", shieldColor: "#1f3f77" }],
    [/afghan-foot.*Numidian/, flag("pennon", "tails", fill("#f1e6cb"), emblem("palm-tree", "#8a3a1f", 0.62, 0.28)), hannibal[6][2]],
  ],
};
