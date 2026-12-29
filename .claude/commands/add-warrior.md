---
description: Research a historical warrior on the web and add them as a validated JSON file
argument-hint: <warrior name, e.g. "Samurai" or "Hannibal's war elephant rider">
---

Add a new 1v1 warrior to Clash of Ages: **$ARGUMENTS**

Follow these steps in order.

1. **Pick the id.** lowercase-with-dashes (e.g. `samurai`, `viking-berserker`). If `data/warriors/<id>.json` already exists, stop and say so.
2. **Research.** Use web search for: era, origin, typical armor, the 2–4 weapons they really carried (at least one per range they could fight at), training and any famous edge (an "X-factor"). Prefer encyclopedias, museum pages and academic sources. Keep 2–5 URLs you actually used.
3. **Read the scale first.** Open 2–3 existing files in `data/warriors/` and keep the new numbers consistent with them. All stats and weapon numbers are 0–100:
   - `armor`: ~10 bare skin/cloth, ~40 leather/padded, ~70 bronze or mail plus shield, ~90 full plate.
   - `training`: ~50 levy or militia, ~75 seasoned warrior class, ~90+ lifelong professional.
   - `health`: 100 for a normal adult fighter. Only change it with a strong reason.
   - `tactic`: leave it out. How he fights together with others follows from his gear. Only for a man whose people fought differently (see `docs/team-tactics.md`).
   - Weapon `range`: `long` = thrown/shot, `mid` = spears and polearms, `short` = swords, axes, clubs, shields, `special` = odd stuff (fire, nets, poison).
   - Weapon `armorPiercing`: high for heavy points, picks and bows at close range; low for slashing edges and blunt bashes.
   - `"sneaks": true` only for lightly clothed spies, scouts and raiders. In a gun duel they creep from cover to cover and are harder to hit meanwhile; everyone else runs.
   - Guns need a `firearm` block on every gun: `lock` (`matchlock | flintlock | percussion | cartridge`), `shots` before reloading, `reload` seconds, `reloads` per duel (0 = never), `reach` in metres where a good shot still hits a man, `"pistol": true` for one-handed guns, and `burst` (2 to 6) for the bullets an automatic gun fires with one pull of the trigger. The gun is `range: "long"`; list its bayonet (`mid`) and butt or sidearm (`short`) as separate weapons. See `data/warriors/british-redcoat.json`.
   - `xFactors`: 1–3 items, `effect` one of `morale | attack | defense | speed | stamina | accuracy`, `value` between -25 and 25 (usually 5–12).
4. **Write the file** `data/warriors/<id>.json` exactly matching the schema in `src/data/schemas.ts` (see `data/warriors/spartan-hoplite.json` for a full example). Required:
   - `confidence`: `high` if well documented, `medium` for normal best guesses, `low` if sources are thin or legendary.
   - `sources`: the URLs from step 2.
   - `notes`: 2–4 plain-English sentences on how you picked the key numbers.
   - `history`: 40 to 55 words in plain English on who these men really were (where they came from, a famous moment, what became of them). It is shown while a fight loads. True facts only, nothing that could offend, and don't repeat the `blurb`.
   - `addedBy`: `"claude"`.
5. **Validate:** `npm run validate data/warriors/<id>.json`. Fix every problem it reports and re-run until it passes.
6. **Balance check.** Compare the new warrior's stats with the 2 most similar existing warriors (same era or same role). If any stat is more than ~20 points off from what those comparisons suggest, either fix it or explain why in `notes`.
7. **Test duel** (once the duel engine exists, i.e. `scripts/duel.ts` is present): run `npx tsx scripts/duel.ts <id> <existing-id> 1000` against one or two existing warriors. A 100/0 or 0/100 result is a red flag unless it's truly lopsided (e.g. unarmored vs full plate). Adjust and re-run if absurd.
8. **Check how he looks.** With `npm run dev` running, open `/dev/fighters.html?ids=<id>` (the fighter workshop) and look at him from the front, back, face and legs with every weapon. The look is guessed from his origin, armour and weapons; if anything is wrong for his time and place, add a `look` block to his file (every choice is listed in `LookSchema` in `src/data/schemas.ts`). For a garment, helmet, weapon or shield that doesn't exist yet, use the `make-duel-fighter` skill.
9. **Report** in a short summary: the stat line, weapons, confidence, the balance comparison and any test duel results.
