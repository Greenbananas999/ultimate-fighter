"""Put the painted landscape in front of its photographed sky, add distance haze and grade the colours."""

import sys
import cv2, numpy as np
from where import WORK, OUT
from exr import load
from PIL import Image

KEY = 0.9
SUN_U = (np.arctan2(np.cos(KEY), -np.sin(KEY)) / (2 * np.pi) + 0.5) % 1
E0, E1 = -10.0, 80.0
lin = lambda s: np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)
srgb = lambda l: np.where(l <= 0.0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - 0.055)


def lum(c):
    return (c * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(-1, keepdims=True)


def sat(c, s):
    l = lum(c)
    return np.maximum(0, l + (c - l) * s)


def shoulder(c, start=0.65):
    """Bright parts roll off softly instead of clipping."""
    return np.where(c < start, c, start + (1 - start) * (1 - np.exp(-(c - start) / (1 - start))))


def grid(W):
    H = int(W * (E1 - E0) / 360)
    e = (E1 - (np.arange(H) + 0.5) / H * (E1 - E0))[:, None].astype(np.float32)
    u = ((np.arange(W) + 0.5) / W)[None].astype(np.float32)
    return H, e, u


def du(u, c):
    return np.abs((u - c + 0.5) % 1 - 0.5) * 360


def angle(e, u, e0, u0):
    """Degrees between each pixel's direction and one point in the sky."""
    a = np.radians(e)
    b = np.radians(e0)
    d = np.radians(du(u, u0))
    return np.degrees(np.arccos(np.clip(np.sin(a) * np.sin(b) + np.cos(a) * np.cos(b) * np.cos(d), -1, 1)))


def photo(im, W, sun_u, flip=False, squeeze=None):
    """A strip of a full-sphere photo (sRGB floats 0..1), turned so its sun lands on the game's key light."""
    h, w = im.shape[:2]
    H, e, u = grid(W)
    src = np.broadcast_to(e, (H, W)).copy()
    if squeeze:
        top, to = squeeze
        src = np.where(src < to, top + (src - E0) * (to - top) / (to - E0), src)
    uu = (u - SUN_U) * (-1 if flip else 1) + sun_u
    mx = np.broadcast_to((uu % 1) * w - 0.5, (H, W)).astype(np.float32)
    my = ((90 - src) / 180 * h - 0.5).astype(np.float32)
    pad = cv2.copyMakeBorder(im, 0, 0, 2, 2, cv2.BORDER_WRAP)
    return cv2.remap(pad, mx + 2, my, cv2.INTER_AREA if w > W * 1.5 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def layer(path, W, e1):
    """Rendered strip placed on the backdrop's grid: rgb (premultiplied), alpha, depth."""
    c, z = load(path)
    H = int(W * (E1 - E0) / 360)
    assert c.shape[1] == W, (c.shape, W)
    out = np.zeros((H, W, 4), np.float32)
    d = np.full((H, W, 1), 1e6, np.float32)
    bot = H
    top = bot - c.shape[0]
    out[top:bot] = c
    d[top:bot] = z.reshape(*c.shape[:2], -1)[..., :1]
    return out[..., :3], np.clip(out[..., 3:], 0, 1), d


def save(rgb, path, q=82, alpha=None):
    a = (np.clip(srgb(np.clip(rgb, 0, 1)), 0, 1) * 255 + np.random.default_rng(0).random(rgb.shape[:2] + (1,)) - 0.5).clip(0, 255).astype(np.uint8)
    if alpha is not None:
        # colour is spread out under the see-through parts, so branches get no dark outline
        al = np.clip(alpha, 0, 1).astype(np.float32).reshape(a.shape[:2])
        c = a.astype(np.float32)
        out = c.copy()
        done = al > 0.25
        w0 = done.astype(np.float32)
        k = a.shape[1] / 8192
        for s in (2 * k, 8 * k, 40 * k, 200 * k):
            s = max(s, 0.6)
            b = cv2.GaussianBlur(c * w0[..., None], (0, 0), s)
            bw = cv2.GaussianBlur(w0, (0, 0), s)
            m = ~done & (bw > 2e-3)
            out[m] = b[m] / bw[m][:, None]
            done |= m
        a = out.clip(0, 255).astype(np.uint8)
    if alpha is not None:
        a = np.dstack([a, (np.clip(alpha, 0, 1) * 255 + 0.5).astype(np.uint8)])
    im = Image.fromarray(a)
    im.save(path, quality=q, method=4, exact=True) if path.endswith("webp") else im.convert("RGB").save(path, quality=q)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def clear_sky(name, W, squeeze=0.0):
    """The cloudless sky painted together with a place, enlarged; the sun's own disc is not in it."""
    c, _ = load(WORK + name + "_sky.exr")
    c = c[..., :3]
    h, w = c.shape[:2]
    c = cv2.GaussianBlur(np.concatenate([c[:, -16:], c, c[:, :16]], 1), (0, 0), 2.0)[:, 16:-16]
    H = int(W * (E1 - E0) / 360)
    return np.maximum(0, cv2.resize(np.concatenate([c[:, -1:], c, c[:, :1]], 1), (W + 2 * max(1, W // w), H), interpolation=cv2.INTER_CUBIC)[:, max(1, W // w) : max(1, W // w) + W])


def shafts(far, m, el, bright=0.55, q=4):
    """Shafts of light: smear the bright gaps away from the sun, which stands `el` degrees up. `m` = degrees from the sun."""
    H, W = far.shape[:2]
    h2, w2 = H // q, W // q
    roll = int(round((0.5 - SUN_U) * w2))
    src = cv2.resize((np.clip(far - bright, 0, 1) * np.exp(-m / 16)).astype(np.float32), (w2, h2), interpolation=cv2.INTER_AREA)
    src = np.roll(src, roll, 1)
    cx, cy = w2 / 2, (E1 - el) / (E1 - E0) * h2
    acc = np.zeros_like(src)
    X, Y = np.meshgrid(np.arange(w2, dtype=np.float32), np.arange(h2, dtype=np.float32))
    for i in range(28):
        s = 1 - i * 0.022
        acc += cv2.remap(src, (cx + (X - cx) * s).astype(np.float32), (cy + (Y - cy) * s).astype(np.float32), cv2.INTER_LINEAR) * (1 - i / 28)
    return cv2.resize(np.roll(acc, -roll, 1) / 14, (W, H))


def near_ring(name, W, far, grade, q=85, start=0.65):
    """Colour and save the near ring, and save a picture of near and far together to check by eye."""
    H = far.shape[0]
    c, z = load(WORK + name + "_near.exr")
    al = np.clip(c[..., 3:], 0, 1)
    n = shoulder(grade(c[..., :3] / np.maximum(al, 1e-4), z.reshape(*c.shape[:2], -1)[..., :1]), start)
    save(n, OUT + name + "-near.webp", q, al)
    top = int((E1 - 42) / (E1 - E0) * H)
    v = far.copy()
    k = min(c.shape[0], H - top)
    v[top : top + k] = v[top : top + k] * (1 - al[:k]) + (n * al)[:k]
    look(name, v, W)


def look(name, v, W):
    H = v.shape[0]
    q = int(H * 0.42)
    o = np.vstack([np.roll(v, -int(s * W), 1)[q:, : W // 2] for s in (0.62, 0.12)])
    save(o, WORK + "look_" + name + ".jpg", 92)
