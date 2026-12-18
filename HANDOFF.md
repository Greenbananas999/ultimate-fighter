# HANDOFF: Clash of Ages — Historical Warrior Battle Simulator

> Hand this file to Claude Code at the start of the project. Read it fully, then start with Milestone 1.

## 1. What we're building

A fun, show-off-to-friends web app that pits historical warriors and armies against each other and "simulates" who would win. It's inspired by the general idea of the old Spike TV show *Deadliest Warrior* (sliders, stat screens, "we ran it 1,000 times"), but with **its own name, look and branding**. Don't copy the show's logos, graphics or audio.

Two modes that share one data layer:

1. **Duel mode (1v1):** Two warriors fight. Run a Monte Carlo sim (1,000 runs by default), show win % and stats, then replay one representative fight in 3D.
2. **Battle mode (army vs army):** Two armies (e.g. Alexander vs Caesar) clash on a 3D field in the style of a big real-time strategy battle. Soldiers are simple low-poly capsules grouped into regiments. Regiments charge, fight, lose morale and rout.

**Tone:** "Military lab" UI. Dark background, green/amber monospace readouts, grid overlays, stat bars, a fake boot sequence ("INITIALIZING COMBAT ENGINE…"), tale-of-the-tape screen. It should feel dramatic and a little cheesy on purpose.

## 2. Goals and non-goals

**Goals**
- Fun, visual, works in a browser, easy to demo.
- Claude does most of the content work (researching and adding new warriors/armies).
- Ship in small playable milestones. Each one should be demo-able on its own.

**Non-goals**
- Not historically rigorous. "Close enough is good enough." Best guesses are fine as long as they're plausible.
- Not production grade. No auth, no database, no deployment pipeline needed. A working Git repo that runs locally is the bar.
- No fancy art. Capsules and cylinders are fine. Readability > realism.

## 3. Owner and workflow

- Owner builds with Claude Code (Opus) and is happy to let it use subagents for parallel work (e.g. one on sim engine, one on UI).
- Owner is not a math person. Keep formulas in one place (`src/sim/balance.ts`), well commented in plain English, and tunable via constants.
- Prefer working software early over planning. Commit after each milestone with a short summary of what's playable.

## 4. Tech stack (suggested; change it if you have a good reason)

- **Vite + TypeScript**, single-page app, no backend for v1.
- **Three.js** for 3D (duel replay + battle field). Use `InstancedMesh` for soldiers so thousands of units stay fast.
- **Plain Canvas or SVG** for charts (or a tiny chart lib). Keep dependencies light.
- **zod** to validate warrior/army JSON files.
- **Seeded RNG** (e.g. a small mulberry32 implementation) so sims are reproducible and a fight can be replayed from its seed.
- Run Monte Carlo batches in a **Web Worker** so the UI doesn't freeze and the progress bar animates.

## 5. Suggested repo layout

```
/data
  /warriors/*.json        one file per 1v1 fighter
  /armies/*.json          one file per army / general
/src
  /data                   loaders + zod schemas
  /sim
    duel.ts               1v1 engine (tick-based, emits event log)
    battle.ts             army engine (regiment-based, emits snapshots)
    balance.ts            ALL tunable constants + formulas, commented
    rng.ts                seeded RNG
    worker.ts             runs N sims off the main thread
  /ui                     screens: menu, matchup, sliders, results, boot sequence
  /render
    duelScene.ts          3D replay of one duel event log
    battleScene.ts        3D capsule battlefield
/.claude/commands
  add-warrior.md          slash command for Claude to research + add a fighter
  add-army.md             same for armies
CLAUDE.md                 project conventions (create from section 11)
```

## 6. Data model

### Warrior (`/data/warriors/<id>.json`)

```jsonc
{
  "id": "spartan-hoplite",
  "name": "Spartan Hoplite",
  "era": "5th century BC",
  "origin": "Sparta, Greece",
  "blurb": "One or two sentences of flavor.",
  "stats": {                // 0–100 scale, best guesses
    "strength": 75,
    "speed": 55,
    "endurance": 85,
    "training": 95,
    "armor": 70,            // how much damage is shrugged off
    "health": 100
  },
  "weapons": [
    {
      "name": "Dory (spear)",
      "range": "mid",       // "short" | "mid" | "long" | "special"
      "damage": 70,
      "accuracy": 75,
      "speed": 60,
      "armorPiercing": 40,
      "notes": "Optional flavor"
    }
  ],
  "xFactors": [             // small modifiers, shown on the tale-of-the-tape
    { "name": "Phalanx discipline", "effect": "morale", "value": 10 }
  ],
  "confidence": "medium",   // "low" | "medium" | "high" — how sure Claude is
  "sources": ["https://..."],
  "addedBy": "claude",
  "notes": "Short explanation of how the stats were guessed."
}
```

### Army (`/data/armies/<id>.json`)

```jsonc
{
  "id": "alexander-macedon",
  "name": "Alexander the Great's Macedonian Army",
  "general": { "name": "Alexander the Great", "leadership": 98, "tactics": 95 },
  "era": "4th century BC",
  "regiments": [
    {
      "type": "infantry",   // "infantry" | "spear" | "cavalry" | "archer" | "skirmisher" | "elephant" | "artillery"
      "name": "Pezhetairoi Phalanx",
      "count": 1500,        // soldiers represented (render fewer, e.g. 1 capsule = 10 men)
      "attack": 70, "defense": 85, "charge": 30,
      "speed": 35, "morale": 85,
      "ranged": null        // or { "range": 150, "damage": 40, "ammo": 20 }
    }
  ],
  "confidence": "medium",
  "sources": [],
  "notes": ""
}
```

Validate both with zod at load time. Bad files should show a clear error, not crash the app.

## 7. Sim engines

Keep both engines **pure and deterministic** given a seed: input data + sliders + seed → result + event log. Rendering only *replays* the log and never decides outcomes.

### 7a. Duel engine (`duel.ts`)

- Tick-based (e.g. 0.25 s ticks), max ~120 s per fight (draw if time runs out).
- Fighters start at "long" distance and close in. Each picks its best weapon for the current range band (long → mid → short).
- Per attack: `hitChance` from attacker accuracy + training vs defender speed + training. `damage` reduced by defender armor minus attacker armorPiercing. Stamina drains over time and lowers speed/accuracy.
- Slider modifiers (terrain, weather, starting distance, "X-factor weight", randomness) are applied in `balance.ts`.
- Emit an event log: `{ t, actor, action: "advance" | "attack" | "hit" | "miss" | "switchWeapon" | "kill", weapon, damage }`.
- Batch runner: run N sims (default 1,000) in a worker. Report win %, kills by weapon, average fight length, and pick a **representative fight** (one won by the overall winner using their most common killing weapon) for the 3D replay.

### 7b. Battle engine (`battle.ts`)

Simulate at the **regiment** level, not per soldier. That's the trick that keeps it cheap.

- Each regiment: position, facing, soldiers alive, morale, state (`idle | moving | charging | engaged | shooting | routing | destroyed`).
- Simple AI: infantry advances to the nearest enemy; cavalry tries to flank or hit archers; archers shoot within range until engaged.
- Melee: casualties per tick from attack vs defense, with a **type matchup table** in `balance.ts` (spear beats cavalry, cavalry beats archers, archers chip infantry, etc.), plus charge bonus on first contact.
- Morale drops from casualties, being flanked/rear-attacked, nearby friendly routs, and the general dying. It rises a bit near the general.
- Below a threshold → **rout** (run away from enemies). Routing is the most important visual, so make it obvious.
- Battle ends when one side is all routed/destroyed or a time limit hits.
- Output: snapshot every tick (regiment positions, counts, state) for the renderer, plus a summary (casualties, routs, key moments).
- Also offer "Run 100 battles" for win odds (headless, in the worker).

## 8. Rendering

### Battle scene (the main show-off piece)
- Plain green ground plane, a few low hills, simple fog. Orbit/pan/zoom camera.
- Each soldier = a capsule via `InstancedMesh`, colored by team (with a darker shade per unit type). Cavalry = slightly bigger/longer capsules. Archers fire simple line/arrow particles.
- Each regiment = a block formation with a banner pole above it showing a colored flag.
- Individual capsules jitter around their slot in formation. During melee, the front ranks mix with the enemy. When casualties happen, capsules tip over and stay on the ground (or fade). Routing regiments scatter and run.
- HUD: speed slider (pause, 1x, 2x, 4x), live casualty bars per side, regiment cards with morale bars, and a kill feed.

### Duel scene
- Two simple low-poly figures (capsule body + head sphere + a weapon shape) on a small arena.
- Animate from the event log: walk in, swing/thrust, hit flash, knockback, fall. Cheesy is fine.
- Optional later: swap in free rigged models if it's easy. Not required.

## 9. UI screens

1. **Boot sequence:** fake terminal loading text, about 3 seconds, skippable.
2. **Main menu:** Duel / Battle / Add a Warrior (instructions) / Archive of past results.
3. **Matchup select:** pick two warriors or two armies from cards.
4. **Tale of the tape:** side-by-side stats, weapons by range, X-factors, confidence badge.
5. **Sliders:** terrain, weather, distance, randomness, number of runs.
6. **"Running simulation" screen:** big counter ticking to 1,000 with a progress bar and flavor text.
7. **Results:** winner banner, win %, kills by weapon chart, average fight length. "Watch the fight" button opens the 3D replay.

## 10. AI integration

**v1 (free, no API key): Claude Code does the content work.** Create these slash commands:

- `.claude/commands/add-warrior.md`: given a name like "Samurai" or "Hannibal's war elephant rider," Claude researches them on the web, fills in the warrior JSON per the schema, sets `confidence`, lists sources, writes a short `notes` field explaining its guesses, validates the file, and runs a quick test duel against an existing warrior to make sure the result isn't absurd (e.g. not 100/0 unless it should be).
- `.claude/commands/add-army.md`: same for armies, including a period-appropriate regiment mix.
- Balance check: after adding, compare stats with similar warriors already in `/data` so the scale stays consistent.

**v2 (optional, needs an Anthropic API key, billed separately from the Pro plan):**
- In-app "Scout a new warrior" button: a tiny local Node/Express proxy calls the Claude API with web search and returns schema-valid JSON. Keep the key in `.env`, never in frontend code.
- AI commentary: after a duel or battle, send the event summary to Claude for a dramatic play-by-play and a short "why X won" breakdown.

## 11. CLAUDE.md conventions (create this file)

- TypeScript strict mode. Small files. No over-engineering.
- All balance numbers live in `src/sim/balance.ts` with plain-English comments.
- Sims must be deterministic from a seed. Rendering never changes outcomes.
- Every new warrior/army file must pass zod validation and include `confidence`, `sources` and `notes`.
- Original branding only. Don't use the TV show's name, logos or assets in the UI.
- After each milestone: update the README "What works now" section and commit.

## 12. Starter roster

Have Claude research and create these with `/add-warrior` and `/add-army` once the commands exist.

**Warriors (8):** Spartan Hoplite, Samurai, Viking Berserker, Roman Legionary, Mongol Horse Archer (fought on foot for duels), Medieval English Knight, Aztec Jaguar Warrior, Zulu Impi.

**Armies (4):** Alexander the Great (Macedon), Julius Caesar (Rome), Hannibal (Carthage), Genghis Khan (Mongols).

## 13. Milestones (each one should be demo-able)

1. **Skeleton + data:** Vite/TS app runs, zod schemas, 2 hand-made warriors, the `/add-warrior` command works and adds a third. *Done when:* the menu lists 3 warriors and invalid JSON shows a clear error.
2. **Duel sim (text only):** duel engine + worker + 1,000-run batch. *Done when:* picking two warriors shows win % and kills by weapon in under ~2 s.
3. **Lab UI:** boot sequence, tale of the tape, sliders, running screen, results charts. *Done when:* the full duel flow feels like a "show."
4. **Battle mode (3D capsules):** battle engine + InstancedMesh battlefield + HUD + routing. *Done when:* Alexander vs Caesar plays out on screen with visible charges and routs at 60fps on a normal laptop.
5. **Duel 3D replay:** replay the representative fight from the event log.
6. **Content pass:** fill the starter roster with Claude-researched data and run balance sanity checks.
7. **(Optional) AI extras:** API proxy, in-app scouting button, commentary.

## 14. Open questions for the owner (ask, don't block)

- Final app name? ("Clash of Ages" is a placeholder.)
- Any must-have matchups for the first demo?
- Is an API key OK for the v2 in-app AI features, or keep everything inside Claude Code?
