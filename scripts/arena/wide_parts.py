"""What stands in the twelve bigger places: round tents, windmills, a whole castle, a sailing ship, the Great Wall and so on."""

from warm import *
from where import ASSETS


def spot(a, d):
    return np.sin(a) * d, np.cos(a) * d


def at_height(H, a, d, sink=0.0):
    x, y = spot(a, d)
    return x, y, float(H(np.array([x]), np.array([y]))[0]) - sink


def flat(X, Y, z, a, d, wide, level):
    """Level the ground round a building."""
    x, y = spot(a, d)
    k = np.exp(-((np.hypot(X - x, Y - y) / wide) ** 4))
    return z * (1 - k) + level * k


def land_mat(name, pic, size, tint, patches, rock=None, layers=(), steep=(0.70, 0.86), strata=0.0, bump=0.4):
    """Ground from one of the game's own ground pictures. `patches` are three colours it is mottled with, `rock` the colour of
    steep slopes, `strata` how strongly the rock is banded, and `layers` (height, over how many metres, colour) lie one above the other."""
    m = M(name)
    g = m.n("NewGeometry")
    s, nz = m.n("SeparateXYZ"), m.n("SeparateXYZ")
    m.set(s, 0, g.outputs["Position"])
    m.set(nz, 0, g.outputs["Normal"])

    def P(k):
        mp = m.n("Mapping")
        m.set(mp, "Vector", g.outputs["Position"])
        mp.inputs["Scale"].default_value = k if isinstance(k, tuple) else (k,) * 3
        return mp

    a, b = m.tex(ASSETS + pic + ".webp", P(1 / size)), m.tex(ASSETS + pic + ".webp", P(0.13 / size))
    c = m.mix(1, m.mix(0.4, a, b), (*tint, 1), "MULTIPLY")
    c = m.mix(1, c, m.ramp(m.noise(0.013, g.outputs["Position"], 8, 0.62), [(0.36, patches[0]), (0.5, patches[1]), (0.64, patches[2])]), "MULTIPLY")
    for z, over, color in layers:
        n = m.math("MULTIPLY", m.math("SUBTRACT", m.noise(2.2 / over, g.outputs["Position"], 8), 0.5), 1.6)
        k = m.math("ADD", m.math("DIVIDE", m.math("SUBTRACT", s.outputs[2], z), over), n, clamp=True)
        c = m.mix(k, c, m.mix(1, (*color, 1), m.ramp(m.noise(9 / over, g.outputs["Position"], 9, 0.66), [(0.3, (0.6, 0.6, 0.6)), (0.7, (1.35, 1.35, 1.35))]), "MULTIPLY"))
    if rock:
        r = m.tex(EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", P((0.03, 0.03, 0.07)), proj=0.3)
        rk = m.mix(1, m.mix(1, r, (*[v * 2 for v in rock], 1), "MULTIPLY"), m.ramp(m.noise(0.05, P((1, 1, 0.35)), 8, 0.65), [(0.32, (0.45, 0.45, 0.47)), (0.68, (1.35, 1.3, 1.22))]), "MULTIPLY")
        if strata:
            band = m.ramp(m.noise(1, P((0.0009, 0.0009, 0.055)), 7, 0.7), [(0.32, (0.42, 0.36, 0.34)), (0.45, (1.0, 0.95, 0.9)), (0.52, (0.65, 0.55, 0.5)), (0.62, (1.5, 1.45, 1.4)), (0.72, (0.8, 0.7, 0.66))])
            rk = m.mix(strata, rk, m.mix(1, rk, band, "MULTIPLY"))
        k = m.math("ADD", nz.outputs[2], m.math("MULTIPLY", m.math("SUBTRACT", m.noise(0.1, g.outputs["Position"], 6), 0.5), 0.3))
        c = m.mix(m.ramp(k, [(steep[0], (0, 0, 0)), (steep[1], (1, 1, 1))]), rk, c)
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", c)
    d.inputs["Roughness"].default_value = 0.95
    d.inputs["Specular IOR Level"].default_value = 0.0
    b = m.n("Bump")
    m.set(b, "Height", m.math("ADD", m.n("RGBToBW", i={0: a}), m.noise(0.3, g.outputs["Position"], 7)))
    b.inputs["Strength"].default_value = bump
    b.inputs["Distance"].default_value = 0.6
    m.set(d, "Normal", b)
    return m.surface(d)


def line(a, b, r0, r1=None, sides=7):
    """A straight pole from one point to another."""
    return tube(np.array([a, (np.array(a, float) + b) / 2, b]), np.linspace(r0, r1 if r1 is not None else r0, 3), sides, 1, 0.5)


def slab(p, lo, hi, mat, uvs=0.4):
    """Add a box between two corners to a mesh."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    for q, u, v in (
        ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], x1 - x0, z1 - z0),
        ([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], x1 - x0, z1 - z0),
        ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], y1 - y0, z1 - z0),
        ([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], y1 - y0, z1 - z0),
        ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], x1 - x0, y1 - y0),
    ):
        p.add(np.array(q, float), [[0, 1, 2, 3]], np.array([(0, 0), (u, 0), (u, v), (0, v)]) * uvs, mat)


def lathe(p, profile, mat, sides=24, at=(0, 0), grain=0.4):
    """Something round, from its outline: (height, radius) from the bottom up."""
    q = np.array(profile, float)
    a = np.linspace(0, 2 * np.pi, sides + 1)
    v = np.stack([at[0] + np.cos(a)[None] * q[:, 1:], at[1] + np.sin(a)[None] * q[:, 1:], np.repeat(q[:, :1], sides + 1, 1)], -1).reshape(-1, 3)
    r = q[:, 1].max()
    along = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))])
    uv = np.stack(np.broadcast_arrays((a * r * grain)[None], (along * grain)[:, None]), -1).reshape(-1, 2)
    i, j = np.meshgrid(np.arange(len(q) - 1), np.arange(sides), indexing="ij")
    k = i * (sides + 1) + j
    p.add(v, np.stack([k, k + 1, k + sides + 2, k + sides + 1], -1).reshape(-1, 4), uv, mat)


def ger(name, seed, mats):
    """A herder's round felt tent: (felt, bands, door)."""
    p = Parts()
    lathe(p, [(-0.4, 3.0), (1.55, 3.02), (1.62, 3.12), (2.55, 0.85), (2.62, 0.8), (2.8, 0.75), (2.9, 0.01)], 0, 28)
    for z in (0.45, 1.0, 1.45):
        lathe(p, [(z, 3.03), (z + 0.02, 3.06), (z + 0.09, 3.06), (z + 0.11, 3.03)], 1, 28)
    for k in range(12):
        a = k * np.pi / 6 + seed
        p.add(*line((np.cos(a) * 3.14, np.sin(a) * 3.14, 1.62), (np.cos(a) * 0.9, np.sin(a) * 0.9, 2.56), 0.03), 1)
    slab(p, (2.85, -0.5, -0.2), (3.12, 0.5, 1.45), 2)
    p.add(*line((0.3, 0, 2.6), (0.3, 0, 3.7), 0.07), 1)
    return p.mesh(name, mats)


def tent(name, stripe, h=4.2, r=2.7):
    """A round striped tent with a pennant."""
    p = Parts()
    for k in range(16):
        a = np.linspace(k, k + 1, 3) / 16 * 2 * np.pi
        v, u = [], []
        for z, q in ((0, 1.0), (h * 0.45, 0.94), (h * 0.47, 1.08), (h * 0.7, 0.55), (h, 0.02)):
            v += [(np.cos(b) * r * q, np.sin(b) * r * q, z) for b in a]
            u += [(b, z) for b in a]
        f = [[i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3] for i in range(4) for j in range(2)]
        p.add(np.array(v), f, np.array(u), k % 2)
    p.add(*line((0, 0, h - 0.1), (0, 0, h + 1.4), 0.04), 2)
    p.add(np.array([(0, 0, h + 0.8), (1.5, 0.2, h + 1.05), (1.5, 0.2, h + 1.06), (0, 0, h + 1.35)]), [[0, 1, 2, 3]], np.zeros((4, 2)), 1)
    return p.mesh(name, stripe, False)


def windmill(name, mats, turn=0.4):
    """A tower mill: (wall, cap, wood, cloth)."""
    p = Parts()
    lathe(p, [(-1, 4.0), (0, 3.9), (6, 3.2), (11.5, 2.5), (11.7, 2.9), (11.9, 2.9)], 0, 8)
    lathe(p, [(11.9, 2.75), (13.2, 2.6), (14.6, 1.7), (15.3, 0.4), (15.4, 0.01)], 1, 16)
    lathe(p, [(4.6, 4.9), (4.75, 4.9), (4.76, 3.3)], 2, 16)  # the gallery
    for k in range(16):
        a = k / 16 * 2 * np.pi
        p.add(*line((np.cos(a) * 4.8, np.sin(a) * 4.8, 4.7), (np.cos(a) * 4.8, np.sin(a) * 4.8, 5.7), 0.05), 2)
    lathe(p, [(5.7, 4.75), (5.72, 4.85), (5.8, 4.85), (5.82, 4.75)], 2, 16)
    hub = np.array([0, -3.9, 13.0])
    p.add(*line((0, 0, 13.0), hub, 0.3), 2)
    for k in range(4):
        b = turn + k * np.pi / 2
        o, s = np.array([np.cos(b), 0, np.sin(b)]), np.array([-np.sin(b), 0, np.cos(b)])
        p.add(*line(hub, hub + o * 10.5, 0.16, 0.07), 2)
        for t in np.linspace(2.0, 10.3, 15):
            p.add(*line(hub + o * t, hub + o * t + s * 1.9, 0.035), 2)
        for w in (0.65, 1.3, 1.9):
            p.add(*line(hub + o * 2.0 + s * w, hub + o * 10.3 + s * w, 0.035), 2)
        q = [hub + o * t + s * w + np.array([0, 0.05, 0]) for t, w in ((2.0, 0), (9.0, 0), (9.0, 1.7), (2.0, 1.7))]
        p.add(np.array(q), [[0, 1, 2, 3]], np.array([(0, 0), (3, 0), (3, 1), (0, 1)]), 3)
    slab(p, (-0.7, -3.95, -0.5), (0.7, -3.4, 2.2), 2)
    return p.mesh(name, mats, False)


def house(name, L, B, wall_, ridge, mats, chimney=True):
    """A plain house: (walls, roof, dark openings)."""
    p = Parts()
    slab(p, (-L / 2, -B / 2, -1), (L / 2, B / 2, wall_), 0)
    for e in (1, -1):
        v = np.array([(e * L / 2, -B / 2, wall_), (e * L / 2, B / 2, wall_), (e * L / 2, 0, ridge)])
        p.add(v, [[0, 1, 2, 2]] if e > 0 else [[1, 0, 2, 2]], v[:, 1:] * 0.4, 0)
    for s in (1, -1):
        o = B / 2 + 0.5
        lo = wall_ - (ridge - wall_) / (B / 2) * 0.5
        v = np.array([(-L / 2 - 0.4, s * o, lo), (L / 2 + 0.4, s * o, lo), (L / 2 + 0.4, 0, ridge + 0.05), (-L / 2 - 0.4, 0, ridge + 0.05)])
        p.add(v, [[0, 1, 2, 3]] if s < 0 else [[1, 0, 3, 2]], np.array([(0, 0), (L, 0), (L, B * 0.7), (0, B * 0.7)]) * 0.4, 1)
        for x in np.arange(-L / 2 + 1.4, L / 2 - 1, 2.6):
            slab(p, (x, s * B / 2 - 0.06, 0.9), (x + 0.8, s * B / 2 + 0.06, 2.0), 2)
    slab(p, (L / 2 - 0.06, -0.6, -0.3), (L / 2 + 0.06, 0.6, 2.0), 2)
    if chimney:
        slab(p, (-L * 0.3, -0.45, wall_), (-L * 0.3 + 0.9, 0.45, ridge + 1.1), 0)
    return p.mesh(name, mats, False)


def whole_castle(cl, at, turn, scale, stone, roof, flag, dark):
    """A castle in good repair: curtain walls with battlements, round towers with pointed roofs, and a great keep."""
    ob = lambda name, me: obj(name, me, cl, at, (0, 0, turn), scale)
    corners = [(-34, -20), (-10, -27), (10, -27), (34, -20), (36, 14), (12, 28), (-14, 28), (-36, 12)]
    for k in range(8):
        a, b = corners[k], corners[(k + 1) % 8]
        n = 9
        path = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for t in np.linspace(0, 1, n)]
        ob("curtain", wall("curtain", path, 10.5, 2.2, stone, k + 1, 0.001, taper=0.4))
    p = Parts()

    def tower(x, y, r, h, tip, merlons=True):
        lathe(p, [(-6, r * 1.12), (0, r * 1.05), (h, r), (h + 0.5, r * 1.14), (h + 1.6, r * 1.14), (h + 1.61, r * 0.95)], 0, 28, (x, y))
        if merlons:
            for i in range(10):
                a = np.linspace(i, i + 0.55, 4) / 10 * 2 * np.pi
                v = [(x + np.cos(b) * r * q, y + np.sin(b) * r * q, z) for q in (1.14, 0.95) for z in (h + 1.6, h + 2.7) for b in a]
                p.add(np.array(v), [[j, j + 1, j + 5, j + 4] for j in range(3)] + [[j + 9, j + 8, j + 12, j + 13] for j in range(3)], np.array(v)[:, [0, 2]] * 0.4, 0)
        if tip:
            lathe(p, [(h + 1.7, r * 1.05), (h + 1.9, r * 1.02), (h + tip * 0.5, r * 0.5), (h + tip, 0.02)], 1, 28, (x, y))
            p.add(*line((x, y, h + tip - 0.3), (x, y, h + tip + 3.2), 0.08), 3)
            t = np.linspace(0, 1, 7)
            w = np.stack([x + t * 4.2, y + 0.35 * np.sin(t * 6 + x), h + tip + 2.9 - t * 0.3], 1)
            v = np.concatenate([w - np.array([0, 0, 1])[None] * (1.5 * (1 - 0.6 * t))[:, None], w])
            i = np.arange(6)
            p.add(v, np.stack([i, i + 1, i + 8, i + 7], 1), v[:, [0, 2]], 2)
        for z in np.arange(4, h - 1, 5):
            for b in (-np.pi / 2, 0.4, 2.4):
                cx, cy = x + np.cos(b) * r * 1.02, y + np.sin(b) * r * 1.02
                slab(p, (cx - 0.22, cy - 0.22, z), (cx + 0.22, cy + 0.22, z + 1.7), 3)

    for (x, y), h, tip in zip(corners, (17, 19, 19, 16, 18, 15, 17, 19), (11, 0, 0, 11, 12, 10, 0, 12)):
        tower(x, y, 4.2, h, tip)
    tower(-9, 10, 5.0, 31, 15)
    tower(12, 13, 3.6, 26, 12)
    # the keep and the great hall
    slab(p, (-8, 4, -4), (12, 20, 24), 0)
    for x in np.arange(-8, 12, 2.2):
        for y in (4, 19):
            slab(p, (x, y, 24), (x + 1.2, y + 1, 25.3), 0)
    for x in (-4, 1, 6):
        for z in (6, 12, 18):
            slab(p, (x, 3.9, z), (x + 0.9, 4.1, z + 2.2), 3)
    v = np.array([(14, -12, 12), (30, -12, 12), (30, -2, 12), (14, -2, 12), (14, -7, 18), (30, -7, 18)], float)
    slab(p, (14.5, -11.5, -2), (29.5, -2.5, 12), 0)
    p.add(v, [[0, 1, 5, 4], [2, 3, 4, 5], [1, 2, 5, 5], [3, 0, 4, 4]], v[:, :2] * 0.4, 1)
    # the gate between the two front towers
    slab(p, (-7, -29, -4), (7, -24, 14), 0)
    slab(p, (-2.2, -29.15, -2), (2.2, -28.9, 5.5), 3)
    for x in np.arange(-7, 6.5, 2.2):
        slab(p, (x, -29, 14), (x + 1.2, -28, 15.2), 0)
    ob("castle", p.mesh("castle", (stone, roof, flag, dark), False))


def great_wall(cl, H, path, mat, dark, every=95):
    """A wall that runs over the hills along a path of (x, y) points, with a watch tower now and then."""
    P = np.array(path, float)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
    t = np.arange(0, s[-1], 1.0)
    X, Y = [cv2.GaussianBlur(np.interp(t, s, P[:, k]).reshape(1, -1), (0, 0), 14)[0] for k in (0, 1)]
    Z = cv2.GaussianBlur(H(X, Y).reshape(1, -1), (0, 0), 6)[0]
    T = norm(np.stack([np.gradient(X), np.gradient(Y)], 1))
    N = np.stack([T[:, 1], -T[:, 0]], 1)
    p = Parts()
    n = len(t)

    def strip(o0, z0, o1, z1, i0=0, i1=None):
        i = np.arange(i0, n if i1 is None else i1)
        a = np.column_stack([X[i] + N[i, 0] * o0, Y[i] + N[i, 1] * o0, Z[i] + z0])
        b = np.column_stack([X[i] + N[i, 0] * o1, Y[i] + N[i, 1] * o1, Z[i] + z1])
        k = np.arange(len(i) - 1)
        m = len(i)
        uv = np.concatenate([np.column_stack([t[i], 0 * i + z0]), np.column_stack([t[i], 0 * i + z1 + abs(o1 - o0)])])
        p.add(np.concatenate([a, b]), np.stack([k, k + 1, k + 1 + m, k + m], 1), uv, 0)

    for side in (1, -1):
        strip(side * 3.6, -9, side * 2.9, 7.0)
        strip(side * 2.9, 7.0, side * 2.4, 7.0)
        strip(side * 2.4, 7.0, side * 2.4, 6.0)
        for i in range(0, n - 3, 3):  # battlements
            for o0, z0, o1, z1 in ((2.9, 7.0, 2.9, 8.0), (2.9, 8.0, 2.4, 8.0), (2.4, 8.0, 2.4, 7.0)):
                strip(side * o0, z0, side * o1, z1, i, i + 3)
    strip(-2.4, 6.0, 2.4, 6.0)
    obj("wall", p.mesh("wall", (mat,), False), cl)
    for i in range(every // 2, n - 5, every):
        q = Parts()
        slab(q, (-5.2, -5.2, -12), (5.2, 5.2, 12.5), 0, 1.0)
        for x in np.arange(-5.2, 5, 2.15):
            for lo, hi in (((x, -5.2), (x + 1.25, -4.6)), ((x, 4.6), (x + 1.25, 5.2)), ((-5.2, x), (-4.6, x + 1.25)), ((4.6, x), (5.2, x + 1.25))):
                slab(q, (*lo, 12.5), (*hi, 13.8), 0, 1.0)
        for x in (-3.2, -0.5, 2.2):
            for lo, hi in (((x, -5.3), (x + 1.1, -5.1)), ((x, 5.1), (x + 1.1, 5.3)), ((-5.3, x), (-5.1, x + 1.1)), ((5.1, x), (5.3, x + 1.1))):
                slab(q, (*lo, 8.3), (*hi, 10.2), 1)
        obj("tower", q.mesh("tower", (mat, dark), False), cl, (X[i], Y[i], Z[i]), (0, 0, np.arctan2(T[i, 1], T[i, 0])))


def tall_ship(cl, at, turn, mats, scale=1.0):
    """A three-masted ship at anchor: (hull, band, wood, sail)."""
    p = Parts()
    n, L, B = 60, 34.0, 8.4
    t = np.linspace(-1, 1, n)
    half = B / 2 * np.where(t > 0, np.clip(1 - t**2.6, 0, 1) ** 0.7, 0.62 + 0.38 * np.clip(1 - np.abs(t) ** 2.2, 0, 1))
    top = 4.2 + 1.2 * np.abs(t) ** 2 + 2.9 * sm(-0.45, -0.52, t) + 1.4 * sm(0.62, 0.68, t)
    rows = [(-2.0, 0.55), (0.0, 0.92), (1.8, 1.04), (2.7, 1.03), (3.6, 0.98), (None, 0.93)]
    for side in (1, -1):
        for k in range(5):
            a, b = [np.stack([t * L / 2, side * half * w, top if z is None else np.full(n, z)], 1) for z, w in rows[k : k + 2]]
            i = np.arange(n - 1)
            f = np.stack([i, i + 1, i + 1 + n, i + n], 1)
            v = np.concatenate([a, b])
            p.add(v, f if side < 0 else f[:, ::-1], v[:, [0, 2]] * 0.4, 1 if k == 2 else 0)
        for x in np.linspace(-11, 10, 9):
            y = side * np.interp(x, t * L / 2, half) * 1.05
            slab(p, (x - 0.4, y - 0.08, 1.95), (x + 0.4, y + 0.08, 2.65), 2)
    i = np.arange(n - 1)
    deck = np.concatenate([np.stack([t * L / 2, s * half * 0.93, top - 1.0], 1) for s in (-1, 1)])
    p.add(deck, np.stack([i, i + 1, i + 1 + n, i + n], 1), deck[:, :2] * 0.4, 2)
    slab(p, (-L / 2 - 0.2, -B * 0.29, 0), (-L / 2 + 0.2, B * 0.29, 8.2), 0)
    for z in (3.6, 5.3, 7.9):  # gilded rails across the stern, with the cabin windows between them
        slab(p, (-L / 2 - 0.4, -B * 0.30, z), (-L / 2, B * 0.30, z + 0.2), 1)
    for y in np.linspace(-1.7, 1.7, 5):
        slab(p, (-L / 2 - 0.3, y - 0.24, 5.8), (-L / 2, y + 0.24, 7.3), 3)
    p.add(*line((L / 2 - 2, 0, 5.5), (L / 2 + 10, 0, 10), 0.35, 0.12), 2)
    for x, h in ((-10.5, 21), (0.5, 29), (10, 25)):
        p.add(*line((x, 0, 2), (x, 0, h), 0.38, 0.12), 2)
        for z, w in ((h * 0.40, 6.6), (h * 0.66, 5.2), (h * 0.88, 3.6)):
            p.add(*line((x + 0.4, -w, z), (x + 0.4, w, z), 0.13), 2)
            # rolled up along the yard, but for one sail that hangs out to dry
            if abs(x - 0.5) < 1 and z < h * 0.8:
                a, b = np.meshgrid(np.linspace(-0.92, 0.92, 11), np.linspace(0, 1, 7), indexing="ij")
                d = h * 0.23
                v = np.stack([x + 0.5 + 1.1 * np.sin(b * 2.4) * (1 - a**4), a * w * (1 + 0.12 * b), z - b * d], -1).reshape(-1, 3)
                i, j = np.meshgrid(np.arange(10), np.arange(6), indexing="ij")
                k = i * 7 + j
                p.add(v, np.stack([k, k + 1, k + 8, k + 7], -1).reshape(-1, 4), v[:, 1:] * 0.3, 3)
            else:
                q = np.linspace(-0.94, 0.94, 22)
                p.add(*tube(np.stack([0 * q + x + 0.45, q * w, z - 0.22 + 0.05 * np.sin(q * 21)], 1), 0.27 + 0.06 * np.sin(q * 17), 8), 3)
        for s in (1, -1):
            for dx in (-1.6, -0.5, 0.6):
                p.add(*line((x + dx, s * 3.9, 4.6), (x, 0, h * 0.63), 0.035, sides=4), 2)
    for a, b in (((L / 2 + 9.5, 0, 9.8), (10, 0, 24)), ((10, 0, 24.5), (0.5, 0, 28)), ((0.5, 0, 28), (-10.5, 0, 20)), ((-10.5, 0, 20.5), (-L / 2, 0, 9))):
        p.add(*line(a, b, 0.04, sides=4), 2)
    return obj("ship", p.mesh("ship", mats, False), cl, at, (0.02, 0, turn), scale)


def bamboo(name, seed, leafmat, stem, H=9.0, n=9, spread=0.8):
    """A clump of bamboo: jointed canes that bow over at the top, with sprays of narrow leaves."""
    g = np.random.default_rng(seed)
    p = Parts()
    B, D = [], []
    for k in range(n):
        a, q = g.random() * 6.283, spread * np.sqrt(g.random())
        h, lean = H * g.uniform(0.65, 1.05), g.uniform(0.03, 0.16)
        o = np.array([np.cos(a), np.sin(a), 0])
        t = np.linspace(0, 1, 28)
        path = o * q + o * (h * lean * (t + 2.2 * t**4))[:, None] + np.array([0, 0, 1.0]) * (h * (t - 0.10 * t**5))[:, None]
        r = 0.055 * (1 - 0.8 * t) * (1 + 0.22 * (np.arange(28) % 3 == 0))
        p.add(*tube(path, r, 6, 1, 2.0), 1)
        for i in range(12, 28):
            for _ in range(3 + (i > 15) * 2):
                b = g.random() * 6.283
                d = np.array([np.cos(b), np.sin(b), g.uniform(-0.2, 0.6)])
                B.append(path[i])
                D.append(d)
    B, D = np.array(B), norm(np.array(D))
    sd = norm(np.cross(D, np.array([0, 0, 1.0]) + g.normal(0, 0.5, D.shape)))
    s = g.uniform(0.7, 1.25, len(B)) * (H / 14) ** 0.5 * 0.95
    v, f, u = cards(B, D, sd, s, s * 0.8, -0.22)
    p.add(v, f, u, 0)
    return p.mesh(name, (leafmat, stem))


def stump(name, seed, H=5.0, r=0.28):
    """A tree that shells have stripped: a splintered trunk and a few broken limbs."""
    g = np.random.default_rng(seed)
    p = Parts()
    t = np.linspace(0, 1, 12)
    path = np.stack([np.cumsum(g.normal(0, 0.045 * H / 5, 12)), np.cumsum(g.normal(0, 0.045 * H / 5, 12)), t * H], 1)
    p.add(*tube(path, r * (1 - 0.45 * t) * (1 + 0.5 * np.exp(-t * 14)), 9, 2, 0.7), 0)
    for k in range(6):
        a = g.random() * 6.28
        p.add(*line(path[-1] + (0, 0, -0.35), path[-1] + (np.cos(a) * r * 0.5, np.sin(a) * r * 0.5, g.uniform(0.2, 1.1)), r * 0.28, 0.01, 5), 0)
    for k in range(int(g.integers(2, 6))):
        i = int(g.integers(5, 11))
        a, L = g.random() * 6.28, g.uniform(0.5, 1.9) * H / 5
        p.add(*tube(np.array([path[i], path[i] + (np.cos(a) * L * 0.5, np.sin(a) * L * 0.5, L * 0.35), path[i] + (np.cos(a) * L * 0.8, np.sin(a) * L * 0.9, L * 0.9)]), [r * 0.4, r * 0.25, 0.02], 6), 0)
    return p.mesh(name, (bark("burnt", EZ + "bark/oak_color_1k.jpg", (0.30, 0.26, 0.23)),))


def wire(name, seed, mats, L=14.0):
    """Barbed wire coiled between crooked posts: (wood, iron)."""
    g = np.random.default_rng(seed)
    p = Parts()
    for x in np.arange(-L / 2, L / 2 + 0.1, L / 5):
        p.add(*line((x, 0, -0.4), (x + g.normal(0, 0.12), g.normal(0, 0.15), g.uniform(1.0, 1.4)), 0.055), 0)
    for k, (h, r) in enumerate(((0.55, 0.42), (0.75, 0.34))):
        t = np.linspace(0, 1, 420)
        a = t * 2 * np.pi * L * 1.15 + k
        sag = 1 - 0.25 * np.abs(np.sin(t * 5 * np.pi))
        p.add(*tube(np.stack([(t - 0.5) * L, np.cos(a) * r, h * sag + np.sin(a) * r], 1), np.full(420, 0.012), 4), 1)
    for z in (0.35, 0.95):
        t = np.linspace(0, 1, 60)
        p.add(*tube(np.stack([(t - 0.5) * L, 0.1 * np.sin(t * 9), z - 0.12 * np.abs(np.sin(t * 5 * np.pi))], 1), np.full(60, 0.014), 4), 1)
    return p.mesh(name, mats)


def sheaf(name, seed, mat):
    """Corn stooks: a dozen sheaves leaning together."""
    return tuft(name, seed, mat, 16, 1.5, 0.55, -0.35, 0.55)
