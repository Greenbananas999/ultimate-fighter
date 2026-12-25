import sys
from warm import *

# A northern shore at night: snowy mountains round a fjord, a longship on the beach, and halls with lit doorways.
W = int(sys.argv[-2])
SP = int(sys.argv[-1])
which = sys.argv[-3]
LK = SUN_U * 2 * np.pi - np.pi
HEIGHT = 0.5
sc = reset()
SEA = LK - 0.55  # the fjord opens this way
VILL = LK + 2.2
spot = lambda a, d: (np.sin(a) * d, np.cos(a) * d)


def H(X, Y):
    r = np.hypot(X, Y)
    l = lam(X, Y)
    open_ = 1 - sm(0.55, 0.95, near_ang(l, SEA) + 0.10 * np.sin(r / 140) + 0.10 * np.sin(l * 7))
    arm = 1 - sm(0.10, 0.22, near_ang(l, SEA + 0.12) + 0.05 * np.sin(r / 900))  # the fjord runs on between the peaks
    water = np.maximum(open_ * sm(40, 58, r) * (1 - sm(2300, 3200, r + 500 * np.sin(l * 5))), arm * sm(40, 58, r) * (1 - sm(9000, 11000, r)))
    m1 = ridged(X / 2300 + 1.7, Y / 2300 + 8.2, 10, 31) * 1.1 + eroded(X / 1900 + 4.2, Y / 1900 + 3.1, 11, 17) * 0.5
    z = m1 * sm(500, 3400, r) * 1500 * (0.35 + 0.65 * sm(1200, 5000, r)) + sm(120, 900, r) * 70 * fbm(X / 260, Y / 260, 5, 5)
    z = z + sm(28, 90, r) * 4.5 * (fbm(X / 34, Y / 34, 5, 9) - 0.25)
    x, y = spot(VILL, 75)
    k = np.exp(-((np.hypot(X - x, Y - y) / 48) ** 4))
    z = z * (1 - k) + (2.0 + 0.06 * (np.hypot(X, Y) - 60)) * k
    return np.where(water > 0, z * (1 - water) - 3.2 * water, z)


land = polar("land", H, rock_snow("alp", 60, 200, rock=(0.36, 0.38, 0.42), grass=(0.05, 0.055, 0.045), grassline=120, texscale=0.009, steep=(0.52, 0.74)), 3, 17000, 3000, 860)
lake = water("lake", (0.004, 0.007, 0.01), -1.2, 0.7, 0.05, 0.04)
far, nearc = coll("far"), coll("near")
# snow dusted on the ground close by
bk = bark("pine", EZ + "bark/pine_color_1k.jpg", (0.55, 0.5, 0.48))
sp = leaf("spruce", PL + "plant_30.png", (0.50, 0.60, 0.56))
T = [spruce("s%d" % k, h, k + 1, sp, bk, bare=b, wide=w, dens=1.45) for k, (h, w, b) in enumerate([(13, 0.19, 0.05), (10, 0.22, 0.03), (16, 0.16, 0.12), (7.5, 0.24, 0.02)])]
plank = plain("plank", (0.13, 0.085, 0.055), 0.75, EN + "brown_planks_04_2k_jpg/brown_planks_04_diff_2k.jpg", 0.6, 1.0, 0.6)
tar = plain("tar", (0.055, 0.04, 0.032), 0.6, EN + "bark_brown_02_2k_jpg/bark_brown_02_diff_2k.jpg", 0.8, 1.0, 0.5)
turf = plain("turf", (0.10, 0.10, 0.075), 0.95, EN + "aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg", 0.12, 1.0, 1.0)
snowy = plain("snowy", (0.62, 0.68, 0.76), 0.9, EN + "aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg", 0.12, 0.35, 0.6)
fire = plain("fire", (1.0, 0.42, 0.10), 0.5, glow=9)


# --- the longship
def longship(cl, at, turn, L=19.0, B=3.6):
    """Overlapping planks between two high curved ends; `at` is the middle of the keel."""
    p = Parts()
    n, rows = 70, 9
    t = np.linspace(-1, 1, n)
    keel = 0.10 + 2.9 * np.abs(t) ** 7 + 0.5 * np.abs(t) ** 3
    edge = 1.45 + 2.3 * np.abs(t) ** 4.5
    half = B / 2 * np.maximum(0, 1 - np.abs(t) ** 2.6) ** 0.75
    for side in (1, -1):
        for k in range(rows):
            strip = []
            for q, out in ((k / rows, 0.035), ((k + 1.06) / rows, 0.0)):
                w = half * np.sin(np.clip(q, 0, 1) * np.pi / 2) ** 0.8 + out * (half > 0.02)
                z = keel + (edge - keel) * np.clip(q, 0, 1) ** 1.35
                strip.append(np.stack([t * L / 2, side * w, z], 1))
            v = np.concatenate(strip)
            i = np.arange(n - 1)
            f = np.stack([i, i + 1, i + 1 + n, i + n], 1)
            p.add(v, f if side < 0 else f[:, ::-1], np.stack([v[:, 0] * 0.4, v[:, 2] * 0.4], 1), 0)
        # the rail
        p.add(*tube(np.stack([t * L / 2, side * half, edge + 0.02], 1), np.full(n, 0.05), 6, 1, 0.5), 1)
    # stem posts, curling over at the top; the bow carries a beast's head
    for e in (1, -1):
        a = np.linspace(0, 1, 26)
        x = L / 2 * 0.86 + 1.5 * np.sin(a * 1.75) - 0.95 * np.clip(a - 0.62, 0, 1) ** 1.3 * 2.6
        z = 0.5 + 4.9 * a**1.12
        p.add(*tube(np.stack([e * x, 0 * a, z], 1), 0.17 - 0.085 * a, 8, 1, 0.5), 1)
        if e > 0:
            hx, hz = e * x[-1], z[-1]
            head = np.array([(0, 0.16), (0.3, 0.22), (0.62, 0.17), (0.98, 0.07)])
            p.add(*tube(np.stack([hx + e * (head[:, 0] - 0.15), 0 * head[:, 0], hz + 0.12 - head[:, 0] * 0.12], 1), head[:, 1], 8, 1, 0.5), 1)
            p.add(*tube(np.array([(hx + e * 0.2, 0, hz - 0.05), (hx + e * 0.55, 0, hz - 0.22), (hx + e * 0.8, 0, hz - 0.24)]), [0.13, 0.09, 0.03], 7), 1)
            for sgn in (1, -1):
                p.add(*tube(np.array([(hx, sgn * 0.08, hz + 0.25), (hx - e * 0.25, sgn * 0.14, hz + 0.55), (hx - e * 0.6, sgn * 0.12, hz + 0.72)]), [0.07, 0.05, 0.01], 6), 1)
        else:
            c = np.linspace(0, 2.2 * np.pi, 26)
            r_ = 0.42 * (1 - c / c.max() * 0.75)
            p.add(*tube(np.stack([e * (x[-1] - 0.35 + r_ * np.cos(c + 0.4)), 0 * c, z[-1] + 0.1 + r_ * np.sin(c + 0.4)], 1), 0.085 * (1 - 0.5 * c / c.max()), 7), 1)
    # thwarts, mast and the lowered yard with its rolled sail
    for x in np.linspace(-6.5, 6.5, 11):
        w = np.interp(x, t * L / 2, half) * 0.92
        p.add(*tube(np.array([(x, -w, 1.05), (x, w, 1.05)]), [0.09, 0.09], 5), 1)
    p.add(*tube(np.array([(0, 0, 0.3), (0, 0, 5), (0.05, 0, 10.2)]), [0.15, 0.13, 0.07], 9), 1)
    ob = p.mesh("ship", (plank, tar))
    o = obj("ship", ob, cl, at, (0.10, 0, turn))
    par = o
    yard = Parts()
    yard.add(*tube(np.array([(-4.6, 0.25, 3.2), (0, 0.25, 3.05), (4.6, 0.25, 2.9)]), [0.06, 0.09, 0.06], 7), 1)
    q = np.linspace(-4.3, 4.3, 40)
    yard.add(*tube(np.stack([q, 0 * q + 0.25, 3.0 - q * 0.03 - 0.07 + 0.03 * np.sin(q * 5)], 1), 0.2 + 0.03 * np.sin(q * 7), 9), 0)
    cloth = plain("cloth", (0.38, 0.30, 0.24), 0.95)
    y = obj("yard", yard.mesh("yard", (cloth, tar)), cl)
    y.parent = par
    # shields along the rail
    cols = [(0.32, 0.035, 0.025), (0.50, 0.40, 0.22), (0.035, 0.045, 0.06), (0.10, 0.16, 0.13)]
    mats = [plain("sh%d" % k, c, 0.7) for k, c in enumerate(cols)]
    iron = plain("iron", (0.25, 0.25, 0.27), 0.4)
    for side in (1, -1):
        for k, x in enumerate(np.linspace(-6.6, 6.6, 15)):
            w, z = np.interp(x, t * L / 2, half), np.interp(x, t * L / 2, edge)
            sh = Parts()
            sh.add(*tube(np.array([(0, 0, 0), (0, 0.03, 0), (0, 0.05, 0), (0, 0.06, 0)]), [0.45, 0.455, 0.44, 0.02], 22), 0)
            sh.add(*tube(np.array([(0, 0.05, 0), (0, 0.11, 0), (0, 0.15, 0), (0, 0.16, 0)]), [0.11, 0.1, 0.06, 0.005], 12), 1)
            o2 = obj("shield", sh.mesh("shield", (mats[k % 4], iron)), cl, (x, side * (w + 0.02), z - 0.12), (0, 0, 0 if side > 0 else np.pi))
            o2.parent = par


def hall(cl, at, turn, L=13, B=5.4, wall_=1.7, ridge=5.2, snow=True):
    """A long house with a bowed ridge, a turf roof, crossed gable boards and a lit doorway."""
    p = Parts()
    n = 18
    t = np.linspace(-1, 1, n)
    bow = 1 - 0.13 * t**2
    for s in (1, -1):
        v = np.concatenate([np.stack([t * L / 2 * 1.06, s * (B / 2 + 0.7) * bow, 0 * t + wall_ - 0.45], 1), np.stack([t * L / 2 * 1.06, s * (B / 4) * bow, 0 * t + (wall_ + ridge) / 2 - 0.12], 1), np.stack([t * L / 2 * 1.06, 0 * t, ridge * (0.94 + 0.06 * t**2)], 1)])
        i = np.arange(n - 1)
        f = np.concatenate([np.stack([i + k * n, i + 1 + k * n, i + 1 + (k + 1) * n, i + (k + 1) * n], 1) for k in (0, 1)])
        p.add(v, f if s < 0 else f[:, ::-1], v[:, :2] * 0.2, 0)
        w = np.concatenate([np.stack([t * L / 2, s * B / 2 * bow, 0 * t - 0.6], 1), np.stack([t * L / 2, s * B / 2 * bow, 0 * t + wall_], 1)])
        p.add(w, np.stack([i, i + 1, i + 1 + n, i + n], 1) if s < 0 else np.stack([i, i + 1, i + 1 + n, i + n], 1)[:, ::-1], w[:, [0, 2]] * 0.3, 1)
    for e in (1, -1):
        b = B / 2 * bow[0]
        v = np.array([(e * L / 2, -b, -0.6), (e * L / 2, b, -0.6), (e * L / 2, b, wall_), (e * L / 2, 0, ridge * 0.97), (e * L / 2, -b, wall_)])
        p.add(v, [[0, 1, 2, 4], [4, 2, 3, 3]] if e > 0 else [[1, 0, 4, 2], [2, 4, 3, 3]], v[:, 1:] * 0.3, 1)
        for s in (1, -1):
            p.add(*tube(np.array([(e * L / 2 * 1.07, s * (b + 0.7), wall_ - 0.45), (e * L / 2 * 1.07, 0, ridge), (e * L / 2 * 1.07, -s * 0.75, ridge + 0.95)]), [0.10, 0.10, 0.05], 5), 2)
    o = obj("hall", p.mesh("hall", (snowy if snow else turf, plank, tar), False), cl, at, (0, 0, turn))
    d = obj("door", box("door", 0.1, 1.0, 1.75, fire), cl, (L / 2 + 0.02, 0, -0.05))
    d.parent = o
    w = obj("win", box("win", 0.6, 0.1, 0.35, fire), cl, (2, -B / 2 * 0.99 - 0.02, 0.9))
    w.parent = o
    w = obj("win", box("win", 0.6, 0.1, 0.35, fire), cl, (-2.5, -B / 2 * 0.98 - 0.02, 0.9))
    w.parent = o
    lamp = bpy.data.lights.new("lamp", "POINT")
    lamp.color, lamp.energy, lamp.shadow_soft_size = (1, 0.45, 0.14), 420, 0.4
    q = bpy.data.objects.new("lamp", lamp)
    q.location = (L / 2 + 1.6, 0, 1.4)
    q.parent = o
    cl.objects.link(q)


r = np.random.default_rng(3)
for a, d, turn, L in [(VILL - 0.30, 58, 0.5, 13), (VILL + 0.05, 70, 2.6, 16), (VILL + 0.36, 60, 1.1, 11), (VILL + 0.20, 92, 0.2, 12), (VILL - 0.12, 100, 1.9, 12), (VILL - 0.52, 84, 0.8, 10)]:
    x, y = spot(a, d)
    z = float(H(np.array([x]), np.array([y]))[0])
    # doors look roughly towards the fight
    hall(far, (x, y, z), np.arctan2(-y, -x) + (turn - 1.3) * 0.55, L)
x, y = spot(SEA + 0.62, 33)
z = float(H(np.array([x]), np.array([y]))[0])
longship(nearc, (x, y, z - 0.25), -(SEA + 0.62) - 0.35)
bank = lambda x, y, q: H(x, y) > 0.2
house = lambda x, y: (np.hypot(x - spot(VILL, 75)[0], y - spot(VILL, 75)[1]) > 46) & ~((near_ang(lam(x, y), VILL) < 0.5) & (np.hypot(x, y) < 110))
P = ring(7000, 46, 1700, 4, lambda x, y, q: (H(x, y) > 0.5) & (H(x, y) < 330) & house(x, y) & (fbm(x / 85, y / 85, 4, 61) > 0.46), 0.62)
scatter(T, on(P, H, 0.3), r.random(len(P)) * 6.28, r.uniform(0.6, 1.15, len(P)), far, 0.03)
clump = lambda x, y, q: (np.sin(lam(x, y) * 4 + 2.2) + 0.6 * np.sin(lam(x, y) * 7 + 1) + q * 1.0 > 0.9) & (near_ang(lam(x, y), SEA + 0.15) > 0.95) & (near_ang(lam(x, y), VILL) > 0.55)
P = ring(34, 26, 40, 8, clump, 0.7)
scatter(T, on(P, H, 0.15), r.random(len(P)) * 6.28, r.uniform(0.55, 1.05, len(P)), nearc, 0.03)
dr = leaf("dry", PL + "plant_36.png", (1.0, 0.98, 0.9), 1.4)
dr2 = leaf("dry2", PL + "plant_37.png", (1.0, 0.98, 0.95))
br = leaf("bare", PL + "plant_38.png", (1.1, 1.05, 1))
U = [tuft("g1", 3, dr, 10, 0.6, 0.3, aspect=0.72), tuft("g3", 8, dr2, 8, 0.8, 0.3, aspect=0.6), tuft("b1", 6, br, 6, 1.4, 0.4, 0.5, 0.68), tuft("g4", 13, dr, 9, 0.45, 0.3, aspect=0.72)]
P = ring(620, 24.5, 42, 12, lambda x, y, q: (fbm(x / 9, y / 9, 3, 71) > 0.47) & bank(x, y, q), 0.8)
scatter(U, on(P, H, 0.06), r.random(len(P)) * 6.28, r.uniform(0.5, 1.2, len(P)), nearc, 0.1)
P = ring(5000, 44, 220, 13, bank, 0.7)
scatter(U, on(P, H, 0.06), r.random(len(P)) * 6.28, r.uniform(0.7, 1.4, len(P)), far, 0.1)
world(EN + "hdris/winter_lake_01_2k.hdr", 0, 0.12, (0.40, 0.72, 0.85))
sun(HEIGHT, (0.62, 0.95, 0.88), 1.7, 3.0)
paint("fjord", W, SP, which, [land, lake])
