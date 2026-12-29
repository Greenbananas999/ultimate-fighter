# Where the fighters' bodies come from

The bodies (men and women), face shapes, skin pictures, eyes, eyebrows, eyelashes and two hairstyles in `assets/` are made from
[MakeHuman](http://www.makehumancommunity.org) data, released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain) in September 2020 by Data Collection AB,
Joel Palmius and Jonas Hauquier. Some hairstyles come from MakeHuman community packs, also CC0. They were packed for the
web by the npm package `ara3d-data` 1.4.0 (CC0). Free for any use, and no credit is required.

`scripts/human/bake.py` picks out the parts this game needs and squeezes them into `assets/` (about 2.4 MB).

Everything else (clothes, armour, helmets, weapons, shields, long hair, beards and all the material textures) is made by
the code in this folder and in `src/render/duelWeapons.ts` and `src/render/duelShields.ts`.
