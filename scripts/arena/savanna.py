import sys
from warm import *

# Golden grassland: flat-topped trees, a rocky outcrop, and one great snow-topped mountain.
W = int(sys.argv[-2])
SP = int(sys.argv[-1])
which = sys.argv[-3]
LK = SUN_U * 2 * np.pi - np.pi
HEIGHT = 0.42
sc = reset()
PEAK = LK + 2.35  # the mountain stands where the sun lights it
KOP = LK - 1.45  # rocky outcrop


def H(X, Y):
    r = np.hypot(X, Y)
    z = sm(26, 90, r) * 1.6 * (fbm(X / 60, Y / 60, 4, 3) - 0.45) + sm(120, 900, r) * 16 * (fbm(X / 520, Y / 520, 5, 8) - 0.42)
    # low blue hills all round, higher in places
    z = z + sm(2600, 8200, r) * 520 * eroded(X / 2600 + 2.2, Y / 2600 + 5.1, 10, 14) * (0.35 + 0.9 * fbm(X / 5200, Y / 5200, 2, 40))
    # the mountain: a wide worn cone with a broken crown
    x0, y0 = np.sin(PEAK) * 21000, np.cos(PEAK) * 21000
    dx, dy = X - x0, Y - y0
    q = np.hypot(dx, dy) / 13500
    a = np.arctan2(dy, dx)
    rib = ridged(np.cos(a) * 5 + 3, np.sin(a) * 5 + q * 3.2, 6, 6)
    cone = np.minimum(np.clip(1 - q, 0, 1), 0.86 + 0.05 * fbm(X / 900, Y / 900, 4, 9))  # the top is broad and flat
    z = z + 7000 * (cone**1.9) * (1 - 0.30 * (1 - rib) * sm(0.12, 0.35, q) * (1 - sm(0.6, 0.95, q)))
    # rock outcrop nearby
    x0, y0 = np.sin(KOP) * 210, np.cos(KOP) * 210
    q = np.hypot((X - x0) / 62, (Y - y0) / 46)
    z = z + 26 * np.clip(1 - q, 0, 1) ** 0.6 * (0.35 + 0.95 * ridged(X / 42 + 2, Y / 42 + 7, 6, 21))
    return z


def landmat():
    m = M("land")
    g = m.n("NewGeometry")
    s = m.n("SeparateXYZ")
    m.set(s, 0, g.outputs["Position"])
    nz = m.n("SeparateXYZ")
    m.set(nz, 0, g.outputs["Normal"])

    def P(k):
        mp = m.n("Mapping")
        m.set(mp, "Vector", g.outputs["Position"])
        mp.inputs["Scale"].default_value = k if isinstance(k, tuple) else (k,) * 3
        return mp

    bw = m.n("RGBToBW", i={0: m.tex(EN + "aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg", P(0.05))})
    gr = m.mix(1, m.ramp(m.noise(0.011, g.outputs["Position"], 8, 0.62), [(0.34, (0.30, 0.215, 0.075)), (0.5, (0.46, 0.33, 0.13)), (0.66, (0.24, 0.215, 0.07))]), m.ramp(bw, [(0.05, (0.5, 0.5, 0.5)), (0.4, (1.25, 1.25, 1.25))]), "MULTIPLY")
    r1 = m.tex(EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", P((0.05, 0.05, 0.12)), proj=0.3)
    rk = m.mix(1, m.mix(1, r1, (1.25, 0.92, 0.72, 1), "MULTIPLY"), m.ramp(m.noise(0.09, g.outputs["Position"], 8), [(0.35, (0.4, 0.4, 0.42)), (0.65, (1.35, 1.3, 1.2))]), "MULTIPLY")
    steep = m.ramp(m.math("ADD", nz.outputs[2], m.math("MULTIPLY", m.math("SUBTRACT", m.noise(0.15, g.outputs["Position"], 5), 0.5), 0.3)), [(0.72, (0, 0, 0)), (0.86, (1, 1, 1))])
    c = m.mix(steep, rk, gr)
    # far hills are wooded and blue-green, the mountain is bare rock, then snow
    c = m.mix(m.ramp(m.math("DIVIDE", s.outputs[2], 5200), [(0.035, (0, 0, 0)), (0.09, (1, 1, 1))]), c, (0.10, 0.12, 0.07, 1))
    c = m.mix(m.ramp(m.math("ADD", m.math("DIVIDE", s.outputs[2], 5200), m.math("MULTIPLY", m.math("SUBTRACT", m.noise(0.0009, g.outputs["Position"], 8), 0.5), 0.25)), [(0.42, (0, 0, 0)), (0.62, (1, 1, 1))]), c, (0.27, 0.22, 0.2, 1))
    streak = m.noise(1.0, P((0.0011, 0.0011, 0.0004)), 11, 0.66)
    sn = m.math("ADD", m.math("DIVIDE", s.outputs[2], 6200), m.math("MULTIPLY", m.math("SUBTRACT", streak, 0.5), 0.9))
    c = m.mix(m.ramp(sn, [(0.52, (0, 0, 0)), (0.62, (1, 1, 1))]), c, (0.86, 0.88, 0.94, 1))
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", c)
    d.inputs["Roughness"].default_value = 0.95
    d.inputs["Specular IOR Level"].default_value = 0.0
    b = m.n("Bump")
    m.set(b, "Height", m.math("ADD", bw, m.noise(0.4, g.outputs["Position"], 6)))
    b.inputs["Strength"].default_value = 0.5
    b.inputs["Distance"].default_value = 0.5
    m.set(d, "Normal", b)
    return m.surface(d)


land = polar("land", H, landmat(), 3, 36000, 3000, 860)
far, nearc = coll("far"), coll("near")
gold = leaf("gold", PL + "plant_37.png", (1.0, 0.80, 0.42), 1.25, 0.45)
gold2 = leaf("gold2", PL + "plant_36.png", (1.05, 0.86, 0.45), 1.7, 0.45)
green = leaf("green", PL + "plant_36.png", (0.62, 0.66, 0.30), 1.5, 0.4)
bare = leaf("bare", PL + "plant_38.png", (1.3, 1.1, 0.9))
bush = leaf("bushl", PL + "plant_13.png", (1.5, 1.5, 0.8), 1.3)
thorn = leaf("thorn", PL + "plant_03.png", (0.92, 1.05, 0.5), 1.15, 0.45, rand=0.3)
abark = bark("abark", EZ + "bark/oak_color_1k.jpg", (0.42, 0.36, 0.3), (1, 0.6, 1))
U = [
    tuft("g1", 3, gold, 11, 0.95, 0.32, aspect=0.6),
    tuft("g2", 5, gold2, 12, 0.75, 0.4, aspect=0.75),
    tuft("g3", 8, gold, 12, 1.15, 0.35, aspect=0.58),
    tuft("g4", 9, green, 12, 0.6, 0.35, aspect=0.72),
    tuft("g5", 10, gold2, 13, 0.6, 0.45, aspect=0.8),
]
A = [acacia("a%d" % k, h, k + 2, thorn, abark, sp, dn) for k, (h, sp, dn) in enumerate([(7.5, 0.8, 1.2), (6.2, 0.95, 1.2), (9, 0.75, 1.0), (5.2, 0.9, 1.2)])]
print("acacia tris", [len(a.polygons) for a in A], flush=True)
P = ring(5200, 24, 46, 12, lambda x, y, q: fbm(x / 9, y / 9, 3, 71) + q * 0.3 > 0.55, 0.8)
r = np.random.default_rng(6)
scatter(U, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.55, 1.25, len(P)), nearc, 0.1)
spots = [(LK + 0.62, 31, 0, 1.0), (LK - 0.55, 40, 1, 1.1), (LK + 1.75, 34, 2, 0.95), (LK + 3.05, 30, 3, 1.05), (LK - 2.15, 36, 0, 0.9), (LK - 2.42, 44, 2, 1.0), (LK - 1.0, 33, 3, 0.8)]
for k, (a, d, i, s) in enumerate(spots):
    p = np.array([[np.sin(a) * d, np.cos(a) * d]])
    scatter([A[i]], on(p, H, 0.15), [k * 1.7], [s], nearc)
S = [tuft("s1", 6, bush, 16, 1.5, 0.5, 0.7, 0.5), tuft("s2", 7, bare, 8, 1.5, 0.4, 0.5, 0.68)]
P = ring(34, 26, 44, 14, None, 0.8)
scatter(S, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.6, 1.2, len(P)), nearc, 0.08)
P = ring(30000, 46, 420, 15, lambda x, y, q: q > sm(200, 420, np.hypot(x, y)) * 0.7, 0.62)
scatter(U, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.8, 1.9, len(P)), far, 0.1)
P = ring(900, 75, 2600, 16, lambda x, y, q: (fbm(x / 260, y / 260, 3, 44) + q * 0.35 > 0.62) & (np.hypot(x - np.sin(KOP) * 210, y - np.cos(KOP) * 210) > 60), 0.75)
scatter(A, on(P, H, 0.2), r.random(len(P)) * 6.28, r.uniform(0.6, 1.25, len(P)), far, 0.02)
P = ring(3200, 55, 1800, 17, lambda x, y, q: fbm(x / 130, y / 130, 3, 45) + q * 0.3 > 0.62, 0.7)
scatter(S, on(P, H, 0.1), r.random(len(P)) * 6.28, r.uniform(0.9, 2.0, len(P)), far, 0.05)
sky_world(HEIGHT, 0.055, 1.4)
sun(HEIGHT, (1, 0.80, 0.55), 3.4, 0.8)
paint("savanna", W, SP, which, [land])
