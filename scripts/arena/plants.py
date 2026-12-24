"""Packs the grass, ferns, leaves and twigs that stand near the fighters into one picture of eight squares."""

import cv2, numpy as np
from PIL import Image
from where import WORK, OUT

EN = WORK + "npm/env/package/asset/"


def bleed(im):
    """Spread colour out under the see-through parts, so edges have no dark outline."""
    a = im[..., 3:].astype(np.float32) / 255
    c = im[..., :3].astype(np.float32)
    acc = c * a
    w = a.copy()
    out = acc.copy()
    ow = w.copy()
    for s in (2, 6, 20, 80):
        b = cv2.GaussianBlur(acc, (0, 0), s)
        bw = cv2.GaussianBlur(w, (0, 0), s)[..., None]
        m = np.clip(1 - ow * 1e3, 0, 1) if s == 2 else np.clip(1 - ow * 1e3, 0, 1)
        out += b * m * (bw > 1e-5)
        ow += bw * m * (bw > 1e-5)
    full = out / np.maximum(ow, 1e-6)
    return np.dstack([np.where(a > 0.98, c, full), im[..., 3]]).clip(0, 255).astype(np.uint8)


C = 512


def cell(im, anchor="bottom", fill=0.96):
    ys, xs = np.where(im[..., 3] > 20)
    im = im[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
    h, w = im.shape[:2]
    k = C * fill / max(h, w)
    p = im.astype(np.float32)
    p[..., :3] *= p[..., 3:] / 255
    p = cv2.resize(p, (max(1, int(w * k)), max(1, int(h * k))), interpolation=cv2.INTER_AREA)
    p[..., :3] /= np.maximum(p[..., 3:], 1) / 255
    o = np.zeros((C, C, 4), np.float32)
    h, w = p.shape[:2]
    y = C - h if anchor == "bottom" else (C - h) // 2
    x = (C - w) // 2
    o[y : y + h, x : x + w] = p
    return o.clip(0, 255).astype(np.uint8)


def plant(n, mul=(1, 1, 1), **k):
    im = np.asarray(Image.open(WORK + f"pl/plant_{n}.png").convert("RGBA")).copy()
    im[..., :3] = (im[..., :3] * np.array(mul)).clip(0, 255)
    return cell(im, **k)


def grass(seed, n, base, tip, odd, lo, hi, wide, heads=0.0, thick=(0.0035, 0.0075)):
    """A loose tuft of grass, drawn blade by blade. Colours run from base to tip; a few blades take the odd colour."""
    K = 4
    im = np.zeros((C * K, C * K, 4), np.uint8)
    g = np.random.default_rng(seed)
    base, tip, odd = (np.array(c, float) for c in (base, tip, odd))
    for i in range(n):
        off = g.normal() * wide * 0.42
        x0 = C * K * (0.5 + np.clip(off, -0.42, 0.42))
        lean = np.clip(g.normal() * 0.2 + off * 0.75, -0.7, 0.7)
        h = C * K * g.uniform(lo, hi) * (1 - abs(off) * 0.6)
        w = C * K * g.uniform(*thick)
        t = np.linspace(0, 1, 26)
        X = np.clip(x0 + lean * h * (t * 0.3 + t**2.3 * 0.7), 4, C * K - 4)
        Y = C * K - t * h * (1 - 0.16 * abs(lean) * t)
        W = w * (1 - t**2) + 1.2
        d = i / n
        top = odd if g.random() > 0.74 else tip
        shade = (0.55 + 0.55 * d) * g.uniform(0.85, 1.12)
        for k in range(25):
            q = np.array([[X[k] - W[k], Y[k]], [X[k] + W[k], Y[k]], [X[k + 1] + W[k + 1], Y[k + 1]], [X[k + 1] - W[k + 1], Y[k + 1]]]).round().astype(np.int32)
            col = (base * (1 - t[k]) + top * t[k]) * shade
            cv2.fillConvexPoly(im, q, [int(v) for v in col.clip(0, 255)] + [255])
        if g.random() < heads and h > C * K * 0.6:
            for k in range(26):
                u = k / 26
                j = int(25 - u * 6)
                cv2.ellipse(
                    im,
                    (int(X[j] + g.normal() * w * 1.6), int(Y[j] + g.normal() * 8)),
                    (int(w * 1.5), int(w * 4)),
                    float(np.degrees(np.arctan2(X[j] - X[j - 2], Y[j - 2] - Y[j]))),
                    0,
                    360,
                    [int(v) for v in (odd * shade * 1.05).clip(0, 255)] + [255],
                    -1,
                )
    p = im.astype(np.float32)
    p[..., :3] *= p[..., 3:] / 255
    p = cv2.resize(p, (C, C), interpolation=cv2.INTER_AREA)
    p[..., :3] /= np.maximum(p[..., 3:], 1) / 255
    return p.clip(0, 255).astype(np.uint8)


row1 = [
    grass(4, 84, (112, 98, 62), (196, 172, 118), (168, 134, 86), 0.40, 0.95, 0.55, 0, (0.0028, 0.006)),
    plant("37", (1.1, 1.05, 0.92)),
    grass(9, 80, (74, 82, 40), (142, 150, 78), (176, 158, 96), 0.30, 0.92, 0.6, 0, (0.0032, 0.0075)),
    plant("34", (0.9, 0.95, 0.8)),
]
row2 = [
    plant("08", (0.62, 0.86, 0.42), anchor="mid"),
    plant("59", (0.66, 0.80, 0.42), anchor="mid"),
    plant("57", (0.60, 1.25, 0.7), anchor="mid"),
    plant("54", (0.8, 0.72, 0.66)),
]
at = np.vstack([np.hstack([bleed(c) for c in r]) for r in (row1, row2)])
Image.fromarray(at).save(OUT + "plants.webp", quality=84, method=6, exact=True)
