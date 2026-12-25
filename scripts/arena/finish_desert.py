from comp import *
from clouds import *

W = int(sys.argv[1])
H, e, u = grid(W)
EL = 13.0
S = clear_sky("desert", W)
S = sat(S / (1 + 0.6 * lum(S)), 1.05) * np.array([1.05, 0.98, 0.92])
m = angle(e, u, EL, SUN_U)[..., None]
glow = np.exp(-m / 32)
hz = np.array([0.72, 0.52, 0.38]) * (1 - glow) + np.array([1.0, 0.72, 0.38]) * glow
# thin high cloud combed out by the wind, from the evening photograph
im = cv2.imread(WORK + "npm/env/package/asset/backstops/winter_lake_01.jpg")[..., ::-1]
im = cv2.resize(im, (4096, 2048), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
p = photo(im, W, 0.603, squeeze=(7, 50))
w = np.clip((p[..., :1] / np.maximum(0.02, p.mean(-1, keepdims=True)) - 0.80) / 0.25, 0, 1)
w = cv2.GaussianBlur(w, (0, 0), W / 700)[..., None] * smooth(70, 30, e)[..., None] * smooth(0.25, 1.0, cv2.GaussianBlur(lum(p)[..., 0], (0, 0), W / 2500))[..., None]
S = S * (1 - w * 0.6) + w * 0.6 * (np.array([0.86, 0.66, 0.56]) * (1 - glow) + np.array([1.05, 0.84, 0.58]) * glow)
low = np.exp(-np.maximum(e, 0) / 9)[..., None]
S = S * (1 - low * 0.75) + hz * low * 0.75
S = S + np.exp(-m / 5) * np.array([0.40, 0.26, 0.10]) + np.exp(-((m / 0.85) ** 4)) * np.array([1.0, 0.93, 0.75])
rgb, a, z = layer(WORK + "desert_far.exr", W, 34)
f = 1 - np.exp(-np.maximum(0, z - 60) / 5200)
f = np.clip(f + 0.42 * np.exp(-np.maximum(e, 0) / 2.0)[..., None] * smooth(250, 3000, z) * (1 - f), 0, 1)
far = S * (1 - a) + rgb * np.array([1.06, 0.98, 0.90]) * (1 - f) + hz * f * a
far = shoulder(far, 0.74)
save(far, OUT + "desert-far.webp", 93)
near_ring("desert", W, far, lambda n, z: n * np.array([1.08, 0.98, 0.88]))
