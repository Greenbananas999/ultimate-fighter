import sys
from warm import *

# A clearing in the rain forest with a stepped temple rising out of the trees.
W = int(sys.argv[-2])
SP = int(sys.argv[-1])
which = sys.argv[-3]
LK = SUN_U * 2 * np.pi - np.pi
HEIGHT = 0.75
sc = reset()
TEMPLE = LK + 2.62
SMALL = LK - 1.35
spot = lambda a, d: (np.sin(a) * d, np.cos(a) * d)


def H(X, Y):
    r = np.hypot(X, Y)
    z = sm(25, 90, r) * 5 * (fbm(X / 45, Y / 45, 4, 3) - 0.35) + sm(150, 900, r) * 190 * (fbm(X / 420, Y / 420, 6, 8) - 0.12)
    z = z + sm(900, 4200, r) * 700 * eroded(X / 1500 + 5.2, Y / 1500 + 1.1, 11, 24)
    for a, d, w in ((TEMPLE, 82, 42), (SMALL, 62, 20)):
        x, y = spot(a, d)
        k = np.exp(-((np.hypot(X - x, Y - y) / w) ** 4))
        z = z * (1 - k)
    return z


def landmat():
    m = M("land")
    g = m.n("NewGeometry")
    s = m.n("SeparateXYZ")
    m.set(s, 0, g.outputs["Position"])

    def P(k):
        mp = m.n("Mapping")
        m.set(mp, "Vector", g.outputs["Position"])
        mp.inputs["Scale"].default_value = (k,) * 3
        return mp

    lf = m.mix(1, m.tex(EN + "forrest_ground_03_2k_jpg/forrest_ground_03_diff_2k.jpg", P(0.3)), (0.42, 0.50, 0.24, 1), "MULTIPLY")
    wood = m.ramp(m.noise(0.06, g.outputs["Position"], 9, 0.72), [(0.35, (0.010, 0.022, 0.006)), (0.55, (0.035, 0.07, 0.015)), (0.7, (0.09, 0.13, 0.03))])
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", m.mix(m.ramp(m.math("DIVIDE", s.outputs[2], 30), [(0.1, (0, 0, 0)), (0.7, (1, 1, 1))]), lf, wood))
    d.inputs["Roughness"].default_value = 0.9
    d.inputs["Specular IOR Level"].default_value = 0.05
    b = m.n("Bump")
    m.set(b, "Height", m.noise(0.11, g.outputs["Position"], 8, 0.75))
    b.inputs["Strength"].default_value = 1
    b.inputs["Distance"].default_value = 6
    m.set(d, "Normal", b)
    return m.surface(d)


land = polar("land", H, landmat(), 3, 9000, 2600, 700)
far, nearc = coll("far"), coll("near")
old = stonework("old", (0.92, 1.0, 0.90), moss=0.7)


# --- the temple
def stepped(cl, at, turn, base, h, tiers, top=True):
    """Tier on tier with a steep stair up each side, and a small shrine with a tall crest on the top."""
    x, y, z0 = at
    c, s = np.cos(turn), np.sin(turn)
    P = lambda a, b, u: (x + a * c - b * s, y + a * s + b * c, z0 + u)
    g = np.random.default_rng(3)
    th = h / tiers
    for i in range(tiers):
        w = base * (1 - 0.80 * i / tiers)
        obj("tier", box("tier", w, w, th + 0.4, old), cl, P(0, 0, i * th - 0.4), (0, 0, turn))
        obj("lip", box("lip", w + 0.5, w + 0.5, th * 0.16, old), cl, P(0, 0, (i + 0.80) * th), (0, 0, turn))
    n = int(h / 0.42)
    run = base * 0.40
    for k in range(4):
        a = turn + k * np.pi / 2
        p = Parts()
        wide = base * 0.13
        for i in range(n):
            q0, q1 = i / n, (i + 1) / n
            y0, y1 = -(base / 2 + base * 0.11) + (run + base * 0.11) * q0, -(base / 2 + base * 0.11) + (run + base * 0.11) * q1
            za, zb = q0 * h - 0.3, q1 * h
            v = np.array([(-wide, y0, za), (wide, y0, za), (wide, y0, zb), (-wide, y0, zb), (-wide, y1, zb), (wide, y1, zb)])
            p.add(v, [[0, 1, 2, 3], [3, 2, 5, 4]], v[:, [0, 2]], 0)
        for sg in (1, -1):
            e = sg * (wide + 0.55)
            v = np.array([(e - 0.55, -(base / 2 + base * 0.12), -0.4), (e + 0.55, -(base / 2 + base * 0.12), -0.4), (e + 0.55, -(base / 2 + base * 0.12), 0.9), (e - 0.55, -(base / 2 + base * 0.12), 0.9), (e - 0.55, -(base / 2 - run), h + 0.7), (e + 0.55, -(base / 2 - run), h + 0.7), (e - 0.55, -(base / 2 - run), -0.4), (e + 0.55, -(base / 2 - run), -0.4)])
            p.add(v, [[0, 1, 2, 3], [3, 2, 5, 4], [1, 7, 5, 2], [6, 0, 3, 4]], v[:, [1, 2]], 0)
        obj("stair", p.mesh("stair", (old,), False), cl, (x, y, z0), (0, 0, a))
    if top:
        w = base * 0.17
        for q in ((-w * 0.36, 0, w * 0.28, w * 0.8), (w * 0.36, 0, w * 0.28, w * 0.8), (0, w * 0.28, w, w * 0.24)):
            obj("shrine", box("shrine", q[2], q[3], 3.0, old), cl, P(q[0], q[1], h), (0, 0, turn))
        obj("roof", box("roof", w * 1.12, w * 0.95, 1.2, old), cl, P(0, 0, h + 2.9), (0, 0, turn))
        obj("roof", box("roof", w * 0.9, w * 0.72, 0.9, old), cl, P(0, 0, h + 4.0), (0, 0, turn))
        for i in range(7):
            u = (i - 3) / 3
            hh = 3.6 * (1 - 0.42 * abs(u)) * g.uniform(0.7, 1.05)
            obj("crest", box("crest", w * 0.10, 0.8, hh, old), cl, P(u * w * 0.36, 0.2, h + 4.8), (0, 0, turn))
    for _ in range(26):
        a, d = g.random() * 6.28, base * g.uniform(0.62, 0.85)
        obj("fallen", box("fallen", g.uniform(0.7, 1.7), g.uniform(0.6, 1.1), g.uniform(0.5, 0.9), old), cl, (x + np.cos(a) * d, y + np.sin(a) * d, z0), (*g.normal(0, 0.2, 2), g.random() * 6))


x, y = spot(TEMPLE, 82)
stepped(far, (x, y, 0), -TEMPLE + 0.30, 40, 24, 8)
x, y = spot(SMALL, 62)
stepped(far, (x, y, 0), -SMALL - 0.4, 17, 9, 5, False)

# --- the forest
lv = leaf("lv", PL + "plant_20.png", (1.55, 1.6, 0.95), 1.15, 0.4, rand=0.5)
lv2 = leaf("lv2", PL + "plant_46.png", (0.42, 0.48, 0.24), 0.9, 0.45, rand=0.5)
lv3 = leaf("lv3", PL + "plant_13.png", (1.8, 1.75, 1.0), 1.15, 0.4, rand=0.5)
ban = leaf("ban", PL + "plant_31.png", (0.42, 0.60, 0.24), 1.0, 0.45, rand=0.35)
phil = leaf("phil", PL + "plant_23.png", (0.75, 0.95, 0.38), 1.0, 0.45, rand=0.35)
fan = leaf("fan", PL + "plant_05.png", (1.3, 1.5, 0.75), 1.3, 0.4, rand=0.35)
fern = leaf("fern", PL + "plant_34.png", (0.75, 1.0, 0.5), 1.2, 0.4, rand=0.35)
pal = leaf("pal", PL + "plant_02.png", (1.0, 1.2, 0.6), 1.2, 0.45, rand=0.3)
vine = leaf("vine", PL + "plant_33.png", (1.3, 1.6, 0.8), 1.2, 0.4)
jb = bark("jb", EN + "bark_brown_02_2k_jpg/bark_brown_02_diff_2k.jpg", (0.72, 0.72, 0.58), (1, 0.4, 1))
pb = bark("pbark", NAT + "P7070322.JPG", (0.50, 0.46, 0.38), (1, 0.6, 1))


def giant(name, Hh, seed, leafm, spread=0.42):
    """A forest giant: a tall bare trunk on plank-like roots, a wide crown, and vines hanging from it."""
    me = acacia(name, Hh, seed, leafm, jb, spread, 3.2, 0.40, 0.50, 0.66)
    g = np.random.default_rng(seed)
    p = Parts()
    for k in range(6):
        a = k * 1.047 + g.normal(0, 0.15)
        o = np.array([np.cos(a), np.sin(a), 0])
        s = np.array([-np.sin(a), np.cos(a), 0]) * 0.13
        t = np.linspace(0, 1, 8)
        R, Z = Hh * 0.03 + Hh * 0.10 * t, Hh * 0.17 * (1 - t) ** 2.2
        for sg in (1, -1):
            v = np.concatenate([o * R[:, None] + sg * s, o * R[:, None] + sg * s * 0.4 + np.array([0, 0, 1.0]) * Z[:, None]])
            i = np.arange(7)
            p.add(v, np.stack([i, i + 1, i + 9, i + 8], 1)[:, :: sg], np.stack([np.tile(t, 2), v[:, 2] * 0.3], 1), 1)
    for k in range(16):
        a, d = g.random() * 6.28, Hh * spread * g.uniform(0.15, 0.8)
        z1, L = Hh * g.uniform(0.62, 0.8), Hh * g.uniform(0.2, 0.62)
        t = np.linspace(0, 1, 9)
        path = np.stack([np.cos(a) * d + 0.4 * np.sin(t * 5 + k), np.sin(a) * d + 0.3 * np.cos(t * 4 + k), z1 - L * t], 1)
        p.add(*tube(path, np.full(9, 0.03), 5), 1)
        n = int(L * 1.6)
        B = np.stack([np.interp(g.random(n), t, path[:, q]) for q in range(3)], 1)
        al = norm(np.stack([g.normal(0, 0.5, n), g.normal(0, 0.5, n), -np.ones(n)], 1))
        sd = norm(np.cross(al, g.normal(0, 1, (n, 3))))
        v, f, u = cards(B, al, sd, g.uniform(0.5, 1.0, n), 0.28)
        p.add(v, f, u, 2)
    return me, p.mesh(name + "v", (leafm, jb, vine))


G = [giant("g%d" % k, h, k + 2, m_, s) for k, (h, m_, s) in enumerate([(24, lv, 0.42), (28, lv2, 0.36), (20, lv3, 0.45), (17, lv, 0.5)])]
Q = [palm("p%d" % k, h, k + 1, pal, pb, fronds=22, L=l, lean=q) for k, (h, l, q) in enumerate([(8, 3.2, 0.14), (11, 3.4, 0.1), (5, 3.0, 0.2)])]
V = [acacia("u%d" % k, h, k + 9, m_, jb, 0.55, 2.6, 0.6, 1.0, 0.7) for k, (h, m_) in enumerate([(6, lv), (7.5, lv3), (5, lv2), (9, lv)])]  # young trees and thickets
B_ = [
    broad("b1", 1, ban, 11, 2.3, 0.30, (0.15, 0.9)),
    broad("b2", 2, ban, 9, 3.2, 0.27, (0.0, 0.7), 0.35),
    broad("b3", 3, phil, 13, 1.1, 0.62, (0.5, 1.2), 0.6),
    broad("b4", 4, fan, 12, 1.5, 0.75, (0.3, 1.0), 0.6),
    broad("b5", 5, fern, 15, 1.2, 0.40, (0.4, 1.1)),
    broad("b6", 6, fern, 14, 0.8, 0.45, (0.5, 1.2)),
    broad("b7", 7, phil, 11, 0.8, 0.65, (0.6, 1.2), 0.5),
]
r = np.random.default_rng(6)


def plant_all(meshes, P, lo, hi, cl, tilt=0.03, sink=0.1):
    scatter(meshes, on(P, H, sink), r.random(len(P)) * 6.28, r.uniform(lo, hi, len(P)), cl, tilt)


def view(x, y, q=0):
    """Keep the way to both temples open."""
    a = lam(x, y)
    d = np.hypot(x, y)
    return ((near_ang(a, TEMPLE) > 0.27 + 12 / d) | (d > 125)) & ((near_ang(a, SMALL) > 0.20) | (d > 80))


P = ring(560, 24, 34, 12, lambda x, y, q: fbm(x / 7, y / 7, 3, 71) + q * 0.35 > 0.58 - 0.1, 0.8)
plant_all(B_, P, 0.55, 1.15, nearc)
for k, (a, d, i, s) in enumerate([(LK + 0.62, 30, 0, 1.0), (LK - 0.42, 34, 2, 1.1), (LK + 1.55, 31, 3, 1.15), (LK - 2.35, 32, 1, 0.95), (LK - 0.85, 29, 3, 1.0), (LK + 1.80, 36, 0, 1.05), (LK - 1.95, 36, 2, 1.1)]):
    for me in G[i]:
        scatter([me], on(np.array([spot(a, d)]), H, 0.1), [k * 1.9], [s], nearc)
P = ring(20, 26, 38, 22, lambda x, y, q: view(x, y) & (near_ang(lam(x, y), LK) > 0.18), 0.8)
plant_all(Q, P, 0.7, 1.1, nearc)
P = ring(26, 27, 38, 33, lambda x, y, q: view(x, y) & (near_ang(lam(x, y), LK) > 0.22), 0.8)
plant_all(V, P, 0.6, 1.1, nearc)
P = ring(900, 38, 260, 34, view, 0.7)
plant_all(V, P, 0.8, 1.7, far)
P = ring(640, 40, 330, 14, lambda x, y, q: view(x, y) & (near_ang(lam(x, y), LK) > 0.10 * (np.hypot(x, y) < 90)), 0.75)
rot, sc_ = r.random(len(P)) * 6.28, r.uniform(0.85, 1.5, len(P))
for part in (0, 1):
    scatter([g_[part] for g_ in G], on(P, H, 0.1), rot, sc_, far)
P = ring(420, 38, 260, 15, view, 0.7)
plant_all(Q, P, 0.7, 1.4, far)
P = ring(9000, 34, 210, 16, lambda x, y, q: (np.hypot(x - spot(TEMPLE, 82)[0], y - spot(TEMPLE, 82)[1]) > 27) & (np.hypot(x - spot(SMALL, 62)[0], y - spot(SMALL, 62)[1]) > 12) & (view(x, y) | (q > 0.72)), 0.65)
plant_all(B_, P, 0.6, 1.7, far)
# saplings that have taken root on the temple steps
S = [tuft("s1", 8, vine, 22, 1.2, 0.5, 0.8, 0.26), B_[4], B_[5], tuft("s2", 9, lv, 9, 1.5, 0.3, 0.6, 0.7)]
g = np.random.default_rng(12)
x, y = spot(TEMPLE, 82)
c, s = np.cos(-TEMPLE + 0.30), np.sin(-TEMPLE + 0.30)
for k in range(230):
    i = int(g.integers(0, 8))
    w0 = 40 * (1 - 0.80 * i / 8) / 2
    side, u = int(g.integers(4)), g.uniform(-1, 1) * w0
    if abs(u) < 6.2:
        continue
    q = [(u, -w0 + 0.5), (u, w0 - 0.5), (-w0 + 0.5, u), (w0 - 0.5, u)][side]
    scatter([S[k % 4]], [(x + q[0] * c - q[1] * s, y + q[0] * s + q[1] * c, (i + 1) * 3.0 - 0.1)], [g.random() * 6], [g.uniform(0.5, 1.3)], far)
sky_world(HEIGHT, 0.10, 2.0)
sun(HEIGHT, (1, 0.90, 0.68), 3.4, 1.5)
paint("jungle", W, SP, which, [land], 44)
