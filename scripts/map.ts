// Real battlefields from the command line.
//   npx tsx scripts/map.ts "Battle of Hastings"        the AI researches it and saves data/maps/<id>.json
//   npx tsx scripts/map.ts --build <survey.json> ...   build from a survey you wrote (or rebuild a data/maps file)
import { join } from "node:path";
import { buildBattlefield } from "../server/mapBuild";
import { makeMap, saveMap, surveyIn } from "../server/maps";

const root = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
if (!args.length) {
  console.log('Usage: npx tsx scripts/map.ts "<battle>"   or   npx tsx scripts/map.ts --build <survey.json> ...');
  process.exit(1);
}
if (args[0] === "--build") {
  for (const file of args.slice(1)) {
    const { survey, problems } = surveyIn(file);
    for (const p of problems) console.log(`! ${p}`);
    if (!survey) process.exit(1);
    const map = await buildBattlefield(survey);
    console.log(`✓ data/maps/${saveMap(root, map, true)}.json · 1 m here = ${map.scale} m in real life, hills at ${map.heightScale} of real height`);
    for (const c of map.checks) console.log(`    ${c}`);
  }
} else {
  console.log("Researching. This takes a few minutes…");
  try {
    const r = await makeMap(process.env, args.join(" "), root);
    console.log(`✓ ${r.name} saved as data/maps/${r.id}.json (confidence ${r.confidence})`);
  } catch (err) {
    console.log(`✗ ${(err as Error).message}`);
    process.exit(1);
  }
}
