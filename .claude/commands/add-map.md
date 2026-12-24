---
description: Research a real battlefield and add it as a map with measured hills
argument-hint: <battle, e.g. "Battle of Hastings">
---

Add a real battlefield to Clash of Ages: **$ARGUMENTS**

1. If `data/maps/` already has it, stop and say so.
2. Read `SURVEY_RULES` in `server/maps.ts` and follow it: research the site on the web and write the survey JSON (positions in latitude and longitude) to a temporary file.
3. Build it: `npx tsx scripts/map.ts --build <that file>`. It fetches the real heights, fits rivers and hills to them and writes `data/maps/<id>.json`. Fix every line starting with `!`, and look hard at any hill that "hardly stands out": its position is probably wrong.
4. Validate: `npm run validate data/maps/<id>.json`.
5. Look at it in the app (Battle → REAL BATTLEFIELDS) and compare it with a published map of the battle: are the armies on the right sides, and do rivers, hills and woods lie where they should?
6. Report the confidence, what was guessed, and what has changed since the battle.
