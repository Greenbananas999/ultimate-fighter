# Backlog

Known fixes and ideas, roughly in priority order. Tick them off as they land.

## Duel replay polish (3D)
- [ ] Blend between poses with easing instead of snapping.
- [ ] Steadier camera: no jumps when the gap between fighters changes.
- [ ] Real wind-up and follow-through on swings, thrusts and throws.
- [ ] Line up hit flashes, damage numbers and play-by-play lines with the moment of impact (they currently fire at the attack time).
- [x] Stop weapons clipping through bodies.
- [ ] Crossbow for the Han Halberdier: the duel has no crossbow drawing or reload yet.
- [ ] The AI warrior scout (`server/ai.ts`) only knows the older look words; tell it about the new helmets, shields and armour.
- [ ] More hairstyles and faces for the duel fighters (women fighters need a second body shape in `scripts/human/bake.py`).

## Duel balance
- [ ] Spears, bows and javelins soften opponents but almost never land the kill; most fights are decided at sword range.
- [ ] Viking Berserker loses ~90/10 to armored professionals (no mail + lower training).
- [ ] Aztec Jaguar Warrior loses 95/5 or worse to steel-armored fighters (obsidian vs metal); defensible, but harsh for a demo.

## Battle balance
- [ ] Hannibal loses to Alexander, Caesar and the Mongols nearly every time, on open ground with standing orders.
- [ ] The odds between other ancient armies are lopsided too: the Mongols beat Alexander about 7 times in 8, and Caesar beats the Mongols about 7 times in 8. 
- [ ] Monmouth is still too bloody (about 25% losses a side against 3 to 9% in reality), even with retreats, heat and nightfall. Musket fights probably kill too quickly.
- [ ] Brigade by brigade, Gettysburg losses often miss (Garnett lost 65%, the simulator gives him about 20%), though the two sides' totals are close.
- Note: the 3D battle scene itself is being improved separately; keep balance changes to `src/sim/balance.ts`, `src/sim/battle.ts` and army data.

- [x] Foot can chase archers round the field for minutes at the end of a battle without catching them.
- [ ] Keeping together (`docs/how-armies-move.md`) moved some odds: Caesar now beats Alexander about 4 times in 5, Wellington beats Napoleon 3 times in 8, and Longstreet beats Hancock 2 times in 3. In the History Lab Trebia slipped (6 of 12) while Issus and Pharsalus got better.
- [ ] Late in a battle, when regiments have broken, the lines still come apart more than they should.

## Battle realism, next steps
- [ ] Encirclement and the slaughter of a beaten army: surrounded men should have nowhere to run.
- [x] Add the opponents these armies really faced and check the simulator against battles with a known result (History Lab, 16 battles).
- [ ] Sieges such as Alesia: needs ditches all the way round a town.
- [x] Generals who break off, and nightfall.
- [x] Heat, rain, mud and thirst.
- [x] Ammunition carts, so muskets and archers can be resupplied.
- [x] Generals who only know what they can see.

## History Lab
- [ ] With the real orders, five battles go the wrong way: Cannae and Pharsalus (Hannibal and Caesar hardly ever win), Pickett's Charge (the charge works every time, even against the stone wall), and Issus and Munda (won about one time in three). Issus and Munda came out right before retreats and weather were added.
- [ ] Keeping the lines together left the overall marks about the same, but with the real orders Issus (4 to 1 wins in 12), Gaugamela (12 to 9) and Zama (8 to 6) slipped. Alexander's wedge into a gap is the likely thing to look at.
- [ ] Beaten ancient armies lose far too few men: about 4% dead at Cannae against 55 to 80% in the sources. Being surrounded, and the pursuit, should kill far more. Most musket battles are too bloody.
- [ ] Monmouth was a draw, but the simulator still nearly always names a winner.
- [ ] Run `npm run lab` and train the generals again after any change to the battle rules, then save the habits that hold up.
- [ ] Only Cannae, Issus and Pickett's Charge use measured maps so far. Make maps for the other 13 battles (`/add-map`), then name them with `"map"` in the battle file.
- [ ] More battles for the generals who only have one (Genghis Khan, Hancock, Scipio, Pompey): with one battle training can only copy, not learn.
- [ ] The AI coach has only been tried with a stand-in, never with real Claude answers.

## Firefights (WWII and later)
- [ ] Brécourt Manor is closer but still not right: Winters' plan wins 15 of 60 and a straight charge 2 of 60, but the real attack worked. A small picked force that surprises scattered defenders is still too weak in the model.
- [x] Smoke, engineers and artillery for the attacker. Attacks on a dug-in enemy with the same heavy weapons now win about one time in three (company) or one in five (battalion).
- [x] Vehicles look for a gate and don't park on hedges. Now and then two half-tracks still end up side by side with their sides touching.
- [x] Bazookas fire at machine gun nests, and a dead man's rockets are picked up.
- [ ] No mines or magnetic charges. Aircraft are missing too.
- [ ] AI colonels and captains have only been tried with a stand-in answer, not a real one from Claude.
- [ ] Battalion medics, supply and the other two battalions of the regiment are not on the field.
- [ ] Then modern Iraq: houses, body armour, night sights.
- [x] More armies: Soviet, British, French, Italian and Japanese (WWII), Korea, Vietnam, Afghanistan and Iraq, on seven kinds of ground.
- [ ] Not in the newer wars yet: helicopters and jets, mines, booby traps and roadside bombs, night fighting. They mattered a great deal, so the side that had them is a little too weak.
- [ ] In the jungle the big Japanese sections beat an equal US company more often than they should. Paratroopers and airmobile troops are not in.

## Real battlefields
- [ ] Walls, fences and weather are stored in each map file (`walls`, `sky`) but not used yet: the battle engine has to learn them first.
- [ ] Standing orders don't look at rivers before placing troops, so on Stirling Bridge some regiments start in the water. AI generals are told where the river runs.
- [ ] Troops don't look for a bridge or ford by themselves; they wade straight across. Even the sea can be waded.
- [ ] The heights are today's: railway banks, quarries and harbours made since the battle can show up.

## Armies
- [ ] Saladin beats Richard every time on open ground (10 of 10), and almost without loss. At Arsuf Richard's crossbows and close order kept a bigger army of horse archers off. The rules don't let foot shelter crossbowmen or knights.
- [ ] Vercingetorix and the other bigger armies win mostly on numbers. An "equal numbers" switch on the battle screen would make small armies such as Harold's or Henry's fair opponents for everyone.
- [ ] Napoleon beats Wellington about 9 times in 10, on hills too. The rules don't let a general hide his line behind a crest, and there are no Prussians to come and help.
- [ ] Joan of Arc never beat Henry V in 20 battles: her vanguard can't catch archers before they are ready, as it did at Patay.
- [ ] No movable stakes (Agincourt) or field fences (Nagashino) unless the ground has walls.

## Line infantry
- [ ] The gunpowder armies (about 12,500 men) lose to the full-size ancient armies (26,000 to 47,000). At equal numbers they beat Alexander, Hannibal and usually the Mongols, but Caesar's legions still have the edge.
- [x] Stone walls, fences and trenches.
- [x] No 1v1 duel warriors with muskets yet: the duel sim and the duel animations have no firearms.
- [x] Cover in gun duels.
- [ ] Guns in duels: no lying down and no grenades. With cover, a thrower or swordsman very rarely lunges faster than a man can run in the replay.
- [x] Guns in duels: more gunmen (samurai matchlock, cowboy, Napoleonic grenadier) and submachine guns.
- [ ] Guns in duels: a shotgun counts as one heavy shot, not a spread of pellets, and a silencer only changes how the shot looks. Ned Kelly's armour does not stop bullets better than the armour number allows.

## AI generals
- [ ] In mid-battle, generals react by built-in rules (gaps, flanks, holes, retreat). The AI itself only plans beforehand.

## Small gaps
- [ ] Main menu lists warrior cards but no army cards.
- [ ] Archive of past results is still a placeholder.

## The Front
- Somme: Allied losses run about 136,000 against 100,000.
- Bulge: both sides lose about half of what they really did, and the Germans don't reach Rochefort.
- Desert Storm: since the armies keep one line, the Coalition reaches its target in about 6 battles of 10 and seldom takes 73 Easting in time. In the rest nobody wins; Iraq never does.
- Desert Storm Firefights use American troops for every coalition unit. British, French and Arab battalions could be added.
- Not checked: replies from a real AI general, and how long one takes.

## Open questions for John
- Final app name ("Clash of Ages" is a placeholder).
- Any must-have matchups for the first demo?
- API key OK for the optional in-app AI features (Milestone 7)?
