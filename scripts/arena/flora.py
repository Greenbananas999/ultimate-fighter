"""Trees and undergrowth made of photographed sprays."""

from lib import *
import mathutils


def rotv(a, ax, t):
    c, s = np.cos(t)[..., None], np.sin(t)[..., None]
    return a * c + np.cross(ax, a) * s + ax * (np.sum(ax * a, -1, keepdims=True)) * (1 - c)


def norm(a):
    return a / np.maximum(1e-9, np.linalg.norm(a, axis=-1, keepdims=True))


def cards(base, along, side, length, width, bend=None):
    """Quads (two segments each) that start at base and run along; returns verts, faces, uvs."""
    n = len(base)
    L = np.asarray(length).reshape(-1, 1) * np.ones((n, 1))
    W = np.asarray(width).reshape(-1, 1) * np.ones((n, 1))
    up = norm(np.cross(side, along))
    b = np.zeros((n, 1)) if bend is None else np.asarray(bend).reshape(-1, 1) * np.ones((n, 1))
    rows = []
    for t in (0, 0.5, 1):
        c = base + along * L * t + up * b * L * (t * t)
        rows += [c - side * W / 2, c + side * W / 2]
    v = np.stack(rows, 1).reshape(-1, 3)
    q = np.arange(n)[:, None] * 6
    f = np.concatenate([q + np.array([[0, 1, 3, 2]]), q + np.array([[2, 3, 5, 4]])])
    uv = np.tile(np.array([[0, 0], [1, 0], [0, 0.5], [1, 0.5], [0, 1], [1, 1]], float), (n, 1))
    return v, f, uv


def spruce(name, H, seed, leafmat, barkmat, bare=0.05, wide=0.2, dens=1.0, card=0.62, snowmat=None):
    r = np.random.default_rng(seed)
    B = []
    D = []
    Ln = []
    t = bare
    while t < 0.985:
        z = t * H
        reach = H * wide * ((1 - t) ** 0.85) * (1 + 0.25 * np.sin(t * 37 + seed)) + 0.12
        n = int(r.integers(5, 8) * dens) if t < 0.93 else 4
        a0 = r.random() * 6.28
        for k in range(n):
            a = a0 + k * 6.283 / n + r.normal(0, 0.18)
            L = reach * r.uniform(0.72, 1.12)
            B.append((0, 0, z + r.normal(0, 0.08)))
            up = np.interp(t, [0, 0.35, 0.8, 1], [-0.38, -0.12, 0.35, 1.1]) + r.normal(0, 0.08)
            D.append((np.cos(a), np.sin(a), up))
            Ln.append(L)
        t += (0.42 / H) * r.uniform(0.8, 1.25) * (1 + 0.6 * (1 - t))
    B = np.array(B)
    D = norm(np.array(D))
    Ln = np.array(Ln)
    bs = []
    al = []
    sd = []
    le = []
    for b, d, L in zip(B, D, Ln):
        m = max(2, int(L / 0.26))
        s = (np.arange(m) + r.random(m) * 0.7) / m
        s = s[s > 0.12] if L > 1 else s
        m = len(s)
        # branch droops then lifts at the tip
        P = b + d * (s * L)[:, None]
        P[:, 2] -= (0.16 * np.sin(s * 3.1)) * L * 0.5
        horiz = norm(np.cross(d, [0, 0, 1.0]))
        for sg in (-1, 0, 1):
            ang = sg * r.uniform(0.55, 0.95, m)
            dd = norm(d * np.cos(ang)[:, None] + horiz * np.sin(ang)[:, None] + np.array([0, 0, -0.16]) + r.normal(0, 0.09, (m, 3)))
            keep = np.ones(m, bool) if sg else (r.random(m) < 0.65)
            roll = r.normal(0, 0.5, m)
            sidev = norm(np.cross(dd, np.array([0, 0, 1.0]) + r.normal(0, 0.25, (m, 3))))
            sidev = rotv(sidev, dd, roll)
            size = card * (1.15 - 0.55 * s) * np.clip(L / 1.6, 0.45, 1.15) * r.uniform(0.8, 1.2, m)
            bs.append(P[keep])
            al.append(dd[keep])
            sd.append(sidev[keep])
            le.append(size[keep])
    bs = np.concatenate(bs)
    al = np.concatenate(al)
    sd = np.concatenate(sd)
    le = np.concatenate(le)
    v, f, uv = cards(bs, al, sd, le, le * 1.02, -0.12)
    # trunk and the bones of the branches
    sides = 9
    rings = 8
    tv = []
    tu = []
    for i in range(rings + 1):
        q = i / rings
        rad = (0.0115 * H * (1 - q) ** 1.15 + 0.008) * (1 + 0.35 * np.exp(-q * 40))
        for k in range(sides + 1):
            a = k / sides * 6.283
            tv.append((np.cos(a) * rad, np.sin(a) * rad, q * H * 0.99))
            tu.append((k / sides * 2, q * H / 2))
    tf = [[i * (sides + 1) + k, i * (sides + 1) + k + 1, (i + 1) * (sides + 1) + k + 1, (i + 1) * (sides + 1) + k] for i in range(rings) for k in range(sides)]
    bv = []
    bf = []
    bu = []
    for b, d, L in zip(B, D, Ln):
        if L < 0.8:
            continue
        o = len(bv) + 0
        h = norm(np.cross(d, [0, 0, 1.0]))
        w = 0.012 * L + 0.008
        for q in (0, 0.5, 1):
            c = b + d * q * L
            c = c - np.array([0, 0, 0.08 * np.sin(q * 3.1) * L])
            bv += [c - h * w * (1 - q * 0.8), c + h * w * (1 - q * 0.8)]
            bu += [(0, q), (0.2, q)]
        bf += [[o, o + 1, o + 3, o + 2], [o + 2, o + 3, o + 5, o + 4]]
    n1 = len(v)
    n2 = n1 + len(tv)
    V = np.concatenate([v, tv, bv])
    F = np.concatenate([f, np.array(tf) + n1, np.array(bf) + n2])
    U = np.concatenate([uv, tu, bu])
    mi = np.concatenate([np.zeros(len(f)), np.ones(len(tf) + len(bf))])
    return mesh(name, V, F, U, (leafmat, barkmat), True, mi)


def tuft(name, seed, mat, n, h, spread, lean=0.35, aspect=0.6, crown=False):
    """A clump of upright sprays: grass, bracken, bare shrubs."""
    r = np.random.default_rng(seed)
    a = r.random(n) * 6.283
    rr = spread * np.sqrt(r.random(n))
    b = np.stack([np.cos(a) * rr, np.sin(a) * rr, np.full(n, -0.03 * h)], 1)
    out = np.stack([np.cos(a), np.sin(a), np.zeros(n)], 1)
    d = norm(out * (lean * r.uniform(0.4, 1.4, n))[:, None] + np.array([0, 0, 1.0]))
    sd = norm(np.cross(d, out + r.normal(0, 0.6, (n, 3))))
    H = h * r.uniform(0.65, 1.1, n)
    v, f, u = cards(b, d, sd, H, H * aspect, -0.25 if crown else -0.08)
    return mesh(name, v, f, u, (mat,), True)


def scatter(meshes, pts, rot, scale, cl, tilt=0.0, seed=0):
    r = np.random.default_rng(seed)
    for k, (p, a, s) in enumerate(zip(pts, rot, scale)):
        o = bpy.data.objects.new("i", meshes[k % len(meshes)] if not callable(meshes) else meshes(k))
        o.location = p
        o.rotation_euler = (r.normal(0, tilt), r.normal(0, tilt), a)
        o.scale = (s, s, s)
        cl.objects.link(o)
