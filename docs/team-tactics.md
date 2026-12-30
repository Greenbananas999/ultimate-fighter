# Team tactics in squad duels

Three or more men who carry the same kind of thing fight together, whatever army or century they come from. A Redcoat, a
Confederate and a Samurai Musketeer make one firing line. Keep this file in step with `src/sim/squad/tactics.ts`, `halves.ts` and
`ragged.ts`. Every number is under `TACTICS` in `src/sim/balance.ts`.

![Team tactics](team-tactics.jpg)

## Who fits where

It goes by gear, worked out in `src/data/tactic.ts`, so a new warrior needs nothing in his file.

| Group | Who | What they do | What it is weak against |
|---|---|---|---|
| **Shield wall** | Anyone with a shield | Lock shields and walk forward. Neighbours make a man harder to hit from the front. Every few seconds they all shove. | Bullets go through. An enemy at its side for one to five seconds breaks it, depending on discipline. |
| **Firing line** | A slow gun with one shot: musket, matchlock, rifle musket | Line up, hold fire, shoot within about a second of each other. Then load again if there is time, or charge. | Loading takes long, and archers shoot faster. |
| **Arrow volley** | Anyone with a bow | Stand back, wait for the slowest, and loose together. | Shield walls stop two arrows in three. Once somebody is near, every man looks after himself. |
| **Cover fire** | A modern gun, or an early one that fires many times | Split into two halves. One shoots while the other runs to better cover, and every five seconds they change places. | It needs something to hide behind. |
| **Wild charge** | No shield, no bow, no long gun | Come on together and all run in from nine metres. The first blow is harder and helps to break a wall. | Not used against guns. |

- A team uses what most of its men fit into. A man with a shield and a bow counts for both; if it is a tie he stands in the wall.
- The others on the team stand on the wings and keep enemies off the sides.
- Against modern guns nobody lines up in the open except a firing line, which fires once and then looks for cover.
- The Scottish Highlander has a shield, but `"tactic": "charge"` in his file, because the Highland charge is what he was famous for. That
  field is only for such exceptions.
- Pirates with a brace of pistols (the Caribbean Pirate and Blackbeard) have no tactic: they do better alone, from behind cover.

## Discipline

How soon a group breaks depends on how disciplined it is: the average training of its men. Every time one of them falls, the rest may
stop fighting as one. With the best men that happens one time in twenty, with hardly trained ones about two times in three. Discipline
also decides how long a shield wall stands an enemy at its side. Once broken, every man fights for himself. Chargers who lose their nerve run in too early.

In 80 fights, five Old Guard broke in 3% (against Samurai Musketeers) and five Confederates in 35%. Five Spartans held their wall
until 1.5 men were left on average (against Romans), and five Florida Men with trash can lids broke with 3.6 left.

## Nobody is a machine

Men who fight as one are still a little out of step (`src/sim/squad/ragged.ts`, numbers under "Nobody is a machine" in `TACTICS`). The better
a man is trained, the smaller his mistakes: the best are out by a bit under half as much as men with hardly any training.

- **Marching:** each man starts, stops and turns up to half a second after the line, drifts up to a foot out of his place and back
  again, looks about a little, and has a stride of his own. With an enemy in front of him he minds his place.
- **Blows:** the first comes when he sees his chance, and the time between his blows is never quite the same.
- **Volleys, arrows, shoves and charges:** each acts on the order in his own time. Most are quick and now and then one is late. With
  Redcoats the last musket goes off about half a second after the first, with the less drilled Continentals about three quarters.

On average nobody gets stronger or weaker by it: over fifteen opponents the teams below won within four points of what they won before.

## What it is worth

Average wins of five of a kind against fifteen other teams of five (40 fights each), with tactics off and on for **both** teams:

| Group | Five of | Off | On |
|---|---|---|---|
| Firing line | British Redcoat | 48% | 54% |
| Firing line | Continental | 21% | 25% |
| Firing line | Old Guard | 60% | 65% |
| Firing line | Union infantry | 33% | 46% |
| Firing line | Samurai Musketeer | 49% | 50% |
| Shield wall | Roman Legionary | 44% | 52% |
| Shield wall | Spartan | 63% | 59% |
| Shield wall | Viking Huscarl | 36% | 43% |
| Shield wall | Zulu | 35% | 39% |
| Shield wall | Persian Immortal | 65% | 55% |
| Arrow volley | Samurai (bow) | 68% | 58% |
| Arrow volley | Mongol | 47% | 42% |
| Wild charge | Viking Berserker | 11% | 10% |
| Wild charge | Landsknecht | 47% | 46% |
| Wild charge | Scottish Highlander | 37% | 36% |
| Cover fire | American Rifleman, 1944 | 97% | 97% |

Archers lose a little because more of their enemies now have a shield wall. A difference of three points or less is luck.
Add `--no-tactics` to `npx tsx scripts/squad.ts` to see a match-up without them, and `--log` to see when they form, fire, shove and break.

Tried and dropped: spearmen without a shield in a second rank behind the wall. The wall got narrower, was got round sooner, and won less
than with those men on its wings.

## What is history and what is a guess

- **Muskets** were aimed at a mass of men at under about 80 metres, and a good soldier fired three or four rounds a minute. Our field is
  smaller and our men load faster than that, or there would be one shot in a fight. [1]
- **Shoulder to shoulder:** the Greek phalanx gave each man just under two metres, or half of that in close order. It walked, it was weak at its
  sides, and it lost its order when it gave chase. [2] The game treats a phalanx and a shield wall as one thing.
- **The Sumerians** had a phalanx with large shields, on the Stele of the Vultures. Ours carries no shield, so he goes with the chargers. [3]
- **The Vikings:** the shield wall is in many old poems, but how tightly they locked their shields is disputed. [4]
- **Huscarls** were the household troops of the Danish kings. The Bayeux Tapestry shows English ones in mail and helmets with a nose guard. [5]
- **Five men are not an army.** Real lines were hundreds of men and many ranks deep. The shove, and men from different centuries drilling
  together, are for fun.

## Sources

1. [Brown Bess](https://en.wikipedia.org/wiki/Brown_Bess), Wikipedia
2. [Phalanx](https://en.wikipedia.org/wiki/Phalanx), Wikipedia
3. [Stele of the Vultures](https://en.wikipedia.org/wiki/Stele_of_the_Vultures), Wikipedia
4. [Shield wall](https://en.wikipedia.org/wiki/Shield_wall), Wikipedia, with Rolf Warming's doubts
5. [Housecarl](https://en.wikipedia.org/wiki/Housecarl), Wikipedia
