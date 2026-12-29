import { z } from "zod";

// Shared 0–100 scale used for every stat. Best guesses are fine.
const stat = z.number().min(0).max(100);
const confidence = z.enum(["low", "medium", "high"]);
const slug = z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes");
/** The built-in ways of fighting (see src/sim/doctrine.ts). */
export const SIGNATURES = ["hammer", "reserves", "envelop", "feint", "turn-flank", "defend", "sledgehammer", "horse-wing"] as const;
/** Things a general can see before a battle that make him change his usual plan (see src/sim/situation.ts). */
export const SITUATIONS = ["outnumbered", "outnumbering", "stronger-horse", "weaker-horse", "open-ground", "high-ground", "river"] as const;
/** Where a people came from. The selection screens group by it. */
export const CONTINENTS = ["africa", "asia", "europe", "north-america", "south-america", "oceania"] as const;
export const placeInTime = { continent: z.enum(CONTINENTS).optional(), year: z.number().int().optional() }; // year = their peak; negative for BC

/** Ways of fighting together that men of different armies share. Three or more of a kind in a squad use it (see src/sim/squad/tactics.ts). */
export const TACTIC_NAMES = ["shieldwall", "volley", "arrows", "coverfire", "charge"] as const;
export type Tactic = (typeof TACTIC_NAMES)[number];

/** What a gun needs on top of the usual weapon numbers. Here the weapon's `speed` is how fast it fires again while still loaded. */
export const DuelFirearmSchema = z.object({
  /** Flintlocks and matchlocks hate rain; percussion caps mind it a little; cartridge guns don't care. */
  lock: z.enum(["matchlock", "flintlock", "percussion", "cartridge"]),
  /** Shots before it must be reloaded (a brace of three pistols = 3). */
  shots: z.number().int().min(1).max(100),
  /** Seconds to reload under pressure. */
  reload: z.number().min(1).max(120),
  /** How many times it can be reloaded in one duel. 0 = no time or no ammunition. */
  reloads: z.number().int().min(0).max(100),
  /** Distance in metres at which a good shot still hits a man-sized target. */
  reach: z.number().min(3).max(1000),
  /** Fired in one hand, and still usable in a clinch. */
  pistol: z.boolean().default(false),
  /** Automatic guns only: rounds let off with one pull of the trigger. */
  burst: z.number().int().min(1).max(10).default(1),
});
/** Names that are clearly guns, so a gun can't slip in without its firearm block and be thrown like a javelin. */
const GUN_WORD = /musket|rifle|pistol|revolver|carbine|arquebus|blunderbuss|shotgun|flintlock|submachine|\bsmg\b|\bgun\b|\bak-?(47|74)|\bm4a1\b/i;

export const WeaponSchema = z.object({
  name: z.string().min(1),
  range: z.enum(["short", "mid", "long", "special"]),
  damage: stat,
  accuracy: stat,
  speed: stat,
  armorPiercing: stat,
  notes: z.string().optional(),
  firearm: DuelFirearmSchema.optional(),
}).superRefine((w, ctx) => {
  if (w.firearm && w.range !== "long") ctx.addIssue({ code: "custom", path: ["range"], message: 'a weapon with a firearm block must have range "long" (list the bayonet or the butt as its own weapon)' });
  if (!w.firearm && w.range === "long" && GUN_WORD.test(w.name)) ctx.addIssue({ code: "custom", path: ["firearm"], message: "this looks like a gun: add a firearm block (lock, shots, reload, reloads, reach)" });
});

export const XFactorSchema = z.object({
  name: z.string().min(1),
  effect: z.enum(["morale", "attack", "defense", "speed", "stamina", "accuracy"]),
  value: z.number().min(-25).max(25),
});

/**
 * Optional appearance overrides for the 3D duel. Everything here is cosmetic.
 * Leave it out and the look is guessed from origin, armour and weapons (see src/render/duelLook.ts).
 */
export const LookSchema = z
  .object({
    people: z.enum(["neanderthal", "northern", "mediterranean", "neareastern", "african", "eastasian", "steppe", "american"]),
    age: z.number().min(0).max(1),
    build: z.enum(["lean", "average", "strong", "heavy"]),
    skin: z.string(),
    hair: z.string(),
    hairStyle: z.enum(["none", "shaved", "cropped", "short", "long", "tied", "topknot", "braids", "sidebraids", "curly", "wildtail"]),
    beardStyle: z.enum(["none", "stubble", "short", "full", "long", "moustache", "goatee", "handlebar", "fuses"]),
    beard: z.boolean(),
    woman: z.boolean(),
    glasses: z.boolean(),
    paint: z.enum(["none", "woad", "red", "black", "moko"]),
    cloth: z.string(),
    trim: z.string(),
    metal: z.string(),
    legCloth: z.string(),
    wrapColor: z.string(),
    bootColor: z.string(),
    clothes: z.enum(["none", "tunic", "robe", "loincloth", "kilt", "linenkilt", "flax", "wrapper", "plaid", "kaunakes", "fleece", "skins", "hakama"]),
    weave: z.enum(["plain", "check", "chess", "camo", "pinstripe", "chips", "strips", "studs"]),
    sleeves: z.enum(["none", "short", "long"]),
    trousers: z.boolean(),
    torso: z.enum(["none", "muscle", "linen", "banded", "laced", "lacquered", "mail", "scale", "padded", "plate", "pelt", "beast", "surcoat", "mailplates", "mirrors", "coat", "sackcoat", "fieldjacket", "shirt", "leopard", "yoke", "slashed", "wrapfront", "hussar", "suit", "greatcoat", "combat", "tanktop", "kameez", "workshirt", "huntingshirt", "kelly", "telogreika", "fatigues", "parka", "capote", "dendra", "rawhide", "clibanarius", "jaguarvest", "mingguang", "hauberk", "showdress", "frockcoat"]),
    arms: z.enum(["bare", "bracers", "metal", "splints", "plate", "wraps", "rings", "tufts", "manica", "wristguard", "laminae", "jade", "gloves"]),
    legs: z.enum(["bare", "trousers", "wraps", "greaves", "splints", "plate", "tufts", "mail", "gladiator", "leggings", "breeches", "gaiters", "fringes", "hose", "stockings", "shorts", "hides", "laminae", "jade", "trunks"]),
    feet: z.enum(["bare", "sandals", "shoes", "boots", "tabi", "flipflops", "boxingboots", "slippers"]),
    helmet: z.enum(["none", "cap", "softcap", "crested", "imperial", "kabuto", "greathelm", "bascinet", "nasal", "furcap", "headdress", "headband", "gladiator", "gallic", "turbanhelm", "kulah", "lamellar", "headcloth", "openbascinet", "feathers", "tricorne", "kepi", "slouch", "bandana", "steelpot", "stahlhelm", "conical", "pileus", "coral", "cane", "plumedhat", "bork", "lionmane", "hood", "szyszak", "roach", "bonnet", "mahiole", "stetson", "sombrero", "fedora", "flatcap", "turban", "morion", "bearskin", "conehat", "jingasa", "ushanka", "brodie", "opshelmet", "truckercap", "roundcap", "kellyhelm", "balaclava", "gasmask", "snowhood", "kevlar", "domehelmet", "beret", "pakol", "fieldcap", "whitekepi", "bearcap", "sumerian", "ostrich", "tusk", "taotie", "phrygian", "sasanian", "huncap", "suttonhoo", "quetzal", "tang", "norman", "gatorhat", "keffiyeh", "hachimaki"]),
    crest: z.string().nullable(),
    cape: z.string().nullable(),
    necklace: z.string().nullable(),
    neckwear: z.enum(["teeth", "beads", "torc", "collar", "pendant", "hairpipe", "gorget", "scarf"]),
    shield: z.enum(["none", "round", "roundwood", "tower", "kite", "oval", "feathered", "wicker", "arched", "thureos", "dhal", "lacquer", "hide", "cone", "screen", "square", "gasha", "targe", "spined", "pelta", "linden", "mat", "trashlid"]),
    shieldColor: z.string(),
    emblem: z.enum(["none", "cross", "lambda", "wings", "spiral", "steps", "sun", "dragon"]),
    kit: z.enum(["none", "crossbelts", "cartridge", "webbing", "baldric", "holster", "bandolier", "bandoliers", "platecarrier", "chestrig", "apostles", "drumpouch", "powderhorn", "fieldbelt", "flakvest", "cartridgeboxes", "grenadebags", "marshal"]),
    armor: z.enum(["none", "light", "medium", "heavy"]),
    style: z.enum(["disciplined", "wild", "agile"]),
  })
  .partial();

export const WarriorSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes"),
  name: z.string().min(1),
  era: z.string().min(1),
  origin: z.string().min(1),
  ...placeInTime,
  blurb: z.string().min(1),
  /** Two to four sentences on who these men really were, shown while a fight loads. Left out = the blurb is shown. */
  history: z.string().min(1).optional(),
  stats: z.object({
    strength: stat,
    speed: stat,
    endurance: stat,
    training: stat,
    armor: stat,
    health: stat,
  }),
  weapons: z.array(WeaponSchema).min(1),
  xFactors: z.array(XFactorSchema).default([]),
  /** Spies, scouts and raiders in light clothes: between pieces of cover they creep low, and are harder to hit while they do. Left out = he runs. */
  sneaks: z.boolean().optional(),
  /** What he does together with others. Leave it out: it follows from what he carries (src/data/tactic.ts). Only for a man whose people fought differently from what his gear suggests. */
  tactic: z.enum(TACTIC_NAMES).optional(),
  confidence,
  sources: z.array(z.string()).min(1, "list at least one source"),
  addedBy: z.string().default("claude"),
  notes: z.string().min(1, "explain how the stats were guessed"),
  look: LookSchema.optional(),
});

/** Gunpowder weapons. Leave `weapon` out for bows, slings and javelins. */
export const FirearmSchema = z.enum(["musket", "rifle", "cannon"]);

const RegimentBase = z.object({
  /** "line" = musket-and-bayonet infantry that fights in long thin lines (1700s to 1860s). */
  type: z.enum(["infantry", "spear", "line", "cavalry", "archer", "skirmisher", "elephant", "artillery"]),
  name: z.string().min(1),
  count: z.number().int().positive(),
  attack: stat,
  defense: stat,
  charge: stat,
  speed: stat,
  morale: stat,
  ranged: z
    .object({ range: z.number().positive(), damage: stat, ammo: z.number().int().nonnegative(), weapon: FirearmSchema.optional() })
    .nullable(),
  /** Parade-ground training for gunpowder troops: faster reloading, holding fire, forming square. Defaults to 50. */
  drill: stat.optional(),
  /** Did troops like these really form square against cavalry in battle? Left out = no: they stand in line and shoot. */
  square: z.boolean().optional(),
  /** How the unit moves as a body of men. Left out = typical for its type (FORMATION_DEFAULTS in balance.ts). */
  formation: z
    .object({
      /** How smartly it wheels as one block. */
      turning: stat,
      /** How well it splits into smaller blocks to change front. Below 25 it can only move as one piece. */
      flexibility: stat,
      /** How well it keeps its ranks, and how fast it sorts itself out after a scramble. */
      cohesion: stat,
    })
    .optional(),
  /** How the unit stands up to a long fight. Left out = typical for its type (COMBAT_DEFAULTS in balance.ts). */
  combat: z
    .object({
      /** How long the men can fight before they are spent. */
      stamina: stat,
      /** How eagerly they go in: longer clashes and a harder first rush, but they fade when tired. */
      aggression: stat,
      /** How well fresh men take over from tired ones, within the unit and between units. Below 45 whole regiments can't swap. */
      relief: stat,
      /** How much loss they put up with before it shakes them. */
      grit: stat,
      /** What the numbers rest on: this unit's own record, what is known of its people or army, or just its type. */
      basis: z.enum(["unit", "army", "type"]).default("type"),
      /** The evidence, in a sentence. Shown when you hover the unit. */
      record: z.string().optional(),
    })
    .optional(),
});

/** Troop types for historical battles (data/troops.json): a regiment without its name and numbers. */
export const TroopsSchema = z.record(slug, RegimentBase.omit({ name: true, count: true }));

export const RegimentSchema = RegimentBase.superRefine((r, ctx) => {
  if (r.type === "line" && r.ranged?.weapon !== "musket" && r.ranged?.weapon !== "rifle")
    ctx.addIssue({ code: "custom", path: ["ranged", "weapon"], message: 'line infantry needs a firearm: set ranged.weapon to "musket" or "rifle"' });
});

/** How this general really fought. Feeds the AI general and picks the built-in plan used when no AI is available. */
export const StyleSchema = z.object({
  /** One or two sentences on temperament and habits. */
  character: z.string().min(1),
  /** Real methods, each with the battle it comes from. */
  tactics: z.array(z.string().min(1)).min(1),
  /** The built-in plan closest to his way of fighting (see src/sim/doctrine.ts). */
  signature: z.enum(SIGNATURES),
  /** When he really fought another way: if all of `when` is true he uses `plan` instead. The first one that fits counts. */
  adapts: z.array(z.object({ when: z.array(z.enum(SITUATIONS)).min(1), plan: z.enum(SIGNATURES), because: z.string().min(1).max(200) })).optional(),
  /** How long he fights on when it goes badly, judged by how his real battles ended. Left out = normal. */
  stand: z.enum(["careful", "stubborn"]).optional(),
  /** Short thoughts in his voice for the war council screen. */
  musings: z.array(z.string().min(1).max(90)).default([]),
  sources: z.array(z.string()).min(1),
});

/**
 * A general's habits: how he bends his usual plan (style.signature). These are what training tunes.
 * Anything left out stays exactly as the usual plan has it. See src/sim/habits.ts for what each one does.
 */
export const HabitsSchema = z
  .object({
    /** Replaces style.signature as the starting plan. */
    plan: z.enum(SIGNATURES),
    /** Which end of his own line strikes the main blow. */
    strike: z.enum(["left", "right"]),
    /** Below 40 he lets the enemy come to him, above 60 he goes in at once. */
    boldness: stat,
    /** How far the end that isn't striking hangs back. */
    refuse: stat,
    /** Share of the foot kept behind the line: 100 = half of it. */
    reserve: stat,
    /** How long the striking troops wait: 0 = go in at once, 100 = only when the enemy is already breaking. */
    patience: stat,
    /** Share of the cavalry massed on the striking side: 50 = split evenly, 100 = all of it. */
    horse: stat,
    /** How far out the wings stand and ride: 50 = as usual. */
    reach: stat,
  })
  .partial();

export const GeneralSchema = z.object({
  id: slug,
  name: z.string().min(1),
  leadership: stat,
  tactics: stat,
  style: StyleSchema.optional(),
  /** Learned from his real battles (History Lab). Used whenever no AI plan is available, and told to the AI general. */
  habits: HabitsSchema.optional(),
  /** Standing advice the AI general reads before planning. Written by the AI coach or by hand. */
  lessons: z.array(z.string().min(1).max(240)).max(8).optional(),
  /** When and on what the habits were learned. */
  training: z.object({ battles: z.array(z.string()), before: z.number(), after: z.number(), unseenBefore: z.number().nullable(), unseenAfter: z.number().nullable() }).optional(),
});

/** An army file names its general by id. The loader puts the two together. */
export const ArmyFileSchema = z.object({
  id: slug,
  name: z.string().min(1),
  general: slug,
  /** Tells this army apart from the same general's others, such as "Britain, 55 BC". Needed when a general has more than one. */
  campaign: z.string().min(1).max(40).optional(),
  /** How the general fought with this army, when it wasn't the usual way. */
  signature: z.enum(SIGNATURES).optional(),
  era: z.string().min(1),
  ...placeInTime,
  regiments: z.array(RegimentSchema).min(1),
  confidence,
  sources: z.array(z.string()),
  notes: z.string(),
});

/** Warriors by id with how many of each. One to five men. */
const MenSchema = z.record(z.string(), z.number().int().min(1).max(5)).refine((m) => {
  const n = Object.values(m).reduce((a, b) => a + b, 0);
  return n >= 1 && n <= 5;
}, "a squad has one to five men");
/** Ready-made squads for the bracket: a name, and who is in it. */
export const SquadsSchema = z.array(z.object({ name: z.string().min(1).max(28), men: MenSchema }));

/** Ready-made fights for the window on the home page, in the order newcomers see them. A team without a name gets one by itself. `map` left out: a random one for every fight. */
export const FeaturedSchema = z.array(z.object({
  id: z.string().min(1),
  /** duel: one on one. odd: an unusual match-up of teams. bracket: a whole tournament. */
  kind: z.enum(["duel", "odd", "bracket"]),
  title: z.string().min(1).max(40),
  hook: z.string().min(1).max(90),
  map: z.string().optional(),
  teams: z.array(z.object({ name: z.string().min(1).max(28).optional(), men: MenSchema })),
}).refine((f) => (f.kind === "bracket" ? [4, 8, 16] : [2]).includes(f.teams.length), "a bracket has 4, 8 or 16 teams, and any other fight has 2"));
export type FeaturedKind = z.infer<typeof FeaturedSchema>[number]["kind"];

export type Weapon = z.infer<typeof WeaponSchema>;
export type Warrior = z.infer<typeof WarriorSchema>;
export type Firearm = z.infer<typeof FirearmSchema>;
export type DuelFirearm = z.infer<typeof DuelFirearmSchema>;
export type Regiment = z.infer<typeof RegimentSchema>;
export type FormationStats = NonNullable<Regiment["formation"]>;
export type CombatStats = Pick<NonNullable<Regiment["combat"]>, "stamina" | "aggression" | "relief" | "grit">;
export type General = z.infer<typeof GeneralSchema>;
export type Habits = z.infer<typeof HabitsSchema>;
export type ArmyFile = z.infer<typeof ArmyFileSchema>;
/** An army with its general in place: what the sim and the screens work with. */
export type Army = Omit<ArmyFile, "general"> & { general: General; /** Historical battles only: what each regiment is modelled on, "army/Regiment" or a troop type. Used to find its flag and dress. */ kin?: string[] };
export type Style = z.infer<typeof StyleSchema>;
