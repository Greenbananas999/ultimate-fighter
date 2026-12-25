import sys
from ruin import *

# A snowed-in mountain pass under storm clouds, with a broken castle.
W = int(sys.argv[-2])
SP = int(sys.argv[-1])
which = sys.argv[-3]
LK = SUN_U * 2 * np.pi - np.pi
sc = reset()
CA = -1.75  # castle direction


def H(X, Y):
    r = np.hypot(X, Y)
    l = lam(X, Y)
    gap = np.exp(-((near_ang(l, LK + 0.25) / 0.55) ** 2)) + 0.8 * np.exp(-((near_ang(l, LK + 3.0) / 0.4) ** 2))
    m1 = ridged(X / 1900 + 4.7, Y / 1900 + 9.2, 10, 31) * 1.05 + eroded(X / 1500 + 2.2, Y / 1500 + 6.1, 11, 17) * 0.55
    z = m1 * sm(260, 2600, r) * (980 * (1 - 0.72 * gap)) * (0.4 + 0.6 * sm(500, 3000, r))
    z = z + sm(38, 240, r) * (26 * (1 - gap) + 8) * fbm(X / 90, Y / 90, 6, 5) + sm(26, 60, r) * 2.2 * (fbm(X / 17, Y / 17, 4, 9) - 0.35)
    cx, cy = np.sin(CA) * 150, np.cos(CA) * 150
    q = np.hypot(X - cx, Y - cy)
    return z * (1 - 0.6 * np.exp(-((q / 45) ** 4))) + 15 * np.exp(-((q / 52) ** 4))


land = polar("land", H, rock_snow("alp", -900, 300, rock=(0.42, 0.43, 0.47), grassline=-5000, texscale=0.011, steep=(0.50, 0.74)), 3, 14000, 3000, 820)


def snowy(name, path, tint):
    m = leaf(name, path, tint)
    t = m.node_tree
    M_ = M.__new__(M)
    M_.m = m
    M_.t = t
    hs = [n for n in t.nodes if n.bl_idname == "ShaderNodeHueSaturation"][0]
    g = M_.n("NewGeometry")
    nz = M_.n("SeparateXYZ")
    M_.set(nz, 0, g.outputs["True Normal"])
    k = M_.ramp(
        M_.math("ADD", M_.math("ABSOLUTE", nz.outputs[2]), M_.math("MULTIPLY", M_.math("SUBTRACT", M_.noise(1.6, g.outputs["Position"], 4), 0.5), 1.3)),
        [(0.50, (0, 0, 0)), (0.85, (1, 1, 1))],
    )
    mx = M_.mix(k, hs, (0.82, 0.87, 0.95, 1))
    for n in t.nodes:
        if n.bl_idname in ("ShaderNodeBsdfPrincipled", "ShaderNodeBsdfTranslucent"):
            M_.set(n, "Base Color" if "Principled" in n.bl_idname else "Color", mx)
    return m


bk = bark("pine", EZ + "bark/pine_color_1k.jpg", (0.55, 0.5, 0.48))
sp = snowy("spruce", PL + "plant_30.png", (0.38, 0.48, 0.42))
pn = snowy("pineleaf", EZ + "leaves/pine_color.png", (0.42, 0.5, 0.5))
T = [
    spruce("s%d" % k, h, k + 1, [sp, pn][k % 2], bk, bare=b, wide=w, dens=1.45)
    for k, (h, w, b) in enumerate([(15, 0.18, 0.05), (12, 0.21, 0.03), (18, 0.15, 0.12), (9, 0.23, 0.02)])
]
far = coll("far")
nearc = coll("near")
cx, cy = np.sin(CA) * 150, np.cos(CA) * 150


def slope(x, y):
    return np.hypot(H(x + 2, y) - H(x - 2, y), H(x, y + 2) - H(x, y - 2)) / 4


ok = (
    lambda x, y, q: (slope(x, y) < 0.75)
    & (H(x, y) < 420)
    & (fbm(x / 75, y / 75, 4, 61) > 0.47 + 0.1 * sm(300, 1500, np.hypot(x, y)))
    & (np.hypot(x - cx, y - cy) > 48)
    & (near_ang(lam(x, y), CA) > 0.12)
)
P = ring(5200, 48, 1500, 4, ok, 0.62)
r = np.random.default_rng(3)
scatter(T, on(P, H, 0.3), r.random(len(P)) * 6.28, r.uniform(0.6, 1.15, len(P)), far, 0.03)
castle(far, (cx, cy, float(H(np.array([cx]), np.array([cy]))[0])), 0.5, 1.0, stonework("castle", (0.8, 0.84, 0.92), True), 5, 2.5)
clump = (
    lambda x, y, q: (np.sin(lam(x, y) * 3 + 2.6) + 0.6 * np.sin(lam(x, y) * 8 + 1) + q * 0.9 > 1.0) & (near_ang(lam(x, y), CA) > 0.5) & (near_ang(lam(x, y), LK) > 0.35)
)
P = ring(26, 27, 40, 8, clump, 0.7)
r = np.random.default_rng(5)
scatter(T, on(P, H, 0.15), r.random(len(P)) * 6.28, r.uniform(0.5, 1.05, len(P)), nearc, 0.03)
dr = leaf("dry", PL + "plant_36.png", (1.1, 1.0, 0.85), 1.4)
dr2 = leaf("dry2", PL + "plant_37.png", (1.1, 1.02, 0.85))
br = leaf("bare", PL + "plant_38.png", (1.1, 1.05, 1))
br2 = leaf("bare2", PL + "plant_54.png")
br3 = leaf("bare3", PL + "plant_06.png")
U = [
    tuft("g1", 3, dr, 8, 0.6, 0.3, aspect=0.72),
    tuft("g3", 8, dr2, 7, 0.8, 0.3, aspect=0.6),
    tuft("b1", 6, br, 6, 1.6, 0.4, 0.5, 0.68),
    tuft("g4", 13, dr, 7, 0.45, 0.3, aspect=0.72),
    tuft("b2", 7, br2, 8, 1.2, 0.4, 0.5, 1.5),
    tuft("b3", 9, br3, 6, 1.9, 0.4, 0.45, 0.68),
]
P = ring(300, 25, 42, 12, lambda x, y, q: fbm(x / 9, y / 9, 3, 71) > 0.5, 0.8)
r = np.random.default_rng(6)
scatter(U, on(P, H, 0.08), r.random(len(P)) * 6.28, r.uniform(0.5, 1.2, len(P)), nearc, 0.1)
world(EN + "hdris/winter_lake_01_2k.hdr", 0, 0.55, (0.80, 0.92, 1.1))
sun(0.5, (1, 0.93, 0.84), 2.3, 2.0)
vl = sc.view_layers[0].layer_collection.children
if which in ("near", "both"):
    land.is_holdout = True
    vl["far"].exclude = True
    pano(WORK + "pass_near.exr", W, -8, 42, SP)
    land.is_holdout = False
    vl["far"].exclude = False
if which in ("far", "both"):
    vl["near"].exclude = True
    pano(WORK + "pass_far.exr", W, -10, 34, SP)
