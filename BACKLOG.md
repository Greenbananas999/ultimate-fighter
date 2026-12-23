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
- [ ] Caesar beats Alexander ~95% of the time (wider line of legions wraps Alexander's flanks; Alexander's cavalry gets ground down and his flight shakes the whole army).
- [ ] Hannibal loses to every army except the Mongols.
- [ ] Genghis Khan's Mongols (26,000, all cavalry) lose most battles, often on points at the 15-minute limit: horse archers now skirmish, but arrows don't kill enough to make up for the smaller army.
- [ ] Time-limit result compares men left standing, which favors bigger armies.
- Note: the 3D battle scene itself is being improved separately; keep balance changes to `src/sim/balance.ts`, `src/sim/battle.ts` and army data.

- [ ] After the formation movement change: Clinton now beats Washington every time (was about 2 in 3), and Hannibal always beats Genghis Khan (was close). Alexander against Hannibal and Union against Confederates got closer. Retune once movement and battle plans have settled.
- [ ] Foot can chase archers round the field for minutes at the end of a battle without catching them.

## Line infantry
- [ ] The gunpowder armies (about 12,500 men) lose to the full-size ancient armies (26,000 to 47,000). At equal numbers they beat Alexander, Hannibal and usually the Mongols, but Caesar's legions still have the edge.
- [ ] Battlefields have hills, woods and rivers, but no stone walls or trenches yet.
- [ ] No 1v1 duel warriors with muskets yet: the duel sim and the duel animations have no firearms.

## AI generals
- [ ] Generals plan before the battle only. They don't change their minds once it starts.
- [ ] Horse-archer battles still often run to the time limit.

## Small gaps
- [ ] Main menu lists warrior cards but no army cards.
- [ ] Archive of past results is still a placeholder.

## Open questions for John
- Final app name ("Clash of Ages" is a placeholder).
- Any must-have matchups for the first demo?
- API key OK for the optional in-app AI features (Milestone 7)?
