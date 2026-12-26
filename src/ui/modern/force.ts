/** What the player picked for each side of a firefight, and the unit that comes out of it. */
import { justOnePlatoon, WARS, withSupport, type Company, type GroundKind, type Support, type War } from "../../data/companies";
import type { Modern } from "../../data/companyLoader";
import type { Holder } from "../../sim/modern/orders";
import { randomPair } from "../random";

export type Size = "battalion" | "company" | "platoon";
export interface Force { war: War; nation: string; branch: string; size: Size; support: Support; dugIn: boolean }
export interface FirePick { sides: [Force | null, Force | null]; ground: GroundKind | "auto" }

export const SIZES: [Size, string][] = [["battalion", "BATTALION"], ["company", "COMPANY"], ["platoon", "PLATOON"]];
/** Name and a few more words for each amount of heavy weapons. */
export const HELP: [Support, string, string][] = [["none", "NONE", ""], ["mortars", "MORTARS", ""], ["tanks", "ALL", "guns, tanks"]];

const listOf = (m: Modern, size: Size) => (size === "battalion" ? m.battalions : m.companies);
const base = (m: Modern, f: Pick<Force, "war" | "nation" | "branch" | "size">) => listOf(m, f.size).find((c) => c.war === f.war && c.nation === f.nation && c.branch === f.branch);
export const warsOf = (m: Modern): War[] => WARS.filter((w) => m.companies.some((c) => c.war === w));
/** Armies with a part in this war, the two best-known opponents first. */
const FIRST = ["United States", "Germany", "Soviet Union", "North Vietnam", "China"];
export const nationsOf = (m: Modern, war: War) => [...new Set([...m.companies, ...m.battalions].filter((c) => c.war === war).map((c) => c.nation))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
const rank = (nation: string) => (FIRST.includes(nation) ? FIRST.indexOf(nation) : FIRST.length);
/** Kinds of troops a nation has, those on foot first. */
export function branchesOf(m: Modern, war: War, nation: string): string[] {
  const all = [...m.companies, ...m.battalions].filter((c) => c.war === war && c.nation === nation);
  return [...new Set(all.sort((p, q) => Number(rides(p)) - Number(rides(q))).map((c) => c.branch))];
}
const rides = (c: Company) => c.units.filter((u) => u.kind === "carrier").length > c.units.length / 4;
/** Sizes there are files for. */
export const sizesOf = (m: Modern, war: War, nation: string, branch: string): Size[] => SIZES.map(([s]) => s).filter((size) => base(m, { war, nation, branch, size }));

/** The unit as it will take the field. */
export function muster(m: Modern, f: Force): Company {
  const helped = withSupport(base(m, f)!, f.support);
  return f.size === "platoon" ? justOnePlatoon(helped) : helped;
}
/** Both sides, once both are chosen. */
export const sides = (m: Modern, p: FirePick): [Company, Company] | null => (p.sides[0] && p.sides[1] ? [muster(m, p.sides[0]), muster(m, p.sides[1])] : null);
/** Its size and heavy weapons in a few words, for the battle log. */
export const kindsOf = (p: FirePick) => p.sides.map((f) => `${f!.size}, ${f!.support}`) as [string, string];
export const holderOf = (p: FirePick): Holder => (p.sides[0]?.dugIn ? 0 : p.sides[1]?.dugIn ? 1 : "nobody");
/** Is there a battalion in it? Then it needs the big field. */
export const isBig = (p: FirePick) => p.sides.some((f) => f?.size === "battalion");

/** A nation's usual unit, as big as the other side's if there is one. */
export function newForce(m: Modern, war: War, nation: string, like?: Force | null): Force {
  const branch = branchesOf(m, war, nation)[0], sizes = sizesOf(m, war, nation, branch);
  return { war, nation, branch, size: like && sizes.includes(like.size) ? like.size : sizes[0], support: "tanks", dugIn: false };
}
/** The two main opponents of a war, both in the biggest size that both have. Fighters without battalions start in their hiding places. */
export function opponents(m: Modern, war: War): FirePick["sides"] {
  const [a, b = a] = nationsOf(m, war), first = newForce(m, war, a), second = newForce(m, war, b, first);
  return second.size === first.size ? [first, second] : [newForce(m, war, a, second), { ...second, dugIn: true }];
}
/** Two different units of this size from any war, with all their heavy weapons and both attacking. */
export function randomSides(m: Modern, size: Size, now: FirePick["sides"]): FirePick["sides"] {
  const units = listOf(m, size), was = now[0] && now[0].size === size ? base(m, now[0]) : null;
  const pair = randomPair(units, undefined, was);
  if (!pair) return now;
  const [a, b] = pair.map(({ war, nation, branch }): Force => ({ war, nation, branch, size, support: "tanks", dugIn: false }));
  return [a, b];
}
/** To start with: Normandy. */
export function firstPick(m: Modern): FirePick {
  const wars = warsOf(m);
  return { sides: opponents(m, wars.includes("World War II") ? "World War II" : wars[0]), ground: "auto" };
}
