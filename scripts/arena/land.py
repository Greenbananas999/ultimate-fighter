"""Mountains, valleys and coasts as height fields on a grid that is fine nearby and coarse far away."""

from flora import *


def _hash(ix, iy, seed):
    h = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 69069) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFFFF) / 0xFFFFFF


def vnoise(x, y, seed=0):
    """Value noise and its slopes."""
    ix = np.floor(x)
    iy = np.floor(y)
    u = x - ix
    v = y - iy
    du = 30 * u * u * (u * (u - 2) + 1)
    dv = 30 * v * v * (v * (v - 2) + 1)
    u = u * u * u * (u * (u * 6 - 15) + 10)
    v = v * v * v * (v * (v * 6 - 15) + 10)
    a = _hash(ix, iy, seed)
    b = _hash(ix + 1, iy, seed)
    c = _hash(ix, iy + 1, seed)
    d = _hash(ix + 1, iy + 1, seed)
    k1 = b - a
    k2 = c - a
    k4 = a - b - c + d
    return a + k1 * u + k2 * v + k4 * u * v, du * (k1 + k4 * v), dv * (k2 + k4 * u)


def eroded(x, y, oct=10, seed=0):
    """Hills whose slopes look worn by water: small bumps fade where the ground is already steep."""
    a = np.zeros_like(x)
    b = 1.0
    dx = np.zeros_like(x)
    dy = np.zeros_like(x)
    px, py = x.copy(), y.copy()
    for k in range(oct):
        n, gx, gy = vnoise(px, py, seed + k)
        dx += gx
        dy += gy
        a += b * n / (1 + dx * dx + dy * dy)
        b *= 0.5
        px, py = 1.6 * px - 1.2 * py, 1.2 * px + 1.6 * py
    return a


def ridged(x, y, oct=9, seed=0, gain=0.5):
    a = np.zeros_like(x)
    b = 0.5
    w = np.ones_like(x)
    px, py = x.copy(), y.copy()
    for k in range(oct):
        n, _, _ = vnoise(px, py, seed + k)
        n = 1 - np.abs(2 * n - 1)
        n = n * n * w
        w = np.clip(n * 2, 0, 1)
        a += n * b
        b *= gain
        px, py = 1.6 * px - 1.2 * py + 3.1, 1.2 * px + 1.6 * py + 1.7
    return a


def fbm(x, y, oct=5, seed=0):
    a = np.zeros_like(x)
    b = 0.5
    for k in range(oct):
        a += b * vnoise(x, y, seed + k)[0]
        b *= 0.5
        x, y = 1.6 * x - 1.2 * y, 1.2 * x + 1.6 * y
    return a


def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lam(X, Y):
    return np.arctan2(X, Y)  # angle across the panorama: 0 = straight ahead (+Y), + = to the right


def near_ang(l, c):
    return np.abs((l - c + np.pi) % (2 * np.pi) - np.pi)


def polar(name, height, mat, r0, r1, na=2600, nr=700):
    a = np.linspace(0, 2 * np.pi, na, endpoint=False)
    r = r0 * (r1 / r0) ** np.linspace(0, 1, nr)
    R, A = np.meshgrid(r, a, indexing="ij")
    X = np.cos(A) * R
    Y = np.sin(A) * R
    Z = height(X, Y)
    v = np.stack([X, Y, Z], -1).reshape(-1, 3)
    i, j = np.meshgrid(np.arange(nr - 1), np.arange(na), indexing="ij")
    j2 = (j + 1) % na
    f = np.stack([i * na + j, (i + 1) * na + j, (i + 1) * na + j2, i * na + j2], -1).reshape(-1, 4)
    return obj(name, mesh(name, v, f, None, (mat,)))


def rock_snow(
    name, snowline=500, snowmix=260, rock=(0.55, 0.55, 0.58), snow=(0.86, 0.9, 0.97), grass=(0.05, 0.07, 0.03), grassline=350, texscale=0.006, steep=(0.55, 0.75)
):
    m = M(name)
    g = m.n("NewGeometry")
    s = m.n("SeparateXYZ")
    m.set(s, 0, g.outputs["Position"])
    nz = m.n("SeparateXYZ")
    m.set(nz, 0, g.outputs["Normal"])
    mp = m.n("Mapping")
    m.set(mp, "Vector", g.outputs["Position"])
    mp.inputs["Scale"].default_value = (texscale,) * 3
    t = m.tex(EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", mp, proj=0.3)
    bw = m.n("RGBToBW")
    m.set(bw, 0, t)
    mp2 = m.n("Mapping")
    m.set(mp2, "Vector", g.outputs["Position"])
    mp2.inputs["Scale"].default_value = (texscale * 7,) * 3
    t2 = m.n("RGBToBW")
    m.set(t2, 0, m.tex(EN + "rock_05_2k_jpg/rock_05_diff_2k.jpg", mp2, proj=0.3))
    val = m.math("ADD", m.math("MULTIPLY", bw, 1.8), m.math("MULTIPLY", t2, 1.2))
    rk = m.mix(1, (*rock, 1), m.ramp(m.math("MULTIPLY", val, 0.55), [(0, (0.12, 0.12, 0.12)), (1, (1, 1, 1))]), "MULTIPLY")
    mp3 = m.n("Mapping")
    m.set(mp3, "Vector", g.outputs["Position"])
    mp3.inputs["Scale"].default_value = (0.0045, 0.0045, 0.013)
    st = m.noise(1.0, mp3, 12, 0.68)
    rk = m.mix(1, rk, m.ramp(st, [(0.36, (0.32, 0.32, 0.34)), (0.50, (0.95, 0.95, 0.95)), (0.64, (1.9, 1.85, 1.8))]), "MULTIPLY")
    val = m.math("ADD", val, m.math("MULTIPLY", st, 2.2))
    n = m.noise(0.004, g.outputs["Position"], 8, 0.6)
    gl = m.math("SUBTRACT", grassline, s.outputs[2])
    gk = m.math("MULTIPLY", m.math("ADD", m.math("DIVIDE", gl, grassline * 0.5), m.math("MULTIPLY", m.math("SUBTRACT", n, 0.5), 1.5)), 1, clamp=True)
    gk = m.math("MULTIPLY", gk, m.ramp(nz.outputs[2], [(0.45, (0, 0, 0)), (0.7, (1, 1, 1))]))
    base = m.mix(gk, rk, (*grass, 1))
    sk = m.math(
        "MULTIPLY",
        m.math("ADD", m.math("DIVIDE", m.math("SUBTRACT", s.outputs[2], snowline), snowmix), m.math("MULTIPLY", m.math("SUBTRACT", n, 0.5), 2.5)),
        1,
        clamp=True,
    )
    sk = m.math(
        "MULTIPLY", sk, m.ramp(m.math("ADD", nz.outputs[2], m.math("MULTIPLY", m.math("SUBTRACT", t2, 0.3), 0.35)), [(steep[0], (0, 0, 0)), (steep[1], (1, 1, 1))])
    )
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", m.mix(sk, base, (*snow, 1)))
    d.inputs["Roughness"].default_value = 0.9
    d.inputs["Specular IOR Level"].default_value = 0.0
    b = m.n("Bump")
    m.set(b, "Height", val)
    b.inputs["Strength"].default_value = 0.6
    b.inputs["Distance"].default_value = 0.09 / texscale
    m.set(d, "Normal", b)
    return m.surface(d)


def ground(name, path, scale, tint=(1, 1, 1)):
    m = M(name)
    g = m.n("NewGeometry")
    mp = m.n("Mapping")
    m.set(mp, "Vector", g.outputs["Position"])
    mp.inputs["Scale"].default_value = (scale,) * 3
    t = m.tex(path, mp)
    d = m.n("BsdfPrincipled")
    m.set(d, "Base Color", m.mix(1, t, (*tint, 1), "MULTIPLY"))
    d.inputs["Roughness"].default_value = 0.95
    d.inputs["Specular IOR Level"].default_value = 0.1
    return m.surface(d)


def water(name, color, z, scale, strength, rough=0.05, r=30000, cz=None):
    m = M(name)
    g = m.n("NewGeometry")
    d = m.n("BsdfPrincipled")
    d.inputs["Base Color"].default_value = (*color, 1)
    d.inputs["Roughness"].default_value = rough
    d.inputs["IOR"].default_value = 1.33
    h = m.math("ADD", m.noise(scale, g.outputs["Position"], 6, 0.6), m.math("MULTIPLY", m.noise(scale * 0.13, g.outputs["Position"], 3), 3))
    b = m.n("Bump")
    m.set(b, "Height", h)
    b.inputs["Strength"].default_value = strength
    b.inputs["Distance"].default_value = 1.0
    m.set(d, "Normal", b)
    return obj(name, mesh(name, [(-r, -r, z), (r, -r, z), (r, r, z), (-r, r, z)], [[0, 1, 2, 3]], mats=(m.surface(d),)))


def ring(n, r0, r1, seed, ok=None, power=0.5):
    """Random spots between two circles, thinner further out."""
    r = np.random.default_rng(seed)
    out = []
    while len(out) < n:
        q = r.random(n * 2)
        R = r0 * (r1 / r0) ** (q**power)
        a = r.random(n * 2) * 6.283
        P = np.stack([np.cos(a) * R, np.sin(a) * R], 1)
        if ok is not None:
            P = P[ok(P[:, 0], P[:, 1], r.random(len(P)))]
        out += list(P)
    return np.array(out[:n])


def on(P, height, sink=0.1):
    z = height(P[:, 0], P[:, 1])
    return np.column_stack([P, z - sink])
