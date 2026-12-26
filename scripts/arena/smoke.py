"""Columns of smoke against the sky, and soft noise that joins up all the way round."""

from comp import *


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
    H, W = S.shape[:2]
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
    c = np.array(color, np.float32) * (1 - glow) + np.array(lit, np.float32) * glow
    return S * (1 - A * solid) + c * A * solid
