import sys
from warm import *
from where import OUT

# The floor of a great stone amphitheatre, full to the top row.
W = int(sys.argv[-2])
SP = int(sys.argv[-1])
LK = SUN_U * 2 * np.pi - np.pi
HEIGHT = 0.62
sc = reset()
spot = lambda a, d: (np.sin(a) * d, np.cos(a) * d)
R0, R1, R2, R3 = 29.5, 43.0, 45.0, 62.0  # podium wall, end of the lower seats, start and end of the upper seats
GATES = [np.pi / 2, -np.pi / 2, 0.0, np.pi]  # where the fighters come in, left and right, and two smaller ones
sand = plain("sand", (0.66, 0.50, 0.33), 0.95, None)
land = obj("land", mesh("g", [(-90, -90, 0), (90, -90, 0), (90, 90, 0), (-90, 90, 0)], [[0, 1, 2, 3]], mats=(ground("sand", OUT + "packed.webp", 0.38, (0.92, 0.86, 0.80)),)))
far = coll("far")
pale = stonework("pale", (1.75, 1.55, 1.28))
seat = plain("seat", (0.62, 0.55, 0.45), 0.9, EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", 0.25, 0.8, 0.3)
marble = plain("marble", (0.80, 0.75, 0.67), 0.5, EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", 0.4, 0.35, 0.1)
plaster = plain("plaster", (0.34, 0.075, 0.045), 0.85, EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", 0.35, 0.7, 0.2)
ochre = plain("ochre", (0.58, 0.36, 0.12), 0.85, EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", 0.35, 0.7, 0.2)
bronze = plain("bronze", (0.42, 0.27, 0.11), 0.4)
dark = plain("dark", (0.012, 0.010, 0.009), 1.0)
iron = plain("iron", (0.05, 0.045, 0.04), 0.5)


def turned(name, profile, mat, n=720, a0=0.0, a1=2 * np.pi, smooth=False, holes=None):
    """A shape swept round the arena from (radius, height) pairs."""
    P = np.array(profile, float)
    a = np.linspace(a0, a1, n + 1)
    v = np.stack([np.sin(a)[:, None] * P[None, :, 0], np.cos(a)[:, None] * P[None, :, 0], np.broadcast_to(P[None, :, 1], (n + 1, len(P)))], -1).reshape(-1, 3)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
    uv = np.stack(np.broadcast_arrays((a * P[:, 0].mean())[:, None], s[None]), -1).reshape(-1, 2)
    i, j = np.meshgrid(np.arange(n), np.arange(len(P) - 1), indexing="ij")
    if holes is not None:
        k = ~holes((a[i] + a[i + 1]) / 2, j)
        i, j = i[k], j[k]
    i, j = i.ravel(), j.ravel()
    m_ = len(P)
    f = np.stack([i * m_ + j, i * m_ + j + 1, (i + 1) * m_ + j + 1, (i + 1) * m_ + j], 1)
    return obj(name, mesh(name, v, f, uv, (mat,), smooth), far)


gate_w = [2.1, 2.1, 1.3, 1.3]
gap = lambda a, j: np.any([near_ang(a, g) < w / R0 for g, w in zip(GATES, gate_w)], 0)
# the wall round the sand: marble foot, painted panels, marble cap, bronze rail
turned("foot", [(R0 - 0.12, 0), (R0 - 0.12, 0.5), (R0, 0.55)], marble, holes=gap)
turned("wall", [(R0, 0.5), (R0, 3.1)], plaster, 1440, holes=lambda a, j: gap(a, j))
turned("cap", [(R0, 3.1), (R0 - 0.18, 3.18), (R0 - 0.22, 3.5), (R0 + 0.8, 3.5)], marble)
turned("rail", [(R0 - 0.05, 4.05), (R0 - 0.1, 4.1), (R0 - 0.05, 4.15), (R0, 4.1), (R0 - 0.05, 4.05)], bronze)
panel = box("panel", 1.55, 0.06, 1.7, ochre)
pil = box("pilaster", 0.42, 0.16, 2.7, marble)
n = 84
for i in range(n):
    a = (i + 0.5) / n * 2 * np.pi
    if not gap(np.array([a]), 0)[0]:
        x, y = spot(a, R0 - 0.02)
        obj("panel", panel, far, (x, y, 0.98), (0, 0, -a))
    a = i / n * 2 * np.pi
    if not gap(np.array([a]), 0)[0]:
        x, y = spot(a, R0 - 0.05)
        obj("pil", pil, far, (x, y, 0.45), (0, 0, -a))
post = box("post", 0.07, 0.07, 0.62, bronze)
for i in range(168):
    x, y = spot(i / 168 * 2 * np.pi, R0 - 0.05)
    obj("post", post, far, (x, y, 3.5))
for a, w in zip(GATES, gate_w):
    x, y = spot(a, R0 + 2.2)
    obj("way", box("way", 2 * w + 0.6, 0.4, 3.4, dark), far, (x, y, -0.1), (0, 0, -a))
    c, s = np.cos(-a), np.sin(-a)
    for k in range(int(w * 2 / 0.32) + 1):
        u = -w + k * 0.32
        x, y = spot(a, R0 + 0.35)
        obj("bar", box("bar", 0.055, 0.055, 2.75, iron), far, (x + u * c, y + u * s, 0.02))
    for z in (0.5, 1.2, 1.9, 2.6):
        obj("bar", box("bar", 2 * w, 0.05, 0.07, iron), far, (x, y, z), (0, 0, -a))
    for u in (-w - 0.35, w + 0.35):
        x, y = spot(a, R0 - 0.1)
        obj("jamb", box("jamb", 0.7, 0.9, 3.7, marble), far, (x + u * c, y + u * s, 0), (0, 0, -a))
    obj("head", box("head", 2 * w + 2.2, 1.0, 0.6, marble), far, (x, y, 3.05), (0, 0, -a))

# the seats
rows1, rows2 = 17, 21
z1, z2 = 3.6, 13.6
st1, st2 = (R1 - R0 - 1) / rows1, (R3 - R2) / rows2
rise1, rise2 = 0.44, 0.52


def steps(r0, z0, n, run, rise):
    p = [(r0, z0)]
    for i in range(n):
        p += [(r0 + i * run, z0 + (i + 1) * rise), (r0 + (i + 1) * run, z0 + (i + 1) * rise)]
    return p


turned("low", steps(R0 + 0.8, 3.5, rows1, st1, rise1), seat, 360)
top1 = 3.5 + rows1 * rise1
turned("walk", [(R1 - 0.3, top1), (R2, top1), (R2, z2 - 0.4), (R2 - 0.15, z2 - 0.3), (R2 - 0.15, z2), (R2 + 0.3, z2)], pale, 360)
turned("high", steps(R2, z2, rows2, st2, rise2), seat, 360)
top2 = z2 + rows2 * rise2
door = box("door", 1.5, 0.2, 1.9, dark)
for i in range(32):
    a = (i + 0.5) / 32 * 2 * np.pi
    x, y = spot(a, R2 - 0.02)
    obj("door", door, far, (x, y, top1), (0, 0, -a))
# stairs between the blocks of seats
AISLES = 32
for i in range(AISLES):
    a = i / AISLES * 2 * np.pi
    for r0, z0, n_, run, rise in ((R0 + 0.8, 3.5, rows1, st1, rise1), (R2, z2, rows2, st2, rise2)):
        p = Parts()
        for k in range(n_ * 2):
            r_, z = r0 + k * run / 2, z0 + k * rise / 2
            v = np.array([(-0.55, r_, z), (0.55, r_, z), (0.55, r_, z + rise / 2 + 0.02), (-0.55, r_, z + rise / 2 + 0.02), (-0.55, r_ + run / 2, z + rise / 2 + 0.02), (0.55, r_ + run / 2, z + rise / 2 + 0.02)])
            p.add(v, [[0, 1, 2, 3], [3, 2, 5, 4]], v[:, :2], 0)
        obj("stair", p.mesh("stair", (marble,), False), far, (0, 0, 0), (0, 0, -a))
# the gallery along the top: columns, a roof, and arches behind
turned("back", [(R3, top2), (R3 + 5, top2), (R3 + 5, top2 + 8.2)], pale, 360)
turned("beam", [(R3 + 0.2, top2 + 5.9), (R3 + 0.1, top2 + 6.0), (R3 + 0.1, top2 + 6.7), (R3 - 0.35, top2 + 6.85), (R3 - 0.35, top2 + 7.15), (R3 + 5, top2 + 8.4)], marble, 360)
turned("under", [(R3 + 0.2, top2 + 5.9), (R3 + 5, top2 + 5.9)], dark, 240)
cp = Parts()
t = np.array([0, 0.05, 0.06, 0.5, 0.92, 0.925, 0.96, 1.0])
cp.add(*tube(np.stack([0 * t, 0 * t, t * 5.9], 1), [0.42, 0.42, 0.33, 0.32, 0.28, 0.30, 0.44, 0.46], 12), 0)
colm = cp.mesh("col", (marble,))
arch = box("niche", 1.9, 0.15, 3.6, dark)
for i in range(96):
    a = i / 96 * 2 * np.pi
    x, y = spot(a, R3 + 0.5)
    obj("col", colm, far, (x, y, top2))
    x, y = spot(a + np.pi / 96, R3 + 4.95)
    obj("niche", arch, far, (x, y, top2), (0, 0, -a - np.pi / 96))
# masts, ropes, and strips of awning drawn part of the way out over the seats


def cloth(name, col):
    m = M(name)
    d = m.n("BsdfDiffuse")
    d.inputs["Color"].default_value = (*col, 1)
    t_ = m.n("BsdfTranslucent")
    t_.inputs["Color"].default_value = (*col, 1)
    x = m.n("MixShader")
    m.set(x, 0, 0.55)
    m.t.links.new(d.outputs[0], x.inputs[1])
    m.t.links.new(t_.outputs[0], x.inputs[2])
    return m.surface(x)


cm = [cloth("cream", (0.78, 0.69, 0.52)), cloth("wine", (0.50, 0.07, 0.05))]
mast = mesh("mast", *tube([(0, 0, 0), (0, 0, 6), (0, 0, 12.5)], [0.16, 0.14, 0.09], 8), (plain("wood", (0.20, 0.12, 0.07)),))
g = np.random.default_rng(8)
for i in range(64):
    a0, a1 = i / 64 * 2 * np.pi, (i + 1) / 64 * 2 * np.pi
    x, y = spot(a0, R3 + 5.3)
    obj("mast", mast, far, (x, y, top2 + 4))
    # open towards the sun, so the sand is lit
    away = near_ang((a0 + a1) / 2, LK)
    reach = 8.0 + 9.5 * sm(0.8, 2.2, away) + g.uniform(-1.5, 1.5)
    nu, nv = 9, 14
    u, v_ = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv), indexing="ij")
    aa = a0 + (a1 - a0) * u
    rr = R3 + 5.2 - reach * v_
    zz = top2 + 15.4 - 4.6 * v_ - 1.15 * np.sin(np.pi * u) * (0.35 + 0.65 * v_) - 0.55 * np.sin(v_ * np.pi * 3.5) ** 2 * 0.6
    v = np.stack([np.sin(aa) * rr, np.cos(aa) * rr, zz], -1).reshape(-1, 3)
    k, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing="ij")
    q = (k * nv + j).ravel()
    obj("awning", mesh("awning", v, np.stack([q, q + 1, q + nv + 1, q + nv], 1), None, (cm[i % 2],)), far)
# the seat of honour, under a purple canopy
hx, hy = spot(np.pi, R0 + 3.2)
purple = cloth("purple", (0.16, 0.03, 0.15))
gold = plain("gold", (0.80, 0.52, 0.16), 0.3)
obj("box", box("box", 9, 5.4, 1.3, marble), far, (hx, hy, 3.5))
for u in (-4.1, 4.1):
    for w in (-2.3, 2.3):
        obj("post", mesh("post", *tube([(0, 0, 0), (0, 0, 2), (0, 0, 4.6)], [0.12, 0.1, 0.09], 10), (gold,)), far, (hx + u, hy + w, 4.8))
nu = 30
u, v_ = np.meshgrid(np.linspace(-1, 1, nu), np.linspace(-1, 1, nu), indexing="ij")
v = np.stack([hx + u * 4.6, hy + v_ * 2.9, 9.4 + 1.3 * (1 - np.maximum(np.abs(u), np.abs(v_))) - 0.7 * sm(0.9, 1.0, np.maximum(np.abs(u), np.abs(v_))) * (1 + 0.3 * np.sin(u * 30) * np.sin(v_ * 24 + 1.5))], -1).reshape(-1, 3)
k, j = np.meshgrid(np.arange(nu - 1), np.arange(nu - 1), indexing="ij")
q = (k * nu + j).ravel()
obj("canopy", mesh("canopy", v, np.stack([q, q + nu, q + nu + 1, q + 1], 1), None, (purple,)), far)
# long banners down the wall
for i in range(16):
    a = (i + 0.5) / 16 * 2 * np.pi + 0.06
    if gap(np.array([a]), 0)[0]:
        continue
    t = np.linspace(0, 1, 12)
    x, y = spot(a, R0 - 0.32)
    vv = np.concatenate([np.stack([0 * t + e * 0.55, 0.05 * np.sin(t * 9 + i + e), 3.55 - t * 2.5], 1) for e in (-1, 1)])
    j = np.arange(11)
    obj("banner", mesh("banner", vv, np.stack([j, j + 1, j + 13, j + 12], 1), None, (cm[1] if i % 2 else purple,)), far, (x, y, 0), (0, 0, -a))
    obj("tip", box("tip", 1.2, 0.05, 0.12, gold), far, (x, y, 1.0), (0, 0, -a))

# the crowd
SK = [(0.42, 0.24, 0.15), (0.50, 0.31, 0.20), (0.30, 0.16, 0.09), (0.16, 0.08, 0.045)]
CL = [(0.78, 0.74, 0.66), (0.74, 0.69, 0.58), (0.66, 0.60, 0.50), (0.50, 0.13, 0.07), (0.46, 0.31, 0.12), (0.12, 0.20, 0.32), (0.18, 0.27, 0.14), (0.40, 0.24, 0.16), (0.60, 0.43, 0.20), (0.30, 0.10, 0.16)]
skin = [plain("skin%d" % k, c, 0.7) for k, c in enumerate(SK)]
hair = [plain("hair%d" % k, c, 0.8) for k, c in enumerate([(0.02, 0.014, 0.01), (0.07, 0.035, 0.018), (0.25, 0.22, 0.20)])]
robe = [plain("robe%d" % k, c, 0.9) for k, c in enumerate(CL)]


def person(k):
    """Someone sitting, or on their feet with an arm up. Small in the picture, so simply made."""
    g = np.random.default_rng(k + 50)
    p = Parts()
    up = k % 5 in (0, 3)
    b = 0.42 if up else 0.0
    lean = g.normal(0, 0.05, 2)
    if up:
        p.add(*tube([(0, 0, 0), (0, 0, 0.3), (0, 0, 0.85)], [0.20, 0.19, 0.17], 8), 0)
    else:
        p.add(*tube([(0, 0.05, 0.10), (0, -0.2, 0.14), (0, -0.44, 0.13), (0, -0.47, -0.28)], [0.17, 0.18, 0.15, 0.12], 8), 0)
    p.add(*tube([(0, 0, b + 0.0), (lean[0] * 0.5, lean[1] * 0.5, b + 0.25), (*lean, b + 0.50), (*lean, b + 0.60), (*lean, b + 0.64)], [0.17, 0.18, 0.21, 0.13, 0.05], 9), 0)
    h = np.array([*lean, b + 0.78])
    t = np.linspace(-1, 1, 7)
    p.add(*tube(np.stack([0 * t + h[0], 0 * t + h[1], h[2] + t * 0.125], 1), 0.095 * np.sqrt(np.maximum(0.02, 1 - t**2)), 8), 1)
    p.add(*tube(np.stack([0 * t + h[0], 0 * t + h[1] + 0.022, h[2] + 0.035 + t * 0.115], 1), 0.099 * np.sqrt(np.maximum(0.02, 1 - t**2)), 8), 2)
    for s in (-1, 1):
        sh = np.array([lean[0] + s * 0.2, lean[1], b + 0.52])
        if up and (s > 0 or g.random() < 0.5):
            e, w = sh + [s * 0.12, -0.05, 0.22], sh + [s * 0.10 + g.normal(0, 0.06), -0.12, 0.52]
        else:
            e, w = sh + [s * 0.06, -0.08, -0.26], sh + [-s * 0.08, -0.30, -0.27]
        p.add(*tube([sh, (sh + e) / 2, e], [0.07, 0.065, 0.05], 6), 0)
        p.add(*tube([e, (e + w) / 2, w], [0.045, 0.04, 0.035], 5), 1)
    return p.mesh("person", (robe[int(g.choice(len(CL), p=[0.24, 0.17, 0.12, 0.10, 0.09, 0.07, 0.05, 0.07, 0.06, 0.03]))], skin[int(g.integers(4))], hair[int(g.choice(3, p=[0.55, 0.33, 0.12]))]))


folk = [person(k) for k in range(60)]
g = np.random.default_rng(21)
count = 0
for r0, z0, n_, run, rise in ((R0 + 0.8, 3.5, rows1, st1, rise1), (R2, z2, rows2, st2, rise2)):
    for i in range(n_):
        r_, z = r0 + (i + 0.62) * run, z0 + (i + 1) * rise
        a = 0.0
        while a < 2 * np.pi:
            a += g.uniform(0.50, 0.66) / r_
            if near_ang(a, np.round(a / (2 * np.pi) * AISLES) / AISLES * 2 * np.pi) < 0.75 / r_ or g.random() < 0.07 or (r_ < R0 + 6.4 and near_ang(a, np.pi) < 0.17):
                continue
            o = bpy.data.objects.new("i", folk[int(g.integers(60))])
            x, y = spot(a, r_ + g.normal(0, 0.04))
            o.location = (x, y, z)
            o.rotation_euler = (0, 0, -a + g.normal(0, 0.25))
            q = g.uniform(0.92, 1.1)
            o.scale = (q, q, q * g.uniform(0.95, 1.05))
            far.objects.link(o)
            count += 1
for i in range(7):
    o = bpy.data.objects.new("i", folk[int(g.integers(60))])
    o.location = (hx - 3 + i, hy - 0.4 + 0.8 * (i % 2), 4.9)
    o.rotation_euler = (0, 0, np.pi + g.normal(0, 0.2))
    far.objects.link(o)
print("crowd", count, flush=True)
sky_world(HEIGHT, 0.075, 1.2)
sun(HEIGHT, (1, 0.88, 0.70), 3.6, 0.7)
paint("sands", W, SP, "far", [], 62)
