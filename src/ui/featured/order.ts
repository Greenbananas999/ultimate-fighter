/** Which ready-made fight comes next. What has been watched is kept in the browser and goes to the back, so whoever returns sees something new first. */
import type { Featured } from "../../data/roster";
import type { Choice } from "../bracket/bar";

const KEY = "featured-seen";
/** After this many fights in a row, a bracket is what the big button offers. */
const THEN_A_BRACKET = 3;
/** Fights watched since the page was opened, or since the last bracket. */
let inARow = 0;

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
  inARow = f.kind === "bracket" ? 0 : inARow + 1;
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

/** Where to go after a ready-made fight: another fight and a bracket, the one to offer most first. */
export function onwardFrom(all: Featured[], now: Featured, play: (f: Featured) => void): Choice[] {
  const others = inOrder(all).filter((f) => f.id !== now.id), fight = others.find((f) => f.kind !== "bracket"), bracket = others.find((f) => f.kind === "bracket");
  const to = (label: string, f?: Featured): Choice[] => (f ? [{ label, sub: f.title, go: () => play(f) }] : []);
  const next = to("NEXT FIGHT ▶", fight), cup = to(now.kind === "bracket" ? "ANOTHER BRACKET" : "TRY A BRACKET", bracket);
  return inARow >= THEN_A_BRACKET ? [...cup, ...next] : [...next, ...cup];
}
