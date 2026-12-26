/**
 * The battle log: a small SQL database (one file) on this computer with the results of every fight, for balancing.
 * It uses the SQLite that is built into Node, so there is nothing to install or to run. docs/battle-log.md explains the tables.
 * The file is in the user's home folder and not in the project, so that OneDrive doesn't upload it after every fight
 * and a fresh copy of the project doesn't lose it.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { EntrySchema } from "../src/log/schema";

export const logFile = () => process.env.BATTLE_LOG || join(homedir(), ".clash-of-ages", "battles.db");

const TABLES = `
CREATE TABLE IF NOT EXISTS fights (
  id INTEGER PRIMARY KEY, at TEXT NOT NULL, rules TEXT NOT NULL, mode TEXT NOT NULL, kind TEXT NOT NULL, fair INTEGER NOT NULL,
  a TEXT NOT NULL, b TEXT NOT NULL, a_name TEXT, b_name TEXT, a_kind TEXT, b_kind TEXT, a_planner TEXT, b_planner TEXT, a_plan TEXT, b_plan TEXT, a_numbers TEXT, b_numbers TEXT,
  runs INTEGER NOT NULL, a_wins INTEGER NOT NULL, b_wins INTEGER NOT NULL, draws INTEGER NOT NULL, seconds REAL, seed INTEGER,
  place TEXT, terrain TEXT, weather TEXT, distance REAL, more TEXT);
CREATE TABLE IF NOT EXISTS fighters (
  fight INTEGER NOT NULL REFERENCES fights(id), side INTEGER NOT NULL, slot INTEGER NOT NULL, unit TEXT NOT NULL, name TEXT, type TEXT, numbers TEXT, men REAL,
  lost REAL, dead REAL, kills REAL, damage REAL, broke REAL, hp_left REAL, PRIMARY KEY (fight, side, slot)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS weapons (
  fight INTEGER NOT NULL REFERENCES fights(id), side INTEGER NOT NULL, slot INTEGER NOT NULL, weapon TEXT NOT NULL,
  attacks INTEGER, hits INTEGER, damage REAL, kills INTEGER, PRIMARY KEY (fight, side, slot, weapon)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS runs (
  fight INTEGER NOT NULL REFERENCES fights(id), n INTEGER NOT NULL, seed INTEGER, winner INTEGER, seconds REAL, ending TEXT, ground TEXT, weather TEXT, hour REAL,
  a_lost REAL, b_lost REAL, a_dead REAL, b_dead REAL, PRIMARY KEY (fight, n)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS numbers (key TEXT PRIMARY KEY, id TEXT NOT NULL, first_seen TEXT NOT NULL, data TEXT NOT NULL) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS fights_mode ON fights(mode, at);
PRAGMA user_version = 1;`;

/** Open the log. (Older versions of Node don't have SQLite; that is an error with a clear message.) */
export async function openLog(file = logFile()): Promise<DatabaseSync> {
  const sqlite = await quietly(() => import("node:sqlite")).catch(() => {
    throw new Error(`The battle log needs Node 22.13 or newer (this is ${process.version}). Everything else works without it.`);
  });
  // (Only this one folder: asked to make several, Node can hang for ever on a place that doesn't exist.)
  if (!existsSync(dirname(file))) mkdirSync(dirname(file));
  const db = new sqlite.DatabaseSync(file);
  // WAL: a fight is written in one quick go, and the report can read meanwhile.
  db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 2000;");
  db.exec(TABLES);
  return db;
}
/** Node says on the terminal that its SQLite is experimental. That would only worry people. */
async function quietly<T>(load: () => Promise<T>): Promise<T> {
  const say = process.emitWarning;
  process.emitWarning = () => undefined;
  try {
    return await load();
  } finally {
    process.emitWarning = say;
  }
}

/** A fingerprint of the rules (everything in src/sim, comments and spaces aside), so that fights from before and after a balance change can be told apart. */
export function rulesNow(root: string): string {
  const h = createHash("sha1"), dir = join(root, "src", "sim");
  for (const f of readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((x) => x.endsWith(".ts")).sort())
    h.update(readFileSync(join(dir, f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*|\s+/g, ""));
  return h.digest("hex").slice(0, 10);
}

const round = (x: number | null | undefined) => (x == null ? null : Math.round(x * 100) / 100);
function insert(db: DatabaseSync, table: string, row: Record<string, SQLInputValue | undefined>) {
  const names = Object.keys(row);
  return db.prepare(`INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`).run(...names.map((k) => row[k] ?? null));
}

/** Write one entry, or nothing at all if something is wrong with it. */
export function write(db: DatabaseSync, body: unknown, rules: string): number {
  const { numbers, fights } = EntrySchema.parse(body), at = new Date().toISOString();
  db.exec("BEGIN IMMEDIATE");
  try {
    const know = db.prepare("INSERT OR IGNORE INTO numbers (key, id, first_seen, data) VALUES (?, ?, ?, ?)");
    for (const [key, x] of Object.entries(numbers)) know.run(key, x.id, at, JSON.stringify(x.data));
    for (const f of fights) {
      const [a, b] = f.sides;
      const fight = insert(db, "fights", {
        at, rules, mode: f.mode, kind: f.kind, fair: Number(f.fair), a: a.id, b: b.id, a_name: a.name, b_name: b.name, a_kind: a.kind, b_kind: b.kind, a_planner: a.planner, b_planner: b.planner, a_plan: a.plan, b_plan: b.plan, a_numbers: a.numbers, b_numbers: b.numbers,
        runs: f.runs, a_wins: f.wins[0], b_wins: f.wins[1], draws: f.draws, seconds: round(f.seconds), seed: f.seed, place: f.place, terrain: f.terrain, weather: f.weather, distance: f.distance, more: f.more && JSON.stringify(f.more),
      }).lastInsertRowid;
      for (const x of f.fighters) insert(db, "fighters", { fight, side: x.side, slot: x.slot, unit: x.unit, name: x.name, type: x.type, numbers: x.numbers, men: x.men, lost: round(x.lost), dead: round(x.dead), kills: round(x.kills), damage: round(x.damage), broke: x.broke, hp_left: round(x.hpLeft) });
      for (const x of f.weapons) insert(db, "weapons", { fight, ...x, damage: round(x.damage) });
      f.each.forEach((x, n) => insert(db, "runs", { fight, n, seed: x.seed, winner: x.winner, seconds: round(x.seconds), ending: x.ending, ground: x.ground, weather: x.weather, hour: x.hour, a_lost: round(x.lost[0]), b_lost: round(x.lost[1]), a_dead: round(x.dead[0]), b_dead: round(x.dead[1]) }));
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return fights.length;
}

/** The log as the dev server uses it: opened at the first fight, and the rules looked at again at most once a minute. */
export function battleLog(root: string) {
  let db: Promise<DatabaseSync> | null = null, rules = "", looked = -Infinity;
  return async (body: unknown) => {
    const open = await (db ??= openLog());
    if (performance.now() - looked > 60_000) [rules, looked] = [rulesNow(root), performance.now()];
    return write(open, body, rules);
  };
}
