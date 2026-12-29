# Clash of Ages — project conventions

A fun historical warrior/army battle simulator. Vite + TypeScript, no backend except the optional AI routes in `server/` (run inside `npm run dev`; they call the local `claude` CLI, or an API key from `.env` that never goes in `src/`). See `HANDOFF.md` for the full plan and milestones.

## Commands
- `npm run dev` — run the app locally
- `npm run validate [file ...]` — zod-validate warrior/army/map/company/battalion/front JSON (all files if none given)
- `npx tsx scripts/duel.ts <id> <id> [runs]` — headless test duel; `npx tsx scripts/matrix.ts` — win rates for every pair
- `npx tsx scripts/squad.ts <id[,id*N...]> <...> [runs] [--log] [--distance=30] [--no-tactics]` — duels between teams of one to five, for example `"samurai*3,shinobi" "spartan-hoplite*2"` (rules in `src/sim/squad/`)
- `npx tsx scripts/bracket.ts [2|4|8|16] [brackets] [runs per match] [--old|--guns] [--duels]` — headless brackets of the ready-made squads in `data/squads.json`, or of single warriors with `--duels` (rules in `src/sim/bracket/`)
- `npm run featured [-- <id> ...]` — re-checks the odds of the ready-made fights on the home page (`data/featured.json`); run it after changing duel or squad rules, or a warrior
- `npx tsx scripts/coverduel.ts <id> <id> [runs]` — gun duel with and without cover (rules in `src/sim/cover/`); add `--town=medieval|hamlet|ww2|iraq` to fight it from house to house (`src/sim/town/`), or `--map=noman` for one of the bigger maps with its own distance and cover (also in the squad script)
- `npx tsx scripts/battle.ts <army> <army> [runs] [--log]` — headless battles with win odds (and a play-by-play with --log)
- Add `--field=hill|river|woods|walls|mixed`, `--sky=clear|heat|rain|mud|fog,morning|noon|evening` or `--no-plans` to the battle script; `npx tsx scripts/plans.ts [runs] [field]` compares every pair with and without the built-in plans
- `npx tsx scripts/firefight.ts <company or battalion> <same> [runs] [--holds=nobody|a|b] [--platoon] [--support=none|mortars|tanks[,...]] [--ground=bocage|farmland|desert|jungle|hills|mountains|town] [--log]` — headless firefights, WWII to Iraq (`data/companies/`, and `data/battalions/` built from them; rules in `src/sim/modern/`); `npx tsx scripts/brecourt.ts [runs]` checks them against Brécourt Manor
- `npx tsx scripts/front.ts <battle> [runs] [--log] [--map]` — headless battles of whole divisions (`data/fronts/`, maps in `data/regions/`, rules in `src/sim/front/`), set beside what really happened
- `npm run history` — many battles set beside the historical record (add `-- 16 1/4` to run one quarter of the work)
- `npm run lab` — fight the historical battles and mark them against the record; `npm run lab -- <battle-id> [runs]` for one; `npm run lab -- train <general-id|all> [runs] [--save]` tunes generals' habits
- `npx tsx scripts/map.ts "<battle>"` — AI surveys a real battlefield into `data/maps/`; `--build <file>` builds from a survey you wrote. Add `--map=<id>` to the battle script to fight on one
- `npm run stats [-- duel|squad|battle|firefight|front] [--now] [--sql="..."]` — what the battle log says: every fight played in the app is kept in a database for balancing (`docs/battle-log.md`, `server/battleLog.ts`)
- `npm run typecheck` / `npm run build`

## Rules
- TypeScript strict mode. Small files. No over-engineering.
- All balance numbers live in `src/sim/balance.ts` with plain-English comments. The owner is not a math person: explain formulas in words.
- Sims must be deterministic from a seed (`src/sim/rng.ts`). Rendering only replays sim output and never changes outcomes.
- Army combat should be as realistic as possible: when choices are otherwise equal, pick the more realistic one. How regiments move and keep together follows `docs/how-armies-move.md`; keep that file and `src/sim/ranks.ts` in step. How the front line of whole divisions moves follows `docs/how-front-lines-move.md`; keep that and `src/sim/front/line.ts` in step.
- The squad duel's camera follows `docs/how-fights-are-filmed.md`; keep that and `src/render/squad/direct.ts` in step.
- Team tactics (shield wall, firing line, arrow volley, cover fire, wild charge) go by what men carry and follow `docs/team-tactics.md`; keep that, `src/data/tactic.ts` and `src/sim/squad/tactics.ts` in step.
- Every new warrior/army file must pass `npm run validate` and include `confidence`, `sources` and `notes`. Use `/add-warrior`, `/add-army` and `/add-map`.
- Generals live in `data/generals/`; armies and battles name them by id. Real battles are in `data/battles/`, and the stats of troop types shared by them in `data/troops.json`. Don't bend a battle file or the shared numbers to make one battle come out right.
- What each unit's flag and men look like is in `src/render/units/book/` (firefight flags in `src/render/units/modern.ts`); check them at `/dev/units.html` while `npm run dev` runs.
- The file name must equal the `id` inside it.
- Bad data files are left out quietly: no error in the UI, never a crash. The reason goes to the browser console and `npm run validate`.
- Original branding only. Don't use the TV show's name, logos, graphics or audio anywhere in the UI.
- A new mode, or a new way to fight in an old one, writes its results to the battle log (`src/log/`). Mark results that something besides the fighters decided with `fair: false`.
- After each milestone: update the README "What works now" section and commit.
