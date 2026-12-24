# Backlog

Known fixes and ideas, roughly in priority order. Tick them off as they land.

## Duel replay polish (3D)
- [ ] Blend between poses with easing instead of snapping.
- [ ] Steadier camera: no jumps when the gap between fighters changes.
- [ ] Real wind-up and follow-through on swings, thrusts and throws.
- [ ] Line up hit flashes, damage numbers and play-by-play lines with the moment of impact (they currently fire at the attack time).
- [ ] Stop weapons clipping through bodies.

## Duel balance
- [ ] Spears, bows and javelins soften opponents but almost never land the kill; most fights are decided at sword range.
- [ ] Viking Berserker loses ~90/10 to armored professionals (no mail + lower training).
- [ ] Aztec Jaguar Warrior loses 95/5 or worse to steel-armored fighters (obsidian vs metal); defensible, but harsh for a demo.

## Battle balance
- [ ] Hannibal loses to Alexander, Caesar and the Mongols nearly every time, on open ground with standing orders.
- [ ] The odds between other ancient armies are lopsided too: the Mongols beat Alexander about 7 times in 8, and Caesar beats the Mongols about 7 times in 8. Caesar against Alexander is about even.
- [ ] Monmouth is far too bloody (about 27% losses a side against 3 to 9% in reality): generals never break off a battle that is going nowhere, and night never falls.
- [ ] Brigade by brigade, Gettysburg losses often miss (Garnett lost 65%, the simulator gives him about 20%), though the two sides' totals are close.
- Note: the 3D battle scene itself is being improved separately; keep balance changes to `src/sim/balance.ts`, `src/sim/battle.ts` and army data.

- [ ] Foot can chase archers round the field for minutes at the end of a battle without catching them.

## Battle realism, next steps
- [x] Add the opponents these armies really faced and check the simulator against battles with a known result (History Lab, 16 battles).
- [ ] Sieges such as Alesia: needs walls and ditches.
- [ ] Generals who break off, and nightfall.
- [ ] Heat, rain, mud and thirst.
- [ ] Ammunition carts, so muskets and archers can be resupplied.
- [ ] Generals who only know what they can see.

## History Lab
- [ ] With the real orders, three battles still go the wrong way: Cannae (the Romans nearly always win), Pharsalus (Pompey nearly always wins) and Pickett's Charge (the charge usually works).
- [ ] Beaten ancient armies lose far too few men: about 6% dead at Cannae against 55 to 80% in the sources. Being surrounded, and the pursuit, should kill far more. Most musket battles are too bloody.
- [ ] Monmouth was a draw, but the simulator always names a winner.
- [ ] Run `npm run lab` and train the generals again after any change to the battle rules, then save the habits that hold up.
- [ ] Only Cannae, Issus and Pickett's Charge use measured maps so far. Make maps for the other 13 battles (`/add-map`), then name them with `"map"` in the battle file.
- [ ] More battles for the generals who only have one (Genghis Khan, Hancock, Scipio, Pompey): with one battle training can only copy, not learn.
- [ ] The AI coach has only been tried with a stand-in, never with real Claude answers.

## Real battlefields
- [ ] Walls, fences and weather are stored in each map file (`walls`, `sky`) but not used yet: the battle engine has to learn them first.
- [ ] Standing orders don't look at rivers before placing troops, so on Stirling Bridge some regiments start in the water. AI generals are told where the river runs.
- [ ] Troops don't look for a bridge or ford by themselves; they wade straight across. Even the sea can be waded.
- [ ] The heights are today's: railway banks, quarries and harbours made since the battle can show up.

## Line infantry
- [ ] The gunpowder armies (about 12,500 men) lose to the full-size ancient armies (26,000 to 47,000). At equal numbers they beat Alexander, Hannibal and usually the Mongols, but Caesar's legions still have the edge.
- [ ] Battlefields have hills, woods and rivers, but no stone walls or trenches yet.
- [ ] No 1v1 duel warriors with muskets yet: the duel sim and the duel animations have no firearms.

## AI generals
- [ ] Generals plan before the battle only. They don't change their minds once it starts.

## Small gaps
- [ ] Main menu lists warrior cards but no army cards.
- [ ] Archive of past results is still a placeholder.

## Open questions for John
- Final app name ("Clash of Ages" is a placeholder).
- Any must-have matchups for the first demo?
- API key OK for the optional in-app AI features (Milestone 7)?
