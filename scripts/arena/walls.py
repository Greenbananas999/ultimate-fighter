"""Makes the pictures houses are built from: `python walls.py` for all of them, or name the ones you want.

Every stone, brick and tile is a piece of a real photograph of rock, cut to shape and laid by the computer."""

import sys
from scipy.spatial import cKDTree
from ground_tools import *

PHOTO = lambda n: cv2.resize(rd(A + n), (N, N), interpolation=cv2.INTER_AREA)
Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def save(name, im, h, strength, q=80):
    wr(name, im, q)
    wr(name + "-n", heights(h.astype(np.float32), strength), q - 2)


def grey(im):
    g = im.mean(-1)
    return g / g.mean()


def pieces(cell, seed, skin, spread=0.22, warm=0.06):
    """Fill numbered cells, each with its own scrap of the photograph `skin`, its own shade and its own warmth."""
    g = np.random.default_rng(seed)
    k = int(cell.max()) + 1
    ox, oy, t = g.integers(0, N, k), g.integers(0, N, k), g.integers(0, 2, k)
    u = np.where(t[cell], Y, X).astype(int)
    v = np.where(t[cell], X, Y).astype(int)
    s = skin[(v + oy[cell]) % N, (u + ox[cell]) % N]
    shade = np.clip(g.normal(1, spread, k), 0.5, 1.5)[cell][..., None]
    w = g.normal(0, warm, k)[cell]
    return s * shade * np.dstack([1 + w, np.ones_like(w), 1 - w * 1.4]), g


def rubble_cells(points, ragged, seed, squash=1.0):
    """Nearest-point cells on a repeating square: which cell, and how far it is to the joint."""
    d = np.dstack([noise(seed + i, 14) - 0.5 for i in (0, 1)]) * ragged + np.dstack([noise(seed + 2 + i, 5) - 0.5 for i in (0, 1)]) * ragged * 0.4
    px, py = X + d[..., 0], (Y + d[..., 1]) * squash
    size = np.array([N, N * squash])
    P = np.concatenate([points * [1, squash] + size * [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    own = np.tile(np.arange(len(points)), 9)
    dist, idx = cKDTree(P).query(np.stack([px, py], -1).reshape(-1, 2), k=2, workers=-1)
    a, b = P[idx[:, 0]], P[idx[:, 1]]
    joint = (dist[:, 1] ** 2 - dist[:, 0] ** 2) / (2 * np.hypot(*(a - b).T) + 1e-6)
    return own[idx[:, 0]].reshape(N, N), joint.reshape(N, N).astype(np.float32)


def scatter(rows, along, seed, jitter=0.28):
    """Points in rough rows, like stones laid by hand."""
    g = np.random.default_rng(seed)
    out = []
    for r in range(rows):
        n = along + g.integers(-1, 2)
        out += [((i + g.random() + g.normal(0, jitter)) / n % 1 * N, (r + 0.5 + g.normal(0, jitter * 0.6)) / rows % 1 * N) for i in range(n)]
    return np.array(out)


def masonry():
    """Field stones laid in lime mortar. One picture is 2.4 m of wall."""
    cell, joint = rubble_cells(scatter(9, 6, 5), 16, 40, 1.35)
    stone, g = pieces(cell, 6, flat(PHOTO("rock_05_2k_jpg/rock_05_diff_2k.jpg"), 60), 0.2, 0.05)
    gr = stone.mean(-1, keepdims=True)
    stone = gr + (stone - gr) * 0.7
    m = smooth(3.5, 9, joint + grit(41, 2) * 0.9)
    mortar = (0.70 + 0.03 * grit(42, 1.2) + 0.14 * (noise(43, 30) - 0.5))[..., None] * np.array([1, 0.93, 0.80])
    im = stone * (0.72 + 0.5 * smooth(4, 26, joint))[..., None] * m[..., None] + mortar * 0.8 * (1 - m[..., None])
    im *= (1 - 0.22 * np.exp(-(((joint - 5) / 2.6) ** 2)))[..., None]
    h = m * (3 + 7 * smooth(3, 18, joint)) + grey(stone) * 5 * m + grit(44, 1.2) * 0.35
    save("masonry", np.clip(im * 0.95, 0, 1), wrap_blur(h, 0.9), 0.42)


def laid(rows, across, gap_px, seed, wob=2.0):
    """Bricks or blocks in rows, each second row half a brick along."""
    h, w = N / rows, N / across
    dx, dy = (noise(seed, 20) - 0.5) * wob * 3, (noise(seed + 1, 20) - 0.5) * wob * 3
    yy = Y + dy
    r = np.floor(yy / h).astype(int) % rows
    xx = X + dx + (r % 2) * w / 2
    c = np.floor(xx / w).astype(int) % across
    fx, fy = (xx % w), (yy % h)
    d = np.minimum(np.minimum(fx, w - fx), np.minimum(fy, h - fy)) - gap_px / 2
    return r * across + c, d.astype(np.float32)


def brick():
    """Old red brick, 30 courses to 2.25 m."""
    cell, d = laid(30, 9, 5.0, 50)
    skin = flat(PHOTO("sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg"), 40)
    b, g = pieces(cell, 51, grey(skin)[..., None] * np.ones(3), 0.17, 0.05)
    hue = np.array([[0.50, 0.215, 0.145], [0.44, 0.19, 0.135], [0.56, 0.27, 0.18], [0.36, 0.17, 0.135], [0.52, 0.30, 0.21]])[g.integers(0, 5, cell.max() + 1)]
    b = b * hue[cell]
    m = smooth(-0.8, 1.6, d + grit(52, 1.6) * 0.55)
    mortar = (0.52 + 0.035 * grit(53, 1.0) + 0.14 * (noise(54, 40) - 0.5))[..., None] * np.array([1, 0.94, 0.84])
    im = b * m[..., None] + mortar * (1 - m[..., None])
    im *= 0.86 + 0.28 * noise(55, 60)[..., None]
    pale = smooth(0.62, 0.80, noise(56, 26) + 0.03 * grit(57, 1.5))[..., None] * 0.3  # lime bloom
    im = im * (1 - pale) + np.array([0.62, 0.56, 0.50]) * pale
    im = im.mean(-1, keepdims=True) * 0.14 + im * 0.86
    save("brick", np.clip(im, 0, 1), wrap_blur(m * 5 + (grey(b) - 1) * 2 * m + grit(58, 1.1) * 0.3, 0.7), 0.5)


def plaster():
    """Old lime plaster: trowel marks, stains, hairline cracks. Neutral, so every town can tint it."""
    p = grey(flat(PHOTO("rock_05_2k_jpg/rock_05_diff_2k.jpg"), 40))
    v = 0.80 + 0.10 * (p - 1) + 0.012 * grit(60, 0.8) + 0.10 * (noise(61, 90) - 0.5) + 0.09 * (noise(62, 28) - 0.5)
    trowel = wrap_blur(np.random.default_rng(63).normal(size=(N, N)).astype(np.float32), 1)
    trowel = cv2.GaussianBlur(np.pad(trowel, 64, "wrap"), (0, 0), sigmaX=22, sigmaY=2.2)[64:-64, 64:-64]
    v += trowel / trowel.std() * 0.012
    cell, joint = rubble_cells(np.random.default_rng(64).random((13, 2)) * N, 90, 65)
    crack = np.exp(-((joint / 0.9) ** 2)) * smooth(0.50, 0.62, noise(66, 50))
    stain = smooth(0.55, 0.85, noise(67, 45))[..., None]
    im = v[..., None] * np.array([1, 0.975, 0.93]) * (1 - 0.16 * stain * np.array([0.7, 0.95, 1.2]))
    im *= 1 - 0.55 * crack[..., None]
    chips = smooth(0.86, 0.90, noise(68, 9) * 0.7 + noise(69, 30) * 0.45)
    im = im * (1 - chips[..., None]) + chips[..., None] * np.array([0.56, 0.48, 0.38]) * (0.9 + 0.1 * p[..., None])
    h = (p - 1) * 5 + trowel / trowel.std() * 0.5 - crack * 4 - chips * 4 + grit(60, 0.8) * 0.25
    save("plaster", np.clip(im, 0, 1), wrap_blur(h, 0.8), 0.5)


def thatch():
    """Straw laid downhill in courses, 2.4 m to the picture. Down the roof is down the picture."""
    g = np.random.default_rng(70)
    im = np.zeros((N * 2, N, 3), np.float32)
    h = np.zeros((N * 2, N), np.float32)
    for k in range(26000):
        x, y, l = g.integers(0, N), g.integers(0, N), g.integers(60, 190)
        a = g.normal(0, 0.055)
        v = np.clip(g.normal(0.60, 0.15), 0.18, 1)
        c = v * np.array([1, 0.83, 0.61]) * np.array([1, 1 + g.normal(0, 0.02), 1 + g.normal(0, 0.09)])
        z = (y % (N / 5)) / (N / 5)  # each course lies over the next one down
        for ox in (-N, 0, N):
            x0, x1 = int(x + ox), int(x + ox + a * l)
            if max(x0, x1) < 0 or min(x0, x1) >= N:
                continue
            cv2.line(im, (x0, y), (x1, y + l), c.tolist(), int(g.integers(1, 4)), cv2.LINE_AA)
            cv2.line(h, (x0, y), (x1, y + l), float(v * 3 + z * 3), 2, cv2.LINE_AA)
    top = im[N:]
    im, h = np.where(top.sum(-1, keepdims=True) > 0.05, top, im[:N]), np.where(h[N:] > 0.05, h[N:], h[:N])
    course = (Y / N * 5 + 0.10 * (noise(71, 60) - 0.5) + 0.02 * grit(75, 2)) % 1
    shade = 0.78 + 0.24 * smooth(0, 0.3, course) - 0.10 * smooth(0.9, 1.0, course)
    damp = (0.8 + 0.4 * noise(72, 50))[..., None]
    im = im * shade[..., None] * damp
    moss = (smooth(0.62, 0.82, noise(73, 32) + 0.02 * grit(74, 2)) * 0.35)[..., None]
    im = im * (1 - moss) + im.mean(-1, keepdims=True) * np.array([0.80, 0.86, 0.50]) * moss
    save("thatch", np.clip(im, 0, 1), wrap_blur(h + smooth(0, 0.3, course) * 2.5, 0.8), 0.55, 76)


def tiles():
    """Curved clay roof tiles, 9 rows of 11 in 2.4 m. Down the roof is down the picture."""
    rows, across = 9, 11
    g = np.random.default_rng(80)
    hh, ww = N / rows, N / across
    r = np.floor(Y / hh).astype(int) % rows
    lift = g.normal(0, 3.5, (rows, across))
    c0 = np.floor(X / ww).astype(int) % across
    yy = Y + lift[r, c0]
    r = np.floor(yy / hh).astype(int) % rows
    fx, fy = (X % ww) / ww, (yy % hh) / hh
    cell = r * across + c0
    skin = flat(PHOTO("sandstone_cracks_2k_jpg/sandstone_cracks_diff_2k.jpg"), 40)
    t, g2 = pieces(cell, 81, grey(skin)[..., None] * np.ones(3), 0.15, 0.04)
    hue = np.array([[0.56, 0.315, 0.215], [0.49, 0.27, 0.19], [0.61, 0.37, 0.26], [0.42, 0.25, 0.19], [0.56, 0.38, 0.28]])[g2.integers(0, 5, cell.max() + 1)]
    im = t * hue[cell]
    wave = np.where(fx < 0.66, np.sin(np.pi * fx / 0.66), -0.55 * np.sin(np.pi * (fx - 0.66) / 0.34))
    im *= (0.80 + 0.26 * wave)[..., None]
    im *= (1 - 0.55 * np.exp(-(((fy) / 0.045) ** 2)) - 0.1 * (1 - fy))[..., None]
    im *= (1 - 0.35 * np.exp(-(((fx - 0.66) / 0.035) ** 2)))[..., None]
    grime = smooth(0.52, 0.8, noise(82, 24) + 0.03 * grit(83, 2))[..., None] * 0.5
    im = im * (1 - grime) + np.array([0.26, 0.25, 0.19]) * grime * (0.7 + 0.6 * grey(skin)[..., None] * 0.5)
    save("tiles", np.clip(im, 0, 1), wrap_blur((wave * 15 + fy * 9 + (grey(skin) - 1) * 3).astype(np.float32), 1.0), 0.42)


def planks():
    """Weathered boards, from a photograph of real ones. The boards run up the picture."""
    im = PHOTO("brown_planks_04_2k_jpg/brown_planks_04_diff_2k.jpg")
    n = PHOTO("brown_planks_04_2k_jpg/brown_planks_04_nor_2k.jpg")
    wr("planks", im, 80)
    wr("planks-n", n, 78)


def cobbles():
    """Worn street stones with dirt between them, 2.2 m to the picture."""
    cell, joint = rubble_cells(scatter(15, 13, 95, 0.16), 9, 90)
    stone, g = pieces(cell, 91, flat(PHOTO("rock_05_2k_jpg/rock_05_diff_2k.jpg"), 50), 0.15, 0.035)
    gr = stone.mean(-1, keepdims=True)
    stone = gr + (stone - gr) * 0.4
    m = smooth(2.5, 7, joint + grit(92, 2) * 0.7)
    dirt = (0.30 + 0.03 * grit(93, 1.0) + 0.1 * (noise(94, 40) - 0.5))[..., None] * np.array([1, 0.9, 0.74])
    dome = smooth(1, 13, joint)
    im = stone * (0.62 + 0.55 * dome)[..., None] * m[..., None] + dirt * (1 - m[..., None])
    muck = smooth(0.56, 0.80, noise(96, 60) + 0.03 * grit(97, 2))[..., None] * 0.7
    im = im * (1 - muck) + dirt * 1.05 * muck
    save("cobbles", np.clip(im, 0, 1), wrap_blur((m * 5 + dome * 8) * (1 - 0.7 * muck[..., 0]) + grit(98, 1.2) * 0.4, 1.0), 0.45)


if __name__ == "__main__":
    for name in sys.argv[1:] or ["masonry", "brick", "plaster", "thatch", "tiles", "planks", "cobbles"]:
        globals()[name]()
        print("picture", name)
