// Draws gun duels with cover from above, as one web page. Usage: npx tsx scripts/coverpicture.ts <out.html> <idA>:<idB>:<seed> ...
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WarriorSchema } from "../src/data/schemas";
import { simulateCoverDuel, type CoverDuel } from "../src/sim/cover/fight";
import { DEFAULT_SLIDERS } from "../src/sim/sliders";

const load = (id: string) => WarriorSchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "..", "data", "warriors", `${id}.json`), "utf8")));
const COLOURS = ["#2f6fb3", "#c2452d"], SCALE = 30;
const WHERE: Record<string, string> = { head: "in the head", torso: "in the body", arms: "in the arm", legs: "in the leg" };

function panel(spec: string): string {
  const [idA, idB, seed] = spec.split(":"), who = [load(idA), load(idB)], names = who.map((w) => w.name.replace(/ \(.*/, ""));
  const r: CoverDuel = simulateCoverDuel(who[0], who[1], DEFAULT_SLIDERS, Number(seed));
  const xs = r.frames.flatMap((f) => f.men.map((m) => m.x)), zs = [...r.frames.flatMap((f) => f.men.map((m) => m.z)), ...r.cover.map((p) => p.z)];
  const [x0, x1, z0, z1] = [Math.min(...xs) - 1.8, Math.max(...xs) + 1.8, Math.min(...zs) - 1.6, Math.max(...zs) + 1.6];
  const X = (x: number) => (x - x0) * SCALE, Z = (z: number) => (z - z0) * SCALE;
  const at = (t: number, i: number) => {
    const m = r.frames[Math.min(r.frames.length - 1, Math.round(t / 0.25))].men[i];
    return [m.x, m.z];
  };
  let art = "";
  for (const p of r.cover) {
    const fill = p.stuff === "wood" ? "#8a6238" : "#8f9296";
    art += p.tall ? `<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="${p.r * SCALE * 2}" fill="${fill}" opacity=".18"/><circle cx="${X(p.x)}" cy="${Z(p.z)}" r="${p.r * SCALE}" fill="${fill}"/>`
      : `<rect x="${X(p.x) - 9}" y="${Z(p.z) - p.r * SCALE}" width="18" height="${p.r * SCALE * 2}" rx="5" fill="${fill}"/>`;
  }
  const guns = new Set(who.flatMap((w) => w.weapons.filter((k) => k.range === "long").map((k) => k.name)));
  r.events.forEach((e, n) => {
    if (e.action !== "attack" || !guns.has(e.weapon!)) return;
    const hit = r.events[n + 1]?.action === "hit", from = at(e.t, e.actor), to = [e.x!, e.z!];
    art += `<line x1="${X(from[0])}" y1="${Z(from[1])}" x2="${X(to[0])}" y2="${Z(to[1])}" stroke="${COLOURS[e.actor]}" stroke-width="${hit ? 2.4 : 1.1}" ${hit ? "" : 'stroke-dasharray="3 6" opacity=".55"'}/>`;
  });
  for (const i of [0, 1]) {
    art += `<polyline points="${r.frames.map((f) => `${X(f.men[i].x).toFixed(1)},${Z(f.men[i].z).toFixed(1)}`).join(" ")}" fill="none" stroke="${COLOURS[i]}" stroke-width="5" stroke-linejoin="round" opacity=".5"/>`;
    const { x: sx, z: sz } = r.frames[0].men[i];
    art += `<circle cx="${X(sx)}" cy="${Z(sz)}" r="8" fill="#fff" stroke="${COLOURS[i]}" stroke-width="4"/>`;
  }
  // The story: runs, wounds and reloads, with misses counted up in between.
  const lines: string[] = [], marks: [number, number, number][] = [], missed = [0, 0];
  const say = (e: { t: number; actor: 0 | 1 }, text: string) => {
    const k = e.actor, after = missed[k] ? ` <i>(after ${missed[k]} miss${missed[k] > 1 ? "es" : ""})</i>` : "";
    missed[k] = 0;
    lines.push(`<li><b style="background:${COLOURS[k]}">${lines.length + 1}</b><span><em>${e.t.toFixed(0)} s</em> ${names[k]} ${text}${after}</span></li>`);
    let [x, z] = at(e.t, k), y = 0;
    while (marks.some((m) => Math.hypot(X(x) - m[0], Z(z) - 20 - y - m[1]) < 23) && y < 200) y += 23;
    marks.push([X(x), Z(z) - 20 - y, k]);
  };
  for (const e of r.events) {
    if (e.action === "miss") missed[e.actor]++;
    if (e.action === "dash") say(e, "runs for cover");
    if (e.action === "rush") say(e, "runs round the side");
    if (e.action === "charge") say(e, "charges");
    if (e.action === "reload") say(e, "ducks down to reload");
    if (e.action === "hit") say(e, e.part ? `shoots him ${WHERE[e.part]}` : `strikes with the ${e.weapon!.toLowerCase()}`);
    if (e.action === "kill") lines[lines.length - 1] = lines[lines.length - 1].replace("</span>", " <strong>and wins</strong></span>");
  }
  marks.forEach(([x, y, k], n) => (art += `<circle cx="${x}" cy="${y}" r="11" fill="${COLOURS[k]}"/><text x="${x}" y="${y + 4.5}" text-anchor="middle" fill="#fff" font-size="13" font-weight="700">${n + 1}</text>`));
  const w = (x1 - x0) * SCALE, h = (z1 - z0) * SCALE;
  return `<section><h2><span style="color:${COLOURS[0]}">${names[0]}</span> against <span style="color:${COLOURS[1]}">${names[1]}</span><small>${r.duration.toFixed(0)} seconds</small></h2>
  <div><svg viewBox="0 -14 ${w} ${h + 14}">${art}</svg><ol>${lines.join("")}</ol></div></section>`;
}

const [out, ...specs] = process.argv.slice(2);
writeFileSync(out, `<!doctype html><meta charset="utf8"><style>
body{font:15px/1.35 system-ui,sans-serif;background:#f3efe4;color:#2b2a26;margin:0;padding:26px 30px;width:1340px}h2{margin:0 0 6px;font-size:23px}small{font-weight:400;font-size:15px;margin-left:12px;color:#77705f}
section{background:#fffdf6;border-radius:12px;padding:16px 20px;margin-bottom:18px}section>div{display:flex;gap:20px;align-items:center}svg{width:880px;background:#e6e2c9;border-radius:8px;flex:none}
ol{list-style:none;margin:0;padding:0}li{display:flex;gap:8px;margin:5px 0}li b{color:#fff;border-radius:50%;min-width:22px;height:22px;text-align:center;font-size:13px;line-height:22px}li em{color:#77705f;font-style:normal;margin-right:4px}li i{color:#77705f}
footer span{margin-right:26px}</style>${specs.map(panel).join("")}
<footer><span>White circle: where he started</span><span>Thick line: his path</span><span>Thin solid line: shot that hit</span><span>Dashed line: shot that missed</span><span>Bar: low cover. Dot: tall cover. Brown is wood, grey is stone</span></footer>`);
