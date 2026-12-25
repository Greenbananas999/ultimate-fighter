/** Lays out the battlefields: hedgerows, farmland, desert, jungle, ridges, mountains and a town. Same seed = same ground. */
import type { Company, GroundKind } from "../../data/companies";
import { FIRE } from "../balance";
import type { Field, Hill } from "../field";
import { between, makeRng, type Rng } from "../rng";
import { withGate, type CoverLine, type FireField, type LineStyle, type Spot } from "./ground";
import { dugGround } from "./trench";
import type { Holder } from "./orders";
import { GAS } from "../balance";

/** What a kind of ground is called, and the words officers use there for "hedge", "hedges" and "hedgerow". */
export const PLACES: Record<GroundKind, { label: string; names: string[]; title: string; words: [string, string, string]; about: string }> = {
  bocage: { label: "HEDGEROWS", title: "Hedgerows near", names: ["Le Mesnil", "La Haye", "Les Forges", "Saint-Clair", "Le Carillon", "La Ferme Blanche"], words: ["hedge", "hedges", "hedgerow"], about: "Small fields boxed in by hedges on earth banks. Hedges hide everything behind them unless a man is right up against them." },
  farmland: { label: "OPEN FARMLAND", title: "Fields near", names: ["the mill", "the brickworks", "the collective farm", "the crossroads", "the old church", "the sunken lane"], words: ["bank", "banks", "trench line"], about: "Wide rolling fields with ditches, low banks, a few tree lines, woods and farmhouses. You can see a long way." },
  desert: { label: "DESERT", title: "Desert near", names: ["the dry well", "Point 176", "the white tomb", "the track junction", "the salt pan"], words: ["wadi", "wadis", "wadi"], about: "Flat stony desert with shallow dry river beds, dug trenches, low stone breastworks and gentle rises. Hardly anything hides a man who is up and moving." },
  jungle: { label: "JUNGLE", title: "Jungle near", names: ["the stream", "the rubber trees", "Hill 48", "the abandoned village", "the trail junction", "the paddies"], words: ["tree line", "tree lines", "tree line"], about: "Thick jungle where a man sees about 40 metres, bamboo, and a few open clearings and rice paddies. Whoever is seen first is shot at first." },
  hills: { label: "RIDGES", title: "Ridges near", names: ["Hill 219", "the pass", "the reservoir road", "Hill 303", "the burnt village"], words: ["ridge", "ridges", "ridgeline"], about: "Two bare ridges with a valley between them. Trenches run along the crests. Whatever is behind a ridge can't be seen." },
  mountains: { label: "MOUNTAINS", title: "Valley near", names: ["the narrow gorge", "the three mulberries", "the upper village", "the river bend", "the old fort"], words: ["ridge", "ridges", "ridgeline"], about: "A steep valley with rocky ridges on both sides, low stone breastworks, terraces, and mud-walled compounds on the valley floor." },
  town: { label: "TOWN", title: "Streets near", names: ["the water tower", "the market", "the grand mosque", "the school", "the soda factory"], words: ["house", "houses", "row of houses"], about: "Blocks of flat-roofed concrete houses with alleys between them, on both sides of a wide main street. Men fight from inside the houses, through the windows." },
};

/** Turn "hedge" into whatever there is to hide behind on this ground. Orders and reports are written for Normandy. */
export function localWords(text: string, f: FireField): string {
  const [one, many, row] = PLACES[f.kind ?? "bocage"].words, big = (w: string) => w[0].toUpperCase() + w.slice(1);
  return one === "hedge" ? text : text.replace(/hedgerow/g, row).replace(/Hedgerow/g, big(row)).replace(/hedges/g, many).replace(/Hedges/g, big(many)).replace(/hedge/g, one).replace(/Hedge/g, big(one));
}

/** Ground both sides fought on, or failing that, the blue side's own. */
export const commonGround = (a: Company, b: Company): GroundKind => a.grounds.find((g) => b.grounds.includes(g)) ?? a.grounds[0];

/**
 * The ground for a fight between these two: the kind asked for, or the one that suits them both, with
 * whatever each army digs for itself cut into it afterwards. The app and the scripts all come through here.
 */
export function groundFor(a: Company, b: Company, seed: number, kind: GroundKind | "auto" = "auto", holder: Holder = "nobody"): FireField {
  const field = makeGround(kind === "auto" ? commonGround(a, b) : kind, seed, !!(a.parts || b.parts));
  const rng = makeRng((seed ^ 0x7b19d3) >>> 0);
  // Which way the wind is blowing today decides where gas goes, and it is the same for both sides.
  const way = rng() * Math.PI * 2, strength = between(rng, 0.3, 1.4) * GAS.DRIFT;
  field.wind = { x: Math.sin(way) * strength, z: Math.cos(way) * strength };
  dugGround(field, [a, b], holder, rng);
  return field;
}

/** `big` = room for two battalions. */
export function makeGround(kind: GroundKind, seed: number, big = false): FireField {
  const rng = makeRng(seed ^ 0x2f6e2b1), made = LAYOUTS[kind](rng, big), names = PLACES[kind].names, name = names[Math.floor(rng() * names.length)];
  return { name: `${PLACES[kind].title} ${name}`, kind, base: { name, features: made.features(rng) }, lines: made.lines, ...(big && { half: { width: FIRE.BIG_HALF_WIDTH, depth: FIRE.BIG_HALF_DEPTH } }), ...(made.thick && { thick: made.thick }) };
}

interface Layout { lines: CoverLine[]; features: (rng: Rng) => Field["features"]; thick?: FireField["thick"] }
/** How the lines of cover are strewn. A style of null leaves that stretch open. */
interface Pattern { row: (rng: Rng, z: number) => LineStyle | null; gates: number; side: (rng: Rng) => LineStyle | null; sideGates: number }

/** Rows of cover from left to right, parallel to the front, bending a little at every corner, with shorter lines joining one row to the next. */
function weave(rng: Rng, big: boolean, p: Pattern): CoverLine[] {
  const lines: CoverLine[] = [], side = edge(big);
  const rows = rowsAt(big).map((z) => {
    const row: Spot[] = [];
    for (let x = -side; x <= side; x += between(rng, 85, 125)) row.push({ x, z: z + between(rng, -9, 9) });
    row.push({ x: side + 5, z: z + between(rng, -9, 9) });
    return { z, row };
  });
  const zOn = (row: Spot[], x: number) => {
    const i = Math.max(1, row.findIndex((q) => q.x >= x)), a = row[i - 1], b = row[i];
    return a.z + ((b.z - a.z) * (x - a.x)) / (b.x - a.x);
  };
  for (const { z, row } of rows)
    for (let i = 1; i < row.length; i++) {
      const a = row[i - 1], b = row[i], style = p.row(rng, z);
      if (!style) continue;
      const l = { style, ax: a.x, az: a.z, bx: b.x, bz: b.z };
      lines.push(...(rng() < p.gates ? withGate(l, between(rng, 0.25, 0.75), 6) : [l]));
    }
  for (let r = 1; r < rows.length; r++)
    for (let x = 70 - side + between(rng, 0, 60); x < side - 30; x += between(rng, 95, 150)) {
      const style = p.side(rng);
      if (!style) continue;
      const l = { style, ax: x, az: zOn(rows[r - 1].row, x), bx: x + between(rng, -8, 8), bz: 0 };
      l.bz = zOn(rows[r].row, l.bx);
      lines.push(...(rng() < p.sideGates ? withGate(l, between(rng, 0.3, 0.7), 5) : [l]));
    }
  return lines;
}
const edge = (big: boolean) => (big ? FIRE.BIG_HALF_WIDTH + 60 : 330);
const rowsAt = (big: boolean) => [...(big ? [-390, -303] : []), -215, -130, -48, 48, 130, 215, ...(big ? [303, 390] : [])];
const front = (z: number) => Math.abs(z) < 60;
/** Pick from a list of [chance, style]. What is left over stays open. */
const pick = (rng: Rng, list: [number, LineStyle][]): LineStyle | null => {
  let r = rng();
  for (const [share, style] of list) if ((r -= share) < 0) return style;
  return null;
};

/** Four walls with a door front and back. Men inside shoot from the windows. */
function house(rng: Rng, x: number, z: number, w: number, d: number): CoverLine[] {
  const wall = (ax: number, az: number, bx: number, bz: number): CoverLine => ({ style: "house", ax, az, bx, bz }), door = () => between(rng, 0.25, 0.75);
  return [...withGate(wall(x - w / 2, z - d / 2, x + w / 2, z - d / 2), door(), 1.4), ...withGate(wall(x - w / 2, z + d / 2, x + w / 2, z + d / 2), door(), 1.4), wall(x - w / 2, z - d / 2, x - w / 2, z + d / 2), wall(x + w / 2, z - d / 2, x + w / 2, z + d / 2)];
}
/** A few farms or compounds in the fields between the rows. */
const farms = (rng: Rng, big: boolean, n: number, zs: number[]) => Array.from({ length: big ? n * 2 : n }, () => house(rng, between(rng, -edge(big) + 90, edge(big) - 90), zs[Math.floor(rng() * zs.length)] + between(rng, -8, 8), between(rng, 14, 24), between(rng, 10, 15))).flat();

/** Every hill of a ridge has this name. */
export const RIDGE = "the ridge";
/** A long ridge: round hills in a row, close enough to run together. */
function ridge(rng: Rng, big: boolean, z: number, high: number, thick: number): Hill[] {
  const out: Hill[] = [];
  for (let x = -edge(big) - 60; x <= edge(big) + 60; x += thick * 0.8) out.push({ kind: "hill", name: RIDGE, x, z: z + between(rng, -5, 5), r: thick * between(rng, 0.92, 1.1), h: (high / 1.55) * between(rng, 0.8, 1.15) });
  return out;
}
const rises = (rng: Rng, big: boolean, n: number, low: number, high: number): Hill[] => Array.from({ length: big ? n * 2 : n }, () => ({ kind: "hill" as const, name: "the rise", x: between(rng, -edge(big), edge(big)), z: between(rng, big ? -380 : -200, big ? 380 : 200), r: between(rng, 90, 160), h: between(rng, low, high) }));
const woods = (rng: Rng, big: boolean, n: number, name: string, low: number, high: number): Field["features"] => Array.from({ length: big ? n * 2 : n }, () => ({ kind: "wood" as const, name, x: between(rng, -edge(big) + 100, edge(big) - 100), z: between(rng, big ? -340 : -190, big ? 340 : 190), r: between(rng, low, high) }));

const LAYOUTS: Record<GroundKind, (rng: Rng, big: boolean) => Layout> = {
  bocage: (rng, big) => ({
    lines: weave(rng, big, { row: (r) => (r() < 0.76 ? "hedge" : r() < 0.6 ? "wall" : "ditch"), gates: 0.6, side: (r) => (r() < 0.1 ? null : r() < 0.88 ? "hedge" : "wall"), sideGates: 0.45 }),
    features: (r) => {
      const reach = big ? 380 : 190;
      return r() < 0.6 ? [{ kind: "wood", name: "the orchard", x: between(r, -reach, reach), z: between(r, -15, 15), r: between(r, 24, 38) }] : [];
    },
  }),
  farmland: (rng, big) => ({
    lines: [...weave(rng, big, { row: (r, z) => (front(z) ? pick(r, [[0.5, "ditch"], [0.25, "wall"], [0.13, "hedge"]]) : pick(r, [[0.3, "ditch"], [0.2, "wall"], [0.28, "hedge"]])), gates: 0.6, side: (r) => pick(r, [[0.3, "hedge"], [0.2, "ditch"], [0.12, "wall"]]), sideGates: 0.6 }), ...farms(rng, big, 4, [-172, -90, 90, 172])],
    features: (r) => [...rises(r, big, 3, 3, 7), ...woods(r, big, 3, "the copse", 22, 40)],
  }),
  desert: (rng, big) => ({
    lines: weave(rng, big, { row: (r, z) => (front(z) ? pick(r, [[0.55, "ditch"], [0.35, "wall"]]) : pick(r, [[0.42, "ditch"], [0.2, "wall"]])), gates: 0.7, side: (r) => pick(r, [[0.34, "ditch"], [0.08, "wall"]]), sideGates: 0.7 }),
    features: (r) => rises(r, big, 5, 3, 7),
  }),
  jungle: (rng, big) => {
    // Clearings and paddies lie along the middle, with jungle reaching across between them.
    const clearings: { x: number; z: number; r: number }[] = [], wide = edge(big);
    for (let x = -wide + between(rng, 40, 150); x < wide; x += between(rng, 150, 230)) clearings.push({ x, z: between(rng, -8, 8), r: between(rng, 34, 58) });
    for (let n = big ? 9 : 4; n > 0; n--) clearings.push({ x: between(rng, -wide, wide), z: (rng() < 0.5 ? -1 : 1) * between(rng, 95, big ? 380 : 200), r: between(rng, 15, 30) });
    return {
      thick: { see: FIRE.JUNGLE_SEE, clearings },
      lines: weave(rng, big, { row: (r, z) => (front(z) ? pick(r, [[0.6, "ditch"], [0.2, "bamboo"], [0.15, "wall"]]) : pick(r, [[0.25, "ditch"], [0.3, "bamboo"], [0.15, "wall"]])), gates: 0.7, side: (r) => pick(r, [[0.3, "bamboo"], [0.2, "wall"], [0.1, "ditch"]]), sideGates: 0.7 }),
      features: (r) => rises(r, big, 2, 3, 7),
    };
  },
  hills: (rng, big) => ({
    lines: weave(rng, big, { row: (r, z) => (front(z) ? pick(r, [[0.68, "ditch"], [0.22, "wall"]]) : pick(r, [[0.35, "ditch"], [0.25, "wall"], [0.1, "hedge"]])), gates: 0.7, side: (r) => pick(r, [[0.22, "ditch"], [0.15, "wall"]]), sideGates: 0.7 }),
    features: (r) => [...ridge(r, big, -60, 17, 52), ...ridge(r, big, 60, 17, 52), ...(big ? [...ridge(r, big, -270, 14, 60), ...ridge(r, big, 270, 14, 60)] : []), ...woods(r, big, 2, "the pines", 18, 30)],
  }),
  mountains: (rng, big) => ({
    lines: [...weave(rng, big, { row: (r, z) => (front(z) ? pick(r, [[0.62, "wall"], [0.22, "ditch"]]) : pick(r, [[0.45, "wall"], [0.15, "ditch"], [0.1, "hedge"]])), gates: 0.7, side: (r) => pick(r, [[0.4, "wall"]]), sideGates: 0.6 }), ...farms(rng, big, 2, [-172, 0, 0, 172])],
    features: (r) => [...ridge(r, big, -66, 24, 50), ...ridge(r, big, 66, 24, 50), ...rises(r, big, 3, 6, 14), ...woods(r, big, 1, "the orchard", 18, 28)],
  }),
  town: (rng, big) => {
    const lines: CoverLine[] = [], wide = edge(big);
    // Two house fronts face each other across the main street; behind them more rows with lanes between.
    for (const z of [55, 96, 137, 178, 222, ...(big ? [264, 306, 348, 392] : [])])
      for (const way of [-1, 1])
        for (let x = -wide + between(rng, 0, 14); x < wide; ) {
          const w = between(rng, 17, 30), d = between(rng, 12, 16), gap = between(rng, 5, 8);
          if (rng() < 0.88) lines.push(...house(rng, x + w / 2, way * z, w, d));
          // A yard wall shuts some of the alleys.
          if (rng() < 0.3) lines.push({ style: "wall", ax: x + w, az: way * (z - 5), bx: x + w + gap, bz: way * (z - 5) });
          x += w + gap;
        }
    // Parked cars, kerbs and rubble in the street.
    for (let x = -wide + 60; x < wide; x += between(rng, 70, 130)) lines.push({ style: "wall", ax: x, az: between(rng, -22, 22), bx: x + between(rng, 6, 16), bz: between(rng, -22, 22) });
    return { lines, features: () => [] };
  },
};
