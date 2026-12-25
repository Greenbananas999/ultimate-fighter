"""Ground pictures: photographs made to repeat without a seam, with a bump picture for each."""

import cv2, numpy as np
from where import WORK, OUT

N = 1024
A = WORK + "npm/env/package/asset/"


def rd(p):
    return cv2.imread(p)[..., ::-1].astype(np.float32) / 255


def wr(name, im, q):
    cv2.imwrite(OUT + name + ".webp", (np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8)[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, q])


def flat(im, s=90):
    """Take out slow changes in brightness so the repeat doesn't show."""
    b = cv2.GaussianBlur(np.pad(im, ((N // 2,) * 2, (N // 2,) * 2, (0, 0)), "wrap") if im.shape[0] == N else im, (0, 0), s)
    b = b[N // 2 : -N // 2, N // 2 : -N // 2] if im.shape[0] == N else b
    return np.clip(im - b * 0.85 + im.mean((0, 1)) * 0.85, 0, 1)


def noise(seed, s):
    n = np.random.default_rng(seed).random((N, N)).astype(np.float32)
    n = cv2.GaussianBlur(np.pad(n, N // 2, "wrap"), (0, 0), s)[N // 2 : -N // 2, N // 2 : -N // 2]
    n = (n - n.min()) / (n.max() - n.min())
    return n


def bomb(patch, seed, count=70, r=(150, 230)):
    """Build a repeating picture out of many ragged, turned patches. patch(rng, size) -> square picture."""
    g = np.random.default_rng(seed)
    out = np.zeros((N, N, 3), np.float32)
    hit = np.zeros((N, N), np.float32)
    k = 0
    while k < count or hit.min() < 0.99:
        R = int(g.integers(*r))
        S = 2 * R
        p = patch(g, S)
        y, x = np.mgrid[-R:R, -R:R]
        n = cv2.resize(cv2.GaussianBlur(g.random((S // 8, S // 8)).astype(np.float32), (0, 0), 1.6), (S, S))
        n = (n - n.mean()) / n.std()
        a = np.clip((0.80 - np.hypot(x, y) / R + n * 0.09) * 9, 0, 1)[..., None]
        if k < count:
            cy, cx = g.integers(0, N, 2)
        else:
            cy, cx = np.unravel_index(hit.argmin(), hit.shape)
        iy = (np.arange(S) + cy - R) % N
        ix = (np.arange(S) + cx - R) % N
        q = np.ix_(iy, ix)
        out[q] = out[q] * (1 - a) + p * a
        hit[q] = np.maximum(hit[q], a[..., 0])
        k += 1
        if k > 600:
            break
    return out


def photo_patch(im, scale):
    h, w = im.shape[:2]

    def f(g, S):
        t = g.random() * 360
        q = S * scale
        m = q * 0.75
        cx = g.uniform(m, w - m)
        cy = g.uniform(m, h - m)
        M = cv2.getRotationMatrix2D((0, 0), t, scale)
        M = M[:, :2]
        c = np.array([S / 2, S / 2])
        T = np.column_stack([M, np.array([cx, cy]) - M @ c])
        return cv2.warpAffine(im, T.astype(np.float32), (S, S), flags=cv2.INTER_AREA | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)

    return f


def bump(im, strength, s=1.2):
    l = im.mean(-1)
    l = np.pad(l, 16, "wrap")
    l = 0.6 * cv2.GaussianBlur(l, (0, 0), s) + 0.8 * cv2.GaussianBlur(l, (0, 0), s * 4)
    gx = cv2.Sobel(l, cv2.CV_32F, 1, 0, ksize=3)[16:-16, 16:-16]
    gy = cv2.Sobel(l, cv2.CV_32F, 0, 1, ksize=3)[16:-16, 16:-16]
    n = np.dstack([-gx * strength, gy * strength, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def small(im):
    return cv2.resize(im, (N, N), interpolation=cv2.INTER_AREA)


nat = lambda n: cv2.resize(rd(WORK + "nat/" + n + ".JPG"), None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
# fallen leaves, straight down out of the autumn photograph
im = rd(A + "backstops/autumn_hockey.jpg")
h, w = im.shape[:2]


def floor(g, S):
    px = 340.0
    a0 = g.random() * 6.283
    r0 = g.uniform(1.75, 2.5)
    cx, cy = np.cos(a0) * r0, np.sin(a0) * r0
    t = g.random() * 6.283
    y, x = np.mgrid[0:S, 0:S]
    x = (x - S / 2) / px
    y = (y - S / 2) / px
    X = cx + x * np.cos(t) - y * np.sin(t)
    Y = cy + x * np.sin(t) + y * np.cos(t)
    r = np.hypot(X, Y)
    r = np.maximum(r, 0.9)
    el = np.arctan2(1.6, r)
    u = (np.arctan2(Y, X) / (2 * np.pi) % 1) * w
    v = (0.5 + el / np.pi) * h
    return cv2.remap(im, u.astype(np.float32), v.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_WRAP)


L = flat(bomb(floor, 3, 90), 110)
wr("leaves", L, 80)
wr("leaves-n", bump(L, 2.6), 78)
g = flat(bomb(photo_patch(nat("IMGP6253"), 1.05), 5), 100)
wr("drygrass", g, 78)
wr("drygrass-n", bump(g, 2.2), 76)
d = flat(bomb(photo_patch(nat("IMGP5999"), 1.2), 6), 100)
wr("thingrass", d, 78)
wr("thingrass-n", bump(d, 2.0), 76)
wr("needles", flat(small(rd(A + "forrest_ground_03_2k_jpg/forrest_ground_03_diff_2k.jpg"))), 80)
wr("needles-n", small(rd(A + "forrest_ground_03_2k_jpg/forrest_ground_03_nor_2k.jpg")), 80)
mo = nat("IMGP6249")
w_ = ((mo.min(-1) > 0.55) & (mo.max(-1) - mo.min(-1) < 0.22)).astype(np.uint8)
w_ = cv2.dilate(cv2.morphologyEx(w_, cv2.MORPH_OPEN, np.ones((5, 5))), np.ones((15, 15)))
mo = cv2.inpaint((mo * 255).astype(np.uint8), w_, 5, cv2.INPAINT_TELEA).astype(np.float32) / 255
m = flat(bomb(photo_patch(mo, 1.0), 8), 100)
wr("moss", m, 76)
wr("moss-n", bump(m, 2.0), 74)
s = small(rd(A + "Snow003_2K-JPG/Snow003_2K_Color.jpg"))
wr("snow", s, 80)
wr("snow-n", small(rd(A + "Snow003_2K-JPG/Snow003_2K_Normal.jpg")), 84)
t = flat(bomb(photo_patch(nat("IMGP2446"), 1.0), 9), 100)
wr("dirtysnow", t, 78)
wr("dirtysnow-n", bump(t, 1.6), 76)
