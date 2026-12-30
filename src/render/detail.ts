/** The Detail setting of the duel replays: are the men drawn in full, or each as one plain coloured piece, which a slow computer draws much faster? */
export type Detail = "auto" | "full" | "plain";

const KEY = "clash-detail";
/**
 * `slowFrom`: with "auto", the fewest men in a fight that this computer could not draw in full fast enough. (It was called slowAt
 * before the men shared their pictures, see squad/sheet.ts. That made full detail much cheaper, so what was found out then no longer counts.)
 */
type Kept = { choice: Detail; slowFrom?: number };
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
  const { choice, slowFrom } = read();
  return choice === "plain" || (choice === "auto" && slowFrom !== undefined && men >= slowFrom);
}

/** "Auto" has seen that a fight with this many men is too much in full. From now on, and in later fights as big or bigger, they are plain. */
export function tooSlowInFull(men: number) {
  const { choice, slowFrom } = read();
  if (choice === "auto" && !(slowFrom !== undefined && slowFrom <= men)) keep({ choice, slowFrom: men });
}
