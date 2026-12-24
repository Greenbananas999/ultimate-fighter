/** Drawing the battlefield as a flat map: blue on the left, red on the right. Shared by the war council and the plans screen. */
import { FIELD_HALF_DEPTH, FIELD_HALF_WIDTH } from "../../sim/balance";
import { heightAt, riverPoint, riverSpan, type Field } from "../../sim/field";

const W = FIELD_HALF_DEPTH, H = FIELD_HALF_WIDTH;

/** On the map, across = the field's z and down = the field's -x. */
export const onMap = (p: { x: number; z: number }) => ({ x: p.z, y: -p.x });

export function groundOnMap(field: Field): string {
  const parts: string[] = [];
  if (field.relief) parts.push(contours(field));
  const line = (points: [number, number][]) => points.map(([x, z]) => `${n(z)},${n(-x)}`).join(" ");
  for (const f of field.features) {
    if (f.kind === "hill") {
      if (field.relief) parts.push(`<path class="m-peak" d="M${n(f.z)} ${n(-f.x - 11)}l10 17h-20z"/>`);
      else for (const k of [1, 0.7, 0.4]) parts.push(`<circle class="m-hill" cx="${f.z}" cy="${-f.x}" r="${f.r * k}"/>`);
    }
    else if (f.kind === "wood") parts.push(`<circle class="m-wood" cx="${f.z}" cy="${-f.x}" r="${f.r}"/>`);
    else if (f.kind === "wall") parts.push(`<polyline class="m-wall m-${f.style}" points="${line(f.points)}"/>`);
    else if (f.kind === "marsh" || f.kind === "village") parts.push(`<circle class="m-${f.kind}" cx="${n(f.z)}" cy="${n(-f.x)}" r="${n(f.r)}"/>`);
    else {
      const [from, to] = riverSpan(f, (f.run === "across" ? H : W) + 25), pts: [number, number][] = [];
      for (let a = from; a < to + 25; a += 25) {
        const p = riverPoint(f, Math.min(a, to));
        pts.push([p.x, p.z]);
      }
      if (f.wet) {
        // The sea: shut the shoreline off far beyond the edge of the map.
        const [a, b] = [pts[0], pts.at(-1)!], k = (3000 * f.wet) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), ox = -(b[1] - a[1]) * k, oz = (b[0] - a[0]) * k;
        parts.push(`<polygon class="m-sea" points="${line([...pts, [b[0] + ox, b[1] + oz], [a[0] + ox, a[1] + oz]])}"/>`);
        continue;
      }
      parts.push(`<polyline class="m-river" stroke-width="${f.width}" points="${line(pts)}"/>`);
      for (const q of f.fords) {
        const p = riverPoint(f, q);
        parts.push(`<circle class="m-ford" cx="${n(p.z)}" cy="${n(-p.x)}" r="16"/>`);
      }
      for (const b of f.bridges ?? []) {
        const p = riverPoint(f, b), w = f.width / 2 + 14;
        parts.push(`<line class="m-bridge" x1="${n(p.z - p.dx * w)}" y1="${n(-p.x - p.dz * w)}" x2="${n(p.z + p.dx * w)}" y2="${n(-p.x + p.dz * w)}"/>`);
      }
    }
  }
  for (const r of field.roads ?? []) parts.push(`<polyline class="m-road" points="${line(r.points)}"/>`);
  return parts.join("");
}

/** Lines joining places of equal height, like on a walker's map. Drawn square by square. */
function contours(field: Field): string {
  const step = 25, cols = Math.ceil((H * 2) / step), rows = Math.ceil((W * 2) / step);
  const h = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => heightAt(field, -H + i * step, -W + j * step)));
  const all = h.flat(), low = Math.min(...all), high = Math.max(...all), gap = Math.max(1.5, (high - low) / 8);
  let out = "";
  for (let level = Math.ceil(low / gap) * gap; level < high; level += gap) {
    let d = "";
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const corner = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
        const cut: string[] = [];
        corner.forEach(([ax, az], k) => {
          const [bx, bz] = corner[(k + 1) % 4], a = h[az][ax] - level, b = h[bz][bx] - level;
          if (a < 0 === b < 0) return;
          const t = a / (a - b), x = -H + (ax + (bx - ax) * t) * step, z = -W + (az + (bz - az) * t) * step;
          cut.push(`${n(z)} ${n(-x)}`);
        });
        for (let k = 0; k + 1 < cut.length; k += 2) d += `M${cut[k]}L${cut[k + 1]}`;
      }
    out += `<path class="m-contour" style="opacity:${(0.25 + (0.6 * (level - low)) / (high - low)).toFixed(2)}" d="${d}"/>`;
  }
  return out;
}
const n = (v: number) => Math.round(v);

export function namesOnMap(field: Field): string {
  const said = new Set<string>();
  return field.features
    .map((f) => {
      if (said.has(f.name)) return ""; // a wood made of several patches is named once
      said.add(f.name);
      let x: number, y: number;
      if (f.kind === "river") {
        // Name a river where it is well inside the map.
        const [from, to] = riverSpan(f, f.run === "across" ? H : W), spots = Array.from({ length: 41 }, (_, k) => riverPoint(f, from + ((to - from) * k) / 40)).filter((p) => Math.abs(p.x) < H - 50 && Math.abs(p.z) < W - 40);
        const p = spots[Math.floor(spots.length * 0.18)];
        if (!p) return "";
        const out = f.wet ? 60 : f.width / 2 + 10;
        x = p.z + (f.wet ? p.dx * f.wet * out - f.name.length * 6 : Math.abs(p.dx) * out);
        y = -p.x + (f.wet ? p.dz * f.wet * out : -Math.abs(p.dz) * out);
      } else if (f.kind === "wall") {
        // Real maps are crowded, so name a wall at its far end there.
        const [px, pz] = field.relief ? f.points.at(-1)! : f.points[0];
        [x, y] = field.relief ? [pz - f.name.length * 6, -px - 12] : [pz - 50, -px + 26];
      }
      else [x, y] = field.relief ? [f.kind === "hill" ? f.z + 14 : f.z - f.name.length * 5, -f.x + 6] : [f.z - 60, -f.x];
      x = Math.max(-W + 12, Math.min(W - 12 - f.name.length * 13, x));
      return `<text class="m-name" x="${n(x)}" y="${n(Math.max(-H + 24, Math.min(H - 12, y)))}">${escape(f.name.toUpperCase())}</text>`;
    })
    .join("");
}
/** Map names can come from the AI, so they are never treated as page code. */
const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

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
