# Clean up the photo skies: remove buildings/lamps, turn so the light comes from the same side as the game's key light.
import cv2, numpy as np
from where import WORK

A = WORK + "npm/env/package/asset/backstops/"
W, H = 8192, 4096


def elev_row(e):
    return (90 - e) / 180 * H  # elevation in degrees -> row


def fill_down(im, x0, x1, top, soft=60, to=40.0):
    """Between columns x0..x1 everything under elevation top is replaced by squeezing the sky above it downwards."""
    out = im.copy()
    for part in [slice(x0, x1)]:
        e = 90 - (np.arange(H) + 0.5) / H * 180
        # below `to`: source elevation runs from top (at -10) up to `to`
        src = np.where(e < to, top + (e + 10) * (to - top) / (to + 10), e)
        rows = (90 - src) / 180 * H - 0.5
        mapy = np.repeat(rows[:, None], W, 1).astype(np.float32)
        mapx = np.repeat(np.arange(W)[None], H, 0).astype(np.float32)
        return cv2.remap(im, mapx, mapy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


sky = cv2.imread(A + "the_sky_is_on_fire.jpg")
assert sky.shape[:2] == (H, W)
# lamps and poles: paint out from what is on either side
mask = np.zeros((H, W), np.uint8)
s = lambda x, row2: (int(x / 2000 * 4096) + (4096 if row2 else 0))
yy = lambda y: int((0.22 + y / 720 * 0.36) * H)


def box(x0, y0, x1, y1, row2):
    mask[yy(y0) : yy(y1), s(x0, row2) : s(x1, row2)] = 255


box(902, 215, 952, 415, 0)
box(1738, 430, 1768, 545, 1)
box(1570, 495, 1592, 560, 1)
box(1515, 515, 1532, 560, 1)
box(1490, 525, 1506, 560, 1)
box(630, 556, 1000, 566, 1) if False else None
small = cv2.resize(sky, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
m2 = cv2.resize(mask, (W // 2, H // 2), interpolation=cv2.INTER_NEAREST)
fix = cv2.resize(cv2.inpaint(small, cv2.dilate(m2, np.ones((9, 9))), 7, cv2.INPAINT_TELEA), (W, H), interpolation=cv2.INTER_CUBIC)
a = cv2.GaussianBlur(cv2.dilate(mask, np.ones((9, 9))), (0, 0), 4)[..., None] / 255.0
noise = np.random.default_rng(1).normal(0, 2.0, (H, W, 1))
sky = np.clip(sky * (1 - a) + (fix + noise) * a, 0, 255).astype(np.uint8)
# the town: sky squeezed down over it. Full strength behind the buildings, none over the open sea.
sq = fill_down(sky, 0, W, 17.5)
sq2 = fill_down(sky, 0, W, 1.2)  # over the sea: just the horizon line itself
u = np.arange(W)
town = np.interp(u, [0, 3380, 3720, 6550, 7000, W], [1, 1, 0, 0, 1, 1])
town = town * town * (3 - 2 * town)
sky = (sq * town[None, :, None] + sq2 * (1 - town[None, :, None])).astype(np.uint8)
cv2.imwrite(WORK + "sky_sunset.png", sky, [cv2.IMWRITE_PNG_COMPRESSION, 1])
