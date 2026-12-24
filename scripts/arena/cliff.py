import sys
from ruin import *

# Sunset over the sea: a grassy clifftop, headlands and sea stacks, hills behind.
W = int(sys.argv[-2])
SP = int(sys.argv[-1])
which = sys.argv[-3]
TOP = 46.0
LK = SUN_U * 2 * np.pi - np.pi
sc = reset()


def coast(X, Y):
    """>0 on land: the shoreline curves round in front of the sun and runs off as headlands on both sides."""
    r = np.hypot(X, Y)
    a = ((lam(X, Y) - LK + np.pi) % (2 * np.pi)) - np.pi  # angle from the sun
    ux = np.sin(a) * r
    uy = np.cos(a) * r  # uy = out to sea
    edge = (
        34
        + 9 * np.sin(ux / 23 + 1)
        + 5 * np.sin(ux / 9.7)
        + 0.0016 * np.minimum(np.abs(ux), 1200) ** 1.75 * (np.where(ux < 0, 1.15, 0.55))
        + 60 * (fbm(X / 130, Y / 130, 4, 21) - 0.47) * sm(60, 260, r)
    )
    return edge - uy


def H(X, Y):
    r = np.hypot(X, Y)
    c = coast(X, Y)
    back = sm(120, 900, r)
    top = (
        TOP * 0
        + (fbm(X / 30, Y / 30, 5, 2) - 0.5) * 1.6 * sm(24, 60, r)
        + back * 150 * (eroded(X / 520 + 3, Y / 520 + 8, 9, 4) - 0.35)
        + sm(900, 3500, r) * 620 * eroded(X / 2100 + 1.3, Y / 2100 + 4.4, 10, 6)
    )
    top = top + sm(60, 400, c) * 18
    drop = sm(9 + 7 * fbm(X / 18, Y / 18, 4, 31), -7, c - 6 * ridged(X / 22, Y / 22, 5, 33))
    z = top * (1 - drop) - (TOP + 9) * drop
    # sea stacks near the shore, and islands on the horizon
    for ang, d, rad, h in [(0.22, 330, 26, 78), (0.29, 380, 15, 44), (-0.27, 640, 46, 105), (-0.335, 700, 22, 58), (0.60, 540, 30, 74)]:
        x0 = np.sin(LK + ang) * d
        y0 = np.cos(LK + ang) * d
        q = np.hypot(X - x0, Y - y0) / rad
        q = q * (1 + 0.9 * (fbm(X / rad * 1.3 + d, Y / rad * 1.3, 5, int(d)) - 0.5))
        p = np.clip(1 - q, 0, 1) ** 0.42 * (0.62 + 0.75 * ridged(X / rad * 0.8 + d, Y / rad * 0.8, 6, int(d) + 3))
        z = np.where(q < 1, np.maximum(z, -(TOP + 9) + (h + 9) * p), z)
    for ang, d, rx, ry, h in [(-0.10, 6500, 1500, 500, 560), (0.40, 9000, 2300, 700, 760), (-0.62, 8000, 1500, 500, 480)]:
        c_, s_ = np.cos(LK + ang), np.sin(LK + ang)
        x0 = s_ * d
        y0 = c_ * d
        ax = (X - x0) * c_ - (Y - y0) * s_
        ay = (X - x0) * s_ + (Y - y0) * c_
        q = np.hypot(ax / rx, ay / ry) * (1 + 0.5 * (fbm(X / 900, Y / 900, 4, int(d)) - 0.5))
        z = np.where(q < 1, np.maximum(z, -(TOP + 30) + (h + 30) * np.clip(1 - q, 0, 1) ** 0.7 * (0.25 + 1.15 * ridged(X / 1500 + d, Y / 1500, 8, 5))), z)
    return z


def cliffmat():
    m = M("cliff")
    g = m.n("NewGeometry")
    nz = m.n("SeparateXYZ")
    m.set(nz, 0, g.outputs["Normal"])
    s = m.n("SeparateXYZ")
    m.set(s, 0, g.outputs["Position"])

    def P(sc):
        mp = m.n("Mapping")
        m.set(mp, "Vector", g.outputs["Position"])
        mp.inputs["Scale"].default_value = sc
        return mp

    r1 = m.tex(EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", P((0.03, 0.03, 0.09)), proj=0.3)
    r2 = m.tex(EN + "mossy_rock_2k_jpg/mossy_rock_diff_2k.jpg", P((0.11, 0.11, 0.2)), proj=0.3)
    rk = m.mix(0.35, m.mix(1, r1, (1.0, 0.95, 0.95, 1), "MULTIPLY"), r2)
    rk = m.mix(1, rk, m.ramp(m.noise(0.05, P((1, 1, 4)), 6), [(0.3, (0.35, 0.35, 0.38)), (0.7, (1.1, 1.05, 1))]), "MULTIPLY")
    gr = m.tex(EN + "aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg", P((0.035, 0.035, 0.035)))
    gv = m.mix(1, gr, m.ramp(m.noise(0.012, g.outputs["Position"], 7), [(0.35, (0.42, 0.55, 0.35)), (0.65, (1.0, 0.92, 0.55))]), "MULTIPLY")
    k = m.ramp(
        m.math("ADD", nz.outputs[2], m.math("MULTIPLY", m.math("SUBTRACT", m.noise(0.2, g.outputs["Position"], 5), 0.5), 0.5)), [(0.62, (0, 0, 0)), (0.80, (1, 1, 1))]
    )
    low = m.ramp(m.math("DIVIDE", m.math("ADD", s.outputs[2], TOP), 12), [(0.05, (0, 0, 0)), (0.6, (1, 1, 1))])
    wet = m.mix(low, (0.03, 0.028, 0.03, 1), rk)
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", m.mix(m.math("MULTIPLY", k, low), wet, gv))
    d.inputs["Roughness"].default_value = 0.9
    d.inputs["Specular IOR Level"].default_value = 0.05
    b = m.n("Bump")
    m.set(b, "Height", m.math("ADD", m.n("RGBToBW", i={0: r1}), m.noise(0.35, g.outputs["Position"], 7)))
    b.inputs["Strength"].default_value = 0.8
    b.inputs["Distance"].default_value = 0.9
    m.set(d, "Normal", b)
    return m.surface(d)


land = polar("land", H, cliffmat(), 3, 16000, 3000, 820)
sea = water("sea", (0.004, 0.012, 0.02), -TOP, 0.06, 0.55, 0.09)
far = coll("far")
nearc = coll("near")
dr = leaf("dry", PL + "plant_36.png", (0.95, 1.0, 0.62), 1.5)
dr2 = leaf("dry2", PL + "plant_37.png", (0.95, 0.95, 0.66))
fe = leaf("fern", PL + "plant_25.png", (0.28, 0.34, 0.16))
br = leaf("bare", PL + "plant_38.png", (1.2, 1.1, 1))
br2 = leaf("bare2", PL + "plant_54.png")
gg = leaf("green", PL + "plant_36.png", (0.50, 0.58, 0.30), 1.4)
U = [
    tuft("g1", 3, dr, 12, 0.75, 0.35, aspect=0.72),
    tuft("g2", 5, gg, 12, 0.6, 0.4, aspect=0.78),
    tuft("g3", 8, dr2, 11, 0.95, 0.35, aspect=0.6),
    tuft("g4", 9, gg, 12, 0.7, 0.35, aspect=0.72),
    tuft("g5", 10, dr, 12, 0.55, 0.45, aspect=0.8),
    tuft("f1", 1, fe, 16, 0.6, 0.2, 1.1, 0.65, True),
    tuft("g6", 11, dr2, 10, 0.8, 0.35, aspect=0.6),
]
lnd = lambda x, y, q: coast(x, y) > 2.5
P = ring(5200, 24.0, 44, 12, lnd, 0.8)
r = np.random.default_rng(6)
scatter(U, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.5, 1.3, len(P)), nearc, 0.1)
B = [tuft("b1", 6, br, 8, 2.2, 0.4, 0.5, 0.68), tuft("b2", 7, br2, 9, 1.5, 0.4, 0.5, 1.5)]
P = ring(26, 27, 44, 14, lnd, 0.8)
r = np.random.default_rng(7)
scatter(B, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.7, 1.3, len(P)), nearc, 0.1)
P = ring(26000, 44, 330, 15, lnd, 0.6)
r = np.random.default_rng(8)
scatter(U, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.7, 1.7, len(P)), far, 0.1)
bk = bark("pine", EZ + "bark/pine_color_1k.jpg", (0.6, 0.55, 0.5))
ob = bark("oakb", EZ + "bark/oak_color_1k.jpg")
ok_ = leaf("oak", EZ + "leaves/oak_color.png", (0.42, 0.42, 0.22))
T = [tree("o1", "oak1", ok_, ob, 9), tree("o2", "ash1", ok_, ob, 10), tree("o3", "bush1", ok_, ob, 3.5), tree("o4", "bush1", ok_, ob, 2.5)]
P = ring(420, 110, 2200, 16, lambda x, y, q: (coast(x, y) > 70) & (fbm(x / 170, y / 170, 3, 44) > 0.5), 0.6)
r = np.random.default_rng(9)
scatter(T, on(P, H, 0.2), r.random(len(P)) * 6.28, r.uniform(0.7, 1.3, len(P)), far, 0.03)
# a ruined castle on the headland to the right
hx, hy = np.sin(LK - 1.62) * 230, np.cos(LK - 1.62) * 230
hz = float(H(np.array([hx]), np.array([hy]))[0])
castle(far, (hx, hy, hz), 0.6, 1.25, stonework("castle", (1.0, 0.9, 0.8)), 3, 4)
print("castle at", hx, hy, hz)
world(WORK + "sunset_env.hdr", 0, 1.0)
sun(0.36, (1, 0.62, 0.34), 3.2, 1.0)
vl = sc.view_layers[0].layer_collection.children
if which in ("near", "both"):
    land.is_holdout = True
    sea.is_holdout = True
    vl["far"].exclude = True
    pano(WORK + "cliff_near.exr", W, -8, 42, SP)
    land.is_holdout = False
    sea.is_holdout = False
    vl["far"].exclude = False
if which in ("far", "both"):
    vl["near"].exclude = True
    pano(WORK + "cliff_far.exr", W, -10, 34, SP)
