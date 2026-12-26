/**
 * The places a duel can happen, each with its own light ("mood"): fourteen here and twelve bigger ones in bigPlaces.ts.
 * A place is scenery, but it also sets how far apart the fighters start; and in the four towns the walls are real, and men with
 * guns fight from house to house (see src/sim/town).
 * Every place has two big painted pictures (see scripts/arena): the far view with the sky, and a ring
 * of nearer trees and undergrowth. The ground and everything within about 20 metres is real 3D.
 */
import { MAP_COVER, START_DISTANCE } from "../../sim/balance";
import type { MapName } from "../../sim/cover/things";
import type { Terrain } from "../../sim/sliders";
import type { TownId } from "../../sim/town/plan";
import { BIG_PLACES } from "./bigPlaces";

export interface Mood {
  name: string;
  skyTop: string;
  horizon: string;
  ground: string;
  /** Main light (sun or moon): colour, strength and how high it sits (0 = on the horizon, 1 = overhead). */
  key: string;
  keyPower: number;
  keyHeight: number;
  /** Light from behind that picks out the fighters' outlines. */
  rim: string;
  rimPower: number;
  fill: number;
  torches: boolean;
}

/** One kind of plant scattered about. `cell` is its square in the place's plant picture (0-7, left to right, top row first); 3 arches over (a fern or banana leaf). */
export interface Plant {
  cell: number;
  count: number;
  /** Shortest and tallest, in metres. */
  height: [number, number];
  /** Nearest to the middle it grows, in metres. */
  from: number;
  color: string;
}

export interface Place {
  /** What it is called in the menu. */
  title: string;
  /** What its ground counts as when it is picked in the menu (left out = open field). Dealt at random, every place counts as open field. */
  terrain?: Terrain;
  mood: Mood;
  /** Names of its pictures: <id>-far.webp and <id>-near.webp. */
  id: "cliff" | "pines" | "woods" | "pass" | "savanna" | "desert" | "blossom" | "jungle" | "fjord" | "sands" | TownId
    | "ice" | "bamboo" | "heath" | "beach" | "lava" | "poppies" | "steppe" | "canyon" | "noman" | "harvest" | "castle" | "wall";
  /** How many times as big as the usual places it is (left out = 1). The fighters start that many times as far apart as well. */
  size?: 1.5 | 2;
  /** The amphitheatre has nothing standing between the fight and its walls, so it has no near picture. */
  bare?: boolean;
  /** A town, where men with guns fight from house to house (its plan is in src/sim/town). */
  town?: TownId;
  /** How far off the far picture stands, in metres. 0 = so far that it never shifts as the camera moves. */
  wall: number;
  /** Two ground pictures: the general one, and the trampled one in the middle where they fight. */
  ground: [string, string];
  /** How many metres one copy of each ground picture covers. */
  tile: [number, number];
  /** Colour each ground picture is multiplied by (over 1 is allowed). */
  tint: [[number, number, number], [number, number, number]];
  /** How strongly the ground takes the sun or moon, and the soft light from the sky (1 = as it comes). Deepens shadows. */
  sun: [number, number];
  /** How wide the trampled middle is, in metres. */
  worn: number;
  /** Which plant picture it uses: "plants" (cool places), "lush" (warm and flowering ones, with petals for leaves) or "field" (wheat, poppies, grass, heather, and bamboo leaves). */
  greenery: "plants" | "lush" | "field";
  plants: Plant[];
  /** Fallen leaves or petals lying about, and how many are coming down. */
  leaves: number;
  falling: number;
  /** How many boulders and small stones lie about. */
  rocks: [number, number];
  /** More pictures, for the cover that belongs to it (see coverThings.ts): "town" stands for all those of a village. */
  extra?: string[];
  /** How many of the three tall banners stand here. */
  banners: number;
  snow: number;
  /** How many flakes of ash are coming down (left out = none). It lies about in patches as well. */
  ash?: number;
  /** Mist banks near the ground: how many, how strong (0-1) and their colour. */
  mist: [number, number, string];
  /** What lies on top of stones: colour and how much (0 = nothing, 1 = thick). */
  cap: [string, number];
  /** Colour the stones are multiplied by. */
  stone: string;
  /** How much paler the stone is than its photograph (1 if left out). */
  pale?: number;
  /** Colour of the dust (or snow) kicked up, as a share of plain dust: red, green, blue. */
  dust: [number, number, number];
  /** Colour of the torchlight. */
  fire: string;
  /** How bright the picture is when armour reflects it. */
  reflect: number;
}

/** Places with a town are this much bigger than usual. */
export const TOWN_SCALE = 1.45;

/** How far apart the fighters start here, in metres. It belongs to the place and is the same every time. */
export const startGap = (place: Place): number => START_DISTANCE * (place.size ?? 1);
/** The name under which its own cover is listed (MAP_COVER in balance.ts), if it is one of the bigger places. */
export const mapName = (place: Place): MapName | undefined => (place.id in MAP_COVER ? (place.id as MapName) : undefined);

const OCHRE = "#d2b283";
const LEAVES = "plants" as const;

export const PLACES: Place[] = [
  {
    id: "cliff", title: "Sunset cliffs", wall: 0,
    mood: { name: "dusk", skyTop: "#2a2545", horizon: "#c98a62", ground: "#6f6456", key: "#ffc79a", keyPower: 2.8, keyHeight: 0.28, rim: "#8aa2ff", rimPower: 1.5, fill: 0.75, torches: true },
    ground: ["drygrass", "thingrass"], tile: [2.6, 2.4], tint: [[0.8, 0.62, 0.42], [0.78, 0.6, 0.44]], sun: [1.45, 0.62], worn: 6,
    plants: [
      { cell: 0, count: 2000, height: [0.25, 0.7], from: 6, color: OCHRE },
      { cell: 1, count: 260, height: [0.3, 0.75], from: 7, color: OCHRE },
      { cell: 2, count: 1600, height: [0.08, 0.26], from: 3.5, color: "#d6b878" },
    ],
    greenery: LEAVES, rocks: [16, 32], banners: 3,
    leaves: 0, falling: 0, snow: 0, mist: [0, 0, "#ffffff"], cap: ["#5c5a2c", 0.35], stone: "#d2c4b4", dust: [0.8, 0.66, 0.55], fire: "#ff8a3c", reflect: 0.55,
  },
  {
    id: "pines", title: "Moonlit lake", wall: 0,
    mood: { name: "moonlight", skyTop: "#05070f", horizon: "#1a2740", ground: "#3d4450", key: "#9fb6ff", keyPower: 1.9, keyHeight: 0.6, rim: "#ff9a4a", rimPower: 1.3, fill: 0.45, torches: true },
    ground: ["moss", "needles"], tile: [2.4, 2.4], tint: [[0.3, 0.36, 0.34], [0.27, 0.41, 0.4]], sun: [1, 1], worn: 6,
    plants: [
      { cell: 3, count: 260, height: [0.3, 0.75], from: 8.5, color: "#a9b894" },
      { cell: 2, count: 1300, height: [0.1, 0.34], from: 4.5, color: "#9aa888" },
      { cell: 0, count: 220, height: [0.25, 0.55], from: 7, color: "#b3aa95" },
      { cell: 7, count: 60, height: [0.3, 0.7], from: 9, color: "#8d8a86" },
    ],
    greenery: LEAVES, rocks: [22, 44], banners: 3,
    leaves: 0, falling: 0, snow: 0, mist: [16, 0.2, "#5d7599"], cap: ["#3d4a24", 0.75], stone: "#b9bec4", dust: [0.2, 0.22, 0.26], fire: "#ff8a3c", reflect: 0.5,
  },
  {
    id: "woods", title: "Autumn woods", terrain: "forest", wall: 60,
    mood: { name: "misty dawn", skyTop: "#7f8fa3", horizon: "#e8d9c0", ground: "#6c6a58", key: "#fff0cf", keyPower: 2.6, keyHeight: 0.38, rim: "#bcd0ff", rimPower: 1.0, fill: 1.05, torches: false },
    ground: ["leaves", "leaves"], tile: [3.0, 2.3], tint: [[0.75, 0.75, 0.75], [0.62, 0.6, 0.6]], sun: [1.45, 0.66], worn: 5,
    plants: [
      { cell: 3, count: 150, height: [0.3, 0.7], from: 9, color: "#c49a5e" },
      { cell: 7, count: 90, height: [0.3, 0.9], from: 8, color: "#8d8078" },
      { cell: 0, count: 300, height: [0.2, 0.45], from: 7, color: "#a8966f" },
      { cell: 2, count: 160, height: [0.08, 0.2], from: 4, color: "#9d9a62" },
    ],
    greenery: LEAVES, rocks: [22, 44], banners: 0,
    leaves: 2200, falling: 46, snow: 0, mist: [18, 0.34, "#e6dccb"], cap: ["#4c5428", 0.7], stone: "#b8b4a8", dust: [0.85, 0.82, 0.8], fire: "#ff8a3c", reflect: 1.25,
  },
  {
    id: "pass", title: "Snowy pass", terrain: "hills", wall: 0,
    mood: { name: "storm light", skyTop: "#1b1e24", horizon: "#77808a", ground: "#55524a", key: "#e9eef5", keyPower: 2.4, keyHeight: 0.5, rim: "#ffd9a0", rimPower: 1.4, fill: 0.7, torches: true },
    ground: ["snow", "dirtysnow"], tile: [3.4, 2.6], tint: [[0.4, 0.43, 0.48], [0.5, 0.52, 0.56]], sun: [1.1, 0.85], worn: 5,
    plants: [
      { cell: 0, count: 240, height: [0.2, 0.5], from: 5.5, color: "#85806f" },
      { cell: 7, count: 50, height: [0.3, 0.8], from: 8, color: "#8b8583" },
    ],
    greenery: LEAVES, rocks: [22, 44], banners: 3,
    leaves: 0, falling: 0, snow: 3200, mist: [12, 0.16, "#aab4c0"], cap: ["#a9b3c0", 1], stone: "#c2c2c4", dust: [0.92, 1.02, 1.3], fire: "#ffb068", reflect: 0.6,
  },
  {
    id: "savanna", title: "Golden savanna", wall: 0,
    mood: { name: "golden afternoon", skyTop: "#3a5f9a", horizon: "#e2c9a4", ground: "#8a6f45", key: "#ffd9a2", keyPower: 3.3, keyHeight: 0.42, rim: "#a9c4ff", rimPower: 1.0, fill: 0.95, torches: false },
    ground: ["drygrass", "redearth"], tile: [2.6, 2.8], tint: [[0.98, 0.72, 0.46], [0.60, 0.60, 0.55]], sun: [1.15, 0.8], worn: 6,
    greenery: LEAVES, rocks: [15, 30], banners: 0,
    plants: [
      { cell: 0, count: 1500, height: [0.3, 0.8], from: 6.5, color: "#c4a87c" },
      { cell: 1, count: 520, height: [0.4, 1.0], from: 8, color: "#cfb48a" },
      { cell: 2, count: 900, height: [0.08, 0.26], from: 4, color: "#d8b56a" },
      { cell: 7, count: 24, height: [0.5, 1.1], from: 10, color: "#a08a6c" },
    ],
    leaves: 0, falling: 0, snow: 0, mist: [0, 0, "#ffffff"], cap: ["#7a5a34", 0.2], stone: "#dcb48c", dust: [1.05, 0.72, 0.45], fire: "#ff8a3c", reflect: 0.9,
  },
  {
    id: "desert", title: "Desert ruins", wall: 0,
    mood: { name: "desert sun", skyTop: "#4a5f86", horizon: "#e6b27a", ground: "#a07a4e", key: "#ffc283", keyPower: 3.3, keyHeight: 0.3, rim: "#9fb4ff", rimPower: 1.1, fill: 0.85, torches: false },
    ground: ["sand", "packed"], tile: [3.2, 2.8], tint: [[0.98, 0.78, 0.55], [0.96, 0.78, 0.56]], sun: [1.2, 0.75], worn: 5.5,
    greenery: LEAVES, rocks: [10, 40], banners: 2,
    plants: [
      { cell: 0, count: 190, height: [0.2, 0.6], from: 8.5, color: "#d9b983" },
      { cell: 7, count: 34, height: [0.3, 0.8], from: 9, color: "#a88f74" },
    ],
    leaves: 0, falling: 0, snow: 0, mist: [14, 0.2, "#e9c08a"], cap: ["#d6a66c", 0.75], stone: "#f6cd9e", pale: 2.3, dust: [1.25, 0.92, 0.62], fire: "#ff8a3c", reflect: 0.8,
  },
  {
    id: "blossom", title: "Cherry blossom garden", wall: 0,
    mood: { name: "spring morning", skyTop: "#6f8fc4", horizon: "#e9dde2", ground: "#6f7a52", key: "#fff0dd", keyPower: 2.7, keyHeight: 0.5, rim: "#ffc9da", rimPower: 1.0, fill: 1.1, torches: false },
    ground: ["petals", "gravel"], tile: [2.8, 2.6], tint: [[0.70, 0.60, 0.62], [0.62, 0.58, 0.54]], sun: [1.2, 0.8], worn: 5,
    greenery: "lush", rocks: [18, 30], banners: 0,
    plants: [
      { cell: 0, count: 260, height: [0.25, 0.55], from: 8, color: "#b9c79a" },
      { cell: 2, count: 1100, height: [0.07, 0.22], from: 5, color: "#a9bb88" },
      { cell: 7, count: 70, height: [0.5, 1.0], from: 11, color: "#a8929a" },
    ],
    leaves: 2600, falling: 220, snow: 0, mist: [10, 0.14, "#f3e6ea"], cap: ["#56662c", 0.75], stone: "#c4c4bf", pale: 1.2, dust: [0.95, 0.9, 0.85], fire: "#ff8a3c", reflect: 1,
  },
  {
    id: "jungle", title: "Rain forest temple", terrain: "forest", wall: 0,
    mood: { name: "rain forest", skyTop: "#7d8a86", horizon: "#c9cfae", ground: "#4f5a34", key: "#fff0c4", keyPower: 2.4, keyHeight: 0.75, rim: "#c9ffd9", rimPower: 0.9, fill: 0.85, torches: true },
    ground: ["litter", "mud"], tile: [2.6, 2.6], tint: [[0.60, 0.58, 0.55], [0.44, 0.38, 0.31]], sun: [1.2, 0.8], worn: 5.5,
    greenery: "lush", rocks: [16, 30], banners: 0,
    plants: [
      { cell: 3, count: 130, height: [0.7, 1.5], from: 11, color: "#6b745c" },
      { cell: 1, count: 230, height: [0.35, 0.95], from: 8.5, color: "#6f7660" },
      { cell: 0, count: 420, height: [0.2, 0.6], from: 6.5, color: "#7b8466" },
      { cell: 2, count: 700, height: [0.07, 0.24], from: 4.5, color: "#7d8868" },
    ],
    leaves: 0, falling: 0, snow: 0, mist: [18, 0.26, "#c8d2bd"], cap: ["#4a6322", 0.95], stone: "#b7bba4", dust: [0.45, 0.4, 0.3], fire: "#ff8a3c", reflect: 0.8,
  },
  {
    id: "fjord", title: "Northern fjord", wall: 0,
    mood: { name: "northern lights", skyTop: "#0a2a2c", horizon: "#174046", ground: "#3a4a4c", key: "#a4f2da", keyPower: 1.9, keyHeight: 0.5, rim: "#9fbcff", rimPower: 1.2, fill: 0.55, torches: true },
    ground: ["dirtysnow", "shingle"], tile: [2.8, 2.4], tint: [[0.30, 0.34, 0.36], [0.33, 0.36, 0.38]], sun: [1, 1], worn: 5.5,
    greenery: LEAVES, rocks: [18, 44], banners: 3,
    plants: [
      { cell: 0, count: 700, height: [0.2, 0.55], from: 6, color: "#8f9184" },
      { cell: 1, count: 70, height: [0.3, 0.7], from: 8, color: "#98978a" },
      { cell: 7, count: 40, height: [0.3, 0.7], from: 9, color: "#80807e" },
    ],
    leaves: 0, falling: 0, snow: 260, mist: [12, 0.14, "#5f8f92"], cap: ["#9fb4b8", 0.85], stone: "#aab4b8", dust: [0.3, 0.36, 0.38], fire: "#ff8a3c", reflect: 0.7,
  },
  {
    id: "sands", title: "Roman arena", wall: 29, bare: true,
    mood: { name: "midday in the arena", skyTop: "#4f77b4", horizon: "#e8d6b8", ground: "#a5885e", key: "#fff0d2", keyPower: 3.2, keyHeight: 0.62, rim: "#ffd2a0", rimPower: 1.0, fill: 1.0, torches: false },
    ground: ["packed", "packed"], tile: [3.0, 2.5], tint: [[0.80, 0.70, 0.58], [0.72, 0.60, 0.48]], sun: [1.15, 0.8], worn: 6,
    greenery: LEAVES, rocks: [0, 0], banners: 3,
    plants: [],
    leaves: 0, falling: 0, snow: 0, mist: [0, 0, "#ffffff"], cap: ["#cdb48a", 0.15], stone: "#fff0dc", pale: 1.9, dust: [1.2, 0.95, 0.7], fire: "#ff8a3c", reflect: 0.9,
  },
  {
    id: "medieval", title: "Medieval village", town: "medieval", wall: 0,
    mood: { name: "after the rain", skyTop: "#5474a8", horizon: "#cbbfa8", ground: "#6f6440", key: "#ffd9a8", keyPower: 3.2, keyHeight: 0.4, rim: "#b4c8ff", rimPower: 0.9, fill: 1.0, torches: false },
    ground: ["drygrass", "packed"], tile: [2.6, 2.8], tint: [[0.62, 0.70, 0.40], [0.50, 0.42, 0.32]], sun: [1.15, 0.85], worn: 3.6,
    greenery: LEAVES, rocks: [0, 0], banners: 0,
    plants: [
      { cell: 0, count: 700, height: [0.2, 0.55], from: 0, color: "#a9b07a" },
      { cell: 2, count: 1900, height: [0.08, 0.26], from: 0, color: "#a7b277" },
      { cell: 3, count: 40, height: [0.3, 0.6], from: 0, color: "#93a86c" },
    ],
    leaves: 0, falling: 0, snow: 0, mist: [0, 0, "#ffffff"], cap: ["#5c5a2c", 0.3], stone: "#d2c4b4", dust: [0.75, 0.62, 0.48], fire: "#ff8a3c", reflect: 0.85,
  },
  {
    id: "hamlet", title: "Rural village", town: "hamlet", wall: 0,
    mood: { name: "high summer", skyTop: "#4f7fc0", horizon: "#d9dcd8", ground: "#7a7a4a", key: "#fff0d2", keyPower: 3.3, keyHeight: 0.62, rim: "#b9d0ff", rimPower: 0.9, fill: 1.1, torches: false },
    ground: ["moss", "gravel"], tile: [2.6, 1.7], tint: [[0.50, 0.42, 0.32], [0.94, 0.78, 0.58]], sun: [1.15, 0.85], worn: 3.2,
    greenery: LEAVES, rocks: [0, 0], banners: 0,
    plants: [
      { cell: 0, count: 500, height: [0.2, 0.6], from: 0, color: "#b7b87c" },
      { cell: 1, count: 240, height: [0.35, 0.8], from: 0, color: "#c9bd84" },
      { cell: 2, count: 2100, height: [0.08, 0.24], from: 0, color: "#9fae6a" },
    ],
    leaves: 0, falling: 0, snow: 0, mist: [0, 0, "#ffffff"], cap: ["#5c5a2c", 0.2], stone: "#e0d4c0", dust: [1.0, 0.86, 0.66], fire: "#ff8a3c", reflect: 0.95,
  },
  {
    id: "ww2", title: "WWII town", town: "ww2", wall: 0,
    mood: { name: "smoke over the town", skyTop: "#5c5b62", horizon: "#94806f", ground: "#5e5348", key: "#ffd2a2", keyPower: 3.5, keyHeight: 0.36, rim: "#aebfe0", rimPower: 1.1, fill: 1.35, torches: false },
    ground: ["gravel", "cobbles"], tile: [2.6, 2.4], tint: [[0.50, 0.44, 0.38], [0.72, 0.70, 0.68]], sun: [1.15, 0.85], worn: 3.9,
    greenery: LEAVES, rocks: [0, 0], banners: 0,
    plants: [
      { cell: 0, count: 260, height: [0.2, 0.5], from: 0, color: "#a39a72" },
      { cell: 7, count: 70, height: [0.3, 0.7], from: 0, color: "#7d746c" },
      { cell: 2, count: 420, height: [0.07, 0.2], from: 0, color: "#989468" },
    ],
    leaves: 0, falling: 0, snow: 0, mist: [16, 0.16, "#9b8a7c"], cap: ["#5c5a2c", 0.1], stone: "#c9beb0", dust: [0.68, 0.6, 0.52], fire: "#ff8a3c", reflect: 0.8,
  },
  {
    id: "iraq", title: "Iraq town", town: "iraq", wall: 0,
    mood: { name: "dust and heat", skyTop: "#7d90ae", horizon: "#dcc6a0", ground: "#a88d62", key: "#ffe8c4", keyPower: 3.5, keyHeight: 0.66, rim: "#c9d6ff", rimPower: 0.8, fill: 1.0, torches: false },
    ground: ["packed", "gravel"], tile: [3.0, 1.6], tint: [[0.96, 0.84, 0.66], [0.96, 0.76, 0.54]], sun: [1.15, 0.85], worn: 3.6,
    greenery: LEAVES, rocks: [0, 0], banners: 0,
    plants: [
      { cell: 0, count: 190, height: [0.2, 0.5], from: 0, color: "#cdb27c" },
      { cell: 7, count: 60, height: [0.3, 0.8], from: 0, color: "#a08c72" },
    ],
    leaves: 0, falling: 0, snow: 0, mist: [14, 0.14, "#e2caa0"], cap: ["#d6b67c", 0.2], stone: "#e8d2ac", dust: [1.2, 0.98, 0.7], fire: "#ff8a3c", reflect: 0.95,
  },
  ...BIG_PLACES,
];
