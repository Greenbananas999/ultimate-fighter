# How armies move and keep together

The rules regiments follow in a battle, and why. The code is `src/sim/ranks.ts` (who stands where, who marches at whom), used by `line.ts`, `battle.ts`, `command.ts` and `staff.ts`. The numbers are in `src/sim/balance.ts` under KEEPING TOGETHER.

**Standing rule: when choices are otherwise equal, pick the more realistic one.** Change these guidelines when better evidence turns up, not to make one battle come out right.

## Short answer

Main battle lines stayed together. Lines did drift, bend and open gaps, but a gap was a danger, not a tactic: it is how Mantinea, Pydna, Gaugamela and Chickamauga were decided or nearly lost. Regiments wandering off to fight on their own, as they used to do here, was not normal.

## The guidelines

1. **The line is one body.** Neighbours keep a small gap, about 10 m for a phalanx and 20 m for flexible troops. (Maniples 10 to 20 m apart is one modern estimate [1]; Napoleonic battalions about 16 m [2].)
2. **Go straight ahead and fight whoever is in front.** A regiment does not cross the field for a more tempting target. Once a battle line was fighting, generals could hardly redirect it [3].
3. **March level.** Whoever gets ahead slows down, then halts for the rest. Caesar's men stopped half way at Pharsalus to get their breath and order back [4]; long Napoleonic lines halted often to straighten [2]; Spartans marched slowly to flutes to keep step [5].
4. **Men with shields drift right.** Each edges behind his neighbour's shield, so the whole line slides. Thucydides says all armies did it [5]. Steadier troops drift less.
5. **Gaps are closed.** Neighbours edge together, and the second line steps in. Vegetius says the line is broken where it gapes or bends [6].
6. **The second line follows close behind.** Romans about 75 to 90 m [1], Napoleonic lines 100 to 400 paces [2], Civil War lines a couple of hundred yards [7]. The game uses 60 m because its field is small.
7. **Win, then come back.** Foot that beats its enemy returns to its place. English who chased the Normans at Hastings were cut off and killed [8]. Victorious troops can still get out of hand (`pursuit.ts`).
8. **Horse keep to the wings** and move up as the line does. Their charges are free, as before.
9. **Light troops screen, then fall back.** Foot in the line does not chase archers or horsemen it cannot catch.
10. **Small armies are one body; big ones split into parts.** At Cowpens (about 1,900 against 1,150) there were still three ordered lines, and the side that came on as a crowd lost [9]. Big armies split into wings, "battles" and brigades, each of which kept together. A flanking column sent out by the general acts on its own until it has fought.
11. **Turn only for a real threat.** A fighting regiment bends its front a little, and turns right round only for an enemy on its flank. It turns in on a neighbour's enemy once its own front is clear. Muskets fire up to 45 degrees to the side without the line moving.
12. **Reserves go to trouble, the front line stays put.** Taking a division out of the line at Chickamauga let Longstreet through the hole [10]. Between fights the whole army can take up a new front together.
13. **One straight front.** The first line forms up on one straight line, level or at a slight slant, whatever the plan says, and marches and fights on it. Neighbours in a fight pull a bent line straight again, and a regiment that is winning does not push far ahead of its neighbours.
14. **Nobody goes deep alone.** Foot may go only a little past its own front line or up to the enemy's. Horse may go a little past the enemy's line to hit it from behind, and a bit further when chasing beaten men. Anyone further out comes back. Guideline 17 has the one exception.
15. **Reserves wait, but not all day.** Holding men back was normal: at Leuthen Frederick refused his left and kept a reserve that joined later [11]. Leaving them idle to the end was a mistake: McClellan used less than three quarters of his army at Antietam and is still blamed for it [12]. Once the lines have fought for a while, waiting regiments and horse are sent in; a defender and a true reserve wait longer.
16. **Squares only for armies that used them.** They were everyday drill against cavalry in the Napoleonic wars, rare in the American Civil War [13], and no battlefield use turned up for the American Revolution, where foot met horse with volleys in line [14]. A regiment needs `"square": true` in its army file, and forms one only when cavalry is really riding at it and no enemy foot is close.
17. **Horse beats horse first, then takes the line from behind.** Horse on the wings goes for the enemy's horse and helps friends already fighting it. Once none is left near, it may ride round the end of the enemy's line and right behind it, as Hasdrubal did at Cannae [15]. Fresh foot standing guard on that flank (Caesar's hidden line at Pharsalus [4]), or riders who have lost heart, stop it.
18. **Being surrounded is worse than being hit.** Foot attacked from two directions is too crowded to use its weapons, as at Cannae [15], and foot that hears fighting behind it loses heart (`surround.ts`).
19. **Light troops don't stand toe to toe with the line.** Caught by formed foot, they slip back through their own, as long as there is some of their own foot to take over.
20. **Most men die running, but not from muskets.** Beaten ancient armies lost about three times as many as the winners [16], so the pursuit kills more than the fight. A regiment can only cut down so many, though. Musket armies seldom ran a beaten enemy down: "night and the fatigue" stopped them at Brandywine [17], and bayonets caused under 1 wound in 100 in the Civil War [18].
21. **Foot marches on through its own guns.** The guns stand well apart, so a line doesn't stop or go round them.

## What is evidence and what is judgement

- Good evidence: lines kept together, gaps were dangerous, drift to the right, second lines and reserves, halts to straighten up.
- Judgement: almost every exact number. Sources seldom give any, and the game squeezes a field of kilometres into 1300 by 900 m.
- Also judgement: leaving squares out for Frederick's Prussians and for the Civil War armies, and how long a reserve waits.
- Partly inference: guideline 10. No source found compares small and large battles directly.

## Sources

1. Triplex acies: https://en.wikipedia.org/wiki/Triplex_acies and https://www.karwansaraypublishers.com/gb_army/legion_formations_update/
2. Napoleonic infantry tactics: https://www.napolun.com/mirror/napoleonistyka.atspace.com/infantry_tactics_4.htm
3. Devereaux on battlefield command: https://acoup.blog/2022/06/03/collections-total-generalship-commanding-pre-modern-armies-part-ii-commands/ ; Sabin, The Face of Roman Battle: https://www.gwern.net/doc/history/2000-sabin.pdf
4. Pharsalus: https://www.livius.org/articles/battle/pharsalus-48-bce
5. Thucydides 5.70 to 71 (Mantinea): https://fgh.perseids.org/read/greekLit/tlg0003/tlg001/1st1K-eng1/5.70.1-5.71.3
6. Vegetius: https://facultystaff.richmond.edu/~wstevens/history331texts/Vegetius.html
7. Civil War infantry: https://en.wikipedia.org/wiki/Infantry_in_the_American_Civil_War
8. Hastings: https://penelope.uchicago.edu/~grout/encyclopaedia_romana/Britannia/anglo-saxon/hastings/shieldwall.html
9. Cowpens: https://en.wikipedia.org/wiki/Battle_of_Cowpens
10. Chickamauga: https://en.wikipedia.org/wiki/Battle_of_Chickamauga
11. Leuthen: https://en.wikipedia.org/wiki/Battle_of_Leuthen
12. Antietam: https://en.wikipedia.org/wiki/Battle_of_Antietam
13. Squares: https://en.wikipedia.org/wiki/Infantry_square
14. Foot against horse in the Revolution: https://allthingsliberty.com/2014/02/infantry-vs-cavalry
15. Cannae: https://en.wikipedia.org/wiki/Battle_of_Cannae
16. Krentz, Casualties in Hoplite Battles (winners about 5%, losers about 14%): https://grbs.library.duke.edu/article/viewFile/5321/5325
17. Brandywine: https://ushistory.org/brandywine/thestory.htm
18. Bayonet wounds: https://www.civilwarmed.org/bayonet-wounds-in-the-civil-war/

Gaps elsewhere: Polybius 18.28 to 32 on phalanx and legion, https://sourcebooks.web.fordham.edu/ancient/polybius-maniple.asp ; Pydna, https://en.wikipedia.org/wiki/Battle_of_Pydna ; Arrian on Gaugamela, https://iranchamber.com/history/achaemenids/arrian_battle_of_gaugamela.php
