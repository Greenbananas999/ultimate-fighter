/** The shape of a knockout bracket: who meets whom, and who sits out the first round. */
export const SIZES = [8, 12, 16] as const;
export type Size = (typeof SIZES)[number];

/** One side of a match: a team by its number in the draw (0 = first seed), or the winner of an earlier match. */
export type Entry = { seed: number } | { match: number };
export interface Match { round: number; sides: [Entry, Entry] }

/** Seeds from top to bottom, so that the best two can only meet in the final, the best four in the semi-finals and so on. */
function lines(n: number): number[] {
  if (n === 1) return [0];
  return lines(n / 2).flatMap((s) => [s, n - 1 - s]);
}

/** All matches, round by round and from top to bottom. With 12 teams the first four seeds wait for the second round. */
export function matchesFor(size: Size): Match[] {
  const matches: Match[] = [], full = size === 8 ? 8 : 16;
  let row: Entry[] = lines(full).map((seed) => ({ seed }));
  for (let round = 0; row.length > 1; round++) {
    const next: Entry[] = [];
    for (let i = 0; i < row.length; i += 2) {
      const [a, b] = [row[i], row[i + 1]];
      // (Nobody there to play: straight on to the next round.)
      if ("seed" in b && b.seed >= size) next.push(a);
      else if ("seed" in a && a.seed >= size) next.push(b);
      else next.push({ match: matches.push({ round, sides: [a, b] }) - 1 });
    }
    row = next;
  }
  return matches;
}

/** The seeds in the order they stand on the page, top to bottom. */
export const topToBottom = (size: Size): number[] => lines(size === 8 ? 8 : 16).filter((s) => s < size);

const LAST = ["FINAL", "SEMI-FINALS", "QUARTER-FINALS"];
export const roundName = (round: number, matches: Match[]): string => LAST[matches[matches.length - 1].round - round] ?? "FIRST ROUND";
