from comp import *

W = int(sys.argv[1])
DROP = float(sys.argv[2]) if len(sys.argv) > 2 else 47.6
H, e, u = grid(W)
im = cv2.imread(WORK + "sky_sunset.png")[..., ::-1].astype(np.float32) / 255
S = lin(photo(im, W, 0.666))
m = angle(e, u, 3.5, SUN_U)[..., None]
S = sat(S, 1.0) * np.array([1.02, 0.93, 0.93])
S = S + np.exp(-m / 7) * np.array([0.30, 0.15, 0.03])  # the sun just above the water
S = np.minimum(S, 1.0)
S[..., 2:] *= 1 - 0.35 * np.exp(-m / 14)
hot = smooth(0.55, 0.98, np.minimum(S[..., :1], S[..., 1:2]))
S[..., 2:] = np.maximum(S[..., 2:], hot * 0.42)
S[..., 1:2] *= 1 - 0.10 * hot  # the brightest cloud is pale gold, not lemon
S = S + np.exp(-((m / 0.75) ** 4)) * np.array([1.0, 0.93, 0.70]) + np.exp(-m / 1.6) * np.array([0.5, 0.36, 0.12])
S = np.minimum(S, 1.15)  # the sun itself
rgb, a, z = layer(WORK + "cliff_far.exr", W, 34)
hz = np.array([0.30, 0.20, 0.24]) * (1 - 0.0) + np.exp(-angle(e, u, 2, SUN_U)[..., None] / 30) * np.array([0.42, 0.19, 0.02])
f = 1 - np.exp(-np.maximum(0, z - 40) / 7500)
f = np.clip(f + 0.22 * np.exp(-np.maximum(e, 0) / 2.2)[..., None] * smooth(150, 2500, z) * (1 - f), 0, 1)
# the sea: it mirrors the sky above it, and the sun lays a glittering path on it
sea = (a > 0.5) & (np.abs(z * np.sin(np.radians(np.maximum(-e, 0.02)))[..., None] - DROP) < DROP * 0.12) & (e < 0)[..., None]
sea = cv2.GaussianBlur(sea.astype(np.float32)[..., 0], (0, 0), W / 6000)[..., None]
k = W / 3072
low = cv2.resize(S, (W // 8, H // 8), interpolation=cv2.INTER_AREA)
low = cv2.GaussianBlur(np.concatenate([low[:, -40:], low, low[:, :40]], 1), (0, 0), W / 900)[:, 40:-40]
low = cv2.resize(low, (W, H))
me = np.clip(-e * 3 + 1.5, E0, E1)
row = ((E1 - me) / (E1 - E0) * H - 0.5).astype(np.float32)
mir = cv2.remap(low, np.broadcast_to(np.arange(W, dtype=np.float32)[None], (H, W)).copy(), np.broadcast_to(row, (H, W)).copy(), cv2.INTER_LINEAR)
g = np.random.default_rng(5)
n1 = cv2.resize(g.random((H // 2, W // 10)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
n2 = cv2.resize(g.random((H, W // 4)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
rip = n1 * 0.55 + n2 * 0.45
wide = 2.2 + np.maximum(-e, 0) * 3.0
path = np.exp(-((du(u, SUN_U) / wide) ** 2)) * smooth(0.42, 0.80, rip + 0.10 * np.exp(np.minimum(e, 0) * 1.2))
water = mir * (0.62 + 0.30 * (rip - 0.5))[..., None] * np.array([0.92, 0.88, 0.95]) + path[..., None] * np.array([1.0, 0.72, 0.36]) * 1.15
rgb = rgb * (1 - sea) + water * sea
f = f * (1 - sea * 0.75)
far = S * (1 - a) + rgb * np.array([1.05, 0.98, 1.0]) * (1 - f) + hz * f * a
save(shoulder(far, 0.75), OUT + "cliff-far.webp")
c, zz = load(WORK + "cliff_near.exr")
al = np.clip(c[..., 3:], 0, 1)
n = c[..., :3] / np.maximum(al, 1e-4) * 1.1
save(shoulder(n), OUT + "cliff-near.webp", 85, al)
hh = c.shape[0]
top = int((E1 - 42) / (E1 - E0) * H)
v = far.copy()
v[top : top + hh] = v[top : top + hh] * (1 - al[: H - top]) + (n * al)[: H - top]
v = shoulder(v, 0.75)
q = int(H * 0.45)
h2 = H - q
o = np.zeros((h2 * 2, W // 2, 3), np.float32)
o[:h2] = np.roll(v, -int(0.62 * W), 1)[q:, : W // 2]
o[h2:] = np.roll(v, -int(0.12 * W), 1)[q:, : W // 2]
save(o, WORK + "look_cliff.jpg", 92)
