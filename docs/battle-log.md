# The battle log

Every fight in the app is written into a small SQL database on your own computer, so that warriors, teams, units and armies can be balanced on real numbers. Nothing is sent anywhere.

- **Where:** one file, `battles.db`, in the folder `.clash-of-ages` in your home folder (on Windows `C:\Users\<you>\.clash-of-ages\`). It is outside the project so that OneDrive doesn't upload it after every fight, and a fresh copy of the project keeps it. To put it somewhere else, set `BATTLE_LOG` to a full file name.
- **When:** only while the app runs with `npm run dev`. The command-line scripts don't write to it, because they are often used to try things out.
- **Needs:** Node 22.13 or newer (`node -v`). With an older one the app works as before, and the terminal says once that nothing is logged.
- **Looking at it:** `npm run stats`, or any program that opens SQLite files, such as DB Browser for SQLite.
- **Starting over:** close the app and delete the folder `.clash-of-ages`. It holds nothing else. (SQLite keeps two small helper files beside `battles.db` while the app runs.)

## Reports

```bash
npm run stats                 # every mode, in short
npm run stats -- duel         # one mode in full: duel, squad, battle, firefight or front (add --all for every line)
npm run stats -- --now        # only fights fought with today's rules
npm run stats -- --sql="select mode, sum(runs) from fights group by mode"
```

Win rates are worked out against each opponent first and then averaged, so playing one match-up ten times doesn't tip the scales. A draw counts as half a win. With few opponents a win rate says little: look at the "opponents" column.

## What is kept

| Table | One line for | What is in it |
|---|---|---|
| `fights` | each batch or watched fight | mode, both sides (`a` and `b`), who won how often, average length, map, terrain, weather, distance, seed, who made the plans |
| `fighters` | each man, regiment, squad or division in it | men, lost, dead, kills, damage, how often it broke, health left |
| `weapons` | each weapon that was used (duels, squads, firefights) | attacks, hits, damage, kills |
| `runs` | each single battle or firefight in a batch | seed, winner, length, how it ended, ground, weather, losses |
| `numbers` | each version of a fighter's stats | his full numbers as they were in that fight |

- `side` is 0 for `a` and 1 for `b`. `fighters` and `weapons` are **added up over all the runs**: divide by `fights.runs` for one fight. `men` is for one fight. In `runs`, `winner` is empty for a draw.
- **`kind`**: `odds` is a batch fought on paper, `watched` one fight on screen, `seeding` a bracket ranking its teams, `dice` a bracket match as it was shown.
- **`fair`** is 0 when something besides the fighters decided it. That is so for `dice`: the dice pick the winner, and the weaker team always gets at least a 5% chance (10% before 29 December 2026). Leave those out when balancing (`npm run stats` does). The odds behind each match are logged separately and are fair.
- **`rules`** is a fingerprint of everything in `src/sim/`, so fights from before and after a balance change can be told apart. Comments don't change it. A changed warrior or army shows in `numbers` instead.
- **`a_planner`, `b_planner`**: `ai`, `standing` (built-in orders) or `history` (what they really did). An AI's good or bad plan says as much about the plan as about the army, so the army report uses standing orders only.
- `mode` also has `history` (History Lab) and `front-firefight` (a clash inside a Front battle, between worn-down battalions). They are kept apart because the sides are not meant to be even.
- One man against one man is always logged as `duel`, also inside a bracket, because it goes by the duel's rules. A single fight between two squads is `squad`. Only its odds are logged, not the one fight that was shown.
- In battles `kills` are killed and wounded together. Duels keep totals and not each of the 1,000 fights: `seed` is enough to fight them all again with the same rules and numbers.
- A Front battle is logged when it reaches its end. Fights you skip or leave are logged too, because they are worked out before they are shown.

## How it works

The page turns a result into an entry (`src/log/entries.ts`) when it has nothing better to do and hands it to the local server, which checks it (`src/log/schema.ts`) and writes it (`server/battleLog.ts`). If anything goes wrong the fight goes on as if nothing happened. The counting is done in the sims (`src/sim/tally.ts`) and never changes a result.
