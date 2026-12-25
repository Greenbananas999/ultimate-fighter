from comp import *

W = int(sys.argv[1])
H, e, u = grid(W)


def sky():
    im = cv2.imread(WORK + "npm/env/package/asset/backstops/dikhololo_night_edit.jpg")[..., ::-1]
    im = cv2.resize(im, (8192, 4096), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    st = photo(im, W, 0.38, squeeze=(29, 78))
    k = max(3, W // 200) | 1
    low = cv2.GaussianBlur(st, (0, 0), W / 260)
    stars = np.clip(st - cv2.GaussianBlur(st, (0, 0), W / 1600) * 1.15, 0, 1)
    stars = lum(lin(stars)) ** 0.8 * np.array([0.9, 0.96, 1.1])
    milky = lum(lin(cv2.GaussianBlur(st, (0, 0), W / 900)))
    milky = np.clip(milky, 0, 0.05) / 0.05
    base = np.array([0.010, 0.020, 0.052]) * (1 - smooth(0, 60, e))[..., None] + np.array([0.0045, 0.009, 0.028]) * smooth(0, 60, e)[..., None]
    base = base + np.array([0.02, 0.036, 0.062]) * np.exp(-np.maximum(e, 0) / 9)[..., None]
    c = np.broadcast_to(base, (H, W, 3)).copy() + milky * np.array([0.020, 0.024, 0.042]) * smooth(12, 34, e)[..., None]
    # thin cloud lit by the moon
    cl = cv2.imread(WORK + "npm/env/package/asset/backstops/winter_lake_01.jpg")[..., ::-1]
    cl = cv2.resize(cl, (4096, 2048), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    p = photo(cl, W, 0.603, squeeze=(7, 50))
    red = p[..., :1] / np.maximum(0.02, p.mean(-1, keepdims=True))
    w = np.clip((red - 0.80) / 0.22, 0, 1)
    w = cv2.GaussianBlur(w, (0, 0), W / 3000)[..., None] * smooth(75, 30, e)[..., None]
    tex = lum(p)
    m = angle(e, u, MOON, SUN_U)[..., None]
    glow = np.exp(-m / 16)
    lit = 0.05 + 0.55 * glow
    c = c * (1 - w * 0.6) + stars * 1.5 * (1 - w * 0.85) * smooth(1, 12, e)[..., None]
    c = c + w * tex * lit * np.array([0.20, 0.26, 0.36])
    c += np.exp(-m / 2.6) * np.array([0.16, 0.20, 0.26]) + np.exp(-m / 9) * np.array([0.035, 0.05, 0.075])
    # the moon itself (NASA photograph), a little larger than life
    g = Image.open(WORK + "oga/moon.gif")
    g.seek(FRAME)
    mo = np.asarray(g.convert("RGB").crop(box(g))).astype(np.float32) / 255
    R = 1.55
    x = ((u - SUN_U + 0.5) % 1 - 0.5) * 360 * np.cos(np.radians(MOON))
    y = e - MOON
    q = R / RIM
    mx = (x / q + 1) / 2 * mo.shape[1]
    my = (1 - y / q) / 2 * mo.shape[0]
    mm = cv2.remap(mo, np.broadcast_to(mx, (H, W)).astype(np.float32), np.broadcast_to(my, (H, W)).astype(np.float32), cv2.INTER_AREA, borderValue=0)
    disc = smooth(1.0, 0.97, np.sqrt(x * x + y * y) / R)[..., None]
    t = lin(mm)
    t = t / t[(disc[..., 0] > 0.9)].mean()
    return c * (1 - disc) + disc * (np.clip(t, 0.35, 1.6) ** 0.75 * np.array([0.80, 0.80, 0.76]))


RIM = 0.93
DROP = float(sys.argv[4]) if len(sys.argv) > 4 else 2.7
MOON = 19.0
FRAME = int(sys.argv[2]) if len(sys.argv) > 2 else 14


def box(g):
    a = np.asarray(g.convert("L")) > 14
    ys, xs = np.where(a)
    return (0, 0, g.size[0], g.size[1])


S = sky()
rgb, a, z = layer(WORK + "pines_far.exr", W, 34)
rgb = sat(rgb, 0.62) * np.array([0.85, 0.95, 1.25]) * 1.25
haze = np.array([0.030, 0.046, 0.075]) * (1 + 1.6 * np.exp(-angle(e, u, 10, SUN_U)[..., None] / 28))
f = 1 - np.exp(-np.maximum(0, z - 25) / 5200) - 0.0
mist = 0.55 * np.exp(-np.maximum(e - 0.3, 0) / 2.0)[..., None] * smooth(30, 900, z)
f = np.clip(f + mist * (1 - f), 0, 1)
land = rgb * (1 - f) + haze * f * a
far = S * (1 - a) + land
# the lake mirrors what stands behind it, with a path of moonlight broken up by ripples
sea = (a > 0.5) & (np.abs(z * np.sin(np.radians(np.maximum(-e, 0.02)))[..., None] - DROP) < DROP * 0.12) & (e < 0)[..., None]
print("water", sea.mean())
sea = cv2.GaussianBlur(sea.astype(np.float32)[..., 0], (0, 0), W / 6000)[..., None]
g = np.random.default_rng(5)
n1 = cv2.resize(g.random((H // 2, W // 10)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
n2 = cv2.resize(g.random((H, W // 4)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)
rip = n1 * 0.55 + n2 * 0.45
me = np.clip(-e * 2.2 + (rip - 0.5) * 1.6 * np.clip(-e, 0, 1.5), E0, E1)
row = ((E1 - me) / (E1 - E0) * H - 0.5).astype(np.float32)
mir = cv2.remap(cv2.GaussianBlur(far, (0, 0), W / 3000), np.broadcast_to(np.arange(W, dtype=np.float32)[None], (H, W)).copy(), row, cv2.INTER_LINEAR)
wide = 3.0 + np.maximum(-e, 0) * 2.2
path = np.exp(-((du(u, SUN_U) / wide) ** 2)) * smooth(0.42, 0.82, rip + 0.08 * np.exp(np.minimum(e, 0) * 1.2)) + 0.10 * np.exp(-((du(u, SUN_U) / 16) ** 2)) * smooth(
    0.62, 0.9, rip
)
far = far * (1 - sea) + sea * (mir * (0.80 + 0.4 * (rip - 0.5))[..., None] + path[..., None] * np.array([0.62, 0.74, 0.92]) * 0.8)
save(shoulder(far), OUT + "pines-far.webp")
c, zz = load(WORK + "pines_near.exr")
al = np.clip(c[..., 3:], 0, 1)
n = sat(c[..., :3] / np.maximum(al, 1e-4), 0.45) * np.array([0.85, 0.95, 1.25]) * 1.15
save(shoulder(n), OUT + "pines-near.webp", 85, al)
hh = c.shape[0]
top = int((E1 - 42) / (E1 - E0) * H)
v = far.copy()
v[top : top + hh] = v[top : top + hh] * (1 - al[: H - top]) + (n * al)[: H - top]
x0 = int(float(sys.argv[3] if len(sys.argv) > 3 else 0.60) * W)
save(np.roll(shoulder(v), -x0, 1)[int(H * 0.35) :, : W // 2], WORK + "look_pines.jpg", 92)
