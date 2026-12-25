from comp import *

W = int(sys.argv[1])
H, e, u = grid(W)
im = cv2.imread(WORK + "npm/env/package/asset/backstops/autumn_hockey.jpg")[..., ::-1]
w = 8192
h = 4096
im = im.astype(np.float32) / 255
x = np.arange(w) / w


def clone(im, dst0, dst1, src0, mirror, soft, rows=None):
    """Paint columns dst0..dst1 (fractions) with another stretch of the same photo."""
    idx = (src0 + (x - dst0)) if not mirror else (src0 - (x - dst0))
    s = im[:, ((idx % 1) * w).astype(int) % w]
    a = np.clip(np.minimum((x - dst0 + soft / 2) / soft, (dst1 + soft / 2 - x) / soft), 0, 1)
    a = (a * a * (3 - 2 * a))[None, :, None]
    if rows is not None:
        r0, r1, rs = rows
        el = 90 - (np.arange(h) + 0.5) / h * 180
        b = np.clip(np.minimum((el - r0) / rs + 0.5, (r1 - el) / rs + 0.5), 0, 1)
        a = a * (b * b * (3 - 2 * b))[:, None, None]
    return im * (1 - a) + s * a


im = clone(im, 0.232, 0.276, 0.192, False, 0.012, (-14, -0.2, 1.6))  # a football goal
im = clone(im, 0.748, 0.785, 0.700, False, 0.012, (-14, -0.2, 1.6))  # and the other one
im = clone(im, 0.350, 0.590, 1.005, True, 0.028)  # benches, a slide and a house: another part of the wood, mirrored
S = lin(photo(im, W, 0.80))
c, zz = load(WORK + "woods_near.exr")
al = np.clip(c[..., 3:], 0, 1)
n = c[..., :3] / np.maximum(al, 1e-4)
m = angle(e, u, 12, SUN_U)[..., None]
glow = np.exp(-m / 30)
mistc = np.array([0.50, 0.47, 0.45]) * (1 - glow) + np.array([1.0, 0.74, 0.40]) * glow
S = sat(S, 0.92) * np.array([1.0, 0.95, 0.90])
sky = smooth(0.35, 0.75, lum(S))
k = (0.60 * np.exp(-(((e - 1.0) / 4.5) ** 2)) + 0.10 + 0.10 * np.exp(-np.maximum(e, 0) / 20))[..., None] * (1 + 0.25 * glow)
k = np.clip(k, 0, 0.86)
far = S * (1 - k) + mistc * k
far = far * (1 - sky * 0.75) + sky * 0.75 * (np.array([0.72, 0.74, 0.78]) * (1 - glow) + np.array([1.0, 0.88, 0.66]) * glow)
# shafts of light: smear the bright gaps away from the sun
q = 4
h2, w2 = H // q, W // q
roll = int(round((0.5 - SUN_U) * w2))
src = cv2.resize((np.clip(far - 0.55, 0, 1) * np.exp(-m / 16)).astype(np.float32), (w2, h2), interpolation=cv2.INTER_AREA)
src = np.roll(src, roll, 1)
cx, cy = w2 / 2, (E1 - 12) / (E1 - E0) * h2
acc = np.zeros_like(src)
X, Y = np.meshgrid(np.arange(w2, dtype=np.float32), np.arange(h2, dtype=np.float32))
for i in range(28):
    s = 1 - i * 0.022
    acc += cv2.remap(src, (cx + (X - cx) * s).astype(np.float32), (cy + (Y - cy) * s).astype(np.float32), cv2.INTER_LINEAR) * (1 - i / 28)
rays = cv2.resize(np.roll(acc, -roll, 1) / 14, (W, H)) * np.array([1.0, 0.78, 0.48])
far = far + rays * 0.9 + np.exp(-m / 5) * np.array([0.32, 0.24, 0.12])
save(shoulder(far), OUT + "woods-far.webp")
kn = 0.22 * (1 + 0.6 * glow)[-0:]
top = int((E1 - 42) / (E1 - E0) * H)
hh = c.shape[0]
g2 = glow[top:]
g2 = np.vstack([g2] + [g2[-1:]] * (hh - g2.shape[0])) if g2.shape[0] < hh else g2[:hh]
mc = np.array([0.50, 0.47, 0.45]) * (1 - g2) + np.array([1.0, 0.74, 0.40]) * g2
n = n * 1.15 * (1 - 0.16 * (1 + g2)) + mc * 0.16 * (1 + g2)
save(shoulder(n), OUT + "woods-near.webp", 85, al)
v = far.copy()
v[top : top + hh] = v[top : top + hh] * (1 - al[: H - top]) + (n * al)[: H - top]
v = shoulder(v)
q = int(H * 0.45)
h2 = H - q
o = np.zeros((h2 * 2, W // 2, 3), np.float32)
o[:h2] = np.roll(v, -int(0.62 * W), 1)[q:, : W // 2]
o[h2:] = np.roll(v, -int(0.12 * W), 1)[q:, : W // 2]
save(o, WORK + "look_woods.jpg", 92)
