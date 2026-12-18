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

## Battle balance
- [ ] Caesar beats Alexander ~95% of the time (wider line of legions wraps Alexander's flanks; Alexander's cavalry gets ground down and his flight shakes the whole army).
- [ ] Hannibal loses to every other army.
- Note: the 3D battle scene itself is being improved separately; keep balance changes to `src/sim/balance.ts`, `src/sim/battle.ts` and army data.

## Small gaps
- [ ] Main menu lists warrior cards but no army cards.
- [ ] Archive of past results is still a placeholder.

## Open questions for John
- Final app name ("Clash of Ages" is a placeholder).
- Any must-have matchups for the first demo?
- API key OK for the optional in-app AI features (Milestone 7)?
