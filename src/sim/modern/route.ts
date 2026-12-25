/** Finding a way for vehicles: through the gates where there are any, and for tanks through a bank when going round takes longer. */
import { barrier, hides, sizeOf, type FireField, type Spot } from "./ground";

/** The field is cut into squares this many metres across. Gates are 5 or 6 wide, so none is missed. */
const CELL = 4;
interface Grid { cols: number; rows: number; x0: number; z0: number; /** What lies between this square and the next one to the right / further on: 0 nothing, 1 hedge, 2 wall. */ right: Uint8Array; down: Uint8Array; lines: number }
const grids = new WeakMap<FireField, Grid>();

function gridOf(f: FireField): Grid {
  const old = grids.get(f);
  if (old && old.lines === f.version) return old;
  const { width, depth } = sizeOf(f), cols = Math.ceil((width * 2 + 40) / CELL), rows = Math.ceil((depth * 2 + 40) / CELL);
  const g: Grid = { cols, rows, x0: -width - 20 + CELL / 2, z0: -depth - 20 + CELL / 2, right: new Uint8Array(cols * rows), down: new Uint8Array(cols * rows), lines: f.version ?? 0 };
  for (const l of f.lines) {
    if (l.style === "ditch") continue;
    // 1 = something to push through, 2 = a wall, 3 = wire a tank can crush, 4 = a trench only a tank can cross.
    const kind = l.style === "wire" ? 3 : l.style === "trench" ? 4 : hides(l.style) && l.style !== "bamboo" ? 1 : 2;
    const c0 = Math.max(0, Math.floor((Math.min(l.ax, l.bx) - g.x0) / CELL) - 1), c1 = Math.min(cols - 2, Math.ceil((Math.max(l.ax, l.bx) - g.x0) / CELL) + 1);
    const r0 = Math.max(0, Math.floor((Math.min(l.az, l.bz) - g.z0) / CELL) - 1), r1 = Math.min(rows - 2, Math.ceil((Math.max(l.az, l.bz) - g.z0) / CELL) + 1);
    const one: FireField = { name: "", base: { name: "", features: [] }, lines: [l] };
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const i = r * cols + c, x = g.x0 + c * CELL, z = g.z0 + r * CELL;
        if (barrier(one, x, z, x + CELL, z)) g.right[i] = kind;
        if (barrier(one, x, z, x, z + CELL)) g.down[i] = kind;
      }
  }
  grids.set(f, g);
  return g;
}

/**
 * Corner points from a to b, or null when there is no way. `hedge` and `wall` = what it costs to break through one, in metres
 * of detour the driver would rather take instead (Infinity = can't).
 */
export function findRoute(f: FireField, a: Spot, b: Spot, hedge: number, wall: number, wire = hedge, trench = wall): Spot[] | null {
  const g = gridOf(f), { cols, rows } = g, cost = [0, hedge, wall, wire, trench];
  /** The square a point is in, or a neighbour on the same side of the hedge. */
  const near = (p: Spot) => {
    const c = Math.max(0, Math.min(cols - 1, Math.round((p.x - g.x0) / CELL))), r = Math.max(0, Math.min(rows - 1, Math.round((p.z - g.z0) / CELL)));
    let best = r * cols + c, least = Infinity;
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const cc = c + dc, rr = r + dr;
        if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue;
        const x = g.x0 + cc * CELL, z = g.z0 + rr * CELL, wallThere = barrier(f, p.x, p.z, x, z), d = Math.hypot(x - p.x, z - p.z) + (wallThere && wallThere !== "ditch" ? 100 : 0);
        if (d < least) [least, best] = [d, rr * cols + cc];
      }
    return best;
  };
  const from = near(a), to = near(b), tc = to % cols, tr = Math.floor(to / cols);
  const dist = new Float32Array(cols * rows).fill(Infinity), back = new Int32Array(cols * rows).fill(-1), shut = new Uint8Array(cols * rows);
  const heap = new Heap();
  dist[from] = 0;
  heap.push(from, 0);
  for (let i = heap.pop(); i >= 0; i = heap.pop()) {
    if (i === to) break;
    if (shut[i]) continue;
    shut[i] = 1;
    const c = i % cols;
    for (let k = 0; k < 4; k++) {
      const j = k === 0 ? i + 1 : k === 1 ? i - 1 : k === 2 ? i + cols : i - cols;
      if ((k === 0 && c === cols - 1) || (k === 1 && c === 0) || j < 0 || j >= dist.length || shut[j]) continue;
      const between = k === 0 ? g.right[i] : k === 1 ? g.right[j] : k === 2 ? g.down[i] : g.down[j];
      // Squeezing along a bank is slower than keeping to the field.
      const hugs = g.right[j] || g.down[j] || (j % cols && g.right[j - 1]) || (j >= cols && g.down[j - cols]) ? CELL * 0.8 : 0;
      const d = dist[i] + CELL + cost[between] + hugs;
      if (d >= dist[j]) continue;
      dist[j] = d;
      back[j] = i;
      heap.push(j, d + (Math.abs((j % cols) - tc) + Math.abs(Math.floor(j / cols) - tr)) * CELL);
    }
  }
  if (dist[to] === Infinity) return null;
  const cells: Spot[] = [];
  for (let i = to; i !== -1; i = back[i]) cells.push({ x: g.x0 + (i % cols) * CELL, z: g.z0 + Math.floor(i / cols) * CELL });
  cells.reverse();
  // Pull the string tight: skip every corner that can be cut without touching a bank.
  const out: Spot[] = [], all = [...cells, b];
  let at = a;
  for (let i = 0; i < all.length; ) {
    let j = i;
    while (j + 1 < all.length && open(f, at, all[j + 1])) j++;
    out.push(all[j]);
    at = all[j];
    i = j + 1;
  }
  return out;
}

/** Room for a vehicle to drive straight from a to b. */
function open(f: FireField, a: Spot, b: Spot): boolean {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  if (d < 0.1) return true;
  if (d > 160) return false;
  const nx = (-(b.z - a.z) / d) * 1.6, nz = ((b.x - a.x) / d) * 1.6;
  for (const k of [-1, 0, 1]) {
    const w = barrier(f, a.x + nx * k, a.z + nz * k, b.x + nx * k, b.z + nz * k);
    if (w && w !== "ditch") return false;
  }
  return true;
}

/** Smallest first. */
class Heap {
  private ids: number[] = [];
  private keys: number[] = [];
  push(id: number, key: number) {
    let i = this.ids.length;
    this.ids.push(id);
    this.keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= key) break;
      [this.ids[i], this.keys[i]] = [this.ids[p], this.keys[p]];
      i = p;
    }
    [this.ids[i], this.keys[i]] = [id, key];
  }
  pop(): number {
    if (!this.ids.length) return -1;
    const top = this.ids[0], id = this.ids.pop()!, key = this.keys.pop()!, n = this.ids.length;
    if (!n) return top;
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= n) break;
      if (c + 1 < n && this.keys[c + 1] < this.keys[c]) c++;
      if (this.keys[c] >= key) break;
      [this.ids[i], this.keys[i]] = [this.ids[c], this.keys[c]];
      i = c;
    }
    [this.ids[i], this.keys[i]] = [id, key];
    return top;
  }
}
