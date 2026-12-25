/** What the player picked for each side of a firefight, and the unit that comes out of it. */
import { justOnePlatoon, withSupport, type Company, type Support } from "../../data/companies";
import type { Modern } from "../../data/companyLoader";
import type { Holder } from "../../sim/modern/orders";

export type Size = "battalion" | "company" | "platoon";
export interface Force { nation: string; branch: string; size: Size; support: Support; dugIn: boolean }
export interface FirePick { sides: [Force | null, Force | null] }

export const SIZES: [Size, string][] = [["battalion", "BATTALION"], ["company", "COMPANY"], ["platoon", "PLATOON"]];
/** Name and a few more words for each amount of heavy weapons. */
export const HELP: [Support, string, string][] = [["none", "NONE", ""], ["mortars", "MORTARS", ""], ["tanks", "ALL", "guns, tanks"]];

const listOf = (m: Modern, size: Size) => (size === "battalion" ? m.battalions : m.companies);
const base = (m: Modern, f: Pick<Force, "nation" | "branch" | "size">) => listOf(m, f.size).find((c) => c.nation === f.nation && c.branch === f.branch);
export const nationsOf = (m: Modern) => [...new Set([...m.companies, ...m.battalions].map((c) => c.nation))];
/** Kinds of troops a nation has, those on foot first. */
export function branchesOf(m: Modern, nation: string): string[] {
  const all = [...m.companies, ...m.battalions].filter((c) => c.nation === nation);
  return [...new Set(all.sort((p, q) => Number(rides(p)) - Number(rides(q))).map((c) => c.branch))];
}
const rides = (c: Company) => c.units.filter((u) => u.kind === "carrier").length > c.units.length / 4;
/** Sizes there are files for. */
export const sizesOf = (m: Modern, nation: string, branch: string): Size[] => SIZES.map(([s]) => s).filter((size) => base(m, { nation, branch, size }));

/** The unit as it will take the field. */
export function muster(m: Modern, f: Force): Company {
  const helped = withSupport(base(m, f)!, f.support);
  return f.size === "platoon" ? justOnePlatoon(helped) : helped;
}
/** Both sides, once both are chosen. */
export const sides = (m: Modern, p: FirePick): [Company, Company] | null => (p.sides[0] && p.sides[1] ? [muster(m, p.sides[0]), muster(m, p.sides[1])] : null);
export const holderOf = (p: FirePick): Holder => (p.sides[0]?.dugIn ? 0 : p.sides[1]?.dugIn ? 1 : "nobody");
/** Is there a battalion in it? Then it needs the big field. */
export const isBig = (p: FirePick) => p.sides.some((f) => f?.size === "battalion");

/** A nation's usual unit, as big as the other side's if there is one. */
export function newForce(m: Modern, nation: string, like?: Force | null): Force {
  const branch = branchesOf(m, nation)[0], sizes = sizesOf(m, nation, branch);
  return { nation, branch, size: like && sizes.includes(like.size) ? like.size : sizes[0], support: "tanks", dugIn: false };
}
/** To start with: the first two nations against each other. */
export function firstPick(m: Modern): FirePick {
  const [a, b] = nationsOf(m);
  return { sides: [newForce(m, a), newForce(m, b ?? a)] };
}
