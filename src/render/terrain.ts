/** The shape of the ground on screen: the sim's hills, a bed cut for its rivers, and scenery beyond the field. */
import { heightAt, PLAIN, riverAt, type Field, type River } from "../sim/field";

/** Background hills outside the fighting area. Looks only. */
const FAR_HILLS = [
  { x: -980, z: 420, r: 260, h: 34 },
  { x: 900, z: -520, r: 300, h: 40 },
  { x: 1050, z: 380, r: 240, h: 26 },
  { x: -920, z: -480, r: 250, h: 30 },
  { x: 120, z: 860, r: 280, h: 28 },
  { x: -200, z: -880, r: 300, h: 32 },
];
/** How deep men wade, in the stream and at a ford. */
const DEEP = 1.9, SHALLOW = 0.75;
/** Hills are drawn this much taller than the sim measures them, so they read from the air. */
const TALLER = 1.7;
/** The water lies this far below the banks. */
export const WATER_DROP = 0.55;

let field: Field = PLAIN;
export function setGround(f: Field) {
  field = f;
}

/** Where the surface of a lake or the sea lies. The map maker keeps the level of the shore in `at`. */
export const seaLevel = (r: River) => r.at * TALLER - WATER_DROP;

/** The land without river beds. */
export function landHeight(x: number, z: number): number {
  let h = heightAt(field, x, z) * TALLER;
  if (!field.relief) for (const k of FAR_HILLS) h += k.h * Math.exp((-2 * ((x - k.x) ** 2 + (z - k.z) ** 2)) / (k.r * k.r));
  return h;
}
export function groundHeight(x: number, z: number): number {
  let cut = 0;
  for (const f of field.features) {
    if (f.kind !== "river") continue;
    const w = riverAt(f, x, z), edge = f.width / 2 + 7;
    if (w.bridge) continue; // the roadway stays level with the banks
    if (w.off < edge) cut = Math.max(cut, (w.ford ? SHALLOW : DEEP) * Math.min(1, (edge - w.off) / 9));
  }
  return landHeight(x, z) - cut;
}
