# Where the sounds come from

Everything in `assets/` was cut from the free recordings below by `scripts/sound/build.py`. All of them are offered under
[CC0](https://creativecommons.org/publicdomain/zero/1.0/) (free for any use, no credit needed). They are listed so that anyone can check,
and as a thank-you. All were downloaded from [OpenGameArt](https://opengameart.org).

| Used for | Source |
| --- | --- |
| Every gunshot: real guns, recorded near the shooter | [The Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) |
| Weapon against weapon: real axes, swords, sabres, daggers, maces and spears | [Medieval weapon impacts](https://opengameart.org/content/medieval-sound-effects-weapon-impacts), Still North Media |
| Swings, bows, arrows going past, blades being drawn | [Medieval weapon textures](https://opengameart.org/content/medieval-sound-effects-weapon-textures), Still North Media |
| Voices (two men, each also played deeper) | [Male grunts and yelling](https://opengameart.org/content/male-gruntyelling-sounds) (offered as CC0 or OGA-BY 3.0; used as CC0) |
| Blows that land | [Punch](https://opengameart.org/content/punch) by qubodup, [Wet impacts](https://opengameart.org/content/8-wet-squish-slurp-impacts), [Ten impacts](https://opengameart.org/content/10-impactshield-blocks) by StarNinjas |
| Shields, splinters, stones, falling bodies and weapons | [Metal and wood](https://opengameart.org/content/100-cc0-metal-and-wood-sfx), [Breaking and falling](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx), [100 sounds, 2](https://opengameart.org/content/100-cc0-sfx-2) |
| Loading and working guns | [Gun reload sounds](https://opengameart.org/content/gun-reload-sounds), [Handgun reload](https://opengameart.org/content/handgun-reload-sound-effect), [Shotgun reload](https://opengameart.org/content/shotgun-reload-sound-effects) |
| Footsteps | [Grass, sand and stone](https://opengameart.org/content/fantozzis-footsteps-grasssand-stone) by Fantozzi, [Different steps](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud), [Snow](https://opengameart.org/content/42-snow-and-gravel-footsteps) by Corsica_S |
| Steel that rings on after a clash | [Sword attacks and clashes](https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes) by StarNinjas |
| Cloth, mail, heels, a blade leaving its sheath | [50 RPG sound effects](https://opengameart.org/content/50-rpg-sound-effects) by Kenney, [RPG sound pack](https://opengameart.org/content/rpg-sound-pack) by artisticdude |
| Breath | [Breathing tired](https://opengameart.org/content/breathing-tired) |
| The drum, and the weight under a killing blow | Worked out by `scripts/sound/build.py`, not recorded |

Nobody seems to have recorded black powder for free, so muskets, rifle muskets and flintlock pistols are modern shots played slower and
duller with more boom under them. Guns that are not in the library borrow their nearest relative (see `arms.ts`): a Garand fires the
same cartridge as the Springfield 1917 that was recorded, a Thompson the same as the Colt 1911. Shields and blows on armour are layered
from several of the recordings.
