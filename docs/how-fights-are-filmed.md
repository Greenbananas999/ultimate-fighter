# How fights are filmed

What film makers, editors and researchers say makes a big fight good to watch, and what the squad duel's camera
does with it. Keep this file in step with `src/render/squad/direct.ts` (the film craft), `shots.ts` (what to show) and
`angles.ts` (where the camera stands). Every number named here is a knob at the top of one of those files.

## The one idea behind all the others

A fight is exciting when you can follow it. The critic David Bordwell praises Hong Kong and Japanese action because
each shot is "impossible to misunderstand", and Spielberg is quoted as saying "I go for geography": the audience must know who is
where. Shaking the camera and cutting very fast hides the fight instead of showing it. [1] [2]

## Rules, and what the camera does

| What films do | What our camera does |
|---|---|
| **Show the field first, then come back to it.** A wide shot early on lets people understand every close shot after it. [3] | The fight opens with the whole field, the camera coming down and closing in. Broad views return about every seven seconds. |
| **Shoot wide and steady.** The cameraman of *John Wick 2* kept the camera still and wide, so that people see what is happening. [4] | No hand-held wobble. The only shaking is a short knock when a heavy blow lands. |
| **Stay on one side of the fight** (the 180-degree rule), so left stays left. [5] | Crossing over, or two enemies changing places on the screen, counts heavily against a camera position. |
| **A cut must change something.** Less than about 30 degrees round, at the same size, looks like a mistake. [6] | Such cuts count heavily against a position. If the next fight is close, the camera travels there instead of cutting. |
| **Cut on the movement.** Viewers miss about a quarter of the cuts inside a scene, and about a third when a movement begins at the cut. [7] | Each cut may shift by up to 0.6 seconds, to the moment a man in the new shot begins his swing. |
| **Show the whole blow.** *Taken 3* cut one jump over a fence into 14 shots; good action gives each shot a complete movement. [3] | Cuts keep away from the moments just before and after a blow lands. |
| **Attack and result in the same picture**, one of the rules drawn from Jackie Chan's films. [8] | Attacker and victim share the shot. If a man is killed from far away: first the marksman, then the man he hits. |
| **Show the men who act together, together.** (Our own rule.) | When a line of muskets or archers fires, the camera is in front of it two seconds before, with every man in the picture, and then cuts to those it hit. |
| **Vary the size of the shot and the lens.** Close-ups of small things give rhythm; long lenses press men together. Kurosawa filmed his last battle in *Seven Samurai* that way. [1] [9] | Eight kinds of shot, with lenses from normal to about twice as long. The same lens or height twice running counts against it. |
| **Keep the important thing in the middle.** Nearly every shot in *Mad Max: Fury Road* has it there, so the eye never has to search after a cut. [10] | The camera looks at the middle of the men who matter. If they are far apart it goes with the first of them until they meet, and it turns to the man who falls, gently and never with a jolt. |
| **Give people somebody to follow** through the crowd. *The Lord of the Rings* built Helm's Deep round a few characters. [11] | The man who will do most in this fight gets extra screen time. |
| **Go in tight on the blow, then back out**, as in *300*, with slow motion only where it means something. [12] | The lens tightens on every killing blow, and most on the last one, together with the slow motion. |
| **Move with the men.** *Gladiator* used mostly tracking shots, a low camera for its first battle, and few high ones. [13] | When men advance together the camera runs along beside them, low down. High views are rare. |
| **About two and a half to three and a half seconds a shot** in modern action. [14] | About three seconds on average. Shots get shorter towards the end of the fight. (The quickening is our own choice.) |
| **Pause, burst, pause.** Stillness makes the movement count. [1] [15] | In a long lull we look past the next man to strike at his enemy. After the last death the camera holds, then shows the best fighter from low down, then rises over the field. |

## Where we don't follow the films

- No shot shorter than about 1.6 seconds, except where two things happen almost at once. Films go shorter, but
  the owner asked for no hurried cuts.
- No hits shown twice from two angles, though many Hong Kong films do it. The replay never turns back time.
- No blurred backgrounds. They cost too much drawing work with ten detailed men.

## How to measure it

A machine can check some of this: how often a cut swaps left and right, lands in the middle of a blow or hardly changes the
picture; how large men are in the broad views; how much of the time there is something to see. In 48 random
fights (18 minutes), before and after these rules:

| | Before | After |
|---|---|---|
| Something to see (blows, shots, deaths) | 69% of the time | 71% |
| Enemies swap left and right at a cut | 64 of 291 cuts (22%) | 41 of 335 (12%) |
| Cuts in the middle of a blow | 19 (7%) | 8 (2%) |
| Height of the men in a broad view (the middle one, as a share of the picture) | 17% | 21% |
| Close shots with nobody near in the picture (60 other fights) | 2.8% of the time | never |
| Deaths in the picture | 181 of 189 | 179 of 189 |
| Average shot | 3.2 seconds | 3.1 seconds |

Most of the swaps that are left come from cutting between views over a shoulder and other views, where men stand almost behind one another.

## Sources

1. David Bordwell, [A glance at blows](https://www.davidbordwell.net/blog/2008/12/28/a-glance-at-blows/)
2. Roger Ebert's site, [Agents of chaos](https://www.rogerebert.com/scanners/agents-of-chaos)
3. Frame.io, [Editing action](https://blog.frame.io/2019/01/31/editing-action-scenes/)
4. Pond5, [The cinematographer of John Wick 2](https://blog.pond5.com/12809-john-wick-2-cinematographer-heres-how-to-shoot-a-great-fight-scene/)
5. Game Developer, [An event-driven cinematic camera](https://www.gamedeveloper.com/programming/creating-an-event-driven-cinematic-camera-part-one); and Galvane and others, [Continuity editing for 3D animation](https://ojs.aaai.org/index.php/AAAI/article/view/9288), where viewers rated scenes higher when a computer kept rules like these
6. Wikipedia, [30-degree rule](https://en.wikipedia.org/wiki/30-degree_rule)
7. Smith and Henderson, [Edit blindness](https://bop.unibe.ch/JEMR/article/view/2264)
8. No Film School, [Jackie Chan's nine principles](https://nofilmschool.com/2014/12/jackie-chans-9-principles-action-comedy) (after a video by Tony Zhou)
9. Wikipedia, [Filmmaking technique of Akira Kurosawa](https://en.wikipedia.org/wiki/Filmmaking_technique_of_Akira_Kurosawa)
10. Vashi Nedomansky, [The editing of Mad Max: Fury Road](https://vashivisuals.com/the-editing-of-mad-max-fury-road/)
11. Inverse, [The oral history of Helm's Deep](https://www.inverse.com/entertainment/helms-deep-oral-history-lord-of-the-rings-two-towers)
12. CineD, [Bending time mid-shot](https://www.cined.com/bending-time-mid-shot-zack-snyders-speed-ramp/)
13. American Cinematographer, [Gladiator](https://theasc.com/article/gladiator-death-or-glory/)
14. SceneOS, [Average shot length](https://sceneos.io/kb/average-shot-length/)
15. David Bordwell, [The dragon dances](https://www.davidbordwell.net/blog/2011/01/14/planet-hong-kong-the-dragon-dances/)
