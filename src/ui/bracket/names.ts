/** Makes up team names like "Golden Guns" or "Swamp Crusaders": two words, picked at random from those that go with the men in the team. */
import type { Squad } from "../../data/roster";
import type { Warrior } from "../../data/schemas";
import { WARRIOR_GROUPINGS } from "../grouping";
import { ANY_WORDS, ARMOR_WORDS, WARRIOR_WORDS, WEAPON_WORDS } from "./nameWords";

export const LONGEST_NAME = 28;
/** How often a word about the warriors themselves is tried first, before one about weapons or armor, or any word at all. */
const OWN = 0.7, GENERAL = 0.8;

type Words = [firsts: string[], seconds: string[]];
const NONE: Words = [[], []];
const split = (text: string | undefined): Words => (text ? (text.split("|").map((part) => part.split(",").map((w) => w.trim()).filter(Boolean)) as Words) : NONE);
const groupOf = (label: string, w: Warrior) => WARRIOR_GROUPINGS.find((g) => g.label === label)?.of(w) ?? "";
const shuffled = <T>(list: T[]): T[] => list.map((x) => ({ x, k: Math.random() })).sort((a, b) => a.k - b.k).map(({ x }) => x);
/** "Ravens", "Raven" and "raven" are the same word here. Little words don't count. */
const roots = (name: string) => name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3).map((w) => w.replace(/s$/, ""));
const plain = (name: string) => name.trim().toLowerCase();

/** The words to try, in random order, but with the ones that fit best mostly first. A man who is there three times has three times the say. */
function wordsFor(men: Warrior[], which: 0 | 1): string[] {
  const own = shuffled(men).flatMap((w) => shuffled(split(WARRIOR_WORDS[w.id])[which]));
  const general = shuffled(men.flatMap((w) => [...split(WEAPON_WORDS[groupOf("FIGHTING STYLE", w)])[which], ...split(ARMOR_WORDS[groupOf("ARMOR", w)])[which]]));
  const any = shuffled(split(ANY_WORDS)[which]), piles = Math.random() < OWN ? [own, general, any] : Math.random() < GENERAL ? [general, own, any] : [any, own, general];
  return [...new Set(piles.flat())];
}

/** A name for these men that no other team has. If it can, it shares no word with the others either, so that nobody mixes them up. */
export function makeName(men: Warrior[], others: string[]): string {
  const taken = new Set(others.map(plain)), heard = new Set(others.flatMap(roots)), firsts = wordsFor(men, 0), seconds = wordsFor(men, 1);
  for (const strict of [true, false])
    for (const b of seconds)
      for (const a of firsts) {
        const name = `${a} ${b}`, words = roots(name);
        if (name.length > LONGEST_NAME || new Set(words.map((w) => w.slice(0, 5))).size < words.length || taken.has(plain(name))) continue;
        if (!strict || !words.some((w) => heard.has(w))) return name;
      }
  // (More teams than there are names for: can't happen with 16.)
  return `Team ${others.length + 1}`;
}

/** What a team is called if nobody names it. A man on his own goes by what he is ("Samurai", and the next one "Samurai 2"), a team by a made-up name. */
export function usualName(men: Warrior[], others: string[]): string {
  if (men.length !== 1) return makeName(men, others);
  const taken = new Set(others.map(plain)), [{ name }] = men;
  for (let n = 1; ; n++) if (!taken.has(plain(n > 1 ? `${name} ${n}` : name))) return n > 1 ? `${name} ${n}` : name;
}

/** Gives a name to every team that has none, or the same one as a team before it. */
export function nameAll(teams: Squad[]) {
  teams.forEach((s, i) => {
    if (s.men.length && (!s.name.trim() || teams.slice(0, i).some((o) => plain(o.name) === plain(s.name)))) s.name = usualName(s.men, teams.filter((o) => o !== s).map((o) => o.name));
  });
}
