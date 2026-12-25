"""Trees of warm countries: palms, flat-topped acacias, broad-leaved plants, and a cherry tree's blossom."""

import cv2
from ruin import *

NAT = WORK + "nat/"


def tube(path, radii, sides=9, turns=2.0, grain=1.0):
    """A bent pipe along a path: trunks and limbs. Returns verts, faces, uvs."""
    P = np.asarray(path, float)
    T = norm(np.gradient(P, axis=0))
    n = len(P)
    ref = np.array([0.31, 0.95, 0.0])
    A = norm(np.cross(T, ref))
    B = np.cross(T, A)
    a = np.arange(sides + 1) / sides * 2 * np.pi
    r = np.asarray(radii).reshape(-1, 1, 1)
    v = P[:, None] + r * (A[:, None] * np.cos(a)[None, :, None] + B[:, None] * np.sin(a)[None, :, None])
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    uv = np.stack(np.broadcast_arrays((a / (2 * np.pi) * turns)[None], (s * grain)[:, None]), -1)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(sides), indexing="ij")
    k = i * (sides + 1) + j
    f = np.stack([k, k + 1, k + sides + 2, k + sides + 1], -1).reshape(-1, 4)
    return v.reshape(-1, 3), f, uv.reshape(-1, 2)


class Parts:
    """Collects pieces of one mesh, each with its own material number."""

    def __init__(s):
        s.v, s.f, s.u, s.m, s.n = [], [], [], [], 0

    def add(s, v, f, uv, mat):
        s.v.append(v)
        s.f.append(np.asarray(f) + s.n)
        s.u.append(uv)
        s.m.append(np.full(len(f), mat))
        s.n += len(v)

    def mesh(s, name, mats, smooth=True):
        return mesh(name, np.concatenate(s.v), np.concatenate(s.f), np.concatenate(s.u), mats, smooth, np.concatenate(s.m))


def frond_strip(base, out, L, width, droop, seg=9, fold=0.35):
    """One arching palm leaf: two half-sheets folded along the rib."""
    t = np.linspace(0, 1, seg)
    up = np.array([0, 0, 1.0])
    side = norm(np.cross(out, up))
    lift = 0.75 - droop * 0.5
    c = base + out[None] * (L * (t - 0.18 * droop * t**3))[:, None] + up * (L * (lift * t - (0.55 + droop) * t**2 * 0.95))[:, None]
    tang = norm(np.gradient(c, axis=0))
    nrm = np.cross(np.broadcast_to(side, tang.shape), tang)
    v, u, f = [], [], []
    for k in range(seg):
        w = width * 0.5
        v += [c[k] - side * w - nrm[k] * w * fold, c[k], c[k] + side * w - nrm[k] * w * fold]
        u += [(0, t[k]), (0.5, t[k]), (1, t[k])]
        if k:
            a = k * 3
            f += [[a - 3, a - 2, a + 1, a], [a - 2, a - 1, a + 2, a + 1]]
    return np.array(v), np.array(f), np.array(u, float)


def palm(name, H, seed, leafmat, barkmat, fronds=30, L=3.6, lean=0.18, drymat=None):
    g = np.random.default_rng(seed)
    p = Parts()
    t = np.linspace(0, 1, 16)
    a = g.random() * 6.28
    off = H * lean * (t**1.7) + H * 0.02 * np.sin(t * 5 + seed)
    path = np.stack([np.cos(a) * off, np.sin(a) * off, t * H], 1)
    rad = 0.17 * (1 - 0.35 * t) * (1 + 0.55 * np.exp(-t * 14)) * (H / 8) ** 0.4 * (1 + 0.05 * np.sin(np.arange(16) * 2.4))
    p.add(*tube(path, rad, 10, 2, 0.9), 1)
    top = path[-1]
    for i in range(fronds):
        q = (i + g.random()) / fronds
        b = i * 2.39996 + g.normal(0, 0.15)
        o = np.array([np.cos(b), np.sin(b), 0])
        # the youngest leaves stand up in the middle, the oldest hang
        droop = np.interp(q, [0, 0.35, 0.8, 1], [-0.15, 0.25, 0.75, 1.25]) + g.normal(0, 0.08)
        p.add(*frond_strip(top + o * 0.1, o, L * g.uniform(0.8, 1.1) * (0.75 + 0.35 * min(1, q * 3)), L * 0.33, droop), 0)
    mats = [leafmat, barkmat]
    if drymat:
        mats.append(drymat)
        for i in range(10):
            b = g.random() * 6.28
            o = np.array([np.cos(b), np.sin(b), 0])
            v, f, u = frond_strip(top + o * 0.12 - np.array([0, 0, 0.2]), o, L * g.uniform(0.5, 0.75), L * 0.26, 1.9)
            p.add(v, f, u, 2)
    return p.mesh(name, mats)


def acacia(name, H, seed, leafmat, barkmat, spread=0.75, dens=1.0, dome=0.10, deep=0.14, card=0.62):
    """Umbrella thorn: a short trunk, limbs that fan out, and a flat roof of fine leaves.
    With a bigger `dome` and `deep` the crown is round and full instead, like a cherry tree's."""
    g = np.random.default_rng(seed)
    p = Parts()
    tips = []

    def limb(a, d, L, r, level):
        n = 6
        pts = [a]
        q = d.copy()
        for i in range(n):
            q = norm(q + g.normal(0, 0.13, 3) + np.array([0, 0, 0.05 if level else 0.1]))
            z = pts[-1][2]
            if z > H * (0.82 - deep * 0.3):  # they level out just under the roof
                q = norm(q * np.array([1, 1, 0.12]))
            pts.append(pts[-1] + q * L / n)
        pts = np.array(pts)
        out_ = np.hypot(pts[:, 0], pts[:, 1]) / (H * spread)
        pts[:, 2] = np.minimum(pts[:, 2], H * np.maximum(0.3, 0.95 - dome * out_**2 - 0.03 * (3 - level)))  # nothing pokes out of the crown
        p.add(*tube(pts, np.linspace(r, r * 0.55, n + 1), 7 if level < 2 else 5, 2, 0.8), 1)
        if level >= 3:
            tips.extend(pts[2:])
            return
        if level == 2:
            tips.extend(pts[4:])
        k = 3 if level else int(g.integers(4, 6))
        a0 = g.random() * 6.28
        for j in range(k):
            b = a0 + j * 6.283 / k + g.normal(0, 0.3)
            out = np.array([np.cos(b), np.sin(b), 0]) * (0.9 if level else 0.85) + norm(q) * (0.75 if level else 0.45) + np.array([0, 0, 0.42 if level == 0 else 0.12])
            limb(pts[-1] if j else pts[-2], norm(out), L * g.uniform(0.62, 0.85) * (1.35 if level == 0 else 1), r * 0.55 * g.uniform(0.85, 1.1), level + 1)

    lean = norm(np.array([g.normal(0, 0.18), g.normal(0, 0.18), 1]))
    limb(np.zeros(3), lean, H * 0.36, H * 0.032, 0)
    T = np.array(tips)
    T = T[T[:, 2] > H * (0.55 - deep * 0.45)]
    # squash the leaves into a thin, slightly domed layer
    m = int(5 * dens)
    B = np.repeat(T, m, 0) + g.normal(0, 1, (len(T) * m, 3)) * np.array([0.42, 0.42, deep]) * H / 7
    R = np.hypot(B[:, 0], B[:, 1])
    roof = H * (1.0 - dome * (R / (H * spread)) ** 2)
    B[:, 2] = np.minimum(B[:, 2] + H * 0.03, roof + g.normal(0, 0.05 * H / 7, len(B)))
    a = g.random(len(B)) * 6.28
    al = norm(np.stack([np.cos(a), np.sin(a), g.normal(0.05, 0.28, len(B))], 1))
    sd = norm(np.cross(al, np.array([0, 0, 1.0]) + g.normal(0, 0.35, (len(B), 3))))
    s = card * (H / 7) ** 0.5 * g.uniform(0.75, 1.25, len(B))
    v, f, u = cards(B, al, sd, s, s * 0.85, -0.1)
    p.add(v, f, u, 0)
    return p.mesh(name, (leafmat, barkmat))


def broad(name, seed, mat, n=11, L=1.1, width=0.34, droop=(0.1, 0.9), stalk=0.25):
    """A clump of big arching leaves springing from one spot."""
    g = np.random.default_rng(seed)
    p = Parts()
    for i in range(n):
        b = i * 2.4 + g.normal(0, 0.2)
        o = np.array([np.cos(b), np.sin(b), 0])
        p.add(*frond_strip(o * 0.05 + np.array([0, 0, stalk * L * g.random()]), o, L * g.uniform(0.7, 1.15), L * width * 1.9, g.uniform(*droop), 7, 0.18), 0)
    return p.mesh(name, (mat,))


def blossom_picture(path, seed=3, S=1024, tones=((255, 238, 242), (253, 218, 228), (255, 250, 252), (246, 190, 208))):
    """A spray of cherry blossom, drawn petal by petal."""
    K = 2
    im = np.zeros((S * K, S * K, 4), np.uint8)
    g = np.random.default_rng(seed)
    twig = []

    def branch(x, y, a, L, w, lv):
        for i in range(int(L / 14)):
            x2, y2 = x + np.sin(a) * 14, y - np.cos(a) * 14
            cv2.line(im, (int(x * K), int(y * K)), (int(x2 * K), int(y2 * K)), (62, 44, 40, 255), max(1, int(w * K)), cv2.LINE_AA)
            x, y = x2, y2
            a += g.normal(0, 0.07)
            w = max(1.6, w * 0.985)
            if i > 1:
                twig.append((x, y, lv))
            if lv < 2 and g.random() < 0.22:
                branch(x, y, a + g.choice([-1, 1]) * g.uniform(0.5, 0.95), L * g.uniform(0.35, 0.6), w * 0.6, lv + 1)

    branch(S * 0.5, S * 1.0, 0.0, S * 0.8, 9, 0)
    fl = []
    for x, y, lv in twig:
        for _ in range(int(g.integers(1, 4))):
            fl.append((x + g.normal(0, 26), y + g.normal(0, 26), g.uniform(15, 27)))
    g.shuffle(fl)
    for x, y, r in fl:
        if not (r < x < S - r and r < y < S - r):
            continue
        col = np.array(tones[int(g.choice(len(tones), p=[0.4, 0.3, 0.18, 0.12]))], float) * g.uniform(0.82, 1.0)
        a0 = g.random() * 6.28
        squash = g.uniform(0.45, 1)
        tilt = g.random() * 180
        for k in range(5):
            a = a0 + k * 1.2566
            px, py = np.cos(a) * r * 0.58, np.sin(a) * r * 0.58 * squash
            t = np.radians(tilt)
            cx, cy = x + px * np.cos(t) - py * np.sin(t), y + px * np.sin(t) + py * np.cos(t)
            shade = col * g.uniform(0.88, 1.05)
            cv2.ellipse(im, (int(cx * K), int(cy * K)), (int(r * 0.56 * K), int(r * 0.44 * K * max(0.6, squash))), float(np.degrees(np.arctan2(cy - y, cx - x))), 0, 360, [int(v) for v in shade.clip(0, 255)] + [255], -1, cv2.LINE_AA)
        cv2.circle(im, (int(x * K), int(y * K)), int(r * 0.2 * K), (206, 92, 122, 255), -1, cv2.LINE_AA)
        for k in range(6):
            a = g.random() * 6.28
            q = r * g.uniform(0.2, 0.42)
            cv2.circle(im, (int((x + np.cos(a) * q) * K), int((y + np.sin(a) * q * squash) * K)), K, (246, 214, 130, 255), -1)
    p = im.astype(np.float32)
    p[..., :3] *= p[..., 3:] / 255
    p = cv2.resize(p, (S, S), interpolation=cv2.INTER_AREA)
    p[..., :3] /= np.maximum(p[..., 3:], 1) / 255
    cv2.imwrite(path, p.clip(0, 255).astype(np.uint8)[..., [2, 1, 0, 3]])
    return path


def box(name, w, d, h, mat, uvs=1.0):
    """A block standing on the ground."""
    x, y = w / 2, d / 2
    v, f, u = [], [], []
    for a, b, c, e, L, T in [
        ((-x, -y, 0), (x, -y, 0), (x, -y, h), (-x, -y, h), w, h),
        ((x, y, 0), (-x, y, 0), (-x, y, h), (x, y, h), w, h),
        ((x, -y, 0), (x, y, 0), (x, y, h), (x, -y, h), d, h),
        ((-x, y, 0), (-x, -y, 0), (-x, -y, h), (-x, y, h), d, h),
        ((-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h), w, d),
    ]:
        f.append([len(v) + k for k in range(4)])
        v += [a, b, c, e]
        u += [(0, 0), (L * uvs, 0), (L * uvs, T * uvs), (0, T * uvs)]
    return mesh(name, v, f, u, (mat,), False)


def plain(name, color, rough=0.8, tex=None, scale=0.5, amount=1.0, bump=0.3, glow=0.0):
    """One colour, roughened by a photograph."""
    m = M(name)
    d = m.n("BsdfPrincipled")
    d.inputs["Roughness"].default_value = rough
    d.inputs["Specular IOR Level"].default_value = 0.15
    c = (*color, 1)
    if tex:
        g = m.n("NewGeometry")
        mp = m.n("Mapping")
        m.set(mp, "Vector", g.outputs["Position"])
        mp.inputs["Scale"].default_value = (scale,) * 3
        t = m.tex(tex, mp, proj=0.3)
        bw = m.n("RGBToBW", i={0: t})
        c = m.mix(amount, c, m.mix(1, c, m.ramp(bw, [(0.08, (0.35, 0.35, 0.35)), (0.6, (1.35, 1.35, 1.35))]), "MULTIPLY"))
        b = m.n("Bump")
        m.set(b, "Height", bw)
        b.inputs["Strength"].default_value = bump
        b.inputs["Distance"].default_value = 0.1
        m.set(d, "Normal", b)
    m.set(d, "Base Color", c)
    if glow:
        d.inputs["Emission Color"].default_value = (*color, 1)
        d.inputs["Emission Strength"].default_value = glow
    return m.surface(d)


def sky_world(height, strength=1.0, dust=1.0, air=1.0, ozone=1.0, sun=False):
    """Light everything with a clear sky for this height of the sun, and let the sky be painted too."""
    w = bpy.data.worlds.new("w")
    bpy.context.scene.world = w
    w.use_nodes = True
    t = w.node_tree
    t.nodes.clear()
    s = t.nodes.new("ShaderNodeTexSky")
    s.sky_type = "MULTIPLE_SCATTERING"
    s.sun_disc = sun
    s.sun_elevation = math.atan(height)
    s.sun_rotation = math.pi / 2 + KEY  # clockwise from +Y
    s.air_density, s.aerosol_density, s.ozone_density = air, dust, ozone
    b = t.nodes.new("ShaderNodeBackground")
    b.inputs[1].default_value = strength
    o = t.nodes.new("ShaderNodeOutputWorld")
    t.links.new(s.outputs[0], b.inputs[0])
    t.links.new(b.outputs[0], o.inputs[0])
    return w


def paint(name, W, SP, which, hold, top=34, eye=1.6):
    """Paint the near ring, the far view and the clear sky of a place, seen from `eye` metres up. `hold` is the ground that hides things without showing."""
    sc = bpy.context.scene
    vl = sc.view_layers[0].layer_collection.children
    if which in ("near", "both"):
        for o in hold:
            o.is_holdout = True
        vl["far"].exclude = True
        pano(WORK + name + "_near.exr", W, -8, 42, SP, eye)
        for o in hold:
            o.is_holdout = False
        vl["far"].exclude = False
    if which in ("far", "both"):
        if "near" in vl:
            vl["near"].exclude = True
        pano(WORK + name + "_far.exr", W, -10, top, SP, eye)
        sc.render.film_transparent = False
        for c in vl:
            c.exclude = True
        for o in sc.collection.objects:
            if o.type == "MESH":
                o.hide_render = True
        pano(WORK + name + "_sky.exr", 1024, -10, 80, 4)
