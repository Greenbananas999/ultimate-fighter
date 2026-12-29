/** Turns the results of each mode into entries for the battle log. Nothing here changes a fight or knows about the page. */
import { strength, type Company } from "../data/companies";
import type { Front } from "../data/fronts";
import type { HistoricalBattle } from "../data/history";
import type { Army, Warrior } from "../data/schemas";
import type { BatchSummary } from "../sim/batch";
import type { BattleResult } from "../sim/battle";
import { inALine as battleLine, type BattleOdds } from "../sim/battleBatch";
import type { DuelResult } from "../sim/duel";
import type { PairScore } from "../sim/bracket/seeding";
import type { Field } from "../sim/field";
import type { Verdict } from "../sim/front/result";
import type { State } from "../sim/front/state";
import type { Report } from "../sim/lab";
import { inALine as fireLine, type FireOdds, type FireResult, type SquadInfo } from "../sim/modern/firefight";
import type { FireField } from "../sim/modern/ground";
import type { Holder } from "../sim/modern/orders";
import type { DuelSliders } from "../sim/sliders";
import type { SquadSummary } from "../sim/squad/batch";
import type { SquadResult } from "../sim/squad/types";
import type { Arms, UnitSum } from "../sim/tally";
import type { Entry, FightEntry } from "./schema";

type Side = 0 | 1;
type Pair<T> = readonly [T, T];
type Fighter = NonNullable<FightEntry["fighters"]>[number];
type Mode = FightEntry["mode"];
const SIDES = [0, 1] as const;
const winsOf = (winner: Side | null): Pick<FightEntry, "runs" | "wins" | "draws"> => ({ runs: 1, wins: [Number(winner === 0), Number(winner === 1)], draws: Number(winner === null) });

// ── Everybody's numbers ─────────────────────────────────────────────────

/** Words and looks don't decide fights, so they are left out. */
const WORDS = new Set(["look", "notes", "sources", "blurb", "history", "confidence", "addedBy", "record", "basis", "style", "lessons", "kin", "campaign"]);
/** Collects the numbers a fighter had on the day, so that later changes to his file don't muddle the data. The key is made from the numbers themselves. */
class Numbers {
  readonly all: Entry["numbers"] = {};
  private readonly seen = new Map<unknown, string>();
  add(id: string, data: object): string {
    const known = this.seen.get(data);
    if (known) return known;
    const text = JSON.stringify(data, (k, v: unknown) => (WORDS.has(k) ? undefined : v)), key = `${id.slice(0, 26)}:${hash(text)}`;
    this.all[key] = { id, data: JSON.parse(text) as unknown };
    this.seen.set(data, key);
    return key;
  }
  /** (The screens add the campaign to a general's name when he fights himself, so his name doesn't count.) */
  army = (a: Army) => this.add(a.id, { ...a, general: { ...a.general, name: undefined, training: undefined, signature: a.general.style?.signature, stand: a.general.style?.stand } });
}
/** A short fingerprint of a text (FNV-1a, twice over). */
function hash(text: string): string {
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 13);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const weaponsOf = (arms: Arms, side: Side, slot: number) => Object.entries(arms).map(([weapon, use]) => ({ side, slot, weapon, ...use }));

// ── Duels, squad duels and brackets ─────────────────────────────────────

const conditions = (s: DuelSliders, place?: string) => ({ place, terrain: s.terrain, weather: s.weather, distance: s.distance, more: { randomness: s.randomness, xFactorWeight: s.xFactorWeight } });

export function duelEntry(a: Warrior, b: Warrior, sliders: DuelSliders, s: BatchSummary, place?: string): Entry {
  const n = new Numbers(), men = [a, b];
  return { fights: [{
    mode: "duel", kind: "odds", fair: true, ...conditions(sliders, place), seed: s.baseSeed, runs: s.runs, wins: s.wins, draws: s.draws, seconds: s.avgDuration,
    sides: [{ id: a.id, name: a.name }, { id: b.id, name: b.name }],
    fighters: SIDES.map((side): Fighter => {
      const foe = side ? 0 : 1, fell = s.wins[foe];
      return { side, slot: 0, unit: men[side].id, name: men[side].name, numbers: n.add(men[side].id, men[side]), men: 1, lost: fell, dead: fell, kills: s.wins[side], damage: Object.values(s.arms[side]).reduce((x, u) => x + u.damage, 0), hpLeft: s.hpLeft[side] };
    }),
    weapons: SIDES.flatMap((side) => weaponsOf(s.arms[side], side, 0)),
  }], numbers: n.all };
}

/** Who is in a team, whatever order they were picked in: "samurai*3,shinobi". */
export function teamId(team: Warrior[]): string {
  const ids = [...new Set(team.map((w) => w.id))].sort();
  return ids.map((id) => [id, team.filter((w) => w.id === id).length] as const).map(([id, k]) => (k > 1 ? `${id}*${k}` : id)).join(",");
}
type Teams = Pair<Warrior[]>;
const teamSides = (teams: Teams, names?: Pair<string>): FightEntry["sides"] => [{ id: teamId(teams[0]), name: names?.[0] ?? teamId(teams[0]) }, { id: teamId(teams[1]), name: names?.[1] ?? teamId(teams[1]) }];
/** Every man of both teams, with which side and place he has. */
const roll = (teams: Teams) => SIDES.flatMap((side) => teams[side].map((w, slot) => ({ side, slot, w })));

export function squadEntry(mode: "squad" | "bracket", teams: Teams, sliders: DuelSliders, s: SquadSummary, seed: number, place?: string, names?: Pair<string>): Entry {
  const n = new Numbers(), all = roll(teams);
  return { fights: [{
    mode, kind: "odds", fair: true, ...conditions(sliders, place), seed, runs: s.runs, wins: s.wins, draws: s.draws, seconds: s.avgDuration, sides: teamSides(teams, names),
    fighters: all.map(({ side, slot, w }, i): Fighter => {
      const m = s.men[i], fell = Math.round((1 - m.survived) * s.runs);
      return { side, slot, unit: w.id, name: w.name, numbers: n.add(w.id, w), men: 1, lost: fell, dead: fell, kills: Math.round(m.kills * s.runs), damage: m.damage * s.runs };
    }),
    weapons: all.flatMap(({ side, slot }, i) => weaponsOf(s.arms[i], side, slot)),
  }], numbers: n.all };
}

/** A bracket ranking its teams: only who beat whom. */
export function seedingEntry(teams: Warrior[][], names: string[], sliders: DuelSliders, scores: PairScore[]): Entry {
  const n = new Numbers();
  return { fights: scores.map((p) => {
    const two: Teams = [teams[p.a], teams[p.b]];
    return { mode: "bracket", kind: "seeding", fair: true, ...conditions(sliders), runs: p.runs, wins: p.wins, draws: p.draws, seconds: p.seconds, sides: teamSides(two, [names[p.a], names[p.b]]), fighters: roll(two).map(({ side, slot, w }): Fighter => ({ side, slot, unit: w.id, name: w.name, numbers: n.add(w.id, w), men: 1 })) };
  }), numbers: n.all };
}

/** The bracket match people saw. The dice chose the winner, so it says nothing about who is stronger. */
export function diceEntry(teams: Teams, sliders: DuelSliders, r: SquadResult | DuelResult, dice: { chance: number; roll: number; match: number; size: number }, place: string, names: Pair<string>): Entry {
  const n = new Numbers(), at = conditions(sliders, place);
  const did = (side: Side, i: number) => {
    if ("tally" in r) return r.tally[i];
    return { state: r.hpLeft[side] > 0 ? "fighting" : "down", kills: Number(r.winner === side), damage: Object.values(r.arms[side]).reduce((x, u) => x + u.damage, 0), hp: r.hpLeft[side] };
  };
  return { fights: [{
    mode: "bracket", kind: "dice", fair: false, ...at, more: { ...at.more, ...dice }, seed: r.seed, ...winsOf(r.winner), seconds: r.duration, sides: teamSides(teams, names),
    fighters: roll(teams).map(({ side, slot, w }, i): Fighter => {
      const t = did(side, i), fell = Number(t.state === "down");
      return { side, slot, unit: w.id, name: w.name, numbers: n.add(w.id, w), men: 1, lost: fell, dead: fell, kills: t.kills, damage: t.damage, hpLeft: t.hp };
    }),
    weapons: roll(teams).flatMap(({ side, slot }, i) => weaponsOf(r.arms[i], side, slot)),
  }], numbers: n.all };
}

// ── Armies ──────────────────────────────────────────────────────────────

const armySide = (n: Numbers, a: Army): FightEntry["sides"][0] => ({ id: a.id, name: a.name, kind: a.campaign, numbers: n.army(a) });
const regiments = (armies: Pair<Army>, units: UnitSum[]) => SIDES.flatMap((side) => armies[side].regiments.map((r, slot): Fighter => ({ side, slot, unit: `${armies[side].id}/${r.name}`, name: r.name, type: r.type, men: r.count, ...units[slot + (side ? armies[0].regiments.length : 0)] })));

export function battleOddsEntry(armies: Pair<Army>, o: BattleOdds, place: string, seed: number): Entry {
  const n = new Numbers(), side = (s: Side) => ({ ...armySide(n, armies[s]), planner: "standing" });
  return { fights: [{ mode: "battle", kind: "odds", fair: true, place, seed, runs: o.runs, wins: o.wins, draws: o.draws, seconds: o.avgDuration, sides: [side(0), side(1)], fighters: regiments(armies, o.units), each: o.each }], numbers: n.all };
}

type Planned = Pair<{ plan: { name: string }; from: string }>;
export function battleEntry(armies: Pair<Army>, r: BattleResult, field: Field, plans: Planned, history?: HistoricalBattle): Entry {
  const n = new Numbers(), side = (s: Side) => ({ ...armySide(n, armies[s]), planner: plans[s].from, plan: plans[s].plan.name });
  return { fights: [{
    mode: history ? "history" : "battle", kind: "watched", fair: true, place: history?.id ?? field.name, weather: field.sky?.weather, seed: r.seed, ...winsOf(r.winner), seconds: r.duration, sides: [side(0), side(1)],
    more: { left: r.left, rallied: r.rallied, routed: r.routed, looted: r.looted, generalFell: r.generalFell, heat: r.heat }, fighters: regiments(armies, r.units), each: [battleLine(r, field)],
  }], numbers: n.all };
}
/** History Lab: one real battle fought a number of times, once for each way of planning it. */
export function historyEntry(b: HistoricalBattle, reports: { planner: string; report: Report }[]): Entry {
  const n = new Numbers();
  return { fights: reports.map(({ planner, report: r }) => ({
    mode: "history", kind: "odds", fair: true, place: b.id, weather: b.field.sky?.weather, runs: r.runs, wins: r.wins, draws: r.draws, seconds: r.minutes * 60, sides: [{ ...armySide(n, b.armies[0]), planner }, { ...armySide(n, b.armies[1]), planner }],
    more: { mark: r.mark, lossShares: r.losses, facts: r.facts, reallyWon: b.record.winner },
  })), numbers: n.all };
}

// ── Firefights and the Front ────────────────────────────────────────────

const fireSide = (n: Numbers, c: Company, kind: string): FightEntry["sides"][0] => ({ id: c.id, name: c.name, kind, numbers: n.add(c.id, c) });
const squadsOf = (cs: Pair<Company>, squads: Pick<SquadInfo, "side" | "name" | "kind" | "start">[], units: UnitSum[]) => {
  const next = [0, 0];
  return squads.map((s, i): Fighter => ({ side: s.side, slot: next[s.side]++, unit: `${cs[s.side].id}/${s.name}`, name: s.name, type: s.kind, men: s.start, ...units[i] }));
};
/** (The sim lines the squads up in the order of the company's file, blue first.) */
const lineUp = (cs: Pair<Company>) => SIDES.flatMap((side) => cs[side].units.map((u) => ({ side, name: u.name, kind: u.kind, start: cs[side].squads[u.squad].reduce((k, m) => k + m.count, 0) })));

export function fireOddsEntry(cs: Pair<Company>, kinds: Pair<string>, holder: Holder, o: FireOdds, place: string, seed: number): Entry {
  const n = new Numbers(), side = (s: Side) => ({ ...fireSide(n, cs[s], kinds[s]), planner: "standing" });
  return { fights: [{
    mode: "firefight", kind: "odds", fair: true, place, seed, runs: o.runs, wins: o.wins, draws: o.draws, seconds: o.minutes * 60, sides: [side(0), side(1)], more: { holder, men: cs.map(strength) },
    fighters: squadsOf(cs, lineUp(cs), o.units), weapons: SIDES.flatMap((s) => weaponsOf(o.arms[s], s, -1)), each: o.each,
  }], numbers: n.all };
}
export function fireEntry(mode: Extract<Mode, "firefight" | "front-firefight">, cs: Pair<Company>, kinds: Pair<string>, holder: Holder, r: FireResult, field: FireField, plans: Pair<{ plan: { name: string }; ai: boolean }>): Entry {
  const n = new Numbers(), side = (s: Side) => ({ ...fireSide(n, cs[s], kinds[s]), planner: plans[s].ai ? "ai" : "standing", plan: plans[s].plan.name });
  return { fights: [{
    mode, kind: "watched", fair: true, place: field.kind ?? "bocage", seed: r.seed, ...winsOf(r.winner), seconds: r.duration, sides: [side(0), side(1)], more: { holder, men: r.starting, wounded: r.wounded, captured: r.captured },
    fighters: squadsOf(cs, r.squads, r.units), weapons: SIDES.flatMap((s) => weaponsOf(r.arms[s], s, -1)), each: [fireLine(r, field)],
  }], numbers: n.all };
}

/** A whole battle of the Front. `watched` = how many of its clashes were fought out as Firefights, `ai` = how many rounds each AI general planned himself. */
export function frontEntry(f: Front, s: State, v: Verdict, more: { watched: number; ai: Pair<number>; rounds: number }): Entry {
  const side = (k: Side) => ({ id: `${f.id}/${f.sides[k].adjective}`, name: f.sides[k].commander.name, planner: more.ai[k] ? "ai" : "standing" });
  const next = [0, 0];
  return { fights: [{
    mode: "front", kind: "watched", fair: true, place: f.id, ...winsOf(v.winner), seconds: s.hour * 3600, sides: [side(0), side(1)],
    more: { ...more, points: v.points, of: v.of, lost: v.lost, captured: v.captured, wrecked: v.wrecked, places: v.places.map(({ id, holder, really }) => ({ id, holder, really })) },
    fighters: s.units.map((u): Fighter => ({ side: u.side, slot: next[u.side]++, unit: `${f.id}/${u.id}`, name: u.name, type: u.kind, men: u.men0, lost: u.men0 - u.men, broke: Number(u.status === "broken" || u.status === "gone") })),
  }], numbers: {} };
}
