/**
 * One entry of the battle log: what the page sends to the local server when a fight (or a batch of them) is done.
 * server/battleLog.ts keeps the entries in a database file; docs/battle-log.md says what every number means.
 */
import { z } from "zod";

const side = z.union([z.literal(0), z.literal(1)]);
const both = <T extends z.ZodType>(x: T) => z.tuple([x, x]);
const num = z.number();
/** Names a fighter's exact numbers, see `Numbers` in entries.ts. */
const key = z.string().max(40);

export const MODES = ["duel", "squad", "bracket", "battle", "firefight", "front", "front-firefight", "history"] as const;
/** odds = a batch fought on paper; watched = one fight shown on screen; seeding = a bracket ranking its teams; dice = a bracket match settled by the dice. */
export const KINDS = ["odds", "watched", "seeding", "dice"] as const;

const SideSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Its size and heavy weapons, or which army of a general it is. */
  kind: z.string().optional(),
  /** Who made its plan ("ai", "standing" or "history"), and what he called it. */
  planner: z.string().optional(),
  plan: z.string().optional(),
  numbers: key.optional(),
});
/** One man, regiment, squad or division. Everything after `men` is added up over all the runs. */
const FighterSchema = z.object({
  side, slot: num.int(), unit: z.string(), name: z.string(), type: z.string().optional(), numbers: key.optional(), men: num,
  lost: num.optional(), dead: num.optional(), kills: num.optional(), damage: num.optional(), broke: num.optional(), hpLeft: num.optional(),
});
/** `slot` is the man who used it, or -1 = the whole side. Added up over all the runs. */
const WeaponSchema = z.object({ side, slot: num.int(), weapon: z.string(), attacks: num, hits: num, damage: num, kills: num });
const RunSchema = z.object({ seed: num, winner: side.nullable(), seconds: num, ending: z.string().optional(), ground: z.string().optional(), weather: z.string().optional(), hour: num.optional(), lost: both(num), dead: both(num) });

export const FightSchema = z.object({
  mode: z.enum(MODES), kind: z.enum(KINDS),
  /** False if something besides the two sides' own numbers had a hand in it, such as a bracket's dice. Leave those out when balancing. */
  fair: z.boolean(),
  sides: both(SideSchema),
  runs: num.int().positive(), wins: both(num.int()), draws: num.int(),
  /** Average length. */
  seconds: num,
  seed: num.optional(),
  /** The map or the kind of ground. */
  place: z.string().optional(), terrain: z.string().optional(), weather: z.string().optional(), distance: num.optional(),
  /** Anything else worth keeping. */
  more: z.record(z.string(), z.unknown()).optional(),
  fighters: z.array(FighterSchema).default([]), weapons: z.array(WeaponSchema).default([]),
  /** Every battle by itself. Only for armies and firefights. */
  each: z.array(RunSchema).default([]),
});
export const EntrySchema = z.object({
  /** The full numbers of everybody who took part, by key. Each is stored only once. */
  numbers: z.record(key, z.object({ id: z.string(), data: z.unknown() })),
  fights: z.array(FightSchema).min(1).max(200),
});
export type Entry = z.input<typeof EntrySchema>;
export type FightEntry = z.input<typeof FightSchema>;
