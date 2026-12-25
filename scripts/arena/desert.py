import sys
from warm import *

# Dunes in late sun: a half-buried temple, a palm grove, and three pyramids far off.
W = int(sys.argv[-2])
SP = int(sys.argv[-1])
which = sys.argv[-3]
LK = SUN_U * 2 * np.pi - np.pi
HEIGHT = 0.30
sc = reset()
TEMPLE = LK + 2.55
PYR = LK - 2.35
OASIS = LK - 1.15
spot = lambda a, d: (np.sin(a) * d, np.cos(a) * d)


def dunes(X, Y, size, seed, turn):
    """Long ridges: a gentle side facing the wind, a sharp crest, and a steep slip face behind."""
    c, s = np.cos(turn), np.sin(turn)
    x, y = (X * c - Y * s) / size, (X * s + Y * c) / size
    x = x + 1.5 * (fbm(x * 0.35, y * 0.35, 3, seed) - 0.5) * 2 + 0.35 * np.sin(y * 1.1 + 5 * fbm(x * 0.3 + 4, y * 0.3, 2, seed + 5))
    p = x - np.floor(x)
    h = np.where(p < 0.72, (p / 0.72) ** 1.5, np.clip(1 - (p - 0.72) / 0.28, 0, 1) ** 0.9)
    return h * (0.35 + 0.95 * fbm(x * 0.4 + 9, y * 0.5 + 3, 3, seed + 9))


def H(X, Y):
    r = np.hypot(X, Y)
    z = sm(24, 90, r) * 5.5 * dunes(X, Y, 48, 3, 0.5) + sm(90, 420, r) * 26 * dunes(X, Y, 210, 8, 0.75) + sm(500, 2600, r) * 95 * dunes(X, Y, 900, 14, 0.4)
    # level ground at the temple, the pyramids and the palms
    for a, d, w, flat in ((TEMPLE, 72, 46, 0.3), (PYR, 1000, 560, 4), (OASIS, 120, 45, -0.4)):
        x, y = spot(a, d)
        k = np.exp(-((np.hypot(X - x, Y - y) / w) ** 4))
        z = z * (1 - k) + flat * k
    # table mountains on the horizon
    m = sm(5200, 7600, r) * sm(0.50, 0.56, fbm(X / 3300 + 1, Y / 3300 + 6, 5, 31) + 0.03 * ridged(X / 700, Y / 700, 4, 5))
    return z + m * (330 + 90 * fbm(X / 5000, Y / 5000, 2, 3))


def sandmat():
    m = M("sand")
    g = m.n("NewGeometry")
    nz = m.n("SeparateXYZ")
    m.set(nz, 0, g.outputs["Normal"])
    s = m.n("SeparateXYZ")
    m.set(s, 0, g.outputs["Position"])

    def P(k):
        mp = m.n("Mapping")
        m.set(mp, "Vector", g.outputs["Position"])
        mp.inputs["Scale"].default_value = k
        return mp

    c = m.ramp(m.noise(0.02, g.outputs["Position"], 7), [(0.3, (0.60, 0.36, 0.17)), (0.7, (0.74, 0.48, 0.25))])
    r1 = m.tex(EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", P((0.0035, 0.0035, 0.012)), proj=0.3)
    rk = m.mix(1, m.mix(1, r1, (1.6, 0.95, 0.62, 1), "MULTIPLY"), m.ramp(m.noise(1, P((0.0006, 0.0006, 0.022)), 6), [(0.35, (0.55, 0.5, 0.5)), (0.65, (1.25, 1.2, 1.15))]), "MULTIPLY")
    c = m.mix(m.math("MULTIPLY", m.ramp(nz.outputs[2], [(0.55, (1, 1, 1)), (0.75, (0, 0, 0))]), m.math("GREATER_THAN", s.outputs[2], 110)), c, rk)
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", c)
    d.inputs["Roughness"].default_value = 0.95
    d.inputs["Specular IOR Level"].default_value = 0.0
    wv = m.n("TexWave")
    m.set(wv, "Vector", P((1, 1, 1)))
    wv.inputs["Scale"].default_value = 1.6
    wv.inputs["Distortion"].default_value = 9
    wv.inputs["Detail"].default_value = 3
    wv.inputs["Detail Scale"].default_value = 0.35
    b = m.n("Bump")
    m.set(b, "Height", m.math("ADD", m.math("MULTIPLY", wv.outputs[1], 0.10), m.math("MULTIPLY", m.noise(0.6, g.outputs["Position"], 5), 0.4)))
    b.inputs["Strength"].default_value = 0.35
    b.inputs["Distance"].default_value = 0.5
    m.set(d, "Normal", b)
    return m.surface(d)


land = polar("land", H, sandmat(), 3, 16000, 3000, 900)
far, nearc = coll("far"), coll("near")
SAND = EN + "sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg"
stone = plain("stone", (0.70, 0.47, 0.29), 0.9, SAND, 0.18, 0.9, 0.7)
blocks = stonework("blocks", (1.75, 1.12, 0.70))
dark = plain("dark", (0.50, 0.32, 0.2), 0.9, SAND, 0.3, 0.9, 0.7)


def column(name, H_, R, mat, seed, broken=1.0, capital=True):
    """A temple column built of drums, swelling towards the foot, with a bud capital."""
    g = np.random.default_rng(seed)
    p = Parts()
    z, h = 0.0, H_ * broken
    while z < h:
        d = min(R * g.uniform(1.1, 1.5), h - z + 0.02)
        n = 20
        t = np.array([0, 0.03, 0.5, 0.97, 1.0])
        rr = R * (1 - 0.16 * (z + t * d) / H_) * np.array([0.965, 1, 1, 1, 0.965])
        pts = np.stack([np.full(5, g.normal(0, 0.012)), np.full(5, g.normal(0, 0.012)), z + t * d], 1)
        p.add(*tube(pts, rr, n, 4, 0.3), 0)
        z += d
    if broken >= 1 and capital:
        t = np.linspace(0, 1, 9)
        rr = R * np.interp(t, [0, 0.12, 0.45, 0.8, 0.86, 1], [0.84, 0.95, 1.32, 1.5, 1.05, 1.05])
        p.add(*tube(np.stack([0 * t, 0 * t, h + t * R * 2.6], 1), rr, 20, 4, 0.3), 0)
    else:
        a = np.linspace(0, 2 * np.pi, 20, endpoint=False)
        rim = np.stack([np.cos(a) * R * 0.84, np.sin(a) * R * 0.84, h + 0.25 * np.sin(a * 2 + seed) + g.random(20) * 0.12 - 0.1], 1)
        v = np.vstack([[0, 0, h + 0.1], rim])
        f = [[0, 1 + i, 1 + (i + 1) % 20, 0] for i in range(20)]
        p.add(v, [[a_, b_, c_, c_] for a_, b_, c_, _ in f], v[:, :2] * 0.3, 0)
    return p.mesh(name, (mat,))


# the temple: a gate with sloping towers, and what is left of a pillared court
tx, ty = spot(TEMPLE, 72)
turn = -TEMPLE + 0.42
T = coll("temple_parts")
far.children.link(T)
bpy.context.scene.collection.children.unlink(T)


def at(x, y, z=0.0):
    c, s = np.cos(turn), np.sin(turn)
    return (tx + x * c - y * s, ty + x * s + y * c, z)


def pylon(name, w, d, h, slope, mat):
    v, f, u = [], [], []
    b = np.array([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)])
    n = 14
    for i in range(n + 1):
        q = i / n
        k = b * (1 - slope * q * np.array([1.0 * h / w, 1.0 * h / d]))
        out = 1.0 if i < n - 1 else 1.05
        v += [(x * out, y * out, q * h) for x, y in k]
    for i in range(n):
        for j in range(4):
            a, c = i * 4 + j, i * 4 + (j + 1) % 4
            f.append([a, c, c + 4, a + 4])
    f.append([n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3])
    v = np.array(v)
    return mesh(name, v, f, np.stack([v[:, 0] + v[:, 1], v[:, 2]], 1) * 0.55, (mat,), False)


for x, s in ((-10.5, 1.0), (10.5, 0.86)):
    obj("pylon", pylon("pylon", 16, 5.5, 17.5 * s, 0.16, blocks), T, at(x, 14, -1), (0, 0, turn))
obj("lintel", box("lintel", 7.5, 4.2, 2.2, blocks, 1), T, at(0, 14, 8.6), (0, 0, turn))
obj("jamb", box("jamb", 1.6, 4.4, 10, dark, 0.2), T, at(-2.6, 14, -1), (0, 0, turn))
obj("jamb", box("jamb", 1.6, 4.4, 10, dark, 0.2), T, at(2.6, 14, -1), (0, 0, turn))
g = np.random.default_rng(4)
for row in (-1, 1):
    for i in range(7):
        y = 7 - i * 4.6
        br = [1, 1, 0.8, 1, 0.45, 1, 0.3][i] if row > 0 else [1, 1, 1, 0.55, 1, 0.7, 0.2][i]
        for col, off in ((0, 7.5), (1, 12.5)):
            b2 = min(1, br + 0.15 * col)
            obj("col", column("c", 9.5, 0.95, stone, i * 7 + col + row + 1, b2), T, at(row * off, y, -0.8), (g.normal(0, 0.012), g.normal(0, 0.012), g.random() * 6))
        if i < 2:
            obj("beam", box("beam", 6.6, 1.7, 1.3, stone, 0.2), T, at(row * 10, y, 11.1), (0, 0, turn))
for k in range(26):
    q = (g.uniform(-19, 19), g.uniform(-30, 8))
    obj("block", box("b", g.uniform(0.8, 2.2), g.uniform(0.7, 1.4), g.uniform(0.6, 1.1), stone, 0.3), T, at(*q, 0.1), tuple(g.normal(0, 0.25, 2)) + (g.random() * 6,))
# two seated giants would be too much: one tall needle of stone, and one that fell
for x, y, tilt in ((-20, -20, 0.0), (17.5, -31, 1.48)):
    v = [(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0), (-0.72, -0.72, 15), (0.72, -0.72, 15), (0.72, 0.72, 15), (-0.72, 0.72, 15), (0, 0, 16.4)]
    ob = mesh("needle", v, [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 8, 8], [5, 6, 8, 8], [6, 7, 8, 8], [7, 4, 8, 8]], [(a * 0.2, c * 0.2) for a, b, c in v], (dark,), False)
    obj("needle", ob, T, at(x, y, -1 if not tilt else 0.4), (tilt, 0, turn + (0.5 if tilt else 0)))


# pyramids: courses of blocks worn by the wind
def pyramid(size, h, seed):
    n = 60
    a = np.arange(4 * n)
    side, t = a // n, (a % n) / n
    base = np.array([(-1, -1), (1, -1), (1, 1), (-1, 1)], float)
    ed = base[side] * (1 - t)[:, None] + base[(side + 1) % 4] * t[:, None]
    rows, v = 70, []
    for i in range(rows + 1):
        q = i / rows
        k = 1 - q
        wob = 1 + (fbm(ed[:, 0] * 9 + seed, ed[:, 1] * 9 + q * 14, 4, seed) - 0.5) * 0.045
        for up in (0, 1):
            v.append(np.column_stack([ed * (k * size / 2 * wob)[:, None], np.full(4 * n, min(h, (i + up) / rows * h))]))
    v = np.concatenate(v)
    N_ = 4 * n
    i, j = np.meshgrid(np.arange(2 * rows + 1), np.arange(N_), indexing="ij")
    f = np.stack([i * N_ + j, i * N_ + (j + 1) % N_, (i + 1) * N_ + (j + 1) % N_, (i + 1) * N_ + j], -1).reshape(-1, 4)
    return mesh("pyr", v, f, None, (plain("pyr", (0.72, 0.47, 0.28), 0.95, SAND, 0.02, 0.7, 0.4),), False)


for da, d, s, h in ((0.0, 900, 330, 210), (0.27, 1250, 320, 203), (-0.21, 1000, 170, 104)):
    obj("pyr", pyramid(s, h, int(d)), far, (*spot(PYR + da, d), -2), (0, 0, 0.35))

pal = leaf("palm", PL + "plant_39.png", (0.85, 0.95, 0.55), 1.15, 0.4)
dry = leaf("dead", PL + "plant_39.png", (2.6, 1.7, 0.9), 1.0, 0.3)
pb = bark("pbark", NAT + "P7070322.JPG", (0.62, 0.5, 0.4), (1, 0.6, 1))
G = [palm("p%d" % k, h, k + 1, pal, pb, fronds=34, L=l, lean=q, drymat=dry) for k, (h, l, q) in enumerate([(9, 3.6, 0.16), (7, 3.4, 0.3), (11, 3.8, 0.1), (5, 3.2, 0.2)])]
gr = leaf("gr", PL + "plant_37.png", (1.05, 0.88, 0.6), 1.1)
gg = leaf("gg", PL + "plant_36.png", (0.75, 0.75, 0.42), 1.5)
br = leaf("br", PL + "plant_38.png", (1.4, 1.15, 0.9))
U = [tuft("g1", 3, gr, 8, 0.7, 0.3, aspect=0.6), tuft("g2", 5, gg, 9, 0.7, 0.3, aspect=0.72), tuft("g3", 6, br, 7, 1.1, 0.3, 0.5, 0.68), tuft("g4", 8, gr, 7, 0.9, 0.25, aspect=0.6)]
P = ring(150, 24, 44, 12, lambda x, y, q: fbm(x / 9, y / 9, 3, 71) + q * 0.1 > 0.56, 0.8)
r = np.random.default_rng(6)
scatter(U, on(P, H, 0.08), r.random(len(P)) * 6.28, r.uniform(0.5, 1.1, len(P)), nearc, 0.1)
for k, (a, d, i, s) in enumerate([(LK + 0.75, 32, 0, 1), (LK + 0.86, 34, 1, 1), (LK + 0.68, 37, 3, 1), (LK - 0.62, 35, 2, 1), (LK - 0.50, 38, 0, 0.8), (LK - 0.72, 31, 3, 0.8), (LK + 1.75, 33, 1, 1.05), (LK + 1.66, 36, 2, 0.9), (LK - 1.75, 36, 0, 0.95)]):
    scatter([G[i]], on(np.array([spot(a, d)]), H, 0.15), [k * 1.9], [s], nearc)
x, y = spot(OASIS, 120)
P = np.random.default_rng(9).normal(0, 1, (75, 2)) * (22, 17) + (x, y)
scatter(G, on(P, H, 0.2), r.random(len(P)) * 6.28, r.uniform(0.8, 1.25, len(P)), far, 0.02)
P = np.random.default_rng(10).normal(0, 1, (500, 2)) * (26, 20) + (x, y)
scatter(U, on(P, H, 0.1), r.random(len(P)) * 6.28, r.uniform(0.9, 1.9, len(P)), far, 0.1)
P = ring(700, 44, 500, 15, lambda x, y, q: fbm(x / 40, y / 40, 3, 72) > 0.54, 0.7)
scatter(U, on(P, H, 0.08), r.random(len(P)) * 6.28, r.uniform(0.7, 1.6, len(P)), far, 0.1)
sky_world(HEIGHT, 0.05, 3.0)
sun(HEIGHT, (1, 0.70, 0.42), 3.8, 1.0)
paint("desert", W, SP, which, [land])
