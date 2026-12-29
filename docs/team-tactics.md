# Team tactics in squad duels

Three or more men on a team who were trained to fight the same way do it together, whatever army they come from. A
Redcoat, a Continental and a Grenadier of the Old Guard make one musket line. Keep this file in step with
`src/sim/squad/tactics.ts`. Every number is under `TACTICS` in `src/sim/balance.ts`.

![Team tactics](team-tactics.jpg)

## Who knows what

A warrior's file says so: `"tactic": "volley"`, `"phalanx"` or `"shieldwall"`. Leave it out for everybody else.

| Tactic | Who | What they do | What it is weak against |
|---|---|---|---|
| **Musket volley** | Redcoat, Continental, Old Guard, Union, Confederate | Line up, hold fire until the enemy is close, shoot within half a second of each other. Then load again if there is time, or charge with the bayonet. | Loading takes long. Archers shoot faster. Quick guns: after one volley each man looks for cover. |
| **Phalanx** | Spartan, Hypaspist, Sumerian | Walk forward shoulder to shoulder. Each neighbour makes a man harder to hit from the front, and the spears strike together. | Slow to turn. An enemy at its side for three seconds breaks it. |
| **Shield wall** | Viking Huscarl, Anglo-Saxon, Norman | Locked shields stop most arrows and javelins. Every few seconds they all shove, which throws enemies back and off their stroke. | Bullets go through. An enemy at its side for four seconds breaks it. |

- It starts by itself. The set-up screen and the team card say when a team has one.
- The others on the team stand on its wings and keep enemies off its sides.
- Enemies try to get round the end of a wall.
- When a man falls the rest close up. With one man left, or once broken, everybody fights for himself again.
- When the enemy is down to half the line's number, a wall lets go and hunts down the rest.
- Nobody walks in a phalanx or a shield wall towards guns that fire quickly.

## What it is worth

Average wins of five of a kind against fifteen other teams of five (50 fights each), before and after:

| | Before | After |
|---|---|---|
| British Redcoats | 43% | 46% |
| Continentals | 20% | 23% |
| Old Guard | 59% | 56% |
| Union infantry | 31% | 38% |
| Confederate infantry | 21% | 26% |
| Spartans | 65% | 63% |
| Hypaspists | 60% | 68% |
| Sumerians | 11% | 12% |
| Anglo-Saxons | 48% | 61% |
| Normans | 64% | 71% |

A tactic helps, but doesn't turn a weak team into a strong one. The Viking Huscarl is new, at 56%.
Add `--no-tactics` to `npx tsx scripts/squad.ts` to see a match-up without them, and `--log` to see when lines form, fire, shove and break.

## What is history and what is a guess

- **Muskets** were aimed at a mass of men at under about 80 metres, and a good soldier fired three or four rounds a minute. Our field is
  smaller and our men load faster than that, or there would be one shot in a fight. [1]
- **The Greek phalanx** gave each man just under two metres, or half of that in close order. It walked, it was weak at its sides, and it lost its order
  when it gave chase. [2]
- **The Sumerian phalanx** is on the Stele of the Vultures, from about 2450 BC, with large shields. Our Sumerian carries none, so his phalanx
  covers him less. [3]
- **The shield wall** is in many old poems, but how tightly Vikings locked their shields is disputed. Some researchers think they fought in looser order. [4]
- **Huscarls** were the household troops of the Danish kings, Cnut's among them. The Bayeux Tapestry shows English ones in mail and helmets with a
  nose guard. [5]
- **Five men are not a phalanx.** Real ones were hundreds of men and many ranks deep. The shove of the shield wall, and the idea that men from different
  centuries could drill together, are for fun.

## Sources

1. [Brown Bess](https://en.wikipedia.org/wiki/Brown_Bess), Wikipedia
2. [Phalanx](https://en.wikipedia.org/wiki/Phalanx), Wikipedia
3. [Stele of the Vultures](https://en.wikipedia.org/wiki/Stele_of_the_Vultures), Wikipedia
4. [Shield wall](https://en.wikipedia.org/wiki/Shield_wall), Wikipedia, with Rolf Warming's doubts
5. [Housecarl](https://en.wikipedia.org/wiki/Housecarl), Wikipedia
