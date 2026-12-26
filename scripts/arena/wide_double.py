"""The six places that are twice as big as the first ones."""

from wide_base import *


def steppe():
    """Grass to the horizon: herders' tents, a winding stream and far blue mountains."""

    def stream(X, Y):
        return np.abs(Y - 230 - 46 * np.sin(X / 75) - 30 * np.sin(X / 31 + 1) - 0.25 * X)

    def H(X, Y):
        r = np.hypot(X, Y)
        z = sm(56, 240, r) * 4.5 * (fbm(X / 110, Y / 110, 4, 3) - 0.40) + sm(300, 2600, r) * 150 * (fbm(X / 900, Y / 900, 5, 8) - 0.30)
        z = z + sm(4000, 11000, r) * 1900 * (ridged(X / 4200 + 1.1, Y / 4200 + 5, 9, 14) * 0.8 + 0.4 * eroded(X / 3000, Y / 3000, 9, 4)) * (0.45 + 0.8 * fbm(X / 9000 + 2, Y / 9000, 2, 40))
        k = sm(13, 6, stream(X, Y)) * (r < 3000)
        return z * (1 - k) - 1.6 * k

    lay(H, land_mat("land", "thingrass", 2.6, (1.0, 0.95, 0.48), ((0.65, 0.78, 0.5), (1, 1, 0.8), (1.35, 1.2, 0.85)), (0.42, 0.42, 0.45), ((700, 500, (0.20, 0.19, 0.19)), (1250, 500, (0.80, 0.84, 0.92))), (0.55, 0.75)), 26000)
    hold.append(water("stream", (0.012, 0.02, 0.026), -0.9, 0.5, 0.05, 0.06, 3000))
    felt, band, door = plain("felt", (0.74, 0.70, 0.62), 0.95), plain("band", (0.20, 0.10, 0.06), 0.8), plain("door", (0.50, 0.10, 0.045), 0.7)
    camp = [(-0.34, 84), (-0.22, 96), (-0.44, 98), (-0.30, 112), (-0.14, 120), (0.52, 150), (0.58, 163), (0.45, 170), (2.84, 90), (2.95, 104), (2.74, 108), (-2.7, 190), (-2.64, 204), (1.5, 170), (-1.5, 160)]
    for k, (a, d) in enumerate(camp):
        x, y, z = at_height(H, a, d, 0.1)
        obj("ger", ger("ger%d" % k, k, (felt, band, door)), far, (x, y, z), (0, 0, np.arctan2(-y, -x) + 0.5 * np.sin(k * 2)), 1.0 + 0.12 * (k % 3))
    coats = [plain("horse%d" % k, c, 0.8) for k, c in enumerate(((0.16, 0.075, 0.035), (0.05, 0.035, 0.03), (0.42, 0.33, 0.24)))]

    def horse(name, mat, graze):
        p = Parts()
        p.add(*tube(np.array([(-0.85, 0, 1.15), (-0.6, 0, 1.2), (0, 0, 1.12), (0.55, 0, 1.2), (0.8, 0, 1.25)]), [0.16, 0.30, 0.29, 0.30, 0.16], 10), 0)
        head = [(0.7, 0, 1.3), (1.15, 0, 0.95), (1.4, 0, 0.45), (1.62, 0, 0.12)] if graze else [(0.7, 0, 1.3), (1.05, 0, 1.75), (1.2, 0, 1.95), (1.6, 0, 1.72)]
        p.add(*tube(np.array(head), [0.21, 0.15, 0.13, 0.07], 8), 0)
        for x in (-0.65, 0.6):
            for y in (-0.16, 0.16):
                p.add(*tube(np.array([(x, y, 1.1), (x + 0.04, y, 0.55), (x - 0.02, y, 0)]), [0.12, 0.055, 0.05], 6), 0)
        p.add(*tube(np.array([(-0.92, 0, 1.25), (-1.08, 0, 0.95), (-1.1, 0, 0.5)]), [0.05, 0.08, 0.02], 6), 0)
        return p.mesh(name, (mat,))

    herd = [horse("horse%d" % k, coats[k % 3], k % 4 != 1) for k in range(6)]
    for a, d, n in ((0.12, 150, 14), (-0.75, 200, 10), (3.05, 210, 16), (2.3, 160, 7), (1.2, 230, 10)):
        x, y = spot(a, d)
        P = rnd.normal(0, 1, (n, 2)) * (22, 12) + (x, y)
        grow(herd, P, H, far, 0.95, 1.15, 0.02, 0.01)
    U = grasses(("36", (0.95, 0.98, 0.40), 2.6, 0.62), ("37", (1.15, 1.05, 0.55), 2.0, 0.75), ("36", (1.15, 1.05, 0.50), 2.7, 0.5))
    P = ring(8200, R0 * 0.96, R1, 12, lambda x, y, q: fbm(x / 15, y / 15, 3, 71) + q * 0.35 > 0.52, 0.8)
    grow(U, P, H, nearc, 0.6, 1.35, 0.05, 0.1)
    P = ring(32000, R1, 460, 15, lambda x, y, q: H(x, y) > -0.3, 0.6)
    grow(U, P, H, far, 0.9, 2.0, 0.05, 0.1)
    sky_world(0.48, 0.055, 1.0)
    sun(0.48, (1, 0.90, 0.72), 3.2, 0.7)


def canyon():
    """The floor of a great red canyon: banded walls, lone towers of rock, sage and dead juniper."""

    def H(X, Y):
        r, l = np.hypot(X, Y), lam(X, Y)
        bend = 90 * np.sin(X / 420) + 40 * np.sin(X / 150 + 2)
        d = np.abs(Y - bend * sm(150, 500, r))  # metres from the middle of the canyon, which runs from left to right
        d = d + 110 * (fbm(X / 210, Y / 210, 5, 3) - 0.5) * 2 * sm(80, 260, r) + 26 * (ridged(X / 60, Y / 60, 5, 9) - 0.4) * sm(120, 260, r)
        z = sm(56, 170, r) * 4 * (fbm(X / 60, Y / 60, 5, 8) - 0.35)
        for start, over, up in ((165, 95, 24), (262, 14, 62), (300, 70, 20), (378, 13, 74), (430, 200, 26), (650, 22, 85), (760, 900, 50)):
            z = z + up * sm(start, start + over, d)
        for a, dist, rad, h in ((-0.42, 300, 40, 118), (-0.30, 420, 26, 128), (0.24, 520, 60, 150), (0.62, 330, 30, 92), (2.72, 290, 36, 104), (-2.80, 460, 55, 140), (3.02, 640, 40, 160), (1.45, 700, 90, 170), (-1.66, 620, 80, 190), (1.75, 1100, 120, 220)):
            x, y = spot(a, dist)
            q = np.hypot(X - x, (Y - y) * 1.25) / rad * (1 + 0.45 * (fbm(X / rad, Y / rad, 4, int(dist)) - 0.5))
            z = np.maximum(z, h * (0.42 * np.clip(1 - (q - 0.9) / 1.5, 0, 1) ** 1.7 + 0.58 * sm(1.0, 0.86, q)) * (q < 2.4) + (z - 0.1) * (q >= 2.4))
        return z + 1.6 * (fbm(X / 12, Y / 12, 4, 5) - 0.5) * sm(90, 200, r)

    lay(H, land_mat("land", "redearth", 2.8, (0.92, 0.72, 0.56), ((0.8, 0.75, 0.72), (1, 1, 1), (1.2, 1.12, 1.0)), (0.52, 0.215, 0.105), (), (0.74, 0.90), strata=0.9, bump=0.6), 9000)
    U = grasses(("37", (1.1, 0.95, 0.68), 1.1, 0.7), ("07", (1.5, 1.8, 1.25), 1.3, 0.8), ("38", (1.4, 1.2, 1.0), 1, 1.1))
    P = ring(1500, R0 * 0.96, R1, 12, patchy(13, 0.60, 71), 0.8)
    grow(U, P, H, nearc, 0.6, 1.3, 0.05, 0.1)
    slope = lambda x, y, q: H(x, y) < 40
    P = ring(9000, R1, 620, 15, slope, 0.65)
    grow(U, P, H, far, 0.9, 2.2, 0.05, 0.1)
    jb = bark("jbark", EZ + "bark/oak_color_1k.jpg", (0.85, 0.68, 0.55))
    J = [acacia("j%d" % k, h, k + 4, leaf("jl%d" % k, PL + "plant_%s.png" % pic, (0.80, 0.90, 0.60), 1.0, 0.35), jb, 0.55, dn, dome=0.5, deep=0.5, card=0.55) for k, (h, dn, pic) in enumerate(((4.2, 1.2, "44"), (3.2, 1.2, "27"), (3.6, 0.35, "38")))]
    P = clumps(24, R0 * 1.03, R1, 1.15, 6, ((A, 0.18), (B_, 0.2)))
    grow(J, P, H, nearc, 0.7, 1.2, 0.1, 0.06)
    P = ring(700, R1, 700, 16, lambda x, y, q: slope(x, y, q) & (fbm(x / 70, y / 70, 3, 9) > 0.5), 0.65)
    grow(J, P, H, far, 0.7, 1.4, 0.2, 0.06)
    sky_world(0.50, 0.055, 1.0)
    sun(0.50, (1, 0.86, 0.66), 3.4, 0.7)


def noman():
    """Between the trenches of the Great War: shell holes full of water, wire, splintered trees and a church in ruins."""
    g = np.random.default_rng(21)
    holes = [(*spot(g.uniform(-np.pi, np.pi), 95 + 390 * g.random() ** 1.5), g.uniform(3, 9)) for _ in range(620)]

    # (Level as far as the near ring reaches: it slides against the land behind when the camera moves, and a tree on a mound would float.)
    def H(X, Y):
        r = np.hypot(X, Y)
        z = sm(82, 180, r) * 4 * (fbm(X / 80, Y / 80, 5, 3) - 0.42) + sm(500, 4000, r) * 70 * fbm(X / 1100, Y / 1100, 5, 8)
        z = z + 0.7 * (fbm(X / 5, Y / 5, 4, 6) - 0.5) * sm(82, 100, r) * (1 - sm(400, 700, r))
        for x, y, q in holes:
            k = (np.abs(X - x) < q * 2) & (np.abs(Y - y) < q * 2)
            d = np.hypot(X[k] - x, Y[k] - y) / q
            z[k] += -q * 0.36 * np.clip(1 - d**2, 0, 1) + q * 0.12 * np.exp(-(((d - 1.08) / 0.22) ** 2))
        return z

    lay(H, land_mat("land", "mud", 2.4, (1.25, 1.10, 0.90), ((0.6, 0.6, 0.6), (1, 1, 1), (1.25, 1.18, 1.0)), None, ((26, 40, (0.17, 0.16, 0.10)),), bump=1.0))
    hold.append(water("pools", (0.03, 0.028, 0.022), -1.55, 0.6, 0.03, 0.05, 700))
    S = [stump("st%d" % k, k + 1, h, r) for k, (h, r) in enumerate(((5.5, 0.30), (4, 0.26), (7, 0.32), (2.6, 0.3), (8.5, 0.34), (3.4, 0.22)))]
    P = clumps(36, R0, R1, 0.95, 4, ((A - 0.02, 0.10),))
    grow(S, P, H, nearc, 0.75, 1.15, 0.2, 0.09)
    P = ring(1500, R1, 1100, 7, lambda x, y, q: fbm(x / 90, y / 90, 3, 8) > 0.55, 0.62)
    grow(S, P, H, far, 0.8, 1.4, 0.2, 0.09)
    wood, iron = plain("post", (0.10, 0.075, 0.055), 0.9), plain("wire", (0.075, 0.055, 0.045), 0.6)
    N = [wire("w%d" % k, k + 1, (wood, iron)) for k in range(4)]
    for lo, hi, n, cl in ((R0 * 1.02, R0 * 1.18, 17, nearc), (R1 * 1.05, R1 * 1.3, 22, far), (R1 * 1.7, R1 * 1.9, 30, far)):
        for k in range(n):
            a = (k + rnd.uniform(-0.25, 0.25)) / n * 2 * np.pi
            if k % 5 == 3:
                continue
            obj("wire", N[k % 4], cl, at_height(H, a, rnd.uniform(lo, hi), 0.1), (0, 0, -a + rnd.normal(0, 0.25)))
    U = grasses(("37", (0.70, 0.62, 0.46), 1, 0.6), ("38", (0.8, 0.7, 0.6), 1, 1.0))
    P = ring(700, R0 * 0.97, R1, 12, patchy(10, 0.64, 5), 0.8)
    grow(U, P, H, nearc, 0.6, 1.2)
    P = ring(5000, R1, 420, 13, patchy(40, 0.55, 5), 0.65)
    grow(U, P, H, far, 0.8, 1.8)
    # the church, and what is left of the village round it
    st = stonework("church", (0.56, 0.68, 0.84))
    x, y, z = at_height(H, -0.32, 165, 1)
    for name, path, h, br, closed in (("tower", [(-4, -4), (4, -4), (4, 4), (-4, 4)], 25, 0.45, True), ("nave1", [(4, -5), (15, -5), (28, -5)], 12, 0.7, False), ("nave2", [(4, 6), (15, 6), (28, 6)], 12, 0.85, False), ("apse", [(28, -5), (33, 0), (28, 6)], 11, 0.6, False)):
        obj(name, wall(name, path, h, 1.1, st, len(name) + 3, br, False, closed), far, (x, y, z), (0, 0, 0.3))
    for k in range(16):
        a, d = (-0.32 if k < 9 else 2.80) + rnd.normal(0, 0.13), rnd.uniform(165, 270)
        L, B = rnd.uniform(7, 12), rnd.uniform(6, 8)
        obj("ruin", wall("r%d" % k, [(0, 0), (L, 0), (L, B), (0, B)], rnd.uniform(4, 7), 0.6, st, k + 20, 0.85, False, True), far, at_height(H, a, d, 0.5), (0, 0, rnd.random() * 3))
    sky_world(0.26, 0.09, 6.0)
    sun(0.26, (1, 0.88, 0.70), 1.3, 7.0)


def harvest():
    """Ripe corn under a thundery evening sky: a barn, stooks in rows, old oaks and rolling fields."""

    def H(X, Y):
        r = np.hypot(X, Y)
        z = sm(58, 330, r) * 24 * (fbm(X / 210, Y / 210, 3, 3) - 0.36) + sm(330, 2400, r) * 230 * (fbm(X / 900 + 4, Y / 900, 5, 8) - 0.28) + sm(2500, 9000, r) * 420 * eroded(X / 2600, Y / 2600 + 3, 9, 6)
        return flat(X, Y, flat(X, Y, z, -0.33, 170, 34, 1.4), 2.86, 210, 34, 2.0)

    m = land_mat("land", "drygrass", 2.6, (1.55, 1.10, 0.46), ((0.8, 0.76, 0.62), (1, 1, 1), (1.2, 1.12, 0.95)), None, ((300, 200, (0.085, 0.10, 0.045)),))
    # far off, a quilt of fields: each its own colour, with darker lines between them
    t = m.node_tree
    k = M.__new__(M)
    k.m, k.t = m, t
    g = k.n("NewGeometry")
    mp = k.n("Mapping")
    k.set(mp, "Vector", g.outputs["Position"])
    mp.inputs["Scale"].default_value = (1 / 190, 1 / 260, 0.0001)
    mp.inputs["Rotation"].default_value = (0, 0, 0.5)
    v = k.n("TexVoronoi")
    k.set(v, "Vector", mp)
    e = k.n("TexVoronoi")
    e.feature = "DISTANCE_TO_EDGE"
    k.set(e, "Vector", mp)
    hue = k.n("SeparateXYZ")
    k.set(hue, 0, v.outputs["Color"])
    quilt = k.ramp(hue.outputs[0], [(0.0, (0.62, 0.40, 0.13)), (0.35, (0.72, 0.50, 0.18)), (0.50, (0.17, 0.20, 0.06)), (0.68, (0.34, 0.24, 0.12)), (0.85, (0.66, 0.44, 0.14)), (1.0, (0.24, 0.27, 0.08))])
    quilt.color_ramp.interpolation = "CONSTANT"
    q = k.mix(1, quilt, k.ramp(k.noise(0.03, g.outputs["Position"], 9, 0.7), [(0.3, (0.75, 0.75, 0.75)), (0.7, (1.2, 1.2, 1.2))]), "MULTIPLY")
    q = k.mix(k.ramp(e.outputs[0], [(0.0, (1, 1, 1)), (0.035, (0, 0, 0))]), q, (0.045, 0.06, 0.02, 1))
    d = [n for n in t.nodes if n.bl_idname == "ShaderNodeBsdfPrincipled"][0]
    old = d.inputs["Base Color"].links[0].from_socket
    s = k.n("VectorMath", operation="LENGTH")
    k.set(s, 0, g.outputs["Position"])
    k.set(d, "Base Color", k.mix(k.ramp(k.math("DIVIDE", s.outputs["Value"], 1000), [(0.17, (0, 0, 0)), (0.26, (1, 1, 1))]), old, q))
    lay(H, m)
    corn = leaf("corn", PL + "plant_37.png", (1.65, 1.35, 0.58), 1.9, 0.4)
    straw = leaf("straw", PL + "plant_36.png", (1.70, 1.35, 0.52), 2.5, 0.4)
    U = [tuft("c%d" % j, 3 + j, [corn, straw][j % 2], 14, 1.05, 0.42, 0.18, 0.62) for j in range(4)]
    P = ring(8800, R0 * 0.98, R1, 12, lambda x, y, q: fbm(x / 26, y / 26, 2, 71) + q * 0.1 > 0.42, 0.8)
    grow(U, P, H, nearc, 0.8, 1.15)
    open_ = lambda x, y, q: (np.hypot(x - spot(-0.33, 170)[0], y - spot(-0.33, 170)[1]) > 20) & (np.hypot(x - spot(2.86, 210)[0], y - spot(2.86, 210)[1]) > 22) & (fbm(x / 60, y / 60, 2, 72) > 0.42)
    P = ring(30000, R1, 260, 15, open_, 0.65)
    grow(U, P, H, far, 0.9, 1.35)
    K = [sheaf("sh%d" % j, j + 5, [corn, straw][j % 2]) for j in range(3)]
    Q = [(x * 11 + (y % 2) * 4, y * 13) for x in range(-30, 31) for y in range(-24, 25)]
    P = np.array([p for p in Q if R0 * 1.02 < np.hypot(*p) < 300 and fbm(np.array([p[0] / 60]), np.array([p[1] / 60]), 2, 72)[0] <= 0.47], float)
    inner = np.hypot(P[:, 0], P[:, 1]) < R1
    grow(K, P[inner], H, nearc, 1.0, 1.25)
    grow(K, P[~inner], H, far, 1.0, 1.3)
    brick, roof, dark = plain("boards", (0.30, 0.055, 0.035), 0.85, EN + "brown_planks_04_2k_jpg/brown_planks_04_diff_2k.jpg", 0.35), plain("roof", (0.12, 0.10, 0.09), 0.9), plain("dark", (0.03, 0.025, 0.02), 0.8)
    white = plain("white", (0.72, 0.66, 0.56), 0.9)
    for a, dd, t_, L, B, w, r_, mats in ((-0.33, 170, 0.5, 21, 12, 6.5, 13, (brick, roof, dark)), (-0.22, 178, -0.6, 12, 8, 4, 8, (white, roof, dark)), (2.86, 210, 0.9, 22, 12, 6.5, 13, (brick, roof, dark)), (2.75, 222, 0.2, 13, 8, 4, 8.5, (white, roof, dark)), (0.75, 420, 0.3, 15, 9, 5, 9, (white, roof, dark)), (-1.4, 360, 1.2, 18, 11, 6, 12, (brick, roof, dark))):
        obj("farm", house("farm%d" % int(dd + L), L, B, w, r_, mats, L < 16), far, at_height(H, a, dd), (0, 0, t_))
    T = leafy_trees((0.44, 0.44, 0.18))
    P = clumps(8, R0 * 1.12, R1, 1.45, 5, ((A - 0.1, 0.5), (B_ - 0.1, 0.45)))
    grow([T[2], T[0], T[3]], P, H, nearc, 0.8, 1.1, 0.15, 0.03)
    P = ring(1300, 180, 3200, 19, lambda x, y, q: fbm(x / 170, y / 170, 3, 31) > 0.60, 0.6)
    grow(T, P, H, far, 0.8, 1.3, 0.3, 0.03)
    sky_world(0.26, 0.05, 2.5)
    sun(0.26, (1, 0.72, 0.40), 3.9, 1.0)


def meadow():
    """The field below a great castle on a spring day, with the tents of a tournament along its edge."""
    CASTLE, BACK = (-0.10, 250), (2.95, 1500)

    def H(X, Y):
        r = np.hypot(X, Y)
        z = sm(58, 260, r) * 8 * (fbm(X / 130, Y / 130, 4, 3) - 0.36) + sm(300, 1900, r) * 150 * eroded(X / 800 + 2, Y / 800 + 5, 9, 8) + sm(2400, 9000, r) * 950 * eroded(X / 2700 + 4, Y / 2700, 10, 6)
        x, y = spot(*CASTLE)
        q = np.hypot(X - x, Y - y)
        z = np.maximum(z, 30 * sm(150, 58, q + 16 * (fbm(X / 40, Y / 40, 4, 9) - 0.5)))
        x, y = spot(*BACK)
        return np.maximum(z, 170 * sm(420, 60, np.hypot(X - x, Y - y) * (1 + 0.5 * (fbm(X / 150, Y / 150, 4, 2) - 0.5))))

    lay(H, land_mat("land", "moss", 2.6, (0.58, 0.58, 0.29), ((0.6, 0.78, 0.45), (1, 1, 0.75), (1.25, 1.15, 0.7)), (0.46, 0.44, 0.40), ((160, 160, (0.05, 0.075, 0.03)),), (0.62, 0.80)))
    stone, roof, flag, dark = stonework("stone", (1.05, 1.22, 1.42)), plain("slate", (0.075, 0.095, 0.15), 0.6), plain("flag", (0.62, 0.05, 0.035), 0.8), plain("dark", (0.03, 0.028, 0.03), 0.9)
    x, y, _ = at_height(H, *CASTLE)
    whole_castle(far, (x, y, 29), 0.12, 1.3, stone, roof, flag, dark)
    x, y, _ = at_height(H, *BACK)
    castle(far, (x, y, 170), 0.9, 1.6, stone, 5, 4)
    cloth = [plain("cl%d" % k, c, 0.95) for k, c in enumerate(((0.80, 0.76, 0.66), (0.55, 0.06, 0.04), (0.07, 0.13, 0.36), (0.72, 0.48, 0.09), (0.05, 0.20, 0.09)))]
    pole = plain("pole", (0.20, 0.13, 0.08), 0.8)
    T_ = [tent("tent%d" % k, (cloth[0], cloth[k + 1], pole), 4.0 + 0.3 * k) for k in range(4)]
    camp = [(a0 + (k - n / 2) * 0.062 + 0.012 * np.sin(k * 5), d + 9 * (k % 2) + 3 * np.sin(k * 3)) for a0, d, n in ((0.42, 72, 7), (-0.55, 80, 6), (2.9, 74, 9), (-2.6, 92, 5), (1.6, 78, 5), (-1.55, 82, 5)) for k in range(n)]
    for k, (a, d) in enumerate(camp):
        obj("tent", T_[k % 4], nearc if d < R1 else far, at_height(H, a, d, 0.05), (0, 0, k * 1.3))
    U = grasses(("36", (0.70, 0.90, 0.36), 1.6, 0.6), ("36", (0.92, 0.98, 0.46), 1.6, 0.7), ("51", (0.6, 0.68, 0.4), 0.75, 0.4))
    P = ring(5600, R0 * 0.96, R1, 12, None, 0.8)
    grow(U, P, H, nearc, 0.6, 1.2)
    P = ring(26000, R1, 420, 15, None, 0.62)
    grow(U, P, H, far, 0.9, 1.8)
    bloom = [plain("bl%d" % k, c, 0.8) for k, c in enumerate(((0.85, 0.82, 0.75), (0.80, 0.58, 0.04), (0.30, 0.16, 0.55)))]

    def flowers(name, seed, mat):
        g = np.random.default_rng(seed)
        p = Parts()
        for _ in range(26):
            x, y, h = g.normal(0, 0.5), g.normal(0, 0.5), g.uniform(0.2, 0.42)
            t = np.linspace(0, 2 * np.pi, 6)[:-1]
            v = [(x, y, h)] + [(x + np.cos(b) * 0.045, y + np.sin(b) * 0.045, h + g.normal(0.01, 0.015)) for b in t]
            p.add(np.array(v), [[0, k + 1, (k + 1) % 5 + 1, 0] for k in range(5)], np.zeros((6, 2)), 0)
        return p.mesh(name, (mat,))

    F = [flowers("fl%d" % k, k + 1, bloom[k % 3]) for k in range(6)]
    P = ring(1500, R0 * 0.96, R1, 13, patchy(12, 0.6, 44), 0.8)
    grow(F, P, H, nearc, 0.9, 1.3)
    P = ring(5000, R1, 260, 14, patchy(30, 0.6, 45), 0.65)
    grow(F, P, H, far, 1.3, 2.4)
    T = leafy_trees((0.46, 0.58, 0.24), ((1, 1, 1), (1.25, 1.05, 0.9)))
    clear = lambda x, y: np.hypot(x - spot(*CASTLE)[0], y - spot(*CASTLE)[1]) > 118
    P = clumps(9, R0 * 1.15, R1, 1.45, 8, ((CASTLE[0], 0.38), (B_, 0.35)))
    grow([T[0], T[5], T[3]], P, H, nearc, 0.6, 0.9, 0.15, 0.03)
    P = ring(5200, 190, 2600, 19, lambda x, y, q: clear(x, y) & (fbm(x / 210, y / 210, 3, 31) + 0.05 * sm(400, 1500, np.hypot(x, y)) > 0.55), 0.6)
    grow(T, P, H, far, 0.8, 1.3, 0.3, 0.03)
    sky_world(0.52, 0.06, 0.9)
    sun(0.52, (1, 0.93, 0.80), 3.1, 0.8)


def border():
    """The Great Wall climbing from ridge to ridge above autumn woods."""

    def H(X, Y):
        r, l = np.hypot(X, Y), lam(X, Y)
        ridge = lambda c, wide: np.exp(-(((Y * np.cos(c[0]) + X * np.sin(c[0]) - c[1] - 55 * np.sin(X / 170 + c[2]) - 24 * np.sin(X / 63 + c[2])) / wide) ** 2))
        z = sm(60, 240, r) * 8 * (fbm(X / 80, Y / 80, 4, 3) - 0.35)
        z = z + sm(100, 250, r) * (92 * ridge((0.10, 250, 0.5), 105) * (0.75 + 0.5 * fbm(X / 190, Y / 190, 3, 4)) + 80 * ridge((np.pi - 0.12, 380, 2.2), 120) * (0.7 + 0.6 * fbm(X / 210, Y / 210, 3, 7)))
        z = z + sm(420, 1500, r) * 330 * eroded(X / 620 + 2, Y / 620 + 5, 10, 8) + sm(1500, 7000, r) * 1500 * (0.6 * ridged(X / 2300 + 4, Y / 2300, 9, 6) + 0.6 * eroded(X / 1900, Y / 1900 + 2, 10, 9))
        return z

    def crest(c, xs):
        """The top of a ridge, found by looking a little to either side of its middle line."""
        out = []
        for x in xs:
            t = np.linspace(-1, 1, 61) * 75
            y = (c[1] + 55 * np.sin(x / 170 + c[2]) + 24 * np.sin(x / 63 + c[2]) - x * np.sin(c[0])) / np.cos(c[0]) + t
            h = H(np.full(61, float(x)), y) - 0.006 * t**2
            out.append((x, y[int(h.argmax())]))
        return out

    lay(H, land_mat("land", "leaves", 2.8, (0.60, 0.62, 0.44), ((0.8, 0.85, 0.6), (1, 1, 0.9), (1.2, 1.05, 0.8)), (0.46, 0.44, 0.40), ((30, 70, (0.085, 0.088, 0.038)), (1500, 500, (0.17, 0.16, 0.17))), (0.55, 0.78)))
    brick, dark = stonework("wallstone", (1.15, 1.0, 0.82)), plain("dark", (0.03, 0.028, 0.025), 0.9)
    great_wall(far, H, crest((0.10, 250, 0.5), np.arange(-900, 901, 24)), brick, dark)
    great_wall(far, H, crest((np.pi - 0.12, 380, 2.2), np.arange(-1000, 1001, 24)), brick, dark, 110)
    T = leafy_trees((1.0, 1.0, 1.0), ((3.4, 0.80, 0.12), (3.2, 1.6, 0.2), (1.0, 1.0, 0.35)))
    S = spruces((0.36, 0.46, 0.34))

    def off_wall(x, y, q):
        a = np.abs(y * np.cos(0.10) + x * np.sin(0.10) - 250 - 55 * np.sin(x / 170 + 0.5) - 24 * np.sin(x / 63 + 0.5))
        b = np.abs(-y * np.cos(0.12) + x * np.sin(0.12) - 380 - 55 * np.sin(x / 170 + 2.2) - 24 * np.sin(x / 63 + 2.2))
        return (np.minimum(a, b) > 34) & (H(x, y) < 700)

    P = ring(34000, R1 * 1.25, 1300, 17, lambda x, y, q: off_wall(x, y, q) & (fbm(x / 70, y / 70, 3, 61) + 0.1 * sm(150, 400, np.hypot(x, y)) > 0.38), 0.6)
    r = rnd.random(len(P))
    kinds = [t for k, t in enumerate(T) if k % 4 != 2]
    pick = lambda k: S[k % 4] if r[k] < 0.22 else kinds[int(r[k] * 997) % len(kinds)]
    scatter(pick, on(P, H, 0.3), rnd.random(len(P)) * 6.28, rnd.uniform(0.6, 1.05, len(P)), far, 0.04)
    P = clumps(30, R0 * 1.05, R1, 1.12, 5, ((A, 0.42), (B_, 0.38)))
    grow([T[0], T[5], T[3], T[1], T[7], S[1]], P, H, nearc, 0.5, 0.85, 0.15, 0.04)
    U = grasses(("36", (1.15, 0.92, 0.48), 1.5, 0.75), ("37", (1.1, 0.95, 0.65), 1.1, 0.8), ("09", (1.0, 0.75, 0.5), 1.0, 0.9))
    P = ring(3600, R0 * 0.96, R1, 12, patchy(12, 0.52, 71), 0.8)
    grow(U, P, H, nearc, 0.6, 1.3)
    P = ring(13000, R1, 300, 15, None, 0.65)
    grow(U, P, H, far, 0.9, 1.8)
    sky_world(0.40, 0.055, 1.6)
    sun(0.40, (1, 0.86, 0.64), 3.2, 0.8)


DRAW = dict(steppe=steppe, canyon=canyon, noman=noman, harvest=harvest, castle=meadow, wall=border)
