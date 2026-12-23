---
description: Research a historical army and its general and add it as a validated JSON file
argument-hint: <army or general, e.g. "Hannibal's Carthaginians">
---

Add a new army to Clash of Ages: **$ARGUMENTS**

1. **Pick the id.** lowercase-with-dashes (e.g. `hannibal-carthage`). If `data/armies/<id>.json` already exists, stop and say so.
2. **Research** with web search: the general, a famous battle that shows the army at its peak, and the real troop mix at that battle (troop types, rough numbers, how they fought). Keep 2–5 URLs you used.
3. **Build the regiments.** 5–12 regiments that add up to a plausible army size for one big battle. Each regiment's `type` is one of `infantry | spear | line | cavalry | archer | skirmisher | elephant | artillery`. Use the period-appropriate mix (e.g. Macedon: phalanx `spear` + Companion `cavalry` + hypaspists `infantry` + skirmishers). Set `ranged` to `null` for melee troops or `{ "range": <metres>, "damage": 0–100, "ammo": <volleys> }` for shooters. For gunpowder armies (1700s to 1860s) use `line` for musket infantry, add `"weapon": "musket" | "rifle" | "cannon"` inside `ranged` (typical ranges 200 / 350 / 700, ammo 40 to 60), and give each gunpowder regiment a `drill` score (militia ~35, regulars ~70, elite ~85). Copy the shape from `data/armies/washington-continentals.json`.
   **The general's style.** Also research how he really fought and fill in `general.style`: `character` (temperament in one or two sentences), `tactics` (5 to 7 real methods, each with the battle it comes from), `signature` (the closest built-in plan: `hammer | reserves | envelop | feint | turn-flank | defend | sledgehammer`), `musings` (about 5 short thoughts in his voice, under 12 words) and `sources`. The AI general reads this before planning. Copy the shape from `data/armies/hannibal-carthage.json`.
   Give every regiment a `formation` block: `{ "turning": 0–100, "flexibility": 0–100, "cohesion": 0–100 }`. Turning = how smartly it wheels as one block, flexibility = how well it splits into smaller blocks to change front (below 25 = can't), cohesion = how well it keeps ranks. Reference points: Macedonian phalanx 25 / 5 / 90, Roman legion 75 / 90 / 85, Gallic warband 45 / 30 / 40, Mongol horse archers 97 / 95 / 85.
4. **Keep the scale consistent** with existing files in `data/armies/`: `attack`, `defense`, `charge`, `speed`, `morale` are 0–100. Heavy cavalry has high `charge` and `speed`; pike/spear has high `defense` and low `charge`; levies have low `morale`. General `leadership` and `tactics` are 0–100 (legendary commanders 90+).
5. **Write** `data/armies/<id>.json` matching `ArmySchema` in `src/data/schemas.ts`, with `confidence`, `sources` and a `notes` field explaining the key guesses (sizes, what was left out).
6. **Validate:** `npm run validate data/armies/<id>.json` and fix until it passes.
7. **Balance check** against existing armies: total soldiers, average morale and the share of cavalry should be in a believable range for the era.
8. **Test battle** (once `scripts/battle.ts` exists): run 100 headless battles against an existing army. Flag absurd results and adjust.
9. **Report** a short summary: general, regiment list with counts, confidence and any test results.
