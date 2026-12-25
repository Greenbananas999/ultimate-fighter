"""A broken castle: round towers and walls with crumbled tops."""

from land import *


def stonework(name, tint=(1, 1, 1), snow=False, moss=0.0):
    m = M(name)
    tc = m.n("TexCoord")
    b = m.n("TexBrick")
    m.set(b, "Vector", tc.outputs["UV"])
    b.inputs["Scale"].default_value = 1.0
    b.inputs["Brick Width"].default_value = 0.85
    b.inputs["Row Height"].default_value = 0.42
    b.inputs["Mortar Size"].default_value = 0.022
    b.inputs["Color1"].default_value = (0.62, 0.6, 0.57, 1)
    b.inputs["Color2"].default_value = (0.42, 0.41, 0.4, 1)
    b.inputs["Mortar"].default_value = (0.16, 0.15, 0.14, 1)
    g = m.n("NewGeometry")
    mp = m.n("Mapping")
    m.set(mp, "Vector", g.outputs["Position"])
    mp.inputs["Scale"].default_value = (0.3, 0.3, 0.3)
    t = m.tex(EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", mp, proj=0.3)
    c = m.mix(1, m.mix(1, b, t, "MULTIPLY"), (1.9 * tint[0], 1.9 * tint[1], 1.9 * tint[2], 1), "MULTIPLY")
    c = m.mix(1, c, m.ramp(m.noise(0.22, g.outputs["Position"], 6), [(0.35, (0.5, 0.5, 0.5)), (0.65, (1.1, 1.1, 1.1))]), "MULTIPLY")
    if moss:
        c = m.mix(m.math("MULTIPLY", m.ramp(m.noise(0.5, g.outputs["Position"], 7), [(0.5, (0, 0, 0)), (0.62, (1, 1, 1))]), moss), c, (0.05, 0.075, 0.02, 1))
    if snow:
        nz = m.n("SeparateXYZ")
        m.set(nz, 0, g.outputs["Normal"])
        c = m.mix(
            m.ramp(m.math("ADD", nz.outputs[2], m.math("MULTIPLY", m.noise(1.3, g.outputs["Position"], 5), 0.35)), [(0.62, (0, 0, 0)), (0.75, (1, 1, 1))]),
            c,
            (0.85, 0.89, 0.95, 1),
        )
        c = m.mix(m.ramp(m.noise(0.8, g.outputs["Position"], 7), [(0.58, (0, 0, 0)), (0.7, (0.55, 0.55, 0.55))]), c, (0.85, 0.89, 0.95, 1))
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", c)
    d.inputs["Roughness"].default_value = 0.92
    d.inputs["Specular IOR Level"].default_value = 0.1
    bp = m.n("Bump")
    m.set(bp, "Height", m.math("ADD", m.math("MULTIPLY", b.outputs["Fac"], -1), m.n("RGBToBW", i={0: t})))
    bp.inputs["Strength"].default_value = 0.6
    bp.inputs["Distance"].default_value = 0.12
    m.set(d, "Normal", bp)
    return m.surface(d)


def wall(name, path, h, thick, mat, seed, breakup=0.5, crenel=True, closed=False, step=0.35, taper=0.0):
    """A wall standing on a path [(x,y)...]; its top is notched with battlements and broken away in places."""
    P = np.array(path, float)
    if closed:
        P = np.vstack([P, P[:1]])
    seg = np.hypot(*np.diff(P, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = int(s[-1] / step)
    t = np.linspace(0, s[-1], n + 1)
    X = np.interp(t, s, P[:, 0])
    Y = np.interp(t, s, P[:, 1])
    T = np.stack([np.gradient(X), np.gradient(Y)], 1)
    if closed:
        T[0] = T[-1] = T[0] + T[-1]
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.stack([T[:, 1], -T[:, 0]], 1)
    top = np.full(n + 1, h)
    if crenel:
        top = top + np.where((t % 2.6) < 1.45, 1.0, 0.0)
    br = fbm(t / 7 + seed * 3.1, np.full_like(t, seed * 1.7), 5, seed)
    br = (br - br.min()) / (br.max() - br.min() + 1e-9)
    if closed:
        br = br * (1 - sm(0.85, 1, t / s[-1])) + br[0] * sm(0.85, 1, t / s[-1])
    cut = np.clip((br - (1 - breakup)) / breakup, 0, 1) ** 0.7
    jag = fbm(t / 0.9, np.full_like(t, seed + 9.0), 4, seed + 4)
    top = np.maximum(0.3, np.where(cut > 0, np.minimum(top, h * (1 - cut * 0.95) + jag * 1.2), top))
    rows = 10
    V = []
    F = []
    U = []
    for side in (1, -1):
        o = len(V) * (n + 1)
    v = []
    uv = []
    for side in (1, -1):
        for i in range(rows + 1):
            q = i / rows
            z = top * q
            w = thick / 2 + taper * (1 - q)
            v.append(np.column_stack([X + N[:, 0] * side * w, Y + N[:, 1] * side * w, z]))
            uv.append(np.column_stack([t, z]))
    v = np.concatenate(v)
    uv = np.concatenate(uv)
    m_ = n + 1
    f = []
    for sidx in (0, 1):
        for i in range(rows):
            a = (sidx * (rows + 1) + i) * m_ + np.arange(n)
            q = np.stack([a, a + 1, a + 1 + m_, a + m_], 1)
            f.append(q if sidx else q[:, ::-1])
    a = rows * m_ + np.arange(n)
    b = (2 * rows + 1) * m_ + np.arange(n)
    f.append(np.stack([a, b, b + 1, a + 1], 1)[:, ::-1])
    if not closed:
        for k in (0, n):
            for i in range(rows):
                p = i * m_ + k
                q = (rows + 1 + i) * m_ + k
                f.append(np.array([[p, q, q + m_, p + m_]]))
    return mesh(name, v, np.concatenate(f), uv, (mat,), False)


def circle(x, y, r, n=40):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.stack([x + np.cos(a) * r, y + np.sin(a) * r], 1)


def castle(cl, at, turn, scale, mat, seed=1, sink=3.0):
    """Keep, corner towers and the walls between them."""
    parts = [
        wall("keep", circle(0, 0, 5.5), 21, 1.6, mat, seed, 0.42, taper=0.5),
        wall("t1", circle(-24, -9, 3.8), 14, 1.3, mat, seed + 1, 0.5, taper=0.4),
        wall("t2", circle(22, -11, 3.8), 15, 1.3, mat, seed + 2, 0.75, taper=0.4),
        wall("t3", circle(17, 15, 3.4), 12, 1.2, mat, seed + 3, 0.4, taper=0.4),
        wall("w1", [(-21, -10), (-8, -13), (8, -14), (19, -12)], 8.5, 1.5, mat, seed + 4, 0.6),
        wall("w2", [(22, -8), (20, 3), (18, 12)], 8.5, 1.5, mat, seed + 5, 0.4),
        wall("w3", [(14, 16), (0, 17), (-14, 10), (-23, -6)], 8, 1.5, mat, seed + 6, 0.5),
        wall("hall", [(-14, -6), (-14, 5), (-5, 5)], 10, 1.1, mat, seed + 7, 0.7, False),
    ]
    for p in parts:
        obj("ruin", p, cl, (at[0], at[1], at[2] - sink), (0, 0, turn), scale)
