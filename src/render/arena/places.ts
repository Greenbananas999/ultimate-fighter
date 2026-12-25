/**
 * The four places a duel can happen, one for each kind of light ("mood"). Purely scenery.
 * Every place has two big painted pictures (see scripts/arena): the far view with the sky, and a ring
 * of nearer trees and undergrowth. The ground and everything within about 20 metres is real 3D.
 */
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

/** One kind of plant scattered about. `cell` is its square in plants.webp (0-7, left to right, top row first); 3 is a fern frond. */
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
  mood: Mood;
  /** Names of its pictures: <id>-far.webp and <id>-near.webp. */
  id: "cliff" | "pines" | "woods" | "pass";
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
  plants: Plant[];
  /** Fallen leaves lying about, and leaves coming down. */
  leaves: number;
  falling: number;
  snow: number;
  /** Mist banks near the ground: how many, how strong (0-1) and their colour. */
  mist: [number, number, string];
  /** What lies on top of stones: colour and how much (0 = nothing, 1 = thick). */
  cap: [string, number];
  /** Colour the stones are multiplied by. */
  stone: string;
  /** Colour of the dust (or snow) kicked up, as a share of plain dust: red, green, blue. */
  dust: [number, number, number];
  /** Colour of the torchlight. */
  fire: string;
  /** How bright the picture is when armour reflects it. */
  reflect: number;
}

const OCHRE = "#d2b283";

export const PLACES: Place[] = [
  {
    id: "cliff", wall: 0,
    mood: { name: "dusk", skyTop: "#2a2545", horizon: "#c98a62", ground: "#6f6456", key: "#ffc79a", keyPower: 2.8, keyHeight: 0.28, rim: "#8aa2ff", rimPower: 1.5, fill: 0.75, torches: true },
    ground: ["drygrass", "thingrass"], tile: [2.6, 2.4], tint: [[0.8, 0.62, 0.42], [0.78, 0.6, 0.44]], sun: [1.45, 0.62], worn: 6,
    plants: [
      { cell: 0, count: 2000, height: [0.25, 0.7], from: 6, color: OCHRE },
      { cell: 1, count: 260, height: [0.3, 0.75], from: 7, color: OCHRE },
      { cell: 2, count: 1600, height: [0.08, 0.26], from: 3.5, color: "#d6b878" },
    ],
    leaves: 0, falling: 0, snow: 0, mist: [0, 0, "#ffffff"], cap: ["#5c5a2c", 0.35], stone: "#d2c4b4", dust: [0.8, 0.66, 0.55], fire: "#ff8a3c", reflect: 0.55,
  },
  {
    id: "pines", wall: 0,
    mood: { name: "moonlight", skyTop: "#05070f", horizon: "#1a2740", ground: "#3d4450", key: "#9fb6ff", keyPower: 1.9, keyHeight: 0.6, rim: "#ff9a4a", rimPower: 1.3, fill: 0.45, torches: true },
    ground: ["moss", "needles"], tile: [2.4, 2.4], tint: [[0.3, 0.36, 0.34], [0.27, 0.41, 0.4]], sun: [1, 1], worn: 6,
    plants: [
      { cell: 3, count: 260, height: [0.3, 0.75], from: 8.5, color: "#a9b894" },
      { cell: 2, count: 1300, height: [0.1, 0.34], from: 4.5, color: "#9aa888" },
      { cell: 0, count: 220, height: [0.25, 0.55], from: 7, color: "#b3aa95" },
      { cell: 7, count: 60, height: [0.3, 0.7], from: 9, color: "#8d8a86" },
    ],
    leaves: 0, falling: 0, snow: 0, mist: [16, 0.2, "#5d7599"], cap: ["#3d4a24", 0.75], stone: "#b9bec4", dust: [0.2, 0.22, 0.26], fire: "#ff8a3c", reflect: 0.5,
  },
  {
    id: "woods", wall: 60,
    mood: { name: "misty dawn", skyTop: "#7f8fa3", horizon: "#e8d9c0", ground: "#6c6a58", key: "#fff0cf", keyPower: 2.6, keyHeight: 0.38, rim: "#bcd0ff", rimPower: 1.0, fill: 1.05, torches: false },
    ground: ["leaves", "leaves"], tile: [3.0, 2.3], tint: [[0.75, 0.75, 0.75], [0.62, 0.6, 0.6]], sun: [1.45, 0.66], worn: 5,
    plants: [
      { cell: 3, count: 150, height: [0.3, 0.7], from: 9, color: "#c49a5e" },
      { cell: 7, count: 90, height: [0.3, 0.9], from: 8, color: "#8d8078" },
      { cell: 0, count: 300, height: [0.2, 0.45], from: 7, color: "#a8966f" },
      { cell: 2, count: 160, height: [0.08, 0.2], from: 4, color: "#9d9a62" },
    ],
    leaves: 2200, falling: 46, snow: 0, mist: [18, 0.34, "#e6dccb"], cap: ["#4c5428", 0.7], stone: "#b8b4a8", dust: [0.85, 0.82, 0.8], fire: "#ff8a3c", reflect: 1.25,
  },
  {
    id: "pass", wall: 0,
    mood: { name: "storm light", skyTop: "#1b1e24", horizon: "#77808a", ground: "#55524a", key: "#e9eef5", keyPower: 2.4, keyHeight: 0.5, rim: "#ffd9a0", rimPower: 1.4, fill: 0.7, torches: true },
    ground: ["snow", "dirtysnow"], tile: [3.4, 2.6], tint: [[0.4, 0.43, 0.48], [0.5, 0.52, 0.56]], sun: [1.1, 0.85], worn: 5,
    plants: [
      { cell: 0, count: 240, height: [0.2, 0.5], from: 5.5, color: "#85806f" },
      { cell: 7, count: 50, height: [0.3, 0.8], from: 8, color: "#8b8583" },
    ],
    leaves: 0, falling: 0, snow: 3200, mist: [12, 0.16, "#aab4c0"], cap: ["#a9b3c0", 1], stone: "#c2c2c4", dust: [0.92, 1.02, 1.3], fire: "#ffb068", reflect: 0.6,
  },
];

/** The same fight always happens in the same place. */
export const placeFor = (seed: number) => PLACES[seed % PLACES.length];
