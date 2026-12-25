from comp import *
from clouds import *

W = int(sys.argv[1])
DROP = 2.8  # how far the water lies below the painter's eye
H, e, u = grid(W)
# stars, from the night photograph
im = cv2.imread(WORK + "npm/env/package/asset/backstops/dikhololo_night_edit.jpg")[..., ::-1]
im = cv2.resize(im, (8192, 4096), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
st = photo(im, W, 0.38, squeeze=(29, 78))
stars = lum(lin(np.clip(st - cv2.GaussianBlur(st, (0, 0), W / 1600) * 1.15, 0, 1))) ** 0.8 * np.array([0.9, 0.96, 1.1])
S = np.array([0.006, 0.013, 0.034]) * (1 - 0.5 * smooth(0, 60, e))[..., None] + np.array([0.012, 0.045, 0.050]) * np.exp(-np.maximum(e, 0) / 10)[..., None]
A = aurora(W, (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (300, 900))
A = A / np.percentile(lum(A), 99.5) * 0.66 * smooth(1.0, 9, e)[..., None]
S = S + stars * 1.4 * smooth(3, 14, e)[..., None] * np.clip(1 - lum(A) * 1.3, 0.25, 1) + A
rgb, a, z = layer(WORK + "fjord_far.exr", W, 34)
warm = np.clip(rgb[..., :1] - rgb[..., 2:] * 1.15, 0, None)  # firelight keeps its colour, the rest turns to night
cool = sat(rgb, 0.55) * np.array([0.72, 1.0, 1.08]) * 0.95
rgb = np.where(warm > 0.004, rgb * np.array([1.15, 0.95, 0.8]), cool)
haze = np.array([0.018, 0.050, 0.060])
f = 1 - np.exp(-np.maximum(0, z - 40) / 9500)
f = np.clip(f + 0.42 * np.exp(-np.maximum(e - 0.2, 0) / 1.8)[..., None] * smooth(200, 2500, z) * (1 - f), 0, 1)
far = S * (1 - a) + rgb * (1 - f) + haze * f * a
# the fjord mirrors the lights
sea = (a > 0.5) & (np.abs(z * np.sin(np.radians(np.maximum(-e, 0.02)))[..., None] - DROP) < DROP * 0.12) & (e < 0)[..., None]
sea = cv2.GaussianBlur(sea.astype(np.float32)[..., 0], (0, 0), W / 6000)[..., None]
g = np.random.default_rng(5)
rip = cv2.resize(g.random((H // 2, W // 10)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC) * 0.55 + cv2.resize(g.random((H, W // 4)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC) * 0.45
me = np.clip(-e * 4.2 + (rip - 0.5) * 2.2 * np.clip(-e, 0, 1.5), E0, E1)
row = ((E1 - me) / (E1 - E0) * H - 0.5).astype(np.float32)
mir = cv2.remap(cv2.GaussianBlur(far, (0, 0), W / 2600), np.broadcast_to(np.arange(W, dtype=np.float32)[None], (H, W)).copy(), row, cv2.INTER_LINEAR)
far = far * (1 - sea) + sea * mir * (1.05 + 0.6 * (rip - 0.5))[..., None]
far = shoulder(far, 0.7)
save(far, OUT + "fjord-far.webp", 93)


def night(n, z):
    w = n[..., :1] - n[..., 2:] * 1.15 > 0.05
    return np.where(w, n, sat(n, 0.75) * np.array([0.80, 1.0, 1.06])) * 1.15


near_ring("fjord", W, far, night)
