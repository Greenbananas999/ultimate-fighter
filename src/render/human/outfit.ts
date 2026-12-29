/**
 * Dresses one fighter from head to foot. Reads the Look (see duelLook.ts), shapes a body to suit,
 * then adds clothes from the skin outwards: shirt, trousers, armour, belt, shoes, headgear, cloak.
 * Add a new kind of clothing by writing it in clothes.ts, armour.ts or helmets.ts and giving it a name here.
 */
import * as THREE from "three";
import type { Look, People } from "../duelLook";
import { buildShield } from "../duelShields";
import * as A from "./armour";
import { Body, type BodySpec } from "./body";
import * as C from "./clothes";
import { beard, eyeMaterial, fitted, hairdo, type HairStyle } from "./face";
import * as H from "./helmets";
import * as Hats from "./hats";
import * as HM from "./hatsModern";
import * as HS from "./hatsSoldiers";
import * as HW from "./helmetsWorld";
import * as HW2 from "./helmetsWorld2";
import * as HW3 from "./helmetsWorld3";
import { Kit, type Piece } from "./kit";
import * as MK from "./modernkit";
import * as MW from "./modernwear";
import * as M from "./materials";
import * as P from "./peoplewear";
import * as SK from "./soldierkit";
import * as SW from "./soldierwear";
import { picture } from "./data";
import { eachSide } from "./tailor";
import * as U from "./uniforms";
import * as W from "./worldwear";
import * as W2 from "./worldwear2";
import * as W3 from "./worldwear3";

export interface Outfit {
  body: Body;
  pieces: Piece[];
  fixed: { bone: string; object: THREE.Object3D }[];
  shield: THREE.Group | null;
  skin: THREE.MeshStandardMaterial[];
  cape?: (swing: number, time: number) => void;
}

/** What people from each part of the world tend to look like: ancestry mix, skin picture, and a few typical features. */
const PEOPLES: Record<People, { mix: BodySpec["ancestry"]; skin: "caucasian" | "weathered" | "african" | "asian"; face: Record<string, number>; eyes: "brown" | "blue" }> = {
  neanderthal: { mix: { caucasian: 1 }, skin: "weathered", face: { brow: 3, "low-brows": 1.4, "big-nose": 1.2, "long-nose": 0.6, jaw: 0.3, longchin: -0.8, "thick-neck": 0.9 }, eyes: "brown" },
  northern: { mix: { caucasian: 1 }, skin: "weathered", face: { square: 0.5, brow: 0.5, jaw: 0.7, "long-nose": 0.2 }, eyes: "blue" },
  mediterranean: { mix: { caucasian: 0.88, african: 0.12 }, skin: "weathered", face: { greek: 0.6, "narrow-nose": 0.3, jaw: 0.5, cheekbones: 0.3 }, eyes: "brown" },
  neareastern: { mix: { caucasian: 0.8, african: 0.2 }, skin: "weathered", face: { hump: 0.6, hooked: 0.4, cheekbones: 0.4 }, eyes: "brown" },
  african: { mix: { african: 1 }, skin: "african", face: { cheekbones: 0.4, jaw: 0.4 }, eyes: "brown" },
  eastasian: { mix: { asian: 1 }, skin: "asian", face: { cheekbones: 0.5, gaunt: 0.4, jaw: 0.3 }, eyes: "brown" },
  steppe: { mix: { asian: 0.88, caucasian: 0.12 }, skin: "asian", face: { cheekbones: 0.9, square: 0.4, "wide-nose": 0.2 }, eyes: "brown" },
  american: { mix: { asian: 0.62, caucasian: 0.23, african: 0.15 }, skin: "asian", face: { cheekbones: 0.7, hooked: 0.5, hump: 0.4, jaw: 0.4 }, eyes: "brown" },
};
/** Features that vary from man to man. */
const QUIRKS = ["oval", "rectangular", "gaunt", "chin", "cleft", "longchin", "hump", "big-nose", "wide-mouth", "thin-lips", "folds", "bags", "brow", "cheekbones"];

function bodyFor(look: Look, strength: number, seed: string, grip: BodySpec["grip"]): Body {
  const people = PEOPLES[look.people];
  let h = 2166136261;
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const shapes: Record<string, number> = { ideal: 0.45, scowl: 0.75, squint: 0.25, "low-brows": 0.3, "thick-neck": 0.35 + strength * 0.003, vshape: 0.25, pecs: strength > 60 ? 0.5 : 0.2, folds: 0.3 };
  for (const [name, amount] of Object.entries(people.face)) shapes[name] = (shapes[name] ?? 0) + amount * (0.6 + rand() * 0.6);
  for (const q of QUIRKS) if (rand() < 0.4) shapes[q] = (shapes[q] ?? 0) + rand() * 0.7;
  // The scowls, thick necks and square jaws above are for men.
  if (look.woman) for (const name of Object.keys(shapes)) shapes[name] *= { ideal: 0, vshape: 0, pecs: 0, jaw: 0, square: 0, "thick-neck": 0, brow: 0, folds: 0, bags: 0, hump: 0, "big-nose": 0, cleft: 0, longchin: 0, chin: 0.2, scowl: 0.4, "low-brows": 0.5 }[name] ?? 0.45;
  const heavy = { lean: -0.45, average: 0, strong: 0.1, heavy: 0.5 }[look.build];
  return new Body({ ancestry: people.mix, woman: look.woman, age: look.age, muscle: look.woman ? 0.3 + strength / 400 : Math.min(1, 0.35 + strength / 130 + (look.build === "strong" ? 0.15 : 0)), weight: heavy, shapes, grip });
}

const womanSkin = (s: "caucasian" | "weathered" | "african" | "asian"): M.SkinKind => `woman-${s === "weathered" ? "caucasian" : s}`;

/** `seed` gives each warrior his own face; `grip` is what his hands are shaped to hold. */
export function dress(look: Look, sideColor: string, strength: number, seed: string, grip: BodySpec["grip"]): Outfit {
  const body = bodyFor(look, strength, seed, grip), k = new Kit(body, look, sideColor), y = k.t.y, L = k.t.length;
  const own = M.skin(look.woman ? womanSkin(PEOPLES[look.people].skin) : PEOPLES[look.people].skin, look.skin);
  let cape: Outfit["cape"], waist = 0.02;
  const kneeDrop = y.belt - y.knee;

  // ── Clothes ──
  // Suits and combat dress: jacket and trousers of the same cloth.
  const suiting = (color: string) => (look.weave === "chips" ? M.chips(color, look.trim, true) : look.weave === "camo" ? M.camo(color, look.trim, true) : look.weave === "pinstripe" ? M.pinstripe(color, true) : look.weave === "check" ? M.checked(color, look.trim) : M.cloth(color, "wool", look.torso === "suit"));
  const armoured = !["none", "pelt", "beast"].includes(look.torso);
  // Under a shirt of mail, scales or padding the cloth lies flat, so it can't push out between the rings.
  const snug = ["mail", "scale", "padded", "plate", "surcoat", "mailplates", "mirrors", "hussar", "clibanarius", "hauberk", "dendra"].includes(look.torso) ? { loose: 0.001, off: 0.005, flare: 0.03, depth: 0.004 } : {};
  if (look.clothes === "tunic") {
    const hidden = look.legs === "plate" || look.torso === "plate" || look.torso === "clibanarius" || look.torso === "hauberk"; // no hem shows below the armour
    C.tunic(k, { color: look.cloth, trim: look.trim, sleeve: look.sleeves === "none" || look.arms === "plate" ? 0 : look.sleeves === "short" ? 0.17 : L.arm - 0.015, drop: look.trousers ? kneeDrop * 0.75 : kneeDrop * 0.72, top: hidden, under: A.trunkCut(k, look.torso), kind: "wool", ...(look.weave === "strips" ? { stuff: M.hideStrips(look.cloth, look.trim, true) } : look.weave !== "check" && look.weave !== "chess" ? {} : { stuff: (look.weave === "check" ? M.checked : M.chequered)(look.cloth, look.trim) }), loose: armoured ? 0.008 : 0.016, flare: look.legs === "splints" ? 0.1 : 0.05, pleats: 15, ...snug });
  } else if (look.clothes === "robe") {
    // A long coat wrapped across the chest and tied with a sash.
    const stuff = M.cloth(look.cloth, "wool", true), edge = M.cloth(look.trim, "silk");
    C.tunic(k, { color: look.cloth, trim: look.trim, sleeve: L.arm - 0.01, drop: kneeDrop * 1.18, under: A.trunkCut(k, look.torso), stuff, loose: 0.022, pleats: 11, ...snug, ...(snug.flare ? { flare: 0.045 } : {}) });
    const lap = (x: number, h: number) => (h - (y.belt + 0.1)) * 0.52 - (x + 0.105); // the slanting edge of the overlap
    if (!["scale", "mailplates", "mirrors", "hussar", "mingguang"].includes(look.torso)) k.wear("lapel", { neck: 0.016, bottom: y.belt, armhole: -0.05, also: (_i, x, h, z) => (z < body.at("chest").z ? -1 : 0.019 - Math.abs(lap(-x, h)) * 0.8) }, edge, { off: 0.0225, smooth: 5, hem: 0.004, see: true });
    waist = 0.026;
  } else if (look.clothes === "loincloth") {
    // Wrapped hips with a hanging flap front and back.
    const stuff = M.cloth(look.cloth, "linen", true), edge = M.cloth(look.trim, "silk", true);
    k.wear("loincloth", { parts: ["torso", "legs"], top: y.belt + 0.03, bottom: y.hip - 0.115 }, stuff, { off: 0.008, smooth: 9, hem: 0.005 });
    k.hang("hip-wrap", stuff, { top: y.belt, bottom: y.belt - 0.27, off: 0.014, flare: 0.03, pleats: 12, depth: 0.008, hem: 0.004 });
    for (const a of [0, Math.PI]) {
      k.hang("flap", stuff, { top: y.belt + 0.01, bottom: y.belt - kneeDrop * 0.98, from: a - 0.42, to: a + 0.42, cols: 10, rows: 14, off: 0.026, flare: 0.02, pleats: 16, depth: 0.004, hem: 0.004 });
      k.hang("flap-border", edge, { top: y.belt - kneeDrop * 0.86, bottom: y.belt - kneeDrop * 0.99, from: a - 0.43, to: a + 0.43, cols: 10, rows: 3, off: 0.0455, flare: 0.003, pleats: 16, depth: 0.004, hem: 0.004 });
    }
  } else if (look.clothes === "kilt") {
    // Hide underneath, with tails of twisted fur in front and an apron of calfskin behind.
    const hide = M.leather(look.cloth, true);
    k.wear("hide", { parts: ["torso", "legs"], top: y.belt + 0.02, bottom: y.hip - 0.12 }, hide, { off: 0.008, smooth: 9, hem: 0.005 });
    k.hang("rear-apron", M.fur("#7a5836", "none", true), { top: y.belt, bottom: y.belt - kneeDrop * 0.9, from: Math.PI * 0.52, to: Math.PI * 1.48, cols: 30, rows: 12, off: 0.02, flare: 0.045, pleats: 7, depth: 0.007, hem: 0.006 });
    const n = 26;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * Math.PI * 1.12, dark = i % 3 === 1;
      k.hang("tails", M.fur(dark ? "#4a3423" : look.trim, "none", true), { top: y.belt + 0.005, bottom: y.belt - 0.3 - 0.035 * Math.abs(Math.sin(i * 5.3)), from: a - 0.058, to: a + 0.058, cols: 3, rows: 9, off: 0.022 + (i % 2) * 0.006, flare: 0.035, hem: 0.007 });
    }
  }
  if (look.clothes === "linenkilt") W.linenKilt(k, look.cloth, look.trim);
  if (look.clothes === "flax") W.flaxKilt(k, look.cloth, look.trim);
  if (look.clothes === "wrapper") W2.wrapper(k, look.cloth, look.trim);
  if (look.clothes === "kaunakes") W3.kaunakes(k, look.cloth);
  if (look.clothes === "skins") W3.skins(k, look.cloth, look.trim);
  if (look.clothes === "fleece") W3.fleece(k, look.cloth, look.trim);
  if (look.clothes === "plaid") W2.plaid(k, look.cloth, look.trim, look.metal);
  if (look.clothes === "hakama") waist = P.hakama(k, look.cloth, look.trim, look.legCloth, look.helmet === "hachimaki");
  // The skirt of a padded coat comes later; trousers only need to reach just above its hem.
  const long = { greatcoat: 1.28, parka: 0.6, kameez: 1, huntingshirt: 0.62 }[look.torso as string];
  if (long && look.clothes === "none") k.under = y.belt - kneeDrop * long + 0.001;
  if (look.torso === "clibanarius" || look.torso === "hauberk") k.under = y.belt - kneeDrop * (look.torso === "hauberk" ? 1.02 : 0.86) + 0.001;
  if (look.torso === "padded" && look.clothes === "none") k.under = y.belt - kneeDrop * 0.7 + 0.001;
  if (look.legs === "trousers" || look.legs === "wraps" || (look.trousers && look.legs === "bare" && look.torso !== "beast")) C.trousers(k, suiting(look.legCloth), look.legs === "wraps" ? { loose: 0.026, gather: L.thigh + 0.045, end: L.thigh + 0.1 } : { loose: snug.loose ? 0.013 : 0.02, ...(look.feet === "boots" ? { gather: L.thigh + 0.12, end: L.leg - 0.225 } : {}) });
  if (look.legs === "breeches" || look.legs === "gaiters") U.lowerLegs(k, look.legCloth, look.legs === "gaiters" ? look.wrapColor : null, !["fieldjacket", "greatcoat", "fatigues", "parka", "capote"].includes(look.torso));
  if (look.legs === "shorts") MW.shorts(k, look.legCloth, look.trim);
  if (look.legs === "trunks") P.trunks(k, look.legCloth, look.trim);
  if (look.legs === "splints") C.trousers(k, M.cloth(look.legCloth, "silk"), { loose: 0.05, gather: L.thigh + 0.1, end: L.thigh + 0.14 });
  if (look.legs === "plate" || look.legs === "laminae") C.trousers(k, M.cloth(look.legs === "plate" ? "#3a2f28" : look.legCloth, "wool"), { loose: 0.001, off: 0.004 });
  if (look.legs === "wraps") C.wraps(k, look.wrapColor, "legs", L.thigh + 0.05, L.leg - 0.012);

  // ── Armour ──
  switch (look.torso) {
    case "muscle":
      C.shoulderStrips(k, "#e6dcc4", look.trim);
      C.strips(k, "#e6dcc4", look.trim, { length: 0.215, count: 20, layers: 2, off: 0.024 });
      A.muscleCuirass(k, look.metal, look.trim);
      waist = 0.041;
      break;
    case "linen":
      C.shoulderStrips(k, "#e6dcc4", null);
      C.strips(k, "#e6dcc4", null, { length: 0.2, count: 20, layers: 2, off: 0.022 });
      A.linenCuirass(k, "#e6dcc4", look.trim);
      waist = 0.037;
      break;
    case "banded":
      A.bandedArmour(k, look.metal, look.trim);
      C.belt(k, "#3a2415", { off: 0.031, buckle: look.trim, width: 0.04, at: -0.012 });
      // The soldier's apron: studded straps hanging in front.
      C.strips(k, "#4a2d1a", look.trim, { length: 0.27, count: 5, off: 0.036, from: -0.42, to: 0.42, gap: 0.3, top: -0.02 });
      // Scarf at the neck, so the plates don't rub.
      k.wear("scarf", { neck: 0.052, bottom: y.neck - 0.045, armhole: -0.09 }, M.cloth("#b9a988", "wool"), { off: (_i, x, h) => 0.013 + 0.005 * Math.sin(h * 190 + x * 50), smooth: 8, hem: 0.007, see: true });
      waist = 0.034;
      break;
    case "laced":
      A.lacedArmour(k, look.metal, look.trim, { skirt: 0.27, panels: 7, shoulders: "caps" });
      waist = 0.032;
      break;
    case "lacquered":
      A.lacedArmour(k, look.metal, look.trim, { skirt: 0.25, panels: 7, shoulders: "sode", solid: true });
      waist = 0.034;
      break;
    case "mail":
      A.mailShirt(k, look.metal, { sleeve: L.upper * 0.98, drop: kneeDrop * 0.72 });
      waist = 0.026;
      break;
    case "scale":
      A.scaleShirt(k, look.metal, { sleeve: 0.16, drop: 0.24 });
      waist = 0.03;
      break;
    case "padded":
      A.paddedCoat(k, look.cloth, { drop: kneeDrop * 0.7 });
      waist = 0.026;
      break;
    case "plate": {
      A.mailShirt(k, "#9298a0", { sleeve: L.upper + 0.05, drop: 0.24, off: 0.009 });
      // A fitted coat over the breastplate, in the knight's colours.
      const coat = M.cloth(look.cloth, "wool", true), cut = { neck: -0.03, scoop: 0.02, armhole: -0.02, bottom: y.belt - 0.09 };
      const chest = (_i: number, _x: number, h: number, z: number) => 0.027 + 0.02 * Math.exp(-(((h - y.chest - 0.09) / 0.12) ** 2)) * THREE.MathUtils.smoothstep(z, body.at("chest").z, body.at("chest").z + 0.1);
      k.wear("surcoat", cut, coat, { off: chest, smooth: 34, hem: 0.008 });
      k.add("surcoat-edge", k.t.shell(cut, { off: chest, smooth: 34 }).piping(0.0045), M.cloth(look.trim, "silk"));
      // The cross is measured on the smooth coat, not on the ribs underneath, so its edges run straight.
      const even = k.t.smoothed(34);
      if (look.emblem === "cross") for (const across of [true, false]) k.wear("emblem", { ...cut, neck: -0.05, armhole: -0.045, bottom: y.belt + 0.035, also: (i) => Math.min(even[i * 3 + 2] - body.at("chest").z - 0.045, across ? 0.026 - Math.abs(even[i * 3 + 1] - y.chest - 0.085) : 0.026 - Math.abs(even[i * 3])) }, M.cloth(look.trim, "linen"), { off: (i, x, h, z) => chest(i, x, h, z) + (across ? 0.0022 : 0.0026), smooth: 34, hem: 0.002, see: true });
      C.hem(k, coat, y.belt + 0.012, y.belt - 0.235, { off: 0.034, flare: 0.045, pleats: 12, depth: 0.012 }, look.trim);
      waist = -1;
      C.belt(k, "#2a1b12", { off: 0.05, at: -0.07, width: 0.036, buckle: "#d8b45a", lip: 0.014 });
      break;
    }
    case "beast": {
      // Jaguar skin from wrist to ankle.
      const pelt = M.fur(look.cloth, "jaguar");
      k.wear("beast-suit", { parts: ["torso", "arms", "legs"], neck: 0.02, sleeve: L.arm - 0.02, leg: L.leg - 0.03 }, pelt, { off: (_i, x, h) => 0.014 + 0.006 * C.wobble(h * 2 + x, 4), smooth: 12, hem: 0.007 });
      // Loincloth over the suit, its ends hanging before and behind.
      for (const a of [0, Math.PI]) {
        const at = { from: a - 0.4, to: a + 0.4, cols: 10, off: 0.04, flare: 0.02, pleats: 14, depth: 0.004, hem: 0.004 };
        k.hang("flap", M.cloth("#e4dac2", "linen", true), { top: y.belt, bottom: y.belt - 0.4, rows: 14, ...at });
        for (const [b0, b1, c] of [[0.4, 0.44, look.trim], [0.35, 0.37, look.trim], [0.38, 0.4, "#9a2a1e"]] as const) k.hang("flap-border", M.cloth(c, "silk", true), { top: y.belt - b0, bottom: y.belt - b1, rows: 2, ...at, from: a - 0.41, to: a + 0.41, off: 0.0625, flare: 0.002 });
      }
      waist = 0.034;
      break;
    }
    case "pelt": {
      const field = k.t.pattern({ neck: 0.05, scoop: 0.06, sleeve: 0.1, also: (_i, x, h, z) => Math.min(0.3, h - (y.armpit - 0.02) - Math.max(0, z - body.at("chest").z) * 0.45 + Math.abs(x) * 0.18 + C.wobble(x * 3, 2) * 0.018) });
      k.fur("pelt", field, look.cape ?? "#4f3d2b", { length: 0.06, layers: 15, off: 0.012, smooth: 8, droop: 0.9, coarse: 2.1, fade: 0.02 });
      break;
    }
    case "coat": U.regimentalCoat(k, look.cloth, look.trim, look.metal, look.legCloth); waist = 0.043; break;
    case "sackcoat": U.sackCoat(k, look.cloth, look.trim, look.metal); waist = 0.04; break;
    // Riding boots go with the long German tunic, gaiters with the short American jacket.
    case "fieldjacket": U.fieldJacket(k, look.cloth, look.trim, look.feet === "boots"); waist = 0.04; break;
    case "shirt": U.sailorShirt(k, look.clothes === "plaid" ? "#ddd5c2" : look.cloth, look.trim, look.metal); waist = 0.037; break;
    case "suit": waist = MW.suit(k, suiting(look.cloth), look.trim); break;
    case "greatcoat": waist = MW.trenchCoat(k, look.cloth, look.trim); break;
    case "combat": waist = MW.combatDress(k, suiting(look.cloth), look.trim); break;
    case "tanktop": waist = MW.tankTop(k, look.cloth, look.trim); break;
    case "kameez": waist = MW.kameez(k, look.cloth, look.trim); break;
    case "workshirt": waist = MW.workShirt(k, look.cloth); break;
    case "huntingshirt": waist = MW.huntingShirt(k, look.cloth, look.trim); break;
    case "telogreika": waist = MW.telogreika(k, look.cloth); break;
    case "fatigues": waist = SW.fatigues(k, suiting(look.cloth)); break;
    case "parka": waist = SW.parka(k, look.cloth, look.trim, look.helmet !== "snowhood"); break;
    case "capote": waist = SW.capote(k, look.cloth, look.metal); break;
    case "kelly": waist = MW.kellyArmour(k, look.metal, look.cloth, look.trim); break;
    case "surcoat":
      W.surcoat(k, look.metal, look.cloth, look.emblem === "cross" ? look.trim : null);
      waist = -1;
      break;
    case "mailplates":
    case "mirrors":
      W.mailAndPlates(k, look.metal, look.trim, look.torso === "mirrors" ? "mirrors" : "rows");
      waist = 0.031;
      break;
    case "leopard": W2.leopardCoat(k, look.cloth, look.metal); waist = 0.034; break;
    case "yoke": W2.yoke(k, look.crest ?? "#a8261d", look.metal); waist = 0.026; break;
    case "slashed": W2.slashedDoublet(k, look.cloth, look.trim, look.metal); waist = 0.042; break;
    case "wrapfront": W2.wrapFront(k, look.trim); waist = 0.026; break;
    case "hussar": W2.hussarPlate(k, look.metal, look.trim); waist = 0.042; break;
    case "dendra": W3.dendra(k, look.metal); waist = -1; break;
    case "rawhide": W3.rawhide(k, look.cloth, look.trim, look.metal); waist = 0.036; break;
    case "clibanarius": W3.clibanarius(k, look.metal, look.cloth, look.trim); waist = 0.037; break;
    case "jaguarvest": W3.jaguarVest(k, look.cloth, "#c88a35", look.metal); waist = 0.034; break;
    case "mingguang": W3.mingguang(k, look.metal, look.trim, look.crest ?? look.cloth); waist = 0.034; break;
    case "hauberk": W3.hauberk(k, look.metal, look.trim); waist = 0.026; break;
    case "frockcoat": waist = P.frockCoat(k, suiting(look.cloth), look.wrapColor, look.trim, look.metal, look.helmet === "stovepipe"); break;
    case "showdress": waist = P.showDress(k, look.cloth, look.trim, look.legCloth, look.metal); break;
    case "none":
      break;
  }
  if (look.torso === "none" || look.torso === "pelt" || look.torso === "beast") {
    if (look.armor === "light" && look.clothes !== "kilt" && look.arms !== "manica" && look.neckwear === "teeth" && look.torso === "none") k.wear("strap", { neck: 0.0, armhole: -0.02, bottom: y.belt, also: (_i, x, h) => 0.02 - Math.abs((h - y.chest - 0.02) * 0.62 - x * 0.78) }, M.leather("#4a2d1a"), { off: 0.026, smooth: 9, hem: 0.004, see: true });
  }

  // ── Arms and legs ──
  if (look.arms === "bracers") C.bracers(k, look.torso === "muscle" || look.torso === "linen" ? "#5a3a22" : "#4a2f1c");
  if (look.arms === "metal") C.bracers(k, look.metal, { metal: true });
  if (look.arms === "splints") {
    if (look.sleeves === "long") k.wear("sleeve-cloth", { parts: ["arms"], sleeveFrom: 0.02, sleeve: L.arm - 0.01 }, M.cloth(look.legCloth, "linen"), { off: (i, x, h) => 0.019 + 0.007 * Math.max(0, C.wobble(h * 2 + x + i * 1e-5, 7)), smooth: 7, hem: 0.004 });
    A.splints(k, look.metal, look.legCloth, "forearms");
  }
  if (look.arms === "plate") A.plateArms(k, look.metal, "#c9a24a");
  if (look.arms === "wraps") C.wraps(k, look.wrapColor, "arms", L.upper + 0.1, L.arm - 0.01);
  if (look.arms === "rings") {
    const gold = M.metal(look.trim, 0.9);
    eachSide((s) => {
      const part = s === "R" ? ("armR" as const) : ("armL" as const);
      for (const at of s === "R" ? [0.15, 0.172] : [0.16, L.arm - 0.05]) k.wear("arm-ring", { parts: [part], sleeveFrom: at, sleeve: at + 0.013 }, gold, { off: 0.0075, smooth: 6, hem: 0.006, see: true });
    });
  }
  if (look.arms === "manica") W.manica(k, "#cfc3a4");
  if (look.arms === "wristguard") W3.wristGuard(k, look.trim);
  if (look.arms === "laminae") W3.laminae(k, look.metal, look.legCloth, "arms");
  if (look.arms === "jade") W3.jadeCuffs(k, look.metal, "arms");
  if (look.arms === "gloves") P.boxingGloves(k, look.wrapColor);
  if (look.legs === "hides") W3.hideLeggings(k, look.legCloth, look.trim);
  if (look.legs === "laminae") W3.laminae(k, look.metal, look.legCloth, "legs");
  if (look.legs === "jade") W3.jadeCuffs(k, look.metal, "legs");
  if (look.legs === "mail") W.mailLegs(k, look.metal);
  if (look.legs === "gladiator") W.gladiatorLegs(k, look.metal, look.trim);
  if (look.legs === "leggings") W.leggings(k, look.legCloth, look.cloth);
  if (look.legs === "fringes") W2.fringes(k, look.crest ?? look.trim);
  if (look.legs === "hose") W2.hose(k, look.legCloth, look.trim);
  if (look.legs === "stockings") W2.stockings(k, look.cloth, look.trim);
  if (look.legs === "greaves") A.greaves(k, look.metal, look.trim);
  if (look.legs === "plate") A.plateLegs(k, look.metal, "#c9a24a");
  if (look.legs === "splints") A.splints(k, look.metal, look.legCloth, "shins");
  if (look.arms === "tufts" || look.legs === "tufts") {
    // Bunches of cow tail tied above the elbows and below the knees.
    eachSide((s) => {
      const arm = s === "R" ? ("armR" as const) : ("armL" as const), leg = s === "R" ? ("legR" as const) : ("legL" as const);
      if (look.arms === "tufts") k.fur("arm-tuft", k.t.pattern({ parts: [arm], sleeveFrom: L.upper - 0.1, sleeve: L.upper - 0.045 }), "#efe9da", { length: 0.05, layers: 11, off: 0.004, droop: 2.1, smooth: 4, coarse: 1.6 });
      if (look.legs === "tufts") k.fur("leg-tuft", k.t.pattern({ parts: [leg], legFrom: L.thigh + 0.055, leg: L.thigh + 0.12 }), "#efe9da", { length: 0.055, layers: 11, off: 0.004, droop: 2.6, smooth: 4, coarse: 1.6 });
    });
  }
  if (look.feet === "sandals") C.sandals(k, "#5a3a22", look.torso === "banded" ? 2 : 0);
  if (look.legs === "plate") look = { ...look, feet: "bare" }; // the leg armour has its own steel shoes
  const uniformed = ["coat", "sackcoat", "fieldjacket", "shirt", "suit", "greatcoat", "combat", "tanktop", "kameez", "workshirt", "huntingshirt", "telogreika", "kelly", "fatigues", "parka", "capote", "frockcoat", "showdress"].includes(look.torso);
  if (look.feet === "flipflops") MW.flipflops(k, look.trim);
  if (uniformed && look.feet === "shoes" && look.torso !== "huntingshirt") {
    U.buckleShoes(k, look.torso === "coat" || look.torso === "shirt" ? "#c9b27a" : null);
    look = { ...look, feet: "bare" };
  }
  if (look.feet === "shoes") C.boots(k, "#4a3220", 0.035);
  if (look.feet === "boots") C.boots(k, look.bootColor, 0.27, { cuff: look.trim, loose: 0.009, ...(look.people === "steppe" || look.people === "eastasian" ? { long: 0.018, point: 0.35, rise: 0.02 } : {}) });
  if (look.feet === "boxingboots") P.boxingBoots(k, look.bootColor);
  if (look.feet === "slippers") C.boots(k, "#17161a", 0.035);
  if (look.feet === "tabi") C.boots(k, "#23222b", 0.05);

  // ── Waist ──
  if (look.kit === "crossbelts") U.crossbelts(k);
  if (look.kit === "cartridge") U.cartridgeBox(k, look.metal);
  if (look.kit === "webbing") U.webbing(k, look.feet === "boots");
  if (look.kit === "baldric") U.pistolSling(k, look.metal);
  if (look.kit === "holster") MK.holster(k, look.metal, "#4a2f1c");
  if (look.kit === "marshal") {
    MK.holster(k, look.metal, "#3d2616");
    P.starBadge(k, look.metal);
    waist = 0.05;
  }
  if (look.kit === "bandolier") MK.pouchBandolier(k, "#5a3a22");
  if (look.kit === "bandoliers") MK.crossedCartridges(k, "#4a2f1c");
  if (look.kit === "platecarrier") MK.plateCarrier(k, look.metal, look.trim);
  if (look.kit === "chestrig") MK.chestRig(k, look.metal);
  if (look.kit === "apostles") MK.powderBottles(k, "#4a2f1c");
  if (look.kit === "drumpouch") MK.drumPouch(k, look.trim);
  if (look.kit === "powderhorn") MK.powderHorn(k, "#5a3b22");
  if (look.kit === "fieldbelt") SK.fieldBelt(k, look.metal, waist);
  if (look.kit === "flakvest") {
    waist = SK.flakVest(k, M.camo("#5b6240", "#4b3c29", true));
    SK.fieldBelt(k, "#4f5537", waist);
  }
  if (look.kit === "cartridgeboxes") SK.cartridgeBoxes(k, look.wrapColor, look.torso === "capote");
  if (look.kit === "grenadebags") SK.grenadeBags(k, look.wrapColor);
  if (uniformed) {
    // The side colour goes above the belt and its pouches.
    const beltless = ["suit", "greatcoat", "tanktop", "kelly", "workshirt", "frockcoat"].includes(look.torso);
    if (!beltless && ["none", "baldric", "bandoliers", "powderhorn"].includes(look.kit)) C.belt(k, "#2a1b12", { off: waist, buckle: look.metal, at: -0.02 });
    if (look.torso !== "kelly") C.sash(k, waist, 0.04, !["webbing", "platecarrier", "drumpouch", "fieldbelt", "flakvest", "cartridgeboxes", "grenadebags"].includes(look.kit)); // its ends would tangle with the pouches
  } else if (waist >= 0) {
    if (look.legs === "gladiator") {
      W.broadBelt(k, look.trim);
      waist = 0.024;
    } else if (look.torso !== "banded" && look.clothes !== "flax" && look.clothes !== "hakama" && look.legs !== "trunks") C.belt(k, "#3a2415", { off: waist, buckle: look.torso === "none" && look.clothes !== "robe" ? look.trim : null, at: -0.008 });
    C.sash(k, waist + (look.torso === "banded" ? 0.013 : 0.007), look.torso === "banded" ? 0.034 : 0.026);
  } else C.sash(k, 0.043, 0.0);
  if (look.necklace && look.neckwear === "scarf") MK.scarf(k, look.necklace, look.torso === "none" ? 0.004 : 0.02);
  else if (look.necklace && look.neckwear === "gorget") W2.gorget(k, look.metal, look.necklace);
  else if (look.necklace && look.neckwear !== "teeth" && look.neckwear !== "scarf") W.neckwear(k, look.neckwear, look.necklace, look.trim, look.clothes === "robe" ? 0.034 : armoured ? 0.02 : 0);
  else if (look.necklace) {
    // Teeth and beads on a cord.
    const n = 19, o = body.at("neck"), bead = M.plain(look.necklace, 0.45), dark = M.plain("#3a2417", 0.6);
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2.7, r = 0.088, x = Math.sin(a) * r * 1.02, z = o.z + 0.012 + Math.cos(a) * r * 0.98, h = y.neck - 0.028 - Math.cos(a) * 0.052;
      k.stud("chest", i % 2 ? new THREE.SphereGeometry(0.0068, 10, 8) : new THREE.ConeGeometry(0.0062, 0.034, 8).rotateX(Math.PI).translate(0, -0.012, 0), i % 2 ? dark : bead, x, h, z + 0.012 * Math.cos(a), [-0.35 * Math.cos(a), 0, 0]);
    }
  }

  // ── Head ──
  const bronze = look.metal, hidden = ["crested", "imperial", "kabuto", "greathelm", "bascinet", "headdress", "gladiator", "gallic", "turbanhelm", "kulah", "lamellar", "headcloth", "openbascinet", "conical", "pileus", "coral", "cane", "plumedhat", "bork", "hood", "szyszak", "bonnet", "mahiole", "turban", "bearskin", "kellyhelm", "balaclava", "gasmask", "snowhood", "bearcap", "sumerian", "tusk", "taotie", "phrygian", "sasanian", "huncap", "suttonhoo", "quetzal", "tang", "norman", "gatorhat", "keffiyeh"].includes(look.helmet);
  switch (look.helmet) {
    case "crested": H.corinthian(k, bronze, look.crest); break;
    case "imperial": H.imperial(k, bronze, look.trim, look.crest); break;
    case "kabuto": H.kabuto(k, bronze, look.trim, look.crest); break;
    case "greathelm": H.greatHelm(k, bronze, "#c9a24a", look.crest); break;
    case "bascinet": H.bascinet(k, bronze, "#c9a24a", look.crest); break;
    case "nasal": H.nasal(k, bronze, "#8a7a5a", { mail: look.armor === "heavy" || look.armor === "medium" }); break;
    case "cap": H.nasal(k, bronze, look.trim, { nose: false, spike: true, wrap: look.crest, peak: 0.055 }); break;
    case "softcap": H.softCap(k, look.cloth, look.trim); break;
    case "furcap": H.furCap(k, bronze, "#5a4230", look.trim); break;
    case "headdress": H.beastHood(k, M.fur(look.cloth, "jaguar", true), look.crest); break;
    case "headband": H.headband(k, look.trim, look.crest, { leopard: look.people === "african" }); break;
    case "tricorne": Hats.tricorne(k, "#1a1817", "#d8d0bc", look.crest ?? "#17120f"); break;
    case "kepi": Hats.kepi(k, look.cloth, look.trim, look.metal); break;
    case "slouch": Hats.slouch(k, look.crest ?? "#5a4a36", "#2a2019"); break;
    case "bandana": Hats.bandana(k, look.crest ?? look.trim); break;
    case "steelpot": Hats.steelpot(k, look.metal, look.crest); break;
    case "stahlhelm": Hats.stahlhelm(k, look.metal, look.crest); break;
    case "gladiator": HW.gladiator(k, bronze, look.trim, look.crest); break;
    case "gallic": HW.gallic(k, look.trim, bronze, look.crest); break;
    case "turbanhelm": HW.pointed(k, bronze, look.trim, { wrap: look.crest, tall: 0.085 }); break;
    case "kulah": HW.pointed(k, bronze, look.trim, { plume: look.crest }); break;
    case "lamellar": HW.lamellarCap(k, bronze, look.trim, look.crest); break;
    case "headcloth": HW.headcloth(k, look.cloth, look.trim); break;
    case "openbascinet": HW.mailHood(k); H.bascinet(k, bronze, look.trim, look.crest, { visor: false }); break;
    case "feathers": HW.hairFeathers(k, look.crest ?? "#ece5d6", look.hairStyle === "topknot" ? { count: 3, long: 0.16, lean: -0.3, spread: 0.9 } : { count: 2, long: 0.27, lean: -0.35, spread: 0.45, low: 0.045 }); break;
    case "conical": HW2.conical(k, bronze, look.trim); break;
    case "pileus": HW2.pileus(k, look.crest ?? look.cloth); break;
    case "coral": HW2.coral(k, look.crest ?? look.cloth, look.trim); break;
    case "cane": HW2.cane(k, bronze, look.crest ?? look.trim); break;
    case "plumedhat": HW2.plumedHat(k, look.cloth, look.trim, look.crest ?? "#efe7d4"); break;
    case "bork": HW2.bork(k, look.crest ?? "#efe9dc", look.trim); break;
    case "lionmane": HW2.lionMane(k, look.crest ?? "#8a5a2a", look.trim); break;
    case "hood": HW2.hood(k, look.cloth); break;
    case "szyszak": HW2.szyszak(k, bronze, look.trim); break;
    case "roach": HW2.roach(k, look.crest ?? "#a3231b", look.hair); break;
    case "bonnet": HW2.bonnet(k, "#26345e", look.cloth, look.crest); break;
    case "mahiole": HW2.mahiole(k, look.cape ?? look.cloth, look.crest ?? look.trim); break;
    case "stetson": HM.stetson(k, look.crest ?? "#5a4632", "#2a2019"); break;
    case "sombrero": HM.sombrero(k, look.crest ?? "#b89a62", look.trim); break;
    case "fedora": HM.fedora(k, look.crest ?? look.cloth, "#121214"); break;
    case "flatcap": HM.flatCap(k, look.crest ?? look.cloth); break;
    case "turban": HM.turban(k, look.crest ?? "#2a2825"); break;
    case "morion": HM.morion(k, bronze, look.trim); break;
    case "bearskin": HM.bearskin(k, look.crest ?? "#a3231b", bronze); break;
    case "conehat": HM.coneHat(k, look.crest ?? "#c9ae76"); break;
    case "jingasa": HM.jingasa(k, bronze, look.crest ?? look.trim); break;
    case "ushanka": HM.ushanka(k, look.cloth, look.crest ?? "#6b6255"); break;
    case "brodie": HM.brodie(k, bronze); break;
    case "opshelmet": HM.opsHelmet(k, bronze, look.crest); break;
    case "truckercap": HM.truckerCap(k, look.crest ?? "#a3482a", look.trim); break;
    case "roundcap": HM.roundCap(k, look.crest ?? look.cloth, look.trim); break;
    case "kellyhelm": HM.kellyHelm(k, bronze); break;
    case "balaclava": HS.balaclava(k, look.crest ?? "#1f2022"); break;
    case "gasmask": HS.gasMask(k, look.crest ?? "#17181a"); break;
    case "snowhood": HS.snowHood(k, look.cloth); break;
    case "kevlar": HS.kevlar(k, suiting(look.cloth)); break;
    case "domehelmet": HS.domeHelmet(k, bronze); break;
    case "beret": HS.beret(k, look.crest ?? "#1b1b1d"); break;
    case "pakol": HS.pakol(k, look.crest ?? "#7a6248"); break;
    case "fieldcap": HS.fieldCap(k, look.crest ?? look.cloth); break;
    case "whitekepi": HS.whiteKepi(k, look.crest ?? "#e9e4d6", look.metal); break;
    case "bearcap": HW3.bearCap(k, look.crest ?? "#3a271a"); break;
    case "sumerian": HW3.sumerianHelmet(k, bronze); break;
    case "ostrich": HW3.ostrich(k, look.trim, look.crest ?? "#f0eadc"); break;
    case "tusk": HW3.tuskHelmet(k, look.crest ?? "#2a1a14", bronze); break;
    case "taotie": HW3.taotieHelmet(k, bronze, look.crest ?? "#8a1f1a"); break;
    case "phrygian": HW3.phrygian(k, bronze, look.metal, look.crest); break;
    case "sasanian": HW3.sasanianHelmet(k, bronze, look.trim, look.crest ?? look.cloth); break;
    case "huncap": HW3.hunCap(k, look.cloth, look.crest ?? "#5b432c", look.trim); break;
    case "suttonhoo": HW3.suttonHoo(k, bronze, look.crest ?? look.trim); break;
    case "quetzal": HW3.quetzal(k, look.crest ?? "#1d7a4e", look.cloth, look.metal); break;
    case "tang": HW3.tangHelmet(k, bronze, look.trim, look.crest ?? "#a5281c"); break;
    case "gatorhat": HW3.gatorHat(k, look.crest ?? "#4d5a34"); break;
    case "norman": HW3.normanHelmet(k, bronze, look.trim); break;
    case "keffiyeh": P.keffiyeh(k, look.crest ?? "#eee8d8", look.metal); break;
    case "hachimaki": P.hachimaki(k, look.crest ?? "#f0ece2"); break;
    case "stovepipe": P.stovepipe(k, look.crest ?? "#121214", "#0c0c0e"); break;
    case "none": break;
  }
  if (look.glasses) P.spectacles(k, look.metal);
  if (look.torso === "showdress") P.hatStar(k, look.metal);
  const head = k.bone("head");
  const hat = ["tricorne", "kepi", "slouch", "bandana", "steelpot", "stahlhelm", "stetson", "sombrero", "fedora", "flatcap", "morion", "conehat", "jingasa", "ushanka", "brodie", "opshelmet", "truckercap", "roundcap", "kevlar", "domehelmet", "beret", "pakol", "fieldcap", "whitekepi", "stovepipe"].includes(look.helmet);
  const style: HairStyle = hat ? (look.hairStyle === "tied" || look.hairStyle === "long" ? "tail" : "none") : hidden || look.helmet === "cap" || look.helmet === "softcap" ? (look.hairStyle === "long" && (["crested", "gallic", "conical", "pileus"].includes(look.helmet)) || (look.hairStyle === "tied" && look.helmet === "bonnet") ? "tail" : "none") : look.helmet === "furcap" || look.helmet === "nasal" ? (look.hairStyle === "braids" ? "sidebraids" : "none") : look.hairStyle;
  if (style === "tail" && (hat || look.helmet === "bonnet" || look.helmet === "pileus")) hairdo(k, "cropped", look.hair);
  // Under a plain cap the hair still shows at the sides and nape.
  hairdo(k, style === "none" && (hat || ["cap", "softcap", "pileus", "bonnet", "plumedhat", "mahiole", "cane"].includes(look.helmet)) && !["none", "shaved"].includes(look.hairStyle) ? "cropped" : style, look.hair);
  if (look.helmet !== "kabuto" && look.helmet !== "bascinet" && look.helmet !== "greathelm" && look.helmet !== "gladiator" && look.helmet !== "hood" && look.helmet !== "kellyhelm" && look.helmet !== "balaclava" && look.helmet !== "gasmask" && !(look.helmet === "opshelmet" && look.crest)) beard(k, look.beardStyle, look.hair);
  k.add("eyes", fitted(body, "eyes/low-poly", head), eyeMaterial(PEOPLES[look.people].eyes), false);
  const brow = look.people === "eastasian" || look.people === "steppe" ? "eyebrow007" : look.people === "northern" ? "eyebrow010" : "eyebrow001";
  k.add("brows", fitted(body, `brows/${brow}`, head), new THREE.MeshStandardMaterial({ map: picture(`brows-${brow}`), color: new THREE.Color(look.hair).multiplyScalar(0.8), transparent: true, depthWrite: false, roughness: 0.8 }), false);
  k.add("lashes", fitted(body, "lashes/eyelashes02", head), new THREE.MeshStandardMaterial({ map: picture("lashes"), color: "#1a120c", transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }), false);

  if (look.cape && look.torso !== "pelt") cape = C.cloak(k, look.cape, look.trim, look.torso === "linen" ? { yoke: 0.05 } : look.weave === "studs" ? { stuff: M.studded(look.cape, look.metal, true) } : look.helmet === "mahiole" ? { length: 0.62, stuff: M.fur(look.cape, "none", true) } : {});

  k.add("skin", k.t.skin(k.covers, k.shadow), own);
  if (look.paint !== "none") warPaint(own, look);
  for (const f of k.fixed) f.object.traverse((o) => {
    // Studs and buckles share materials with the clothes, which expect a brightness at every point.
    if (o instanceof THREE.Mesh && !o.geometry.attributes.color) o.geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 4).fill(1), 4));
  });
  const shield = look.shield === "none" ? null : buildShield(look.shield, look.shieldColor, look.trim, look.emblem);
  return { body, pieces: merge(k.pieces), fixed: k.fixed, shield, skin: [own], cape };
}

/** Paint on the skin: woad swirls or bold bands, drawn over a copy of the skin picture. */
function warPaint(mat: THREE.MeshPhysicalMaterial, look: Look) {
  const img = mat.map!.image as HTMLImageElement, c = document.createElement("canvas");
  c.width = c.height = 2048;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0, 2048, 2048);
  g.globalAlpha = 0.72;
  g.strokeStyle = g.fillStyle = look.paint === "woad" ? "#1d3557" : look.paint === "red" ? "#7a1a12" : look.paint === "moko" ? "#1c2422" : "#14100e";
  g.lineCap = "round";
  if (look.paint === "woad") {
    // Knotwork down both sides of the chest and arms.
    const curl = (x: number, y: number, r: number, dir: number) => {
      g.lineWidth = r * 0.17;
      g.beginPath();
      for (let i = 0; i <= 60; i++) {
        const t = (i / 60) * Math.PI * 4.2, q = r * (1 - i / 70);
        g[i ? "lineTo" : "moveTo"](x + Math.cos(t) * q * dir, y + Math.sin(t) * q);
      }
      g.stroke();
    };
    for (const s of [-1, 1]) {
      const X = (x: number) => 778 + s * x;
      curl(X(150), 500, 74, s);
      curl(X(60), 640, 46, -s);
      curl(X(235), 640, 52, -s);
      curl(X(130), 770, 56, s);
      for (let i = 0; i < 4; i++) curl(X(400 + i * 78), 340 + (i % 2) * 34, 30, i % 2 ? s : -s);
    }
  }
  // Face: the picture lies on its side, with the eyes near (1700, 990) and (1700, 1130).
  g.globalAlpha = 0.6;
  if (look.paint === "woad") {
    for (const y of [985, 1135]) {
      g.beginPath();
      g.ellipse(1716, y, 52, 40, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (look.paint === "moko") {
    facialMoko(g);
  } else {
    g.fillRect(1752, 860, 34, 400);
    g.fillRect(1806, 880, 16, 360);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = mat.map!.flipY;
  mat.map = t;
}

/** Tattooed lines in the manner of tā moko: curves over the brow, spirals on the cheeks, lines round the mouth. An invented pattern, not any person's own. */
function facialMoko(g: CanvasRenderingContext2D) {
  g.globalAlpha = 0.72;
  const line = (pts: [number, number][], w: number) => {
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  // Down the face is +x in this picture; the middle of the face is y = 1060.
  for (const s of [-1, 1]) {
    const Y = (d: number) => 1060 + s * d, arc = (n: number, f: (t: number) => [number, number]) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
    for (let i = 0; i < 4; i++) line(arc(16, (t) => [1652 - i * 21 - Math.sin(t * 2.4) * 26, Y(20 + t * (118 + i * 6))]), 7);
    line(arc(40, (t) => [1788 + Math.cos(t * 13) * 34 * (1 - t * 0.85), Y(112 + Math.sin(t * 13) * 34 * (1 - t * 0.85))]), 7);
    for (let i = 0; i < 3; i++) line(arc(16, (t) => [1770 + t * 104, Y(40 + i * 15 + Math.sin(t * 2.6) * 24)]), 6);
    for (let i = 0; i < 2; i++) line(arc(12, (t) => [1890 + i * 17 + t * 6, Y(t * 44)]), 6);
  }
}

/** Join pieces made of the same material, so the graphics card has fewer things to draw. Pieces carry their own soft shadows. */
function merge(pieces: Piece[]): Piece[] {
  const groups = new Map<string, Piece[]>();
  for (const p of pieces) (p.material as THREE.MeshStandardMaterial).vertexColors = true;
  for (const p of pieces) {
    const key = `${p.material.uuid}${p.shadow !== false}${p.name === "cloak"}`;
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.values()].map((g) => {
    if (g.length === 1) return g[0];
    const total = g.reduce((n, p) => n + p.geometry.attributes.position.count, 0), out = new THREE.BufferGeometry(), index: number[] = [];
    for (const [name, size, type] of [["position", 3, Float32Array], ["normal", 3, Float32Array], ["uv", 2, Float32Array], ["skinIndex", 4, Uint16Array], ["skinWeight", 4, Float32Array], ["color", 4, Float32Array]] as const) {
      const all = new type(total * size);
      let at = 0;
      for (const p of g) {
        all.set(p.geometry.attributes[name].array, at);
        at += p.geometry.attributes[name].array.length;
      }
      out.setAttribute(name, new THREE.BufferAttribute(all, size));
    }
    let base = 0;
    for (const p of g) {
      for (const i of p.geometry.index!.array) index.push(i + base);
      base += p.geometry.attributes.position.count;
    }
    out.setIndex(index);
    return { ...g[0], geometry: out };
  });
}
