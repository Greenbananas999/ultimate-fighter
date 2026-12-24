/**
 * Real battlefields. There are two halves:
 *  - the survey: what history says about the place, in latitude and longitude. The AI (or a person) writes this.
 *  - the field: the same place turned into the game's own coordinates, with measured hills. server/mapBuild.ts makes it.
 */
import { z } from "zod";
import { FIELD_HALF_DEPTH, FIELD_HALF_WIDTH } from "../sim/balance";
import type { Field } from "../sim/field";

const id = z.string().regex(/^[a-z0-9-]+$/, "id must be lowercase-with-dashes");
const name = z.string().min(1).max(60);
/** [latitude, longitude] in ordinary degrees. */
const spot = z.tuple([z.number().min(-85).max(85), z.number().min(-180).max(180)]);
const course = z.array(spot).min(2).max(80);
const patch = z.object({ name, at: spot, radius: z.number().min(20).max(4000) });

export const WallSchema = z.object({ name, style: z.enum(["stone", "fence", "trench"]), points: z.array(z.tuple([z.number(), z.number()])).min(2) });
export const SkySchema = z.object({ weather: z.enum(["clear", "heat", "rain", "mud", "fog"]), start: z.number().min(0).max(24) });

export const SurveySchema = z.object({
  id,
  name,
  battle: z.string().min(1).max(100),
  date: z.string().min(1).max(60),
  place: z.string().min(1).max(120),
  /** The middle of the ground between the two armies. */
  center: spot,
  /** Compass direction the blue army faces: 0 north, 90 east, 180 south, 270 west. */
  facing: z.number().min(0).max(360),
  /** Real metres from one end of the battlefield to the other, along the front. */
  metres: z.number().min(600).max(14000),
  /** Who stood where. The first is blue. */
  sides: z.tuple([z.object({ army: name, stood: z.string().min(1).max(200) }), z.object({ army: name, stood: z.string().min(1).max(200) })]),
  /** "measured" uses today's real heights. "estimated" when the land has changed too much since (coast moved, hill dug away, city built). */
  landscape: z.enum(["measured", "estimated"]),
  hills: z.array(z.object({ name, at: spot, radius: z.number().min(30).max(5000), /** Metres above the ground around it. */ rise: z.number().min(1).max(600) })).max(12).default([]),
  woods: z.array(patch).max(24).default([]),
  marshes: z.array(patch).max(12).default([]),
  villages: z.array(patch).max(10).default([]),
  rivers: z.array(z.object({ name, width: z.number().min(1).max(1500), course, fords: z.array(spot).max(8).default([]), bridges: z.array(spot).max(6).default([]) })).max(5).default([]),
  /** A lake or the sea along one edge. Walking the course in order, the water is on this hand. */
  shores: z.array(z.object({ name, course, water: z.enum(["left", "right"]) })).max(2).default([]),
  roads: z.array(z.object({ name, course })).max(8).default([]),
  walls: z.array(z.object({ name, style: WallSchema.shape.style, course })).max(12).default([]),
  sky: SkySchema.optional().nullable(),
  confidence: z.enum(["low", "medium", "high"]),
  sources: z.array(z.string().min(1)).min(1, "list at least one source"),
  notes: z.string().min(1, "say what is known, what is guessed and what has changed since"),
});

const num = z.number().finite();
const circle = { name, x: num, z: num, r: num.positive() };
const path = z.array(z.tuple([num, num])).min(2);
const FeatureSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("hill"), ...circle, h: num }),
  z.object({ kind: z.literal("wood"), ...circle }),
  z.object({ kind: z.literal("marsh"), ...circle }),
  z.object({ kind: z.literal("village"), ...circle }),
  z.object({
    kind: z.literal("river"), name, run: z.enum(["across", "along"]), at: num, bend: num, phase: num, width: num.positive(), fords: z.array(num), bridges: z.array(num).optional(), wet: z.union([z.literal(1), z.literal(-1)]).optional(), course: path.optional(),
  }),
]);
export const FieldSchema = z.object({
  name,
  features: z.array(FeatureSchema),
  relief: z
    .object({ step: num.positive(), cols: z.number().int().min(2), rows: z.number().int().min(2), heights: z.array(num) })
    .refine((g) => g.heights.length === g.cols * g.rows, "heights must hold exactly cols x rows numbers")
    .optional(),
  roads: z.array(z.object({ name, points: path })).optional(),
}) satisfies z.ZodType<Field>;

export const BattlefieldSchema = z.object({
  id,
  name,
  /** How many real metres one metre of the game's field stands for. */
  scale: num.positive(),
  /** How tall the hills are in the game compared with real life. */
  heightScale: num.positive(),
  /** What the builder found when it compared the survey with the measured land. */
  checks: z.array(z.string()),
  field: FieldSchema,
  /** Walls and weather. `fieldOf` puts them on the field. */
  walls: z.array(WallSchema).default([]),
  sky: SkySchema.optional(),
  survey: SurveySchema,
});
export type Survey = z.infer<typeof SurveySchema>;
export type Battlefield = z.infer<typeof BattlefieldSchema>;

/** The field a battle is fought on: the ground, with the map's walls and that day's weather. */
export const fieldOf = (m: Battlefield): Field => ({ ...m.field, features: [...m.field.features, ...m.walls.map((w) => ({ kind: "wall" as const, ...w }))], sky: m.sky });

/** Real width of the field in metres for one metre of game field. */
export const scaleOf = (s: Pick<Survey, "metres">) => s.metres / (FIELD_HALF_WIDTH * 2);
/** Real depth, front to back, that goes with a survey's width. */
export const depthOf = (s: Pick<Survey, "metres">) => scaleOf(s) * FIELD_HALF_DEPTH * 2;
