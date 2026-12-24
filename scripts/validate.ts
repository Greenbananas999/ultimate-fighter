// Validate the data files: warriors, generals, armies, troops, historical battles, maps and companies. Usage: npm run validate [file ...]
import { fileNames, roster } from "./data";

const args = process.argv.slice(2).map((f) => f.replaceAll("\\", "/").replace(/^\.\//, ""));
const files = args.length ? args : fileNames;
let bad = 0;
for (const file of files) {
  const problems = fileNames.includes(file) ? roster.errors.filter((e) => e.file === file).flatMap((e) => e.problems) : ["No such data file"];
  console.log(`${problems.length ? "✗" : "✓"} ${file}`);
  for (const p of problems) console.log(`    ${p}`);
  if (problems.length) bad++;
}
console.log(bad ? `\n${bad} file(s) failed validation.` : `\nAll ${files.length} file(s) valid.`);
process.exit(bad ? 1 : 0);
