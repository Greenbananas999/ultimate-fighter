"""Packs a third picture of eight plants, `field`, for the open country of the bigger places:
wheat, poppies, short meadow grass and ferns; three narrow bamboo leaves; heather."""

from plants import *


def poppies(seed):
    """Poppies on thin hairy stalks, some of them still in bud."""
    K = 4
    im = np.asarray(Image.fromarray(grass(seed, 26, (52, 74, 30), (104, 138, 58), (120, 150, 70), 0.25, 0.6, 0.6)).resize((C * K, C * K))).copy()
    g = np.random.default_rng(seed)
    for i in range(9):
        x0, h, lean = C * K * g.uniform(0.3, 0.7), C * K * g.uniform(0.55, 0.88), g.uniform(-0.22, 0.22) * C * K
        t = np.linspace(0, 1, 24)
        P = np.stack([x0 + lean * t**1.6 * 1.3, C * K * (1 - 0) - h * t], 1).round().astype(np.int32)
        cv2.polylines(im, [P], False, (78, 104, 44, 255), 9, cv2.LINE_AA)
        x, y = [int(v) for v in P[-1]]
        r = C * K * g.uniform(0.055, 0.085)
        if i > 6:  # a bud, hanging its head
            cv2.ellipse(im, (x, y), (int(r * 0.3), int(r * 0.5)), 20, 0, 360, (86, 116, 50, 255), -1, cv2.LINE_AA)
            continue
        flat = g.uniform(0.55, 0.85)
        for k, (dx, w, shade) in enumerate(((0, 1.0, 0.72), (-0.42, 0.78, 0.92), (0.42, 0.78, 0.86), (0, 0.86, 1.05))):
            a = np.linspace(0, 2 * np.pi, 40)
            q = r * w * (1 + 0.06 * np.sin(a * 7 + k) + 0.04 * np.sin(a * 13 + i))
            at = np.stack([x + dx * r + np.cos(a) * q, y + (0.12 if k == 3 else -0.1) * r + np.sin(a) * q * flat], 1).round().astype(np.int32)
            red = np.array([214, 38, 20]) * shade * g.uniform(0.9, 1.05)
            cv2.fillPoly(im, [at], [int(v) for v in red.clip(0, 255)] + [255], cv2.LINE_AA)
        for k in range(26):  # creases
            a = g.uniform(0, 6.28)
            cv2.line(im, (int(x + np.cos(a) * r * 0.3), int(y + np.sin(a) * r * 0.3 * flat)), (int(x + np.cos(a) * r * 0.85), int(y + np.sin(a) * r * 0.85 * flat)), (168, 24, 14, 255), 3, cv2.LINE_AA)
        cv2.ellipse(im, (x, y), (int(r * 0.24), int(r * 0.18)), 0, 0, 360, (30, 22, 26, 255), -1, cv2.LINE_AA)
    return np.asarray(Image.fromarray(im).resize((C, C), Image.LANCZOS)).copy()


def wheat(seed):
    """Ripe wheat: straight stalks with bearded ears."""
    K = 4
    im = np.zeros((C * K, C * K, 4), np.uint8)
    g = np.random.default_rng(seed)
    for i in range(58):
        x0, h, lean = C * K * np.clip(g.normal(0.5, 0.17), 0.08, 0.92), C * K * g.uniform(0.62, 0.95), g.normal(0, 0.06) * C * K
        shade = (0.55 + 0.5 * i / 58) * g.uniform(0.88, 1.1)
        col = lambda c: [int(v) for v in (np.array(c) * shade).clip(0, 255)] + [255]
        t = np.linspace(0, 1, 30)
        P = np.stack([x0 + lean * t + lean * 1.4 * np.clip(t - 0.75, 0, 1) * 4 * 0.5, C * K - h * t], 1)
        cv2.polylines(im, [P.round().astype(np.int32)], False, col((206, 172, 96)), 7, cv2.LINE_AA)
        for k in range(9):
            j = 21 + k
            d = P[min(j, 29)] - P[min(j, 29) - 1]
            a = np.degrees(np.arctan2(d[1], d[0]))
            for s in (-1, 1):
                x, y = P[min(j, 29)] + np.array([s * 9, 0])
                cv2.ellipse(im, (int(x), int(y)), (26, 10), a + s * 18, 0, 360, col((232, 192, 104) if (k + i) % 2 else (212, 168, 84)), -1, cv2.LINE_AA)
                b = np.radians(a + s * 16)
                cv2.line(im, (int(x), int(y)), (int(x + np.cos(b) * 95), int(y + np.sin(b) * 95)), col((236, 204, 126)), 2, cv2.LINE_AA)
        if i % 3 == 0:  # a dry leaf
            j = int(g.integers(8, 18))
            s = g.choice([-1, 1])
            q = np.linspace(0, 1, 14)
            L = C * K * 0.13
            cv2.polylines(im, [np.stack([P[j][0] + s * L * q, P[j][1] - L * (0.7 * q - 1.1 * q**2)], 1).round().astype(np.int32)], False, col((196, 164, 92)), 10, cv2.LINE_AA)
    return np.asarray(Image.fromarray(im).resize((C, C), Image.LANCZOS)).copy()


def heather(seed):
    """A low cushion of heather in flower."""
    K = 2
    im = np.zeros((C * K, C * K, 4), np.uint8)
    g = np.random.default_rng(seed)
    for i in range(150):
        off = np.clip(g.normal(0, 0.2), -0.42, 0.42)
        h = C * K * g.uniform(0.35, 0.92) * (1 - abs(off) * 1.0)
        t = np.linspace(0, 1, 16)
        P = np.stack([C * K * (0.5 + off * (0.45 + 0.6 * t)), C * K - h * t], 1)
        shade = 0.5 + 0.6 * i / 150
        cv2.polylines(im, [P.round().astype(np.int32)], False, [int(v * shade) for v in (92, 78, 52)] + [255], 3, cv2.LINE_AA)
        for k in range(70):
            u = g.random() ** 0.6
            q = P[min(15, int(u * 15))] + g.normal(0, 7, 2)
            c = np.array(((172, 92, 158), (196, 122, 184), (146, 70, 132), (98, 108, 58))[int(g.choice(4, p=[0.4, 0.25, 0.2, 0.15]))] if u > 0.42 else (92, 104, 52)) * shade * g.uniform(0.85, 1.15)
            cv2.circle(im, (int(q[0]), int(q[1])), int(g.integers(2, 5)), [int(v) for v in c.clip(0, 255)] + [255], -1, cv2.LINE_AA)
    return np.asarray(Image.fromarray(im).resize((C, C), Image.LANCZOS)).copy()


def blade(seed, tone):
    """One narrow bamboo leaf."""
    y, x = np.mgrid[0:C, 0:C] / C * 2 - 1
    y = -y
    w = 0.20 * np.clip(1 - ((y + 0.15) / 0.82) ** 2, 0, 1) ** 0.8 * (1.15 - 0.5 * (y + 1) / 2)
    a = np.clip((w - np.abs(x + 0.10 * np.sin(y * 1.6 + seed))) * 50, 0, 1)
    v = 0.9 + 0.1 * np.sin(x * 130) - 0.12 * np.exp(-((x + 0.10 * np.sin(y * 1.6 + seed)) ** 2) / 0.0002)
    return np.dstack([(np.array(tone)[None, None] * v[..., None]).clip(0, 255), a * 255]).astype(np.uint8)


if __name__ == "__main__":
    pack(
        (
            [wheat(3), poppies(8), grass(19, 90, (60, 80, 30), (118, 158, 62), (150, 172, 90), 0.30, 0.92, 0.6, 0, (0.0032, 0.007)), plant("34", (0.9, 0.95, 0.8))],
            [blade(1, (188, 190, 96)), blade(2, (206, 190, 112)), blade(3, (160, 176, 84)), heather(6)],
        ),
        "field",
    )
