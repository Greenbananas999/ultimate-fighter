/**
 * Flags and dress from about 500 to 1600, and the peoples of Africa and the Americas.
 * Real: Khalid's black eagle banner (left without writing), the Wessex wyvern, William's papal banner as the Bayeux
 * Tapestry shows it, the Templars' black and white, the Hospitallers' white cross, the crusaders' national crosses agreed
 * in 1188, Genoa, Pisa, the Mongol horse-tail banners, the coats of arms at Agincourt and Orléans, Joan's white banner,
 * the saltire, Moray's stars, Timur's three rings, Nobunaga's coins and Shingen's Fūrinkazan.
 * The rest are made up from the badge, god or color of each people.
 */
import type { Dress, Weapon } from "../dress";
import { bands, check, column, cross, diamond, disc, each, edge, emblem, fill, flag, patch, quarters, ring, saltire, star, upright, words, zigzag, type Emblem } from "../flag";
import type { Book } from "./types";

const GOLD = "#e9bd45", WHITE = "#f1ede2", BLACK = "#1d1d20", RED = "#b3202a", BLUE = "#20468f", STEEL = "#9aa0a8", MAIL = "#7b8087";

// ── Hastings ──
const saxon = (cloth: string, shield: string, weapon: Weapon = "spear", mail = false): Dress => ({ cloth, legs: "#6b5a42", skin: "#dcb090", armour: mail ? MAIL : undefined, long: mail, hat: mail ? "conical" : "hair", hatColor: mail ? STEEL : "#b98a4a", shield: weapon === "axe" ? undefined : "round", shieldColor: shield, mark: "#d9dadb", weapon });
const norman = (shield: string, mark: string, horse?: string): Dress => ({ cloth: "#8a7a5a", legs: "#5a4a3a", armour: MAIL, long: true, hat: "conical", hatColor: STEEL, shield: "kite", shieldColor: shield, mark, weapon: horse ? "lance" : "sword", ...(horse ? { mount: "horse" as const, horse } : {}) });
const ermine = [fill(WHITE), each([[0.2, 0.25], [0.5, 0.25], [0.8, 0.25], [0.35, 0.55], [0.65, 0.55], [0.2, 0.82], [0.5, 0.82], [0.8, 0.82]], (x, y) => emblem("spades", BLACK, 0.26, x, y))];
const lilies = (field = BLUE) => [fill(field), each([[0.28, 0.3], [0.72, 0.3], [0.5, 0.74]], (x, y) => emblem("fleur-de-lys", GOLD, 0.42, x, y))];
const lions = [fill(RED), each([[0.5, 0.2], [0.5, 0.5], [0.5, 0.8]], (x, y) => emblem("lion", GOLD, 0.31, x, y)), each([[0.27, 0.2], [0.27, 0.5], [0.27, 0.8]], (x, y) => patch(GOLD, x - 0.07, y - 0.03, 0.16, 0.06))];

// ── Crusades ──
const knight = (surcoat: string, shield: string, mark: string, barding: string | undefined, horse = "#4a3020"): Dress => ({ cloth: surcoat, armour: surcoat, long: true, legs: MAIL, hat: "pot", hatColor: STEEL, shield: "heater", shieldColor: shield, mark, weapon: "lance", mount: "horse", horse, barding });
const footman = (cloth: string, shield: string, mark: string): Dress => ({ cloth, legs: "#6b5a42", armour: "#a89468", hat: "kettle", hatColor: STEEL, shield: "kite", shieldColor: shield, mark, weapon: "spear" });
const crossbow = (cloth: string): Dress => ({ cloth, legs: "#5a4a3a", armour: "#a89468", hat: "kettle", hatColor: STEEL, weapon: "crossbow" });
const nation = (field: string, color: string) => flag("flag", "spear", fill(field), cross(color, 0.2));
const askari = (cloth: string, more: Partial<Dress> = {}): Dress => ({ cloth, legs: "#e6dcc0", armour: "#8f8a7c", skin: "#b98b62", hat: "turban", hatColor: WHITE, shield: "small", shieldColor: "#a5803a", weapon: "bow", mount: "horse", horse: "#8a6542", ...more });
const eastern = (cloth: string, color: string, mark: Emblem) => flag("swallow", "ball", fill(cloth), edge(color, 0.07), emblem(mark, color, 0.7, 0.36));
const arab = (cloth: string, shield: string, weapon: Weapon = "spear"): Dress => ({ cloth, long: true, skin: "#a8744c", hat: "turban", hatColor: WHITE, shield: weapon === "bow" ? undefined : "round", shieldColor: shield, weapon });
const corps = (cloth: string, color: string, mark: Emblem) => flag("flag", "spear", fill(cloth), edge(color, 0.06), emblem(mark, color, 0.72));

// ── Hundred Years War and Scotland ──
const harness = (coat: string, weapon: Weapon = "halberd"): Dress => ({ cloth: coat, armour: STEEL, legs: STEEL, hat: "helm", hatColor: "#b4bac2", weapon });
const longbow = (coat: string, mark: string): Dress => ({ cloth: coat, legs: "#7a2f2a", hat: "kettle", hatColor: "#8d9299", belts: mark, weapon: "bow" });
const england = [quarters(BLUE, RED, RED, BLUE), each([[0.25, 0.25], [0.75, 0.75]], (x, y) => emblem("fleur-de-lys", GOLD, 0.42, x, y)), each([[0.75, 0.25], [0.25, 0.75]], (x, y) => emblem("lion", GOLD, 0.4, x, y))];
const schiltron = (cloth: string, shield: string): Dress => ({ cloth, legs: "#c9a27c", skin: "#dcb090", hat: "kettle", hatColor: "#8d9299", shield: "small", shieldColor: shield, weapon: "pike" });

// ── The steppe ──
const sulde = (cloth: string, color: string, mark: Emblem) => flag("pennon", "tails", fill(cloth), edge(color, 0.05), emblem(mark, color, 0.6, 0.28));
const mongol = (cloth: string, horse: string, more: Partial<Dress> = {}): Dress => ({ cloth, legs: "#5a4734", hat: "fur", hatColor: "#4a3524", plume: "#a5281f", weapon: "bow", mount: "horse", horse, ...more });
const lancer = (armour: string, horse: string): Dress => mongol("#5a4a42", horse, { armour, hat: "conical", hatColor: "#8d9299", plume: "#a5281f", weapon: "lance", barding: "#6b4a32" });
const rings = (cloth: string, color: string, shape: "square" | "swallow" = "square") => flag(shape, "tails", fill(cloth), edge(color, 0.06), each(shape === "square" ? [[0.32, 0.34], [0.68, 0.34], [0.5, 0.68]] : [[0.22, 0.34], [0.46, 0.34], [0.34, 0.68]], (x, y) => ring(color, x, y, 0.13, 0.08)));

// ── Japan ──
const samurai = (armour: string, more: Partial<Dress> = {}): Dress => ({ cloth: "#3a3640", legs: "#4a4650", armour, hat: "kabuto", hatColor: "#26252b", plume: GOLD, weapon: "sword", ...more });
const ashigaru = (armour: string, weapon: Weapon): Dress => ({ cloth: "#5a5a6b", legs: "#4a4650", armour, hat: "jingasa", hatColor: armour, weapon });
const nobori = (field: string, ...paint: Parameters<typeof flag>[2][]) => flag("tall", "ball", fill(field), ...paint);
/** Nobunaga's yellow banner with the Eiraku coin on it three times. */
const coins = nobori("#e8b92e", each([[0.5, 0.18], [0.5, 0.5], [0.5, 0.82]], (x, y) => (g, w, h) => { disc(BLACK, x, y, 0.135)(g, w, h); ring("#e8b92e", x, y, 0.1, 0.012)(g, w, h); patch("#e8b92e", x - 0.09, y - 0.045, 0.18, 0.09)(g, w, h); }));
/** The five-petalled quince of the Oda. */
const quince = (field: string, color: string) => nobori(field, each([[0.5, 0.2], [0.5, 0.52]], (x, y) => emblem("flower-emblem", color, 0.27, x, y)), patch(color, 0, 0.78, 1, 0.08), patch(color, 0, 0.9, 1, 0.1));
/** The four diamonds of the Takeda. */
const fourDiamonds = (color: string, y = 0.5, s = 0.36) => (g: CanvasRenderingContext2D, w: number, h: number) => {
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const cx = w * (0.5 + dx * 0.21), cy = h * (y + dy * s * 0.27), a = w * 0.18, b = h * s * 0.235;
    g.fillStyle = color;
    g.beginPath();
    for (const [px, py] of [[0, -b], [a, 0], [0, b], [-a, 0]]) g.lineTo(cx + px, cy + py);
    g.fill();
  }
};
const hollyhock = (field: string, color: string) => nobori(field, each([[0.5, 0.24], [0.5, 0.64]], (x, y) => emblem("shamrock", color, 0.32, x, y)));

// ── The Americas and Africa ──
const pantli = (a: string, b: string, mark: Emblem, color: string) => flag("tall", "none", bands(a, b, a), emblem(mark, color, 0.42, 0.5, 0.5), patch(GOLD, 0, 0.02, 1, 0.05));
const mexica = (suit: string, hat: Dress["hat"], plume: string, shield: string, mark: string): Dress => ({ cloth: suit, armour: suit, legs: suit === "#efe6d2" ? undefined : suit, skin: "#a06a44", hat, hatColor: suit, plume, shield: "feathered", shieldColor: shield, mark, weapon: "club" });
const unancha = (a: string, b: string, mark: Emblem, color: string) => flag("square", "ball", check(a, b), diamond(color, 0.8), emblem(mark, a, 0.46));
const inca = (tunic: string, plume: string, shield: string, weapon: Weapon): Dress => ({ cloth: tunic, armour: tunic, skin: "#a06a44", hat: "cap", hatColor: "#c9a24a", plume, shield: weapon === "sling" ? undefined : "square", shieldColor: shield, mark: plume, weapon });
/** Shaka's regiments were known by the color of their shields, so that is what each flag shows. Which color was whose in his day is guesswork. */
const impi = (field: string, hide: string, spots: string, plume: string): [ReturnType<typeof flag>, Dress] => [
  flag("square", "none", fill(field), edge("#5a3a22", 0.05), emblem("tribal-shield", hide, 0.92), disc(spots, 0.5, 0.42, 0.06), disc(spots, 0.5, 0.58, 0.06)),
  { cloth: "#6b4a30", skin: "#5a3826", hat: "feathers", hatColor: "#2a1f18", plume, shield: "cowhide", shieldColor: hide, mark: spots, weapon: "spear" },
];

const timur: Dress = lancer("#8d9299", "#4a3020");
const ZULU: Book[string] = [
  [/uFasimba/, ...impi("#d9d2c2", "#1d1a18", "#f1ede2", "#7fa3c7")],
  [/iziChwe/, ...impi("#c9a27c", "#8a3a22", "#f1ede2", "#f1ede2")],
  [/amaWombe/, ...impi("#4f6b3a", "#efe8d8", "#1d1a18", "#1d1a18")],
  [/Jubingwaqa/, ...impi("#8a3a22", "#efe8d8", "#8a3a22", "#c23a2a")],
  [/uDlambedlu/, ...impi("#d9a441", "#4a3a32", "#efe8d8", "#e8d28a")],
  [/uKhangela/, ...impi("#3f5a6b", "#b98a5a", "#efe8d8", "#f1ede2")],
  [/./, ...impi("#6b3a4a", "#7a7672", "#1d1a18", "#1d1a18")],
];

export const MEDIEVAL: Book = {
  "khalid-rashidun": [
    [/Mobile Guard/, flag("flag", "ball", fill("#121214"), edge("#3a3a40", 0.05)), askari("#2a2a30", { long: true, weapon: "lance", hatColor: BLACK, horse: "#e0d6c2" })],
    [/Ikrimah/, corps(RED, WHITE, "crossed-sabres"), askari("#a5402a", { weapon: "sabre", armour: undefined })],
    [/Right Wing/, corps(WHITE, BLACK, "horse-head"), askari("#e6dcc0", { weapon: "lance", armour: undefined })],
    [/Left Wing/, corps("#1f6b3f", WHITE, "horse-head"), askari("#5a7a4a", { weapon: "lance", armour: undefined, horse: "#3a2a1f" })],
    [/Ubayda/, corps("#1f6b3f", WHITE, "spears"), arab("#e6dcc0", "#1f6b3f")],
    [/Shurahbil/, corps("#c9982e", BLACK, "spears"), arab("#d8c08a", "#c9982e")],
    [/Amr/, corps("#7a1f24", WHITE, "spears"), arab("#c9a07a", "#7a1f24")],
    [/Yazid/, corps("#23395f", WHITE, "spears"), arab("#b9c0c9", "#23395f")],
    [/./, corps("#d9772e", BLACK, "high-shot"), arab("#d8b48a", "#fff", "bow")],
  ],
  "harold-saxons": [
    [/Harold's/, flag("swallow", "ball", fill(RED), edge(GOLD, 0.07), emblem("wyvern", GOLD, 0.8, 0.36)), saxon("#8e2a2a", RED, "axe", true)],
    [/Gyrth/, flag("square", "ball", fill("#7a1f24"), edge(GOLD, 0.08), emblem("swordman", GOLD, 0.84)), saxon("#3f5a7a", BLUE, "axe", true)],
    [/Thegns/, flag("swallow", "spear", fill(GOLD), edge("#1f4f3a", 0.07), emblem("raven", "#1f4f3a", 0.76, 0.36)), saxon("#5a7a5a", "#1f4f3a", "spear", true)],
    [/Wessex/, flag("swallow", "spear", fill(WHITE), edge(RED, 0.08), emblem("wyvern", RED, 0.76, 0.36)), saxon("#8a6a45", RED)],
    [/Kent/, flag("flag", "spear", fill(RED), emblem("horse-head", WHITE, 0.82)), saxon("#a5603a", WHITE)],
    [/Levies/, flag("pennon", "spear", bands("#8a7a4a", "#4f6b3a"), emblem("oak-leaf", WHITE, 0.56, 0.27)), saxon("#9a8258", "#7a5a38", "axe")],
    [/./, flag("pennon", "spear", fill("#4f6b3a"), emblem("high-shot", WHITE, 0.6, 0.28)), { ...saxon("#7a8a5a", WHITE, "bow"), shield: undefined }],
  ],
  "william-normans": [
    [/Norman Knights/, flag("flag", "ball", fill(WHITE), edge(BLUE, 0.13), cross(GOLD, 0.16), each([[0.3, 0.32], [0.7, 0.32], [0.3, 0.68], [0.7, 0.68]], (x, y) => disc(GOLD, x, y, 0.045))), norman(RED, GOLD, "#4a3020")],
    [/Breton Knights/, flag("swallow", "spear", ...ermine), norman(WHITE, BLACK, "#8a6542")],
    [/Flemish Knights/, flag("swallow", "spear", fill(GOLD), emblem("lion", BLACK, 0.74, 0.36)), norman(BLUE, GOLD, "#6a4228")],
    [/Norman Heavy/, flag("square", "spear", fill(RED), each([[0.5, 0.3], [0.5, 0.72]], (x, y) => emblem("lion", GOLD, 0.44, x, y))), norman(RED, GOLD)],
    [/Breton Foot/, flag("square", "spear", ...ermine), norman(WHITE, BLACK)],
    [/Flemish Foot/, flag("square", "spear", upright(BLUE, GOLD), emblem("fleur-de-lys", WHITE, 0.6)), norman(BLUE, GOLD)],
    [/Crossbowmen/, flag("pennon", "spear", upright(RED, WHITE), emblem("crossbow", BLACK, 0.56, 0.27)), { ...crossbow("#8a5a4a"), hat: "conical" }],
    [/./, flag("pennon", "spear", fill(RED), emblem("high-shot", WHITE, 0.6, 0.28)), { cloth: "#9a8258", legs: "#5a4a3a", hat: "hair", weapon: "bow" }],
  ],
  "richard-crusaders": [
    [/Richard/, flag("square", "ball", ...lions), knight(RED, RED, GOLD, RED, "#e0d6c2")],
    [/Templar/, flag("tall", "spear", bands(BLACK, WHITE), cross(RED, 0.14)), knight(WHITE, WHITE, RED, WHITE, "#2b211b")],
    [/Hospitaller/, nation(RED, WHITE), knight(BLACK, BLACK, WHITE, BLACK)],
    [/French and Flemish/, flag("square", "spear", ...lilies()), knight(BLUE, BLUE, GOLD, BLUE, "#8a6542")],
    [/Turcopoles/, flag("swallow", "spear", fill(WHITE), emblem("jerusalem-cross", "#c9982e", 0.8, 0.36)), askari("#c9a86a", { hat: "conical", hatColor: STEEL })],
    [/Van/, nation(WHITE, RED), crossbow("#8a5a4a")],
    [/Rear/, nation(RED, WHITE), crossbow("#5a6a4a")],
    [/English/, flag("swallow", "spear", fill(RED), cross(WHITE, 0.2, 0.36)), footman("#b9a27a", RED, WHITE)],
    [/Angevin/, flag("flag", "spear", quarters(RED, WHITE, WHITE, RED), emblem("lion", GOLD, 0.7)), footman("#a5803a", GOLD, RED)],
    [/./, flag("swallow", "spear", fill(WHITE), cross(BLUE, 0.2, 0.36), emblem("fleur-de-lys", GOLD, 0.4, 0.36)), footman("#8a94a8", BLUE, GOLD)],
  ],
  "richard-jaffa": [
    [/Mounted/, flag("square", "ball", ...lions), knight(RED, RED, GOLD, RED, "#e0d6c2")],
    [/on Foot/, flag("swallow", "spear", fill(RED), cross(WHITE, 0.2, 0.36)), { ...knight(WHITE, RED, GOLD, undefined), mount: undefined, weapon: "sword" }],
    [/Spearmen/, flag("flag", "spear", fill(RED), emblem("lion", GOLD, 0.8)), footman("#b9a27a", RED, GOLD)],
    [/Genoese/, nation(WHITE, RED), crossbow("#b9402f")],
    [/./, nation(RED, WHITE), crossbow("#5a6a8a")],
  ],
  "saladin-ayyubids": [
    [/Mamluk Guard/, eastern("#f0c22e", RED, "eagle-emblem"), askari("#e0b02e", { armour: "#b0b4ba", hat: "conical", hatColor: "#c9a24a", weapon: "lance", barding: "#e0b02e" })],
    [/Taqi/, eastern(RED, GOLD, "lion"), askari("#a5402a", { weapon: "lance" })],
    [/Emirs/, eastern("#1f5a8c", GOLD, "eagle-emblem"), askari("#3f6a8c", { weapon: "lance" })],
    [/Gökböri/, eastern("#23262e", GOLD, "wolf-head"), askari("#4a5a6b", { horse: "#c9b89a" })],
    [/Right/, sulde("#c9572a", "#f4e8c8", "high-shot"), mongol("#a5603a", "#7b5a3a")],
    [/Left/, sulde("#2f7f86", "#f4e8c8", "high-shot"), mongol("#4a7a7a", "#8a6a45")],
    [/Bedouin/, eastern(WHITE, "#7a4a2a", "falcon-moon"), askari("#e6dcc0", { armour: undefined, long: true, weapon: "lance", horse: "#d9ccb4" })],
    [/Sudanese/, flag("pennon", "ball", fill(BLACK), emblem("high-shot", GOLD, 0.6, 0.28)), { cloth: "#d9a24a", long: true, skin: "#3f2a1f", hat: "turban", hatColor: "#c9402f", weapon: "bow" }],
    [/./, corps("#1f6b3f", WHITE, "falcon-moon"), arab("#8a9a6a", "#1f6b3f")],
  ],
  "genghis-mongols": [
    [/Kheshig.*Bela/, sulde(BLACK, "#d9402f", "wolf-howl"), lancer("#2f3a4a", "#1f1a17")],
    [/Kheshig/, sulde(BLACK, GOLD, "falcon-moon"), lancer("#2a2a30", "#1f1a17")],
    [/Lancers.*Right/, sulde(RED, WHITE, "horse-head"), lancer("#8a3a2a", "#4a3020")],
    [/Lancers/, sulde("#1f4f8c", WHITE, "horse-head"), lancer("#3f5a7a", "#6a4a32")],
    [/1/, sulde(WHITE, "#1f4f8c", "high-shot"), mongol("#3f5f8c", "#8a6a45")],
    [/2/, sulde("#d9a22e", BLACK, "high-shot"), mongol("#b5803a", "#5a3f2a")],
    [/3/, sulde("#2f7a4a", WHITE, "high-shot"), mongol("#4f6b3f", "#9a7a52")],
    [/4/, sulde("#7a2f6b", WHITE, "high-shot"), mongol("#7a5a7a", "#6b4a32")],
    [/5/, sulde("#c9672a", WHITE, "high-shot"), mongol("#a5603a", "#4a3626")],
    [/./, sulde("#5a6b7a", WHITE, "high-shot"), mongol("#6b6b60", "#b09a78")],
  ],
  "timur-timurids": [
    [/Guard/, rings(BLACK, GOLD), { ...timur, armour: "#2f3a4a", barding: "#7a1f24", horse: "#1f1a17" }],
    [/Chagatai/, rings("#1f5a8c", WHITE, "swallow"), timur],
    [/Miran/, rings(RED, WHITE, "swallow"), { ...timur, armour: "#8a3a2a" }],
    [/Rukh/, rings("#1f7a5a", WHITE, "swallow"), { ...timur, armour: "#3f6b5a", horse: "#8a6542" }],
    [/Vanguard/, flag("swallow", "tails", fill(GOLD), edge(BLACK, 0.06), emblem("dragon-head", BLACK, 0.74, 0.36)), { ...timur, armour: "#b58a3a" }],
    [/Tribal/, sulde("#c9572a", "#f4e8c8", "high-shot"), mongol("#8a5a3a", "#8a6a45")],
    [/Elephants/, flag("square", "ball", fill("#6b1f4a"), edge(GOLD, 0.08), emblem("elephant-head", GOLD, 0.8)), { cloth: "#c9a86a", armour: STEEL, hat: "conical", hatColor: STEEL, weapon: "bow", mount: "elephant", horse: "#77716a", barding: "#6b1f4a" }],
    [/Levy/, flag("flag", "ball", bands("#2f7a5a", WHITE, "#a5402a"), emblem("lion", "#7a5a1f", 0.56)), { cloth: "#8a9a7a", legs: "#6b5a42", skin: "#b98b62", hat: "turban", hatColor: "#e6dcc0", shield: "round", shieldColor: "#a5402a", weapon: "spear" }],
    [/./, flag("pennon", "ball", fill("#5a7a3f"), emblem("high-shot", WHITE, 0.6, 0.28)), { cloth: "#a58a5a", legs: "#6b5a42", skin: "#b98b62", hat: "turban", hatColor: "#c9b27a", weapon: "bow" }],
  ],
  "henry-v-english": [
    [/Henry's/, flag("square", "ball", ...england), harness(RED)],
    [/York/, flag("square", "spear", ...england, patch(WHITE, 0, 0.04, 1, 0.08), patch(WHITE, 0.15, 0.04, 0.09, 0.22), patch(WHITE, 0.455, 0.04, 0.09, 0.22), patch(WHITE, 0.76, 0.04, 0.09, 0.22)), harness(BLUE)],
    [/Camoys/, flag("square", "spear", fill(GOLD), patch(RED, 0, 0, 1, 0.36), each([[0.2, 0.18], [0.5, 0.18], [0.8, 0.18]], (x, y) => disc(WHITE, x, y, 0.09))), harness("#c9982e")],
    [/Right/, nation(WHITE, RED), longbow(WHITE, RED)],
    [/Left/, flag("swallow", "spear", fill(WHITE), cross(RED, 0.2, 0.3)), longbow("#c9c0a8", RED)],
    [/./, flag("square", "spear", fill("#1f6b3f"), each([[0.15, 0.15], [0.5, 0.12], [0.85, 0.15], [0.12, 0.5], [0.88, 0.5], [0.2, 0.86], [0.5, 0.9], [0.8, 0.86]], (x, y) => emblem("raven", WHITE, 0.2, x, y)), emblem("shield", WHITE, 0.46)), longbow("#4f7a4a", WHITE)],
  ],
  "joan-french": [
    [/La Hire/, flag("swallow", "spear", fill(BLACK), emblem("vine-leaf", WHITE, 0.76, 0.36)), { ...harness(RED, "lance"), mount: "horse", horse: "#2b211b", barding: RED }],
    [/Joan/, flag("swallow", "ball", fill(WHITE), edge(GOLD, 0.04), each([[0.16, 0.25], [0.16, 0.75], [0.36, 0.5], [0.56, 0.25], [0.56, 0.75]], (x, y) => emblem("fleur-de-lys", GOLD, 0.3, x, y))), { ...harness(WHITE, "lance"), mount: "horse", horse: "#e0d6c2", barding: WHITE }],
    [/Dunois/, flag("square", "spear", ...lilies(), patch(WHITE, 0.1, 0.04, 0.8, 0.07), saltireLine(WHITE)), harness(BLUE)],
    [/Alençon/, flag("square", "spear", ...lilies(), edge(RED, 0.13), each([[0.06, 0.06], [0.5, 0.06], [0.94, 0.06], [0.06, 0.5], [0.94, 0.5], [0.06, 0.94], [0.5, 0.94], [0.94, 0.94]], (x, y) => disc(WHITE, x, y, 0.05))), harness("#3f6ab0")],
    [/Scottish/, flag("flag", "spear", fill(BLUE), saltire(WHITE, 0.2)), longbow("#4a6a9a", WHITE)],
    [/Crossbowmen/, nation(BLUE, WHITE), crossbow("#4a5f94")],
    [/Militia/, flag("flag", "spear", fill(RED), patch(BLUE, 0, 0, 1, 0.34), each([[0.2, 0.17], [0.5, 0.17], [0.8, 0.17]], (x, y) => emblem("fleur-de-lys", GOLD, 0.28, x, y)), each([[0.3, 0.55], [0.7, 0.55], [0.5, 0.82]], (x, y) => disc(WHITE, x, y, 0.1))), { ...footman("#a5503a", BLUE, GOLD), weapon: "halberd", shield: undefined }],
    [/./, flag("swallow", "spear", fill(BLUE), emblem("pirate-cannon", GOLD, 0.74, 0.36)), { cloth: "#4a5f94", legs: "#6b5a42", hat: "hood", hatColor: RED, weapon: "none" }],
  ],
  "wallace-scots": [
    [/Wallace/, flag("flag", "spear", fill("#1f56a5"), saltire(WHITE, 0.2)), schiltron("#6b7a5a", "#1f56a5")],
    [/Moray/, flag("square", "spear", fill("#1f56a5"), each([[0.28, 0.28], [0.72, 0.28], [0.5, 0.72]], (x, y) => star(WHITE, x, y, 0.2))), schiltron("#5a6b86", WHITE)],
    [/Common/, flag("flag", "ball", fill("#f0c02e"), edge(RED, 0.09), emblem("lion", RED, 0.76)), schiltron("#8a6a45", "#f0c02e")],
    [/Axemen/, flag("swallow", "spear", fill("#1f4f3a"), emblem("crossed-axes", WHITE, 0.74, 0.36)), { ...schiltron("#7a5a42", RED), weapon: "axe" }],
    [/Archers/, flag("pennon", "spear", fill("#2f6b3c"), emblem("stag-head", GOLD, 0.6, 0.28)), { ...schiltron("#5a7a4a", RED), hat: "hood", hatColor: "#4f6b3a", shield: undefined, weapon: "bow" }],
    [/./, flag("swallow", "ball", fill("#f0c02e"), emblem("lion", RED, 0.76, 0.36)), knight("#f0c02e", "#f0c02e", RED, undefined)],
  ],
  "suleiman-ottomans": [
    [/Janissaries \(Right/, eastern(RED, GOLD, "dervish-swords"), { cloth: "#a5281f", long: true, legs: WHITE, skin: "#c99a76", hat: "bork", hatColor: WHITE, weapon: "musket" }],
    [/Janissaries/, eastern(WHITE, "#1f6b3f", "dervish-swords"), { cloth: "#1f5a8c", long: true, legs: WHITE, skin: "#c99a76", hat: "bork", hatColor: WHITE, weapon: "musket" }],
    [/Guns/, eastern(RED, GOLD, "pirate-cannon"), { cloth: "#a5281f", long: true, hat: "turban", hatColor: WHITE, weapon: "none" }],
    [/Porte/, eastern(RED, GOLD, "falcon-moon"), askari("#a5281f", { armour: "#b0b4ba", hat: "conical", hatColor: "#c9a24a", weapon: "lance", barding: RED })],
    [/Rumelian.*Right/, eastern("#1f6b3f", GOLD, "falcon-moon"), askari("#3f7a4a", { weapon: "lance" })],
    [/Rumelian/, eastern("#f0c22e", RED, "falcon-moon"), askari("#c9982e", { weapon: "lance", horse: "#4a3020" })],
    [/Bali/, eastern(BLACK, WHITE, "wolf-howl"), askari("#5a5a62", { armour: undefined, weapon: "sabre", horse: "#2b211b" })],
    [/Akinci.*Right/, flag("pennon", "tails", bands(RED, WHITE), emblem("horse-head", BLACK, 0.56, 0.27)), askari("#b5603a", { armour: undefined, hat: "fur", hatColor: "#8a2a1f" })],
    [/Akinci/, flag("pennon", "tails", bands("#1f6b3f", WHITE), emblem("horse-head", BLACK, 0.56, 0.27)), askari("#5a7a4a", { armour: undefined, hat: "fur", hatColor: "#1f4f3a" })],
    [/Azab Archers/, flag("pennon", "ball", fill(RED), emblem("high-shot", WHITE, 0.6, 0.28)), { cloth: "#c9704a", legs: BLUE, hat: "turban", hatColor: RED, weapon: "bow" }],
    [/./, corps(RED, WHITE, "crossed-sabres"), { cloth: "#c9704a", legs: BLUE, hat: "turban", hatColor: RED, shield: "round", shieldColor: "#1f6b3f", weapon: "halberd" }],
  ],
  "nobunaga-oda": [
    [/Sassa/, nobori(BLACK, each([[0.5, 0.22], [0.5, 0.5], [0.5, 0.78]], (x, y) => emblem("flower-emblem", WHITE, 0.25, x, y))), ashigaru("#2a2a30", "musket")],
    [/Ban,/, nobori(WHITE, patch(BLACK, 0, 0.12, 1, 0.14), patch(BLACK, 0, 0.43, 1, 0.14), patch(BLACK, 0, 0.74, 1, 0.14)), ashigaru("#6b2f24", "musket")],
    [/Sakai's Matchlocks/, nobori(WHITE, disc(RED, 0.5, 0.3, 0.16), patch(RED, 0, 0.72, 1, 0.28)), ashigaru("#8a5a2e", "musket")],
    [/Horse Guards/, coins, samurai("#2a2a30", { weapon: "lance", mount: "horse", horse: "#4a3020", cape: "#e8b92e" })],
    [/Shibata/, nobori(BLACK, each([[0.5, 0.28], [0.5, 0.66]], (x, y) => emblem("crow-dive", WHITE, 0.32, x, y))), ashigaru("#3a3a42", "pike")],
    [/Hashiba/, nobori("#a5281f", disc(GOLD, 0.5, 0.36, 0.11), disc(GOLD, 0.5, 0.58, 0.16), patch(GOLD, 0.44, 0.2, 0.12, 0.1)), ashigaru("#a5482f", "pike")],
    [/Nobutada/, quince("#1f4f8c", GOLD), ashigaru("#3f5f8c", "pike")],
    [/Vassals/, quince("#e8b92e", BLACK), ashigaru("#b5862e", "pike")],
    [/Honda/, nobori(WHITE, words("本", BLACK, 0.36, 0.5, 0.3), emblem("stag-head", BLACK, 0.4, 0.5, 0.72)), samurai("#1d1d20", { weapon: "spear" })],
    [/Sakakibara/, nobori(RED, words("無", WHITE, 0.5)), ashigaru("#7a2f2a", "pike")],
    [/Tadatsugu/, hollyhock("#1f6b3f", WHITE), samurai("#3f6b4a")],
    [/./, quince(WHITE, "#a5281f"), ashigaru("#8a7a5a", "bow")],
  ],
  "nobunaga-okehazama": [
    [/Nobunaga/, coins, samurai("#2a2a30", { weapon: "lance", mount: "horse", horse: "#4a3020", cape: "#e8b92e" })],
    [/Samurai/, quince("#e8b92e", BLACK), samurai("#3a3640")],
    [/Right/, quince("#1f4f8c", GOLD), ashigaru("#3f5f8c", "pike")],
    [/Left/, quince("#a5281f", WHITE), ashigaru("#8a3a2f", "pike")],
    [/Archers/, quince(WHITE, "#a5281f"), ashigaru("#8a7a5a", "bow")],
    [/./, quince(BLACK, GOLD), ashigaru("#2a2a30", "musket")],
  ],
  "takeda-shingen": [
    [/Yamagata's/, nobori(BLACK, emblem("flower-emblem", WHITE, 0.4, 0.5, 0.3), patch(RED, 0, 0.62, 1, 0.38)), samurai("#b3202a", { weapon: "lance", mount: "horse", horse: "#6a4228", hatColor: "#b3202a" })],
    [/Naito/, nobori(WHITE, emblem("flower-emblem", BLACK, 0.4, 0.5, 0.32), patch(BLACK, 0, 0.7, 1, 0.1), patch(BLACK, 0, 0.86, 1, 0.1)), samurai("#5a5a62", { weapon: "lance", mount: "horse", horse: "#3a2a1f" })],
    [/Katsuyori/, nobori(WHITE, words("大", RED, 0.5)), samurai("#a5402f", { weapon: "lance", mount: "horse", horse: "#8a6542", hatColor: "#7a1f1f" })],
    [/Oyamada/, nobori("#1f4f8c", fourDiamonds(WHITE, 0.28, 0.32), fourDiamonds(WHITE, 0.72, 0.32)), ashigaru("#3f5f8c", "pike")],
    [/Baba/, nobori(WHITE, zigzag(BLACK, 0.34, 0.09), zigzag(BLACK, 0.54, 0.09)), ashigaru("#3a3a42", "pike")],
    [/Masakage's Foot/, nobori(BLACK, emblem("flower-emblem", WHITE, 0.4, 0.5, 0.5)), ashigaru("#b3202a", "pike")],
    [/Shingen/, nobori("#1a2350", column("疾如風", GOLD, 0.2, 0.7), column("徐如林", GOLD, 0.2, 0.28)), samurai("#7a1f24", { weapon: "spear", plume: WHITE })],
    [/Provincial/, nobori("#d9772e", fourDiamonds(BLACK)), ashigaru("#8a6a45", "pike")],
    [/Archers/, nobori(WHITE, fourDiamonds(RED)), ashigaru("#7a3a32", "bow")],
    [/./, nobori(RED, fourDiamonds(WHITE)), ashigaru("#5a2a2a", "musket")],
  ],
  "cuitlahuac-aztecs": [
    [/Shorn/, pantli("#1f6b9a", GOLD, "death-skull", WHITE), mexica("#d9a22e", "hair", "#1f6b9a", "#1f6b9a", GOLD)],
    [/Otomi/, pantli("#2f7a3f", WHITE, "crossed-swords", BLACK), mexica("#3f8a4a", "feathers", "#3fae6a", "#2f7a3f", WHITE)],
    [/Eagle/, pantli(WHITE, "#8a5a2e", "eagle-head", BLACK), mexica("#efe6d2", "feathers", "#8a5a2e", GOLD, "#a5281f")],
    [/Jaguar/, pantli("#d9922e", BLACK, "tiger-head", GOLD), mexica("#d08a2e", "hood", "#1d1d20", "#a5281f", GOLD)],
    [/Tenochtitlan/, pantli(RED, GOLD, "aztec-calendar-sun", "#7a1f1f"), mexica("#efe6d2", "hair", "#c9402f", "#c9402f", GOLD)],
    [/Tlatelolco/, pantli("#1f7a86", WHITE, "aztec-calendar-sun", "#1f4f5a"), mexica("#dfe6e2", "hair", "#1f7a86", "#1f7a86", WHITE)],
    [/Texcoco/, pantli("#7a2f6b", GOLD, "two-feathers", "#4a1f42"), mexica("#e6d8e0", "hair", "#7a2f6b", "#7a2f6b", GOLD)],
    [/Subject/, pantli("#6b7a3a", "#d9c99a", "wheat", "#3a4420"), mexica("#d9c99a", "hair", "#6b7a3a", "#8a6a45", "#d9c99a")],
    [/Dart/, pantli("#c9572a", WHITE, "spears", BLACK), { ...mexica("#efe6d2", "hair", "#c9572a", "#c9572a", WHITE), shield: undefined, weapon: "javelin" }],
    [/./, pantli("#3f5a8c", WHITE, "high-shot", BLACK), { ...mexica("#efe6d2", "hair", "#3f5a8c", "#3f5a8c", WHITE), shield: undefined, weapon: "bow" }],
  ],
  "pachacuti-inca": [
    [/Nobles/, flag("square", "ball", bands("#c9402f", "#e08a2e", "#f0cc3a", "#3f8a4a", "#2f6fae", "#5a3f86"), disc(GOLD, 0.5, 0.5, 0.36), emblem("heraldic-sun", "#a5281f", 0.62)), inca("#a5281f", GOLD, GOLD, "club")],
    [/Upper/, unancha(BLACK, WHITE, "falcon-moon", RED), inca("#efe8da", RED, RED, "club")],
    [/Lower/, unancha("#7a1f24", "#f0cc3a", "snake", WHITE), inca("#c9982e", "#7a1f24", "#7a1f24", "club")],
    [/Allied/, unancha("#1f6b5a", "#efe0b8", "deer", "#c9772e"), inca("#6b8a5a", "#c9772e", "#1f6b5a", "axe")],
    [/Long/, unancha("#1f4f8c", WHITE, "spears", GOLD), inca("#4a6f9a", GOLD, "#1f4f8c", "pike")],
    [/./, flag("pennon", "ball", check("#c9572a", "#efe0b8", 6, 4), emblem("sling", BLACK, 0.56, 0.27)), inca("#b5704a", WHITE, WHITE, "sling")],
  ],
  "shaka-zulu": ZULU,
  troops: [
    [/turkic-horse.*Amin/, sulde("#1f6b3f", WHITE, "crossed-sabres"), askari("#4f7a4a", { horse: "#5a3f2a" })],
    [/turkic-horse/, sulde(BLACK, WHITE, "falcon-moon"), askari("#3f5a6b", { hat: "conical", hatColor: STEEL })],
    [/shah-guard/, eastern(BLACK, GOLD, "falcon-moon"), askari("#2f2f38", { hat: "conical", hatColor: GOLD, armour: STEEL, weapon: "lance", barding: "#7a1f24" })],
    [/afghan-foot/, corps("#7a3f24", WHITE, "mountains"), arab("#a58a5a", "#7a3f24")],
  ],
};
/** The mark of a bastard son: a thin line from corner to corner. */
function saltireLine(color: string) {
  return (g: CanvasRenderingContext2D, w: number, h: number) => { g.strokeStyle = color; g.lineWidth = h * 0.05; g.beginPath(); g.moveTo(w * 0.4, h * 0.6); g.lineTo(w * 0.6, h * 0.4); g.stroke(); };
}
