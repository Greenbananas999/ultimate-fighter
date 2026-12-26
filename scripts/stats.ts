// What the battle log says so far (docs/battle-log.md).
//   npm run stats                    every mode, in short
//   npm run stats -- <mode> [--all]  one mode in full: duel, squad, battle, firefight or front (--all = every line, not just the ends)
//   npm run stats -- --now           only fights fought with today's rules (since the last change in src/sim)
//   npm run stats -- --sql="select mode, count(*) from fights group by mode"   ask it anything
import { existsSync } from "node:fs";
import { join } from "node:path";
import { logFile, openLog, rulesNow } from "../server/battleLog";

type Row = Record<string, string | number | null>;
const args = process.argv.slice(2), mode = args.find((a) => !a.startsWith("--")), all = args.includes("--all"), file = logFile(), sql = args.find((a) => a.startsWith("--sql="))?.slice(6);
const MODES = ["duel", "squad", "battle", "firefight", "front"];
if (mode && !MODES.includes(mode)) {
  console.error(`No mode "${mode}". Try: ${MODES.join(", ")}`);
  process.exit(1);
}
if (!existsSync(file)) {
  console.log(`Nothing has been logged yet. Play a few fights with "npm run dev" and look again. (The log will be ${file})`);
  process.exit(0);
}
const db = await openLog(file), ask = (q: string) => db.prepare(q).all() as Row[];
const show = (rows: Row[]) => (rows.length ? console.table(rows) : console.log("  nothing yet"));
if (sql) {
  db.exec("PRAGMA query_only = 1"); // a question can't change anything
  show(ask(sql));
  process.exit(0);
}

const rules = args.includes("--now") ? rulesNow(join(import.meta.dirname, "..")) : null;
// Only fair fights count, and nobody learns anything from a fight against himself.
const FAIR = `fair = 1${rules ? ` AND rules = '${rules}'` : ""}`;
/** Every fight twice, once from each side. A draw is half a win. */
const BOTH = `both AS (
  SELECT id, mode, kind, 0 AS side, a AS me, a_name AS name, a_kind AS size, a_planner AS planner, b || coalesce(b_kind, '') AS foe, a || coalesce(a_kind, '') AS mine, runs, a_wins + draws / 2.0 AS won FROM fights WHERE ${FAIR}
  UNION ALL SELECT id, mode, kind, 1, b, b_name, b_kind, b_planner, a || coalesce(a_kind, ''), b || coalesce(b_kind, ''), runs, b_wins + draws / 2.0 FROM fights WHERE ${FAIR})`;
/** Win rate against each opponent first, then the average over the opponents: a match-up that was played ten times counts once. */
const winRates = (where: string) => ask(`WITH ${BOTH}, pairs AS (SELECT me, max(name) AS name, max(size) AS size, mine, foe, sum(runs) AS runs, sum(won) / sum(runs) AS share FROM both WHERE ${where} AND mine <> foe GROUP BY mine, foe)
  SELECT name || coalesce(' (' || size || ')', '') AS who, round(100 * avg(share)) AS "win %", count(*) AS opponents, sum(runs) AS fights FROM pairs GROUP BY mine ORDER BY avg(share) DESC, who`);
const ENDS = 6;
const ends = (title: string, rows: Row[], note = "") => {
  console.log(`\n${title}${note && ` — ${note}`}`);
  if (all || rows.length <= ENDS * 2) return show(rows);
  show(rows.slice(0, ENDS));
  console.log(`  … ${rows.length - ENDS * 2} more (add --all) …`);
  show(rows.slice(-ENDS));
};
const on = (m: string) => !mode || mode === m;

const [sum] = ask("SELECT count(*) AS n, coalesce(sum(runs), 0) AS runs, count(DISTINCT rules) AS rules, min(at) AS since FROM fights");
console.log(`${file}\n${sum.n} entries, ${Number(sum.runs).toLocaleString("en-US")} fights since ${String(sum.since).slice(0, 10)}, under ${sum.rules} version${sum.rules === 1 ? "" : "s"} of the rules${rules ? ". Below: today's rules only." : Number(sum.rules) > 1 ? ". Old and new rules are mixed below; add --now for today's rules only." : "."}`);
show(ask("SELECT mode, kind, count(*) AS entries, sum(runs) AS fights, CASE fair WHEN 1 THEN 'yes' ELSE 'no, left out' END AS counts FROM fights GROUP BY mode, kind, fair ORDER BY mode, kind"));

if (on("duel")) ends("DUELS", winRates("mode = 'duel'"));
if (on("squad")) {
  ends("SQUADS", winRates("mode IN ('squad', 'bracket')"), "whole teams, brackets included");
  ends("MEN IN SQUADS", ask(`WITH ${BOTH} SELECT f.name AS who, round(100.0 * sum(b.won * f.men) / sum(b.runs * f.men)) AS "team wins %", round(sum(f.kills) / sum(CASE WHEN f.kills IS NOT NULL THEN b.runs END), 2) AS "kills a fight", count(DISTINCT b.id) AS entries
    FROM both b JOIN fighters f ON f.fight = b.id AND f.side = b.side WHERE b.mode IN ('squad', 'bracket') GROUP BY f.unit ORDER BY 2 DESC, who`), "how often his team wins with him in it");
}
if (mode === "duel" || mode === "squad")
  ends("WEAPONS", ask(`SELECT w.weapon, sum(w.attacks) AS attacks, round(100.0 * sum(w.hits) / sum(w.attacks)) AS "hit %", round(sum(w.damage) / sum(w.attacks), 1) AS "damage an attack", sum(w.kills) AS kills
    FROM weapons w JOIN fights ON fights.id = w.fight WHERE ${FAIR} AND mode IN (${mode === "duel" ? "'duel'" : "'squad', 'bracket'"}) GROUP BY w.weapon HAVING sum(w.attacks) > 0 ORDER BY 4 DESC`));
if (on("battle")) {
  ends("ARMIES", winRates("mode = 'battle' AND planner = 'standing'"), "with their generals' standing orders");
  if (mode) ends("ARMIES WITH AI PLANS", winRates("mode = 'battle' AND planner = 'ai'"));
  const units = (by: string, name: string) => ask(`SELECT ${by} AS "${name}", round(sum(f.kills) / max(1, sum(f.lost)), 2) AS "kills for each man lost", round(100 * sum(f.lost) / sum(f.men * fights.runs)) AS "lost %", round(100 * sum(f.broke) / sum(fights.runs)) AS "breaks %", sum(fights.runs) AS "times fielded"
    FROM fighters f JOIN fights ON fights.id = f.fight WHERE ${FAIR} AND mode = 'battle' GROUP BY ${by} ORDER BY 2 DESC`);
  ends("KINDS OF TROOPS", units("f.type", "troops"));
  if (mode) ends("REGIMENTS", units("f.unit", "regiment"));
}
if (on("firefight")) {
  ends("FIREFIGHTS", winRates("mode = 'firefight'"));
  if (mode) ends("WEAPONS", ask(`SELECT w.weapon, sum(w.attacks) AS shots, sum(w.kills) AS "men hit", round(100.0 * sum(w.kills) / sum(w.attacks), 1) AS "men hit for 100 shots" FROM weapons w JOIN fights ON fights.id = w.fight WHERE ${FAIR} AND mode = 'firefight' GROUP BY w.weapon ORDER BY 3 DESC`));
}
if (on("front")) ends("THE FRONT", ask(`SELECT place AS battle, a_name || ' v ' || b_name AS generals, sum(a_wins) AS "first wins", sum(b_wins) AS "second wins", sum(draws) AS "no decision" FROM fights WHERE ${FAIR} AND mode = 'front' GROUP BY place`));
db.close();
