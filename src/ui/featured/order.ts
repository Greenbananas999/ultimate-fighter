/** Which ready-made fight comes next. What has been watched is kept in the browser and goes to the back, so whoever returns sees something new first. */
import type { Featured } from "../../data/roster";
import type { Choice } from "../bracket/bar";

const KEY = "featured-seen";

/** The ids of what has been watched, the longest ago first. */
function seen(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}
export function started(f: Featured) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...seen().filter((id) => id !== f.id), f.id]));
  } catch {
    // Not remembered: they come in the usual order next time.
  }
}
/** New ones first, in the order of the file; then the watched ones, the longest ago first. */
export function inOrder(all: Featured[]): Featured[] {
  const list = seen();
  return [...all].sort((a, b) => list.indexOf(a.id) - list.indexOf(b.id));
}

/** The next step after a ready-made fight: whatever comes next in the list, be it a fight or a bracket. */
export function onwardFrom(all: Featured[], now: Featured, play: (f: Featured) => void): Choice[] {
  const f = inOrder(all).find((x) => x.id !== now.id);
  return f ? [{ label: f.kind === "bracket" ? "START BRACKET ▶" : "NEXT FIGHT ▶", sub: f.title, go: () => play(f) }] : [];
}
