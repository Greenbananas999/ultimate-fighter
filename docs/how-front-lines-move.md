# How front lines move and keep together

The rules divisions follow on the Front's war map, and why. The code is `src/sim/front/line.ts`, called every hour from `round.ts`. The numbers are in `src/sim/balance.ts` under FRONT, from BACKING to MOP_UP_REACH. For lines of regiments in older battles see `how-armies-move.md`.

**Standing rule: when choices are otherwise equal, pick the more realistic one.** Change these guidelines when better evidence turns up, not to make one battle come out right.

## Short answer

From 1916 to 1991 an army tried to keep one unbroken front. The line moved by bending: a push made a bulge, the troops at its sides lined the edges, and the ends either caught up or were pulled back level. A gap between two divisions was an emergency for whoever had it and an opening for whoever found it. Regiments scattered on both sides of each other's lines, as they used to be here, did happen in the first days of a breakthrough, but not for long.

## The guidelines

1. **The line joins up.** Each unit holds a stretch that meets its neighbours' stretches. The American manual draws the main line of resistance by joining the front edges of all the defence areas [1]; the German one wanted strongpoints "connected to form an uninterrupted belt" [2].
2. **Every stretch is watched.** A stretch with nobody within a step gets someone: reserves first, then the nearest unit that can be spared, and the main attack last. Spread thin, armies covered the space between units with fire and patrols [1][3], so a unit here watches the ground on both sides of it.
3. **A gap is closed at once.** The manual says to do it "without delay", using reserves [1]. At the Bulge a wooded gap of three miles between two of Patton's divisions was a serious worry, though the Germans never noticed it [4].
4. **Attack level with your neighbours.** Units moved from one line on the ground to the next and waited for each other [3]. Patton's 80th Division waited for the 26th "to come abreast" [4]. In 1991 Franks stopped two armoured divisions after 20 miles because they were too far from the 1st Infantry Division to help each other [5].
5. **The main attack may lead, but not alone.** It gets to stick out further than the rest. Past that it must widen the hole before it goes deeper. Red Army advice put holding and widening the flanks of a breakthrough first, because that is where the Germans hit back [6].
6. **An open flank matters only if someone can strike it.** With no enemy near, a spearhead goes much deeper. That is the left hook of 1991.
7. **Stick out too far and you go back.** A defender whose neighbours have gone falls back level with them. Men told to stand, and the garrison of a town, stay and may be surrounded, as Bastogne was.
8. **Troops cut off try to get home**, and the enemy sends someone back to deal with them. They do not wander about behind the lines.
9. **Empty ground goes to whoever is really there.** Ground nobody stands on is pulled both ways, by the troops near it and by whose ground lies around it. Dents and corners fill in, and the line moves up where the other side has left.
10. **A new line forms behind a broken one.** On the Somme, after Montauban fell, the Germans set up a new front from one village to the next within days [7].

## What is evidence and what is judgement

- Good evidence: joined-up lines, closing gaps with reserves, keeping abreast, guarding the flanks of a breakthrough.
- Judgement: every exact number, such as how far a spearhead may lead or how many steps away troops can be called from.
- Also judgement: using the same rules for 1916, 1944 and 1991. In 1991 there were real gaps in the desert between corps. The map draws one line there because that is easier to read, and because aircraft and scouts watched the gaps.
- Regiments covered less ground than the game lets them. A German division normally held 6 to 10 km [2], but at the Bulge American divisions held far more.

## Checking it

`npx tsx scripts/front.ts <battle>` prints how solid the line was: how many pieces the map is split into (2 is one perfect line, one piece for each side) and how many units are cut off, on average. Before these rules it was 4 to 5 pieces and 6 to 18 units.

## Sources

1. US Army Field Manual 100-5 (1941), defence: https://ibiblio.org/hyperwar/USA/ref/FM/FM100-5/FM-100-5-10.html
2. US War Department, Handbook on German Military Forces, tactics: https://ibiblio.org/hyperwar/Germany/HB/HB-4.html
3. Field Manual 100-5 (1941), attack: https://ibiblio.org/hyperwar/USA/ref/FM/FM100-5/FM-100-5-9.html
4. US Army history of the Ardennes, chapter 21: https://www.army.mil/cmh-pg/books/wwii/7-8/7-8_21.htm
5. US Army history of the Gulf War, the ground offensive: https://webdoc.gwdg.de/ebook/p/2005/CMH_2/www.army.mil/cmh-pg/books/www/www8.htm
6. Red Army flank security: https://lonesentry.com/articles/ttt/russian-flank-security-red-army.html
7. Battle of Albert, 1916: https://en.wikipedia.org/wiki/Albert_1916
