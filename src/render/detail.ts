/** The Detail setting of the duel replays: are the men drawn in full, or each as one plain coloured piece, which a slow computer draws much faster? */
export type Detail = "auto" | "full" | "plain";

const KEY = "clash-detail";
/** `slowAt`: with "auto", the fewest men in a fight that this computer could not draw in full fast enough. */
type Kept = { choice: Detail; slowAt?: number };
let kept: Kept | null = null;

function read(): Kept {
  if (kept) return kept;
  try {
    const was = JSON.parse(localStorage.getItem(KEY) ?? "null") as Kept | null;
    kept = was && ["auto", "full", "plain"].includes(was.choice) ? was : { choice: "auto" };
  } catch {
    kept = { choice: "auto" };
  }
  return kept;
}

function keep(now: Kept) {
  kept = now;
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    // (Nowhere to keep it: it lasts until the page is closed.)
  }
}

export const getDetail = (): Detail => read().choice;

/** Choosing anew also forgets what "auto" had found out, so that it looks again. */
export const setDetail = (choice: Detail) => keep({ choice });

/** Are the men of a fight with this many in it drawn plainly? All of them, all the time: a man who changes his look in the middle of a fight is worse than a plain one. */
export function plainFor(men: number): boolean {
  const { choice, slowAt } = read();
  return choice === "plain" || (choice === "auto" && slowAt !== undefined && men >= slowAt);
}

/** "Auto" has seen that a fight with this many men is too much in full. From now on, and in later fights as big or bigger, they are plain. */
export function tooSlowInFull(men: number) {
  const { choice, slowAt } = read();
  if (choice === "auto" && !(slowAt !== undefined && slowAt <= men)) keep({ choice, slowAt: men });
}
