/** The firefight field as a flat map: blue on the left, red on the right, as in the older battles. */
import { sizeOf, type FireField } from "../../sim/modern/ground";
import { groundOnMap, onMap } from "../battle/map";
import { hillsOnMap } from "./heights";

export function fieldOnMap(f: FireField): string {
  const open = (f.thick?.clearings ?? []).map((c) => `<circle class="f-clearing" cx="${c.z}" cy="${-c.x}" r="${c.r}"/>`).join("");
  const holes = (f.craters ?? []).map((c) => `<circle class="f-crater" cx="${c.z}" cy="${-c.x}" r="${c.r}"/>`).join("");
  // Real ground already comes with its own height lines.
  const land = f.base.relief ? groundOnMap(f.base) : hillsOnMap(f.base, sizeOf(f)) + groundOnMap({ ...f.base, features: f.base.features.filter((k) => k.kind !== "hill") });
  return land + open + holes + f.lines.map((l) => {
    const a = onMap({ x: l.ax, z: l.az }), b = onMap({ x: l.bx, z: l.bz });
    return `<line class="f-${l.style}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
  }).join("");
}
export function squadOnMap(p: { x: number; z: number }, side: 0 | 1, color: string, wide: boolean): string {
  const m = onMap(p), h = wide ? 34 : 16;
  return `<rect x="${m.x - 5 + (side ? 2 : -2)}" y="${m.y - h / 2}" width="10" height="${h}" rx="3" fill="${color}"/>`;
}
export function fireMap(field: FireField, inner: string): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), { depth: w, width: h } = sizeOf(field);
  svg.setAttribute("viewBox", `${-w} ${-h} ${w * 2} ${h * 2}`);
  svg.classList.add("fire-map");
  svg.innerHTML = inner;
  return svg;
}
