# How the duel scenery was drawn

You only need this to change one of the painted views or add a new place. The finished pictures are already in
`src/render/arena/assets/`, and the game never runs these scripts.

Each place is two pictures that wrap all the way round: `<place>-far` (land and sky, 10 degrees below the horizon to 80
above) and `<place>-near` (a ring of trees and undergrowth with see-through gaps, -8 to 42 degrees). Both are drawn from
a point 1.6 m above the middle of the arena, with the sun or moon always on the same side as the game's main light.

1. Python 3.13 with `bpy` 5 (Blender as a package), `numpy`, `pillow`, `opencv-python`, `scipy`, `OpenEXR`, `py7zr`.
2. Make a work folder and point `ARENA_WORK` at it. Fill it with the free sources listed in
   `src/render/arena/CREDITS.md`: `npm/env` and `npm/ez` (the two npm packages, unpacked), `pl/` (plant pictures),
   `nat/` (nature photographs), `rk/1`, `rk/2` and `oga/rock3.7z` (boulders), `oga/moon.gif`.
3. `node trees.mjs` grows the tree shapes into `trees/`. `python sky.py`, then `python env_sunset.py`, clean up the
   sunset photograph.
4. Draw the land. The two numbers are the width in pixels and the quality; use `3072 14` for a quick look:
   `python pines.py both 8192 14`, and the same for `pass.py` and `cliff.py`. `python woods.py 8192 14` draws only the
   near ring, because the far view there is a photograph. A place takes about 5 to 10 minutes.
5. `python finish_pines.py 8192` (and `finish_pass.py`, `finish_cliff.py`, `finish_woods.py`) adds the sky, distance
   haze, the light on the water and the colours, and writes the game's pictures.
6. `python grounds.py`, `plants.py` and `rocks.py` make the ground, plant and boulder pictures.

Set `ARENA_OUT` to another folder to try things without touching the game.
What stands where, the light and the weather of each place are set in `src/render/arena/places.ts`.
