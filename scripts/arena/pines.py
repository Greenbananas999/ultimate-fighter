import sys
from land import *

W = int(sys.argv[-2])
SP = int(sys.argv[-1])
LK = SUN_U * 2 * np.pi - np.pi  # lake lies under the moon
sc = reset()


def H(X, Y):
    r = np.hypot(X, Y)
    l = lam(X, Y)
    lake = 1 - sm(0.5, 0.85, near_ang(l, LK) + 0.12 * np.sin(r / 90) + 0.1 * np.sin(l * 9))
    lakeR = lake * sm(46, 60, r) * (1 - sm(1500, 1900, r + 250 * np.sin(l * 7)))
    mts = eroded(X / 2600 + 7.3, Y / 2600 + 2.1, 11, 3) * 1.25 + ridged(X / 3300 + 1.7, Y / 3300 + 5.2, 8, 11) * 0.75
    big = sm(900, 4600, r) * (1150 + 350 * np.sin(l * 2 + 1.1))
    hills = sm(150, 900, r) * (1 - lake * 0.9) * 110 * fbm(X / 420, Y / 420, 5, 5)
    z = mts * big * (0.35 + 0.65 * sm(1200, 6000, r)) + hills + sm(36, 70, r) * (1 - lake) * (3.5 * fbm(X / 40, Y / 40, 4, 9) - 0.6)
    return np.where(lakeR > 0, z * (1 - lakeR) - 3.0 * lakeR, z)


land = polar("land", H, rock_snow("alp", 560, 420, grass=(0.022, 0.03, 0.018), grassline=560), 3, 16000, 3000, 820)
water("lake", (0.004, 0.007, 0.01), -1.1, 0.7, 0.05, 0.04)
bk = bark("pine", EZ + "bark/pine_color_1k.jpg", (0.6, 0.55, 0.5))
sp = leaf("spruce", PL + "plant_30.png", (0.42, 0.55, 0.45))
pn = leaf("pineleaf", EZ + "leaves/pine_color.png", (0.5, 0.6, 0.55))
T = [
    spruce("s%d" % k, h, k + 1, [sp, pn][k % 2], bk, bare=b, wide=w, dens=1.45)
    for k, (h, w, b) in enumerate([(17, 0.19, 0.05), (14, 0.22, 0.03), (20, 0.15, 0.14), (11, 0.24, 0.02), (18, 0.17, 0.08)])
]
far = coll("far")
nearc = coll("near")
ok = lambda x, y, q: (H(x, y) > -0.4) & (np.hypot(x, y) > 0) & (q < np.clip(1.25 - near_ang(lam(x, y), LK + 2.2) * 0, 0.1, 1))
P = ring(9000, 44, 1700, 4, ok, 0.62)
r = np.random.default_rng(3)
scatter(T, on(P, H, 0.3), r.random(len(P)) * 6.28, r.uniform(0.6, 1.15, len(P)), far, 0.03)
# the nearest trees: clumps with gaps to see the mountains through
clump = lambda x, y, q: (np.sin(lam(x, y) * 4 + 0.6) + 0.6 * np.sin(lam(x, y) * 7 + 2) + q * 1.1 > 0.55) & (near_ang(lam(x, y), LK) > 0.42)
P = ring(74, 26, 40, 8, clump, 0.7)
r = np.random.default_rng(5)
scatter(T, on(P, H, 0.15), r.random(len(P)) * 6.28, r.uniform(0.55, 1.05, len(P)), nearc, 0.03)
fe = leaf("fern", PL + "plant_25.png", (0.35, 0.45, 0.3))
fe2 = leaf("fern2", PL + "plant_34.png", (0.6, 0.65, 0.5))
dr = leaf("dry", PL + "plant_36.png", (1.1, 1.05, 0.9), 1.3)
br = leaf("bare", PL + "plant_38.png")
U = [
    tuft("f1", 1, fe, 16, 0.8, 0.2, 1.1, 0.65, True),
    tuft("f2", 2, fe2, 15, 1.0, 0.2, 1.1, 0.75, True),
    tuft("g1", 3, dr, 10, 0.7, 0.3, aspect=0.7),
    tuft("f3", 4, fe2, 13, 0.8, 0.2, 1.3, 0.75, True),
    tuft("g2", 5, dr, 9, 0.55, 0.35, aspect=0.75),
    tuft("b", 6, br, 6, 1.7, 0.3, 0.4, 0.68),
]
P = ring(900, 24.5, 37, 12, None, 0.8)
r = np.random.default_rng(6)
scatter(U, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.6, 1.35, len(P)), nearc, 0.08)
world(EN + "hdris/winter_lake_01_2k.hdr", 0, 0.16, (0.42, 0.58, 1.0))
sun(0.56, (0.72, 0.82, 1.0), 2.6, 0.6)
vl = sc.view_layers[0].layer_collection.children
which = sys.argv[-3]
if which in ("near", "both"):
    land.is_holdout = True
    bpy.data.objects["lake"].is_holdout = True
    vl["far"].exclude = True
    pano(WORK + "pines_near.exr", W, -8, 42, SP)
    land.is_holdout = False
    bpy.data.objects["lake"].is_holdout = False
    vl["far"].exclude = False
if which in ("far", "both"):
    vl["near"].exclude = True
    pano(WORK + "pines_far.exr", W, -10, 34, SP)
