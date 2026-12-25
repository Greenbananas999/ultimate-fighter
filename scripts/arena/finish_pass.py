from comp import *

W = int(sys.argv[1])
H, e, u = grid(W)
im = cv2.imread(WORK + "sky_sunset.png")[..., ::-1].astype(np.float32) / 255
P = photo(im, W, 0.666, flip=True)
# the sunset photo turned into a storm: colour out, the reds (lit cloud) darkest, one cold gleam where the sun is
l = 0.10 * P[..., :1] + 0.30 * P[..., 1:2] + 0.60 * P[..., 2:]
l = np.clip((l - 0.28) / 0.62, 0, 1)
big = cv2.GaussianBlur(l, (0, 0), W / 70)[..., None]
l = np.clip(big + (l - big) * 2.6, 0, 1)
m = angle(e, u, 13, SUN_U)[..., None]
glow = np.exp(-m / 19)
S = (l**2.0) * (np.array([0.34, 0.40, 0.48]) * (1 - glow) + np.array([1.0, 0.93, 0.80]) * glow) + np.array([0.035, 0.045, 0.06])
S = S * (1 - 0.45 * smooth(12, 70, e)[..., None])
low = np.exp(-np.maximum(e, 0) / 7)[..., None]
hz = np.array([0.36, 0.41, 0.48]) * (1 - glow) + np.array([0.95, 0.90, 0.82]) * glow
S = S * (1 - low * 0.6) + hz * low * 0.6
rgb, a, z = layer(WORK + "pass_far.exr", W, 34)
f = 1 - np.exp(-np.maximum(0, z - 60) / 7000)
f = np.clip(f + 0.35 * np.exp(-np.maximum(e - 0.5, 0) / 3.0)[..., None] * smooth(120, 1800, z) * (1 - f), 0, 1)
# cloud hangs on the peaks
cl = cv2.GaussianBlur(l, (0, 0), W / 500)[..., None]
f = np.clip(f + smooth(12, 24, e)[..., None] * smooth(500, 2500, z) * (0.05 + 0.55 * cl) * (1 - f), 0, 1)
far = S * (1 - a) + rgb * np.array([0.92, 0.98, 1.08]) * 0.92 * (1 - f) + hz * f * a
save(shoulder(far, 0.72), OUT + "pass-far.webp")
c, zz = load(WORK + "pass_near.exr")
al = np.clip(c[..., 3:], 0, 1)
n = c[..., :3] / np.maximum(al, 1e-4) * np.array([0.92, 0.98, 1.08]) * 0.9
save(shoulder(n), OUT + "pass-near.webp", 85, al)
hh = c.shape[0]
top = int((E1 - 42) / (E1 - E0) * H)
v = far.copy()
v[top : top + hh] = v[top : top + hh] * (1 - al[: H - top]) + (n * al)[: H - top]
v = shoulder(v, 0.72)
q = int(H * 0.45)
h2 = H - q
o = np.zeros((h2 * 2, W // 2, 3), np.float32)
o[:h2] = np.roll(v, -int(0.62 * W), 1)[q:, : W // 2]
o[h2:] = np.roll(v, -int(0.12 * W), 1)[q:, : W // 2]
save(o, WORK + "look_pass.jpg", 92)
