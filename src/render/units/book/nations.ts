/** National flags used by more than one army, from the 1600s to today. */
import { bands, canton, each, emblem, fill, flag, patch, saltire, cross, star, disc, upright, type Flag } from "../flag";

type Paint = Flag["paint"][number];
export const NAVY = "#1f2f63", SCARLET = "#b81f2d", WHITE = "#f4f1e8", GOLD = "#e9bd45", BLACK = "#1b1b1e";

/** Before 1801 without Ireland's red saltire, afterwards with it. */
export const union = (ireland: boolean): Paint[] => [fill(NAVY), saltire(WHITE, 0.2), ...(ireland ? [saltire(SCARLET, 0.07)] : []), cross(WHITE, 0.34), cross(SCARLET, 0.2)];
const stripes = bands(...Array.from({ length: 13 }, (_, i) => (i % 2 ? WHITE : SCARLET)));
/** Stars in rows; at this size nobody can count them, so there are only as many as can be told apart. */
export const starRows = (cols: number, rows: number, r: number): Paint => each(Array.from({ length: cols * rows }, (_, i): [number, number] => [((i % cols) + 0.5) / cols, (Math.floor(i / cols) + 0.5) / rows]), (x, y) => star("#fff", x, y, r));
const circle = (n: number, r: number, size: number): Paint => (g, w, h) => { for (let i = 0; i < n; i++) star("#fff", 0.5 + (Math.sin((i / n) * Math.PI * 2) * r * h) / w, 0.5 - Math.cos((i / n) * Math.PI * 2) * r, size)(g, w, h); };
export const starsAndStripes = (era: 1777 | 1863 | 1944): Paint[] => [stripes, canton([fill(NAVY), era === 1777 ? circle(13, 0.34, 0.085) : era === 1863 ? starRows(5, 4, 0.1) : starRows(6, 5, 0.085)], 0.44, 0.54)];
export const grandUnion: Paint[] = [stripes, canton(union(false), 0.44, 0.54)];
export const headquarters: Paint[] = [fill("#23407f"), each([[0.2, 0.2], [0.5, 0.2], [0.8, 0.2], [0.35, 0.36], [0.65, 0.36], [0.2, 0.52], [0.5, 0.52], [0.8, 0.52], [0.35, 0.68], [0.65, 0.68], [0.2, 0.84], [0.5, 0.84], [0.8, 0.84]], (x, y) => star("#fff", x, y, 0.09, 6, 0.4))];
/** Lee's army carried this square flag; it is here because these regiments really fought under it. */
export const southernCross: Paint[] = [fill(SCARLET), saltire(WHITE, 0.25), saltire(NAVY, 0.19), each([[0.5, 0.5], [0.36, 0.36], [0.22, 0.22], [0.08, 0.08], [0.64, 0.64], [0.78, 0.78], [0.92, 0.92], [0.64, 0.36], [0.78, 0.22], [0.92, 0.08], [0.36, 0.64], [0.22, 0.78], [0.08, 0.92]], (x, y) => star("#fff", x, y, 0.065))];
export const tricolore: Paint[] = [upright("#1f3f94", WHITE, "#c8202f")];

/** A line down the middle of a crew-served weapon's flag, and the like: small signs in a lower corner. */
export const badge = (name: Parameters<typeof emblem>[0], color: string): Paint => emblem(name, color, 0.42, 0.82, 0.72);

// ── Flags of the twentieth century ──
const swords = (cloth: string, a: Paint, ...more: Paint[]) => flag("swallow", "spear", fill(cloth), a, ...more);
const hammerSickle = (x: number, y: number, s: number) => emblem("hammer-sickle", GOLD, s, x, y);
const iron = (field: string): Paint[] => [fill(field), cross(WHITE, 0.5, 0.5), cross(BLACK, 0.3, 0.5)];
/** The bar cross painted on German vehicles, on the color each arm of service wore on its shoulders. */
const barCross = (field: string) => flag("flag", "spear", fill(field), (g, w, h) => {
  const s = h * 0.36, t = h * 0.13;
  for (const [c, a, b] of [[WHITE, s + 0.03 * h, t + h * 0.055], [BLACK, s, t]] as const) {
    g.fillStyle = c;
    g.fillRect(w / 2 - a, h / 2 - b, a * 2, b * 2);
    g.fillRect(w / 2 - b, h / 2 - a, b * 2, a * 2);
  }
});
const rays = (g: CanvasRenderingContext2D, w: number, h: number) => {
  g.fillStyle = "#c4202e";
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8 - Math.PI / 32 * 2;
    g.beginPath();
    g.moveTo(w * 0.42, h / 2);
    g.lineTo(w * 0.42 + Math.cos(a) * w * 1.4, h / 2 + Math.sin(a) * w * 1.4);
    g.lineTo(w * 0.42 + Math.cos(a + Math.PI / 16) * w * 1.4, h / 2 + Math.sin(a + Math.PI / 16) * w * 1.4);
    g.fill();
  }
};
const US = flag("flag", "ball", ...starsAndStripes(1944));
export const FLAGS = {
  us: US,
  usInfantry: swords("#24468f", emblem("winchester-rifle", "#fff", 0.72, 0.36), emblem("winchester-rifle", "#fff", 0.72, 0.36, 0.5, true)),
  usEngineers: swords("#b81f2d", emblem("castle", "#fff", 0.74, 0.36)),
  usArmor: flag("swallow", "spear", bands("#2f5d3a", "#e8c22e"), emblem("tank", "#fff", 0.6, 0.36)),
  usCavalry: flag("swallow", "spear", bands("#b81f2d", WHITE), emblem("crossed-sabres", "#d9a92e", 0.66, 0.36)),
  usGuns: swords("#b81f2d", emblem("pirate-cannon", "#e8c22e", 0.7, 0.36)),
  marines: flag("flag", "ball", fill("#b01f2a"), emblem("globe", GOLD, 0.6, 0.5, 0.46), emblem("anchor", "#f4f1e8", 0.5, 0.5, 0.56)),
  britain: flag("flag", "ball", ...union(true)),
  britishTanks: flag("flag", "spear", bands("#5a3a24", "#a5202a", "#2f6b3c"), emblem("tank", WHITE, 0.5)),
  britishGuns: flag("flag", "spear", bands(NAVY, SCARLET), emblem("cannon", GOLD, 0.6)),
  britishEngineers: flag("flag", "spear", bands(SCARLET, NAVY, SCARLET, NAVY, SCARLET), emblem("grenade", GOLD, 0.5)),
  france: flag("flag", "spear", ...tricolore),
  frenchGuns: flag("flag", "spear", ...tricolore, emblem("cannon", "#8a6a1f", 0.44)),
  frenchTanks: flag("flag", "spear", ...tricolore, emblem("tank", "#2b2b2b", 0.42)),
  imperialGermany: flag("flag", "ball", bands(BLACK, WHITE, "#c4202e")),
  germanWar1918: flag("flag", "ball", fill(WHITE), cross(BLACK, 0.12, 0.42), disc(WHITE, 0.42, 0.5, 0.26), emblem("eagle-emblem", BLACK, 0.44, 0.42), canton([bands(BLACK, WHITE, "#c4202e")], 0.38, 0.44)),
  germanStorm1918: flag("flag", "ball", ...iron("#8d9299")),
  germanInfantry: barCross("#d9d6cc"),
  germanGrenadiers: barCross("#5f8a4f"),
  germanTanks: barCross("#d98fa5"),
  germanEngineers: barCross("#3a3a3e"),
  germanGuns: barCross("#c4202e"),
  germanScouts: barCross("#d9a92e"),
  russia: flag("flag", "ball", bands(WHITE, "#2a4a9a", "#c4202e")),
  soviet: flag("flag", "spear", fill("#c21f26"), hammerSickle(0.26, 0.38, 0.5), star(GOLD, 0.26, 0.14, 0.09)),
  sovietTanks: flag("flag", "spear", fill("#c21f26"), star(GOLD, 0.2, 0.26, 0.17), emblem("tank", GOLD, 0.62, 0.62, 0.55)),
  sovietGuns: flag("flag", "spear", fill("#c21f26"), star(GOLD, 0.2, 0.26, 0.17), emblem("cannon", GOLD, 0.62, 0.62, 0.55)),
  redArmyDay: flag("flag", "spear", fill("#c21f26"), star(GOLD, 0.24, 0.32, 0.24)),
  china: flag("flag", "spear", fill("#cf2027"), star("#f7d038", 0.2, 0.3, 0.2), each([[0.4, 0.12], [0.48, 0.25], [0.48, 0.42], [0.4, 0.55]], (x, y) => star("#f7d038", x, y, 0.07))),
  northKorea: flag("flag", "spear", fill("#c4202e"), patch("#1f3f94", 0, 0, 1, 0.17), patch("#1f3f94", 0, 0.83, 1, 0.17), patch(WHITE, 0, 0.17, 1, 0.04), patch(WHITE, 0, 0.79, 1, 0.04), disc(WHITE, 0.36, 0.5, 0.23), star("#c4202e", 0.36, 0.5, 0.22)),
  northVietnam: flag("flag", "spear", fill("#cf2027"), star("#f7d038", 0.5, 0.5, 0.34)),
  vietCong: flag("flag", "spear", bands("#cf2027", "#3f7fc4"), star("#f7d038", 0.5, 0.5, 0.34)),
  italy: flag("flag", "spear", upright("#2f7a45", WHITE, "#c4202e"), emblem("shield", "#23407f", 0.5), emblem("shield", "#c4202e", 0.4), patch(WHITE, 0.47, 0.34, 0.06, 0.3), patch(WHITE, 0.41, 0.42, 0.18, 0.08)),
  japanWar: flag("flag", "ball", fill(WHITE), rays, disc("#c4202e", 0.42, 0.5, 0.24)),
  japan: flag("flag", "ball", fill(WHITE), disc("#c4202e", 0.5, 0.5, 0.3)),
  afghan: flag("flag", "spear", bands("#2f7a45", WHITE, BLACK), emblem("mountains", "#8a6a1f", 0.36)),
  iraq: flag("flag", "spear", bands("#c4202e", WHITE, BLACK), each([[0.22, 0.5], [0.5, 0.5], [0.78, 0.5]], (x, y) => star("#2f7a45", x, y, 0.13))),
} satisfies Record<string, Flag>;
