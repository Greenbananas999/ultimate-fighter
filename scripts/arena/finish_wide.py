"""Sky, haze and colours for the twelve bigger places: python finish_wide.py heath 8192"""

from comp import *
from clouds import *
from smoke import soft_noise, smoke

NAME, W = sys.argv[1], int(sys.argv[2])
H, e, u = grid(W)
low = lambda k: np.exp(-np.maximum(e, 0) / k)[..., None]
one = lambda *c: np.array(c, np.float32)


def puffs(at, cover=0.46, base=1500, top=3400, big=2800, lit=(0.84, 0.76, 0.66), shade=(0.33, 0.37, 0.45), reach=34000):
    return dict(at=at, cover=cover, base=base, top=top, size=big, lit=lit, shade=shade, reach=reach)


# up: how high the sun stands (the same number as `sun` in the place's drawing); sky: (how much to dim it, how strong its colours, tint);
# cool, warm: the haze away from the sun and under it; low: how high the haze climbs, and how thick; glow: light round the sun;
# haze: metres to where the land has mostly gone into it; extra: more of it along the horizon; tint, near: the colours of the land and of the near ring
LOOKS = {
    "ice": dict(up=0.36, sky=(0.40, 1.1, (0.94, 1.0, 1.07)), cool=(0.62, 0.70, 0.80), warm=(1.0, 0.84, 0.66), low=(7, 0.6), glow=(0.40, 0.31, 0.20), cloud=puffs((3000, 41000), 0.36), haze=9000, extra=0.32, tint=(0.98, 1.0, 1.04), near=(1.0, 1.0, 1.03)),
    "bamboo": dict(up=0.42, sky=(0.60, 0.9, (1.0, 1.0, 0.96)), cool=(0.62, 0.69, 0.68), warm=(1.0, 0.88, 0.64), low=(13, 0.85), glow=(0.40, 0.33, 0.20), cloud=puffs((52000, 9000), 0.50), haze=2300, extra=0.42, tint=(1.06, 1.02, 0.90), near=(1.10, 1.03, 0.88)),
    "heath": dict(up=0.30, sky=(0.60, 0.95, (0.98, 1.0, 1.04)), cool=(0.58, 0.62, 0.70), warm=(1.0, 0.76, 0.50), low=(8, 0.6), glow=(0.42, 0.29, 0.15), cloud=puffs((14000, 23000), 0.66, 1100, 3300, 2900, (0.80, 0.60, 0.42), (0.23, 0.26, 0.33), 26000), haze=6500, extra=0.26, tint=(1.05, 1.0, 0.95), near=(1.06, 1.0, 0.94)),
    "beach": dict(up=0.55, sky=(0.36, 1.25, (0.90, 1.0, 1.08)), cool=(0.62, 0.76, 0.86), warm=(0.96, 0.92, 0.80), low=(5, 0.5), glow=(0.32, 0.29, 0.22), cloud=puffs((27000, 60000), 0.42, 1200, 3600, 2700, (0.88, 0.83, 0.76), (0.36, 0.42, 0.50), 42000), haze=9000, extra=0.20, tint=(1.03, 1.0, 0.94), near=(1.05, 1.0, 0.92)),
    "lava": dict(up=0.16, sky=(1.2, 0.8, (0.9, 0.85, 0.95)), cool=(0.17, 0.12, 0.13), warm=(0.74, 0.31, 0.13), low=(9, 0.8), glow=(0.30, 0.13, 0.05), cloud=None, haze=5500, extra=0.22, tint=(1.0, 0.95, 0.95), near=(1.05, 0.98, 0.96)),
    "poppies": dict(up=0.50, sky=(0.42, 1.2, (0.92, 1.0, 1.07)), cool=(0.66, 0.74, 0.82), warm=(0.98, 0.90, 0.72), low=(5, 0.5), glow=(0.34, 0.30, 0.21), cloud=puffs((8000, 71000), 0.52), haze=7000, extra=0.24, tint=(1.05, 1.0, 0.92), near=(1.08, 1.02, 0.92)),
    "steppe": dict(up=0.48, sky=(0.34, 1.25, (0.90, 1.0, 1.08)), cool=(0.60, 0.70, 0.82), warm=(1.0, 0.89, 0.70), low=(4, 0.5), glow=(0.34, 0.30, 0.20), cloud=puffs((33000, 15000), 0.50, 1700, 3700, 3100, reach=60000), haze=15000, extra=0.26, tint=(1.05, 1.0, 0.92), near=(1.08, 1.02, 0.92)),
    "canyon": dict(up=0.50, sky=(0.32, 1.25, (0.90, 1.0, 1.06)), cool=(0.62, 0.68, 0.76), warm=(1.0, 0.83, 0.62), low=(5, 0.5), glow=(0.34, 0.28, 0.17), cloud=puffs((61000, 28000), 0.40, 2000, 3700, 2600, reach=50000), haze=9000, extra=0.16, tint=(1.05, 1.0, 0.95), near=(1.05, 1.0, 0.94)),
    "noman": dict(up=0.26, sky=(1, 1, (1, 1, 1)), cool=(0.40, 0.38, 0.36), warm=(0.80, 0.62, 0.42), low=(10, 0.8), glow=(0.22, 0.17, 0.10), cloud=None, haze=620, extra=0.12, tint=(1.0, 0.97, 0.90), near=(1.04, 0.99, 0.92)),
    "harvest": dict(up=0.26, sky=(0.60, 1.0, (1.0, 1.0, 1.04)), cool=(0.56, 0.58, 0.68), warm=(1.05, 0.72, 0.40), low=(8, 0.65), glow=(0.48, 0.30, 0.13), cloud=puffs((19000, 47000), 0.56, 1300, 3700, 3000, (0.92, 0.62, 0.38), (0.25, 0.27, 0.36), 34000), haze=6500, extra=0.26, tint=(1.08, 1.0, 0.88), near=(1.10, 1.0, 0.86)),
    "castle": dict(up=0.52, sky=(0.40, 1.2, (0.92, 1.0, 1.07)), cool=(0.64, 0.73, 0.82), warm=(0.98, 0.91, 0.74), low=(5, 0.5), glow=(0.32, 0.29, 0.21), cloud=puffs((47000, 36000), 0.54), haze=7500, extra=0.24, tint=(1.04, 1.0, 0.92), near=(1.08, 1.02, 0.92)),
    "wall": dict(up=0.40, sky=(0.42, 1.15, (0.94, 1.0, 1.06)), cool=(0.62, 0.68, 0.76), warm=(1.0, 0.85, 0.62), low=(7, 0.6), glow=(0.38, 0.30, 0.17), cloud=puffs((5000, 12000), 0.40), haze=5200, extra=0.30, tint=(1.06, 1.0, 0.92), near=(1.08, 1.0, 0.90)),
}
L = LOOKS[NAME]
EL = float(np.degrees(np.arctan(L["up"])))
m = angle(e, u, EL, SUN_U)[..., None]
glow = np.exp(-m / 26)
hz = one(*L["cool"]) * (1 - glow) + one(*L["warm"]) * glow
soft = lambda seed, cells, lo, hi: np.clip((cv2.resize(soft_noise(seed, 4096, 1024, cells, 0.56, 7), (W, H), interpolation=cv2.INTER_CUBIC)[..., None] - lo) / (hi - lo), 0, 1)
if NAME == "noman":  # a lid of cloud with a pale gap where the sun is
    n = soft(15, 8, 0.28, 0.78)
    S = one(0.27, 0.27, 0.275) * (0.55 + 1.0 * n) * (1 - glow) + one(0.72, 0.58, 0.42) * (0.6 + 0.7 * n) * glow
elif NAME == "lava":  # dusk under a roof of ash
    n = soft(25, 7, 0.28, 0.80)
    S = one(0.075, 0.060, 0.075) * (0.45 + 1.3 * n) * (1 - glow) + one(0.62, 0.26, 0.12) * (0.45 + 0.8 * n) * glow
else:
    S = clear_sky(NAME, W)
    dim, strong, tint = L["sky"]
    S = sat(S / (1 + dim * lum(S)), strong) * one(*tint)
if L["cloud"]:
    c = L["cloud"]
    S = over(S, cumulus(W, L["up"], base=c["base"], top=c["top"], cover=c["cover"], size=c["size"], at=c["at"]), c["lit"], c["shade"], hz, c["reach"])
k, thick = L["low"]
S = S * (1 - low(k) * thick) + hz * low(k) * thick
S = S + np.exp(-m / 5) * one(*L["glow"]) + np.exp(-((m / 0.9) ** 4)) * one(1.0, 0.95, 0.84) * (0.35 if NAME in ("noman", "lava") else 1)
if NAME == "noman":
    for j, (at, wide, tall, lean) in enumerate(((0.20, 0.020, 30, 0.05), (0.47, 0.030, 40, 0.06), (0.71, 0.016, 24, 0.04), (0.90, 0.024, 34, 0.05))):
        S = smoke(S, at, wide, tall, lean, 50 + j * 3, (0.10, 0.092, 0.085), (0.34, 0.28, 0.22), 0.85)

rgb, a, z = layer(WORK + NAME + "_far.exr", W, 34)
if NAME == "lava":  # the mountain breathes smoke, lit from below by its own fire
    at, top = 0.5 + 0.18 / (2 * np.pi), 25.5  # where the crater is
    q = smoke(S * 0, at - 0.025, 0.028, 74, 0.10, 61, (1, 0, 0), (0, 1, 0), 1.0)
    lit, solid = q[..., 1:2], np.clip(q[..., :1] + q[..., 1:2], 0, 1)
    fire = np.exp(-np.maximum(e - top, 0) / 6)[..., None]
    S = S * (1 - solid) + solid * (one(0.045, 0.036, 0.042) + lit / np.maximum(solid, 1e-3) * (one(0.17, 0.12, 0.115) + one(0.9, 0.24, 0.05) * fire))
    S = S + one(0.55, 0.13, 0.03) * np.exp(-angle(e, u, top + 0.5, at) / 5.5)[..., None]

f = 1 - np.exp(-np.maximum(0, z - 80) / L["haze"])
f = np.clip(f + L["extra"] * low(1.8) * smooth(300, 3500, z) * (1 - f), 0, 1)
bright = np.clip(rgb[..., :1] - rgb[..., 2:] * 3, 0, None) if NAME == "lava" else 0  # molten rock shines through the haze
far = S * (1 - a) + rgb * one(*L["tint"]) * (1 - f) + hz * f * a + bright * f * one(1.0, 0.30, 0.04)

WATER = {"beach": (1.6 * 1.5 + 0.7, 0.55, 5.0), "bamboo": (1.6 * 1.5 + 1.0, 0.6, 2.2), "steppe": (1.6 * 2 + 0.9, 0.5, 2.0)}
if NAME in WATER:  # the water mirrors the sky and the hills
    drop, shine, chop = WATER[NAME]
    sea = (a > 0.5) & (np.abs(z * np.sin(np.radians(np.maximum(-e, 0.02)))[..., None] - drop) < drop * 0.10) & (e < 0)[..., None]
    sea = cv2.GaussianBlur(sea.astype(np.float32)[..., 0], (0, 0), W / 6000)[..., None]
    g = np.random.default_rng(5)
    rip = cv2.resize(g.random((H // 2, W // 10)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC) * 0.55 + cv2.resize(g.random((H, W // 4)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC) * 0.45
    me = np.clip(-e * 4.2 + (rip - 0.5) * chop * np.clip(-e, 0, 1.5), E0, E1)
    row = ((E1 - me) / (E1 - E0) * H - 0.5).astype(np.float32)
    mir = cv2.remap(cv2.GaussianBlur(far.astype(np.float32), (0, 0), W / 2600), np.broadcast_to(np.arange(W, dtype=np.float32)[None], (H, W)).copy(), row, cv2.INTER_LINEAR)
    graze = np.clip(0.25 + 0.75 * np.exp(e / 3.0), 0, 1)[..., None] * shine * (0.75 + 0.5 * rip[..., None])
    far = far * (1 - sea * graze) + sea * mir * graze
far = shoulder(far, 0.74)
save(far, OUT + NAME + "-far.webp", 88)
near_ring(NAME, W, far, lambda n, z: n * one(*L["near"]))
