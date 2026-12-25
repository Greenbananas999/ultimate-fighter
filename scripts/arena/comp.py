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
