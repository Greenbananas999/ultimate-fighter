/** The firefight field as a flat map: blue on the left, red on the right, as in the older battles. */
import { FIRE } from "../../sim/balance";
import type { FireField } from "../../sim/modern/ground";
import { groundOnMap, onMap } from "../battle/map";

export function fieldOnMap(f: FireField): string {
  return groundOnMap(f.base) + f.lines.map((l) => {
    const a = onMap({ x: l.ax, z: l.az }), b = onMap({ x: l.bx, z: l.bz });
    return `<line class="f-${l.style}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
  }).join("");
}
export function squadOnMap(p: { x: number; z: number }, side: 0 | 1, color: string, wide: boolean): string {
  const m = onMap(p), h = wide ? 34 : 16;
  return `<rect x="${m.x - 5 + (side ? 2 : -2)}" y="${m.y - h / 2}" width="10" height="${h}" rx="3" fill="${color}"/>`;
}
export function fireMap(inner: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), w = FIRE.HALF_DEPTH, h = FIRE.HALF_WIDTH;
  svg.setAttribute("viewBox", `${-w} ${-h} ${w * 2} ${h * 2}`);
  svg.classList.add("fire-map");
  svg.innerHTML = inner;
  return svg;
}
