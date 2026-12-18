# Clash of Ages

A historical warrior and army battle simulator with a dramatic "military lab" look. Pick two fighters, run the sim 1,000 times, watch who wins. ("Clash of Ages" is a placeholder name.)

## Run it

```bash
npm install
npm run dev        # open the URL it prints
npm run validate   # check every warrior/army data file
```

## Add content

In Claude Code, run `/add-warrior <name>` or `/add-army <name>`. Claude researches the fighter, writes the JSON into `data/`, validates it and balance-checks it against the existing roster.

## What works now

**Milestone 1 — skeleton + data**
- Vite + TypeScript app with a lab-style main menu (Duel, Battle and Archive are placeholders for later milestones).
- zod schemas for warriors and armies (`src/data/schemas.ts`). Every file in `data/` is validated at load time.
- A broken or invalid data file shows a red "DATA FILE REJECTED" panel listing each problem. The rest of the roster still loads.
- 4 warriors: Spartan Hoplite and Roman Legionary (hand-made), Samurai and Viking Berserker (added with `/add-warrior`).
- 1 army: Hannibal's Carthaginian Army (added with `/add-army`).
- `/add-warrior` and `/add-army` slash commands in `.claude/commands/`.

**Milestone 2 — duel sim (text only)**
- Main menu → Duel: pick two warriors, set terrain, weather, start distance, randomness, X-factor weight and number of runs.
- Runs 1,000 duels in a Web Worker (about 0.1 s), then shows win %, kills by weapon, average fight length and a play-by-play of a representative fight.
- Duel engine is tick-based and deterministic from a seed (`src/sim/duel.ts`). Every balance number is in `src/sim/balance.ts` with plain-English comments.
- Command-line checks: `npx tsx scripts/duel.ts <id> <id> [runs]` for one matchup, `npx tsx scripts/matrix.ts` for every pair.

**Milestone 3 — lab UI**
- Skippable fake boot sequence (once per browser tab).
- Duel flow: pick fighters from cards → tale of the tape (side-by-side stats, weapons by range, X-factors, confidence and notes) with battle-condition sliders → dramatic running screen with a big counter and a live feed of real run results → verdict screen with win split, kills by weapon, fight-length chart and a play-by-play.
- Rematch, change conditions or pick a new matchup from the results.
- Spear fighters now back off to keep their point out front, and closing past a spear is slow, so spears soften opponents before the sword fight.

**Milestone 4 — battle mode (3D capsules)**
- Main menu → Battle: pick two armies (Alexander, Caesar, Hannibal), optionally "Run 100 battles" for win odds, then deploy.
- Regiment-level battle engine (`src/sim/battle.ts`): light troops screen the front, cavalry on the wings waits for the lines to lock and then hits flanks and rears, spears punish cavalry, archers and slingers shoot until approached, legions throw a pilum volley before contact. Morale drops from losses, flank and rear attacks, nearby routs and losing the general; regiments break and run.
- Three.js battlefield (`src/render/battleScene.ts`): one capsule per 10 men in InstancedMeshes, mounted troops as horse-and-rider capsules, banners (gold for the general), cosmetic hills, arrows in flight, corpses left on the field, routing regiments scatter.
- HUD: pause/1×/2×/4×/8×, replay, army strength bars, live regiment cards with morale and state, kill feed, end-of-battle summary.
- Headless: `npx tsx scripts/battle.ts <army> <army> [runs] [--log]`.
- Known balance: Caesar's legions currently beat Alexander about 19 times in 20. All numbers are in `src/sim/balance.ts`.

**Milestone 5 — 3D duel replay**
- "Watch the fight in 3D" on the verdict screen replays the representative fight from its event log (`src/render/duelScene.ts`).
- Low-poly fighters (capsule body, sphere head, helmet) carry a shape for their current weapon: spear, sword, axe, bow or shield. They walk in, thrust, swing, bash, shoot arrows or throw javelins, flash red and stagger when hit, sidestep misses, and fall on the killing blow.
- Health and stamina bars, floating damage numbers (gold for criticals), a live play-by-play, pause/0.5×/1×/2× and replay.

**Milestone 6 — content pass**
- Full starter roster: 8 warriors (Spartan Hoplite, Roman Legionary, Samurai, Viking Berserker, Mongol Horse Archer, Medieval English Knight, Aztec Jaguar Warrior, Zulu Impi Warrior) and 4 armies (Alexander, Caesar, Hannibal, Genghis Khan). Each has sources, a confidence rating and notes on how the numbers were picked.
- Heavy armor now blocks up to 80% of leftover damage (was 70%), so plate and bronze matter more.
- In battles, horse archers (cavalry with 10+ volleys) stand off and shoot until their arrows run out, then fight as cavalry; evading skirmishers run at charge speed.
- Known balance issues are tracked in `BACKLOG.md`.

**Milestone 7 — optional AI extras (needs an Anthropic API key)**
- **AI commentary**: on the duel verdict screen, "🎙 AI COMMENTARY" writes a play-by-play of the representative fight and a short "why it went this way".
- **Scout a warrior**: on the menu, "Add a Warrior" → type a name → the AI searches the web, fills in the stats, checks the file against the same rules as `npm run validate`, and saves `data/warriors/<id>.json`. Always eyeball the numbers after.
- Both use Claude Opus 5.5 through a tiny server built into `npm run dev` (`server/`). The key stays on your computer and is never sent to the browser. With no key, the AI buttons simply don't show.
- If the main model declines a request, the API automatically retries it on a fallback model (server-side fallbacks).
- Usage is billed to your Anthropic account: roughly a few cents per commentary, more for scouting because of web searches.

### Turning the AI extras on (Windows PowerShell)
1. Get a key at https://platform.claude.com (Settings → API keys). If you have the `ant` CLI, `ant auth login` works instead of a key.
2. In the project folder, create the `.env` file (it is git-ignored, so it never gets pushed):
   ```powershell
   Set-Content .env "ANTHROPIC_API_KEY=paste-your-key-here"
   ```
3. Restart the app with `npm run dev`. The AI buttons appear. They only work in `npm run dev`, not in a static build.

See `HANDOFF.md` for the full plan and next milestones.
