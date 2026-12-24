/**
 * The briefing an AI general reads before the battle, and how its answer is read back.
 * Everything is described from his own side: right hand, left hand, forward to the enemy.
 */
import type { Army } from "../data/schemas";
import * as B from "./balance";
import type { Field } from "./field";
import { formationFor } from "./formation";
import { describeHabits } from "./habits";
import { toOwn } from "./plan";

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
  if (!field.features.length) return "Open, flat ground with no cover.";
  const at = (x: number, z: number) => {
    const p = toOwn(side, x, z);
    return `right ${n(p.right)}, forward ${n(p.forward)}`;
  };
  return field.features
    .map((f) => {
      if (f.kind === "hill") return `- Hill "${f.name}" centred at ${at(f.x, f.z)}, about ${n(f.r)} across the slopes, ${f.h > 16 ? "high" : "low"}. Troops above their enemy hit harder; climbing is slow.`;
      if (f.kind === "wood") return `- Wood "${f.name}" centred at ${at(f.x, f.z)}, radius ${n(f.r)}. Slows everyone, ruins pikes and cavalry, suits skirmishers, stops half of all missiles.`;
      const fords = f.fords.map((q) => {
        const p = f.run === "across" ? toOwn(side, q, f.at) : toOwn(side, f.at, q);
        return f.run === "across" ? `right ${n(p.right)}` : `forward ${n(p.forward)}`;
      });
      const line = f.run === "across" ? `runs across the field between the armies at about forward ${n(toOwn(side, 0, f.at).forward)}` : `runs front to back along your ${toOwn(side, f.at, 0).right > 0 ? "right" : "left"} at about right ${n(toOwn(side, f.at, 0).right)}`;
      return `- River "${f.name}" ${line}. Men wading are slow, hit softly and are hit hard. Shallow fords at ${fords.join(" and ")}.`;
    })
    .join("\n");
}

const list = (title: string, lines: string[] = []) => (lines.length ? `\n${title}:\n${lines.map((l) => `- ${l}`).join("\n")}` : "");

function man(army: Army) {
  const { style: s, habits } = army.general;
  const known = s ? `${s.character}${list("Known methods", s.tactics)}` : "Nothing on file. Use what history records about him.";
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
