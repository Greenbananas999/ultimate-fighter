from comp import *
from clouds import *

W = int(sys.argv[1])
H, e, u = grid(W)
EL = 21.0
S = clear_sky("blossom", W)
S = sat(S * 1.55 / (1 + 0.95 * lum(S)), 0.92) * np.array([1.06, 1.0, 1.02])
m = angle(e, u, EL, SUN_U)[..., None]
glow = np.exp(-m / 30)
hz = np.array([0.80, 0.77, 0.84]) * (1 - glow) + np.array([1.0, 0.86, 0.78]) * glow
c = cumulus(W, 0.5, base=2600, top=3900, cover=0.44, size=3600, ragged=0.75, dens=0.006, at=(4000, 61000))
S = over(S, c, (0.72, 0.58, 0.52), (0.44, 0.42, 0.50), hz, 26000)
low = np.exp(-np.maximum(e, 0) / 8)[..., None]
S = S * (1 - low * 0.7) + hz * low * 0.7
S = S + np.exp(-m / 5) * np.array([0.36, 0.30, 0.22]) + np.exp(-((m / 0.8) ** 4)) * np.array([1.0, 0.95, 0.88])
rgb, a, z = layer(WORK + "blossom_far.exr", W, 34)
f = 1 - np.exp(-np.maximum(0, z - 50) / 34000)
# mist lies in the valleys in bands
band = np.exp(-(((e - 2.2) / 1.7) ** 2)) + 0.7 * np.exp(-(((e - 6.0) / 1.5) ** 2))
f = np.clip(f + 0.62 * band[..., None] * smooth(220, 4200, z) * (1 - f), 0, 1)
far = S * (1 - a) + rgb * np.array([1.08, 1.0, 0.98]) * 1.05 * (1 - f) + hz * np.array([0.86, 0.93, 1.03]) * f * a
far = shoulder(far, 0.74)
save(far, OUT + "blossom-far.webp", 93)
near_ring("blossom", W, far, lambda n, z: n * np.array([1.12, 1.03, 1.02]) * 1.1)
