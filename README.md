# Clash of Ages

A historical warrior and army battle simulator with a dramatic "military lab" look. Pick two fighters, run the sim 1,000 times, watch who wins. ("Clash of Ages" is a placeholder name.)

## Run it

```bash
npm install
npm run dev        # open the URL it prints
npm run validate   # check every data file
npm run lab        # fight the historical battles and score them against the record
npm run stats      # what the battle log says about who wins too much
```

## Add content

In Claude Code, run `/add-warrior <name>` or `/add-army <name>`. Claude researches the fighter, writes the JSON into `data/`, validates it and balance-checks it against the existing roster.

## What works now

**Featured fights — for whoever opens the game for the first time**
![Featured fights](docs/featured.jpg)
- A big box at the top of the home page holds ready-made fights, one card at a time: five duels, six odd match-ups like 1 Navy SEAL vs 5 Samurai, and four brackets (blades, muskets, automatic guns, and teams of five). One click and they fight, with nothing to set up. Everything else on the home page is below it.
- The cards turn by themselves until the mouse is over the box. Arrows, dots and the arrow keys turn them too. "Set up my own" goes to the Duel screen.
- When a fight is over, the big button is the next one in the list, be it a fight or a bracket: three duels, the SEAL, then the first bracket. What has been watched goes to the back, so whoever returns sees something new first.
- The list is `data/featured.json`, in the order newcomers see it. All of them are picked to be close: `npm run featured` fights each one hundreds of times and says which have become lopsided. Run it after any change to the rules or to a warrior.
- The pictures on the cards are in `src/ui/featured/pictures/`. `scripts/portraits.mjs` takes the missing ones after a new fight is added. The code is in `src/ui/featured/`.

**Smoother duels and a steadier picture**
- Fighters circle each other at a walking pace with real steps instead of hopping sideways, and their feet keep up with their bodies in a lunge (`src/render/duelChoreo.ts`, `duelSteps.ts`).
- Poses flow into each other, so bodies, heads and arms no longer jolt between moves or when a man is hit (`playClip` in `src/render/duelPose.ts`). The overarm spear stab drives past the face, and the arm keeps its line when the man dodges or is struck in the middle of his own blow.
- A javelin leaves from the hand that threw it, and a weapon that meets a shield is pushed aside instead of flicked aside.
- Frame rate: a 1v1 duel sends about half as many drawing commands to the graphics card, everything is prepared before the fight starts so nothing stutters the first time blood or sparks appear (`src/render/warmUp.ts`), men and camera run on one steady clock (`src/render/smoothRun.ts`), and the cameras no longer jolt when a man falls or when they swing round a tree.
- The DETAIL button on the fight screen chooses how the men are drawn: FULL, PLAIN (simpler men in plain colours, the fastest on a slow computer, `src/render/squad/lighter.ts`) or AUTO. In full, all the men share one stack of cloth, leather and metal pictures, so a man is drawn in about 9 pieces instead of about 30 and looks the same (`src/render/squad/sheet.ts`). Auto draws them in full until the computer can't keep up, then plainly for the rest of that fight and from the start of later fights as big, so nobody changes his look back and forth (`src/render/detail.ts`). Men out of the picture are not worked out at all, and the picture is only made coarser if that actually makes it faster (`src/render/smoothRun.ts`).
- Press F2 during a duel or squad duel for a small readout of how smoothly it is being drawn on your computer: pictures a second, stutters, drawing commands and the graphics card in use (`src/ui/speedCard.ts`). F4 holds the fight still for a 20 second test that switches parts of the picture off in turn and lists the speed without each.

**Battle log — data for balancing**
- Every fight in every mode is written into a small SQL database on your own computer: who fought, who won, what each man, regiment and weapon did, where, and with which stats and rules. Nothing is sent anywhere, and there is nothing to install (it needs Node 22.13 or newer).
- `npm run stats` shows win rates, kinds of troops and weapons. Bracket matches decided by the dice are kept but left out of the win rates.
- What is in it and how to ask it questions: `docs/battle-log.md`.

**Sound — 1v1 duels and squad duels**
- Swords ring, shields thud, bows snap, guns fire and are loaded, men grunt, cry out and fall, and every footstep is heard on the ground it lands on. The recordings are of real weapons (`src/sound/CREDITS.md`).
- Each sound is planned from the same choreography as the picture (`src/sound/cues.ts`), so it falls on the moment the blow lands. What is heard depends on both weapons, the shield and the armor. In slow motion the sounds get deeper and longer, and pausing stops them.
- Sounds come from the left or right and fade with distance from the camera. A war drum opens each side's picture in the introduction and closes the fight. Between them only what is seen to move is heard: cloth and mail, a whirl of the hands, the winner raising his weapon. Men only cry out when they are hit. Feet and cloth step back for a moment when a blow lands, and a killing blow has extra weight. There is no background noise: only the fighters are heard, with a little echo that suits the place.
- The 🔊 button at the top of the screen turns it off, with a volume slider beside it. The choice is remembered.
- If the browser's sound stops by itself (new headphones, for example), the app starts it again. How loud each kind of sound is, and how each place echoes, is in `src/sound/levels.ts`. New fighters get their sounds from the names of their weapons (`src/sound/arms.ts`). `scripts/sound/build.py` cuts the sounds from the original recordings.
- Army battles, firefights and the Front are still silent.

**Duels — one fight or a whole bracket, from 1 on 1 to 5 on 5**
![Bracket](docs/bracket.jpg)
- Main menu → Duel. This one screen took the place of Duel, Squad Duel and Bracket. Choose the number of teams (2 for a single fight, or a knockout bracket of 4, 8 or 16) and how many fighters a team can have (1 on 1, or up to 5). The same man five times, five different ones or a mix, and the sides needn't be even (2v3, 1v5). The browser remembers the choice.
- One man against one man is always a real duel, in a bracket too: with the duel's own rules and camera, cover, and house-to-house fighting in the towns (`src/sim/bracket/fights.ts`). Everything else is a squad duel.
- The random buttons fill all places at once (`src/ui/bracket/fills.ts`), or click the cards: with 1 on 1 every click fills the next place. The ready-made teams of five are in `data/squads.json`. A man on his own goes by what he is ("Samurai"). Every other team gets a made-up name that hints at who is in it, like "Winged Hussars" or "Bare-Knuckle Whales", and no two in a bracket are alike (`src/ui/bracket/names.ts`; the words are in `nameWords.ts`, where a new warrior can be given his own).
- **A single fight** starts straight from that screen. Afterwards: a rematch with new dice, other teams, or the final stats. It goes by the plain odds, so the underdog wins as often as he does on paper.
- The draw is seeded (everybody first fights everybody a few times, and the strongest are kept apart), out of a hat, or in your own order.
- Every match is fought 300 times on paper for the odds (1 on 1: at least 1,000 times), and then a roll of 1 to 100 decides it: with odds of 60 to 40, a roll of 1 to 60 is a win for the first team. In a bracket the weaker team always has at least a 5% chance, so the favourite never has more than 95%. The numbers for that and for what counts as an upset are under BRACKET in `src/sim/balance.ts`.
- It is made for watching one fight after another: one big button (or Enter) goes on to the next, and while that loads you see the bracket with the last winner moving on, and the next two teams at a glance. A short piece of history tells who one fighter of each team, picked at random, really was (`history` in the warrior files). The fight loads behind that screen at once and begins by itself as soon as it is ready (after at least 4 seconds), with the introduction of both teams. The dice fall in secret, the fight shown is one that ends that way, and the odds come out only when it is over. The next match's odds are worked out meanwhile. If the dice pick a team that never won on paper, its blows are made to count for more until it does.
- The browser remembers the last bracket, so you can go on with it later. The rules are in `src/sim/bracket/`, the screens in `src/ui/bracket/`.
- `npx tsx scripts/bracket.ts [2|4|8|16] [brackets] [runs per match] [--old|--guns] [--duels]` plays brackets without the screen.

**Squad duels — up to five fighters a side**
![Squad duels](docs/squad-duels.jpg)
- They fight as a team (`src/sim/squad/`): shields go in front, bows and guns stay behind them, gunmen take turns so somebody always covers the man who moves, and a man goes to help a friend in trouble. Being set upon from the side or from behind is worse than from the front, and men in a crowd get in each other's way.
- It is a fight to the death: nobody runs, and the last team standing wins.
- **Team tactics** (`src/sim/squad/tactics.ts`, explained in `docs/team-tactics.md`): three or more men who carry the same kind of thing fight as one, whatever army or century they are from. Shields make a **shield wall** and shove. Muskets make a **firing line** and shoot together. Bows shoot an **arrow volley**. Modern guns give **cover fire** while half the team moves up. Men with big weapons and no shield make a **wild charge**. It starts by itself, and disciplined men hold together longer. They are never perfectly in step: each man marches, strikes and fires a moment before or after the next, and shuffles a little, the more so the less trained he is. The team card says what a team has, and new fighters fall into a group by their gear. To try it: the ready-made teams "Powder and Drums" and "Shields of the North".
- The replay (`src/render/squad/`) uses the same fighters, places and blows as the 1v1 duel. The camera is planned before the fight starts and works like a film crew's: `shots.ts` picks what to show, `direct.ts` decides where to cut, the lens and how the camera moves, and `angles.ts` where it stands. The rules come from how film makers shoot big fights (`docs/how-fights-are-filmed.md`): broad views of the whole field take turns with close shots of men trading blows; left stays left; cuts fall on the start of a swing and never in the middle of a blow; the camera runs beside men who advance and tightens on every killing blow; and it ends on the best fighter, then rises over the field. Nobody is watched close up while he only loads or waits. Slow motion is only for the biggest kills and the last one. The end screen lists every man's kills and damage and names the best fighter.
- A small card in the bottom left says who is in the picture (`src/render/squad/onCamera.ts`, `src/ui/squad/watchCard.ts`): one man with his team, health and what he is doing, or the two who are fighting with their health and weapons. When three or more fight close together, each gets one thin line with his name and health, stacked by team. On views of the whole field, and when you take the camera yourself, it shrinks to one line with how many of each team still stand.
- Everybody who dies gets his own death, as in the 1v1 duel. To keep ten detailed men smooth (`src/render/squad/lighter.ts`), men out of the picture are not drawn, small pieces of the same stuff are joined, and each man throws his shadow from one rough copy of himself. If the picture rate still drops below 50 a second, the replay is drawn a little less sharply.
- Numbers for team fighting are under SQUAD in `src/sim/balance.ts`. In towns, squads fight in the open square and not from house to house.
- `npx tsx scripts/squad.ts "samurai*3,shinobi" "spartan-hoplite*2" [runs] [--log] [--distance=30] [--no-tactics]` runs squad duels without the screen.

**The Front — whole divisions on a real map**
- Main menu → Front: the Bulge (1944), Kursk (1943), the Somme (1916) and Desert Storm (1991). Counters are regiments or brigades with their real names, moving hour by hour over a map made from measured heights, woods, rivers and roads.
- Two AI generals write new orders every round (half a day to a day). They only know about enemies their own troops or aircraft can see. Without Claude Code both armies follow the orders their real generals gave. You only watch.
- **One solid front line** (`src/sim/front/line.ts`, guidelines and sources in `docs/how-front-lines-move.md`): divisions attack level with their neighbours, reserves plug gaps, troops left sticking out fall back, cut-off regiments try to get home, and empty ground goes to whoever is really there. Pockets like Bastogne can still happen, but they are rare.
- The map stays clear while the battle plays and never stops for you. Once a round the most important clash appears as a small box in the bottom right corner, and goes away by itself at the end of the round. Click WATCH, or any burst on the map, and a battalion from each side fights it in 3D; the result goes back into the battle and the days after it are worked out again. News reports are off until you press NEWS, and then show in the bottom left corner.
- The end screen sets the result beside history. `npx tsx scripts/front.ts <battle> [runs] [--log] [--map]` runs battles without the screen. With the historical orders the Germans fall short at the Bulge and at Kursk, the Somme fails, and Kuwait City is usually freed, though the Coalition reaches its full target in only about six battles of ten. Losses are the right order of size but not exact: too many Allies at the Somme, too few on both sides at the Bulge.
- New for Firefight as well: American mechanized infantry of 1991, the Iraqi Republican Guard and Iraqi line infantry, with Bradleys, BMP-1s, T-55s and T-72s.
- Files: `data/fronts/` (the battles), `data/regions/` (their maps, made by `scripts/regions/build.py`), rules in `src/sim/front/`, map drawing in `src/render/front/`, screens in `src/ui/front/`, numbers under FRONT in `src/sim/balance.ts`.

**Milestone 1 — skeleton + data**
- Vite + TypeScript app with a lab-style main menu (Duel, Battle and Archive are placeholders for later milestones).
- zod schemas for warriors and armies (`src/data/schemas.ts`). Every file in `data/` is validated at load time.
- A broken or invalid data file is left out without a message in the app, and everything else still loads. `npm run validate` (or the browser console) says what is wrong with it.
- 4 warriors: Spartan Hoplite and Roman Legionary (hand-made), Samurai and Viking Berserker (added with `/add-warrior`).
- 1 army: Hannibal's Carthaginian Army (added with `/add-army`).
- `/add-warrior` and `/add-army` slash commands in `.claude/commands/`.

**Milestone 2 — duel sim (text only)**
- Main menu → Duel: pick two warriors, set terrain, weather, start distance, randomness, X-factor weight and number of runs.
- Runs 1,000 duels in a Web Worker (about 0.1 s), then shows win %, kills by weapon, average fight length and a play-by-play of a representative fight.
- Duel engine is tick-based and deterministic from a seed (`src/sim/duel.ts`). Every balance number is in `src/sim/balance.ts` with plain-English comments.
- Command-line checks: `npx tsx scripts/duel.ts <id> <id> [runs]` for one matchup, `npx tsx scripts/matrix.ts` for every pair.

**Milestone 3 — lab UI**
- Skippable fake boot sequence (once per browser tab).
- Duel flow: pick fighters from cards, with the tale of the tape (side-by-side stats, weapons by range, X-factors, confidence and notes) and the battle conditions on the same page → a loading screen with the tale of the tape and a little history of both fighters → the fight in 3D → final stats with win split, kills by weapon, fight-length chart and a play-by-play.
- The duel and army select screens can group their cards by continent, time period, fighting style, and armor (duels) or army size (battles), all on one page (`src/ui/grouping.ts`). Continent and period come from the optional `continent` and `year` in the data files.
- Random match-ups (`src/ui/random.ts`): the duel and battle screens have "Same type" (guns against guns, blades against blades; for armies, the same main troops) and "Anyone v anyone". Firefight has one button per unit size: battalion, company or platoon, from any war.
- Rematch, change conditions or pick a new matchup from the results.
- Spear fighters now back off to keep their point out front, and closing past a spear is slow, so spears soften opponents before the sword fight.

**Milestone 4 — battle mode (3D capsules)**
- Eight generals have more than one army, 44 armies in all: Alexander (Persia, India), Caesar (Gaul, Britain, the Civil War), Hannibal (Cannae, Zama), Napoleon (Egypt, Austerlitz, Friedland), Nobunaga (Okehazama, Nagashino), Richard (Arsuf, Jaffa), Washington (Trenton, Monmouth, Yorktown) and Wellington (India, the front-line brigades at Waterloo, the whole army there). They run from 2,400 men to 71,570. A general's armies share one file in `data/generals/`; `campaign` in the army file is the label on the card, and an optional `signature` is how the general fought that time. Two armies of the same general can fight each other.
- Main menu → Battle: pick two armies (Alexander, Caesar, Hannibal), optionally "Run 100 battles" for win odds, then deploy.
- Regiment-level battle engine (`src/sim/battle.ts`): light troops screen the front, cavalry on the wings waits for the lines to lock and then hits flanks and rears, spears punish cavalry, archers and slingers shoot until approached, legions throw a pilum volley before contact. Morale drops from losses, flank and rear attacks, nearby routs and losing the general; regiments break and run.
- Three.js battlefield (`src/render/battleScene.ts`): one capsule per 10 men in InstancedMeshes, mounted troops as horse-and-rider capsules, banners (gold for the general), cosmetic hills, arrows in flight, corpses left on the field, routing regiments scatter.
- HUD: pause/1×/2×/4×/8×, replay, army strength bars, live regiment cards with morale and state (in a drop-down for each side, closed at first), end-of-battle summary.
- Headless: `npx tsx scripts/battle.ts <army> <army> [runs] [--log]`.

**Battle visuals pass — realistic first, with a little drama**
- Soldiers are low-poly men with heads, shields and weapons (swordsmen, spearmen, bowmen, horse and rider) instead of plain capsules, lit by a low warm sun with real shadows, on a meadow ringed by woods under a hazy sky. Shadows switch themselves off on slow computers.
- Each man chases his own place in the ranks, so formations march, wheel and close up like people rather than sliding blocks. Shaken regiments visibly stand looser before they break.
- Charges lean in, speed up and kick up dust. On impact the shock ripples back through the ranks.
- Melee has a proper battle line: the two sides press against each other instead of passing through, front ranks strike in their own rhythm, steel glints, the fallen topple over where the fighting is.
- Routs: men go pale, turn and run their own way, the flag droops.
- Archers loose in volleys; arrows arc and stay stuck in the ground.
- Coloured ground markings under every regiment (front edge glows while fighting, a wedge points at the target while charging) so you can read the battle from far away.
- Camera: W A S D moves it, Q and E turn it, and it never shakes (WWII firefights too). Moving it turns FOLLOW off. FOLLOW keeps the fighting in view, click a regiment card to follow that regiment, WHOLE FIELD pulls back. HIGHLIGHTS eases into slow motion with a close-up and caption on the big moments (first clash, cavalry charges, the general breaking) at 1× and 2× speed. Space pauses.
- All of it is replay-only (`src/render/battle*.ts`): the sim and the results are untouched.

**Unit flags and real uniforms — battles and firefights**
- Every unit flies its own flag, outlined in its team color (blue or red). Known flags and badges are used where there are any: Caesar's legion emblems, the Takeda wind-and-forest banner, French regimental colors with their numbers, Union corps badges, Confederate battle flags, national flags in the firefights. The rest are made up to fit the people and the time. A gold star tops the general's flag, and the flag leans when a unit breaks.
- WWII German units carry the bar cross on the color of their branch, not the party flag.
- Men wear their unit's clothes, helmets, shields and weapons in real colors, march with moving legs, and elephants, chariots and cannon have their crews. Teams are told apart by the flag and the marking on the ground.
- In firefights the machine gunner, sniper, medic, radio man, engineer and leader each carry their own gear. A battalion seen from far away shows one flag per company.
- It stays light: one draw call per uniform and one for all flags, and far-off men are drawn with fewer shapes. With 24 regiments in view the whole field takes about half as many triangles as before.
- An army without an entry gets sensible made-up flags and clothes by itself. To give it real ones, add its lines to `src/render/units/book/`; see every flag and man at `/dev/units.html` while `npm run dev` is running. Emblems are from game-icons.net (`src/render/units/CREDITS.md`).

**Battles closer to the real thing**
- **Knowing when to stop** (`src/sim/retreat.ts`): generals weigh the battle as it goes and march off when it is lost, or when both armies are worn out and nothing is moving. The men in contact cover the rest, then slip away in a lull. A battle can end with no winner.
- **Time of day** (`src/sim/weather.ts`): one minute of battle stands for twelve of the day. The clock runs under the battle timer, the light fades, and night ends the fighting.
- **Keeping together** (`src/sim/ranks.ts`, guidelines and sources in `docs/how-armies-move.md`): the foot march as one line, straight ahead and level, waiting for stragglers. Shielded men drift to the right, neighbours close gaps, the second line follows and steps in, and winners come back to their place instead of chasing across the field. The first line forms and fights on one straight front, nobody goes deep behind the enemy's line alone, and waiting regiments are sent in once the lines have fought for a while.
- **Riders and changes of plan** (`src/sim/staff.ts`, `src/sim/command.ts`): orders that depend on how the battle is going travel by messenger (the gold riders) and take time. Generals fill gaps, guard flanks and push reserves through holes, as quickly as their tactics score allows. These decisions are built-in rules, not fresh AI requests.
- **Rallying** (`src/sim/rally.ts`): broken regiments can form up again if nobody chases them, but come back shakier. **Out of hand** (`src/sim/pursuit.ts`): victorious troops, horsemen above all, may chase too far or plunder the enemy camp.
- **Weather**: heat tires and fells men, rain spoils bows and flintlocks, mud slows guns and kills charges, fog hides armies until it lifts. Pick it, and the starting hour, on the battle screen.
- **Limited sight** (`src/sim/sight.ts`): hills, woods, fog, dusk and gun smoke hide troops. Regiments fight what they can see, and being surprised costs morale.
- **Ammunition** (`src/sim/supply.ts`): regiments running low send back to the camp for more. The spare stock is limited, and gone if the camp is lost.
- **Stone walls, fences and trenches** (`src/sim/field.ts`): cover from shots, harder to charge, slow to climb. Troops told to hold near one line up behind it and shoot over it without leaving it, and defending generals plan their line around a good one.
- The end screen says how the battle ended and lists its turning points. All the numbers are in `src/sim/balance.ts` with explanations.
- Headless: add `--sky=heat,noon` or `--field=walls` to `scripts/battle.ts`.

**Real battlefields**
- Battle → REAL BATTLEFIELDS: Pickett's Charge (Gettysburg), Cannae, Hastings, Stirling Bridge and Issus. Each shows a map, who stood where, how sure we are, what was guessed, and the sources. Any two armies can fight on any of them, including the 100-battle odds.
- ADD A REAL BATTLEFIELD: type a battle (or describe one). The AI researches the site on the web, then the program fetches the real measured heights and builds the map, moving rivers onto their valley floors and hill names onto the summits. Needs Claude Code and `npm run dev`. Also `npx tsx scripts/map.ts "<battle>"` and the `/add-map` command.
- Maps live in `data/maps/`: the survey (latitude and longitude, sources, notes) and the field built from it. A real battlefield of several kilometres is shrunk to the game's 1300 by 900 metre field, so distances are squeezed but the shape is right, and mountains are flattened.
- The walls and trenches on a map shelter troops, and with weather and hour left on AS IT WAS the battle is fought in that day's weather. Pick another to try something different.
- New ground: marshes, villages, bridges, roads (looks only), the sea, and rivers with real bends. Generals are told about all of it.
- Heights come from Terrain Tiles (Mapzen/Tilezen: SRTM, USGS 3DEP, ETOPO1 and others) on AWS open data.

**AI generals — a battle plan before every battle**
- Before a battle you see the War Council: both generals study their own army, the enemy and the ground, and their passing thoughts appear while they plan ("I should take the hill"). Then the battle is fought to their plans.
- Each general is played by the AI from a researched file on how he really fought (`style` in `data/generals/`): Alexander's hammer and anvil, Caesar's reserve lines, Hannibal's closing jaws, Genghis Khan's false retreat, and so on. They know what every weapon does, and what the other man is famous for, but never see his plan.
- A plan (`src/sim/plan.ts`) says where each regiment forms up, when it moves (at the start, when the enemy is near, when the lines are locked, when someone breaks), where it goes and whom it goes for. `src/sim/command.ts` carries it out. Both plans are explained on the end screen.
- "Show battle plans" appears once the War Council is over, and "☰ BATTLE PLANS" is there during and after the battle (it pauses while open). It draws every group's planned moves on a map, with its orders in plain words and the general's reason for them (`src/ui/battle/plans.ts`).
- Without AI, or if an answer can't be read, the general falls back on built-in standing orders in his own style (`src/sim/doctrine.ts`). The screen says so. "Run 100 battles" always uses standing orders, so it costs nothing.
- It uses the same AI setup as the other extras (see "How the AI is reached"). Each battle asks twice, once per general. "Same plans, new luck" asks for nothing new. `GENERAL_EFFORT` in `server/ai.ts` sets how hard they think.
- New battlefields: open plain, hills, river, woods, or all three, laid out fresh each time (`src/sim/field.ts`). High ground hits harder, climbing and wading are slow, fords are shallow, and woods ruin pikes and cavalry but shelter skirmishers. The numbers are in `src/sim/balance.ts` under BATTLEFIELD.

**History Lab — real battles, and generals who learn from them**
- Main menu → History Lab. 16 real battles (`data/battles/`): Granicus, Issus, Gaugamela, Hydaspes, Trebia, Cannae, Zama, Bibracte, Pharsalus, Munda, Indus, Long Island, Brandywine, Monmouth, Second Manassas and Pickett's Charge. Each file has the ground, both armies as they stood, what each general really ordered, and what the sources say happened, with a confidence rating and links. Cannae, Issus and Pickett's Charge are fought on their measured maps; the rest use simpler hand-drawn ground.
- A battle can be fought two ways. **Real orders** tests the simulator: if both sides do what they did, does it come out as it did? **Unguided** tests the general: he gets the same army, enemy and ground, but not the place, the enemy's name or the outcome. His own name and methods are still there, so a well-read AI may guess the battle.
- Every run gets a mark out of 100 for closeness to history: the winner, the losses, the key moments (who broke first, who was hit from behind) and how much the plan looks like the real one. The end screen of a watched battle shows the same comparison.
- **Train a general** fights all his battles unguided and tries changes to his habits (how he opens, where he strikes, how much he keeps back). Each change is also tested on a battle left out of the training, so you can see whether he learned something or only copied. Nothing is kept until you press Save, which writes to `data/generals/<id>.json`.
- **AI coach** does the same for the AI-written plans: he plans each battle blind, a coach compares that with what he really ordered and writes a few lessons, and he tries again. The lessons go into his briefing in every later battle.
- Generals now have their own files in `data/generals/`, shared by the armies and the battles. 12 real opponents were added, among them Darius, Porus, Scipio, Varro, Pompey and Howe.
- In the terminal: `npm run lab` marks every battle, `npm run lab -- cannae 20` looks at one, `npm run lab -- train hannibal-barca` trains one general (`all` for everyone, `--save` to keep it).
- **Generals who read the situation.** A general's file can now say when he dropped his usual plan (`adapts`: outnumbered, stronger in cavalry, high ground, a river and so on) and how long he fights on when it goes badly (`stand`). Darius attacks on open ground and defends behind a river, Caesar waits uphill when outnumbered, and Pompey stands still and rides round one flank. The built-in plans use it and the AI general is told it.
- **Where it stands:** marks average about 73 out of 100 with the real orders (60 before) and 67 when the generals plan for themselves (58 before). With the real orders the right side usually wins 13 of the 15 battles that had a winner. Cannae comes right about one time in three and Pickett's Charge hardly ever, Pharsalus is close to a coin toss, and Monmouth should be a draw but gets a winner. Beaten ancient armies still lose too few men, though far more than before.

**The Great War — trenches, wire, gas and the first tanks**
- Four new armies, each as a company and a battalion: Germany 1918, Britain 1917, France 1918 and Russia 1916 (`data/companies/` and `data/battalions/`). They sit in a World War I row on the Firefight screen and can fight each other or anyone from a later war.
- A trench belongs to the army, not to the ground. An army that dug in as a habit brings its own fire trench, support trench, communication trenches and belts of barbed wire wherever it fights, and no-man's-land between the two is pitted with shell holes. Troops who did not dig, such as the US Marines in Fallujah, get nothing, so a Great War company facing them still has its trench and they do not. The rules are in `src/sim/modern/trench.ts`.
- Over the top: a long bombardment first, then the waves climb out of the jumping-off trench a minute apart and walk, while the machine guns, mortars and snipers shoot from their own parapet and the engineers and tanks go early to open the wire. Men who press too close behind their own creeping barrage get caught by it.
- Wire stops men dead while they cut it, which takes each army its own time, shells tear gaps in it, and anything bulletproof flattens a path. A Mark IV is wide enough to cross a trench; a Renault FT is not, and has to find a way round.
- Gas shells lay clouds that drift downwind, spread and thin out. Men hear the alarm, mask up, and until they do they are hurt by it; masked men see and shoot worse and move slower. Gas rarely kills: it takes men out of the fight. It is a game rule only, in `src/sim/modern/gas.ts`, with its numbers under `GAS` in `balance.ts`.
- Tanks: the Mark IV in male and female versions, the A7V and the Renault FT with a 37 mm or a machine gun. Russia has none, because it fielded none of its own.
- The armies are not copies of each other. Germany keeps twelve MG 08s inside the battalion and three light guns in every company, and opens with a short, heavy, gas-laden bombardment. Britain has the brigade's Vickers, eight Stokes mortars and a creeping barrage on a timetable. France is the smallest and makes up for it with Hotchkiss guns, 37 mm infantry guns and a swarm of Renaults. Russia has four Maxims to a battalion, the weakest artillery of the four and no creeping barrage, and cuts wire by hand at night.
- These fights take far longer than a 1944 one, which is the point: a company attack on a held trench runs 10 to 15 minutes of fight time and usually fails, and two Russian companies grinding at each other can run nearly half an hour.
- Command line: `npx tsx scripts/firefight.ts british-infantry-1917 german-infantry-1918 20 --holds=b`, and the battalions by the same names with `-battalion-` in them.

**Firefights — from the Great War to Iraq, from a platoon to a battalion, squad by squad**
- The set-up screen works like the army screen: click a nation and a small box opens beside its card, with its type of unit, size, heavy weapons, whether it is dug in, and which side it fights for. The two sides can be different sizes. Add a nation by adding files; a company and a battalion with the same `nation` and `branch` are offered as sizes of one unit.
- Main menu → Firefight: a whole battalion a side (345 to 725 men), one company, or one platoon. Armies are grouped by war, and any two can fight, also from different wars:
  - World War II: United States and Germany (each on foot or in half-tracks), Soviet Union, Britain, France 1940, Italy 1941, Japan.
  - Korea: United States, China, North Korea. Vietnam: United States, North Vietnam, Viet Cong.
  - Afghanistan 1985: Soviet motor rifles in BMP-2s, mujahideen. Iraq 2004: US Marines, Fallujah insurgents. The mujahideen and insurgents only come as a company or a platoon.
- Seven battlefields: hedgerows, open farmland, desert, jungle, ridges, mountains and a town. "To suit them" picks one both armies fought on. Hills hide whatever is behind them and are slow to climb, in the jungle a man sees about 40 metres, and in town men fight from inside the houses.
- Grenade launchers, recoilless rifles, satchel charges, body armor and better medical care count where an army had them. Nobody surrenders in fights with the Japanese, the insurgents or the mujahideen.
- A battalion has three companies, each with its own captain. The colonel gives every company a job (attack, keep them busy, hold, or wait in reserve), sends in the reserve where a company breaks through or is in trouble, and has howitzers on the radio. The field is about twice as wide and twice as deep as a company's.
- Specialists: engineers who blow holes in hedges (one squad has a flamethrower), scouts, snipers who pick off leaders and gunners, and anti-tank guns towed by trucks. Vehicles: half-tracks, trucks, jeeps, armoured cars, a half-track with a short 75, and Panzer IVs beside the Shermans and StuGs. Men ride up, then get out before the shooting. Bullets go through thin sides; wheels need a gate to get through a hedge.
- Mortars lay smoke to hide an attack that is stuck, bazooka men fire at machine gun nests too, and fire along a line of men from its end does far more harm.
- In a battalion fight, click a company to follow it and open its list of squads. From far away the labels show companies, up close squads.
- The smaller fights: a US rifle company against a German grenadier company, or one platoon a side. Choose who is dug in, or have both attack.
- The unit is the squad, split into two teams that take turns to shoot and move. Every man is simulated and drawn, with his own weapon and ammunition, and he runs, kneels, lies down, gets pinned, is hit or gives up.
- Heavy weapons, chosen for each side: 60 mm and 8 cm mortars that find the range bomb by bomb, bazookas and Panzerfausts, two Shermans and a StuG III. Tanks shoot from the hedge, break holes in it, and get hunted if they leave their infantry behind. Rules in `heavy.ts` and `tank.ts`.
- Six rules drive it (`src/sim/modern/`): cover, pinning, fire and move, machine guns, falling back and rallying, and spotting. Their numbers are the `FIRE` section of `src/sim/balance.ts`.
- Each captain makes a plan first, by AI if it's set up, or a built-in one. The battle plans screen shows it on a map. The captains are invented men; squad sizes and weapons follow the 1944 tables, and the skill scores are judgement (see `notes` in `data/companies/`).
- Command line: `npx tsx scripts/firefight.ts us-rifle-1944 german-grenadier-1944 [runs] [--holds=nobody|a|b] [--platoon] [--support=none|mortars|tanks] [--log]`. Give `--support` two values, such as `tanks,none`, for different help on each side.
- Battalions work there too, such as `us-infantry-battalion-1944 german-grenadier-battalion-1944`. Each battalion fight takes several seconds.
- Known gap: `npx tsx scripts/brecourt.ts` replays the Brécourt Manor assault, and the paratroopers win far less often than their real success suggests.

**Battle rhythm — how men really fought**
- Hand-to-hand fighting comes in bursts. Two lines clash, then draw apart a few metres to catch their breath, throw javelins and shout, then go in again. Within the front ranks only about a third of the men press forward at any moment; the rest guard themselves.
- Every regiment tires: running, fighting and climbing wear it out, standing still brings some of it back. Tired men fight worse and break sooner. The blue bar on each card shows the energy left.
- Armies trained for it (the Roman legions above all) swap a tired regiment for a fresh one behind it in mid-battle.
- The dead stay where they fell, and fighting over them slows and disorders both sides. The wounded limp to the rear. The end screen counts the dead apart from everyone out of action.
- Most of the killing now happens when a side runs, as it did in real battles. When enough of an army has broken, the rest leave the field and are chased.
- Each regiment has four combat stats (0 to 100): **stamina**, **aggression**, **relief** (swapping tired for fresh) and **grit** (how much loss it takes before it shakes). They sit in a `combat` block in the army file. "Based on" says whether they rest on the unit's own record, on its people or army, or only on its type; hover a unit's name for the evidence.
- `npm run history` fights many battles and prints the results beside the historical record. The ancient battles land close (winners lose about 5 to 10% dead, losers 11 to 18%). Gettysburg comes out at about 36% lost a side (36% and 41% in reality). Monmouth is still too bloody at about 25% a side (3 to 9% in reality), though now it usually ends with one army marching off.
- "Run 100 battles" now shares the work between processor cores, and there is a 16× speed.
- The rules are in `src/sim/rhythm.ts`; the numbers are in `src/sim/balance.ts` under "The rhythm of close combat". The history behind them: https://claude.ai/artifact/S7RmmCZD6Wo9nau6xC6GSC

**Troop movement — real speeds, real drill**
- At 1× units move at real speeds: foot walks at about 1.2 metres a second, horse trots at about 3.7, and both go 1.8 times faster for the last rush. The two lines take a few minutes to meet, so use 2× or 4× for the approach. Most battles last 15 to 25 minutes, and none longer than 90.
- Every unit has three formation stats (0 to 100): **turning** (how smartly it wheels as one block), **flexibility** (how well it splits into smaller blocks) and **cohesion** (how well it keeps ranks and recovers from a scramble). They sit in a `formation` block in the army file; leave it out and the unit gets typical values for its type. The army select screen lists them in a drop-down under the armies.
- A regiment turns like a gate, and the man on the outer end never goes faster than marching pace. Flexible units make big turns in pieces: blocks march to the new line one after another. The phalanx can't, so it is slow to turn.
- Men can face about on the spot, but the unit is disordered for a while, and fights worse. The same goes for a unit caught halfway through changing front.
- The line stays level on the advance, units go round friends who are standing in the way, and the losing side of a melee gives ground a step or two at a time.
- Horse archers ride in, shoot, and ride off again. Once their arrows are gone they charge.
- The rules are in `src/sim/march.ts`; the numbers are in `src/sim/balance.ts` under "Moving in formation". The history behind them: https://claude.ai/artifact/CpZCjSnziGYF6sBKRnTRFm

**Cinematic duels — the 1v1 replay staged like a film fight**
- Fighters are jointed figures (hips, spine, head, two-part arms and legs) instead of capsules. Each warrior gets his own look worked out from the data he already has: colours, armour weight, helmet (Corinthian crest, kabuto, great helm, fur cap, jaguar hood…), shield, cape, beard and weapon models. A warrior file can override any of it with an optional `look` block; new warriors work with no extra effort (`src/render/duelLook.ts`).
- They fight like people: circling, stepping in to strike and back out of reach, feet that plant and step, lunges, overhead cuts, thrusts, shield bashes, bow draws and javelin throws. The defender parries, blocks with his shield, ducks, sidesteps or leans away on a miss, and staggers on a hit. Tired fighters breathe hard and drop their guard; wounded ones hunch.
- Temperament shows: drilled fighters salute and stand composed, wild ones roar and swing big, agile ones bounce on their toes. Each has a pre-fight flourish and a victory pose.
- The kill: time slows for the blow itself, the camera stays until the body is down, and then turns to the winner.
- Deaths: the killing blow decides how he dies (`src/render/duelDeath.ts`, with the numbers for each kind). A heavy blow throws him off his feet, a cut spins him round, a thrust brings him to his knees before he topples, others send him reeling back, drop him where he stands, or slump him behind his cover. Once his legs give way he is no longer posed: his body has weight and joints and falls by itself (`src/render/duelRagdoll.ts`), so no two falls are quite alike, and walls and cover stop it. His weapon and shield drop and settle beside him (`src/render/duelDropped.ts`). It is worked out once before the replay starts, so winding back shows the same fall.
- Director camera: a hero shot and name card for each fighter, over-the-shoulder shots while they close, a low circling two-shot for the fighting, push-ins on heavy hits. Drag the view to take the camera yourself; DIRECTOR hands it back. SLOW-MO can be switched off.
- Slow motion is planned ahead (`src/render/duelEdit.ts`, with its knobs at the top): always the killing blow, then critical hits, then a plain hit here and there, at least three to five seconds apart. It eases in before the blow and out again after it.
- In a long fight the camera takes a new angle during a breather, about every ten seconds. Far apart, it uses a longer lens over the shoulder so the enemy is more than a dot. A man who breaks cover is picked up just before he runs.
- A duelling ground of standing stones with torches, embers, long shadows and one of four moods (dusk, moonlight, misty dawn, storm light) picked from the fight's seed.
- Footwork: every step is planned before the replay starts (`src/render/duelSteps.ts`). A foot on the ground stays exactly where it is, the next one lands where the body is about to be, the hips move over the leg that carries him, and a lunge is one big step that lands with the blow. Going in fast they run with proper strides. The knobs are at the top of that file.
- Exchanges and breathers: the fighters trade two to four blows, break apart, prowl round each other, sometimes feint to test the other man, then close again. To make room for that the replay runs about 40% longer than the fight's own clock (the on-screen clock slows during a breather); the blows, their order and their results are untouched. The pacing knobs are at the top of `src/render/duelTempo.ts`.
- Active defence: a shield is punched out to meet a thrust and sweeps it aside, or thrown up overhead to catch a cut; blades parry high or beat a thrust wide. A stopped blow bounces off, the attacker is shoved back, and the fight carries on at full speed.
- Solid objects: weapons no longer pass through shields, blades or bodies. Before the replay starts each blow is rehearsed, so the fighters stand at the right distance for that weapon (a spear strikes from spear distance, a short sword from close in). As the blow lands the weapon is steered so its point arrives exactly on the shield, the parrying blade or the body, the sparks and blood come from that spot, and a blow that lands bites and is pulled back instead of swinging through. A collision check then keeps any weapon from poking through the other man's shield or body (`src/render/duelContact.ts`). A blow that hits a shield-bearer is one that got past his shield, so the shield is caught wide. Javelins and arrows that are blocked stop on the shield.
- The director holds every shot for at least two seconds (only a man shot down from far off cuts in sooner), and during the fighting the camera lets the pair circle in front of it instead of swinging round with every step.
- Still replay-only: who hits, for how much and who wins come straight from the sim (`src/render/duel*.ts`).

**Guns in 1v1 duels**

![The seven gun fighters, and a musket duel](docs/duel-guns.jpg)

- Seven new fighters: British Redcoat, Continental Soldier, Union Infantryman, Confederate Infantryman, Caribbean Pirate, American Rifleman (1944) and German Rifleman (1944). They can fight each other or any older warrior.
- A gun hits hard and nearly ignores shields and armor, but a musket gives one shot and then about 16 to 20 seconds of reloading, so most men fix on the bayonet and charge if the first shot misses. The rules are in `src/sim/duelGuns.ts`, the numbers in the "Guns in duels" part of `src/sim/balance.ts`.
- Flintlocks sometimes misfire, and far more often in rain. Percussion caps mind the wet much less, and modern cartridges hardly at all.
- Musket men come out roughly even with each other and win between about 25% and 70% of their duels against older warriors, most often 40 to 50%. The 1944 riflemen win about 85 to 100% against everyone older. Fights between men without guns come out exactly as before.
- In the replay they level the gun, fire with flash and smoke, and go through the real drill: tear the cartridge, prime, pour, ram. The camera moves in while they load. Muskets, rifles, pistols, bayonets, coats, hats and helmets are all modelled for this.
- New guns are one `firearm` block in a warrior file. `/add-warrior` and the AI scout both know it. In the fighter workshop add `&aim=1` or `&load=0.5` to see a man aiming or loading.

**20 more gun fighters, 59 fighters in all**

![The twenty new gun fighters](docs/duel-gunmen.jpg)

- Spanish Arquebusier, Samurai Musketeer, American Frontiersman, Old Guard Grenadier, Giuseppe Garibaldi, Wild West Cowboy, Buffalo Soldier, Ned Kelly, Mexican Revolutionary, Doughboy Trench Raider, IRA Volunteer (1919 to 1921), Prohibition Mobster, Red Army Submachine Gunner, Gurkha Rifleman, CIA Agent, Viet Cong Guerrilla, Spetsnaz Operator, US Navy SEAL, Taliban Fighter and Florida Man.
- **Automatic guns.** `burst` in the `firearm` block says how many bullets leave with one pull of the trigger (left out = 1). Every bullet takes its own chance to hit, and each is less likely than the one before because the gun climbs (`GUN_BURST_CLIMB` in `src/sim/balance.ts`). A man with two guns counts the burst when he picks one.
- In the replay, box magazines and drums are swapped, shells are pushed in, levers and pumps are worked and pistol slides move. The new guns are in `src/render/duelGunsModern.ts` and `duelGunsOld.ts`, the hand weapons in `duelWeaponsModern.ts`, the clothes, kit and hats in `src/render/human/modernwear.ts`, `modernkit.ts` and `hatsModern.ts`.
- The owner asked for a slight boost for the IRA Volunteer and a slight cut for the Taliban Fighter: about 5 points on a few numbers each, which moves their win rates by 1 to 3 points in a hundred. The files say which numbers.
- Against warriors without guns, the matchlock and long-rifle men win about 50 to 75% of duels, Florida Man about 67%, and the rest 77 to 100%. Older fighters fight each other exactly as before.

**12 more soldiers, 71 fighters in all**

![The twelve new soldiers, lined up and in duels](docs/duel-soldiers.jpg)

- Provisional IRA Volunteer (AR-15), North Korean Soldier, US Marine (Desert Storm), SAS Trooper (1980), US Soldier (Vietnam), Afghan Mujahideen, Finnish Sniper (1940), Japanese Soldier (WWII), German Stormtrooper (1918), Boer Commando, French Foreign Legionnaire (about 1900) and Iraqi Republican Guard (1991).
- Their guns are in `src/render/duelGunsArmies.ts`, their clothes, webbing and headgear in `src/render/human/soldierwear.ts`, `soldierkit.ts` and `hatsSoldiers.ts`.
- Against warriors without guns they win about 84 to 100% of duels. Against other gunmen, the men with bolt-action or single-loading rifles win about 49 to 55%, the Provisional IRA Volunteer 56%, and the men with automatic guns 70 to 78%.
- Not in yet: grenades are only drawn on the belt, the early M16's jamming is left out, and the Finn's snow camouflage helps him in every place, not only in snow.

**14 more fighters from missing eras, 85 in all**

![The fourteen new fighters: lined up, up close and in duels](docs/duel-fighters-gaps.jpg)

- Twelve fill gaps in time. Before 1300 BC, where there was nobody at all: Copper Age Hunter (about 3250 BC, the time of Ötzi), Sumerian Spearman (2500 BC), Kerma Archer (Nubia, 1700 BC) and Mycenaean Warrior (1400 BC). Then Shang Warrior (1200 BC) and Macedonian Hypaspist (330 BC). Between the Romans and the Vikings, and up to 1066: Sasanian Cataphract (260), Hun Warrior (450), Anglo-Saxon Warrior (Sutton Hoo, 625), Maya Warrior (750), Tang Guardsman (755) and Norman Knight (1066).
- Two the owner asked for: a Caveman (a Neanderthal with a stone-tipped spear and a club) and Florida Man (Melee), who left his guns at home and fights with a nine iron, a fishing gaff, a machete, a lawn flamingo and a trash can lid.
- Against the other warriors without guns, the Sasanian, the Macedonian and the Tang Guardsman win about 70% of duels, the Norman and the Anglo-Saxon 64%, the Mycenaean 58%, the Hun and the Kerma Archer 47%, the Shang and Maya warriors about 35%, the Caveman 27%, and the Sumerian, Florida Man and the Copper Age Hunter 17 to 20%. Older fighters fight each other exactly as before.
- Their pieces are in `worldwear3.ts` and `helmetsWorld3.ts` in `src/render/human/`, and `duelWeaponsWorld3.ts` and `duelShieldsWorld3.ts` in `src/render/`. Bows can now have their own shape (`bowShape`).
- The time period menu has a new first group, "Stone Age and Bronze Age".
- Guesses: how the Caveman fought and dressed, the bronze face on the Shang breastplate and the training of the three oldest. Nobody rides, so the Persian, the Hun and the Norman fight on foot.

**10 famous people, 95 fighters in all**

![The ten famous fighters lined up, and punches and kicks landing in duels](docs/duel-famous.jpg)

- Real people from history, each with a short true history on the loading screen: Mike Tyson (1988), Bruce Lee (1973), Lawrence of Arabia (1917), Theodore Roosevelt (1898), Annie Oakley (1889), Bass Reeves (1884), Doc Holliday (1881), Nakano Takeko (1868), Blackbeard (1718) and Miyamoto Musashi (1612). Garibaldi and Ned Kelly were already in.
- Fighting with bare hands is new (`src/render/duelFists.ts`): jabs, crosses, hooks, uppercuts, body shots and a side kick, a boxer's guard, slipping blows instead of parrying them, and fists that land on the head, the ribs or the shield. A weapon with "fist" in its name uses it, "hook" always throws the hook, and "kick" adds the kick.
- Also new: women (`"woman": true` in a fighter's `look`), nunchaku whose loose stick swings by itself, a sword in each hand, a side-by-side coach gun, a nickel-plated revolver, spectacles, boxing gloves, frock coats, hakama and a desert headcloth. The pieces are in `src/render/human/peoplewear.ts` and `src/render/duelWeaponsPeople.ts`.
- Tyson and Lee have boosted numbers, because fists against swords is no fair fight: each wins about 60% against warriors without guns and about 30% against gunmen. Musashi wins 74% and 30%.
- Two ready-made squads: Hall of Fame and Straight Shooters.
- Gaps: everyone is drawn at nearly the same height, women cry out with the men's recordings played higher, and the faces are general ones, not portraits.

**Taking cover in gun duels**

![Men with guns shooting, loading and running between logs, boulders and trees](docs/duel-cover.jpg)

- When either man has a gun and they start at least 9 metres apart, the ground has logs, boulders, old walls, trees and standing stones on it, and the fight is worked out in two dimensions (`src/sim/cover/`). Closer than that, and between men without guns, nothing has changed.
- They run for cover, duck, come up to shoot, load behind it, keep each other's heads down and work round the side. Men with swords and spears go from cover to cover and charge while the gun is empty. Each man only acts on what he has seen or heard, and trained, steady men hide and pick their shots better.
- When they move (`src/sim/cover/mind.ts`): a man settles in for a few seconds first, and leaves good cover only for a clearly better place, one that is closer or looks round the side of the enemy's cover, or to catch an enemy who is loading. He never goes back to cover he has left, never takes the enemy's, and never runs past him.
- Only the parts that show can be hit. A hit in the arm spoils his aim, one in the leg slows him. Stone stops everything, and a rifle can shoot through thin wood.
- Musket men win about 30 to 65% against warriors without guns, and modern automatic weapons nearly always win. Two 1944 riflemen now fight for about 20 seconds instead of 4.
- Everyone runs upright from cover to cover (`src/render/duelRun.ts`), with guns across the chest, swords and fists pumping, and spears level at the side. Six stealthy types creep there low instead: the Shinobi, CIA Agent, IRA Volunteer, Viet Cong Guerrilla, Mohawk Warrior and Copper Age Hunter. While they creep, four in ten hits miss them (`"sneaks": true` in the warrior file, `CREEPING` in `src/sim/balance.ts`).
- In the replay (`coverStage.ts` and `coverShapes.ts` in `src/render/`) they crouch, lean round trees and load on one knee, splinters and stone chips fly, and the camera runs along beside a man who breaks cover. The numbers are under `DUEL_COVER` in `src/sim/balance.ts`.
- `npx tsx scripts/coverduel.ts <id> <id> [runs]` compares a pair with and without cover, and `npx tsx scripts/coverpicture.ts <out.html> <id>:<id>:<seed>` draws a fight from above.

**Realistic duel fighters**

![The eight fighters before and after](docs/duel-fighters.jpg)

- The two men in a duel replay are now modelled on a real human body (free MakeHuman data, see `src/render/human/CREDITS.md`) with real faces, eyes, skin and hands that close round what they hold. Every warrior gets his own face, age and build.
- Clothes and armour are cut to fit that body and bend with it: tunics with pleats and folds, segmented and laced armour in separate plates, mail, scales, fur, full plate, laced sandals, boots. Helmets, shields and weapons are built in detail after real examples. Long hair, braids and beards are made of separate locks.
- Two-handed weapons are held in both hands, and archers nock an arrow and draw the bow before they shoot.
- Hands, wrists and elbows are worked out from the weapon for every picture (`src/render/duelGrip.ts`), so nobody bends a joint further than a real person can. The fist stays closed round the handle, the second hand stays on the shaft, and spears over the shoulder are held thumb-backwards. The angles that suit each move are explained at the top of `src/render/duelPose.ts`. A spear held in one hand is pulled onto its target only as the body drives it, never further than the arm can reach, and the grip isn't changed in the middle of a throw, so the arm stays steady.

![How five fighters held their weapons before and after](docs/duel-grips.jpg)

- Archers stand side-on and draw the string back beside the jaw, outside the face and whatever they wear on their heads, with the elbow straight behind the arrow (`drawBow` in `src/render/duelFighter.ts`).
- Riflemen and musket men put the butt in the shoulder and the cheek on the stock, hold the grip with the right elbow low, and carry the gun on an open left palm. The gun stays put while the right hand works the bolt or loads, and a bayonet is drawn back rather than swung aside when somebody is in its way.

![Three archers and three gunmen before and after](docs/duel-bows-guns.jpg)

- New warriors dress themselves from their origin, armour and weapons, as before. An optional `look` block in the warrior file changes any part of it (people, age, build, hair, beard, clothes, armour, helmet, colours, shield).
- **12 more warriors, 20 in all**: Murmillo Gladiator, Persian Immortal, Egyptian Khopesh Warrior, Gallic Warrior, Knight Templar, Mamluk, Rajput, Shaolin Monk, Han Halberdier, Gallowglass, Māori Toa and Lakota Warrior. Each has his own weapons, armour, sources and notes on what was guessed. Shields hang on the back while a man shoots his bow.
- **Another 12 warriors, 39 in all** (counting the seven with guns): Assyrian Soldier, Dacian Falxman, Benin Warrior, Inca Warrior, Landsknecht, Ottoman Janissary, Ethiopian Warrior, Shinobi, Polish Winged Hussar, Mohawk Warrior, Scottish Highlander and Hawaiian Koa. They bring new weapons (falx, Zweihänder, shotel, sling, shuriken, shark-tooth club, basket-hilted sword and more), five new shields and twelve new kinds of headgear. The Janissary has a matchlock musket, the Mohawk a trade musket without a bayonet, and the Highlander a steel pistol. Pictures: `docs/duel-fighters-third.jpg`.
- Every warrior file now also says which `continent` he comes from and in which `year` his people were at their peak, so the menus can group them.

![The twelve new fighters](docs/duel-fighters-new.jpg)

- **Fighter workshop**: with `npm run dev` running, open `/dev/fighters.html` to look at any fighter up close, from any side, with each weapon and in each of the twenty-six places. Add `?ids=samurai&weapon=2&view=hand&move=slash` to watch one move up close and slowly (the options are listed at the top of `dev/fighters.ts`).
- Replay-only: who wins and why has not changed. The first replay takes a few seconds to dress the fighters.

**Fourteen places to fight a duel**

![The fourteen duelling grounds](docs/duel-places.jpg)

- Duels now happen in real surroundings instead of on a bare field: **sea cliffs at sunset** with an old stone circle, a **mountain lake by moonlight** among pine trees, **misty autumn woods** with leaves coming down, and a **snowy pass** below a ruined castle. The light, camera and staging are as before.
- Six more places came later: a **golden savanna** under a snow-capped mountain, **desert ruins** half buried in sand, a **cherry blossom garden** with a red gate, pagoda and falling petals, a **rain forest** with a stepped temple, a **northern fjord** under the northern lights, and a **Roman arena** with a full crowd.
- Four towns came last, and those are more than scenery (see below): a **medieval village** after the rain, a **farming hamlet** in high summer, a **WWII town** in ruins with smoke over it, and a **dusty Iraqi town** with palms and a mosque.
- The ground is made from photographs of real grass, leaves, sand, earth and snow, worn down in the middle. Boulders, standing stones, ruined walls, fallen trunks, grass that moves in the wind, banners, and iron torches with living flames stand around it. Armour reflects the place it is in.
- **Pick a map** under TERRAIN in the battle conditions, or leave it on "Random map". A map you pick also sets the ground: the autumn woods and the rain forest count as forest (it blocks shots and slows everyone), the snowy pass as hills, the rest as open field. A random map always counts as open field, unless you choose forest, hills or mud for it.
- **Left alone, the place is random.** All the places except the twelve bigger ones are shuffled like a pack of cards and dealt one per duel, so you see all of them before any comes back, and never the same one twice in a row. "Watch the fight again" keeps the place that fight was in. The browser remembers where the pack was, so it carries on next time. (`http://localhost:5173/?place=ww2` starts with a map already picked.)
- Every map has its own fixed starting distance (see the bigger maps below). Apart from that and from gunfights in the four towns, a random place is scenery only and never changes who wins.
- The places are described in `src/render/arena/places.ts`, and the shuffle is in `src/ui/duel/rotation.ts`; where the pictures come from is in `src/render/arena/CREDITS.md`, and how to draw another place is in `scripts/arena/README.md`.

**Twelve bigger maps**

![The twelve bigger maps](docs/duel-big-maps.jpg)

- They are still **experimental**: you pick them yourself under TERRAIN, and "Random map" never deals one.
- Six maps are **1.5 times as big** as the others: a frozen lake, a bamboo valley, a Highland moor, a palm beach with a tall ship at anchor, a volcano and a field of poppies with windmills. Six are **twice as big**: the great steppe, a red canyon, no man's land, harvest fields, a castle meadow on tournament day and the Great Wall in autumn.
- **Every map has a fixed starting distance**, the same in every fight: 30 metres on the first fourteen, 45 on the big ones and 60 on the huge ones. The START DISTANCE slider is gone from the battle conditions; the panel shows the distance of the map you picked instead.
- **Each of them has its own cover**, the same for both sides and laid out afresh for every fight. The frozen lake and the great steppe are open. The harvest fields have one short stone wall. The moor (boulders, standing stones), the beach (palms, crates, rocks), the canyon (boulders, dead trees) and the castle meadow (bits of wall, trees) have a little. The bamboo valley (trees, bamboo, rocks), the Great Wall (walls, stones, trees) and the poppy fields (two cottages with garden walls, barrels, hay and logs) have more. The volcano, a day after an eruption, is full of burnt-out houses, ash, rocks and charred trees, and no man's land of trench walls, barbed wire, crates and blasted trunks.
- Men with guns hide behind these things, except wire, which only stops men who walk, and cottages, which nobody goes into. In squad duels they are there without guns as well. In a 1v1 without guns they stand to the side as scenery. How many of each is `MAP_COVER` in `src/sim/balance.ts`.
- Guns beat blades in about 80% of mixed duels here, against 77% at 30 metres. On the open maps a gunfight is over in about 8 seconds, with cover it lasts 20 to 30.
- The camera uses a longer lens while they are far apart, so the enemy is never just a dot.
- They work in 1v1 duels, squad duels and brackets, gun fights included. In a bracket the map of each match is dealt before its odds are worked out, so the odds fit the distance. All twelve are open ground, so nobody fights from house to house there. The volcano and the Great Wall count as hills and no man's land as mud when you pick them, which slows everyone.
- What each one looks like is in `src/render/arena/bigPlaces.ts`, what stands round the edge in `src/render/arena/bigSets.ts`, the cover in `src/sim/cover/things.ts` and `src/render/coverThings.ts`, and the starting distance is `START_DISTANCE` in `src/sim/balance.ts`.

**House to house**

![Gunmen fighting from windows, doorways and street corners in the four towns](docs/duel-towns.jpg)

- In the four towns, men with guns fight through the houses. Every wall, door, window, shell hole and yard wall is real for the fight as well as for the eye: what you can see through, he can shoot through, and nothing else. The street is laid out afresh in one of eight ways per town.
- They shoot from inside through windows and doorways, round the corners of houses, over yard walls and from behind carts, rubble, barrels and concrete barriers, and run from house to house by the doors. Out of sight they lose track of each other, listen for footsteps, and go looking. Swordsmen use the houses to get close.
- Stone, brick and mud walls stop everything; a modern rifle can shoot through the thin walls of the medieval village and the wooden barns.
- All the simulated duels are then fought in that town too, so the odds belong to the place. Two 1944 riflemen fight for 17 to 29 seconds on average, depending on the town. Men without guns, and duels that start closer than 9 metres, fight on an open square between the houses, with the same results as anywhere else.
- The camera shots of a town fight are planned before it starts (`src/render/town/shots.ts`), so walls don't get in the way: behind a man in his room, outside his window, or down the street he runs along.
- The rules are in `src/sim/town/` (numbers under `DUEL_TOWN` in `src/sim/balance.ts`), the houses are built in `src/render/town/`. `npx tsx scripts/coverduel.ts <id> <id> [runs] --town=ww2` fights a pair in a town without pictures.

**Another twelve armies (32 in all)**
- Ramesses II, Pyrrhus, Han Xin, William Wallace, Timur, Joan of Arc, Pachacuti (Inca), Cuitláhuac (Aztecs), Suleiman, Takeda Shingen, Frederick the Great and Wellington, each with a researched general.
- Rivals for armies already here: Shingen v Nobunaga, Wellington v Napoleon, Joan v Henry V, Pyrrhus v Hannibal. Wallace fits the real Stirling Bridge map (pick him first, so he gets Abbey Craig).
- Every army file now records a `continent` (where the people came from) and a `year` (negative for BC), ready for grouping the selection screen.

**The first twelve more armies**
- Added first, each with a researched general: Pausanias (Greeks at Plataea), Vercingetorix, Attila, Khalid ibn al-Walid, Harold Godwinson, William the Conqueror, Saladin, Richard the Lionheart, Henry V, Oda Nobunaga, Napoleon and Shaka.
- They come at their historical size, or a share of it where the real army was too big for the field (Vercingetorix, Napoleon). So Hastings (7,500 a side) and Agincourt (8,500 English) are small, and those armies lose to ones four or five times as large. Each file's `notes` says what is known and what is a guess.
- Good matches: William v Harold on the real Hastings map (Harold wins about 6 in 10; pick William first, so Harold gets the ridge), Henry V v Richard, Caesar v Vercingetorix, Alexander v Pausanias, Attila v Khalid.

**Line infantry — muskets, volleys and bayonets**
- New regiment type `line` for the musket-and-bayonet infantry of the 1700s and 1800s, plus gunpowder weapons (`musket`, `rifle`, `cannon`) and a `drill` score (`src/sim/line.ts`, numbers in the GUNPOWDER section of `src/sim/balance.ts`).
- Lines march up two ranks deep, halt, and trade volleys. Reloading takes 15 to 25 seconds depending on drill. Muskets are deadly close up and poor past 100; rifles reach much further. The first volley hits hardest, fire into a flank (enfilade) hits harder, and powder smoke builds up and spoils aim.
- Drilled troops hold their fire until they are close; militia blaze away early. A regiment stuck behind a friendly line waits in reserve and steps up when it breaks. Nobody shoots into a melee their own side is in.
- Bayonet charges go in when the enemy wavers. Defenders may run before contact, or the chargers may falter.
- Napoleonic lines form square when cavalry rides at them, if they are drilled enough to do it in time. Only regiments marked `"square": true` in their army file can (Washington's, Frederick's and the Civil War armies stand in line and fire instead).
- Cannon stand in the infantry line and switch to canister up close. Riflemen skirmish in front.
- Gunfire shakes armies that have never faced guns twice as hard.
- 4 new armies: Washington's Continentals and Clinton's redcoats (Monmouth, 1778); Hancock's Union II Corps and Longstreet's Confederate First Corps (Gettysburg, 1863).
- In 3D: muskets shouldered on the march and levelled to fire, a kneeling front rank, volleys that ripple down the line, drifting smoke, field guns that recoil, hollow squares, and lines that close ranks as men fall.

**Milestone 5 — 3D duel replay**
- The 3D fight comes straight after the loading screen, and "Watch the fight again" on the final stats replays it. It shows the representative fight from its event log (`src/render/duelScene.ts`).
- Low-poly fighters (capsule body, sphere head, helmet) carry a shape for their current weapon: spear, sword, axe, bow or shield. They walk in, thrust, swing, bash, shoot arrows or throw javelins, flash red and stagger when hit, sidestep misses, and fall on the killing blow.
- Health and stamina bars, floating damage numbers (gold for criticals), a live play-by-play, pause/0.5×/1×/2× and replay.

**Milestone 6 — content pass**
- Full starter roster: 8 warriors (Spartan Hoplite, Roman Legionary, Samurai, Viking Berserker, Mongol Horse Archer, Medieval English Knight, Aztec Jaguar Warrior, Zulu Impi Warrior) and 4 armies (Alexander, Caesar, Hannibal, Genghis Khan). Each has sources, a confidence rating and notes on how the numbers were picked.
- Heavy armor now blocks up to 80% of leftover damage (was 70%), so plate and bronze matter more.
- In battles, horse archers (cavalry with 10+ volleys) stand off and shoot until their arrows run out, then fight as cavalry; evading skirmishers run at charge speed.
- Known balance issues are tracked in `BACKLOG.md`.

**Milestone 7 — optional AI extras**
- **AI commentary**: on the final stats screen, "🎙 AI COMMENTARY" writes a play-by-play of the representative fight and a short "why it went this way".
- **Scout a warrior**: on the menu, "Add a Warrior" → type a name → the AI searches the web, fills in the stats, checks the file against the same rules as `npm run validate`, and saves `data/warriors/<id>.json`. Always eyeball the numbers after.
- Both run through a tiny server built into `npm run dev` (`server/`), so they only work there, not in a static build. If no AI is set up, the buttons simply don't show.

### How the AI is reached
1. **Claude Code (default).** If the `claude` command is installed and logged in, the app uses it, so requests count against your Claude plan's usage. No API key needed. Check with `claude --version` in PowerShell; if it's not logged in, run `claude` once and sign in.
2. **API key (optional).** If Claude Code isn't installed, put `ANTHROPIC_API_KEY=...` in `.env` (git-ignored). That uses Claude Opus 5.5 and is billed to your Anthropic API account.
- To force one, add `AI_BACKEND=claude-code` or `AI_BACKEND=api` to `.env`. Restart `npm run dev` after any change.

See `HANDOFF.md` for the full plan and next milestones.
