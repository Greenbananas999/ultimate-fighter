/** The twelve bigger places: six that are 1.5 times as big as the others, and six twice as big. All are open ground. */
import type { Place } from "./places";

const NO_MIST: Place["mist"] = [0, 0, "#ffffff"], FIRE = "#ff8a3c";

export const BIG_PLACES: Place[] = [
  // ── Half as big again: they start 45 metres apart ──
  {
    id: "ice", title: "Frozen lake", size: 1.5, wall: 0,
    mood: { name: "winter morning", skyTop: "#3f66a4", horizon: "#c3cfdc", ground: "#8d9aa8", key: "#ffe2bd", keyPower: 2.8, keyHeight: 0.36, rim: "#a9c8ff", rimPower: 1.2, fill: 1.0, torches: false },
    ground: ["snow", "ice"], tile: [3.4, 5.2], tint: [[0.72, 0.76, 0.82], [0.86, 0.82, 0.86]], sun: [1.1, 0.85], worn: 17,
    greenery: "plants", rocks: [9, 26], banners: 0,
    plants: [{ cell: 0, count: 260, height: [0.3, 0.9], from: 9, color: "#b9a68a" }, { cell: 7, count: 30, height: [0.4, 0.9], from: 11, color: "#93887e" }],
    leaves: 0, falling: 0, snow: 420, mist: [12, 0.14, "#dbe6f2"], cap: ["#c3ccd8", 1], stone: "#c6cad0", dust: [0.95, 1.05, 1.3], fire: FIRE, reflect: 1,
  },
  {
    id: "bamboo", title: "Bamboo valley", size: 1.5, extra: ["foliage"], wall: 0,
    mood: { name: "valley mist", skyTop: "#7e97a8", horizon: "#cbd3c4", ground: "#59653a", key: "#fff0cb", keyPower: 2.6, keyHeight: 0.45, rim: "#cfeccf", rimPower: 0.9, fill: 1.0, torches: false },
    ground: ["moss", "packed"], tile: [2.6, 2.8], tint: [[0.33, 0.29, 0.21], [0.46, 0.39, 0.29]], sun: [1.15, 0.85], worn: 6,
    greenery: "field", rocks: [16, 30], banners: 0,
    plants: [{ cell: 2, count: 1700, height: [0.1, 0.36], from: 5, color: "#a9b483" }, { cell: 3, count: 110, height: [0.4, 0.9], from: 10, color: "#92a478" }],
    leaves: 1300, falling: 60, snow: 0, mist: [16, 0.2, "#dde4d4"], cap: ["#5a6d2a", 0.85], stone: "#c0bfb2", dust: [0.8, 0.74, 0.58], fire: FIRE, reflect: 0.95,
  },
  {
    id: "heath", title: "Highland moor", size: 1.5, wall: 0,
    mood: { name: "passing clouds", skyTop: "#5c6f8f", horizon: "#b9b6b4", ground: "#5d5548", key: "#ffdcae", keyPower: 2.7, keyHeight: 0.34, rim: "#b4c8ff", rimPower: 1.1, fill: 0.95, torches: false },
    ground: ["moss", "drygrass"], tile: [2.8, 2.5], tint: [[0.50, 0.34, 0.26], [0.60, 0.48, 0.34]], sun: [1.2, 0.8], worn: 6,
    greenery: "field", rocks: [20, 40], banners: 2,
    plants: [{ cell: 7, count: 1500, height: [0.25, 0.6], from: 7.5, color: "#b9aeb2" }, { cell: 2, count: 1300, height: [0.12, 0.4], from: 5, color: "#c9ae72" }, { cell: 3, count: 70, height: [0.35, 0.7], from: 10, color: "#c08f4e" }],
    leaves: 0, falling: 0, snow: 0, mist: [12, 0.14, "#c6c8cc"], cap: ["#5a5a30", 0.75], stone: "#b6b6b4", dust: [0.62, 0.52, 0.44], fire: FIRE, reflect: 0.85,
  },
  {
    id: "beach", title: "Palm beach", size: 1.5, extra: ["foliage", "planks"], wall: 0,
    mood: { name: "tropical noon", skyTop: "#3f7cc4", horizon: "#cfe0e6", ground: "#b39a6c", key: "#fff0d2", keyPower: 3.3, keyHeight: 0.62, rim: "#bfe4ff", rimPower: 1.0, fill: 1.15, torches: false },
    ground: ["sand", "sand"], tile: [3.2, 2.7], tint: [[1.0, 0.88, 0.70], [0.92, 0.80, 0.62]], sun: [1.15, 0.85], worn: 6,
    greenery: "lush", rocks: [8, 34], banners: 0,
    plants: [{ cell: 0, count: 260, height: [0.25, 0.7], from: 11, color: "#b7c284" }, { cell: 3, count: 26, height: [0.6, 1.2], from: 14, color: "#8a9a66" }],
    leaves: 0, falling: 0, snow: 0, mist: NO_MIST, cap: ["#d9bd8c", 0.4], stone: "#cfc3b2", pale: 1.2, dust: [1.25, 1.05, 0.78], fire: FIRE, reflect: 1,
  },
  {
    id: "lava", title: "Volcano", size: 1.5, extra: ["plaster", "brick", "planks"], terrain: "hills", wall: 0,
    mood: { name: "ash and fire", skyTop: "#2c252c", horizon: "#6d4a41", ground: "#3a2c28", key: "#ffa468", keyPower: 2.7, keyHeight: 0.26, rim: "#ff6a30", rimPower: 1.6, fill: 0.85, torches: true },
    ground: ["shingle", "shingle"], tile: [2.4, 2.8], tint: [[0.30, 0.26, 0.25], [0.36, 0.31, 0.29]], sun: [1.2, 0.8], worn: 6,
    greenery: "plants", rocks: [34, 70], banners: 0,
    plants: [{ cell: 7, count: 70, height: [0.4, 1.0], from: 9, color: "#4a413d" }, { cell: 0, count: 90, height: [0.2, 0.45], from: 9, color: "#6d5a4e" }],
    leaves: 0, falling: 0, snow: 0, ash: 380, mist: [14, 0.16, "#7a5348"], cap: ["#2a2524", 0.5], stone: "#4b4b52", dust: [0.36, 0.31, 0.3], fire: "#ff6a26", reflect: 0.55,
  },
  {
    id: "poppies", title: "Poppy fields", size: 1.5, extra: ["town", "foliage"], wall: 0,
    mood: { name: "early summer", skyTop: "#4a7cc2", horizon: "#d6dfe4", ground: "#6b7a42", key: "#fff0d0", keyPower: 3.1, keyHeight: 0.55, rim: "#bcd4ff", rimPower: 0.9, fill: 1.1, torches: false },
    ground: ["moss", "thingrass"], tile: [2.6, 2.4], tint: [[0.60, 0.56, 0.32], [0.62, 0.62, 0.40]], sun: [1.15, 0.85], worn: 5.5,
    greenery: "field", rocks: [0, 8], banners: 0,
    plants: [{ cell: 1, count: 1500, height: [0.4, 0.75], from: 7, color: "#f0ece4" }, { cell: 2, count: 1900, height: [0.12, 0.4], from: 4.5, color: "#b4c08a" }],
    leaves: 0, falling: 0, snow: 0, mist: NO_MIST, cap: ["#5c6a2c", 0.5], stone: "#d2c8b8", dust: [0.85, 0.75, 0.55], fire: FIRE, reflect: 0.95,
  },

  // ── Twice as big: they start 60 metres apart ──
  {
    id: "steppe", title: "Great steppe", size: 2, wall: 0,
    mood: { name: "endless blue sky", skyTop: "#4275bd", horizon: "#cfd8dc", ground: "#7d7a45", key: "#ffeac4", keyPower: 3.2, keyHeight: 0.48, rim: "#b9d0ff", rimPower: 0.9, fill: 1.05, torches: false },
    ground: ["thingrass", "drygrass"], tile: [2.6, 2.6], tint: [[0.98, 0.93, 0.50], [0.92, 0.80, 0.50]], sun: [1.15, 0.85], worn: 7,
    greenery: "plants", rocks: [8, 24], banners: 3,
    plants: [{ cell: 0, count: 900, height: [0.25, 0.6], from: 7, color: "#cbbd7c" }, { cell: 2, count: 1500, height: [0.1, 0.3], from: 4.5, color: "#c3c47e" }, { cell: 1, count: 220, height: [0.3, 0.7], from: 9, color: "#d3c58c" }],
    leaves: 0, falling: 0, snow: 0, mist: NO_MIST, cap: ["#6d6a34", 0.4], stone: "#cfc4b2", dust: [0.95, 0.82, 0.58], fire: FIRE, reflect: 0.95,
  },
  {
    id: "canyon", title: "Red canyon", size: 2, wall: 0,
    mood: { name: "canyon sun", skyTop: "#3f6cae", horizon: "#dcc0a2", ground: "#9a5c3a", key: "#ffe0b0", keyPower: 3.4, keyHeight: 0.5, rim: "#b9ccff", rimPower: 0.9, fill: 1.0, torches: false },
    ground: ["redearth", "redearth"], tile: [2.8, 2.4], tint: [[0.92, 0.72, 0.56], [0.84, 0.70, 0.58]], sun: [1.15, 0.8], worn: 6,
    greenery: "plants", rocks: [20, 48], banners: 0,
    plants: [{ cell: 0, count: 230, height: [0.2, 0.55], from: 8, color: "#d2a874" }, { cell: 7, count: 60, height: [0.4, 1.0], from: 10, color: "#a08468" }, { cell: 1, count: 70, height: [0.3, 0.6], from: 9, color: "#c7b184" }],
    leaves: 0, falling: 0, snow: 0, mist: NO_MIST, cap: ["#b06a3e", 0.5], stone: "#d98a5c", pale: 1.4, dust: [1.25, 0.72, 0.45], fire: FIRE, reflect: 0.95,
  },
  {
    id: "noman", title: "No man's land", size: 2, extra: ["planks"], terrain: "mud", wall: 0,
    mood: { name: "smoke and drizzle", skyTop: "#63615f", horizon: "#97897a", ground: "#4c4338", key: "#ffe2b8", keyPower: 2.3, keyHeight: 0.36, rim: "#b8c4d4", rimPower: 1.1, fill: 1.15, torches: false },
    ground: ["mud", "mud"], tile: [2.4, 2.9], tint: [[0.60, 0.51, 0.41], [0.50, 0.42, 0.34]], sun: [1.1, 0.9], worn: 6,
    greenery: "plants", rocks: [4, 50], banners: 0,
    plants: [{ cell: 0, count: 200, height: [0.2, 0.5], from: 8, color: "#958464" }, { cell: 7, count: 80, height: [0.3, 0.8], from: 9, color: "#6f6458" }],
    leaves: 0, falling: 0, snow: 0, mist: [16, 0.2, "#a4988a"], cap: ["#4c4030", 0.7], stone: "#a89c8c", dust: [0.45, 0.38, 0.3], fire: FIRE, reflect: 0.75,
  },
  {
    id: "harvest", title: "Harvest fields", size: 2, wall: 0,
    mood: { name: "evening before the storm", skyTop: "#5a6c94", horizon: "#e0b98c", ground: "#8a6a38", key: "#ffc283", keyPower: 3.3, keyHeight: 0.3, rim: "#aebeff", rimPower: 1.1, fill: 0.95, torches: false },
    ground: ["drygrass", "drygrass"], tile: [2.6, 2.3], tint: [[1.30, 0.94, 0.42], [1.10, 0.84, 0.46]], sun: [1.2, 0.8], worn: 6.5,
    greenery: "field", rocks: [0, 6], banners: 0,
    plants: [{ cell: 0, count: 2300, height: [0.55, 0.95], from: 7.5, color: "#d8c096" }, { cell: 2, count: 500, height: [0.08, 0.25], from: 4.5, color: "#d8b45e" }, { cell: 1, count: 70, height: [0.4, 0.65], from: 8, color: "#e8dccc" }],
    leaves: 0, falling: 0, snow: 0, mist: NO_MIST, cap: ["#7a6a34", 0.3], stone: "#d4c4ac", dust: [1.05, 0.82, 0.52], fire: FIRE, reflect: 0.9,
  },
  {
    id: "castle", title: "Castle meadow", size: 2, extra: ["foliage"], wall: 0,
    mood: { name: "tournament day", skyTop: "#467ac4", horizon: "#d2dde2", ground: "#5f7a3c", key: "#fff0d2", keyPower: 3.2, keyHeight: 0.52, rim: "#bcd4ff", rimPower: 0.9, fill: 1.1, torches: false },
    ground: ["moss", "thingrass"], tile: [2.6, 2.4], tint: [[0.58, 0.54, 0.29], [0.60, 0.62, 0.38]], sun: [1.15, 0.85], worn: 6.5,
    greenery: "field", rocks: [0, 10], banners: 3,
    plants: [{ cell: 2, count: 2600, height: [0.1, 0.36], from: 4.5, color: "#aebc80" }, { cell: 1, count: 130, height: [0.35, 0.55], from: 8, color: "#e8e0d8" }, { cell: 3, count: 40, height: [0.3, 0.6], from: 11, color: "#93a86c" }],
    leaves: 0, falling: 0, snow: 0, mist: NO_MIST, cap: ["#5c6a2c", 0.4], stone: "#d0cabe", dust: [0.8, 0.7, 0.5], fire: FIRE, reflect: 0.95,
  },
  {
    id: "wall", title: "Great Wall", size: 2, extra: ["foliage"], terrain: "hills", wall: 0,
    mood: { name: "autumn on the border", skyTop: "#4f74ac", horizon: "#d8ccba", ground: "#7a5c3a", key: "#ffe0b2", keyPower: 3.1, keyHeight: 0.4, rim: "#b9ccff", rimPower: 1.0, fill: 1.0, torches: true },
    ground: ["leaves", "packed"], tile: [2.8, 2.8], tint: [[0.62, 0.60, 0.46], [0.66, 0.54, 0.40]], sun: [1.25, 0.8], worn: 6,
    greenery: "plants", rocks: [18, 36], banners: 3,
    plants: [{ cell: 0, count: 700, height: [0.25, 0.6], from: 7, color: "#c0a070" }, { cell: 1, count: 160, height: [0.3, 0.7], from: 8.5, color: "#c9b080" }, { cell: 3, count: 60, height: [0.3, 0.6], from: 10, color: "#c08a4e" }, { cell: 7, count: 50, height: [0.4, 0.9], from: 10, color: "#8d7a68" }],
    leaves: 1100, falling: 40, snow: 0, mist: [8, 0.1, "#e6dccb"], cap: ["#6a5a34", 0.5], stone: "#c8bca8", dust: [0.95, 0.78, 0.58], fire: FIRE, reflect: 0.9,
  },
];
