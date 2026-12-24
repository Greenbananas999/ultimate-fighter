/** Drawing the battlefield as a flat map: blue on the left, red on the right. Shared by the war council and the plans screen. */
import { FIELD_HALF_DEPTH, FIELD_HALF_WIDTH } from "../../sim/balance";
import { riverLine, type Field } from "../../sim/field";

const W = FIELD_HALF_DEPTH, H = FIELD_HALF_WIDTH;

/** On the map, across = the field's z and down = the field's -x. */
export const onMap = (p: { x: number; z: number }) => ({ x: p.z, y: -p.x });

export function groundOnMap(field: Field): string {
  const parts: string[] = [];
  for (const f of field.features) {
    if (f.kind === "hill") for (const k of [1, 0.7, 0.4]) parts.push(`<circle class="m-hill" cx="${f.z}" cy="${-f.x}" r="${f.r * k}"/>`);
    else if (f.kind === "wood") parts.push(`<circle class="m-wood" cx="${f.z}" cy="${-f.x}" r="${f.r}"/>`);
    else if (f.kind === "wall") parts.push(`<polyline class="m-wall m-${f.style}" points="${f.points.map(([x, z]) => `${z},${-x}`).join(" ")}"/>`);
    else {
      const half = f.run === "across" ? H : W, pts: string[] = [];
      for (let a = -half; a <= half; a += 25) pts.push(f.run === "across" ? `${riverLine(f, a)},${-a}` : `${a},${-riverLine(f, a)}`);
      parts.push(`<polyline class="m-river" stroke-width="${f.width}" points="${pts.join(" ")}"/>`);
      for (const q of f.fords) {
        const [x, y] = f.run === "across" ? [riverLine(f, q), -q] : [q, -riverLine(f, q)];
        parts.push(`<circle class="m-ford" cx="${x}" cy="${y}" r="16"/>`);
      }
    }
  }
  return parts.join("");
}

export function namesOnMap(field: Field): string {
  return field.features
    .map((f) => {
      const [x, y] = f.kind === "river" ? (f.run === "across" ? [riverLine(f, 0) + 24, -20] : [-W + 20, -riverLine(f, -W) - 30]) : f.kind === "wall" ? [f.points[0][1] - 50, -f.points[0][0] + 26] : [f.z - 60, -f.x];
      return `<text class="m-name" x="${x}" y="${y}">${f.name.toUpperCase()}</text>`;
    })
    .join("");
}

/** One regiment, seen from above. */
export function blockOnMap(at: { x: number; z: number }, size: { width: number; depth: number }, color: string): string {
  const p = onMap(at), d = Math.max(18, size.depth);
  return `<rect x="${p.x - d / 2}" y="${p.y - size.width / 2}" width="${d}" height="${size.width}" fill="${color}"/>`;
}

/** Wrap map parts in an svg. `half` trims empty ground off the top and bottom. */
export function mapSvg(inner: string, half = H): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `${-W} ${-half} ${W * 2} ${half * 2}`);
  svg.innerHTML = inner;
  return svg;
}
