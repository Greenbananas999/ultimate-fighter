from comp import *
from clouds import *

W = int(sys.argv[1])
H, e, u = grid(W)
EL = 33.0
S = clear_sky("sands", W)
S = sat(S * 1.25 / (1 + 0.7 * lum(S)), 0.92) * np.array([1.05, 1.0, 0.97])
m = angle(e, u, EL, SUN_U)[..., None]
glow = np.exp(-m / 26)
hz = np.array([0.66, 0.68, 0.70]) * (1 - glow) + np.array([1.0, 0.90, 0.74]) * glow
c = cumulus(W, 0.62, base=1700, top=3400, cover=0.42, size=2700, at=(52000, 3000))
S = over(S, c, (0.66, 0.56, 0.44), (0.30, 0.34, 0.42), hz, 30000)
S = S + np.exp(-m / 5) * np.array([0.42, 0.36, 0.24]) + np.exp(-((m / 0.8) ** 4))
rgb, a, z = layer(WORK + "sands_far.exr", W, 62)
f = 1 - np.exp(-np.maximum(0, z - 25) / 420)  # dust in the air
far = S * (1 - a) + rgb * np.array([1.06, 1.0, 0.94]) * 1.1 * (1 - f) + hz * np.array([0.95, 0.88, 0.78]) * f * a
far = shoulder(far, 0.72)
save(far, OUT + "sands-far.webp", 93)
look("sands", far, W)
