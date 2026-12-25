/**
 * The briefing an AI general reads before the battle, and how its answer is read back.
 * Everything is described from his own side: right hand, left hand, forward to the enemy.
 */
import type { Army } from "../data/schemas";
import * as B from "./balance";
import { heightAt, riverPoint, riverSpan, type Field, type River } from "./field";
import { formationFor } from "./formation";
import { describeHabits, PLAN_WORDS } from "./habits";
import { toField, toOwn } from "./plan";
import { SITUATION_WORDS } from "./situation";
import { clockTime, nightfall, type FieldWeather } from "./weather";

const n = (v: number) => Math.round(v);

function roster(army: Army, numbered: string) {
  return army.regiments
    .map((r, i) => {
      const f = formationFor(r);
      const drill = r.formation ?? B.FORMATION_DEFAULTS[r.type];
      const c = r.combat ?? B.COMBAT_DEFAULTS[r.type];
      const shots = r.ranged ? `, ${r.ranged.weapon ?? "bows or javelins"} range ${r.ranged.range} (${r.ranged.ammo} volleys)` : "";
      return `${numbered}${i + 1}. ${r.name}: ${r.type}, ${r.count} men, front ${n(f.width)} wide, marches ${B.regimentSpeed(r.type, r.speed).toFixed(1)}/s, turning ${drill.turning}, flexibility ${drill.flexibility}, cohesion ${drill.cohesion}, attack ${r.attack}, defence ${r.defense}, charge ${r.charge}, morale ${r.morale}, stamina ${c.stamina}, aggression ${c.aggression}, relief ${c.relief}, grit ${c.grit}${r.drill ? `, drill ${r.drill}` : ""}${shots}`;
    })
    .join("\n");
}

function ground(field: Field, side: 0 | 1): string {
  if (!field.features.length && !field.relief) return "Open, flat ground with no cover.";
  const at = (x: number, z: number) => {
    const p = toOwn(side, x, z);
    return `right ${n(p.right)}, forward ${n(p.forward)}`;
  };
  const things = field.features
    .map((f) => {
      if (f.kind === "hill") return `- Hill "${f.name}" centred at ${at(f.x, f.z)}, about ${n(f.r)} across the slopes, ${f.h > 16 ? "high" : "low"}. Troops above their enemy hit harder; climbing is slow.`;
      if (f.kind === "wood") return `- Wood "${f.name}" centred at ${at(f.x, f.z)}, radius ${n(f.r)}. Slows everyone, ruins pikes and cavalry, suits skirmishers, stops half of all missiles.`;
      if (f.kind === "wall") {
        const [p, q] = [f.points[0], f.points[f.points.length - 1]].map(([x, z]) => at(x, z));
        return `- ${f.style === "trench" ? "Trench" : f.style === "stone" ? "Stone wall" : "Rail fence"} "${f.name}" from ${p} to ${q}. Men standing close behind it are hard to shoot and hard to charge. Slow to climb, worst for horses. Foot told to "hold" within ${B.WALL_SNAP} of it line up behind it.`;
      }
      if (f.kind === "marsh") return `- Marsh "${f.name}" centred at ${at(f.x, f.z)}, radius ${n(f.r)}. Very slow for everyone, useless for cavalry, pikes and guns.`;
      if (f.kind === "village") return `- Buildings at "${f.name}" centred at ${at(f.x, f.z)}, radius ${n(f.r)}. Good cover from missiles and hard to storm, slow for cavalry and pikes.`;
      if (f.course) return realRiver(f, side);
      const fords = f.fords.map((q) => {
        const p = f.run === "across" ? toOwn(side, q, f.at) : toOwn(side, f.at, q);
        return f.run === "across" ? `right ${n(p.right)}` : `forward ${n(p.forward)}`;
      });
      const line = f.run === "across" ? `runs across the field between the armies at about forward ${n(toOwn(side, 0, f.at).forward)}` : `runs front to back along your ${toOwn(side, f.at, 0).right > 0 ? "right" : "left"} at about right ${n(toOwn(side, f.at, 0).right)}`;
      return `- River "${f.name}" ${line}. Men wading are slow, hit softly and are hit hard. Shallow fords at ${fords.join(" and ")}.`;
    })
    .join("\n");
  return [things, field.relief ? heights(field, side) : ""].filter(Boolean).join("\n");
}

/** A real river bends too much for "runs across at forward 20", so give points along it. */
function realRiver(f: River, side: 0 | 1): string {
  const spot = (a: number) => {
    const q = riverPoint(f, a), p = toOwn(side, q.x, q.z);
    return `right ${n(p.right)}, forward ${n(p.forward)}`;
  };
  const [from, to] = riverSpan(f, 0), seen: number[] = [];
  for (let a = from; a <= to; a += 10) {
    const p = riverPoint(f, a);
    if (Math.abs(p.x) <= B.FIELD_HALF_WIDTH && Math.abs(p.z) <= B.FIELD_HALF_DEPTH) seen.push(a);
  }
  if (!seen.length) return `- ${f.name} lies just off the field.`;
  const course = Array.from({ length: 7 }, (_, k) => `(${spot(seen[Math.round(((seen.length - 1) * k) / 6)])})`).join(", ");
  if (f.wet) return `- Open water, "${f.name}". Its shore runs through ${course}. Nobody can march round that end. Men in the water are slow and helpless.`;
  const cross = [...f.fords.map((q) => `ford at (${spot(q)})`), ...(f.bridges ?? []).map((q) => `narrow bridge at (${spot(q)})`)];
  return `- River "${f.name}", ${n(f.width)} wide, runs through ${course}. Men wading are slow, hit softly and are hit hard. ${cross.length ? `Crossings: ${cross.join(", ")}.` : "No known crossings."}`;
}

/** The lie of the land as a small table of heights, seen from this general's side. */
function heights(field: Field, side: 0 | 1): string {
  const rights = [-600, -400, -200, 0, 200, 400, 600], forwards = [400, 200, 100, 0, -100, -200, -400];
  const row = (f: number) => `forward ${f}: ${rights.map((r) => { const p = toField(side, r, f); return n(heightAt(field, p.x, p.z)); }).join(", ")}`;
  return `- Height of the ground at right ${rights.join(", ")}:\n${forwards.map((f) => `  ${row(f)}`).join("\n")}\n  Troops above their enemy hit harder and shoot better; climbing is slow.`;
}

const list = (title: string, lines: string[] = []) => (lines.length ? `\n${title}:\n${lines.map((l) => `- ${l}`).join("\n")}` : "");
const WEATHER: Record<FieldWeather, string> = {
  clear: "Clear.",
  heat: "Fierce heat. Men tire much faster and the exhausted collapse. Save your strength.",
  rain: "Rain. Bows and flintlock muskets shoot poorly, marching is a little slower and nobody sees far.",
  mud: "Deep mud. Everyone is slow, guns and horses worst of all, and charges lose half their force.",
  fog: "Thick morning fog, thinning over the first quarter of an hour. Regiments see about 100 paces at first, so surprise is easy.",
};
function sky(field: Field): string {
  if (!field.sky) return "Clear, with plenty of daylight.";
  return `${WEATHER[field.sky.weather]} It is ${clockTime(field.sky.start)}. Night ends the battle after about ${n(nightfall(field.sky))} seconds.`;
}

const STANDS = { careful: "When a battle turns against him he saves his army early.", stubborn: "He fights on long after others would have left." };
function man(army: Army) {
  const { style: s, habits } = army.general;
  const known = s ? `${s.character}${s.stand ? ` ${STANDS[s.stand]}` : ""}${list("Known methods", s.tactics)}${list("When he dropped his usual plan", s.adapts?.map((a) => `When ${a.when.map((w) => SITUATION_WORDS[w]).join(" and ")}: ${PLAN_WORDS[a.plan]} ${a.because}`))}` : "Nothing on file. Use what history records about him.";
  return known + list("Habits seen in his real battles", describeHabits(habits));
}

/** Everything one general knows before the battle. He sees the enemy army, but never the enemy's plan. */
export function briefing(armies: [Army, Army], side: 0 | 1, field: Field): string {
  const me = armies[side], foe = armies[side ? 0 : 1];
  return `YOU ARE: ${me.general.name}, commanding ${me.name} (${me.era}).
${man(me)}${list("Lessons from comparing your plans with what you really did in the past. Follow them where they fit", me.general.lessons)}

YOUR REGIMENTS
${roster(me, "")}

THE ENEMY: ${foe.general.name}, commanding ${foe.name} (${foe.era}).
${man(foe)}

ENEMY REGIMENTS (use these numbers for "target")
${roster(foe, "")}

THE GROUND
${ground(field, side)}

WEATHER AND LIGHT
${sky(field)}

DISTANCES AND TIMES
- You form up between forward -${B.DEPLOY_BACK} and -${B.DEPLOY_FRONT}. The enemy does the same on his side, usually around forward ${B.DEPLOY_DISTANCE}.
- The field runs from right -${B.FIELD_HALF_WIDTH} to ${B.FIELD_HALF_WIDTH} and forward -${B.FIELD_HALF_DEPTH} to ${B.FIELD_HALF_DEPTH}.
- Ordinary infantry takes about ${n(B.CROSSING_SECONDS)} seconds to march from its starting line to the middle.`;
}

/** Split a general's reply into thoughts (as they arrive) and the plan (at the end). */
export function readThoughts(reply: string): string[] {
  // Only whole lines: the last one may still be arriving.
  return reply
    .split("\n")
    .slice(0, -1)
    .map((l) => l.match(/^\s*[-*]*\s*THOUGHT:\s*(.+)$/i)?.[1].trim().replace(/^["“]|["”]$/g, ""))
    .filter((l): l is string => !!l)
    .map((l) => l.slice(0, 110));
}
export function readPlan(reply: string): unknown {
  const m = reply.match(/```json\s*([\s\S]*?)```/) ?? reply.match(/(\{[\s\S]*\})/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}
