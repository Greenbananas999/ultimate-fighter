/**
 * Works out what a warrior should LOOK like from the data we already have: where they are from,
 * how much armour they wear, what they carry. Nothing here affects a fight.
 * A warrior file can also carry an optional "look" block to override any of these guesses.
 */
import type { Warrior, Weapon } from "../data/schemas";
import type { BeardStyle, HairStyle } from "./human/face";

export type Helmet = "none" | "cap" | "softcap" | "crested" | "imperial" | "kabuto" | "greathelm" | "bascinet" | "nasal" | "furcap" | "headdress" | "headband" | "gladiator" | "gallic" | "turbanhelm" | "kulah" | "lamellar" | "headcloth" | "openbascinet" | "feathers" | "tricorne" | "kepi" | "slouch" | "bandana" | "steelpot" | "stahlhelm" | "conical" | "pileus" | "coral" | "cane" | "plumedhat" | "bork" | "lionmane" | "hood" | "szyszak" | "roach" | "bonnet" | "mahiole" | "stetson" | "sombrero" | "fedora" | "flatcap" | "turban" | "morion" | "bearskin" | "conehat" | "jingasa" | "ushanka" | "brodie" | "opshelmet" | "truckercap" | "roundcap" | "kellyhelm" | "balaclava" | "gasmask" | "snowhood" | "kevlar" | "domehelmet" | "beret" | "pakol" | "fieldcap" | "whitekepi" | "bearcap" | "sumerian" | "ostrich" | "tusk" | "taotie" | "phrygian" | "sasanian" | "huncap" | "suttonhoo" | "quetzal" | "tang" | "norman" | "gatorhat" | "keffiyeh" | "hachimaki" | "stovepipe";
export type Shield = "none" | "round" | "roundwood" | "tower" | "kite" | "oval" | "feathered" | "wicker" | "arched" | "thureos" | "dhal" | "lacquer" | "hide" | "cone" | "screen" | "square" | "gasha" | "targe" | "spined" | "pelta" | "linden" | "mat" | "trashlid";
/** How they carry themselves: drilled and economical, wild and heavy, or light on their feet. */
export type FightStyle = "disciplined" | "wild" | "agile";
export type Armor = "none" | "light" | "medium" | "heavy";
/** Broad region the man comes from: decides his bone structure and skin (exact skin colour is `skin`). */
export type People = "neanderthal" | "northern" | "mediterranean" | "neareastern" | "african" | "eastasian" | "steppe" | "american";

export interface Look {
  // ── The man ──
  people: People;
  /** A woman: her own body, face and skin; clothes are cut to fit whoever wears them. */
  woman: boolean;
  /** 0 = mid twenties, 1 = old. 0.3 is a weathered veteran. */
  age: number;
  build: "lean" | "average" | "strong" | "heavy";
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  beardStyle: BeardStyle;
  /** Older warrior files only say "beard: true"; that means a short beard. */
  beard: boolean;
  paint: "none" | "woad" | "red" | "black" | "moko";
  // ── Colours ──
  cloth: string;
  trim: string;
  metal: string;
  /** Trousers and sleeves under armour. */
  legCloth: string;
  wrapColor: string;
  bootColor: string;
  // ── Clothes, from the skin outwards ──
  clothes: "none" | "tunic" | "robe" | "loincloth" | "kilt" | "linenkilt" | "flax" | "wrapper" | "plaid" | "kaunakes" | "skins" | "fleece" | "hakama";
  /** Pattern of tunic and trousers: checks and chessboard squares use `trim` as the second colour. Camouflage, desert chips and pinstripe are for modern clothes; strips are sewn hides, studs are metal discs on the cloak. */
  weave: "plain" | "check" | "chess" | "camo" | "pinstripe" | "chips" | "strips" | "studs";
  sleeves: "none" | "short" | "long";
  /** Covered legs (trousers, hakama, leg armour) instead of bare. */
  trousers: boolean;
  torso: "none" | "muscle" | "linen" | "banded" | "laced" | "lacquered" | "mail" | "scale" | "padded" | "plate" | "pelt" | "beast" | "surcoat" | "mailplates" | "mirrors" | "coat" | "sackcoat" | "fieldjacket" | "shirt" | "leopard" | "yoke" | "slashed" | "wrapfront" | "hussar" | "suit" | "greatcoat" | "combat" | "tanktop" | "kameez" | "workshirt" | "huntingshirt" | "kelly" | "telogreika" | "fatigues" | "parka" | "capote" | "dendra" | "rawhide" | "clibanarius" | "jaguarvest" | "mingguang" | "hauberk" | "showdress" | "frockcoat";
  arms: "bare" | "bracers" | "metal" | "splints" | "plate" | "wraps" | "rings" | "tufts" | "manica" | "wristguard" | "laminae" | "jade" | "gloves";
  legs: "bare" | "trousers" | "wraps" | "greaves" | "splints" | "plate" | "tufts" | "mail" | "gladiator" | "leggings" | "breeches" | "gaiters" | "fringes" | "hose" | "stockings" | "shorts" | "hides" | "laminae" | "jade" | "trunks";
  feet: "bare" | "sandals" | "shoes" | "boots" | "tabi" | "flipflops" | "boxingboots" | "slippers";
  helmet: Helmet;
  /** Pince-nez spectacles. */
  glasses: boolean;
  /** Colour of the crest, plume, horns or feathers (null = none). */
  crest: string | null;
  cape: string | null;
  /** Colour of what hangs round his neck (null = nothing), and what it is. */
  necklace: string | null;
  neckwear: "teeth" | "beads" | "torc" | "collar" | "pendant" | "hairpipe" | "gorget" | "scarf";
  // ── What he carries ──
  shield: Shield;
  shieldColor: string;
  /** What is painted on the shield or coat. */
  emblem: "none" | "cross" | "lambda" | "wings" | "spiral" | "steps" | "sun" | "dragon";
  /** Belts and pouches: white crossbelts, a cartridge box on a sling, canvas webbing, a strap full of pistols, a gunman's holster belt, cartridge belts, a plate carrier, magazine pouches, a nylon field belt, a flak vest over it, leather cartridge boxes, sacks of grenades... */
  kit: "none" | "crossbelts" | "cartridge" | "webbing" | "baldric" | "holster" | "bandolier" | "bandoliers" | "platecarrier" | "chestrig" | "apostles" | "drumpouch" | "powderhorn" | "fieldbelt" | "flakvest" | "cartridgeboxes" | "grenadebags" | "marshal";
  // ── Everything else ──
  armor: Armor;
  style: FightStyle;
}

/** Recognisable cultures. First match wins; anything else gets a sensible generic soldier. */
const CULTURES: { match: RegExp; look: Partial<Look> }[] = [
  // Gunpowder ages first, so that "British Redcoat" isn't dressed as an English knight.
  { match: /redcoat|continental soldier|minuteman|grenadier guard|napoleonic|musketman/, look: { people: "northern", cloth: "#8e2320", trim: "#1f3a63", metal: "#c9a24a", legCloth: "#e6dfcc", clothes: "none", sleeves: "long", trousers: true, torso: "coat", arms: "bare", legs: "gaiters", feet: "shoes", helmet: "tricorne", hairStyle: "tied", beardStyle: "none", kit: "crossbelts" } },
  { match: /union infantry|confederate|civil war/, look: { people: "northern", cloth: "#1d2740", trim: "#2a3654", metal: "#c9a24a", legCloth: "#6f8aa6", clothes: "none", sleeves: "long", trousers: true, torso: "sackcoat", arms: "bare", legs: "trousers", feet: "shoes", helmet: "kepi", beardStyle: "full", kit: "cartridge" } },
  { match: /pirate|buccaneer|corsair/, look: { cloth: "#d9cfb8", trim: "#8c2a22", legCloth: "#3a3f52", clothes: "none", sleeves: "long", trousers: true, torso: "shirt", arms: "bare", legs: "breeches", feet: "shoes", helmet: "bandana", crest: "#8c2a22", hairStyle: "long", beardStyle: "full", kit: "baldric" } },
  // Gunmen of the last centuries, from the fighters already in the game.
  { match: /arquebus|tercio|conquistador/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "mediterranean", cloth: "#6d1f1c", trim: "#c9973c", metal: "#a7adb2", legCloth: "#7a2a20", torso: "slashed", legs: "hose", feet: "shoes", helmet: "morion", kit: "apostles" } },
  { match: /cowboy|gunslinger|gunfighter|outlaw|sheriff|old west|wild west/, look: { crest: "#6b4a2e", clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#8a7b63", trim: "#4a3323", metal: "#b8924a", legCloth: "#4d5a6b", bootColor: "#4a2c1a", torso: "shirt", legs: "trousers", feet: "boots", helmet: "stetson", kit: "holster", necklace: "#8c2a22", neckwear: "scarf" } },
  { match: /frontiersman|mountain man|fur trapper|backwoods/, look: { crest: "#3a3128", clothes: "none", sleeves: "long", trousers: false, arms: "bare", people: "northern", cloth: "#a58a5f", trim: "#c0a878", metal: "#b8924a", legCloth: "#7a5c3a", torso: "huntingshirt", legs: "leggings", feet: "shoes", helmet: "slouch", kit: "powderhorn" } },
  { match: /mexican revol|villista|zapatista/, look: { crest: "#b89a62", clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "american", cloth: "#cfc3a4", trim: "#5a3a26", metal: "#b8924a", legCloth: "#7a6a50", bootColor: "#4a2c1a", skin: "#b07a50", torso: "shirt", legs: "trousers", feet: "boots", helmet: "sombrero", kit: "bandoliers", necklace: "#7d221a", neckwear: "scarf" } },
  { match: /gangster|mobster|mafia|\bfbi\b|\bcia\b|\bkgb\b|secret agent|detective/, look: { crest: "#3f4247", clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#4b4f57", trim: "#6e1f24", metal: "#8a8d92", legCloth: "#4b4f57", torso: "suit", legs: "trousers", feet: "shoes", helmet: "fedora", kit: "none" } },
  { match: /doughboy|\bwwi\b|\bww1\b|first world war/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#6e6647", trim: "#5c5439", metal: "#565a42", legCloth: "#6e6647", wrapColor: "#837b57", torso: "fieldjacket", legs: "wraps", feet: "shoes", helmet: "brodie", kit: "webbing" } },
  { match: /soviet|red army/, look: { crest: "#6b6255", clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#77714f", trim: "#5b5338", metal: "#6d6a4c", legCloth: "#5f5f42", bootColor: "#1d1815", torso: "telogreika", legs: "trousers", feet: "boots", helmet: "ushanka", kit: "drumpouch" } },
  // Soldiers of the last hundred and thirty years.
  { match: /foreign legion|legionnaire|zouave/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#39465c", trim: "#8c2a22", metal: "#c9a24a", legCloth: "#ded8c8", wrapColor: "#1d1916", torso: "capote", legs: "gaiters", feet: "shoes", helmet: "whitekepi", kit: "cartridgeboxes" } },
  { match: /\bboer\b|afrikaner/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#6b5a43", trim: "#54452f", metal: "#5a4a34", legCloth: "#7d7059", bootColor: "#3a2417", crest: "#6e6048", torso: "sackcoat", legs: "trousers", feet: "boots", helmet: "slouch", beardStyle: "full", kit: "bandolier" } },
  { match: /stormtrooper|stosstrupp|sturm/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#697062", trim: "#59604f", metal: "#5d6650", crest: "#7a5a38", legCloth: "#5d5f58", wrapColor: "#5b5a4a", torso: "fieldjacket", legs: "wraps", feet: "shoes", helmet: "stahlhelm", kit: "grenadebags" } },
  { match: /imperial japan|japanese (soldier|infantry)/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "eastasian", cloth: "#7c7448", trim: "#6a6340", metal: "#6a5a38", legCloth: "#7c7448", wrapColor: "#5a3a22", torso: "fieldjacket", legs: "wraps", feet: "shoes", helmet: "fieldcap", kit: "cartridgeboxes", skin: "#cda078", hair: "#0e0d0f", hairStyle: "cropped", beardStyle: "stubble" } },
  { match: /finnish|finland|winter war/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#dfe0dc", trim: "#b9bab4", metal: "#8a8d86", legCloth: "#dfe0dc", bootColor: "#4a3524", torso: "parka", legs: "trousers", feet: "boots", helmet: "snowhood", kit: "none" } },
  { match: /north korea|\bdprk\b/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "eastasian", build: "lean", cloth: "#6f6b42", trim: "#5c5836", metal: "#565a3a", legCloth: "#6f6b42", bootColor: "#1d1b19", torso: "fatigues", legs: "trousers", feet: "boots", helmet: "domehelmet", kit: "chestrig", skin: "#c99a70", hair: "#0e0d0f", hairStyle: "cropped", beardStyle: "none" } },
  { match: /desert storm|gulf war|us marine/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#b9a47e", trim: "#86684a", metal: "#4f5537", legCloth: "#b9a47e", bootColor: "#1d1b19", weave: "chips", torso: "fatigues", legs: "trousers", feet: "boots", helmet: "kevlar", hairStyle: "cropped", beardStyle: "none", kit: "flakvest" } },
  { match: /vietnam war|us soldier.*vietnam/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#5f6643", trim: "#4d5436", metal: "#6b7048", crest: "#4a3f2a", legCloth: "#5f6643", bootColor: "#23211d", torso: "fatigues", legs: "trousers", feet: "boots", helmet: "steelpot", hairStyle: "cropped", kit: "fieldbelt" } },
  { match: /iraq/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "neareastern", cloth: "#69694a", trim: "#55553a", metal: "#6c6a4e", legCloth: "#69694a", bootColor: "#1d1b19", torso: "fatigues", legs: "trousers", feet: "boots", helmet: "beret", crest: "#1b1b1d", hair: "#15100c", beardStyle: "moustache", kit: "chestrig" } },
  { match: /navy seal|spetsnaz|special forces|special operations|commando|\bsas\b|delta force/, look: { clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "northern", cloth: "#8d7f62", trim: "#6f6248", metal: "#7d6f52", legCloth: "#8d7f62", bootColor: "#7a6040", torso: "combat", legs: "trousers", feet: "boots", helmet: "opshelmet", beardStyle: "full", kit: "platecarrier", weave: "camo" } },
  { match: /taliban|mujahid|afghan/, look: { crest: "#2a2825", clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "neareastern", cloth: "#8d8468", trim: "#4a4132", metal: "#6d6a5c", legCloth: "#8d8468", skin: "#b5835a", torso: "kameez", legs: "trousers", feet: "sandals", helmet: "turban", beardStyle: "long", kit: "chestrig" } },
  { match: /viet ?cong|vietminh|viet minh/, look: { crest: "#c9ae76", clothes: "none", sleeves: "long", trousers: true, arms: "bare", people: "eastasian", cloth: "#22211f", trim: "#22211f", metal: "#5a5038", legCloth: "#22211f", torso: "workshirt", legs: "trousers", feet: "sandals", helmet: "conehat", kit: "chestrig", necklace: "#59616b", neckwear: "scarf", skin: "#c4946a" } },
  { match: /wwii|ww2|second world war|1944/, look: { people: "northern", cloth: "#6f6c4c", trim: "#5f5c3e", metal: "#4a5038", legCloth: "#6a5d43", clothes: "none", sleeves: "long", trousers: true, torso: "fieldjacket", arms: "bare", legs: "gaiters", feet: "shoes", helmet: "steelpot", hairStyle: "cropped", kit: "webbing" } },
  // The first soldiers, and the ages between Rome and the Vikings.
  { match: /copper age|neolithic|stone age|bronze age europe/, look: { people: "mediterranean", cloth: "#8a6a48", trim: "#33251a", metal: "#b9683a", legCloth: "#a98a63", clothes: "tunic", weave: "strips", sleeves: "long", trousers: false, torso: "none", arms: "bare", legs: "hides", feet: "shoes", helmet: "bearcap", crest: "#3a271a", hairStyle: "long", beardStyle: "full" } },
  { match: /sumer|akkad/, look: { people: "neareastern", cloth: "#d8cba8", trim: "#a8683a", metal: "#b86f3e", clothes: "kaunakes", weave: "studs", trousers: false, torso: "none", arms: "bare", legs: "bare", feet: "bare", helmet: "sumerian", cape: "#7a5638", neckwear: "beads", hairStyle: "shaved", beardStyle: "none", skin: "#a8744c" } },
  { match: /kerma|nubia|kush/, look: { people: "african", build: "lean", cloth: "#e2d3b0", trim: "#a5672f", metal: "#b98445", clothes: "fleece", trousers: false, torso: "none", arms: "wristguard", legs: "bare", feet: "sandals", helmet: "ostrich", crest: "#f0eadc", necklace: "#efe6d0", neckwear: "beads", skin: "#4e3122", hair: "#0d0b0a", hairStyle: "curly", beardStyle: "none" } },
  { match: /mycen|achaean|trojan/, look: { people: "mediterranean", cloth: "#7a2b22", trim: "#d8a85a", metal: "#b8813f", clothes: "tunic", sleeves: "short", trousers: false, torso: "dendra", arms: "bracers", legs: "greaves", feet: "sandals", helmet: "tusk", crest: "#2a1a14", hairStyle: "long", beardStyle: "full" } },
  { match: /\bshang\b|anyang/, look: { people: "eastasian", cloth: "#5a231c", trim: "#1f1714", metal: "#a67c40", legCloth: "#3b2c22", clothes: "tunic", sleeves: "long", trousers: true, torso: "rawhide", arms: "bracers", legs: "wraps", feet: "shoes", helmet: "taotie", crest: "#8a1f1a", shield: "spined", shieldColor: "#7a241c", skin: "#c99a70", hair: "#0e0d0f", hairStyle: "topknot", beardStyle: "goatee" } },
  { match: /macedon|hypaspist|phalangite/, look: { people: "mediterranean", cloth: "#5b2f6e", trim: "#8a1f2a", metal: "#c0934a", clothes: "tunic", sleeves: "short", trousers: false, torso: "linen", arms: "bare", legs: "greaves", feet: "sandals", helmet: "phrygian", crest: "#e8dfca", cape: "#6a3a7a", shield: "pelta", shieldColor: "#c39a50", beardStyle: "none" } },
  { match: /sasan|sassan|savaran/, look: { people: "neareastern", cloth: "#7d2136", trim: "#d0a047", metal: "#a4abb1", legCloth: "#6a1d30", clothes: "tunic", sleeves: "long", trousers: true, torso: "clibanarius", arms: "laminae", legs: "laminae", feet: "shoes", helmet: "sasanian", crest: "#7d2136", skin: "#b5835a", hair: "#15100c", hairStyle: "curly", beardStyle: "full" } },
  { match: /\bhuns?\b|hunnic/, look: { people: "steppe", cloth: "#6e3626", trim: "#c9a24a", metal: "#8a8f94", legCloth: "#8a6b48", bootColor: "#3d2416", clothes: "robe", sleeves: "long", trousers: true, torso: "none", arms: "bracers", legs: "trousers", feet: "boots", helmet: "huncap", crest: "#5b432c", necklace: "#d6a83c", neckwear: "torc", skin: "#b9875c", hair: "#120e0c", hairStyle: "sidebraids", beardStyle: "moustache" } },
  { match: /anglo-saxon|saxon england|sutton hoo/, look: { people: "northern", cloth: "#3e5a48", trim: "#c9973c", metal: "#a9adb0", legCloth: "#5a4a38", wrapColor: "#7d6b4c", clothes: "tunic", sleeves: "long", trousers: true, torso: "mail", arms: "bare", legs: "wraps", feet: "shoes", helmet: "suttonhoo", crest: "#d0a047", cape: "#6b2320", shield: "linden", shieldColor: "#7a2e22", beardStyle: "full", hairStyle: "long" } },
  { match: /\bmaya\b/, look: { people: "american", cloth: "#e6dcc2", trim: "#1f7f78", metal: "#3f9a80", clothes: "loincloth", trousers: false, torso: "jaguarvest", arms: "jade", legs: "jade", feet: "sandals", helmet: "quetzal", crest: "#1d7a4e", necklace: "#3f9a80", paint: "red", shield: "mat", shieldColor: "#c9a764", skin: "#9a6138", hair: "#0f0d0c", hairStyle: "topknot", beardStyle: "none" } },
  { match: /\btang\b/, look: { people: "eastasian", cloth: "#a5381f", trim: "#2f6b5a", metal: "#9ba1a6", legCloth: "#d8c8a4", bootColor: "#1d1a19", clothes: "robe", sleeves: "long", trousers: true, torso: "mingguang", arms: "metal", legs: "trousers", feet: "boots", helmet: "tang", crest: "#a5281c", skin: "#cfa078", hair: "#0e0d0f", hairStyle: "topknot", beardStyle: "goatee" } },
  { match: /norman (knight|warrior|soldier|horseman)/, look: { people: "northern", cloth: "#2f4a6b", trim: "#b8862f", metal: "#979da3", legCloth: "#8a3a26", wrapColor: "#b89a5a", clothes: "tunic", sleeves: "long", trousers: true, torso: "hauberk", arms: "bare", legs: "wraps", feet: "shoes", helmet: "norman", shield: "kite", shieldColor: "#d9c9a0", emblem: "dragon", hairStyle: "cropped", beardStyle: "none" } },
  { match: /spart|hoplite|greek|greece|macedon|athen/, look: { people: "mediterranean", cloth: "#7d1a18", trim: "#c9a24a", metal: "#b98a45", clothes: "tunic", sleeves: "short", torso: "muscle", arms: "bracers", legs: "greaves", feet: "sandals", helmet: "crested", crest: "#8f1a17", shield: "round", shieldColor: "#a87a38", emblem: "lambda", cape: "#7d1a18", skin: "#c18f68", hair: "#1f140d", hairStyle: "long", beardStyle: "full" } },
  { match: /roman|legion|rome|praetorian|gladiator/, look: { people: "mediterranean", cloth: "#7f2019", trim: "#c79a48", metal: "#b4b9be", clothes: "tunic", sleeves: "short", torso: "banded", trousers: false, arms: "bracers", legs: "bare", feet: "sandals", helmet: "imperial", crest: "#9a1c18", shield: "tower", shieldColor: "#8a1b17", emblem: "wings", skin: "#c4946e", hair: "#241710", hairStyle: "cropped", beardStyle: "stubble" } },
  { match: /samurai|japan|ronin|ninja|ashigaru/, look: { people: "eastasian", cloth: "#20233a", legCloth: "#262a45", trim: "#a3231f", metal: "#2b2b31", clothes: "tunic", sleeves: "long", trousers: true, torso: "lacquered", arms: "splints", legs: "splints", feet: "tabi", helmet: "kabuto", crest: "#d4af37", skin: "#d0a47c", hair: "#0e0d0f", hairStyle: "topknot", beardStyle: "goatee" } },
  { match: /berserk|ulfhed/, look: { people: "northern", build: "strong", cloth: "#4a3a2a", legCloth: "#4b4334", wrapColor: "#7d7056", trim: "#c9a24a", metal: "#8d949b", clothes: "none", torso: "pelt", trousers: true, arms: "rings", legs: "wraps", feet: "shoes", helmet: "none", cape: "#4a3a2c", paint: "woad", skin: "#d9ab86", hair: "#9a6a30", hairStyle: "long", beardStyle: "long", shield: "roundwood", shieldColor: "#3d5a80", emblem: "spiral" } },
  { match: /viking|norse|scandinav|dane|saxon|celt|gaul|german/, look: { people: "northern", cloth: "#4c5a4a", legCloth: "#5a4632", wrapColor: "#83765b", trim: "#a8823f", metal: "#8d949b", clothes: "tunic", sleeves: "long", trousers: true, arms: "bracers", legs: "wraps", feet: "shoes", cape: "#4f3d2b", skin: "#dbb08c", hair: "#a87436", hairStyle: "long", beardStyle: "full", shield: "roundwood", shieldColor: "#3d5a80", emblem: "spiral" } },
  { match: /crusad|templar|teuton|hospitall/, look: { people: "northern", cloth: "#d8d0bd", trim: "#8c1c1c", metal: "#a9afb5", clothes: "tunic", sleeves: "long", trousers: true, torso: "plate", arms: "metal", legs: "trousers", feet: "boots", helmet: "greathelm", crest: null, shield: "kite", shieldColor: "#d8d0bd", emblem: "cross", skin: "#d7a985", hair: "#5a3d24", beardStyle: "short" } },
  { match: /knight|england|english|france|french|medieval/, look: { people: "northern", cloth: "#8a1a1a", trim: "#e4dcc6", metal: "#c0c6cc", clothes: "tunic", sleeves: "long", trousers: true, torso: "plate", arms: "plate", legs: "plate", helmet: "bascinet", crest: "#8a1a1a", emblem: "cross", skin: "#d7a985", hair: "#5a3d24", beardStyle: "short", shieldColor: "#8a1a1a" } },
  { match: /mongol|steppe|hun\b|tatar|turk|scyth|cossack/, look: { people: "steppe", cloth: "#24507a", legCloth: "#4a3524", trim: "#b98d3c", metal: "#777d83", clothes: "robe", sleeves: "long", trousers: true, torso: "laced", arms: "bracers", legs: "trousers", feet: "boots", bootColor: "#4a2c1a", helmet: "furcap", skin: "#bd8b5f", hair: "#120e0c", hairStyle: "braids", beardStyle: "goatee", shield: "none", shieldColor: "#6b4a2b" } },
  { match: /aztec|jaguar|eagle warrior|maya|mexic|tenoch|inca/, look: { people: "american", build: "strong", cloth: "#c88a35", trim: "#1f8f84", metal: "#c9a24a", clothes: "none", torso: "beast", trousers: false, arms: "bare", legs: "bare", feet: "sandals", helmet: "headdress", crest: "#1f7d56", shield: "feathered", shieldColor: "#1f8f84", emblem: "steps", paint: "black", necklace: "#3aa99a", skin: "#a36c42", hair: "#0f0d0c", hairStyle: "none", beardStyle: "none" } },
  { match: /zulu|impi|africa|maasai|nubia/, look: { people: "african", build: "strong", cloth: "#5a3a22", trim: "#b9a27a", metal: "#8d949b", clothes: "kilt", torso: "none", arms: "tufts", legs: "tufts", feet: "bare", helmet: "headband", crest: "#2f4f7a", shield: "oval", shieldColor: "#e9e4d8", necklace: "#e9dfc6", skin: "#573624", hair: "#0d0b0a", hairStyle: "curly", beardStyle: "none" } },
  { match: /persia|immortal|parthia|achaemen/, look: { people: "neareastern", cloth: "#5b3a7a", legCloth: "#b08a3c", trim: "#d4a93f", metal: "#b08f4a", clothes: "robe", sleeves: "long", trousers: true, torso: "scale", legs: "trousers", feet: "shoes", helmet: "softcap", crest: null, shield: "wicker", shieldColor: "#a07a45", skin: "#b5835a", hair: "#15100c", hairStyle: "curly", beardStyle: "full" } },
  { match: /arab|saracen|mamluk|ottoman|janissar|egypt/, look: { people: "neareastern", cloth: "#2f6257", legCloth: "#cbbf9f", trim: "#d4af37", metal: "#aeb4b8", clothes: "robe", sleeves: "long", trousers: true, torso: "mail", arms: "metal", legs: "trousers", feet: "boots", bootColor: "#6a2a1c", helmet: "cap", crest: "#d8d0bb", skin: "#b5835a", hair: "#15100c", beardStyle: "full", shieldColor: "#7a2f2f", emblem: "sun" } },
  { match: /china|chinese|han |ming|qin|shaolin|korea/, look: { people: "eastasian", cloth: "#6f1d1b", legCloth: "#3a3330", trim: "#8f6f2f", metal: "#55585e", clothes: "robe", sleeves: "long", trousers: true, torso: "laced", arms: "bracers", legs: "trousers", feet: "boots", bootColor: "#1d1a19", helmet: "cap", crest: null, skin: "#d0a47c", hair: "#0e0d0f", hairStyle: "topknot", beardStyle: "goatee" } },
  { match: /rajput|india|sikh|maratha|mughal/, look: { people: "neareastern", cloth: "#b5641e", legCloth: "#e2d6bd", trim: "#d4a93f", metal: "#aeb4ba", clothes: "robe", sleeves: "long", trousers: true, torso: "mirrors", arms: "metal", legs: "trousers", feet: "shoes", helmet: "kulah", crest: "#e8e0cc", shield: "dhal", shieldColor: "#1d1512", emblem: "sun", skin: "#9c6b45", hair: "#0f0c0a", hairStyle: "none", beardStyle: "moustache" } },
  { match: /gallowglass|galloglass|scot|highland|irish|ireland|gael/, look: { people: "northern", build: "strong", cloth: "#b9a679", legCloth: "#4a4436", trim: "#6b2a1f", metal: "#8f959b", clothes: "none", sleeves: "long", trousers: true, torso: "padded", arms: "bracers", legs: "trousers", feet: "boots", helmet: "openbascinet", skin: "#dbb08c", hair: "#8a4a22", hairStyle: "none", beardStyle: "full" } },
  { match: /maori|māori|aotearoa|polynesia|hawaii|samoa|tonga/, look: { people: "american", build: "heavy", cloth: "#b59c66", trim: "#2a1c14", clothes: "flax", trousers: false, torso: "none", arms: "bare", legs: "bare", feet: "bare", helmet: "feathers", crest: "#e9e3d6", paint: "moko", necklace: "#2f6b4c", neckwear: "pendant", skin: "#8f5c3a", hair: "#0f0c0b", hairStyle: "topknot", beardStyle: "none" } },
  { match: /lakota|sioux|cheyenne|comanche|apache|plains|pawnee|blackfoot/, look: { people: "american", build: "lean", cloth: "#7d221a", trim: "#e8dfca", legCloth: "#a5814f", clothes: "loincloth", trousers: false, torso: "none", arms: "rings", legs: "leggings", feet: "shoes", helmet: "feathers", crest: "#ece5d6", paint: "red", necklace: "#e6dcc2", neckwear: "hairpipe", shield: "hide", shieldColor: "#c9a877", skin: "#a06a42", hair: "#0d0b0b", hairStyle: "braids", beardStyle: "none" } },
];

/** A steady colour picked from the warrior's id, for cultures we don't recognise. */
function hashHue(id: string): number {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

const SHIELD_WORD = /shield|aspis|scutum|buckler|chimalli|isihlangu|pavise|targe|dhal/;

/** The way a weapon is drawn and swung. */
export type WeaponKind = "sword" | "saber" | "shortsword" | "axe" | "greataxe" | "club" | "spear" | "shortspear" | "polearm" | "bow" | "javelin" | "shield" | "longgun" | "pistol" | "bayonet" | "butt" | "fists";

export function weaponKind(name: string, range: Weapon["range"]): WeaponKind {
  const n = name.toLowerCase();
  // A soldier's musket is three weapons in one: it shoots, stabs with the bayonet and clubs with the butt.
  if (range === "long" && /pistol|revolver/.test(n)) return "pistol";
  if (range === "long" && /musket|rifle|carbine|arquebus|matchlock|tanegashima|submachine|blunderbuss|shotgun|flintlock|\b(smg|gun)\b/.test(n)) return "longgun";
  if (/bayonet/.test(n)) return "bayonet";
  if (/\bbutt\b/.test(n)) return "butt";
  if (/\bfists?\b/.test(n)) return "fists";
  if (/felling axe/.test(n)) return "greataxe";
  if (/nunchaku/.test(n)) return "club";
  if (/bokken/.test(n)) return "sword";
  if (/shield bash|\bbash\b/.test(n) || (SHIELD_WORD.test(n) && range !== "long")) return "shield";
  if (/bow(?!ie)|yumi/.test(n)) return "bow";
  if (range === "long") return "javelin"; // thrown: javelins, darts, assegai, sling stones
  if (/zweih|great ?sword/.test(n)) return "sword"; // long enough to count as mid range, but swung like a sword
  if (/poleaxe|halberd|naginata|glaive|bill\b|falx|tepoztopilli|staff|taiaha|dagger-axe|modao/.test(n)) return "polearm";
  if (/iklwa|stabbing spear/.test(n)) return "shortspear";
  if (/spear|dory|yari|pilum|javelin|lance|pike|sarissa|assegai|trident/.test(n) || range === "mid") return "spear";
  if (/dane axe|great ?axe|two-handed axe|bardiche|sparth/.test(n)) return "greataxe";
  if (/axe|hatchet|tomahawk|francisca|spade|shovel/.test(n)) return "axe";
  if (/tewhatewha|patu|\bmere\b/.test(n)) return "club";
  if (/mace|club|hammer|leiomano|knobkerrie|iwisa|macuahuitl|morning ?star|flail|cudgel|\bbat\b/.test(n)) return "club";
  if (/katana|sabre|cutlass|saber|scimitar|tachi|shamshir|szabla|yatagan|shotel|falchion|kopis|kilij|khopesh|talwar|machete|\bdao\b/.test(n)) return "saber";
  if (/gladius|xiphos|seax|dagger|jambiya|knife|short sword|wakizashi|tanto|akinakes|katar|pugio|sica|dirk|kunai|kukri/.test(n)) return "shortsword";
  return "sword";
}

/** Weapons held in both hands (when there is no shield on the other arm). */
export const TWO_HANDED: WeaponKind[] = ["greataxe", "polearm", "spear", "bow", "longgun", "bayonet", "butt"];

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
    people: "mediterranean",
    age: 0.18 + (hue % 30) / 100,
    build: strength >= 85 ? "strong" : speed >= 80 ? "lean" : "average",
    cloth: `hsl(${hue}, 35%, 26%)`,
    legCloth: "#4a3c2e",
    wrapColor: "#83765b",
    bootColor: "#3a2417",
    trim: `hsl(${(hue + 40) % 360}, 30%, 42%)`,
    metal: "#a9afb5",
    skin: "#c99a74",
    hair: "#2b1d14",
    hairStyle: "short",
    beardStyle: "stubble",
    paint: "none",
    clothes: "tunic",
    sleeves: armor === "none" ? "short" : "long",
    torso: ({ none: "none", light: "padded", medium: "mail", heavy: "plate" } as const)[armor],
    arms: ({ none: "bare", light: "bracers", medium: "bracers", heavy: "plate" } as const)[armor],
    legs: ({ none: "bare", light: "wraps", medium: "trousers", heavy: "plate" } as const)[armor],
    feet: armor === "none" ? "sandals" : "boots",
    helmet: armor === "none" ? "none" : armor === "light" ? "cap" : "nasal",
    crest: null,
    shield: "none",
    shieldColor: `hsl(${hue}, 40%, 28%)`,
    emblem: "none",
    kit: "none",
    cape: null,
    necklace: null,
    neckwear: "teeth",
    weave: "plain",
    woman: false,
    glasses: false,
    beard: false,
    trousers: armor !== "none",
    armor,
    style,
    ...culture,
  };
  // A shield is only drawn if the warrior actually carries one (or the culture always does).
  if (carriesShield && guess.shield === "none") guess.shield = "roundwood";
  if (!carriesShield && !/aztec|jaguar|zulu|impi/.test(text)) guess.shield = "none";
  const look: Look = { ...guess, ...(w.look ?? {}) };
  if (w.look?.beard !== undefined && w.look.beardStyle === undefined) look.beardStyle = w.look.beard ? "short" : "none";
  return look;
}
