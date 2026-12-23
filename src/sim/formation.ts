/** Shared formation maths so the sim and the 3D view agree on regiment size. */
import type { Regiment } from "../data/schemas";
import { LINE_RANKS, MEN_PER_CAPSULE } from "./balance";

const SPACING: Record<Regiment["type"], number> = {
  infantry: 1.4, spear: 1.2, line: 1.2, cavalry: 2.6, archer: 2.0, skirmisher: 2.2, elephant: 6, artillery: 5,
};
/** How much wider than deep a formation is. */
const ASPECT: Record<Exclude<Regiment["type"], "line">, number> = {
  infantry: 5, spear: 5, cavalry: 3, archer: 6, skirmisher: 6, elephant: 4, artillery: 6,
};

export interface Formation {
  capsules: number;
  cols: number;
  rows: number;
  spacing: number;
  width: number;
  depth: number;
}

export function formationFor(r: Pick<Regiment, "type" | "count">): Formation {
  const capsules = Math.max(1, Math.ceil(r.count / MEN_PER_CAPSULE));
  const cols = Math.max(1, r.type === "line" ? Math.ceil(capsules / LINE_RANKS) : Math.ceil(Math.sqrt(capsules * ASPECT[r.type])));
  const rows = Math.ceil(capsules / cols);
  const spacing = SPACING[r.type];
  return { capsules, cols, rows, spacing, width: cols * spacing, depth: rows * spacing };
}
