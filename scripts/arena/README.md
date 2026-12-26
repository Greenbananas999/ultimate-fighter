# How the duel scenery was drawn

You only need this to change one of the painted views or add a new place. The finished pictures are already in
`src/render/arena/assets/`, and the game never runs these scripts.

Each place is two pictures that wrap all the way round: `<place>-far` (land and sky, 10 degrees below the horizon to 80
above) and `<place>-near` (a ring of trees and undergrowth with see-through gaps, -8 to 42 degrees). The Roman arena
(`sands`) has only the far one. Both are drawn from
a point 1.6 m (times the size of the place) above the middle of the arena, with the sun or moon always on the same side as the game's main light.

1. Python 3.13 with `bpy` 5 (Blender as a package), `numpy`, `pillow`, `opencv-python`, `scipy`, `numba`, `OpenEXR`, `py7zr`.
2. Make a work folder and point `ARENA_WORK` at it. Fill it with the free sources listed in
   `src/render/arena/CREDITS.md`: `npm/env` and `npm/ez` (the two npm packages, unpacked), `pl/` (plant pictures),
   `nat/` (nature photographs), `rk/1`, `rk/2` and `oga/rock3.7z` (boulders), `oga/moon.gif`.
3. `node trees.mjs` grows the tree shapes into `trees/`. `python sky.py`, then `python env_sunset.py`, clean up the
   sunset photograph.
4. Draw the land. The two numbers are the width in pixels and the quality; use `3072 14` for a quick look:
   `python pines.py both 8192 14`, and the same for `pass.py` and `cliff.py`. `python woods.py 8192 14` draws only the
   near ring, because the far view there is a photograph. A place takes about 5 to 10 minutes.
   The six newer places (`savanna`, `desert`, `blossom`, `jungle`, `fjord`, `sands`) are drawn one ring at a time:
   `python savanna.py near 8192 14`, then `python savanna.py far 8192 14` (`sands.py` only `far`). Their trees, palms
   and bushes come from `warm.py`.
   The four towns (`medieval`, `hamlet`, `ww2`, `iraq`) are different: `node houses.mjs $ARENA_WORK` first writes out the
   game's own houses, so that the painted ones look the same, then `python towns.py ww2 near 8192 14` and the same with
   `far` draws them, and `python finish_towns.py ww2 8192` finishes both.
   The twelve bigger places (`ice`, `bamboo`, `heath`, `beach`, `lava`, `poppies`; `steppe`, `canyon`, `noman`, `harvest`,
   `castle`, `wall`) are drawn with `python wide.py steppe far 8192 8`, then the same with `near`, and
   `python finish_wide.py steppe 8192` finishes both. The first six are in `wide_half.py`, the other six in
   `wide_double.py`, their tents, windmills, ship and castle in `wide_parts.py`.
5. `python finish_pines.py 8192` (there is a `finish_` script for every place) adds the sky, distance
   haze, the light on the water and the colours, and writes the game's pictures. The newer places get their clouds and
   northern lights from `clouds.py`. Look at the result in `look_<place>.jpg` in the work folder.
6. `python grounds.py`, `plants.py` and `rocks.py` make the ground, plant and boulder pictures. `grounds.py sand mud`
   makes only those two. `field_plants.py` makes the wheat, poppies, heather and bamboo leaves. `walls.py` makes the brick, masonry, plaster, thatch, tile, plank and cobble pictures. Draw `blossom` before `plants.py`: it uses the same sprays of blossom.

Set `ARENA_OUT` to another folder to try things without touching the game.
What stands where, the light and the weather of each place are set in `src/render/arena/places.ts` and `bigPlaces.ts`.
