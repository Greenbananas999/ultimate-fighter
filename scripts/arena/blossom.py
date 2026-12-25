import sys
from warm import *
from where import OUT

# A mountain garden in spring: cherry trees in flower, a five-storey pagoda, and a white cone above the mist.
W = int(sys.argv[-2])
SP = int(sys.argv[-1])
which = sys.argv[-3]
LK = SUN_U * 2 * np.pi - np.pi
HEIGHT = 0.5
sc = reset()
PEAK = LK + 2.75
PAG = LK + 1.95
HALL = LK - 1.75
spot = lambda a, d: (np.sin(a) * d, np.cos(a) * d)
FLAT = ((PAG, 88, 26, 5.5), (HALL, 105, 30, 7.0))


def H(X, Y):
    r = np.hypot(X, Y)
    z = sm(26, 120, r) * 13 * (fbm(X / 75, Y / 75, 4, 3) - 0.28) + sm(150, 900, r) * 150 * (fbm(X / 420, Y / 420, 6, 8) - 0.18)
    z = z + sm(900, 5200, r) * (1250 - 900 * np.exp(-((near_ang(lam(X, Y), PEAK) / 0.5) ** 2))) * eroded(X / 1900 + 5.2, Y / 1900 + 1.1, 11, 24) * (0.55 + 0.75 * fbm(X / 4200, Y / 4200, 2, 40))
    x0, y0 = spot(PEAK, 21000)
    dx, dy = X - x0, Y - y0
    q = np.hypot(dx, dy) / 15500
    a = np.arctan2(dy, dx)
    gully = ridged(np.cos(a) * 6 + 3, np.sin(a) * 6 + q * 1.1, 6, 6)
    cone = np.minimum(np.clip(1 - q, 0, 1), 0.93 + 0.012 * np.sin(a * 3 + 1))
    z = z + 7600 * cone**2.3 * (1 - 0.07 * (1 - gully) * sm(0.05, 0.2, q))
    for a, d, w, flat in FLAT:
        x, y = spot(a, d)
        k = np.exp(-((np.hypot(X - x, Y - y) / w) ** 4))
        z = z * (1 - k) + flat * k
    return z


def landmat():
    m = M("land")
    g = m.n("NewGeometry")
    s = m.n("SeparateXYZ")
    m.set(s, 0, g.outputs["Position"])

    def P(k):
        mp = m.n("Mapping")
        m.set(mp, "Vector", g.outputs["Position"])
        mp.inputs["Scale"].default_value = k if isinstance(k, tuple) else (k,) * 3
        return mp

    gr = m.mix(1, m.tex(OUT + "petals.webp", P(0.36)), (0.75, 0.80, 0.70, 1), "MULTIPLY")
    wood = m.ramp(m.noise(0.05, g.outputs["Position"], 8, 0.7), [(0.35, (0.012, 0.024, 0.012)), (0.55, (0.045, 0.075, 0.025)), (0.7, (0.10, 0.12, 0.04))])
    c = m.mix(m.ramp(m.math("DIVIDE", s.outputs[2], 40), [(0.35, (0, 0, 0)), (0.9, (1, 1, 1))]), gr, wood)
    up = m.math("DIVIDE", s.outputs[2], 6500)
    c = m.mix(m.ramp(up, [(0.16, (0, 0, 0)), (0.3, (1, 1, 1))]), c, (0.10, 0.10, 0.13, 1))
    streak = m.noise(1.0, P((0.0014, 0.0014, 0.00035)), 11, 0.66)
    c = m.mix(m.ramp(m.math("ADD", up, m.math("MULTIPLY", m.math("SUBTRACT", streak, 0.5), 0.8)), [(0.40, (0, 0, 0)), (0.50, (1, 1, 1))]), c, (0.88, 0.90, 0.95, 1))
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", c)
    d.inputs["Roughness"].default_value = 0.95
    d.inputs["Specular IOR Level"].default_value = 0.0
    b = m.n("Bump")
    m.set(b, "Height", m.noise(0.09, g.outputs["Position"], 8, 0.7))
    b.inputs["Strength"].default_value = 0.6
    b.inputs["Distance"].default_value = 4
    m.set(d, "Normal", b)
    return m.surface(d)


land = polar("land", H, landmat(), 3, 30000, 3000, 860)
far, nearc = coll("far"), coll("near")


# --- buildings
def tiles(name, color):
    m = M(name)
    tc = m.n("TexCoord")
    w = m.n("TexWave")
    m.set(w, "Vector", tc.outputs["UV"])
    w.inputs["Scale"].default_value = 1.0
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", m.mix(1, (*color, 1), m.ramp(w.outputs[1], [(0, (0.35, 0.35, 0.35)), (0.6, (1.2, 1.2, 1.2))]), "MULTIPLY"))
    d.inputs["Roughness"].default_value = 0.55
    b = m.n("Bump")
    m.set(b, "Height", w.outputs[1])
    b.inputs["Strength"].default_value = 1
    b.inputs["Distance"].default_value = 0.12
    m.set(d, "Normal", b)
    return m.surface(d)


roof = tiles("tiles", (0.085, 0.095, 0.115))
red = plain("red", (0.42, 0.055, 0.03), 0.6)
wood = plain("wood", (0.10, 0.055, 0.035), 0.8)
white = plain("plaster", (0.74, 0.70, 0.62), 0.9)
goldm = plain("gold", (0.75, 0.48, 0.14), 0.35)
base = stonework("base", (0.95, 0.95, 0.95), moss=0.4)


def swept_roof(name, wx, wy, ix, iy, h, lift):
    """Four slopes that curve up to an inner square, with the corners of the eaves turned up."""
    p = Parts()
    ns, nt = 24, 12
    for k in range(4):
        ax, ay, jx, jy = (wx, wy, ix, iy) if k % 2 == 0 else (wy, wx, iy, ix)
        s, t = np.meshgrid(np.linspace(-1, 1, ns + 1), np.linspace(0, 1, nt + 1), indexing="ij")
        hw, off = ax + (jx - ax) * t, ay + (jy - ay) * t
        z = h * (0.45 * t + 0.55 * t**2.2) + lift * np.abs(s) ** 3.5 * (1 - t) ** 1.6
        x, y = s * hw, -(off + 0.25 * lift * np.abs(s) ** 4 * (1 - t))
        a = k * np.pi / 2
        v = np.stack([x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a), z], -1).reshape(-1, 3)
        i, j = np.meshgrid(np.arange(ns), np.arange(nt), indexing="ij")
        q = i * (nt + 1) + j
        f = np.stack([q, q + nt + 1, q + nt + 2, q + 1], -1).reshape(-1, 4)
        uv = np.stack([x * 1.5, t * 0], -1).reshape(-1, 2)
        p.add(v, f, uv, 0)
        # underside and the edge of the eaves
        p.add(v - [0, 0, 0.22], f[:, ::-1], uv, 1)
        e = np.arange(ns + 1) * (nt + 1)
        rim = np.concatenate([v[e], v[e] - [0, 0, 0.22]])
        n = ns + 1
        p.add(rim, [[i_ + n, i_ + n + 1, i_ + 1, i_] for i_ in range(ns)], rim[:, :2], 1)
    return p.mesh(name, (roof, wood))


def storey(cl, at, turn, w, d, h, bays):
    """White walls between red posts, with a railing round them."""
    x, y, z = at
    c, s = np.cos(turn), np.sin(turn)
    P = lambda a, b, u=0.0: (x + a * c - b * s, y + a * s + b * c, z + u)
    obj("wall", box("wall", 2 * w - 0.3, 2 * d - 0.3, h, white), cl, P(0, 0), (0, 0, turn))
    post = box("post", 0.3, 0.3, h, red)
    dark = box("dark", 2 * w / bays * 0.62, 2 * d - 0.2, h * 0.72, wood)
    dark2 = box("dark2", 2 * w - 0.2, 2 * d / bays * 0.62, h * 0.72, wood)
    for i in range(bays + 1):
        u = -1 + 2 * i / bays
        for q in ((u * w, -d), (u * w, d), (-w, u * d), (w, u * d)):
            obj("post", post, cl, P(*q), (0, 0, turn))
    obj("door", dark, cl, P(0, 0), (0, 0, turn))
    obj("door", dark2, cl, P(0, 0), (0, 0, turn))
    for z_, b in ((h - 0.35, 0.3), (h * 0.74, 0.18)):
        obj("beam", box("beam", 2 * w + 0.5, 2 * d + 0.5, b, red), cl, P(0, 0, z_), (0, 0, turn))
    for q in ((0, -d - 0.75, 2 * w + 1.5, 0.1), (0, d + 0.75, 2 * w + 1.5, 0.1), (-w - 0.75, 0, 0.1, 2 * d + 1.5), (w + 0.75, 0, 0.1, 2 * d + 1.5)):
        for u in (0.85, 0.5):
            obj("rail", box("rail", q[2], q[3], 0.1, red), cl, P(q[0], q[1], u), (0, 0, turn))


def pagoda(cl, at, turn, floors=5):
    x, y, z = at
    obj("base", box("base", 13, 13, 1.6, base, 1.0), cl, (x, y, z - 0.4), (0, 0, turn))
    z += 1.2
    w = 3.9
    for i in range(floors):
        storey(cl, (x, y, z), turn, w, w, 3.3, 3)
        top = i == floors - 1
        obj("roof", swept_roof("roof", w + 2.7, w + 2.7, 0.05 if top else w - 0.6, 0.05 if top else w - 0.6, 3.4 if top else 1.55, 0.75), cl, (x, y, z + 3.2), (0, 0, turn))
        z += 4.45
        w -= 0.42
    obj("spire", mesh("spire", *tube([(0, 0, 0), (0, 0, 2), (0, 0, 7.5)], [0.16, 0.12, 0.03], 8), (goldm,)), cl, (x, y, z + 2.0))
    for i in range(9):
        r_ = 0.62 - i * 0.045
        obj("ring", mesh("ring", *tube([(0, 0, 0), (0, 0, 0.06), (0, 0, 0.2), (0, 0, 0.26)], [r_ * 0.8, r_, r_, r_ * 0.8], 14), (goldm,)), cl, (x, y, z + 3.0 + i * 0.42))


def hall(cl, at, turn):
    x, y, z = at
    obj("base", box("base", 21, 14, 1.8, base, 1.0), cl, (x, y, z - 0.6), (0, 0, turn))
    storey(cl, (x, y, z + 1.2), turn, 8, 4.6, 4.0, 5)
    obj("roof", swept_roof("roof", 11.4, 8.0, 5.2, 0.25, 5.2, 0.9), cl, (x, y, z + 5.1), (0, 0, turn))
    obj("ridge", box("ridge", 11, 0.6, 0.8, wood), cl, (x, y, z + 10.1), (0, 0, turn))


for a, d, w_, h_ in FLAT:
    x, y = spot(a, d)
    (pagoda if a == PAG else hall)(far, (x, y, h_), -a + 0.35)

# --- trees
blossom_picture(WORK + "blossom.png")
bl = leaf("bl", WORK + "blossom.png", (1.0, 0.95, 0.97), 1.25, 0.5, rand=0.12)
bl2 = leaf("bl2", WORK + "blossom.png", (1.0, 0.84, 0.90), 1.2, 0.5, rand=0.12)
cb = bark("cherry", EZ + "bark/oak_color_1k.jpg", (0.20, 0.16, 0.15))
C = [acacia("c%d" % k, h, k + 3, [bl, bl2][k % 2], cb, sp_, 1.3, 0.55, 0.42, 0.85) for k, (h, sp_) in enumerate([(7.5, 0.62), (6.6, 0.7), (8.4, 0.58), (5.6, 0.75)])]
pine = leaf("pine", EZ + "leaves/pine_color.png", (0.42, 0.52, 0.36))
sp = leaf("sp", PL + "plant_30.png", (0.40, 0.52, 0.34))
pb = bark("pineb", EZ + "bark/pine_color_1k.jpg", (0.55, 0.42, 0.36))
grn = leaf("grn", EZ + "leaves/ash_color.png", (0.62, 0.78, 0.36), 1.0, 0.4)
N_ = [spruce("p%d" % k, h, k + 1, [sp, pine][k % 2], pb, bare=b, wide=w, dens=1.7, card=0.85) for k, (h, w, b) in enumerate([(12, 0.24, 0.06), (15, 0.21, 0.08)])]
N_ += [tree("t1", "ash1", grn, cb, 11), tree("t2", "oak1", grn, cb, 9), acacia("t3", 8, 5, sp, pb, 0.6, 1.6)]
az = leaf("az", PL + "plant_33.png", (0.72, 0.85, 0.5), 1.1)
az2 = leaf("az2", WORK + "blossom.png", (1.0, 0.55, 0.68), 1.0)
gg = leaf("gg", PL + "plant_36.png", (0.42, 0.72, 0.28), 1.6, 0.45)
fe = leaf("fe", PL + "plant_25.png", (0.42, 0.62, 0.32))
U = [tuft("g1", 3, gg, 12, 0.5, 0.35, aspect=0.75), tuft("g2", 5, gg, 13, 0.7, 0.35, aspect=0.7), tuft("f1", 1, fe, 16, 0.6, 0.2, 1.1, 0.65, True), tuft("b1", 6, az, 34, 1.0, 0.5, 0.9, 0.28), tuft("g3", 7, gg, 13, 0.4, 0.4, aspect=0.8), tuft("b2", 8, az2, 16, 0.8, 0.45, 1.0, 0.9)]
r = np.random.default_rng(6)
P = ring(1500, 24, 40, 12, lambda x, y, q: fbm(x / 8, y / 8, 3, 71) + q * 0.25 > 0.55, 0.8)
scatter(U, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.55, 1.2, len(P)), nearc, 0.08)
for k, (a, d, i, s) in enumerate([(LK + 0.50, 30, 0, 1), (LK + 0.86, 35, 1, 1.05), (LK - 0.50, 31, 3, 0.95), (LK - 0.95, 36, 2, 1.1), (LK + 1.42, 31, 2, 1.1), (LK + 2.35, 33, 3, 0.95), (LK + 3.12, 31, 0, 0.95), (LK - 2.72, 35, 1, 1.05), (LK - 2.2, 30, 0, 0.9), (LK - 1.38, 38, 1, 1.1), (LK + 0.12, 42, 2, 1.0)]):
    scatter([C[i]], on(np.array([spot(a, d)]), H, 0.1), [k * 1.7 + 0.4], [s], nearc)
# a stand of bamboo on one side
bam = leaf("bam", PL + "plant_28.png", (0.85, 1.05, 0.55), 1.1, 0.45)
cane = plain("cane", (0.20, 0.27, 0.07), 0.5)


def bamboo(name, seed, Hh):
    g = np.random.default_rng(seed)
    p = Parts()
    t = np.linspace(0, 1, 22)
    b = g.random() * 6.28
    off = Hh * 0.16 * t**2.6
    path = np.stack([np.cos(b) * off, np.sin(b) * off, t * Hh * (1 - 0.05 * t**3)], 1)
    p.add(*tube(path, 0.05 * (1 - 0.75 * t) * (1 + 0.12 * (np.arange(22) % 2)), 7), 1)
    n = 60
    k = g.uniform(0.35, 1, n)
    B = np.stack([np.interp(k, t, path[:, q]) for q in range(3)], 1)
    a = g.random(n) * 6.28
    al = norm(np.stack([np.cos(a), np.sin(a), g.normal(-0.1, 0.35, n)], 1))
    sd = norm(np.cross(al, [0, 0, 1.0]) + g.normal(0, 0.4, (n, 3)))
    s = g.uniform(0.7, 1.2, n)
    v, f, u = cards(B, al, sd, s, s * 0.8, -0.25)
    p.add(v, f, u, 0)
    return p.mesh(name, (bam, cane))


BB = [bamboo("bb%d" % k, k, h) for k, h in enumerate((9, 10.5, 8, 11.5))]
P = np.array([spot(LK - 1.78 + a, d) for a, d in zip(r.normal(0, 0.13, 70), r.uniform(29, 40, 70))])
scatter(BB, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.8, 1.15, len(P)), nearc, 0.04)

open_ = lambda x, y: np.min([np.hypot(x - spot(a, d)[0], y - spot(a, d)[1]) for a, d, _, _ in FLAT], 0) > 17
P = ring(520, 44, 460, 14, lambda x, y, q: open_(x, y) & (fbm(x / 60, y / 60, 3, 44) + q * 0.2 > 0.56), 0.7)
scatter(C, on(P, H, 0.2), r.random(len(P)) * 6.28, r.uniform(0.7, 1.15, len(P)), far, 0.03)
P = ring(9500, 60, 2000, 16, lambda x, y, q: open_(x, y) & (fbm(x / 90, y / 90, 4, 47) + q * 0.2 > 0.55), 0.6)
scatter(N_, on(P, H, 0.3), r.random(len(P)) * 6.28, r.uniform(0.6, 1.2, len(P)), far, 0.03)
P = ring(9000, 40, 170, 18, lambda x, y, q: open_(x, y), 0.65)
scatter(U, on(P, H, 0.05), r.random(len(P)) * 6.28, r.uniform(0.7, 1.7, len(P)), far, 0.08)
sky_world(HEIGHT, 0.06, 1.2)
sun(HEIGHT, (1, 0.88, 0.74), 3.0, 1.2)
paint("blossom", W, SP, which, [land])
