"""Sky, haze and colours for the land round a town: python finish_towns.py medieval 8192"""

from comp import *
from clouds import *

TOWN, W = sys.argv[1], int(sys.argv[2])
H, e, u = grid(W)
low = lambda k: np.exp(-np.maximum(e, 0) / k)[..., None]
one = lambda *c: np.array(c, np.float32)


def soft_noise(seed, w, h, cells, rough=0.55, octaves=6):
    """Cloudy noise that joins up left and right."""
    g, out, amp = np.random.default_rng(seed), np.zeros((h, w), np.float32), 1.0
    for k in range(octaves):
        c = cells * 2**k
        r = max(2, int(c * h / w * 2) + 2)
        n = g.random((r, c)).astype(np.float32)
        n = np.concatenate([n[:, -2:], n, n[:, :2]], 1)
        big = cv2.resize(n, (int(w * (c + 4) / c), h), interpolation=cv2.INTER_CUBIC)
        s = int(w * 2 / c)
        out += amp * big[:, s : s + w]
        amp *= rough
    return (out - out.min()) / (out.max() - out.min())


def smoke(S, at, wide, tall, lean, seed, color, lit, solid=0.95):
    """A column of smoke: hundreds of round puffs that rise from the horizon, swell and lean with the wind."""
    w = 4096
    deg = 360 / w
    h = int(w * (E1 - E0) / 360)
    g = np.random.default_rng(seed)
    lump = soft_noise(seed, w, h, 60, 0.6, 5) - 0.5
    C, A = np.zeros((h, w, 1), np.float32), np.zeros((h, w, 1), np.float32)
    side = np.sign((SUN_U - at + 0.5) % 1 - 0.5)
    n = 900
    order = g.random(n)  # near ones last
    for k in np.argsort(order):
        t = g.random() ** 0.8 * 1.25
        r = wide * 360 * (0.10 + 0.34 * t**0.8) * g.uniform(0.6, 1.25)
        x = (at + lean * t**1.4) * 360 + g.normal(0, 1) * wide * 360 * (0.05 + 0.42 * t**0.85) + 2.2 * np.sin(t * 9 + seed)
        y = t * tall - 2 + g.normal(0, r * 0.3)
        R = int(r / deg) + 1
        cx, cy = x / deg, (E1 - y) / deg
        X, Y = np.meshgrid(np.arange(int(cx) - R, int(cx) + R + 1), np.arange(max(0, int(cy) - R), min(h, int(cy) + R + 1)))
        if not Y.size:
            continue
        nx, ny = (X - cx) / R, (cy - Y) / R
        b = lump[Y, X % w]
        d = np.sqrt(nx**2 + ny**2) + b * 1.1
        a = (1 - smooth(0.45, 1.0, d)) * 0.62 * (1 - smooth(0.7, 1.25, t)) * smooth(0.0, 0.05, t + 0.02)
        nz = np.sqrt(np.clip(1 - nx**2 - ny**2, 0, 1))
        l = np.clip(0.16 + 0.55 * (nx * side * 0.75 + ny * 0.6) + 0.22 * (1 - nz) + b * 0.8, 0, 1)[..., None]
        a = a[..., None]
        C[Y, X % w] = C[Y, X % w] * (1 - a) + l * a
        A[Y, X % w] = A[Y, X % w] * (1 - a) + a
    up = lambda q: np.clip(cv2.resize(cv2.GaussianBlur(q[..., 0], (0, 0), 0.9), (W, H), interpolation=cv2.INTER_CUBIC), 0, 1)[..., None]
    C, A = up(C), up(A)
    glow = C / np.maximum(A, 1e-3)
    c = one(*color) * (1 - glow) + one(*lit) * glow
    return S * (1 - A * solid) + c * A * solid


S = clear_sky(TOWN, W)
if TOWN == "medieval":  # a fair morning after rain
    EL = 17.0
    m = angle(e, u, EL, SUN_U)[..., None]
    glow = np.exp(-m / 28)
    S = sat(S / (1 + 0.55 * lum(S)), 1.12) * one(0.98, 1.0, 1.04)
    hz = one(0.66, 0.67, 0.68) * (1 - glow) + one(1.0, 0.80, 0.54) * glow
    S = over(S, cumulus(W, 0.40, base=1300, top=3300, cover=0.56, size=2700, at=(9000, 31000)), (0.74, 0.56, 0.38), (0.27, 0.29, 0.35), hz, 26000)
    S = S * (1 - low(6) * 0.55) + hz * low(6) * 0.55
    S = S + np.exp(-m / 4.5) * one(0.40, 0.29, 0.15) + np.exp(-((m / 0.8) ** 4)) * one(1.0, 0.95, 0.8)
    haze, extra, tint, near = 4200, 0.30, one(1.10, 1.0, 0.88), one(1.14, 1.02, 0.88)
elif TOWN == "hamlet":  # high summer
    EL = 25.0
    m = angle(e, u, EL, SUN_U)[..., None]
    glow = np.exp(-m / 26)
    S = sat(S / (1 + 0.45 * lum(S)), 1.2) * one(0.92, 1.0, 1.08)
    hz = one(0.70, 0.76, 0.82) * (1 - glow) + one(0.98, 0.90, 0.74) * glow
    S = over(S, cumulus(W, 0.62, base=1500, top=3500, cover=0.46, size=2900, at=(41000, 5000)), (0.84, 0.76, 0.66), (0.33, 0.37, 0.45), hz, 34000)
    S = S * (1 - low(5) * 0.5) + hz * low(5) * 0.5
    S = S + np.exp(-m / 5) * one(0.34, 0.30, 0.22) + np.exp(-((m / 0.9) ** 4)) * one(1.0, 0.97, 0.9)
    haze, extra, tint, near = 7000, 0.24, one(1.05, 1.0, 0.92), one(1.08, 1.02, 0.92)
elif TOWN == "ww2":  # smoke hides the sun
    EL = 15.0
    m = angle(e, u, EL, SUN_U)[..., None]
    glow = np.exp(-m / 24)
    n = cv2.resize(soft_noise(5, 4096, 1024, 9, 0.56, 7), (W, H), interpolation=cv2.INTER_CUBIC)[..., None]
    n = np.clip((n - 0.28) / 0.5, 0, 1)
    S = one(0.20, 0.205, 0.225) * (0.55 + 1.15 * n) * (1 - glow) + (one(0.78, 0.50, 0.30) * (0.55 + 0.75 * n)) * glow
    hz = one(0.36, 0.33, 0.32) * (1 - glow) + one(0.86, 0.52, 0.30) * glow
    S = S * (1 - low(9) * 0.8) + hz * low(9) * 0.8
    S = S + np.exp(-m / 3.5) * one(0.30, 0.18, 0.09) + np.exp(-((m / 1.1) ** 4)) * one(0.7, 0.55, 0.38)
    dark, lit = (0.055, 0.050, 0.050), (0.23, 0.17, 0.13)
    for k, (d, wd, tl, ln) in enumerate([(0.30, 0.034, 52, 0.055), (0.56, 0.022, 34, 0.045), (0.78, 0.05, 64, 0.075), (0.94, 0.018, 28, 0.04), (0.13, 0.026, 40, 0.05)]):
        S = smoke(S, (SUN_U + d) % 1, wd, tl, ln, 20 + k * 3, dark, lit, 0.9)
    haze, extra, tint, near = 700, 0.10, one(1.0, 0.95, 0.90), one(1.02, 0.97, 0.92)
else:  # dust in the air, sun high
    EL = 27.0
    m = angle(e, u, EL, SUN_U)[..., None]
    glow = np.exp(-m / 34)
    S = sat(S / (1 + 0.7 * lum(S)), 0.85) * one(1.05, 0.99, 0.90)
    hz = one(0.78, 0.67, 0.52) * (1 - glow) + one(1.0, 0.86, 0.62) * glow
    n = cv2.resize(soft_noise(9, 4096, 1024, 7, 0.52, 6), (W, H), interpolation=cv2.INTER_CUBIC)[..., None]
    k = np.clip(0.30 * n + low(16) * 0.85, 0, 0.95)
    S = S * (1 - k) + hz * (0.9 + 0.2 * n) * k
    S = S + np.exp(-m / 7) * one(0.32, 0.26, 0.16) + np.exp(-((m / 1.0) ** 4)) * one(1.0, 0.95, 0.85)
    S = smoke(S, (SUN_U + 0.64) % 1, 0.024, 46, 0.07, 41, (0.10, 0.085, 0.075), (0.30, 0.24, 0.18), 0.8)
    haze, extra, tint, near = 1500, 0.20, one(1.06, 1.0, 0.90), one(1.06, 1.0, 0.90)

rgb, a, z = layer(WORK + TOWN + "_far.exr", W, 34)
f = 1 - np.exp(-np.maximum(0, z - 70) / haze)
f = np.clip(f + extra * low(1.8) * smooth(250, 3500, z) * (1 - f), 0, 1)
far = S * (1 - a) + rgb * tint * (1 - f) + hz * f * a
if TOWN == "medieval":  # a little mist in the hollows
    far = far + (hz * 0.9 - far) * (0.20 * np.exp(-(((e - 0.3) / 1.1) ** 2))[..., None] * smooth(120, 700, z) * a)
far = shoulder(far, 0.74)
save(far, OUT + TOWN + "-far.webp", 90)
near_ring(TOWN, W, far, lambda n, z: n * near)
