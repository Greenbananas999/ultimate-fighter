/** The AI general: one request per side before a battle. His thoughts stream back first, then his plan. */
import { DO, WHEN } from "../src/sim/plan";
import { AiError, askLive } from "./ai";

type Env = Record<string, string | undefined>;

const SYSTEM = `You play a great commander from history in "Clash of Ages", a battle simulator where armies of different ages meet.
Think and decide as that man would: his temperament, his habits, his real battles. Use the methods he is known for when they suit this enemy and this ground, and adapt or drop them when they don't. You know how every weapon and army on the field works, even those from after your time.
Judge your own troops, the enemy's troops and the ground. Expect the enemy general to fight in his own way too. Make a plan that could really win.

Reply directly, without using any tools, in exactly two parts.

PART 1: 8 to 10 lines, each starting with "THOUGHT: ". These are passing thoughts shown to the player while you plan. Each is 3 to 12 words, first person, plain and human, about this battle. For example "THOUGHT: I should take the hill." or "THOUGHT: He'll probably fortify the river." No explanations, no numbers, no regiment numbers.

PART 2: the plan as one JSON object in a \`\`\`json block:
{
  "name": "short name for the plan",
  "idea": "one or two plain sentences saying how you mean to win",
  "posture": "attack" or "defend",
  "stand": "careful", "normal" or "stubborn",
  "orders": [
    {
      "units": [3, 4, 5],
      "right": 0,
      "forward": -210,
      "why": "one short sentence, in your own voice, on why these men get this job",
      "steps": [
        { "when": "start", "do": "hold" },
        { "when": "enemy_near", "value": 90, "do": "attack", "prefer": ["cavalry"], "note": "spring the trap" }
      ]
    }
  ]
}

"stand" is how long you fight on when it goes badly: a careful general saves his army early, a stubborn one risks losing it.

During the battle:
- "battle_joined", "lines_locked", "enemy_shaken" and "we_waver" reach a regiment by messenger, so expect up to a minute or two of delay for men far from your own regiment. "start", "time", "arrived" and "enemy_near" are carried out at once.
- Troops standing in woods or behind a hill are hidden until the enemy is close, and hitting an enemy who didn't see you coming shakes him badly.
- Troops who shoot carry a limited load. More comes up slowly from your camp behind the line.
- Keep a real reserve. You will send idle regiments to fill gaps or guard a flank when you notice trouble.

How orders work:
- Give every one of your regiments to exactly one order, by its number. The regiments in one order stand side by side in a single line, listed from your left to your right. right/forward is where the middle of that line forms up. Work out widths from the "front" of each regiment plus 10 between them, so different orders don't overlap. For a second line, use a separate order 60 or more further back.
- "right" is towards your right hand (negative is left). "forward" is towards the enemy (your own half is negative).
- Steps run in the order written; each lasts until the next one begins. The first is normally "start".
- "when" is one of: ${WHEN.join(", ")}. "time" needs value in seconds. "enemy_near" needs value as a distance. "arrived" means this group finished its last move. "battle_joined" means your infantry has started fighting. "lines_locked" means much of your infantry is fighting. "enemy_shaken" means an enemy regiment has broken. "we_waver" means one of yours has broken.
- "do" is one of: ${DO.join(", ")}. "move" and "withdraw" need right and forward (the middle of the group). "hold" may have them, to take up a position in front and stay there. "attack" goes for the enemy; "prefer" (troop types) and "target" (one enemy regiment number) say whom to go for first.
- "why" is shown to the player on a map of your plan. Give one for every order, under 25 words, naming the real reason: the ground, the enemy, or what has worked for you before.
- "note" is a few words of command shown with the plan, such as "now, the cavalry!". Give one for each important moment.
- Regiments fight whoever touches them, shoot when they can, and skirmishers and horse archers fall back from danger on their own. Cavalry won't charge fresh infantry head-on: use it on flanks, on missile troops, or once the lines are locked. Wide units turn slowly, so avoid needless marching.
- Each regiment has three drill scores out of 100. "turning" is how smartly it wheels as one block. "flexibility" is how well it can change front in pieces (below 25 it can't, so keep it pointing where it will fight). "cohesion" is how well it keeps its ranks and recovers from disorder.
- Keep your foot on one level front: give the orders in the front line the same "forward", and don't aim any of them behind the enemy's line. Regiments won't go far past the front on their own, and idle ones are sent in once the lines have fought a while.
- Troops told only to hold never attack by themselves, so give each group a later step that commits it.
Use 4 to 9 orders with 1 to 4 steps each. Keep the JSON valid, with no comments.`;

/** Stream one general's reply. `onText` gets everything written so far. */
export async function planBattle(env: Env, brief: string, onText: (sofar: string) => void, signal: AbortSignal): Promise<void> {
  if (!brief.trim()) throw new AiError("No briefing to plan from.");
  await askLive(env, SYSTEM, brief.slice(0, 20000), onText, signal);
}

const COACH = `You coach an AI that plays a commander from history in a battle simulator. In each battle below the AI planned blind, without knowing which battle it was. Next to its plan is what the real man ordered.
Find the habits that separate them, across all the battles, and write standing lessons that will make the AI plan more like him in any battle, including ones not shown here.

Positions are from the general's own side: right is his right hand, forward is towards the enemy, and 0,0 is the middle of the field. Groups form up between forward -400 and -130.

Rules:
- Reply directly, without using any tools, with 3 to 6 lines, each starting with "LESSON: ". Nothing else.
- Each lesson is one plain instruction under 35 words, spoken to him as "you". Say when it applies: for example outnumbered or not, attacking or defending, strong or weak in cavalry, near a river or hill.
- Useful lessons are about where to put which kind of troops, how far out or back, what waits and for what signal, and when to attack or stand.
- Teach how he fought, not how to win. If he made the same mistake every time, that is a lesson too.
- Never name a battle, place, date or enemy, never mention battle numbers, and don't write a lesson that only fits one of the battles.
- Keep earlier lessons that still hold, and replace the ones the evidence contradicts.`;

/** Turn a general's blind plans and his real orders into standing lessons. */
export async function coachGeneral(env: Env, brief: string, signal: AbortSignal): Promise<string> {
  if (!brief.trim()) throw new AiError("Nothing to coach from.");
  let reply = "";
  await askLive(env, COACH, brief.slice(0, 40000), (sofar) => (reply = sofar), signal);
  return reply;
}
