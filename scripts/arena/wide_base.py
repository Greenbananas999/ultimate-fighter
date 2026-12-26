"""What the twelve bigger places share: the picture's settings, and scattering grass and trees over the land."""

import sys
from wide_parts import *

NAME, which, W, SP = sys.argv[-4], sys.argv[-3], int(sys.argv[-2]), int(sys.argv[-1])
BIG = 2.1 if NAME in ("steppe", "canyon", "noman", "harvest", "castle", "wall") else 1.575
R0, R1 = 25.5 * BIG, 42 * BIG  # the near ring stands between these
LK = SUN_U * 2 * np.pi - np.pi  # the sun
A, B_ = 0.0, np.pi  # the two sides the camera looks at most
sc = reset()
rnd = np.random.default_rng(6)
far, nearc = coll("far"), coll("near")
hold = []


def grow(meshes, P, H, cl, lo, hi, sink=0.05, tilt=0.08):
    scatter(meshes, on(P, H, sink), rnd.random(len(P)) * 6.28, rnd.uniform(lo, hi, len(P)), cl, tilt)


def lay(H, mat, reach=16000):
    hold.append(polar("land", H, mat, 3, reach, 3000, 880))


def clumps(n, lo, hi, cut, seed, away=()):
    """Clumps with gaps to look through, kept clear of the given directions (angle, half width)."""
    f = lambda x, y, q: (np.sin(lam(x, y) * 5 + seed) + 0.6 * np.sin(lam(x, y) * 9 + 2 * seed) + q > cut) & np.all([near_ang(lam(x, y), a) > w for a, w in away] or [np.ones_like(x, bool)], axis=0)
    return ring(n, lo, hi, seed, f, 0.7)


patchy = lambda size, cut, seed: lambda x, y, q: fbm(x / size, y / size, 3, seed) + q * 0.25 > cut


def grasses(*looks):
    """A few kinds of tuft: (picture, tint, brightness, height)."""
    out = []
    for k, (pic, tint, bright, h) in enumerate(looks):
        m = leaf("g%d" % k, PL + "plant_%s.png" % pic, tint, bright, 0.4)
        out += [tuft("t%d" % (k * 2 + j), 3 + k * 5 + j, m, 11, h * (1 - 0.2 * j), 0.35, aspect=0.6 if pic == "37" else 0.75) for j in (0, 1)]
    return out


def leafy_trees(tint, hues=((1, 1, 1),)):
    ob = bark("oakb", EZ + "bark/oak_color_1k.jpg", (0.7, 0.65, 0.6))
    return [tree("o%d%d" % (i, k), f, leaf("lf%d%d" % (i, k), EZ + "leaves/%s_color.png" % pic, tuple(a * b for a, b in zip(tint, hue)), 1.0, 0.45), ob, h) for i, hue in enumerate(hues) for k, (f, pic, h) in enumerate((("oak1", "oak", 11), ("ash1", "ash", 12), ("oak2", "oak", 14), ("bush1", "ash", 4)))]


def spruces(tint, heights=((15, 0.18, 0.05), (12, 0.21, 0.03), (18, 0.15, 0.12), (9, 0.23, 0.02))):
    bk, sp = bark("pine", EZ + "bark/pine_color_1k.jpg", (0.55, 0.5, 0.48)), leaf("spruce", PL + "plant_30.png", tint)
    return [spruce("s%d" % k, h, k + 1, sp, bk, bare=b, wide=w, dens=1.4) for k, (h, w, b) in enumerate(heights)]
