from comp import *
from clouds import *

W = int(sys.argv[1])
H, e, u = grid(W)
EL = 17.0  # how high the sun is painted, in degrees
S = clear_sky("savanna", W) * np.array([0.98, 1.0, 1.06])
S = sat(S / (1 + 0.55 * lum(S)), 1.15)  # tame the glare round the sun
m = angle(e, u, EL, SUN_U)[..., None]
glow = np.exp(-m / 26)
hz = np.array([0.62, 0.62, 0.66]) * (1 - glow) + np.array([1.0, 0.78, 0.50]) * glow
c = cumulus(W, 0.42, base=1500, top=3600, cover=0.50, size=3000, at=(26000, 9000))
S = over(S, c, (0.70, 0.50, 0.31), (0.25, 0.27, 0.34), hz, 30000)
low = np.exp(-np.maximum(e, 0) / 5)[..., None]
S = S * (1 - low * 0.55) + hz * low * 0.55
S = S + np.exp(-m / 4) * np.array([0.42, 0.31, 0.16]) + np.exp(-((m / 0.8) ** 4)) * np.array([1.0, 0.95, 0.8])
rgb, a, z = layer(WORK + "savanna_far.exr", W, 34)
f = 1 - np.exp(-np.maximum(0, z - 60) / 30000)
f = np.clip(f + 0.30 * np.exp(-np.maximum(e, 0) / 1.6)[..., None] * smooth(300, 5000, z) * (1 - f), 0, 1)
far = S * (1 - a) + rgb * np.array([1.12, 1.0, 0.86]) * (1 - f) + hz * np.array([0.86, 0.94, 1.06]) * f * a
far = shoulder(far, 0.72)
save(far, OUT + "savanna-far.webp", 93)
near_ring("savanna", W, far, lambda n, z: n * np.array([1.16, 1.02, 0.86]))
