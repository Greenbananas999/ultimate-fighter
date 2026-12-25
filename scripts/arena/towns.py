import json, sys
from warm import *
from where import OUT

# The land round the four towns: python towns.py medieval near 8192 14
# (first run houses.mjs, which saves the game's own houses, so the painted ones match those that are really built).
TOWN, which, W, SP = sys.argv[-4], sys.argv[-3], int(sys.argv[-2]), int(sys.argv[-1])
GROWN = 1.45  # places with a town are this much bigger than usual, and painted from this much higher up
LK = SUN_U * 2 * np.pi - np.pi
ROCK = EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg"
# height of the sun, its colour and power, strength of the sky, dust in the air; the two ground pictures with their colours; half the width of the street
LOOK = {
    "medieval": (0.40, (1, 0.80, 0.56), 3.6, 0.06, 1.2, ("drygrass", 2.6, (0.62, 0.70, 0.40)), ("packed", 2.8, (0.50, 0.42, 0.32)), 3.6),
    "hamlet": (0.62, (1, 0.93, 0.80), 3.6, 0.06, 1.0, ("moss", 2.6, (0.50, 0.44, 0.34)), ("gravel", 2.8, (0.98, 0.82, 0.60)), 3.2),
    "ww2": (0.36, (1, 0.80, 0.62), 2.7, 0.09, 3.0, ("gravel", 2.6, (0.50, 0.44, 0.38)), ("cobbles", 2.4, (0.72, 0.70, 0.68)), 3.9),
    "iraq": (0.66, (1, 0.90, 0.74), 3.8, 0.07, 3.0, ("packed", 3.0, (0.96, 0.84, 0.66)), ("gravel", 2.8, (0.86, 0.72, 0.54)), 3.6),
}[TOWN]
HEIGHT = LOOK[0]
sc = reset()
far, near = coll("far"), coll("near")
r = np.random.default_rng(len(TOWN) * 7)


def H(X, Y):
    """Level where the town stands, then rolling land."""
    d = np.hypot(X, Y)
    if TOWN == "iraq":
        return sm(300, 2500, d) * 10 * (fbm(X / 700, Y / 700, 4, 3) - 0.5) + sm(6000, 16000, d) * 420 * eroded(X / 5200 + 1, Y / 5200 + 4, 9, 5) * sm(0.4, 0.6, fbm(X / 9000, Y / 9000, 2, 9))
    flat = 260 if TOWN == "ww2" else 95
    z = sm(flat, flat + 500, d) * 34 * (fbm(X / 420, Y / 420, 5, 3) - 0.42) + sm(600, 3200, d) * 210 * (fbm(X / 1700, Y / 1700, 6, 8) - 0.36)
    if TOWN == "medieval":  # the castle's hill
        q = np.hypot(X - CASTLE[0], Y - CASTLE[1])
        z = z + 46 * np.exp(-((q / 135) ** 2)) - 12 * np.exp(-((q / 330) ** 2))
    return z


spot = lambda a, d: (float(np.sin(a) * d), float(np.cos(a) * d))
CASTLE = spot(LK + 2.45, 560)
rise = lambda x, y: float(H(np.array([float(x)]), np.array([float(y)]))[0])


def laid(m, name, size, tint, turn=0.0):
    """A ground picture laid flat, `size` metres to a copy, twice over in soft patches so the repeat doesn't show."""
    g = m.n("NewGeometry")
    out = []
    for k, (t, s) in enumerate([(turn, 1), (turn + 1.57, 0.73)]):
        mp = m.n("Mapping")
        m.set(mp, "Vector", g.outputs["Position"])
        mp.inputs["Scale"].default_value = (s / size,) * 3
        mp.inputs["Rotation"].default_value = (0, 0, t)
        out.append(m.tex(OUT + name + ".webp", mp))
    return m.mix(1, m.mix(m.ramp(m.noise(0.05, g.outputs["Position"], 3), [(0.45, (0, 0, 0)), (0.55, (1, 1, 1))]), *out), (*tint, 1), "MULTIPLY")


def landmat():
    m = M("land")
    g = m.n("NewGeometry")
    s = m.n("SeparateXYZ")
    m.set(s, 0, g.outputs["Position"])
    P = g.outputs["Position"]
    around, street, half = LOOK[5], LOOK[6], LOOK[7]
    c = laid(m, *around)
    c = m.mix(1, c, m.ramp(m.noise(0.03, P, 6), [(0.35, (0.78, 0.78, 0.78)), (0.65, (1.18, 1.18, 1.18))]), "MULTIPLY")
    # fields beyond the houses, each its own colour, with dark hedges between them
    if TOWN in ("medieval", "hamlet", "ww2"):
        mp = m.n("Mapping")
        m.set(mp, "Vector", P)
        mp.inputs["Scale"].default_value = (0.0062, 0.0095, 0)
        mp.inputs["Rotation"].default_value = (0, 0, 0.35)
        v = m.n("TexVoronoi", distance="CHEBYCHEV")
        m.set(v, "Vector", mp)
        v.inputs["Scale"].default_value = 1
        v.inputs["Randomness"].default_value = 0.65
        pick = m.n("SeparateColor")
        m.set(pick, 0, v.outputs["Color"])
        tones = {
            "medieval": [(0.0, (0.17, 0.19, 0.055)), (0.3, (0.42, 0.33, 0.12)), (0.5, (0.12, 0.16, 0.045)), (0.72, (0.24, 0.17, 0.09)), (0.9, (0.30, 0.29, 0.09))],
            "hamlet": [(0.0, (0.52, 0.38, 0.13)), (0.28, (0.13, 0.19, 0.045)), (0.45, (0.60, 0.44, 0.17)), (0.68, (0.20, 0.23, 0.06)), (0.85, (0.33, 0.22, 0.11))],
            "ww2": [(0.0, (0.15, 0.14, 0.07)), (0.4, (0.20, 0.16, 0.10)), (0.7, (0.12, 0.13, 0.06))],
        }[TOWN]
        q = m.ramp(pick.outputs[0], tones)
        q.color_ramp.interpolation = "CONSTANT"
        # furrows, running a different way in every field
        rows = m.n("TexWave", bands_direction="DIAGONAL")
        m.set(rows, "Vector", P)
        rows.inputs["Scale"].default_value = 0.35
        rows.inputs["Distortion"].default_value = 1.2
        q = m.mix(1, q, m.ramp(m.math("ADD", m.math("MULTIPLY", rows.outputs["Fac"], 0.35), m.math("MULTIPLY", m.noise(0.4, P, 8, 0.65), 0.65)), [(0.25, (0.7, 0.7, 0.7)), (0.7, (1.25, 1.25, 1.25))]), "MULTIPLY")
        d = m.n("VectorMath", operation="LENGTH")
        m.set(d, 0, P)
        k = m.ramp(m.math("ADD", m.math("DIVIDE", d.outputs["Value"], 400), m.math("MULTIPLY", m.math("SUBTRACT", m.noise(0.05, P, 5), 0.5), 0.12)), [(0.2, (0, 0, 0)), (0.27, (1, 1, 1))])
        c = m.mix(k, c, q)
    # the street, and a road going on out of the town
    across = m.math("ADD", m.math("ABSOLUTE", s.outputs[1]), m.math("MULTIPLY", m.math("SUBTRACT", m.noise(0.35, P, 4), 0.5), 0.5 if TOWN == "ww2" else 1.8))
    c = m.mix(m.ramp(m.math("DIVIDE", across, half * 2), [(0.47, (1, 1, 1)), (0.53, (0, 0, 0))]), c, laid(m, *street))
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", c)
    d.inputs["Roughness"].default_value = 0.95
    d.inputs["Specular IOR Level"].default_value = 0.0
    b = m.n("Bump")
    m.set(b, "Height", m.math("ADD", m.n("RGBToBW", i={0: c}), m.math("MULTIPLY", m.noise(1.2, P, 6), 0.4)))
    b.inputs["Strength"].default_value = 0.45
    b.inputs["Distance"].default_value = 0.12
    m.set(d, "Normal", b)
    return m.surface(d)


def skin(pic):
    """A wall picture, coloured by the house it is on."""
    m = M("skin_" + pic)
    uv = m.n("TexCoord").outputs["UV"]
    vc = m.n("VertexColor", layer_name="tint")
    c = m.mix(1, m.tex(OUT + pic + ".webp", uv), vc.outputs[0], "MULTIPLY")
    c.use_clamp = False
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", c)
    d.inputs["Roughness"].default_value = 0.92
    d.inputs["Specular IOR Level"].default_value = 0.05
    n = m.n("NormalMap")
    n.inputs["Strength"].default_value = 1.0
    m.set(n, "Color", m.tex(OUT + pic + "-n.webp", uv, True))
    m.set(d, "Normal", n)
    return m.surface(d)


_skins = {}
skin_of = lambda pic: _skins.get(pic) or _skins.setdefault(pic, skin(pic))


def built():
    """The game's houses, one mesh each, and their sizes."""
    j = json.load(open(WORK + "houses/" + TOWN + ".json"))
    a = np.fromfile(WORK + "houses/" + TOWN + ".bin", np.float32).reshape(-1, 8)
    out = {}
    for name in dict.fromkeys(p["name"] for p in j["parts"]):
        parts = [p for p in j["parts"] if p["name"] == name]
        v = np.concatenate([a[p["at"] : p["at"] + p["corners"]] for p in parts])
        f = np.arange(len(v)).reshape(-1, 3)
        idx = np.concatenate([np.full(p["corners"] // 3, k) for k, p in enumerate(parts)])
        me = mesh(name, v[:, :3], f, v[:, 3:5], tuple(skin_of(p["pic"]) for p in parts), False, idx)
        at = me.color_attributes.new("tint", "FLOAT_COLOR", "CORNER")
        at.data.foreach_set("color", np.column_stack([v[:, 5:], np.ones(len(v))]).astype(np.float32).ravel())
        out[name] = me
    return [out[k] for k in out if k.startswith("house")], out["fence"], j["sizes"]


HOUSES, FENCE, SIZES = built()
taken = []  # x, y, radius


def house(k, x, y, turn, cl, scale=1.0):
    k %= len(HOUSES)
    obj("house", HOUSES[k], cl, (x, y, rise(x, y) - 0.05), (0, 0, turn), scale)
    if TOWN == "iraq" and abs(y) > 11 and math.sin(x * 12.9 + y * 78.2) > 0:  # some have another floor
        obj("house", HOUSES[k], cl, (x, y, rise(x, y) + 3.3 * scale), (0, 0, turn), (scale * 0.97, scale * 0.97, scale))
    taken.append((x, y, max(SIZES[k]) * 0.62 * scale))


clear = lambda x, y, room: all(math.hypot(x - a, y - b) > c + room for a, b, c in taken)


def rows(cl, x0, x1, seed):
    """The street goes on: houses down both sides of it."""
    g = np.random.default_rng(seed)
    for end in (-1, 1):
        for side in (-1, 1):
            x = x0 + g.uniform(0, 1.5)
            while x < x1:
                k = int(g.integers(len(HOUSES)))
                w, d = SIZES[k]
                # (the saved houses look to -Y)
                house(k, end * (x + w / 2), side * (4.6 + d / 2 + g.random() ** 2 * 1.5), 0 if side > 0 else np.pi, cl)
                x += w + g.uniform(2.6, 6 if TOWN in ("medieval", "hamlet") else 3.6)


def scattered(cl, n, r0, r1, seed, room=3.0, bent=0.35, scale=(0.95, 1.1)):
    """Houses off the street, mostly in line with it."""
    g = np.random.default_rng(seed)
    done = tries = 0
    while done < n and tries < n * 60:
        tries += 1
        a, d = g.random() * 6.283, math.sqrt(g.uniform(r0**2, r1**2))
        x, y = math.sin(a) * d, math.cos(a) * d
        k = int(g.integers(len(HOUSES)))
        if abs(y) < 12 or not clear(x, y, max(SIZES[k]) * 0.62 + room):
            continue
        house(k, x, y, (0 if y > 0 else np.pi) + int(g.integers(3) - 1) * (np.pi / 2) * (g.random() < 0.4) + g.normal(0, bent), cl, g.uniform(*scale))
        done += 1


def spun(name, profile, mat, n=28):
    """A round shape from (radius, height) pairs."""
    P = np.array(profile, float)
    a = np.linspace(0, 2 * np.pi, n + 1)
    v = np.stack([np.cos(a)[:, None] * P[None, :, 0], np.sin(a)[:, None] * P[None, :, 0], np.broadcast_to(P[None, :, 1], (n + 1, len(P)))], -1).reshape(-1, 3)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
    uv = np.stack(np.broadcast_arrays((a * P[:, 0].max())[:, None], s[None]), -1).reshape(-1, 2) / 2.2
    i, j = [q.ravel() for q in np.meshgrid(np.arange(n), np.arange(len(P) - 1), indexing="ij")]
    k = len(P)
    return mesh(name, v, np.stack([i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1], 1), uv, (mat,), False)


def white(me):
    """Shapes made here have no colours of their own."""
    at = me.color_attributes.new("tint", "FLOAT_COLOR", "CORNER")
    at.data.foreach_set("color", np.ones(len(me.loops) * 4, np.float32))
    return me


def gable(w, d, h, up, mat):
    """The roof over a hall: ridge along the depth, hanging over a little."""
    x, y, o = w / 2 + 0.4, d / 2 + 0.3, 0.4 * up / (w / 2)
    v = [(-x, -y, h - o), (0, -y, h + up), (0, y, h + up), (-x, y, h - o), (x, -y, h - o), (x, y, h - o)]
    L = math.hypot(x, up + o)
    uv = [(0, 0), (0, L), (d, L), (d, 0), (d, 0), (0, 0)]
    return mesh("gable", v, [[0, 3, 2, 1], [4, 1, 2, 5]], np.array(uv, float) / 2.4, (mat,), False)


def church(cl, x, y, turn, tall=17, spire=11, ruin=0.0):
    """A stone church: nave, tower, tall windows with round heads."""
    st, ti, dk = skin_of("masonry"), skin_of("tiles"), plain("dark", (0.015, 0.014, 0.013), 0.4)
    z = rise(x, y) - 0.2
    c, s = math.cos(turn), math.sin(turn)
    put = lambda me, a=0, b=0, h=0, t=0: obj("church", white(me), cl, (x + a * c - b * s, y + a * s + b * c, z + h), (0, 0, turn + t))
    if ruin:
        for nm, path, h, br, sd in [("tower", [(-3.2, -15), (3.2, -15), (3.2, -8.6), (-3.2, -8.6)], tall, 0.35, 3), ("nave", [(-5, -8.6), (-5, 12), (0, 14.5), (5, 12), (5, -8.6)], 8.5, 0.6, 8)]:
            me = wall(nm, path, h, 0.9, st, sd, br, False, nm == "tower", 0.25)
            uv = me.uv_layers[0].data
            q = np.zeros(len(uv) * 2, np.float32)
            uv.foreach_get("uv", q)
            uv.foreach_set("uv", q / 2.2)
            put(me)
    else:
        put(box("tower", 6.4, 6.4, tall, st, 1 / 2.2), 0, -11.8)
        put(box("nave", 10, 21, 7.5, st, 1 / 2.2), 0, 2)
        put(gable(10, 21, 7.5, 6.2, ti), 0, 2)
        e = [(-5, 12.5, 7.5), (5, 12.5, 7.5), (0, 12.5, 13.6)]
        put(mesh("end", e, [[0, 1, 2]], [(p[0] / 2.2, p[2] / 2.2) for p in e], (st,), False))
        if spire:
            put(spun("spire", [(4.9, tall - 0.2), (4.2, tall + 0.6), (0.05, tall + spire)], ti, 4), 0, -11.8, 0, np.pi / 4)
    arch = lambda w, h: mesh("arch", [(-w, 0, 0), (w, 0, 0)] + [(math.cos(t) * w, 0, h + math.sin(t) * w) for t in np.linspace(0, np.pi, 9)], [[0, 1, 2 + k, 3 + k] if k == 4 else [0, 1, 2 + k, 3 + k] for k in range(8)], None, (dk,), False)
    for k in range(4):
        for side in (-1, 1):
            put(arch(0.55, 3.0), side * (5.03 if not ruin else 5.5), -4.5 + k * 4.6, 2.2, np.pi / 2)
    for side, (a, b, t) in enumerate([(0, -15.05, 0), (3.23, -11.8, np.pi / 2), (-3.23, -11.8, np.pi / 2), (0, -8.55, 0)]):
        put(arch(0.75, 1.9), a * (1.15 if ruin else 1), b, tall - 5, t)
        if side == 0:
            put(arch(1.1, 2.4), a, b - 0.02, 0.2, t)


def mosque(cl, x, y, turn):
    st, tl = plain("pale", (0.62, 0.52, 0.38), 0.9, ROCK, 0.3, 0.5, 0.1), plain("tile", (0.10, 0.30, 0.31), 0.45, ROCK, 0.6, 0.5, 0.05)
    z = rise(x, y) - 0.1
    c, s = math.cos(turn), math.sin(turn)
    put = lambda me, a=0, b=0, h=0: obj("mosque", white(me), cl, (x + a * c - b * s, y + a * s + b * c, z + h), (0, 0, turn))
    put(box("hall", 22, 20, 7.5, st))
    put(box("cap", 22.8, 20.8, 0.6, st), 0, 0, 7.5)
    put(spun("drum", [(6.2, 8), (6.2, 10.6), (6.5, 10.7), (6.5, 11), (6.1, 11.1)], st, 40))
    dome = [(6.1 * math.cos(t) ** 0.9, 11 + 7.4 * math.sin(t)) for t in np.linspace(0, 1.5, 14)] + [(0.18, 18.5), (0.3, 19.2), (0.05, 20.6)]
    me = spun("dome", dome, tl, 40)
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), bool))
    put(me)
    put(spun("minaret", [(2, 0), (2, 6), (1.45, 6.6), (1.35, 20), (2.3, 21.2), (2.3, 22.3), (1.1, 22.3), (1.05, 26.5), (1.5, 27), (1.5, 27.4), (0.95, 27.5)], st, 24), 14, -7)
    put(spun("top", [(1.0, 27.5), (1.15, 28.3), (0.75, 29.6), (0.1, 30.6), (0.04, 32)], tl, 24), 14, -7)


def pole(cl, x, y, h=7.5):
    wd = plain("polewood", (0.16, 0.12, 0.09), 0.9)
    z = rise(x, y)
    obj("pole", white(spun("pole", [(0.13, 0), (0.09, h), (0, h)], wd, 8)), cl, (x, y, z))
    obj("arm", white(box("arm", 0.1, 1.7, 0.1, wd)), cl, (x, y, z + h - 0.6))


def wires(cl, xs, y, h=7.5):
    """Lines sagging from pole to pole along the street."""
    wd = plain("wire", (0.03, 0.03, 0.03), 0.6)
    for x in xs:
        pole(cl, x, y, h)
    for a, b in zip(xs[:-1], xs[1:]):
        t = np.linspace(0, 1, 12)
        for o in (-0.75, 0.75):
            P = np.stack([a + (b - a) * t, np.full(12, y + o), rise(a, y) + (rise(b, y) - rise(a, y)) * t + h - 0.5 - 0.9 * 4 * t * (1 - t) * (b - a) / 24], 1)
            v, f, uv = tube(P, np.full(12, 0.018), 4)
            obj("wire", mesh("wire", v, f, uv, (wd,)), cl)


# --- what grows here
obark = bark("obark", EZ + "bark/oak_color_1k.jpg", (0.40, 0.36, 0.30))
green = {
    "medieval": lambda: [leaf("o", EZ + "leaves/oak_color.png", (0.52, 0.62, 0.26), 1.0, 0.4), leaf("a", EZ + "leaves/ash_color.png", (0.62, 0.70, 0.30), 1.0, 0.4)],
    "hamlet": lambda: [leaf("o", EZ + "leaves/oak_color.png", (0.46, 0.60, 0.24), 1.0, 0.4), leaf("a", EZ + "leaves/ash_color.png", (0.52, 0.66, 0.28), 1.0, 0.4)],
    "ww2": lambda: [leaf("o", EZ + "leaves/oak_color.png", (0.40, 0.36, 0.22), 1.0, 0.35), leaf("a", EZ + "leaves/ash_color.png", (0.46, 0.42, 0.26), 1.0, 0.35)],
    "iraq": lambda: [leaf("o", EZ + "leaves/ash_color.png", (0.50, 0.55, 0.30), 1.0, 0.35), leaf("a", EZ + "leaves/ash_color.png", (0.58, 0.58, 0.36), 1.0, 0.35)],
}[TOWN]()
TREES = [tree("t1", "oak1", green[0], obark, 11), tree("t2", "ash1", green[1], obark, 13), tree("t3", "oak1", green[0], obark, 8)]
BUSHES = [tree("b1", "bush1", green[0], obark, 1.9), tree("b2", "bush2", green[1], obark, 2.4)]
if TOWN == "ww2":
    dead = [tree("d%d" % k, f, leaf("none%d" % k, PL + "plant_38.png", (0.4, 0.35, 0.3), 1, 0.2), obark, h) for k, (f, h) in enumerate([("oak1", 9), ("ash1", 11)])]
    for me in dead:  # no leaves left on these
        me.materials[1] = plain("gone", (0, 0, 0))
        import bmesh

        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == 1], context="FACES")
        bm.to_mesh(me)
        bm.free()
    TREES = [TREES[2], *dead]
POPLAR = [tree("p%d" % k, "aspen%d" % (k + 1), green[1], obark, 15) for k in range(2)] if TOWN == "hamlet" else []
grass = leaf("grass", PL + "plant_36.png", {"medieval": (0.55, 0.62, 0.26), "hamlet": (0.55, 0.62, 0.26), "ww2": (0.62, 0.58, 0.38), "iraq": (0.80, 0.72, 0.42)}[TOWN], 1.5, 0.4)
straw = leaf("straw", PL + "plant_37.png", (0.95, 0.82, 0.50), 1.2, 0.4)
TUFTS = [tuft("g1", 3, grass, 12, 0.6, 0.4, aspect=0.75), tuft("g2", 5, straw, 10, 0.7, 0.35, aspect=0.6), tuft("g3", 8, grass, 14, 0.38, 0.5, aspect=0.9)]
PALMS = []
if TOWN == "iraq":
    pal, dry = leaf("palm", PL + "plant_39.png", (0.70, 0.82, 0.48), 1.1, 0.4), leaf("dead", PL + "plant_39.png", (2.4, 1.7, 1.0), 1.0, 0.3)
    pb = bark("pbark", EN + "bark_brown_02_2k_jpg/bark_brown_02_diff_2k.jpg", (0.9, 0.75, 0.6), (1, 0.6, 1))
    PALMS = [palm("p%d" % k, h, k + 1, pal, pb, fronds=34, L=l, lean=q, drymat=dry) for k, (h, l, q) in enumerate([(9, 3.4, 0.08), (7, 3.2, 0.12), (11, 3.6, 0.06)])]


def grow(kinds, n, r0, r1, seed, cl, size=(0.8, 1.15), room=1.5, lane=9.0, where=None, sink=0.1, power=0.5):
    ok = lambda x, y, q: (np.abs(y) > lane) & (np.ones(len(x), bool) if where is None else where(x, y, q)) & np.array([clear(a, b, room) for a, b in zip(x, y)], bool)
    P = ring(n, r0, r1, seed, ok, power)
    scatter(kinds, on(P, H, sink), r.random(len(P)) * 6.28, r.uniform(*size, len(P)), cl, 0.03)
    return P


def hedge(cl, path, seed):
    """Bushes grown together in a line."""
    P = np.array(path, float)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
    t = np.arange(0, s[-1], 1.0)
    q = np.stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])], 1) + np.random.default_rng(seed).normal(0, 0.18, (len(t), 2))
    scatter(BUSHES, on(q, H, 0.25), r.random(len(q)) * 6.28, r.uniform(0.75, 1.05, len(q)), cl, 0.05)


def fences(cl, n, r0, r1, seed):
    g = np.random.default_rng(seed)
    for _ in range(n):
        a, d = g.random() * 6.283, g.uniform(r0, r1)
        x, y, t = math.sin(a) * d, math.cos(a) * d, int(g.integers(2)) * np.pi / 2
        for k in range(int(g.integers(2, 4))):
            u, v = x + math.cos(t) * 8 * k, y + math.sin(t) * 8 * k
            if abs(v) > 14 and math.hypot(u, v) > r0 - 2 and clear(u, v, 2.0):
                obj("fence", FENCE, cl, (u, v, rise(u, v) - 0.05), (0, 0, t))


land = polar("land", H, landmat(), 3, 30000, 2600, 820)

if which == "near":
    rows(near, 42, 74, 5)
    if TOWN == "medieval":
        scattered(near, 11, 46, 72, 3, 8)
        grow(TREES, 46, 43, 74, 4, near, (0.7, 1.1), 2.5, 13)
        fences(near, 9, 42, 60, 6)
        for k, (a, b) in enumerate([((-34, 26), (-8, 38)), ((6, 40), (30, 30)), ((-30, -28), (-4, -41)), ((8, -40), (34, -24))]):
            hedge(near, [a, b], k)
    elif TOWN == "hamlet":
        scattered(near, 9, 46, 74, 3, 9)
        grow(TREES, 34, 43, 74, 4, near, (0.65, 1.05), 2.5, 13)
        fences(near, 12, 42, 62, 6)
        for k in range(9):
            x = -62 + k * 6.2
            scatter([POPLAR[k % 2]], on(np.array([[x, 58.0 + k * 0.4]]), H), [k], [0.9 + 0.2 * (k * 0.37 % 1)], near, 0.02)
        for k, (a, b) in enumerate([((4, 41), (34, 30)), ((-36, -24), (-6, -40)), ((12, -41), (36, -26))]):
            hedge(near, [a, b], k)
    elif TOWN == "ww2":
        scattered(near, 34, 43, 76, 3, 1.2, 0.1)
        grow(TREES, 16, 42, 74, 4, near, (0.7, 1.1), 1.0, 12)
        fences(near, 10, 41, 60, 6)
        wires(near, [40, 58, 76], 5.4)
        wires(near, [-76, -58, -40], 5.4)
    else:
        scattered(near, 42, 43, 76, 3, 1.6, 0.06)
        grow(PALMS, 30, 42, 76, 4, near, (0.75, 1.15), 1.2, 9)
        fences(near, 16, 41, 62, 6)
        wires(near, [40, 58, 76], 5.4)
        wires(near, [-76, -58, -40], 5.4)
    grow(TUFTS, 2600 if TOWN in ("medieval", "hamlet") else 700, 38, 62, 9, near, (0.6, 1.3), -1.0, 5.2, None, 0.04)
    if TOWN in ("medieval", "hamlet"):
        grow(BUSHES, 60, 40, 66, 10, near, (0.4, 0.9), 0.4, 12)
else:
    if TOWN in ("medieval", "hamlet"):
        x, y = spot(LK + (-0.95 if TOWN == "medieval" else 2.75), 112)
        church(far, x, y, 0.6 if TOWN == "medieval" else -0.8, 17, 12 if TOWN == "medieval" else 8)
        taken.append((x, y, 17))
        rows(far, 78, 128, 15)
        scattered(far, 16 if TOWN == "medieval" else 14, 84, 170, 13, 9)
        scattered(far, 14, 400, 1200, 14, 25)
        # woods: solid clumps on the hills, single trees and hedgerows in the fields
        grow(TREES, 420, 80, 420, 21, far, (0.7, 1.2), 3, 12, lambda x, y, q: fbm(x / 60, y / 60, 3, 51) + q * 0.25 > 0.66)
        grow(TREES, 8500, 260, 3600, 22, far, (0.8, 1.35), 6, 10, lambda x, y, q: (fbm(x / 420, y / 420, 4, 52) > 0.53) & (np.hypot(x - CASTLE[0], y - CASTLE[1]) > 70))
        g = np.random.default_rng(8)
        for k in range(46):
            a, d = g.random() * 6.283, g.uniform(95, 520)
            x, y, t, n = *spot(a, d), 0.35 + int(g.integers(2)) * np.pi / 2, int(g.uniform(20, 70))
            P = np.array([[x + math.cos(t) * i * 2.1, y + math.sin(t) * i * 2.1] for i in range(n)])
            P = P[(np.abs(P[:, 1]) > 12) & np.array([clear(*p, 2) for p in P])]
            if len(P):
                scatter(BUSHES + ([TREES[2]] if k % 3 == 0 else []), on(P + g.normal(0, 0.3, P.shape), H, 0.2), g.random(len(P)) * 6.28, g.uniform(0.8, 1.5, len(P)), far, 0.05)
        if TOWN == "medieval":
            castle(far, (*CASTLE, rise(*CASTLE)), 0.7, 1.25, stonework("keepstone", (1.35, 1.22, 1.02)), 1, 3.0)
        else:
            for row, (a, d, n) in enumerate([(LK + 1.5, 190, 26), (LK - 2.0, 260, 30)]):
                x, y = spot(a, d)
                t = a + np.pi / 2 + 0.3
                P = np.array([[x + math.sin(t) * (i - n / 2) * 7, y + math.cos(t) * (i - n / 2) * 7] for i in range(n)])
                scatter(POPLAR, on(P, H), r.random(n) * 6.28, r.uniform(0.95, 1.3, n), far, 0.02)
    elif TOWN == "ww2":
        x, y = spot(LK - 1.05, 104)
        church(far, x, y, 0.35, 24, 0, 1.0)
        taken.append((x, y, 17))
        rows(far, 78, 190, 15)
        scattered(far, 230, 80, 330, 13, 1.0, 0.12)
        grow(TREES, 160, 80, 330, 21, far, (0.7, 1.3), 1, 10)
        grow([TREES[0]], 2600, 420, 3200, 22, far, (1.0, 1.7), 6, 10, lambda x, y, q: fbm(x / 420, y / 420, 4, 52) > 0.5)
    else:
        for k, (a, d, t) in enumerate([(LK - 2.35, 125, 0.4), (LK + 0.7, 420, 1.1)]):
            x, y = spot(a, d)
            mosque(far, x, y, t)
            taken.append((x, y, 19))
        rows(far, 78, 220, 15)
        scattered(far, 330, 80, 420, 13, 1.2, 0.06, (0.95, 1.35))
        scattered(far, 160, 420, 900, 14, 2, 0.06, (1.0, 1.9))
        grow(PALMS, 420, 80, 900, 21, far, (0.8, 1.3), 1, 8)
    grow(TUFTS, 9000 if TOWN in ("medieval", "hamlet") else 2500, 62, 190, 25, far, (0.8, 1.7), 0, 5.4, None, 0.04)

sky_world(HEIGHT, LOOK[3], LOOK[4])
sun(HEIGHT, LOOK[1], LOOK[2], 0.8)
print(TOWN, which, len(sc.objects), "things", flush=True)
paint(TOWN, W, SP, which, [land], eye=1.6 * GROWN)
