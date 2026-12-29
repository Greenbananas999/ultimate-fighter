// Takes the pictures for the featured fights' cards (src/ui/featured/pictures). Start `npm run dev` first. Needs Playwright, which is not part of the project: npm i --no-save playwright
// Usage: node scripts/portraits.mjs [address] [--all]   Takes only what is missing, or everything with --all.
import { createRequire } from "node:module";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const address = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://localhost:5173", all = process.argv.includes("--all"), out = new URL("../src/ui/featured/pictures/", import.meta.url);
const fights = JSON.parse(readFileSync(new URL("../data/featured.json", import.meta.url), "utf8"));
const jobs = [...new Set(fights.flatMap((f) => f.teams.flatMap((t) => Object.keys(t.men))))].map((id) => ["warrior", id, `${id}.webp`]);
jobs.push(...[...new Set(["sands", ...fights.flatMap((f) => f.map ?? [])])].map((id) => ["map", id, `place-${id}.webp`]));
const todo = jobs.filter(([, , file]) => all || !existsSync(new URL(file, out)));
const browser = await chromium.launch();
// (Three at a time.)
await Promise.all([0, 1, 2].map(async () => {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(String(e)));
  await page.goto(`${address}/dev/portraits.html`);
  await page.waitForSelector("body[data-ready=yes]", { timeout: 60000, state: "attached" });
  for (let job; (job = todo.shift()); ) {
    const [what, id, file] = job, url = await page.evaluate(([w, i]) => window[w](i), [what, id]);
    writeFileSync(new URL(file, out), Buffer.from(url.split(",")[1], "base64"));
    console.log(file);
  }
}));
await browser.close();
