"""Makes the ground pictures: `python grounds.py` for all of them, or name the ones you want."""

import sys
from ground_tools import *


def both(name, im, strength, q=78):
    wr(name, im, q)
    wr(name + "-n", bump(im, strength), q - 2)


def fallen(px=340.0):
    """Fallen leaves, straight down out of the autumn photograph."""
    im = rd(A + "backstops/autumn_hockey.jpg")
    h, w = im.shape[:2]

    def floor(g, S):
        a0 = g.random() * 6.283
        r0 = g.uniform(1.75, 2.5)
        cx, cy = np.cos(a0) * r0, np.sin(a0) * r0
        t = g.random() * 6.283
        y, x = np.mgrid[0:S, 0:S]
        x = (x - S / 2) / px
        y = (y - S / 2) / px
        X = cx + x * np.cos(t) - y * np.sin(t)
        Y = cy + x * np.sin(t) + y * np.cos(t)
        el = np.arctan2(1.6, np.maximum(np.hypot(X, Y), 0.9))
        u = (np.arctan2(Y, X) / (2 * np.pi) % 1) * w
        v = (0.5 + el / np.pi) * h
        return cv2.remap(im, u.astype(np.float32), v.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)

    return flat(bomb(floor, 3, 90), 110)


def mossy():
    mo = nat("IMGP6249")
    pale = ((mo.min(-1) > 0.55) & (mo.max(-1) - mo.min(-1) < 0.22)).astype(np.uint8)
    pale = cv2.dilate(cv2.morphologyEx(pale, cv2.MORPH_OPEN, np.ones((5, 5))), np.ones((15, 15)))
    return cv2.inpaint((mo * 255).astype(np.uint8), pale, 5, cv2.INPAINT_TELEA).astype(np.float32) / 255


def patches(photo, scale, seed, s=100):
    return flat(bomb(photo_patch(photo, scale), seed), s)


def plainer(im):
    """Take the bright flowers out."""
    m = np.minimum(im.mean(-1, keepdims=True), 0.72)
    return np.clip(m + (im - m) * 0.12, 0, 1).astype(np.float32)


def wrap_blur(a, s):
    return cv2.GaussianBlur(np.pad(a, N // 2, "wrap"), (0, 0), s)[N // 2 : -N // 2, N // 2 : -N // 2]


def grit(seed, s=0.7):
    n = wrap_blur(np.random.default_rng(seed).normal(size=(N, N)).astype(np.float32), s)
    return n / n.std()


def heights(h, strength):
    """Bump picture from a height map (in pixels)."""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(gx)])
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 0.5 + 0.5


def sand():
    """Wind ripples: wavy ridges, steeper on one side, that split and join."""
    y, x = np.mgrid[0:N, 0:N] / N
    big, mid = noise(21, 90) - 0.5, noise(22, 38) - 0.5
    p = 17 * y + 1.5 * big + 0.42 * mid + 0.16 * np.sin(2 * np.pi * (2 * x + 1.3 * big))
    f = p % 1
    r = np.where(f < 0.68, f / 0.68, (1 - f) / 0.32)
    r = wrap_blur((r * r * (3 - 2 * r)).astype(np.float32), 2.2) * (0.45 + 0.9 * noise(23, 60))
    g = grit(24)
    v = 0.80 + 0.17 * (r - 0.5) + g * 0.035 + 0.07 * (noise(25, 70) - 0.5)
    v = v * np.where(grit(26, 1.0) > 2.9, 0.7, 1)
    im = np.clip(v[..., None] * np.array([0.90, 0.755, 0.585]) * (1 + (noise(27, 25)[..., None] - 0.5) * np.array([0.02, 0.05, 0.10])), 0, 1)
    wr("sand", im, 82)
    wr("sand-n", heights(r * 9 + g * 0.22, 1.0), 82)


def packed():
    """Sand that has been fought over: scuffs, footmarks and small clods."""
    c = patches(nat("P7202718"), 1.1, 31, 70)
    l = c.mean(-1, keepdims=True)
    l = np.clip((l - l.mean()) * 0.75 + 0.70 + grit(32)[..., None] * 0.03, 0, 1)
    h = np.zeros((N, N), np.float32)
    g = np.random.default_rng(33)
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    for _ in range(150):
        cx, cy, a, L, w = g.random() * N, g.random() * N, g.random() * 6.28, g.uniform(26, 62), g.uniform(12, 24)
        dx, dy = (x - cx + N / 2) % N - N / 2, (y - cy + N / 2) % N - N / 2
        u, v = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
        q = (u / L) ** 2 + (v / w) ** 2
        h += np.where(q < 5, -np.exp(-q * 1.3) + 0.75 * np.exp(-((np.sqrt(q) - 1.35) ** 2) * 9), 0) * g.uniform(0.4, 1)
    l = l * (1 + 0.10 * np.clip(h, -1, 1)[..., None])
    wr("packed", np.clip(l * np.array([0.93, 0.78, 0.61]), 0, 1), 80)
    wr("packed-n", heights(h * 5 + (l[..., 0] - 0.7) * 12, 1.0), 80)


def petals():
    """Short spring grass with fallen blossom on it."""
    im = patches(nat("IMGP5917"), 1.0, 41)
    m = im.mean(-1, keepdims=True)
    im = np.clip((im * 0.8 + m * 0.2) * np.array([0.92, 0.86, 0.90]), 0, 1)
    strewn(im, 42, 1500)
    both("petals", im, 2.0)


def strewn(im, seed, n):
    """Drop pale petals on a picture, more in some places than others."""
    g = np.random.default_rng(seed)
    where = noise(seed + 1, 60)
    for _ in range(n):
        cx, cy = g.random(2) * N
        if where[int(cy), int(cx)] < g.uniform(0.25, 0.8):
            continue
        col = np.array([[0.98, 0.86, 0.90], [0.99, 0.93, 0.95], [0.95, 0.76, 0.83]][int(g.integers(3))]) * g.uniform(0.82, 1)
        ax, a = (g.uniform(3.4, 5.4), g.uniform(2.2, 3.6)), g.random() * 180
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                if -9 < cx + ox < N + 9 and -9 < cy + oy < N + 9:
                    cv2.ellipse(im, ((float(cx + ox + 1), float(cy + oy + 1.4)), (ax[0] * 2, ax[1] * 2), a), [float(v) for v in im[int(cy), int(cx)] * 0.5], -1, cv2.LINE_AA)
                    cv2.ellipse(im, ((float(cx + ox), float(cy + oy)), (ax[0] * 2, ax[1] * 2), a), [float(v) for v in col], -1, cv2.LINE_AA)


def gravel():
    """A swept garden path: fine pale gravel with a few petals."""
    im = patches(nat("IMGP6262"), 1.6, 51)
    m = im.mean(-1, keepdims=True)
    im = np.clip((m + (im - m) * 0.5 - m.mean()) * 1.05 + 0.60, 0, 1) * np.array([1.0, 0.96, 0.90])
    im = im.astype(np.float32).copy()
    strewn(im, 52, 700)
    both("gravel", im, 2.2)


def litter():
    """The floor of a rain forest: old brown leaves on wet earth, with moss creeping over them."""
    old = fallen()
    m = old.mean(-1, keepdims=True)
    old = np.clip((m * 0.72 + old * 0.28) * np.array([0.86, 0.74, 0.56]), 0, 1)
    green = patches(mossy(), 1.0, 8)
    g = green.mean(-1, keepdims=True)
    green = (g * 0.45 + green * 0.55) * np.array([0.74, 0.76, 0.62])
    k = np.clip((noise(91, 70) * 0.7 + noise(92, 16) * 0.3 + (g[..., 0] - g.mean()) * 0.8 - 0.50) * 7, 0, 1)[..., None]
    both("litter", (old * (1 - k) + green * k).astype(np.float32), 2.6, 80)


PICTURES = {
    "leaves": lambda: both("leaves", fallen(), 2.6, 80),
    "drygrass": lambda: both("drygrass", patches(nat("IMGP6253"), 1.05, 5), 2.2),
    "thingrass": lambda: both("thingrass", patches(nat("IMGP5999"), 1.2, 6), 2.0),
    "needles": lambda: (
        wr("needles", flat(small(rd(A + "forrest_ground_03_2k_jpg/forrest_ground_03_diff_2k.jpg"))), 80),
        wr("needles-n", small(rd(A + "forrest_ground_03_2k_jpg/forrest_ground_03_nor_2k.jpg")), 80),
    ),
    "moss": lambda: both("moss", patches(mossy(), 1.0, 8), 2.0, 76),
    "snow": lambda: (
        wr("snow", small(rd(A + "Snow003_2K-JPG/Snow003_2K_Color.jpg")), 80),
        wr("snow-n", small(rd(A + "Snow003_2K-JPG/Snow003_2K_Normal.jpg")), 84),
    ),
    "dirtysnow": lambda: both("dirtysnow", patches(nat("IMGP2446"), 1.0, 9), 1.6),
    "sand": sand,
    "packed": packed,
    "petals": petals,
    "gravel": gravel,
    "shingle": lambda: both("shingle", patches(nat("IMGP2448"), 1.1, 61, 80), 2.4),
    "redearth": lambda: both("redearth", patches(nat("IMGP5343"), 1.0, 71, 90), 2.2),
    "litter": litter,
    "mud": lambda: both("mud", plainer(patches(nat("IMGP6260"), 1.1, 81, 90)), 2.0),
}
for name in sys.argv[1:] or PICTURES:
    PICTURES[name]()
