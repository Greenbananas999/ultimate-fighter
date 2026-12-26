"""The six places that are half as big again as the first ones."""

from wide_base import *


def ice():
    """A frozen lake among snowy mountains, on a clear winter morning."""

    def H(X, Y):
        r, l = np.hypot(X, Y), lam(X, Y)
        shore = 190 + 60 * np.sin(l * 3 + 1) + 40 * np.sin(l * 7) + 330 * np.exp(-((near_ang(l, 0.25) / 0.5) ** 2))
        land = sm(0, 60, r - shore)
        z = land * (3 + 40 * fbm(X / 210, Y / 210, 5, 5) * sm(0, 500, r - shore))
        return z + sm(700, 5200, r) * 1900 * (ridged(X / 2500 + 1.2, Y / 2500 + 4.2, 10, 31) * 0.9 + 0.5 * eroded(X / 2000 + 2, Y / 2000 + 3, 10, 7)) * (0.35 + 0.65 * sm(1500, 6000, r))

    m = rock_snow("alp", -900, 300, rock=(0.40, 0.42, 0.48), grassline=-5000, texscale=0.009, steep=(0.52, 0.76))
    lay(lambda x, y: H(x, y) - 0.06, m)
    # the ice itself: a sheet lying just above the lake bed
    i = M("ice")
    g = i.n("NewGeometry")
    mp = i.n("Mapping")
    i.set(mp, "Vector", g.outputs["Position"])
    mp.inputs["Scale"].default_value = (1 / 5.2,) * 3
    snow = i.ramp(i.noise(0.035, g.outputs["Position"], 8, 0.6), [(0.44, (0, 0, 0)), (0.60, (1, 1, 1))])
    d = i.n("BsdfPrincipled")
    i.set(d, "Base Color", i.mix(snow, i.mix(1, i.tex(ASSETS + "ice.webp", mp), (0.62, 0.78, 0.92, 1), "MULTIPLY"), (0.80, 0.86, 0.95, 1)))
    i.set(d, "Roughness", i.mix(snow, (0.16,) * 3 + (1,), (0.9,) * 3 + (1,)))
    a = np.linspace(0, 2 * np.pi, 97)[:-1]
    hold.append(obj("sheet", mesh("sheet", [(0, 0, 0)] + [(np.cos(q) * 900, np.sin(q) * 900, 0) for q in a], [[0, k + 1, (k + 1) % 96 + 1, 0] for k in range(96)], mats=(i.surface(d),)), None))
    T = spruces((0.62, 0.72, 0.72))
    P = ring(6500, 110, 1700, 4, lambda x, y, q: (H(x, y) > 1.2) & (H(x, y) < 420) & (fbm(x / 85, y / 85, 4, 61) > 0.44), 0.6)
    grow(T, P, H, far, 0.6, 1.2, 0.3, 0.03)
    # reeds frozen into the ice, and low islands with a few firs
    U = grasses(("36", (1.0, 0.88, 0.70), 1.2, 1.2), ("37", (0.85, 0.80, 0.72), 1.0, 1.3), ("38", (0.8, 0.8, 0.8), 1, 1.6))
    P = clumps(300, R0, R1, 1.15, 2)
    grow(U, P, H, nearc, 0.6, 1.2)
    P = clumps(17, R0 * 1.05, R1, 1.35, 5, ((A, 0.25), (B_, 0.3)))
    grow(T, P, H, nearc, 0.35, 0.75, 0.1, 0.03)
    P = ring(900, R1, 330, 13, patchy(40, 0.68, 7), 0.7)
    grow(U, P, H, far, 0.8, 1.5)
    # fishing huts on the ice
    planks = plain("planks", (0.20, 0.13, 0.09), 0.8, EN + "brown_planks_04_2k_jpg/brown_planks_04_diff_2k.jpg", 0.6)
    white, dark = plain("white", (0.82, 0.87, 0.95), 0.9), plain("dark", (0.9, 0.5, 0.18), 0.8, glow=1.5)
    for k, (a, dist, L) in enumerate(((0.42, 92, 5), (0.55, 101, 4), (-2.75, 105, 5), (1.7, 120, 4.5))):
        obj("hut", house("hut", L, 3.2, 2.1, 3.7, (planks, white, dark)), far, (*spot(a, dist), 0.4), (0, 0, k * 1.3 + 0.4))
    sky_world(0.36, 0.05, 0.6)
    sun(0.36, (1, 0.86, 0.70), 3.0, 0.8)


def bambooland():
    """A river valley among steep limestone towers, with bamboo all round."""
    towers = [(np.random.default_rng(k + 3).uniform(-np.pi, np.pi), 420 + 2600 * (k / 46) ** 1.4) for k in range(46)]
    towers += [(-0.42, 520), (-0.12, 760), (0.30, 610), (0.62, 900), (2.85, 540), (-2.75, 700), (3.3, 980), (2.2, 800)]
    towers = [t for t in towers if near_ang(t[0], 0.05) > 0.42]  # none in the river

    def H(X, Y):
        r = np.hypot(X, Y)
        z = sm(60, 220, r) * 5 * (fbm(X / 70, Y / 70, 4, 3) - 0.3) + sm(900, 6000, r) * 420 * eroded(X / 1500 + 2, Y / 1500 + 5, 9, 4)
        for k, (a, d) in enumerate(towers):
            x, y = spot(a, d)
            g = np.random.default_rng(k + 90)
            rad, h = d * g.uniform(0.09, 0.17), d * g.uniform(0.24, 0.52)
            near = np.hypot(X - x, Y - y) < rad * 1.8
            if near.any():
                q = np.hypot((X[near] - x) * g.uniform(0.8, 1.2), Y[near] - y) / rad * (1 + 0.55 * (fbm(X[near] / rad * 1.2 + k, Y[near] / rad * 1.2, 4, k) - 0.5))
                z[near] = np.maximum(z[near], h * sm(1.75, 1.3, np.hypot(X[near] - x, Y[near] - y) / rad) * np.clip(1 - q**2.6, 0, 1) ** 0.62 * (0.75 + 0.4 * fbm(X[near] / rad * 3, Y[near] / rad * 3, 5, k + 7)))
        l = near_ang(lam(X, Y), 0.05 + 0.12 * np.sin(r / 160))
        river = (1 - sm(0.16, 0.3, l)) * sm(105, 130, r)
        river = np.maximum(river, (1 - sm(12, 24, np.abs(r - 190 - 30 * np.sin(lam(X, Y) * 3)))) * (np.cos(lam(X, Y)) > -0.2))
        return np.where(river > 0, np.minimum(z, 6) * (1 - river) - 2.5 * river, z)

    lay(H, land_mat("land", "moss", 2.6, (0.50, 0.48, 0.28), ((0.6, 0.7, 0.5), (1, 1, 0.8), (1.3, 1.2, 0.8)), (0.60, 0.57, 0.50), ((22, 14, (0.055, 0.095, 0.03)),), (0.10, 0.30)))
    hold.append(water("river", (0.010, 0.022, 0.018), -1.0, 0.5, 0.10, 0.06))
    st = plain("cane", (0.26, 0.33, 0.09), 0.45)
    lf = leaf("bl", PL + "plant_28.png", (1.5, 1.75, 0.80), 2.3, 0.6, rand=0.3)
    G = [bamboo("b%d" % k, k + 1, lf, st, h, n, s) for k, (h, n, s) in enumerate(((14, 12, 1.1), (12, 10, 0.9), (16, 13, 1.3), (9, 9, 0.8)))]
    P = clumps(120, R0, R1, 0.62, 3, ((A, 0.24), (B_ - 0.1, 0.22)))
    grow(G, P, H, nearc, 0.65, 1.1, 0.1, 0.04)
    U = grasses(("36", (0.7, 0.85, 0.35), 1.5, 0.7), ("51", (0.55, 0.65, 0.4), 0.8, 0.5)) + [tuft("f", 1, leaf("fern", PL + "plant_25.png", (0.36, 0.48, 0.25)), 16, 0.8, 0.2, 1.1, 0.65, True)]
    dry = lambda x, y, q: H(x, y) > -0.3
    P = ring(3400, R0 * 0.97, R1, 12, dry, 0.8)
    grow(U, P, H, nearc, 0.6, 1.3)
    P = ring(1500, R1, 420, 4, lambda x, y, q: (H(x, y) > 0) & (H(x, y) < 14) & (fbm(x / 60, y / 60, 3, 9) > 0.45), 0.65)
    grow(G, P, H, far, 0.8, 1.4, 0.2, 0.04)
    P = ring(9000, R1, 260, 15, dry, 0.65)
    grow(U, P, H, far, 0.9, 1.7)
    T = leafy_trees((0.36, 0.46, 0.22))
    P = ring(5200, 260, 2600, 17, lambda x, y, q: (H(x, y) > 1) & (fbm(x / 120, y / 120, 3, 19) > 0.42), 0.6)
    grow([T[0], T[1], T[3]], P, H, far, 0.6, 1.1, 0.8, 0.05)
    P = ring(34000, 330, 2600, 18, lambda x, y, q: (H(x, y) > 25) & (fbm(x / 26, y / 26, 3, 23) > 0.44), 0.7)  # the towers are overgrown
    grow([T[0], T[3], T[1]], P, H, far, 0.45, 0.95, 1.6, 0.12)
    # a village on the bank
    white, roof, dark = plain("white", (0.62, 0.58, 0.50), 0.9), plain("roof", (0.06, 0.062, 0.07), 0.7), plain("dark", (0.05, 0.035, 0.03), 0.8)
    for k, (a, d) in enumerate(((-0.52, 235), (-0.46, 250), (-0.58, 255), (-0.40, 262), (2.62, 240), (2.70, 228), (2.76, 250))):
        x, y, z = at_height(H, a, d)
        obj("house", house("house", 11, 7, 4, 7.4, (white, roof, dark), False), far, (x, y, max(z, 0.4)), (0, 0, k * 0.7))
    sky_world(0.45, 0.06, 1.5)
    sun(0.45, (1, 0.92, 0.76), 2.7, 2.0)


def heath():
    """Purple moorland above a loch, with a broken castle on its island and cloud shadows on the hills."""
    ISLE = (0.22, 330)

    def H(X, Y):
        r, l = np.hypot(X, Y), lam(X, Y)
        loch = (1 - sm(0.42, 0.62, near_ang(l, 0.15) + 0.06 * np.sin(r / 60))) * sm(100, 150, r) * (1 - sm(1500, 1900, r + 200 * np.sin(l * 9)))
        z = sm(40, 130, r) * 5 * (fbm(X / 60, Y / 60, 5, 3) - 0.38) + sm(200, 1800, r) * 330 * eroded(X / 900 + 1, Y / 900 + 6, 10, 9) + sm(1500, 6500, r) * 900 * eroded(X / 2500 + 7.1, Y / 2500 + 2.2, 11, 5)
        z = z * (1 - loch) - 5 * loch
        x, y = spot(*ISLE)
        q = np.hypot(X - x, Y - y)
        return np.maximum(z, np.where(q < 80, 7.5 * np.clip(1 - (q / 62) ** 2.5, -1, 1) + 3 * (fbm(X / 14, Y / 14, 4, 8) - 0.5), -99))

    lay(H, land_mat("land", "moss", 2.8, (0.62, 0.42, 0.36), ((0.85, 0.42, 0.75), (0.75, 0.75, 0.45), (1.2, 0.9, 0.5)), (0.42, 0.40, 0.40), ((230, 160, (0.075, 0.07, 0.035)),), (0.58, 0.78)))
    hold.append(water("loch", (0.006, 0.010, 0.014), -2.0, 0.4, 0.14, 0.07))
    x, y = spot(*ISLE)
    castle(far, (x, y, 6), 2.7, 0.95, stonework("castle", (0.72, 0.70, 0.68), moss=0.35), 7, 2)
    he = leaf("heather", PL + "plant_07.png", (3.0, 1.25, 2.8), 1.0, 0.3)
    U = [tuft("h%d" % k, k + 2, he, 16, h, 0.42, 0.45, 0.75) for k, h in enumerate((0.55, 0.65, 0.45))]
    U += grasses(("36", (0.95, 0.82, 0.48), 1.4, 0.7)) + [tuft("f", 1, leaf("fern", PL + "plant_25.png", (0.55, 0.40, 0.16)), 15, 0.75, 0.2, 1.0, 0.65, True)]
    P = ring(6200, R0 * 0.96, R1, 12, None, 0.8)
    grow(U, P, H, nearc, 0.6, 1.3)
    P = ring(24000, R1, 380, 15, lambda x, y, q: H(x, y) > -1.6, 0.6)
    grow(U, P, H, far, 0.9, 1.9)
    T = spruces((0.42, 0.52, 0.40), ((13, 0.24, 0.35), (11, 0.27, 0.3), (15, 0.2, 0.42), (8, 0.3, 0.1)))
    P = clumps(11, R0 * 1.1, R1, 1.42, 4, ((A, 0.45), (B_, 0.3)))
    grow(T, P, H, nearc, 0.6, 1.0, 0.15, 0.05)
    P = ring(1500, 170, 1500, 19, lambda x, y, q: (H(x, y) > 1) & (fbm(x / 130, y / 130, 3, 29) > 0.56), 0.6)
    grow(T, P, H, far, 0.7, 1.2, 0.3, 0.04)
    sky_world(0.34, 0.05, 1.0)
    sun(0.34, (1, 0.86, 0.66), 2.7, 1.5)


def beach():
    """A palm beach on a green bay, with a three-masted ship riding at anchor."""
    SEA = 0.1

    def H(X, Y):
        r, l = np.hypot(X, Y), lam(X, Y)
        out = Y * np.cos(SEA) + X * np.sin(SEA)  # metres towards the sea
        side = np.abs(X * np.cos(SEA) - Y * np.sin(SEA))
        edge = 62 + 5 * np.sin(X / 31) + 0.0011 * np.minimum(side, 1500) ** 2 * (1 - 0.35 * np.sin(l))
        sea = sm(0, 34, out - edge)
        land = sm(48, 200, r) * 4 * (fbm(X / 38, Y / 38, 4, 3) - 0.1) + sm(150, 1600, r) * 260 * eroded(X / 700 + 4, Y / 700 + 2, 9, 8) + sm(1200, 5000, r) * 750 * eroded(X / 1700 + 6, Y / 1700 + 1, 10, 3)
        z = land * (1 - sm(-90, 0, out - edge)) * (1 - sea) - sea * 1.0 - sm(0, 300, out - edge) * 14
        for a, d, rad, h in ((0.72, 1500, 420, 210), (0.95, 2300, 700, 420), (-0.66, 1900, 520, 260), (-0.30, 4200, 800, 350)):
            x, y = spot(SEA + a, d)
            q = np.hypot(X - x, (Y - y) * 1.3) / rad * (1 + 0.6 * (fbm(X / rad * 1.6, Y / rad * 1.6, 4, int(d)) - 0.5))
            z = np.where(q < 1, np.maximum(z, h * np.clip(1 - q, 0, 1) ** 0.75 * (0.6 + 0.7 * fbm(X / rad * 3, Y / rad * 3, 5, 4)) - 1.2), z)
        return z

    lay(H, land_mat("land", "sand", 3.2, (1.02, 0.92, 0.76), ((0.9, 0.9, 0.9), (1, 1, 1), (1.08, 1.06, 1.0)), (0.42, 0.40, 0.36), ((9, 7, (0.05, 0.095, 0.028)),), (0.48, 0.7), bump=0.2))
    # water that is pale over the shallows and deep blue beyond
    w = M("lagoon")
    g = w.n("NewGeometry")
    s = w.n("SeparateXYZ")
    w.set(s, 0, g.outputs["Position"])
    out = w.math("ADD", w.math("MULTIPLY", s.outputs[1], float(np.cos(SEA))), w.math("MULTIPLY", s.outputs[0], float(np.sin(SEA))))
    out = w.math("ADD", out, w.math("MULTIPLY", w.math("SUBTRACT", w.noise(0.02, g.outputs["Position"], 5), 0.5), 130))
    d = w.n("BsdfPrincipled")
    w.set(d, "Base Color", w.ramp(w.math("DIVIDE", out, 900), [(0.06, (0.42, 0.66, 0.56)), (0.14, (0.06, 0.42, 0.40)), (0.34, (0.012, 0.20, 0.27)), (0.75, (0.004, 0.06, 0.14))]))
    d.inputs["Roughness"].default_value = 0.12
    b = w.n("Bump")
    w.set(b, "Height", w.math("ADD", w.noise(0.35, g.outputs["Position"], 6, 0.6), w.math("MULTIPLY", w.noise(0.05, g.outputs["Position"], 3), 3)))
    b.inputs["Strength"].default_value = 0.22
    w.set(d, "Normal", b)
    q = 30000
    hold.append(obj("lagoon", mesh("lagoon", [(-q, -q, -0.45), (q, -q, -0.45), (q, q, -0.45), (-q, q, -0.45)], [[0, 1, 2, 3]], mats=(w.surface(d),))))
    hull, band, wood, sail = plain("hull", (0.10, 0.055, 0.03), 0.6, EN + "brown_planks_04_2k_jpg/brown_planks_04_diff_2k.jpg", 0.5), plain("band", (0.62, 0.42, 0.14), 0.6), plain("spar", (0.16, 0.10, 0.06), 0.7), plain("sail", (0.78, 0.72, 0.60), 0.95)
    tall_ship(far, (*spot(SEA - 0.36, 235), -0.6), 2.75, (hull, band, wood, sail), 1.25)
    pal, dry = leaf("palm", PL + "plant_39.png", (0.95, 1.10, 0.52), 1.25, 0.45), leaf("dead", PL + "plant_39.png", (2.6, 1.7, 0.9), 1.0, 0.3)
    pb = bark("pbark", EZ + "bark/oak_color_1k.jpg", (0.85, 0.74, 0.6), (1, 0.6, 1))
    G = [palm("p%d" % k, h, k + 1, pal, pb, fronds=32, L=l, lean=q, drymat=dry) for k, (h, l, q) in enumerate([(9, 3.8, 0.35), (7.5, 3.6, 0.5), (11, 4.0, 0.22), (5, 3.3, 0.3)])]
    P = clumps(46, R0, R1, 0.9, 3, ((SEA, 0.75), (B_, 0.16)))
    grow(G, P, H, nearc, 0.8, 1.15, 0.15, 0.05)
    x = [(SEA + 0.62, 45), (SEA + 0.70, 47), (SEA - 0.72, 44)]
    scatter([G[1], G[0], G[2]], on(np.array([spot(*q) for q in x]), H, 0.15), [2.0, 4.0, 1.0], [1, 1, 1], nearc)
    br, gr = leaf("broad", PL + "plant_31.png", (0.55, 0.72, 0.38)), grasses(("36", (0.75, 0.9, 0.4), 1.5, 0.7), ("39", (0.8, 0.95, 0.5), 1.1, 0.9))
    U = gr + [broad("br%d" % k, k + 1, br, 10, L) for k, L in enumerate((1.3, 0.9))]
    P = ring(900, R0, R1, 12, lambda x, y, q: (near_ang(lam(x, y), SEA) > 0.8) & (fbm(x / 8, y / 8, 3, 7) + q * 0.1 > 0.5), 0.8)
    grow(U, P, H, nearc, 0.6, 1.3)
    inland = lambda x, y, q: (H(x, y) > 0.35) & (near_ang(lam(x, y), SEA) > 0.6)
    P = ring(2600, R1, 420, 15, inland, 0.65)
    grow(G, P, H, far, 0.8, 1.35, 0.2, 0.05)
    P = ring(9000, R1, 170, 16, inland, 0.65)
    grow(U, P, H, far, 0.9, 2.0)
    T = leafy_trees((0.34, 0.50, 0.20))
    P = ring(6000, 160, 2600, 17, lambda x, y, q: H(x, y) > 6, 0.6)
    grow([T[0], T[2], T[3]], P, H, far, 0.7, 1.2, 1.0, 0.05)
    sky_world(0.62, 0.07, 0.8)
    sun(0.62, (1, 0.93, 0.80), 3.3, 0.6)


def lava():
    """Black ash under a burning mountain, with rivers of fire running down to the plain."""
    PEAK = (0.18, 2900)

    def cone(X, Y):
        x, y = spot(*PEAK)
        dx, dy = X - x, Y - y
        q, a = np.hypot(dx, dy) / 2300, np.arctan2(dy, dx)
        return q, a, ridged(np.cos(a) * 5 + 3, np.sin(a) * 5 + q * 2.0, 7, 6)

    def flows(X, Y):
        """How near a spot is to the middle of a stream of lava (1 = in it)."""
        q, a, _ = cone(X, Y)
        out = np.zeros_like(X)
        for k, (b, w, end) in enumerate(((-1.75, 0.034, 1.06), (-1.32, 0.022, 0.9), (-2.1, 0.026, 0.80), (-1.52, 0.012, 1.15))):
            mid = b + 0.16 * np.sin(q * 7 + k * 2) * q + 0.07 * np.sin(q * 19 + k)
            out = np.maximum(out, np.clip(1 - near_ang(a, mid) / (w * (0.5 + 1.1 * q) / np.maximum(q, 0.12) * 0.55), 0, 1) * (1 - sm(end * 0.9, end, q)) * sm(0.055, 0.08, q))
        return out

    def H(X, Y):
        r = np.hypot(X, Y)
        z = sm(42, 150, r) * 9 * (ridged(X / 45, Y / 45, 6, 3) - 0.25) + sm(150, 1200, r) * 60 * ridged(X / 300, Y / 300, 7, 9) + sm(2000, 7000, r) * 700 * ridged(X / 2300 + 2, Y / 2300 + 8, 9, 4)
        q, a, rib = cone(X, Y)
        top = np.minimum(np.clip(1 - q, 0, 1), 0.925 + 0.02 * np.sin(a * 5))
        z = z * (1 - 0.8 * (q < 1) * (1 - q)) + 1650 * top**1.9 * (1 - 0.22 * (1 - rib) * sm(0.1, 0.3, q))
        return z - 16 * np.minimum(flows(X, Y) * 2, 1) * sm(300, 900, r)

    m = land_mat("land", "shingle", 2.4, (0.34, 0.30, 0.29), ((0.6, 0.6, 0.65), (1, 1, 1), (1.5, 1.35, 1.25)), (0.20, 0.175, 0.165), (), (0.55, 0.8), bump=0.8)
    lay(H, m)
    # the fire is a second skin, just above the ground where the lava runs
    a = np.linspace(-np.pi, np.pi, 1500, endpoint=False)
    q = np.linspace(0.055, 1.16, 1500)
    Q, A_ = np.meshgrid(q, np.linspace(-2.6, -0.9, 1700), indexing="ij")
    x, y = spot(*PEAK)
    X, Y = x + np.cos(A_) * Q * 2300, y + np.sin(A_) * Q * 2300
    F = flows(X, Y)
    v = np.stack([X, Y, H(X, Y) + 7], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(1499), np.arange(1699), indexing="ij")
    k = (i * 1700 + j)[(F[:-1, :-1] > 0.25)]
    fire = M("fire")
    g = fire.n("NewGeometry")
    n = fire.noise(0.02, g.outputs["Position"], 9, 0.7)
    e = fire.n("Emission")
    fire.set(e, "Color", fire.ramp(n, [(0.34, (0.10, 0.008, 0.002)), (0.46, (0.9, 0.10, 0.010)), (0.58, (1.0, 0.33, 0.04)), (0.72, (1.0, 0.62, 0.16))]))
    e.inputs["Strength"].default_value = 1.15
    obj("lava", mesh("lava", v, np.stack([k, k + 1700, k + 1701, k + 1], 1), None, (fire.surface(e),)), far)
    burnt = bark("char", EZ + "bark/oak_color_1k.jpg", (0.11, 0.095, 0.09))
    none = leaf("none", PL + "plant_38.png", (0.4, 0.35, 0.33))
    D = [tree("d%d" % k, f, none, burnt, h) for k, (f, h) in enumerate((("dead1", 9), ("dead2", 7.5), ("dead1", 6)))] + [stump("st%d" % k, k + 1, 4.5 + k, 0.24) for k in range(3)]
    P = clumps(34, R0, R1, 0.95, 6, ((A, 0.3),))
    grow(D, P, H, nearc, 0.7, 1.15, 0.15, 0.06)
    P = ring(1300, R1, 700, 7, lambda x, y, q: fbm(x / 60, y / 60, 3, 8) > 0.5, 0.65)
    grow(D, P, H, far, 0.7, 1.2, 0.2, 0.06)
    U = grasses(("38", (0.45, 0.4, 0.38), 1, 1.2), ("37", (0.42, 0.36, 0.32), 1, 0.7))
    P = ring(380, R0, R1, 12, patchy(9, 0.62, 5), 0.8)
    grow(U, P, H, nearc, 0.6, 1.2)
    sky_world(0.24, 0.035, 5.0)
    sun(0.24, (1, 0.50, 0.26), 2.6, 2.5)


def poppies():
    """Flat green country in early summer: poppies, rows of poplars, and windmills along the water."""

    def H(X, Y):
        r = np.hypot(X, Y)
        z = sm(42, 200, r) * 2.2 * (fbm(X / 90, Y / 90, 4, 3) - 0.42) + sm(1500, 7000, r) * 130 * fbm(X / 2100 + 3, Y / 2100, 5, 8)
        c = np.abs(Y * 0.985 + X * 0.17 - 118 - 6 * np.sin(X / 90))  # a canal crosses the view
        k = 1 - sm(7, 11, c)
        return z * (1 - k) - 2.2 * k + 1.1 * np.exp(-(((c - 15) / 3.5) ** 2)) * (r < 1500)

    lay(H, land_mat("land", "moss", 2.6, (0.60, 0.60, 0.30), ((0.6, 0.75, 0.45), (1, 1, 0.75), (1.25, 1.15, 0.65)), None, ((14, 40, (0.10, 0.13, 0.045)),)))
    hold.append(water("canal", (0.012, 0.020, 0.022), -0.9, 0.5, 0.05, 0.05))
    brick, thatch, wood, cloth = stonework("brick", (0.95, 0.52, 0.38)), plain("thatch", (0.20, 0.14, 0.085), 0.95), plain("wood", (0.55, 0.50, 0.42), 0.7), plain("cloth", (0.75, 0.68, 0.55), 0.95)
    for k, (a, d, t) in enumerate(((-0.30, 143, 0.35), (0.34, 175, 0.9), (0.62, 260, 0.1), (-0.62, 300, 0.6), (2.86, 150, 0.7), (-2.80, 330, 0.2))):
        x, y, z = at_height(H, a, d)
        obj("mill", windmill("mill%d" % k, (brick, thatch, wood, cloth), t), far, (x, y, z), (0, 0, np.arctan2(-x, y) * 0.8 + 0.35 * (-1) ** k))
    white, roof, dark = plain("white", (0.70, 0.66, 0.58), 0.9), plain("tiles", (0.36, 0.13, 0.075), 0.8), plain("dark", (0.05, 0.06, 0.05), 0.7)
    for k, (a, d, L) in enumerate(((-0.22, 160, 12), (0.42, 190, 15), (0.05, 330, 14), (0.10, 345, 10), (0.0, 360, 13), (2.70, 170, 14), (-2.62, 260, 12), (1.6, 300, 14))):
        obj("house", house("h%d" % k, L, 7, 3.2, 7.2, (white if k % 2 else brick, roof, dark)), far, at_height(H, a, d), (0, 0, k * 0.8))
    po = [spruce("pop%d" % k, h, k + 9, leaf("popl%d" % k, EZ + "leaves/ash_color.png", (0.42, 0.52, 0.22), 1.0, 0.45), bark("pb%d" % k, EZ + "bark/oak_color_1k.jpg"), 0.06, 0.11, 3.2, 0.8) for k, h in enumerate((19, 16))]
    rows = []
    for a, d, turn, n in ((-1.1, 260, 0.5, 22), (0.9, 420, -0.5, 26), (2.9, 330, 0.1, 30), (-2.3, 280, 1.0, 20), (1.7, 220, 1.4, 14)):
        x, y = spot(a, d)
        rows += [(x + np.cos(turn) * k * 9, y + np.sin(turn) * k * 9) for k in range(-n // 2, n // 2)]
    P = np.array(rows)
    grow(po, P[np.hypot(P[:, 0], P[:, 1]) > R1 * 1.6], H, far, 0.8, 1.1, 0.2, 0.02)
    red = plain("petal", (0.62, 0.022, 0.012), 0.7)

    def poppy(name, seed, n):
        """A handful of poppies on thin stalks."""
        g = np.random.default_rng(seed)
        p = Parts()
        for _ in range(n):
            x, y, h = g.normal(0, 0.45), g.normal(0, 0.45), g.uniform(0.35, 0.65)
            p.add(*line((x, y, 0), (x + 0.04, y, h), 0.006, sides=3), 1)
            t = np.linspace(0, 2 * np.pi, 7)[:-1]
            tilt = g.normal(0, 0.5, 2)
            v = [(x + 0.04, y, h)] + [(x + 0.04 + np.cos(b) * 0.07, y + np.sin(b) * 0.07, h + 0.035 + 0.05 * (np.cos(b) * tilt[0] + np.sin(b) * tilt[1])) for b in t]
            p.add(np.array(v), [[0, k + 1, (k + 1) % 6 + 1, 0] for k in range(6)], np.zeros((7, 2)), 0)
        return p.mesh(name, (red, plain("stalk", (0.10, 0.17, 0.05), 0.8)))

    F = [poppy("po%d" % k, k + 1, 16) for k in range(4)]
    U = grasses(("36", (0.72, 0.88, 0.36), 1.6, 0.7), ("36", (1.0, 0.98, 0.5), 1.5, 0.8), ("51", (0.6, 0.66, 0.4), 0.7, 0.4))
    dry = lambda x, y, q: H(x, y) > -0.2
    P = ring(4200, R0 * 0.96, R1, 12, dry, 0.8)
    grow(U, P, H, nearc, 0.6, 1.2)
    P = ring(1900, R0 * 0.96, R1, 13, lambda x, y, q: fbm(x / 11, y / 11, 3, 44) + q * 0.2 > 0.56, 0.8)
    grow(F, P, H, nearc, 0.9, 1.4)
    P = ring(18000, R1, 330, 14, dry, 0.65)
    grow(U, P, H, far, 0.9, 1.6)
    P = ring(9000, R1, 330, 15, lambda x, y, q: (H(x, y) > -0.2) & (fbm(x / 30, y / 30, 3, 45) + q * 0.2 > 0.58), 0.65)
    grow(F, P, H, far, 1.2, 2.2)
    T = leafy_trees((0.50, 0.58, 0.28))
    P = clumps(9, R0 * 1.12, R1, 1.45, 3, ((A, 0.55), (B_, 0.4)))
    grow([T[0], T[3], T[1]], P, H, nearc, 0.6, 0.85, 0.15, 0.03)
    P = ring(800, 200, 2600, 19, lambda x, y, q: (H(x, y) > -0.2) & (fbm(x / 200, y / 200, 3, 31) > 0.58), 0.6)
    grow(T, P, H, far, 0.7, 1.2, 0.3, 0.03)
    sky_world(0.55, 0.06, 1.0)
    sun(0.55, (1, 0.93, 0.80), 3.0, 0.8)


DRAW = dict(ice=ice, bamboo=bambooland, heath=heath, beach=beach, lava=lava, poppies=poppies)
