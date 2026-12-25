/**
 * Flags and dress from 1757 to 1863. Most of these are real patterns: Prussian eagles, the British king's and regimental
 * colors, the French flags of 1804 with their regiment's number, the white crosses of the old French army, the clover
 * badges of Hancock's corps, the Irish harp and the battle flag of Lee's army.
 * Made up: colors for American brigades of 1776 to 1781 whose own are lost, and the exact shades of many facings.
 */
import type { Dress } from "../dress";
import { bands, canton, cross, diamond, disc, each, edge, emblem, fill, flag, patch, quarters, saltire, star, upright, words, type Emblem, type Flag } from "../flag";
import { grandUnion, headquarters, southernCross, starRows, starsAndStripes, tricolore, union } from "./nations";
import type { Book } from "./types";

const GOLD = "#e9bd45", WHITE = "#f1ede2", BLACK = "#1d1d20", RED = "#b3202a", NAVY = "#23407f", BUFF = "#d9b984";
type Paint = Flag["paint"][number];

const soldier = (coat: string, facing: string, hat: Dress["hat"], more: Partial<Dress> = {}): Dress => ({ cloth: coat, legs: WHITE, hat, hatColor: "#1d1d20", plume: facing, belts: "#f1ede2", weapon: "musket", ...more });
const trooper = (coat: string, hat: Dress["hat"], horse: string, more: Partial<Dress> = {}): Dress => ({ cloth: coat, legs: WHITE, hat, hatColor: "#1d1d20", plume: "#c9402f", weapon: "sabre", mount: "horse", horse, ...more });
const guns = (cloth: string, color: string, mark: Emblem = "pirate-cannon") => flag("flag", "spear", fill(cloth), edge(color, 0.05), emblem(mark, color, 0.72));
const crew = (coat: string, hat: Dress["hat"], more: Partial<Dress> = {}): Dress => ({ ...soldier(coat, RED, hat), weapon: "none", ...more });

// ── The American Revolution ──
/** A regimental color: the facing color, the union in the corner, and a wreath in the middle. */
const british = (field: string, text: string, ireland = false) => flag("flag", "spear", fill(field), canton(union(ireland), 0.42, 0.46), emblem("laurels", field === "#2f3f6b" || field === "#1f4f3a" || field === BLACK || field === "#8e1f3a" ? GOLD : "#7a2f1f", 0.56, 0.62, 0.55), words(text, field === "#2f3f6b" || field === "#1f4f3a" || field === BLACK || field === "#8e1f3a" ? GOLD : "#7a2f1f", 0.2, 0.62, 0.55));
const kings = (ireland = false) => flag("flag", "spear", ...union(ireland));
const redcoat = (facing: string, more: Partial<Dress> = {}) => soldier("#b02a2a", facing, "tricorne", more);
const hessian = (corner: string) => flag("square", "spear", fill(WHITE), saltire(corner, 0.26), disc(WHITE, 0.5, 0.5, 0.34), emblem("lion", "#b3402a", 0.42), emblem("laurels", "#4f7a3a", 0.66));
const color = (field: string, mark: Emblem, ink = WHITE) => flag("flag", "spear", fill(field), emblem(mark, ink, 0.72));
const cantoned = (field: string, mark: Emblem, ink: string) => flag("flag", "spear", fill(field), canton([fill(NAVY), starRows(4, 3, 0.13)], 0.4, 0.44), emblem(mark, ink, 0.56, 0.66, 0.56));
const pine = flag("flag", "spear", fill(RED), patch(WHITE, 0, 0, 0.42, 0.46), emblem("pine-tree", "#2f6b3c", 0.42, 0.21, 0.23));
const rattlesnake = flag("flag", "spear", fill("#f0c62e"), emblem("snake", "#4a5a2a", 0.66, 0.5, 0.42), patch("#2a2a1a", 0.24, 0.84, 0.52, 0.05));
const continental = (coat: string, facing: string, more: Partial<Dress> = {}) => soldier(coat, facing, "tricorne", more);
const hunter: Dress = { cloth: "#b58f5a", legs: "#8a6a45", hat: "slouch", hatColor: "#4a3524", weapon: "musket" };
/** The old French army: a white cross with each regiment's own colors in the corners. */
const royal = (a: string, b = a) => flag("square", "spear", quarters(a, b, b, a), cross(WHITE, 0.24), each([[0.5, 0.5]], (x, y) => emblem("fleur-de-lys", GOLD, 0.2, x, y)));
const whitecoat = (facing: string) => soldier("#ece7d8", facing, "tricorne");
const dragoon1778 = trooper("#2f4a7a", "helm", "#6a4228", { hatColor: "#1d1d20" });

const washington: Book[string] = [
  [/Washington's Guard/, flag("flag", "ball", ...headquarters), continental("#2f4a7a", BUFF, { plume: "#5f8ac9" })],
  [/Wayne's (Picked|Pennsylvanians)/, color(RED, "crossed-swords", GOLD), continental("#2f4a7a", RED)],
  [/Scott's|Virginia Brigades/, cantoned("#c9a86a", "crossed-swords", "#5a3a1f"), continental("#2f4a7a", "#c9402f", { legs: BUFF })],
  [/Maryland|Gist/, flag("flag", "spear", quarters("#e0b02e", BLACK, BLACK, "#e0b02e"), canton([fill(NAVY), starRows(4, 3, 0.13)], 0.4, 0.44)), continental("#6a4a34", RED)],
  [/Pennsylvania Brigades/, color("#1f5a3a", "musket", GOLD), continental("#2f4a7a", RED)],
  [/Maxwell|Dayton/, cantoned(BUFF, "horse-head", "#5a3a1f"), continental("#2f4a7a", BUFF)],
  [/New England/, pine, continental("#6a4a34", WHITE)],
  [/Nelson|Militia/, rattlesnake, { ...hunter, cloth: "#9a8258" }],
  [/Morgan|Hand's|Campbell/, color("#1f5a3a", "winchester-rifle", WHITE), hunter],
  [/French Siege/, flag("flag", "spear", fill(WHITE), each([[0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]], (x, y) => emblem("fleur-de-lys", GOLD, 0.26, x, y)), emblem("pirate-cannon", "#23407f", 0.5)), crew("#2f3f6b", "tricorne")],
  [/Knox/, guns("#23407f", GOLD), crew("#2a2f4a", "tricorne")],
  [/Moylan/, flag("swallow", "spear", fill("#23407f"), edge(WHITE, 0.06), emblem("horse-head", WHITE, 0.72, 0.36)), dragoon1778],
  [/Philadelphia Light Horse/, flag("flag", "spear", fill("#f0cc4a"), canton([bands("#5f8ac9", WHITE, "#5f8ac9", WHITE, "#5f8ac9", WHITE, "#5f8ac9")], 0.32, 0.36), emblem("horse-head", "#7a4a1f", 0.5, 0.62, 0.56)), trooper("#6a4a34", "helm", "#4a3020")],
  // Trenton
  [/Mercer/, flag("flag", "spear", ...grandUnion), continental("#6a4a34", RED)],
  [/Stirling/, cantoned("#8aa0b5", "crossed-swords", "#2a2f4a"), continental("#4a5a7a", BUFF)],
  [/Stephen/, cantoned("#c9a86a", "crossed-swords", "#5a3a1f"), continental("#8a5a3a", WHITE)],
  [/Glover/, color(WHITE, "anchor", NAVY), { ...continental("#2f4a6a", WHITE), hat: "cap", hatColor: "#2f3f5a" }],
  [/St. Clair/, flag("flag", "spear", fill("#2f6b3c"), canton([fill(NAVY), starRows(4, 3, 0.13)], 0.4, 0.5)), continental("#5a7a4a", WHITE)],
  [/Sargent/, pine, continental("#8a6a45", RED)],
  // Yorktown
  [/Muhlenberg/, flag("flag", "ball", ...starsAndStripes(1777)), continental("#2f4a7a", RED, { hat: "cap", plume: "#c9402f" })],
  [/Hazen/, color("#5a2f4a", "maple-leaf", WHITE), continental("#5a4234", WHITE, { hat: "cap", plume: WHITE })],
  [/Clinton/, color("#23407f", "sun", GOLD), continental("#2f4a7a", BUFF)],
  [/Bourbonnais/, royal("#23407f", "#5a2f6b"), whitecoat(BLACK)],
  [/Soissonnais/, royal(RED, BLACK), whitecoat(RED)],
  [/Agenais/, royal("#2f6b3c", "#c98a9a"), whitecoat("#c98a9a")],
  [/Touraine/, royal("#d9772e", "#2f4a94"), whitecoat("#c98aa5")],
  [/Marines/, royal("#23407f", RED), soldier("#2f3f6b", RED, "tricorne")],
  [/Lauzun/, flag("swallow", "spear", fill("#7fa8d0"), edge(GOLD, 0.06), emblem("fleur-de-lys", GOLD, 0.62, 0.36)), trooper("#7fa8d0", "mitre", "#6a4228", { legs: "#d9a22e", plume: "#d9a22e" })],
  [/./, flag("flag", "spear", ...starsAndStripes(1777)), continental("#2f4a7a", RED)],
];

const clinton: Book[string] = [
  [/Hessian fusiliers/, hessian("#2f6b3c"), soldier("#2f3f6b", GOLD, "mitre")],
  [/Hessian Grenadiers/, hessian("#23407f"), soldier("#2f3f6b", GOLD, "mitre", { hatColor: "#c9a24a" })],
  [/Hessian Jägers/, flag("pennon", "spear", fill("#2f5d3a"), emblem("hunting-horn", GOLD, 0.6, 0.28)), soldier("#3f6b45", RED, "tricorne", { belts: undefined, legs: "#d9c08a" })],
  [/British Grenadiers/, flag("flag", "spear", fill(RED), canton(union(false), 0.42, 0.46), emblem("lion", GOLD, 0.52, 0.66, 0.56)), redcoat(GOLD, { hat: "bearskin", plume: GOLD })],
  [/Guards/, flag("flag", "ball", fill("#8e1f3a"), canton(union(false), 0.4, 0.44), emblem("queen-crown", GOLD, 0.5, 0.64, 0.56)), redcoat("#23407f")],
  [/Light Infantry/, flag("swallow", "spear", fill("#1f4f3a"), emblem("bugle-call", WHITE, 0.68, 0.36)), redcoat("#1f4f3a", { hat: "cap", belts: undefined })],
  [/3rd Brigade/, british("#2f3f6b", "XLII"), redcoat("#2f3f6b", { hat: "bonnet", legs: "#2f4a3a", plume: RED })],
  [/4th Brigade/, kings(), redcoat("#e8dcc0")],
  [/5th Brigade/, british(BUFF, "GR"), redcoat(BUFF)],
  [/1st Brigade/, british("#2f3f6b", "GR"), redcoat("#2f3f6b")],
  [/Rangers/, flag("flag", "spear", fill("#1f5a3a"), emblem("falcon-moon", WHITE, 0.72)), soldier("#3f7a4a", WHITE, "cap", { legs: "#8a9a6a", belts: undefined })],
  [/Artillery/, guns("#23407f", GOLD), crew("#2f3f6b", "tricorne")],
  [/./, flag("swallow", "spear", fill(RED), edge(WHITE, 0.06), emblem("skull-crossed-bones", WHITE, 0.72, 0.36)), trooper("#b02a2a", "helm", "#5a3b26", { plume: "#c9402f" })],
];

// ── Prussia ──
/** A colored cross in the corners, the black eagle on a disc in the middle. */
const prussian = (field: string, corner: string, shape: "square" | "swallow" = "square") => shape === "square"
  ? flag("square", "spear", fill(field), saltire(corner, 0.24), disc(field === BLACK ? "#d9772e" : WHITE, 0.5, 0.5, 0.3), emblem("eagle-emblem", BLACK, 0.52), emblem("laurels", GOLD, 0.66))
  : flag("swallow", "spear", fill(field), edge(corner, 0.08), disc(WHITE, 0.36, 0.5, 0.32), emblem("eagle-emblem", BLACK, 0.52, 0.36));
const prussianFoot = (facing: string, hat: Dress["hat"] = "tricorne", more: Partial<Dress> = {}) => soldier("#27375f", facing, hat, more);
const prussia: Book[string] = [
  [/Wedel/, prussian("#d9772e", WHITE), prussianFoot("#d9772e")],
  [/Guard/, prussian(WHITE, "#b9c0c9"), prussianFoot(RED, "mitre", { hatColor: "#c9ccd2" })],
  [/Moritz.*Right/, prussian(RED, WHITE), prussianFoot(RED)],
  [/Moritz/, prussian("#2f6b9a", GOLD), prussianFoot("#c98a9a")],
  [/Retzow.*Right/, prussian("#2f6b3c", WHITE), prussianFoot("#e8dcc0")],
  [/Retzow/, prussian(BLACK, WHITE), prussianFoot(GOLD)],
  [/Reserve/, prussian("#e0b02e", BLACK), prussianFoot("#8aa0b5")],
  [/Zieten/, prussian(RED, GOLD, "swallow"), trooper("#b02a2a", "fur", "#4a3020", { plume: "#d9dadb" })],
  [/Driesen/, prussian(WHITE, "#23407f", "swallow"), trooper("#ece7d8", "tricorne", "#2b211b", { armour: "#2f2f34" })],
  [/Hussars/, prussian(BLACK, WHITE, "swallow"), trooper("#2a2a30", "mitre", "#6a4a32", { plume: WHITE, legs: "#4a4a52" })],
  [/./, flag("flag", "spear", fill(WHITE), saltire(BLACK, 0.16), disc(WHITE, 0.5, 0.5, 0.3), emblem("pirate-cannon", BLACK, 0.5)), crew("#27375f", "tricorne")],
];

// ── Napoleon ──
/** The pattern of 1804: a white diamond, blue and red corners, the regiment's number. */
const empire = (text: string, size = 0.3) => flag("square", "eagle", quarters("#1f3f94", "#c8202f", "#c8202f", "#1f3f94"), diamond(WHITE), words(text, "#8a6414", size));
const imperial = (mark: Emblem) => flag("square", "eagle", quarters("#1f3f94", "#c8202f", "#c8202f", "#1f3f94"), diamond(WHITE), emblem("laurels", GOLD, 0.6), emblem(mark, "#8a6414", 0.34));
/** Before 1804 each demi-brigade had its own play of blue, white and red. */
const republic = (n: string, ...p: Paint[]) => flag("square", "spear", ...p, words(n, "#8a6414", 0.26));
const standard = (mark: Emblem) => flag("swallow", "eagle", bands("#1f3f94", WHITE, "#c8202f"), emblem(mark, "#6b4a10", 0.6, 0.36));
const fusilier: Dress = soldier("#28407a", RED, "shako");
const lightInf: Dress = soldier("#28407a", GOLD, "shako", { legs: "#28407a" });
const guard: Dress = soldier("#28407a", "#c8202f", "bearskin", { legs: WHITE });
const cuirassier = (horse: string): Dress => trooper("#28407a", "cuirassier", horse, { armour: "#c3c8ce", hatColor: "#b9bec5", plume: BLACK });
const egypt = (coat: string, facing: string): Dress => soldier(coat, facing, "kepi", { hatColor: "#5a3a2a", plume: facing });
const brigades: [RegExp, string, boolean?][] = [
  [/Marchand.*1st/, "6 L", true], [/Marchand/, "69"], [/Bisson.*1st/, "25 L", true], [/Bisson/, "50"], [/Dupont.*1st/, "9 L", true], [/Dupont/, "96"], [/Lapisse.*1st/, "16 L", true], [/Lapisse/, "54"],
  [/Villatte.*1st/, "27 L", true], [/Villatte/, "95"], [/Verdier.*1st/, "2 L", true], [/Verdier/, "72"], [/Dupas.*1st/, "4 L", true], [/Dupas/, "15"],
  [/Morand/, "10 L", true], [/Thiébault/, "36"], [/Varé/, "43"], [/Schiner/, "24 L", true], [/Ferey/, "57"], [/Candras/, "4"],
];
const napoleon: Book[string] = [
  [/Oudinot.*1st/, imperial("grenade"), soldier("#28407a", RED, "bearskin", { plume: RED })],
  [/Oudinot/, empire("GREN", 0.24), soldier("#28407a", GOLD, "bearskin", { plume: GOLD })],
  [/Dombrowski/, flag("square", "spear", quarters(NAVY, RED, RED, NAVY), diamond(WHITE), emblem("eagle-emblem", "#c9982e", 0.6)), soldier("#2f3f6b", "#c8202f", "shako", { legs: "#2f3f6b" })],
  [/Horse Grenadiers|Guard Cavalry/, standard("grenade"), trooper("#28407a", "bearskin", "#1f1a17", { plume: RED })],
  [/Mamelukes/, flag("swallow", "tails", fill("#1f6b3f"), edge(GOLD, 0.06), emblem("falcon-moon", GOLD, 0.7, 0.36)), trooper("#3f7a4a", "fur", "#6a4228", { legs: "#c8202f", cape: "#c8202f" })],
  [/Chasseurs/, imperial("hunting-horn"), { ...guard, plume: "#3f8a4a" }],
  [/Old Guard|Imperial Guard/, imperial("queen-crown"), guard],
  ...brigades.map(([who, n, light]): Book[string][number] => [who, empire(n), light ? lightInf : fusilier]),
  [/Hautpoul/, standard("crossed-swords"), cuirassier("#1f1a17")],
  [/Nansouty/, standard("grenade"), cuirassier("#3a2a1f")],
  [/Grouchy/, flag("swallow", "eagle", bands("#1f5a3a", WHITE, "#c8202f"), emblem("horse-head", "#6b4a10", 0.6, 0.36)), trooper("#3f7a4f", "cuirassier", "#6a4228", { hatColor: "#c9a24a", plume: BLACK })],
  [/Latour/, flag("swallow", "eagle", bands("#1f5a3a", "#e0b02e", WHITE), emblem("horse-head", "#6b4a10", 0.6, 0.36)), trooper("#3f7a4f", "cuirassier", "#8a6542", { hatColor: "#c9a24a", plume: BLACK })],
  [/Light Cavalry/, flag("swallow", "eagle", bands("#1f3f94", "#c8202f"), emblem("crossed-sabres", GOLD, 0.7, 0.36)), trooper("#3f7a4f", "shako", "#8a6542", { legs: "#8a8f7a" })],
  [/Artillery|Batter/, flag("flag", "eagle", ...tricolore, emblem("pirate-cannon", "#6b4a10", 0.5)), crew("#2a3352", "shako", { legs: "#2a3352" })],
  // Egypt, 1798
  [/Desaix/, republic("21", bands("#1f3f94", WHITE, "#c8202f")), egypt("#3f5a94", "#c8202f")],
  [/Reynier/, republic("85", fill(WHITE), saltire("#1f3f94", 0.22), edge("#c8202f", 0.1), disc(WHITE, 0.5, 0.5, 0.22)), egypt("#8a5a3a", "#e0b02e")],
  [/Dugua/, republic("75", quarters("#c8202f", WHITE, WHITE, "#1f3f94"), disc(WHITE, 0.5, 0.5, 0.22)), egypt("#7a3f5a", WHITE)],
  [/Vial/, republic("32", fill("#1f3f94"), diamond(WHITE, 0.86), edge("#c8202f", 0.07)), egypt("#4a6a5a", "#c8202f")],
  [/Bon's/, republic("18", fill("#c8202f"), diamond(WHITE, 0.86), edge("#1f3f94", 0.07)), egypt("#a5402f", "#1f3f94")],
  [/Dismounted/, flag("swallow", "spear", fill("#1f5a3a"), edge(WHITE, 0.06), emblem("grenade", WHITE, 0.62, 0.36)), { ...egypt("#3f7a4f", RED), hat: "cuirassier", hatColor: "#c9a24a", plume: BLACK }],
  [/Guides/, flag("swallow", "spear", upright("#1f3f94", WHITE, "#c8202f"), emblem("crossed-sabres", "#6b4a10", 0.6, 0.36)), trooper("#3f7a4f", "shako", "#8a6542")],
  [/Guns/, flag("flag", "spear", ...tricolore, emblem("pirate-cannon", "#6b4a10", 0.5)), crew("#2a3352", "tricorne", { legs: "#2a3352" })],
  [/./, empire("RF"), fusilier],
];

// ── Wellington ──
const redShako = (facing: string, more: Partial<Dress> = {}) => soldier("#b02a2a", facing, "shako", { legs: "#8a8d92", ...more });
const light = (coat: string, horse: string, hat: Dress["hat"] = "shako") => trooper(coat, hat, horse, { legs: "#6a6d72" });
const hanover = flag("flag", "spear", fill(RED), canton(union(true), 0.42, 0.46), emblem("horse-head", WHITE, 0.52, 0.66, 0.58));
const holland = (mark: Emblem) => flag("flag", "spear", bands("#d9772e", WHITE, "#2f4a94"), emblem(mark, "#7a3a10", 0.56));
const wellington: Book[string] = [
  // India first, because its names are the more particular ones.
  [/78th/, british(BUFF, "78", true), redShako(BUFF, { hat: "feathers", hatColor: BLACK, plume: WHITE, legs: "#2f4a3a" })],
  [/74th/, flag("flag", "spear", fill(WHITE), canton(union(true), 0.42, 0.46), emblem("elephant", "#6a5a42", 0.54, 0.66, 0.58)), redShako(WHITE, { hat: "bonnet" })],
  [/Madras Infantry.*Right/, british("#e0b02e", "I", true), redShako("#e0b02e", { skin: "#7a4a2f", hat: "turban", hatColor: "#2f3f6b", legs: WHITE })],
  [/Madras Infantry/, british("#3f7a5a", "X", true), redShako("#3f7a5a", { skin: "#7a4a2f", hat: "turban", hatColor: "#2f3f6b", legs: WHITE })],
  [/Pickets/, kings(true), redShako(WHITE, { hat: "slouch", hatColor: "#5a4a3a" })],
  [/19th Light/, flag("swallow", "spear", fill("#e0b02e"), emblem("elephant", "#5a3a1f", 0.66, 0.36)), light("#3f5a8c", "#6a4228", "helm")],
  [/Madras Native/, flag("swallow", "spear", fill(RED), emblem("horse-head", GOLD, 0.72, 0.36)), { ...light("#b02a2a", "#8a6542", "turban"), hatColor: "#2f3f6b", skin: "#7a4a2f" }],
  [/Mysore/, flag("swallow", "ball", fill("#7a1f3a"), edge(GOLD, 0.06), emblem("eagle-emblem", GOLD, 0.74, 0.36)), { ...light("#d9a24a", "#e0d6c2", "turban"), hatColor: RED, skin: "#7a4a2f", weapon: "lance" }],
  [/Maratha/, flag("swallow", "ball", fill("#e8791f"), edge("#b3401f", 0.04)), { ...light("#efe6d2", "#8a6542", "turban"), hatColor: "#e8791f", skin: "#7a4a2f", weapon: "lance" }],
  // Waterloo
  [/Maitland/, flag("flag", "ball", fill("#8e1f3a"), canton(union(true), 0.42, 0.46), emblem("grenade", GOLD, 0.5, 0.66, 0.56)), redShako("#23407f", { plume: WHITE })],
  [/Byng/, flag("flag", "ball", fill("#8e1f3a"), canton(union(true), 0.42, 0.46), star(GOLD, 0.66, 0.58, 0.26, 8, 0.6)), redShako("#23407f", { plume: RED })],
  [/Kempt/, flag("flag", "spear", fill("#1f3f2f"), emblem("hunting-horn", WHITE, 0.74)), redShako("#1f3f2f")],
  [/Pack/, british("#2f3f6b", "42", true), redShako("#2f3f6b", { hat: "feathers", hatColor: BLACK, plume: RED, legs: "#2f4a3a" })],
  [/Adam/, british(BUFF, "52", true), redShako(BUFF, { plume: "#3f8a4a" })],
  [/Hew Halkett/, flag("flag", "spear", bands(GOLD, WHITE), emblem("horse-head", "#7a1f1f", 0.7)), redShako(GOLD)],
  [/Halkett/, british("#1f4f3a", "73", true), redShako("#1f4f3a")],
  [/Ompteda/, british("#2f3f6b", "KGL", true), redShako("#2f3f6b")],
  [/Du Plat/, flag("flag", "spear", fill("#2f3f6b"), canton(union(true), 0.42, 0.46), emblem("horse-head", WHITE, 0.52, 0.66, 0.58)), redShako("#2f3f6b")],
  [/Kielmansegge/, hanover, redShako(GOLD, { belts: "#e0b02e" })],
  [/Lambert/, british(BUFF, "27", true), redShako(BUFF)],
  [/Mitchell/, british("#3f7a5a", "51", true), redShako("#3f7a5a")],
  [/Best/, flag("flag", "spear", bands(GOLD, WHITE), emblem("crossed-swords", "#7a1f1f", 0.7)), redShako(GOLD)],
  [/Vincke/, flag("flag", "spear", bands(WHITE, GOLD), emblem("oak-leaf", "#2f6b3c", 0.7)), redShako("#3f8a4a")],
  [/Bijlandt/, holland("lion"), soldier("#2f3f6b", WHITE, "shako", { legs: "#8a8d92" })],
  [/Detmers/, holland("crossed-swords"), soldier("#2f3f6b", RED, "shako")],
  [/Aubremé/, flag("flag", "spear", upright(BLACK, "#e0b02e", RED), emblem("lion", WHITE, 0.6)), soldier("#2f3f6b", "#3f8a4a", "shako")],
  [/Saxe-Weimar/, flag("flag", "spear", fill("#e0962e"), emblem("lion", "#23407f", 0.76)), soldier("#3f5f45", GOLD, "shako", { legs: "#3f5f45", belts: "#c9982e" })],
  [/Kruse/, flag("flag", "spear", bands("#23407f", "#e0962e"), emblem("lion", WHITE, 0.7)), soldier("#3f5f45", GOLD, "shako", { legs: "#3f5f45", hatColor: WHITE, belts: "#c9982e" })],
  [/Brunswick Hussars/, flag("swallow", "spear", fill("#7fb0d8"), edge(BLACK, 0.07), emblem("skull-crossed-bones", BLACK, 0.72, 0.36)), light("#26262b", "#1f1a17")],
  [/Brunswickers.*Right/, flag("flag", "spear", fill(BLACK), edge("#7fb0d8", 0.08), emblem("skull-crossed-bones", WHITE, 0.72)), soldier("#26262b", "#7fb0d8", "shako", { legs: "#26262b", belts: BLACK })],
  [/Brunswick/, flag("flag", "spear", fill("#7fb0d8"), edge(BLACK, 0.08), emblem("horse-head", WHITE, 0.74)), soldier("#26262b", GOLD, "shako", { legs: "#26262b", belts: BLACK })],
  [/Household/, flag("flag", "ball", fill("#a51f3a"), edge(GOLD, 0.08), emblem("queen-crown", GOLD, 0.7)), trooper("#b02a2a", "cuirassier", "#1f1a17", { hatColor: "#c9a24a", plume: RED })],
  [/Union Brigade/, flag("swallow", "spear", ...union(true)), trooper("#b02a2a", "bearskin", "#a8a8a8", { plume: WHITE, legs: "#8a8d92" })],
  [/Vandeleur/, flag("swallow", "spear", fill("#2f4a94"), edge(GOLD, 0.06), emblem("crossed-sabres", GOLD, 0.72, 0.36)), light("#2f4a7a", "#5a3b26")],
  [/Grant/, flag("swallow", "spear", fill(RED), edge(GOLD, 0.06), emblem("crossed-sabres", GOLD, 0.72, 0.36)), light("#2f4a7a", "#8a6542", "fur")],
  [/Arentschildt/, flag("swallow", "spear", fill(WHITE), edge("#2f4a94", 0.08), emblem("horse-head", "#2f4a94", 0.72, 0.36)), light("#2f3f5a", "#3a2a1f", "fur")],
  [/Trip/, flag("swallow", "spear", bands("#d9772e", WHITE, "#2f4a94"), emblem("lion", "#7a3a10", 0.56, 0.36)), trooper("#2f3f6b", "cuirassier", "#3a2a1f", { hatColor: "#b9bec5", plume: RED })],
  [/Light Horse/, flag("swallow", "spear", bands("#d9772e", WHITE, "#2f4a94"), emblem("crossed-sabres", "#7a3a10", 0.56, 0.36)), light("#3f6a9a", "#8a6542")],
  [/Artillery.*Left|Light Guns/, guns(RED, GOLD), crew("#2f3f6b", "shako", { legs: "#8a8d92" })],
  [/Artillery/, guns("#23407f", GOLD), crew("#2f3f6b", "shako", { legs: "#8a8d92" })],
  [/./, kings(true), redShako(WHITE)],
];

// ── The American Civil War ──
const yankee: Dress = { cloth: "#2a3a5f", legs: "#6f8db0", hat: "kepi", hatColor: "#22304f", plume: "#1b1b1e", belts: "#2a2320", weapon: "musket" };
const rebel = (coat = "#8f9296", legs = "#8a7a5a"): Dress => ({ cloth: coat, legs, hat: "slouch", hatColor: "#7a6a52", belts: "#4a3a2a", weapon: "musket" });
const oldGlory = flag("flag", "spear", ...starsAndStripes(1863));
/** Hancock's corps wore a clover leaf: red, white or blue for its three divisions. */
const clover = (field: string, leaf: string, trim: string, shape: "flag" | "swallow" | "pennon" = "flag") => flag(shape, "spear", fill(field), edge(trim, 0.09), emblem("shamrock", leaf, shape === "pennon" ? 0.62 : 0.74, shape === "flag" ? 0.5 : shape === "pennon" ? 0.28 : 0.36));
const state = (mark: Emblem, field = NAVY, ink = WHITE, ...more: Paint[]) => flag("flag", "spear", fill(field), ...more, emblem(mark, ink, 0.7));
const battleFlag = (text?: string) => flag("square", "spear", ...southernCross, ...(text ? [patch(RED, 0.3, 0.8, 0.4, 0.2), words(text, WHITE, 0.17, 0.5, 0.9)] : []));
const starsAndBars = flag("flag", "spear", bands(RED, WHITE, RED), canton([fill(NAVY), starRows(3, 3, 0.13)], 0.4, 0.67));
const sharp: Book[string] = [
  [/Webb/, clover(NAVY, WHITE, RED), yankee],
  [/Hall/, clover(NAVY, WHITE, WHITE, "swallow"), yankee],
  [/Harrow/, oldGlory, yankee],
  [/Smyth/, clover(WHITE, "#2a5ab0", RED), yankee],
  [/Carroll/, clover(WHITE, "#2a5ab0", NAVY, "pennon"), yankee],
  [/Willard/, state("eagle-emblem", "#1f3f7a", GOLD), yankee],
  [/Irish/, state("harp", "#1f7a45", GOLD), yankee],
  [/Cross/, clover(WHITE, RED, NAVY, "pennon"), yankee],
  [/Zook/, clover(WHITE, RED, NAVY), yankee],
  [/Brooke/, clover(WHITE, RED, RED, "swallow"), yankee],
  [/Stannard/, flag("flag", "spear", fill("#2f6b45"), emblem("mountains", WHITE, 0.8)), yankee],
  [/./, flag("swallow", "spear", bands(RED, NAVY), emblem("pirate-cannon", GOLD, 0.66, 0.36)), { ...yankee, plume: RED, weapon: "none" }],
];
const lee: Book[string] = [
  [/Armistead/, battleFlag("VA"), rebel("#8f9296", "#6f8db0")],
  [/Garnett/, state("crossed-swords", "#23407f", WHITE, disc("#4f7a4a", 0.5, 0.5, 0.4)), rebel("#8f9296")],
  [/Kemper/, starsAndBars, rebel("#9a8f78")],
  [/Barksdale/, battleFlag("MISS"), rebel("#9a8a6a")],
  [/Kershaw/, flag("flag", "spear", fill(NAVY), emblem("palm-tree", WHITE, 0.72, 0.54), emblem("moon", WHITE, 0.24, 0.15, 0.2)), rebel("#8f9296", "#7a7d82")],
  [/Semmes/, battleFlag("GA"), rebel("#a08a62")],
  [/Wofford/, flag("flag", "spear", bands(RED, WHITE, RED), canton([fill(NAVY), star(WHITE, 0.5, 0.5, 0.4)], 0.4, 0.67)), rebel("#8a7f6a")],
  [/./, flag("square", "spear", ...southernCross, disc(RED, 0.5, 0.5, 0.27), emblem("pirate-cannon", GOLD, 0.46)), { ...rebel("#8f9296"), hat: "kepi", hatColor: "#a5282f", weapon: "none" }],
];

export const GUNPOWDER: Book = {
  "washington-continentals": washington, "washington-trenton": washington, "washington-yorktown": washington,
  "clinton-redcoats": clinton,
  "frederick-prussia": prussia,
  "napoleon-egypt": [...napoleon.slice(-9, -1), ...napoleon], "napoleon-friedland": napoleon, "napoleon-grande-armee": napoleon,
  "wellington-allies": wellington, "wellington-assaye": wellington, "wellington-waterloo": wellington,
  "hancock-union": sharp,
  "longstreet-confederates": lee,
  troops: [
    [/Maryland|maryland-1776/, washington[3][1], { ...continental("#8a5a3a", RED), cloth: "#b5402f" }],
    [/riflemen/, washington[8][1], hunter],
    [/militia|Garrison/, rattlesnake, { ...hunter, cloth: "#9a8258" }],
    [/continental-guns/, washington[10][1], washington[10][2]],
    [/continental-1776.*Parsons/, cantoned("#8aa0b5", "crossed-swords", "#2a2f4a"), continental("#6a4a34", WHITE)],
    [/continental-1776/, flag("flag", "spear", ...grandUnion), continental("#6a4a34", RED)],
    [/Pennsylvanians.*1777|continental-1777.*Pennsylvanians/, washington[1][1], washington[1][2]],
    [/continental-1777.*Virginians/, washington[2][1], washington[2][2]],
    [/continental-1777.*Carolinians/, color("#2f4a7a", "pine-tree", WHITE), continental("#5a4a3a", RED)],
    [/continental/, flag("flag", "spear", ...starsAndStripes(1777)), continental("#2f4a7a", RED)],
    [/duryee/, flag("flag", "ball", ...starsAndStripes(1863)), { cloth: "#2a3a5f", legs: "#b5282f", skin: "#d2a07a", hat: "kepi", hatColor: "#b5282f", plume: GOLD, weapon: "musket" }],
    [/union-regulars/, state("eagle-emblem", NAVY, GOLD), { ...yankee, legs: "#2a3a5f" }],
    [/union-brigade.*(Ohio|Hardin|Meade)/, state("eagle-emblem"), yankee],
    [/union-brigade/, oldGlory, yankee],
    [/hoods-texans/, flag("flag", "spear", bands(WHITE, RED), wedgeBar(NAVY), star(WHITE, 0.17, 0.5, 0.17)), rebel("#9a8a6a")],
    [/confederate-brigade.*South Carolin/, lee[4][1], rebel("#8f9296")],
    [/confederate-brigade.*North Carolin/, battleFlag("NC"), rebel("#8f9296")],
    [/confederate-brigade.*Virgin/, battleFlag("VA"), rebel("#8f9296")],
    [/confederate-brigade.*Georg/, battleFlag("GA"), rebel("#a08a62")],
    [/confederate-brigade.*Mississ/, battleFlag("MISS"), rebel("#9a8a6a")],
    [/confederate-brigade/, battleFlag(), rebel("#8f9296")],
    [/civil-war-guns.*(Massed|Alexander)/, lee[7][1], lee[7][2]],
    [/civil-war-guns/, sharp[11][1], sharp[11][2]],
  ],
};
/** Blue strip along the pole, as on the flag of Texas. */
function wedgeBar(c: string): Paint { return patch(c, 0, 0, 0.34, 1); }
